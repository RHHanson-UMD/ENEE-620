import {
  covarianceFromParams, representation, gaussianDensity, contour, coverageProbability,
  sampleRepresentation, sampleCovariance, empiricalCoverage, derivationSteps,
  practiceProblem, problemText, solutionText, grade,
} from './covariance-engine.js';
import { fitSize, isNarrow, thinTicks, onWidthChange } from './narrow-fit.js';

const $ = id => document.getElementById(id);
const DEFAULTS = { sigma1: 2, sigma2: 1, rho: 0.6, k: 2, mu1: 0, mu2: 0, count: 400, seed: 620 };
const PRESETS = {
  tilted: { sigma1: 2, sigma2: 1, rho: 0.6 }, iso: { sigma1: 1.5, sigma2: 1.5, rho: 0 },
  axis: { sigma1: 2.5, sigma2: 0.75, rho: 0 }, rank1: { sigma1: 2, sigma2: 1, rho: 1 },
  anti: { sigma1: 1.5, sigma2: 1.5, rho: -1 }, 'zero-sd': { sigma1: 2, sigma2: 0, rho: 0 },
  point: { sigma1: 0, sigma2: 0, rho: 0 }, ex1: { sigma1: 1, sigma2: 1, rho: 0.6, k: 2 },
  ex2: { sigma1: 2, sigma2: 1, rho: 1, k: 2 },
};
const sliders = { sigma1: $('sigma1'), sigma2: $('sigma2'), rho: $('rho'), k: $('k-level'), mu1: $('mu1'), mu2: $('mu2') };
const outputs = { sigma1: $('sigma1-value'), sigma2: $('sigma2-value'), rho: $('rho-value'), k: $('k-level-value'), mu1: $('mu1-value'), mu2: $('mu2-value') };
let step = 0;
let current = null;
let lastSeed = DEFAULTS.seed;

const fmt = (n, d = 3) => (Math.abs(n) < 0.5 * 10 ** -d ? 0 : n).toFixed(d);
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const NS = 'http://www.w3.org/2000/svg';
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }

function readSeed() {
  const raw = $('seed').value.trim();
  if (raw === '') return null; // Number('') would silently become seed 0
  const v = Number(raw);
  return Number.isInteger(v) && v >= 0 && v <= 4294967295 ? v : null;
}

