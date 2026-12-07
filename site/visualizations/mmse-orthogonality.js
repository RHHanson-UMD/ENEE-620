import {
  makeModel, analyze, conditionalMean, sample, sampleMoment, TEST_FUNCTIONS, derivationSteps, practiceProblem, problemText, solutionText, grade,
} from './mmse-engine.js';
import { fitSize, isNarrow, thinTicks, onWidthChange } from './narrow-fit.js';

const $ = id => document.getElementById(id);
const DEFAULTS = { model: 'gaussian', sx: 1, sy: 1, rho: 0.6, p: 0.5, sigma: 0.8, mu: 0, tau: 0.5, c: 1, s: 0.5, ua: 0, ub: 0, count: 1000, seed: 17 };
const PRESETS = {
  gauss: { model: 'gaussian', sx: 1, sy: 1, rho: 0.6, ua: 0.3, ub: 0.2 },
  binary: { model: 'binary', p: 0.5, sigma: 0.8, snap: true },
  lowsnr: { model: 'binary', p: 0.3, sigma: 2, snap: true },
  quad: { model: 'quadratic', mu: 0, tau: 0.5, snap: true },
  quadshift: { model: 'quadratic', mu: 1, tau: 0.5, snap: true },
  uniform: { model: 'linear', c: 1, s: 0.5, ua: 0.6, ub: 0 },
  ex1: { model: 'binary', p: 0.5, sigma: 1, snap: true },
  ex2: { model: 'quadratic', mu: 0, tau: 0.5, snap: true },
};
const PARAMS = ['sx', 'sy', 'rho', 'p', 'sigma', 'mu', 'tau', 'c', 's'];
const sliders = Object.fromEntries([...PARAMS, 'ua', 'ub'].map(k => [k, $(k)]));
let snapped = false; // while true, g is exactly Ê (sliders only show the rounded values)
let step = 0, current = null, lastSeed = DEFAULTS.seed;

const fmt = (n, d = 4) => (n == null || !Number.isFinite(n) ? '—' : (Math.abs(n) < 0.5 * 10 ** -d ? 0 : n).toFixed(d));
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const NS = 'http://www.w3.org/2000/svg';
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clearSvg(svg) { svg.replaceChildren(...svg.querySelectorAll('title,desc')); }
function niceStep(range) { const raw = range / 4, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; }
const colors = () => ({ ink: css('--muted') || '#aab', grid: css('--line') || '#444', mint: css('--mint') || '#8be6d9', warm: css('--warm') || '#f2c18c', violet: css('--violet') || '#b6a5fa', bg: css('--bg') || '#0d141f', fg: css('--ink') || '#eee' });

function readSeed() {
  const raw = $('seed').value.trim();
  if (raw === '') return null;
  const v = Number(raw);
  return Number.isInteger(v) && v >= 0 && v <= 4294967295 ? v : null;
}
function buildModel() {
  const v = k => +sliders[k].value;
  return makeModel({ kind: $('model').value, sx: v('sx'), sy: v('sy'), rho: v('rho'), p: v('p'), sigma: v('sigma'), mu: v('mu'), tau: v('tau'), c: v('c'), s: v('s') });
}
/** Plotted y range: where Y has most of its probability. */
function yRange(model) {
  const P = model.params;
  if (model.kind === 'gaussian') return [-3.5 * P.sy, 3.5 * P.sy];
  if (model.kind === 'binary') return [-1 - 3.5 * P.sigma, 1 + 3.5 * P.sigma];
  if (model.kind === 'quadratic') return [P.mu - 3.5, P.mu + 3.5];
  return [-1.9, 1.9];
}

