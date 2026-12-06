// Controller for the tail-bounds lesson. All mathematics lives in tail-engine.js.
import {
  mean, variance, tail, bounds, generalizedMarkov, bestShift, chernoffAt, chernoffClosed, mgfDomain, indicatorPicture,
  klBernoulli, sampleMeanBounds, PRESETS, presetKind, practiceProblem, LAW_LABEL,
} from './tail-engine.js';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
export const DEFAULTS = { law: 'poisson', td: 2, q: 3, ik: 2, ie: 1.2, mp: 0.3, ma: 0.4, mn: 100 };
const SLIDER = { binom: [['pn', 'n'], ['pp', 'p']], poisson: [['plam', 'lambda']], gamma: [['pk', 'k'], ['pth', 'theta']], exponential: [['pth', 'theta']], gauss: [['psig', 'sigma']], lognormal: [['psig', 'sigma']] };

const minus = s => String(s).replace(/-/g, '−');
/** Probabilities over many decades: fixed digits near 1, scientific notation when small. */
export function prob(v) {
  if (v == null || Number.isNaN(v)) return '—';
  if (v === Infinity) return '∞';
  if (v === 0) return '0';
  return v >= 1e-3 ? minus(v.toPrecision(4)).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '') : minus(v.toExponential(2)).replace('e', ' × 10^');
}
const fix = (v, d = 3) => (v == null || !Number.isFinite(v) ? '—' : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const NARROW = '(max-width: 650px)';
const narrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;
const fs = () => (narrow() ? 1.4 : 1);
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clear(svg) { [...svg.childNodes].forEach(n => { if (n.nodeName !== 'title' && n.nodeName !== 'desc') n.remove(); }); }
const col = i => css(`--tb${i}`) || ['#e8eef7', '#8be6d9', '#f2c18c', '#b6a5fa', '#f59ab5', '#9cc9ff', '#d7e37c'][i];
const ink = () => css('--muted') || '#aab', line = () => css('--line') || '#333';

/** Plot on a log-y axis. series: [{ xs, ys, color, dash }]. Values ≤ 0 or non-finite are gaps; values above top are clipped. */
function logPlot(svg, series, { W, H, xLabel, yFloor, top = 1, marks = [], vline = null }) {
  clear(svg); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const l = 62 * Math.min(fs(), 1.2), r = 12, t0 = 14, b0 = 40, xs = series.flatMap(s => s.xs), x0 = Math.min(...xs), x1 = Math.max(...xs);
  const lo = Math.log10(yFloor), hi = Math.log10(top), px = x => l + (x - x0) / (x1 - x0 || 1) * (W - l - r), py = y => t0 + (hi - Math.log10(y)) / (hi - lo) * (H - t0 - b0);
  const g = el('g', { 'aria-hidden': 'true' });
  g.append(el('line', { x1: l, x2: W - r, y1: H - b0, y2: H - b0, stroke: line() }), el('line', { x1: l, x2: l, y1: t0, y2: H - b0, stroke: line() }));
  const step = Math.max(1, Math.ceil((hi - lo) / (narrow() ? 4 : 6)));
  for (let e = Math.ceil(lo); e <= hi; e += step) { g.append(el('line', { x1: l, x2: W - r, y1: py(10 ** e), y2: py(10 ** e), stroke: line(), 'stroke-opacity': 0.4 })); g.append(el('text', { x: l - 6, y: py(10 ** e) + 4, 'text-anchor': 'end', 'font-size': 11 * fs(), fill: ink() }, e === 0 ? '1' : `10^${minus(e)}`)); }
  for (let i = 0; i <= 4; i++) { const xv = x0 + (i * (x1 - x0)) / 4; g.append(el('text', { x: px(xv), y: H - b0 + 16 * fs(), 'text-anchor': 'middle', 'font-size': 11 * fs(), fill: ink() }, fix(xv, Math.abs(x1 - x0) >= 20 ? 0 : 1))); }
  g.append(el('text', { x: W - r, y: H - 4, 'text-anchor': 'end', 'font-size': 12 * fs(), fill: ink() }, xLabel));
  if (vline != null) g.append(el('line', { x1: px(vline), x2: px(vline), y1: t0, y2: H - b0, stroke: ink(), 'stroke-dasharray': '4 4' }));
  for (const s of series) {
    let d = '', pen = false;
    s.xs.forEach((x, i) => { const y = s.ys[i]; if (y == null || !(y > 0) || !Number.isFinite(y) || y < yFloor) { pen = false; return; } d += `${pen ? 'L' : 'M'}${px(x).toFixed(1)},${py(Math.min(y, top)).toFixed(1)}`; pen = true; });
    g.append(el('path', { d, fill: 'none', stroke: s.color, 'stroke-width': s.width ?? 2, 'stroke-dasharray': s.dash ?? 'none' }));
  }
  for (const m of marks) if (m.y > 0 && Number.isFinite(m.y) && m.y >= yFloor) g.append(el('circle', { cx: px(m.x), cy: py(Math.min(m.y, top)), r: 6 * Math.min(fs(), 1.2), fill: m.hollow ? 'none' : m.color, stroke: m.color, 'stroke-width': 2 }));
  svg.append(g);
}
function message(svg, W, H, text) { clear(svg); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.append(el('text', { x: W / 2, y: H / 2, 'text-anchor': 'middle', 'font-size': 15 * fs(), fill: ink() }, text)); }

// ---------------------------------------------------------------- section 1

export function readLaw() {
  const key = $('law').value, kind = presetKind(key), P = {};
  for (const [id, name] of SLIDER[key]) P[name] = Number($(id).value);
  if (key === 'exponential') P.k = 1;
  return { key, kind, P };
}
function showSliders() {
  const key = $('law').value;
  document.querySelectorAll('[data-law]').forEach(l => { l.hidden = !l.dataset.law.split(' ').includes(key); });
}
function setPreset(key) {
  const P = PRESETS[key];
  for (const [id, name] of SLIDER[key]) $(id).value = String(P[name]);
}
function outputs() { for (const id of ['pn', 'pp', 'plam', 'pk', 'pth', 'psig', 'td', 'q']) $(`${id}-value`).textContent = $(id).value; }

export const ROWS = [
  ['markov', 'Markov', 'E|X|'], ['secondUncentered', 'Second moment, uncentered', 'E[X²]'], ['chebyshev', 'Chebyshev (centered)', 'σ²'],
  ['moment', 'q-th moment', 'E|X − m|^q'], ['generalized', 'Generalized Markov at c', 'σ², c'], ['chernoffS', 'Chernoff at s', 'ψ_X(s)'], ['chernoffStar', 'Chernoff at s*', 'ψ_X'],
];
function updateBounds() {
  outputs();
  let L;
  try { L = readLaw(); mean(L.kind, L.P); $('law-error').textContent = ''; } catch (e) { $('law-error').textContent = e.message; return; }
  const { kind, P } = L, m = mean(kind, P), sd = Math.sqrt(variance(kind, P)), t = m + Number($('td').value) * sd, q = Number($('q').value);
  const D = mgfDomain(kind, P), star = chernoffClosed(kind, P, t), cBest = bestShift(kind, P, t);
  // slider ranges follow the law and t
  const cMax = cBest ? 3 * cBest : 1; $('c').max = String(cMax); $('c').step = String(cMax / 400); $('c').disabled = !(t > m);
  const sMax = D.finiteNearZero ? (Number.isFinite(D.sMax) ? D.sMax * 0.995 : Math.max(1, 2.5 * (Number.isFinite(star.s) && star.s > 0 ? star.s : 0.4))) : 1;
  $('s').max = String(sMax); $('s').step = String(sMax / 1000); $('s').disabled = !D.finiteNearZero;
  const c = Number($('c').value), s = Number($('s').value);
  $('c-value').textContent = fix(c, 3); $('s-value').textContent = fix(s, 3);
  const B = bounds(kind, P, t, { q, s: D.finiteNearZero ? s : null }), ex = B.exact;
  $('t-val').textContent = fix(t, 3); $('ex-ge').textContent = prob(ex.ge); $('ex-gt').textContent = prob(ex.gt); $('msig').textContent = `${fix(m, 3)}, ${fix(sd, 3)}`;
  const vals = { ...B, generalized: t > m ? generalizedMarkov(kind, P, t, c) : null, chernoffS: D.finiteNearZero ? B.chernoffAtS : null, chernoffStar: D.finiteNearZero ? star.bound : null };
  const why = name => (name === 'markov' ? 'needs t > 0' : name.startsWith('chernoff') ? 'ψ_X(s) = ∞ for every s > 0' : name === 'secondUncentered' ? 'needs t > 0' : 'needs t > m');
  $('bound-rows').replaceChildren(...ROWS.map(([name, label, uses]) => {
    const v = vals[name], tr = document.createElement('tr'), th = document.createElement('th'); th.scope = 'row'; th.textContent = label; tr.append(th);
    const valText = v == null ? `— (${why(name)})` : prob(v) + (name === 'moment' && B.momentErr > 1e-6 * v ? ` ± ${prob(B.momentErr)}` : '');
    for (const text of [uses, valText, v == null || !(ex.ge > 0) ? '—' : `${(v / ex.ge).toPrecision(3)}×`]) { const td = document.createElement('td'); td.textContent = text; tr.append(td); }
    if (v != null && v < ex.ge * (1 - 1e-9)) tr.dataset.bad = 'true';
    return tr;
  }));
  const finite = Object.entries(vals).filter(([k, v]) => ['markov', 'secondUncentered', 'chebyshev', 'moment', 'generalized', 'chernoffStar'].includes(k) && v != null && Number.isFinite(v));
  const best = finite.reduce((a, b) => (b[1] < a[1] ? b : a), ['none', Infinity]);
  const name = Object.fromEntries(ROWS.map(([k, label]) => [k, label]));
  $('bounds-status').textContent = `${LAW_LABEL[kind]}: the tightest bound here is ${name[best[0]] ?? 'none'} (${prob(best[1])}), ${ex.ge > 0 ? `${(best[1] / ex.ge).toPrecision(3)} times the exact tail` : 'while the exact tail is 0'}.`
    + (D.finiteNearZero ? ` Chernoff's optimum is s* = ${fix(star.s, 4)}.` : ' Chernoff is unavailable: ψ_X(s) = ∞ for every s > 0, but the moment bounds still hold.')
    + (kind === 'binom' || kind === 'poisson' ? ` P(X ≥ t) − P(X > t) = P(X = t) = ${prob(ex.ge - ex.gt)}.` : '');
  // tails over t
  const ds = Array.from({ length: 121 }, (_, i) => 0.05 + (i * 7.95) / 120), ts = ds.map(d => m + d * sd);
  const curves = ts.map(tt => { const b = bounds(kind, P, tt, { q }); return { ex: b.exact.ge, markov: b.markov, cheb: b.chebyshev, mom: b.moment, gm: generalizedMarkov(kind, P, tt, bestShift(kind, P, tt)), ch: D.finiteNearZero ? chernoffClosed(kind, P, tt).bound : null }; });
  const floorCandidates = curves.map(c2 => c2.ex).filter(v => v > 0);
  const floor = Math.max(1e-16, Math.min(1e-3, ...floorCandidates) / 3);
  const W = narrow() ? 380 : 440;
  const S = [['ex', 'Exact P(X ≥ t)', 0, null, 2.6], ['markov', 'Markov', 1, '7 5'], ['cheb', 'Chebyshev', 2, '7 5'], ['mom', `q-th moment, q = ${q}`, 3, '3 4'], ['gm', 'Generalized Markov, best c', 4, '3 4'], ['ch', 'Chernoff at s*', 5, null]];
  logPlot($('tails'), S.map(([k, , i, dash, w]) => ({ xs: ts, ys: curves.map(c2 => c2[k]), color: col(i), dash, width: w })), { W, H: 400, xLabel: 't', yFloor: floor, vline: t });
  $('tails-key').replaceChildren(...S.filter(([k]) => k !== 'ch' || D.finiteNearZero).map(([, lab, i, dash]) => { const sp = document.createElement('span'), sw = document.createElement('i'); sw.style.borderTopColor = col(i); sw.style.borderTopStyle = dash ? 'dashed' : 'solid'; sp.append(sw, document.createTextNode(lab)); return sp; }));
  // Chernoff curve over s
  if (!D.finiteNearZero) message($('chern'), W, 400, 'ψ_X(s) = ∞ for every s > 0');
  else {
    const ss = Array.from({ length: 201 }, (_, i) => (sMax * i) / 200), ys = ss.map(x => chernoffAt(kind, P, t, x));
    const fl = Math.max(1e-16, Math.min(...ys.filter(v => v > 0)) / 3);
    logPlot($('chern'), [{ xs: ss, ys, color: col(5) }], { W, H: 400, xLabel: "s", yFloor: Math.min(fl, ex.ge > 0 ? ex.ge / 3 : fl),
      marks: [{ x: s, y: chernoffAt(kind, P, t, s), color: col(2), hollow: true }, ...(star.s > 0 && star.s <= sMax ? [{ x: star.s, y: star.bound, color: col(5) }] : [])] });
  }
}

// ---------------------------------------------------------------- section 2

function updateIndicator() {
  const k = Number($('ik').value), eps = Number($('ie').value); $('ik-value').textContent = fix(k, 2); $('ie-value').textContent = fix(eps, 1);
  const ys = Array.from({ length: 601 }, (_, i) => -3 + i / 100), pts = indicatorPicture(k, eps, ys), svg = $('ind'), W = narrow() ? 520 : 880, H = 320;
  clear(svg); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const l = 50, r = 12, t0 = 14, b0 = 34, top = Math.min(Math.max(eps ** k * 2.2, 1.5), 3 ** k), px = y => l + (y + 3) / 6 * (W - l - r), py = v => t0 + (1 - Math.min(v, top) / top) * (H - t0 - b0);
  const g = el('g', { 'aria-hidden': 'true' });
  g.append(el('line', { x1: l, x2: W - r, y1: py(0), y2: py(0), stroke: line() }), el('line', { x1: px(0), x2: px(0), y1: t0, y2: H - b0, stroke: line() }));
  for (const y of [-3, -eps, eps, 3]) g.append(el('text', { x: px(y), y: H - b0 + 16 * fs(), 'text-anchor': 'middle', 'font-size': 11 * fs(), fill: ink() }, Math.abs(y) === 3 ? minus(y) : y < 0 ? '−ε' : 'ε'));
  g.append(el('text', { x: l - 6, y: py(eps ** k) + 4, 'text-anchor': 'end', 'font-size': 11 * fs(), fill: ink() }, 'ε^k'));
  const path = key => pts.map((p, i) => `${i ? 'L' : 'M'}${px(p.y).toFixed(1)},${py(p[key]).toFixed(1)}`).join('');
  g.append(el('path', { d: path('power'), fill: 'none', stroke: col(1), 'stroke-width': 2.4 }));
  g.append(el('path', { d: path('step'), fill: 'none', stroke: col(2), 'stroke-width': 2.4, 'stroke-dasharray': '7 5' }));
  svg.append(g);
}

// ---------------------------------------------------------------- section 3

function updateMean() {
  const p = Number($('mp').value), a = Number($('ma').value), n = Number($('mn').value);
  $('mp-value').textContent = fix(p, 2); $('ma-value').textContent = fix(a, 2); $('mn-value').textContent = String(n);
  if (!(a > p)) { $('mean-error').textContent = `Choose a level a above p = ${fix(p, 2)}: the bounds here cap the upper tail.`; for (const id of ['kl', 'm-exact', 'm-cheb', 'm-chern']) $(id).textContent = '—'; clear($('meanplot')); return; }
  $('mean-error').textContent = '';
  const S = sampleMeanBounds(p, a, n);
  $('kl').textContent = fix(klBernoulli(a, p), 4); $('m-exact').textContent = prob(S.exact); $('m-cheb').textContent = prob(S.chebyshev); $('m-chern').textContent = prob(S.chernoff);
  const ns = [...new Set(Array.from({ length: 100 }, (_, i) => Math.max(1, Math.round((2000 * (i + 1)) / 100))).concat([1, 2, 5, 10, n]))].sort((x, y) => x - y);
  const R = ns.map(k => sampleMeanBounds(p, a, k)), exact = R.map(o => o.exact);
  const floor = Math.max(1e-300, Math.min(...exact.filter(v => v > 0), ...R.map(o => o.chernoff).filter(v => v > 0)) / 3);
  logPlot($('meanplot'), [{ xs: ns, ys: exact, color: col(0), width: 2.6 }, { xs: ns, ys: R.map(o => o.chebyshev), color: col(2), dash: '9 5' }, { xs: ns, ys: R.map(o => o.chernoff), color: col(5), dash: '3 4' }],
    { W: narrow() ? 520 : 880, H: 340, xLabel: 'n', yFloor: Math.max(floor, 1e-300), marks: [{ x: n, y: S.exact, color: col(0), hollow: true }] });
}

// ---------------------------------------------------------------- practice

let practice = null, practiceN = 1;
export function problemText(p) {
  const law = { poisson: `X ~ Poisson(λ = ${p.P.lambda})`, gamma: p.P.k === 1 ? `X ~ exponential with mean θ = ${p.P.theta}` : `X ~ Gamma(k = ${p.P.k}, θ = ${p.P.theta})`, binom: `X ~ Binomial(n = ${p.P.n}, p = ${p.P.p})` }[p.kind];
  return `${law}, and t = ${p.t}.`;
}
export function solutionText(p) {
  const m = mean(p.kind, p.P), v = variance(p.kind, p.P), C = chernoffClosed(p.kind, p.P, p.t);
  const mgf = { poisson: 'ψ_X(s) = exp(λ(e^s − 1)), so s* = ln(t/λ)', gamma: 'ψ_X(s) = (1 − θs)^(−k) for s < 1/θ, so s* = 1/θ − k/t', binom: 'ψ_X(s) = (1 − p + pe^s)^n, so s* = ln(t(1 − p)/((n − t)p))' }[p.kind];
  return [`m = E[X] = ${fix(m, 4)} and σ² = ${fix(v, 4)}.`,
    `Markov: m/t = ${fix(m, 4)}/${p.t} = ${prob(p.answers.markov)}.`,
    `Chebyshev: σ²/(t − m)² = ${fix(v, 4)}/${fix(p.t - m, 4)}² = ${prob(p.answers.chebyshev)}.`,
    `Chernoff: ${mgf} = ${fix(C.s, 4)}, and ψ_X(s*)e^(−s*t) = ${prob(p.answers.chernoff)}. The exact tail is ${prob(tail(p.kind, p.P, p.t).ge)}.`];
}
function showPractice() {
  practice = practiceProblem(practiceN);
  $('practice-id').textContent = `#${practiceN}`; $('practice-text').textContent = problemText(practice);
  for (const id of ['ans-markov', 'ans-cheb', 'ans-chern']) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-solution').hidden = true;
}

// ---------------------------------------------------------------- wiring

function redrawAll() { updateBounds(); updateIndicator(); updateMean(); }
function init() {
  showSliders();
  $('law').addEventListener('change', () => { setPreset($('law').value); showSliders(); $('c').value = '0'; $('s').value = '0'; updateBounds(); });
  for (const id of ['pn', 'pp', 'plam', 'pk', 'pth', 'psig', 'td', 'q', 'c', 's']) $(id).addEventListener('input', updateBounds);
  $('snap-c').addEventListener('click', () => { const L = readLaw(), t = mean(L.kind, L.P) + Number($('td').value) * Math.sqrt(variance(L.kind, L.P)), c = bestShift(L.kind, L.P, t); if (c != null) { $('c').value = String(c); updateBounds(); } });
  $('snap-s').addEventListener('click', () => { const L = readLaw(), t = mean(L.kind, L.P) + Number($('td').value) * Math.sqrt(variance(L.kind, L.P)), C = chernoffClosed(L.kind, L.P, t); if (C.available && Number.isFinite(C.s)) { $('s').value = String(C.s); updateBounds(); } });
  for (const id of ['ik', 'ie']) $(id).addEventListener('input', updateIndicator);
  for (const id of ['mp', 'ma', 'mn']) $(id).addEventListener('input', updateMean);
  showPractice();
  $('practice-new').addEventListener('click', () => { practiceN++; showPractice(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const A = practice.answers; let right = 0;
    for (const [id, want] of [['ans-markov', A.markov], ['ans-cheb', A.chebyshev], ['ans-chern', A.chernoff]]) {
      const raw = $(id).value.trim().replace('−', '-').replace(/\s*[x×]\s*10\^?/i, 'e'), v = Number(raw), ok = raw !== '' && Number.isFinite(v) && Math.abs(v - want) <= 0.01 * Math.abs(want);
      $(id).setAttribute('aria-invalid', String(!ok)); if (ok) right++;
    }
    $('practice-feedback').textContent = right === 3 ? 'All three correct.' : `${right} of 3 correct.`;
  });
  $('practice-show').addEventListener('click', () => { const sol = $('practice-solution'); sol.replaceChildren(...solutionText(practice).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); sol.hidden = false; });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(redrawAll));
  if (typeof matchMedia === 'function') matchMedia(NARROW).addEventListener('change', redrawAll);
  redrawAll();
}
if (typeof document !== 'undefined') init();