/** Square plot with equal axis scales, centred on (cx, cy) with half-width span. */
function drawPlane(svg, { cx, cy, span, labels, samples, curve, arrows, rank }) {
  const keep = [...svg.querySelectorAll('title,desc')];
  svg.replaceChildren(...keep);
  // Narrow screens: draw at the on-screen width (one unit = one pixel), thin the tick labels and put the vertical
  // axis title above the plot, clear of the tick column. Wider screens keep the 440-unit design unchanged.
  const nar = isNarrow(), [S] = fitSize(svg, 440, 440, { minH: 0 });
  svg.setAttribute('viewBox', `0 0 ${S} ${S}`);
  const m = nar ? 48 : 46, W = S - 2 * m;
  const px = x => m + (x - (cx - span)) / (2 * span) * W;
  const py = y => m + ((cy + span) - y) / (2 * span) * W;
  const ink = css('--muted') || '#aab', line = css('--line') || '#444', mint = css('--mint') || '#8be6d9', warm = css('--warm') || '#f2c18c', violet = css('--violet') || '#b6a5fa';
  const tick = niceStep(span);
  const g = el('g', { 'aria-hidden': 'true' });
  const xs = [], ys = [];
  for (let v = Math.ceil((cx - span) / tick) * tick; v <= cx + span + 1e-9; v += tick) xs.push(v);
  for (let v = Math.ceil((cy - span) / tick) * tick; v <= cy + span + 1e-9; v += tick) ys.push(v);
  const wide = list => Math.max(...list.map(v => String(+v.toFixed(2)).length)) * 7 + 8;
  const near = (list, c) => list.reduce((a, b) => (Math.abs(b - c) < Math.abs(a - c) ? b : a), list[0]);
  const centreOf = (list, c) => (list.some(v => Math.abs(v) < 1e-9) ? 0 : near(list, c));
  const xl = nar ? thinTicks(xs, px, wide(xs), centreOf(xs, cx)) : xs, yl = nar ? thinTicks(ys, py, 16, centreOf(ys, cy)) : ys;
  for (const v of xs) {
    g.append(el('line', { x1: px(v), y1: m, x2: px(v), y2: S - m, stroke: line, 'stroke-width': Math.abs(v) < 1e-9 ? 1.6 : 0.8 }));
    if (xl.includes(v)) g.append(el('text', { x: px(v), y: S - m + 16, 'text-anchor': 'middle', fill: ink, 'font-size': 11 }, +v.toFixed(2)));
  }
  for (const v of ys) {
    g.append(el('line', { x1: m, y1: py(v), x2: S - m, y2: py(v), stroke: line, 'stroke-width': Math.abs(v) < 1e-9 ? 1.6 : 0.8 }));
    if (yl.includes(v)) g.append(el('text', { x: m - 6, y: py(v) + 4, 'text-anchor': 'end', fill: ink, 'font-size': 11 }, +v.toFixed(2)));
  }
  g.append(el('text', { x: S / 2, y: S - 8, 'text-anchor': 'middle', fill: ink, 'font-size': 13 }, labels[0]));
  if (nar) g.append(el('text', { x: m + 4, y: m - 10, 'text-anchor': 'start', fill: ink, 'font-size': 13 }, labels[1]));
  else g.append(el('text', { x: 14, y: S / 2, 'text-anchor': 'middle', fill: ink, 'font-size': 13, transform: `rotate(-90 14 ${S / 2})` }, labels[1]));
  const clip = `clip-${svg.id}`;
  const defs = el('defs');
  const cp = el('clipPath', { id: clip }); cp.append(el('rect', { x: m, y: m, width: W, height: W })); defs.append(cp);
  const mk = el('marker', { id: `arrow-${svg.id}`, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' });
  mk.append(el('path', { d: 'M0,0 L10,5 L0,10 z', fill: violet })); defs.append(mk);
  g.append(defs);
  const body = el('g', { 'clip-path': `url(#${clip})` });
  if (curve.length) {
    if (rank === 0) body.append(el('circle', { cx: px(curve[0][0]), cy: py(curve[0][1]), r: 6, fill: 'none', stroke: warm, 'stroke-width': 2.5 }));
    else body.append(el('polyline', { points: curve.map(p => `${px(p[0]).toFixed(2)},${py(p[1]).toFixed(2)}`).join(' '), fill: 'none', stroke: warm, 'stroke-width': rank === 1 ? 4 : 2.5 }));
  }
  for (const p of samples) body.append(el('circle', { cx: px(p[0]), cy: py(p[1]), r: 2.3, fill: mint, opacity: 0.6 }));
  for (const a of arrows) {
    body.append(el('line', { x1: px(a.from[0]), y1: py(a.from[1]), x2: px(a.to[0]), y2: py(a.to[1]), stroke: violet, 'stroke-width': 2.2, 'stroke-dasharray': '6 4', 'marker-end': `url(#arrow-${svg.id})` }));
    // Put the label just beyond the arrow tip, along the arrow direction, so short arrows do not collide.
    const dx = px(a.to[0]) - px(a.from[0]), dy = py(a.to[1]) - py(a.from[1]), len = Math.hypot(dx, dy) || 1;
    body.append(el('text', { x: px(a.to[0]) + 16 * dx / len, y: py(a.to[1]) + 16 * dy / len + 4, 'text-anchor': 'middle', fill: violet, 'font-size': 12, 'font-weight': 700, 'paint-order': 'stroke', stroke: css('--bg') || '#0d141f', 'stroke-width': 3 }, a.label));
  }
  g.append(body);
  svg.append(g);
}
function niceStep(span) { const raw = span / 2.5, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; }

function params() {
  return { sigma1: +sliders.sigma1.value, sigma2: +sliders.sigma2.value, rho: +sliders.rho.value, k: +sliders.k.value, mu: [+sliders.mu1.value, +sliders.mu2.value], count: +$('count').value };
}

function update() {
  for (const [key, out] of Object.entries(outputs)) out.textContent = Number(sliders[key].value).toFixed(2);
  const p = params();
  const typed = readSeed();
  $('seed').setAttribute('aria-invalid', typed == null ? 'true' : 'false');
  if (typed != null) lastSeed = typed;
  const seed = lastSeed;
  const R = covarianceFromParams(p);
  const rep = representation(R);
  current = { R, rep, mu: p.mu };
  const samples = sampleRepresentation(p.mu, rep, p.count, seed);
  const zc = sampleCovariance(samples.map(s => s.z));
  const detR = R[0][0] * R[1][1] - R[0][1] * R[1][0];
  $('eigs').textContent = `${fmt(rep.lambda[0])}, ${fmt(rep.lambda[1])}`;
  $('rank').textContent = `${rep.rank} / ${fmt(Math.max(0, detR))}`;
  $('angle').textContent = rep.rank === 0 ? 'any' : (Math.abs(rep.lambda[0] - rep.lambda[1]) < 1e-12 ? 'any (repeated)' : `${fmt(rep.theta * 180 / Math.PI, 1)}°`);
  $('detp').textContent = fmt(Math.abs(rep.detP));
  $('coverage-theory').textContent = fmt(coverageProbability(p.k, rep.rank));
  $('coverage-sample').textContent = fmt(empiricalCoverage(samples, rep, p.k));
  $('zcov').textContent = `[[${fmt(zc.cov[0][0], 2)}, ${fmt(zc.cov[0][1], 2)}], [${fmt(zc.cov[1][0], 2)}, ${fmt(zc.cov[1][1], 2)}]]`;
  const dens = gaussianDensity(p.mu, p.mu, R);
  $('density').textContent = dens == null ? 'none (singular)' : fmt(dens, 4);
  const zeroSd = p.sigma1 === 0 || p.sigma2 === 0;
  const notes = typed == null ? [`Seed must be a whole number from 0 to 4294967295; still using seed ${lastSeed}.`] : [];
  if (rep.rank === 2) notes.push(`R is positive definite, so X has a joint density. P(inside the k = ${p.k.toFixed(1)} ellipse) = 1 − exp(−k²/2).`);
  if (rep.rank === 1) notes.push(`R is singular with rank 1: every sample lies on a line through μ along q₁, Z₂ is identically 0, and there is no joint density. Coverage is now P(|Z₁| ≤ k), a one-dimensional probability.`);
  if (rep.rank === 0) notes.push('R = 0: X equals μ with probability one. Both Z components are constant.');
  if (rep.belowTolerance) notes.push(`A computed eigenvalue (${rep.lambdaComputed.find(l => l > 0 && l <= rep.tolerance).toExponential(2)}) is positive but at or below the tolerance ${rep.tolerance.toExponential(1)}, so it is treated as zero: the rank shown is the numerical rank.`);
  if (zeroSd) notes.push('With a zero standard deviation the correlation coefficient ρ is undefined; the ρ slider has no effect on R.');
  $('status').textContent = notes.join(' ');

  const s1 = Math.sqrt(rep.lambda[0]);
  const spanX = Math.max(1, 1.12 * Math.max(3, p.k) * s1);
  const xArrows = [];
  for (let i = 0; i < rep.rank; i++) {
    const L = Math.sqrt(rep.lambda[i]), q = [rep.Q[0][i], rep.Q[1][i]];
    xArrows.push({ from: p.mu, to: [p.mu[0] + L * q[0], p.mu[1] + L * q[1]], label: `√λ${i + 1}q${i + 1}` });
  }
  drawPlane($('x-plot'), { cx: p.mu[0], cy: p.mu[1], span: spanX, labels: ['x₁', 'x₂'], samples: samples.map(s => s.x), curve: contour(p.mu, rep, p.k, 120), arrows: xArrows, rank: rep.rank });
  const zCurve = [];
  for (let i = 0; i <= 120; i++) { const t = 2 * Math.PI * i / 120; zCurve.push([rep.rank >= 1 ? p.k * Math.cos(t) : 0, rep.rank >= 2 ? p.k * Math.sin(t) : 0]); }
  const zArrows = [];
  for (let i = 0; i < rep.rank; i++) zArrows.push({ from: [0, 0], to: i === 0 ? [1, 0] : [0, 1], label: `e${i + 1}` });
  drawPlane($('z-plot'), { cx: 0, cy: 0, span: 3.6, labels: ['z₁', 'z₂'], samples: samples.map(s => s.z), curve: zCurve, arrows: zArrows, rank: rep.rank });
  $('x-plot-desc').textContent = `${p.count} samples. Eigenvalues ${fmt(rep.lambda[0])} and ${fmt(rep.lambda[1])}, rank ${rep.rank}.`;
  $('z-plot-desc').textContent = `Same samples in independent coordinates; sample covariance ${$('zcov').textContent}.`;
  renderStep();
}

function renderStep() {
  if (!current) return;
  const steps = derivationSteps(current.R, current.mu);
  step = Math.min(Math.max(step, 0), steps.length - 1);
  const s = steps[step];
  $('step-count').textContent = `STEP ${step + 1} OF ${steps.length}`;
  $('step-title').textContent = s.title;
  $('step-formula').textContent = s.formula;
  $('step-detail').textContent = s.detail;
  $('step-prev').disabled = step === 0;
  $('step-next').disabled = step === steps.length - 1;
  const dots = $('step-dots');
  if (dots.children.length !== steps.length) {
    dots.replaceChildren(...steps.map((st, i) => { const li = document.createElement('li'); const b = document.createElement('button'); b.type = 'button'; b.textContent = String(i + 1); b.setAttribute('aria-label', `Go to step ${i + 1}: ${st.title}`); b.addEventListener('click', () => { step = i; renderStep(); }); li.append(b); return li; }));
  }
  [...dots.querySelectorAll('button')].forEach((b, i) => { if (i === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
}

function applyPreset(values) {
  for (const [key, v] of Object.entries(values)) if (sliders[key]) sliders[key].value = v;
  document.querySelectorAll('[data-preset]').forEach(b => b.setAttribute('aria-pressed', 'false'));
  update();
}

// ---- Practice ----
let problemSeed = 1;
let hintsShown = 0;
function showProblem() {
  const pr = practiceProblem(problemSeed);
  $('practice-id').textContent = `#${problemSeed}`;
  $('practice-matrix').textContent = problemText(pr);
  for (const id of ['ans-l1', 'ans-l2', 'ans-det', 'ans-rank']) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = '';
  $('practice-hints').replaceChildren();
  $('practice-solution').hidden = true;
  hintsShown = 0;
  return pr;
}
let problem = null;
function hintsFor(pr) {
  const [[a, b], [, c]] = pr.R;
  return [
    `det R = r₁₁r₂₂ − r₁₂² = ${a}·${c} − (${b})².`,
    `Eigenvalues solve λ² − (${a + c})λ + ${pr.answers.det} = 0, so λ = (trace ± √(trace² − 4·det)) / 2.`,
    'The rank is the number of nonzero eigenvalues; it is 2 exactly when det R > 0.',
  ];
}
function init() {
  for (const s of Object.values(sliders)) s.addEventListener('input', update);
  $('count').addEventListener('change', update);
  $('seed').addEventListener('input', update);
  $('resample').addEventListener('click', () => { const s = readSeed() ?? DEFAULTS.seed; $('seed').value = (s + 1) % 4294967296; update(); });
  $('reset').addEventListener('click', () => { $('seed').value = DEFAULTS.seed; $('count').value = DEFAULTS.count; step = 0; applyPreset({ sigma1: DEFAULTS.sigma1, sigma2: DEFAULTS.sigma2, rho: DEFAULTS.rho, k: DEFAULTS.k, mu1: DEFAULTS.mu1, mu2: DEFAULTS.mu2 }); });
  document.querySelectorAll('[data-preset]').forEach(b => { b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => { applyPreset(PRESETS[b.dataset.preset]); b.setAttribute('aria-pressed', 'true'); }); });
  document.querySelectorAll('[data-load]').forEach(b => b.addEventListener('click', () => { applyPreset(PRESETS[b.dataset.load]); $('experiment').scrollIntoView({ block: 'start' }); sliders.sigma1.focus({ preventScroll: true }); }));
  $('step-prev').addEventListener('click', () => { step--; renderStep(); });
  $('step-next').addEventListener('click', () => { step++; renderStep(); });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(update));

  problem = showProblem();
  $('practice-new').addEventListener('click', () => { problemSeed = (problemSeed + 1) % 4294967296; problem = showProblem(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ids = ['ans-l1', 'ans-l2', 'ans-det', 'ans-rank'], checks = grade(problem.answers, ids.map(id => $(id).value));
    ids.forEach((id, i) => $(id).setAttribute('aria-invalid', checks[i] ? 'false' : 'true'));
    const right = checks.filter(Boolean).length;
    const wrong = ['λ₁', 'λ₂', 'det R', 'rank'].filter((_, i) => !checks[i]);
    $('practice-feedback').textContent = right === 4 ? 'All four correct.' : `${right} of 4 correct. Check: ${wrong.join(', ')}${hintsShown < 3 ? '. Try a hint' : ''}.`;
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
  onWidthChange([$('x-plot'), $('z-plot')], update);
}
init();