function axes(g, { px, py, x0, x1, y0, y1, W, H, ml, mr, mt, mb, xl, yl }) {
  const { ink, grid } = colors(), tx = niceStep(x1 - x0), ty = niceStep(y1 - y0);
  const xs = []; for (let v = Math.ceil(x0 / tx) * tx; v <= x1 + 1e-9; v += tx) xs.push(v);
  // Narrow screens: keep every k-th x tick (counting from 0) so labels stay apart at the on-screen width.
  for (const v of isNarrow() ? thinTicks(xs, px, 40, xs.find(u => Math.abs(u) < 1e-9) ?? xs[0]) : xs) {
    g.append(el('line', { x1: px(v), y1: mt, x2: px(v), y2: H - mb, stroke: grid, 'stroke-width': Math.abs(v) < 1e-9 ? 1.6 : 0.8 }));
    g.append(el('text', { x: px(v), y: H - mb + 16, 'text-anchor': 'middle', fill: ink, 'font-size': 11 }, +v.toFixed(2)));
  }
  for (let v = Math.ceil(y0 / ty) * ty; v <= y1 + 1e-9; v += ty) {
    g.append(el('line', { x1: ml, y1: py(v), x2: W - mr, y2: py(v), stroke: grid, 'stroke-width': Math.abs(v) < 1e-9 ? 1.6 : 0.8 }));
    g.append(el('text', { x: ml - 6, y: py(v) + 4, 'text-anchor': 'end', fill: ink, 'font-size': 11 }, +v.toFixed(2)));
  }
  g.append(el('text', { x: (ml + W - mr) / 2, y: H - 8, 'text-anchor': 'middle', fill: ink, 'font-size': 13 }, xl));
  g.append(el('text', { x: 14, y: (mt + H - mb) / 2, 'text-anchor': 'middle', fill: ink, 'font-size': 13, transform: `rotate(-90 14 ${(mt + H - mb) / 2})` }, yl));
}
/** On narrow screens the figure is drawn at its on-screen width with the legend in two rows above the plot. */
function frame(svg, x0, x1, y0, y1) {
  const [W, H] = fitSize(svg, 440, 400, { minH: 300, stretch: 1 }), ml = 48, mr = 14, mt = W < 440 ? 48 : 34, mb = 44;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const px = x => ml + (x - x0) / (x1 - x0) * (W - ml - mr), py = y => mt + (y1 - y) / (y1 - y0) * (H - mt - mb);
  const clip = `clip-${svg.id}`, defs = el('defs'), cp = el('clipPath', { id: clip });
  cp.append(el('rect', { x: ml, y: mt, width: W - ml - mr, height: H - mt - mb })); defs.append(cp);
  return { W, H, ml, mr, mt, mb, px, py, x0, x1, y0, y1, defs, body: el('g', { 'clip-path': `url(#${clip})` }) };
}
const poly = (pts, F) => pts.filter(([, y]) => y != null).map(([x, y]) => `${F.px(x).toFixed(2)},${F.py(y).toFixed(2)}`).join(' ');

function drawScatter(svg, { model, A, points }) {
  clearSvg(svg);
  const { ink, mint, warm, violet, bg } = colors();
  const [ya, yb] = yRange(model), ys = Array.from({ length: 241 }, (_, i) => ya + (yb - ya) * i / 240);
  const cm = ys.map(y => [y, conditionalMean(model, y)]), li = ys.map(y => [y, A.lin.a * y + A.lin.b]), us = ys.map(y => [y, A.user.a * y + A.user.b]);
  const xs = points.filter(([y]) => y >= ya && y <= yb).map(p => p[1]).sort((p, q) => p - q);
  const q = f => xs[Math.min(xs.length - 1, Math.floor(f * xs.length))] ?? 0;
  const cv = cm.map(p => p[1]).filter(v => v != null);
  let lo = Math.min(q(0.005), ...cv), hi = Math.max(q(0.995), ...cv);
  if (hi - lo < 1e-6) { lo -= 1; hi += 1; }
  const pad = 0.08 * (hi - lo), F = frame(svg, ya, yb, lo - pad, hi + pad), g = el('g', { 'aria-hidden': 'true' });
  axes(g, { ...F, xl: 'y (observed)', yl: 'x (to estimate)' });
  g.append(F.defs);
  for (const [y, x] of points) F.body.append(el('circle', { cx: F.px(y), cy: F.py(x), r: 2, fill: mint, opacity: 0.35 }));
  F.body.append(el('polyline', { points: poly(us, F), fill: 'none', stroke: warm, 'stroke-width': 2.4, 'stroke-dasharray': '2 5', 'stroke-linecap': 'round' }));
  F.body.append(el('polyline', { points: poly(li, F), fill: 'none', stroke: violet, 'stroke-width': 2.6, 'stroke-dasharray': '8 5' }));
  F.body.append(el('polyline', { points: poly(cm, F), fill: 'none', stroke: ink, 'stroke-width': 2.8 }));
  g.append(F.body);
  const lab = (x, color, text, y = 20) => g.append(el('text', { x, y, fill: color, 'font-size': 11.5, 'font-weight': 700, 'paint-order': 'stroke', stroke: bg, 'stroke-width': 3 }, text));
  if (F.W < 440) { lab(4, ink, '— E[X | Y = y]', 16); lab(116, violet, '- - Ê[X | Y = y]', 16); lab(4, warm, '· · your g', 33); }
  else { lab(F.ml, ink, '— E[X | Y = y]'); lab(F.ml + 128, violet, '- - Ê[X | Y = y]'); lab(F.ml + 262, warm, '· · your g'); }
  if (model.kind === 'linear') g.append(el('text', { x: F.ml + 6, y: F.H - F.mb - 8, fill: ink, 'font-size': F.W < 440 ? 10.5 : 11 }, 'E[X | Y = y] undetermined for |y| > √3'));
  svg.append(g);
}

function drawBars(svg, A) {
  clearSvg(svg);
  const { ink, grid, mint, warm, violet } = colors();
  // Narrow screens: drawn at the on-screen width with the legend stacked in three rows above the bars.
  const [W] = fitSize(svg, 440, 400), narrow = W < 440, H = 400, ml = 120, mr = 70, top = narrow ? 76 : 52, bh = 44, gap = narrow ? 30 : 34;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const constExcess = A.lin.a ** 2 * A.moments.VarY; // E[(Ê − E X)²]
  const rows = [['constant E X', [A.mmse, A.gap, constExcess]], ['Ê (linear)', [A.mmse, A.gap, 0]], ['E[X | Y]', [A.mmse, 0, 0]], ['your g', [A.mmse, A.gap, A.excess]]];
  const max = Math.max(...rows.map(r => r[1][0] + r[1][1] + r[1][2]), 1e-9), sc = v => v / max * (W - ml - mr);
  const g = el('g', { 'aria-hidden': 'true' }), cols = [mint, violet, warm];
  [['MMSE', mint], ['price of linearity', violet], ['excess over Ê', warm]].forEach(([t, c], i) => {
    const lx = narrow ? 18 : 18 + i * 140, ly = narrow ? 14 + i * 18 : 14;
    g.append(el('rect', { x: lx, y: ly, width: 12, height: 12, fill: c }));
    g.append(el('text', { x: lx + 18, y: ly + 11, fill: ink, 'font-size': 12 }, t));
  });
  rows.forEach(([label, parts], i) => {
    const y = top + i * (bh + gap);
    g.append(el('text', { x: ml - 10, y: y + bh / 2 + 5, 'text-anchor': 'end', fill: ink, 'font-size': 13, 'font-weight': 700 }, label));
    g.append(el('rect', { x: ml, y, width: W - ml - mr, height: bh, fill: 'none', stroke: grid }));
    let x = ml;
    parts.forEach((v, k) => { const w = Math.max(0, sc(v)); if (w > 0) g.append(el('rect', { x, y, width: w, height: bh, fill: cols[k], opacity: 0.85 })); x += w; });
    g.append(el('text', { x: x + 6, y: y + bh / 2 + 5, fill: ink, 'font-size': 13 }, fmt(parts[0] + parts[1] + parts[2], 3)));
  });
  svg.append(g);
}

function drawResiduals(svg, { model, A }) {
  clearSvg(svg);
  const { ink, mint, warm, violet, bg } = colors();
  const [ya, yb] = yRange(model), ys = Array.from({ length: 241 }, (_, i) => ya + (yb - ya) * i / 240).filter(y => conditionalMean(model, y) != null);
  const m = y => model.m(y), sd = y => Math.sqrt(model.v(y));
  const lin = ys.map(y => [y, m(y) - (A.lin.a * y + A.lin.b)]), us = ys.map(y => [y, m(y) - (A.user.a * y + A.user.b)]);
  const vals = [...lin, ...us].map(p => p[1]).concat(ys.map(sd), ys.map(y => -sd(y)));
  let lo = Math.min(...vals), hi = Math.max(...vals);
  const span = Math.max(hi - lo, 0.5), pad = 0.08 * span; lo = Math.min(lo, -0.25); hi = Math.max(hi, 0.25);
  const F = frame(svg, ya, yb, lo - pad, hi + pad), g = el('g', { 'aria-hidden': 'true' });
  axes(g, { ...F, xl: 'y', yl: 'residual e' });
  g.append(F.defs);
  const band = ys.map(y => `${F.px(y).toFixed(2)},${F.py(sd(y)).toFixed(2)}`).concat(ys.slice().reverse().map(y => `${F.px(y).toFixed(2)},${F.py(-sd(y)).toFixed(2)}`));
  if (ys.length) F.body.append(el('polygon', { points: band.join(' '), fill: mint, opacity: 0.18 }));
  F.body.append(el('polyline', { points: poly(us, F), fill: 'none', stroke: warm, 'stroke-width': 2.4, 'stroke-dasharray': '2 5', 'stroke-linecap': 'round' }));
  F.body.append(el('polyline', { points: poly(lin, F), fill: 'none', stroke: violet, 'stroke-width': 2.6, 'stroke-dasharray': '8 5' }));
  F.body.append(el('polyline', { points: poly(ys.map(y => [y, 0]), F), fill: 'none', stroke: mint, 'stroke-width': 2.6 }));
  g.append(F.body);
  const lab = (x, color, text, y = 20) => g.append(el('text', { x, y, fill: color, 'font-size': 11.5, 'font-weight': 700, 'paint-order': 'stroke', stroke: bg, 'stroke-width': 3 }, text));
  if (F.W < 440) { lab(4, mint, '— X − E[X|Y], ± sd', 16); lab(144, violet, '- - X − Ê', 16); lab(4, warm, '· · X − g', 33); }
  else { lab(F.ml, mint, '— X − E[X|Y], ± sd'); lab(F.ml + 136, violet, '- - X − Ê'); lab(F.ml + 222, warm, '· · X − g'); }
  svg.append(g);
}

function cell(o, s) {
  const v = o.zero ? `<span class="ok">0 ✓</span>` : `<span class="no">${fmt(o.value)} ✗</span>`;
  return `<td>${v}</td><td class="se">${fmt(s.mean, 3)} ± ${fmt(s.se, 3)}</td>`;
}
function renderTable(A, points) {
  const hs = { mmse: y => A.model.m(y), linear: y => A.lin.a * y + A.lin.b, user: y => A.user.a * y + A.user.b };
  $('ortho-body').innerHTML = TEST_FUNCTIONS.map((t, i) => `<tr><th scope="row">g(Y) = ${t.label}</th>${
    ['mmse', 'linear', 'user'].map(k => cell(A.est[k].ortho[i], sampleMoment(points, hs[k], t.fn))).join('')}</tr>`).join('');
}
function setVerdict(id, r) {
  const s = $(id);
  s.className = `verdict ${r.status === 'independent' ? 'ind' : r.status === 'dependent' ? 'dep' : 'und'}`;
  s.textContent = r.status === 'independent' ? 'Independent of Y.' : r.status === 'dependent' ? 'Dependent on Y.' : 'Not established.';
  $(`${id}-text`).textContent = r.text;
}
function renderProvenance(A) {
  const rows = [
    ['Var X, a*, b*, linear MMSE, your MSE', 'closed form in the model parameters'],
    ['MMSE', A.mmseExact ? `closed form: ${A.model.kind === 'gaussian' ? 'σx²(1 − ρ²)' : A.model.kind === 'quadratic' ? 'τ²' : 's²'}` : `numerical: E[1 − tanh²(Y/σ² + ½ ln(p/(1−p)))] by Simpson's rule, step-halving estimate ${A.est.mmse.mseErr.toExponential(1)}`],
    ['Price of linearity, table values, diagnostics', `numerical integrals over the law of Y. Step-halving estimates describe discretization over the chosen window. Truncation and roundoff are separate sources of error.`],
    ['Sample column, sample MSE', `estimates from n = ${current?.points.length ?? '—'} seeded draws; they change with the seed`],
  ];
  $('provenance').innerHTML = rows.map(([k, v]) => `<p><strong>${k}:</strong> ${v}</p>`).join('');
}

function syncVisibility() {
  const kind = $('model').value;
  document.querySelectorAll('[data-for]').forEach(l => { l.hidden = l.dataset.for !== kind; });
}

function update() {
  syncVisibility();
  for (const k of PARAMS) $(`${k}-value`).textContent = (+sliders[k].value).toFixed(2);
  const typed = readSeed();
  $('seed').setAttribute('aria-invalid', typed == null ? 'true' : 'false');
  if (typed != null) lastSeed = typed;
  const model = buildModel();
  let A = analyze(model);
  if (snapped) { sliders.ua.value = A.lin.a; sliders.ub.value = A.lin.b; }
  else A = analyze(model, { a: +sliders.ua.value, b: +sliders.ub.value });
  $('ua-value').textContent = fmt(A.user.a, 3); $('ub-value').textContent = fmt(A.user.b, 3);
  const points = sample(model, +$('count').value, lastSeed);
  current = { model, A, points };
  $('varx').textContent = fmt(A.varX); $('lmmse').textContent = fmt(A.lmmse);
  $('mmse').innerHTML = `${fmt(A.mmse)}<span class="tag">${A.mmseExact ? 'CLOSED FORM' : 'NUMERICAL'}</span>`;
  $('gap').textContent = fmt(A.gap); $('astar').textContent = fmt(A.lin.a); $('bstar').textContent = fmt(A.lin.b);
  $('umse').textContent = fmt(A.userMseClosed);
  const sq = points.map(([y, x]) => (x - A.user.a * y - A.user.b) ** 2);
  $('smse').textContent = fmt(sq.reduce((s, t) => s + t, 0) / sq.length, 3);
  const v = $('verdict');
  v.className = `verdict ${A.equalLinear ? 'ind' : 'dep'}`;
  v.textContent = A.equalLinear ? 'Here E[X | Y] = Ê: the conditional mean is affine, and the price of linearity is 0.'
    : `Here E[X | Y] ≠ Ê: a nonlinear estimator saves ${fmt(A.gap)} of mean-squared error (${fmt(100 * A.gap / Math.max(A.lmmse, 1e-300), 1)}% of the linear MMSE).`;
  const notes = [];
  if (typed == null) notes.push(`Seed must be a whole number from 0 to 4294967295; still using seed ${lastSeed}.`);
  if (snapped) notes.push('Your g is exactly Ê (moving a slider releases it).');
  if (model.kind === 'gaussian' && Math.abs(model.params.rho) === 1) notes.push('With ρ = ±1, X is an affine function of Y and the MMSE is 0.');
  if (model.kind === 'gaussian' && model.params.rho === 0) notes.push('With ρ = 0, a* = 0 and Ê = E X = 0; here that is also E[X | Y], because (X, Y) is jointly Gaussian.');
  if (model.kind === 'quadratic' && model.params.mu === 0) notes.push('Cov(X, Y) = 0 here, so the best line is the constant E X.');
  $('notes').textContent = notes.join(' ');
  drawScatter($('scatter'), { model, A, points });
  drawBars($('bars'), A);
  drawResiduals($('resid'), { model, A });
  renderTable(A, points);
  setVerdict('ind-mmse', A.independence.mmse); setVerdict('ind-lin', A.independence.linear); setVerdict('ind-user', A.independence.user);
  renderProvenance(A);
  $('scatter-d').textContent = `${points.length} samples of ${model.law}. Ê[X | Y = y] = ${fmt(A.lin.a)}·y + ${fmt(A.lin.b)}; your g = ${fmt(A.user.a, 3)}·y + ${fmt(A.user.b, 3)}.`;
  $('bars-d').textContent = `MMSE ${fmt(A.mmse)}, price of linearity ${fmt(A.gap)}, your excess ${fmt(A.excess)}; Var X ${fmt(A.varX)}.`;
  $('resid-d').textContent = `Residual of E[X | Y]: ${A.independence.mmse.status}. Residual of Ê: ${A.independence.linear.status}.`;
  renderStep();
}

function renderStep() {
  if (!current) return;
  const steps = derivationSteps(current.A);
  step = Math.min(Math.max(step, 0), steps.length - 1);
  const s = steps[step];
  $('step-count').textContent = `STEP ${step + 1} OF ${steps.length}`;
  $('step-title').textContent = s.title; $('step-formula').textContent = s.formula; $('step-detail').textContent = s.detail;
  $('step-prev').disabled = step === 0; $('step-next').disabled = step === steps.length - 1;
  const dots = $('step-dots');
  if (dots.children.length !== steps.length) {
    dots.replaceChildren(...steps.map((st, i) => { const li = document.createElement('li'); const b = document.createElement('button'); b.type = 'button'; b.textContent = String(i + 1); b.setAttribute('aria-label', `Go to step ${i + 1}: ${st.title}`); b.addEventListener('click', () => { step = i; renderStep(); }); li.append(b); return li; }));
  }
  [...dots.querySelectorAll('button')].forEach((b, i) => { if (i === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
}

function applyPreset(values) {
  if (values.model) $('model').value = values.model;
  for (const [key, v] of Object.entries(values)) if (sliders[key]) sliders[key].value = v;
  snapped = Boolean(values.snap);
  document.querySelectorAll('[data-preset]').forEach(b => b.setAttribute('aria-pressed', 'false'));
  update();
}

// ---- Practice ----
let problemSeed = 1, hintsShown = 0, problem = null;
function showProblem() {
  const p = practiceProblem(problemSeed);
  $('practice-id').textContent = `#${problemSeed}`;
  $('practice-text').textContent = problemText(p);
  for (const id of ['ans-a', 'ans-b', 'ans-l', 'ans-eq']) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-hints').replaceChildren(); $('practice-solution').hidden = true; hintsShown = 0;
  return p;
}
function hintsFor(p) {
  return [
    'Orthogonality to g ≡ 1 gives E[X − a*Y − b*] = 0, so b* = E X − a*·E Y.',
    'Orthogonality to g = Y − E Y gives Cov(X − a*Y, Y) = 0, so a* = Cov(X, Y)/Var Y.',
    `The error is Var X − Cov(X, Y)²/Var Y = ${p.VarX} − ${p.Cov}²/${p.VarY}.`,
    'Second moments fix the best line, not the conditional mean: many joint laws share these five numbers.',
  ];
}
function init() {
  for (const k of PARAMS) sliders[k].addEventListener('input', update);
  for (const k of ['ua', 'ub']) sliders[k].addEventListener('input', () => { snapped = false; update(); });
  $('model').addEventListener('change', update);
  $('count').addEventListener('change', update);
  $('seed').addEventListener('input', update);
  $('snap').addEventListener('click', () => { snapped = true; update(); });
  $('resample').addEventListener('click', () => { const s = readSeed() ?? DEFAULTS.seed; $('seed').value = (s + 1) % 4294967296; update(); });
  $('reset').addEventListener('click', () => { $('seed').value = DEFAULTS.seed; $('count').value = DEFAULTS.count; step = 0; applyPreset(DEFAULTS); });
  document.querySelectorAll('[data-preset]').forEach(b => { b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => { applyPreset(PRESETS[b.dataset.preset]); b.setAttribute('aria-pressed', 'true'); }); });
  document.querySelectorAll('[data-load]').forEach(b => b.addEventListener('click', () => { applyPreset(PRESETS[b.dataset.load]); $('experiment').scrollIntoView({ block: 'start' }); $('model').focus({ preventScroll: true }); }));
  $('step-prev').addEventListener('click', () => { step--; renderStep(); });
  $('step-next').addEventListener('click', () => { step++; renderStep(); });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(update));

  problem = showProblem();
  $('practice-new').addEventListener('click', () => { problemSeed = (problemSeed + 1) % 4294967296; problem = showProblem(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ids = ['ans-a', 'ans-b', 'ans-l', 'ans-eq'], checks = grade(problem.answers, ids.map(id => $(id).value));
    ids.forEach((id, i) => $(id).setAttribute('aria-invalid', checks[i] ? 'false' : 'true'));
    const right = checks.filter(Boolean).length, wrong = ['a*', 'b*', 'linear MMSE', 'E[X | Y] = Ê'].filter((_, i) => !checks[i]);
    $('practice-feedback').textContent = right === 4 ? 'All four correct.' : `${right} of 4 correct. Check: ${wrong.join(', ')}${hintsShown < 4 ? '. Try a hint' : ''}.`;
  });
  $('practice-hint').addEventListener('click', () => {
    const hints = hintsFor(problem);
    if (hintsShown < hints.length) { const li = document.createElement('li'); li.textContent = hints[hintsShown++]; $('practice-hints').append(li); }
    if (hintsShown >= hints.length) $('practice-feedback').textContent = 'All hints shown.';
  });
  $('practice-show').addEventListener('click', () => {
    const sol = $('practice-solution');
    sol.replaceChildren(...solutionText(problem).map(t => { const p = document.createElement('p'); p.textContent = t; return p; }));
    sol.hidden = false;
  });
  update();
  onWidthChange(['scatter', 'bars', 'resid'].map($), update);
}
init();
