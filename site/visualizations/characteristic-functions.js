// Controller for the characteristic-functions lesson. All mathematics lives in cf-engine.js.
import {
  cabs, law, LAWS, lognormal, gaussianMgf, derivativeMoments, affineCf, draws, empiricalCf, pair, sliceCf, sliceMoments,
  invertDensity, histogram, sumCheck, practiceProblem,
} from './cf-engine.js';
import { createUniform } from './prng.js';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
export const DEFAULTS = { law: 'exponential', plam: 1.5, pbeta: 0.8, pn: 6, pp: 0.35, pgam: 1, u: 1.2, hexp: -2, aa: -1.5, ab: 1, pair: 'exponential', sang: 30, slen: 1, sb: 0, sumx: 'exponential', sumy: 'uniform', sumseed: 21 };
export const AFFINE_DRAWS = 4000, SLICE_DRAWS = 20000, SUM_DRAWS = 20000;
const INVERSION = { V: 300, steps: 6000 };

const minus = s => String(s).replace(/-/g, '−');
export const fmt = (v, d = 3) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
export const cfmt = ([re, im], d = 3) => { const r = fmt(re, d), i = fmt(Math.abs(im), d); return Math.abs(im) < 0.5 * 10 ** -d ? r : `${r} ${im < 0 ? '−' : '+'} ${i}i`; };
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const col = i => css(`--cf${i}`) || ['#e8eef7', '#8be6d9', '#f2c18c', '#b6a5fa', '#f59ab5'][i];
const ink = () => css('--muted') || '#aab', line = () => css('--line') || '#333';
const NARROW = '(max-width: 650px)';
const narrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;
const fs = () => (narrow() ? 1.45 : 1);
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clear(svg) { [...svg.childNodes].forEach(n => { if (n.nodeName !== 'title' && n.nodeName !== 'desc') n.remove(); }); }
const pathOf = pts => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');

/** Axes with ticks; returns pixel maps. */
function frame(svg, W, H, { x0, x1, y0, y1, xlabel = '', ylabel = '', xticks, yticks, l = 46 }) {
  clear(svg); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const r = 12, t = 12, b = 34, px = x => l + (x - x0) / (x1 - x0) * (W - l - r), py = y => t + (y1 - y) / (y1 - y0) * (H - t - b), g = el('g', { 'aria-hidden': 'true' });
  const yz = py(Math.min(y1, Math.max(y0, 0))); g.append(el('line', { x1: l, x2: W - r, y1: yz, y2: yz, stroke: line(), 'stroke-width': 1.2 }));
  if (x0 <= 0 && x1 >= 0) g.append(el('line', { x1: px(0), x2: px(0), y1: t, y2: H - b, stroke: line(), 'stroke-width': 1.2 }));
  for (const v of xticks ?? [x0, (x0 + x1) / 2, x1]) g.append(el('text', { x: px(v), y: H - b + 16 * fs(), 'text-anchor': 'middle', 'font-size': 11 * fs(), fill: ink() }, fmt(v, Number.isInteger(v) ? 0 : 1)));
  for (const v of yticks ?? [y0, (y0 + y1) / 2, y1]) g.append(el('text', { x: l - 6, y: py(v) + 4, 'text-anchor': 'end', 'font-size': 11 * fs(), fill: ink() }, fmt(v, Number.isInteger(v) ? 0 : 1)));
  if (xlabel) g.append(el('text', { x: W - r, y: H - 4, 'text-anchor': 'end', 'font-size': 12 * fs(), fill: ink() }, xlabel));
  if (ylabel) g.append(el('text', { x: l + 6, y: t + 12 * fs(), 'font-size': 12 * fs(), fill: ink() }, ylabel));
  svg.append(g);
  return { g, px, py };
}
const curve = (g, F, xs, f, color, dash) => g.append(el('path', { d: pathOf(xs.map(x => [F.px(x), F.py(f(x))])), fill: 'none', stroke: color, 'stroke-width': 2.2, ...(dash ? { 'stroke-dasharray': dash } : {}) }));
const grid = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);

// ---------------------------------------------------------------- the current law

export function readLaw() {
  const key = $('law').value;
  const params = key === 'exponential' ? { lambda: +$('plam').value } : key === 'laplace' ? { beta: +$('pbeta').value } : key === 'binomial' ? { n: +$('pn').value, p: +$('pp').value } : key === 'cauchy' ? { gamma: +$('pgam').value } : {};
  return law(key, params);
}
function lawControls() {
  const key = $('law').value;
  document.querySelectorAll('[data-law]').forEach(l => { l.hidden = !l.dataset.law.split(' ').includes(key); });
  for (const id of ['plam', 'pbeta', 'pn', 'pp', 'pgam', 'u']) $(`${id}-value`).textContent = minus($(id).value);
}

// ---------------------------------------------------------------- 01 the curve

function updateCurve(L) {
  const u = +$('u').value, us = grid(-12, 12, 960), vals = us.map(L.cf), now = L.cf(u);
  $('phi-u').textContent = cfmt(now); $('phi-abs').textContent = fmt(cabs(now)); $('phi-0').textContent = cfmt(L.cf(0));
  $('phi-max').textContent = fmt(Math.max(...vals.map(cabs)));
  const P = frame($('plane'), 440, 400, { x0: -1.25, x1: 1.25, y0: -1.15, y1: 1.15, xlabel: 'Re', ylabel: 'Im', xticks: [-1, 0, 1], yticks: [-1, 0, 1] });
  P.g.append(el('ellipse', { cx: P.px(0), cy: P.py(0), rx: P.px(1) - P.px(0), ry: P.py(0) - P.py(1), fill: 'none', stroke: ink(), 'stroke-dasharray': '5 5' }));
  P.g.append(el('path', { d: pathOf(vals.map(([a, b]) => [P.px(a), P.py(b)])), fill: 'none', stroke: col(1), 'stroke-width': 2 }));
  P.g.append(el('circle', { cx: P.px(now[0]), cy: P.py(now[1]), r: 6, fill: 'none', stroke: col(2), 'stroke-width': 2.5 }));
  const R = frame($('reim'), 440, 400, { x0: -12, x1: 12, y0: -1.1, y1: 1.1, xlabel: 'u', xticks: [-12, -6, 0, 6, 12], yticks: [-1, 0, 1] });
  R.g.append(el('path', { d: pathOf(us.map((x, i) => [R.px(x), R.py(vals[i][0])])), fill: 'none', stroke: col(1), 'stroke-width': 2 }));
  R.g.append(el('path', { d: pathOf(us.map((x, i) => [R.px(x), R.py(vals[i][1])])), fill: 'none', stroke: col(3), 'stroke-width': 2, 'stroke-dasharray': '7 5' }));
  R.g.append(el('line', { x1: R.px(u), x2: R.px(u), y1: R.py(1.1), y2: R.py(-1.1), stroke: col(2), 'stroke-width': 1.5, 'stroke-dasharray': '3 4' }));
}

// ---------------------------------------------------------------- 02 moments

export function momentReadout(L, h) {
  const D = derivativeMoments(L.cf, h), m1 = L.moment(1), m2 = L.moment(2);
  return { D, m1, m2, kink: Math.abs(D.right[0] - D.left[0]) > 0.05 * Math.max(1, Math.abs(D.left[0])) };
}
function updateMoments(L) {
  const hx = +$('hexp').value, h = 10 ** hx; $('hexp-value').textContent = minus(hx.toFixed(1));
  const { D, m1, m2 } = momentReadout(L, h);
  $('m1').textContent = `${Number.isNaN(m1) ? 'does not exist' : fmt(m1, 4)}, ${fmt(D.mean, 4)}`;
  $('m2').textContent = `${Number.isNaN(m2) ? 'does not exist' : fmt(m2, 4)}, ${fmt(D.second, 4)}`;
  $('slopes').textContent = `${fmt(D.right[0], 4)}, ${fmt(D.left[0], 4)}`;
  $('mom-status').textContent = L.key === 'cauchy'
    ? `As h shrinks, the one-sided slopes approach −γ and +γ (γ = ${fmt(L.params.gamma, 2)}) instead of coming together: φ is not differentiable at 0, and E[X] does not exist. The central difference reads 0 only because the kink is symmetric, and the second difference grows like 2γ/h.`
    : `Both difference quotients approach the exact moments as h shrinks; their error is of order h².`;
  const span = Math.max(1, 3 * h), us = grid(-span, span, 400), lo = Math.min(...us.map(u => Math.min(L.cf(u)[0], L.cf(u)[1]))), hi = 1.05;
  const F = frame($('zoom'), 880, 300, { x0: -span, x1: span, y0: Math.min(-0.1, lo - 0.05), y1: hi, xlabel: 'u', xticks: [-span, 0, span] });
  curve(F.g, F, us, u => L.cf(u)[0], col(1)); curve(F.g, F, us, u => L.cf(u)[1], col(3), '7 5');
  for (const s of [h, -h]) F.g.append(el('line', { x1: F.px(0), y1: F.py(1), x2: F.px(s), y2: F.py(L.cf(s)[0]), stroke: col(2), 'stroke-width': 2, 'stroke-dasharray': '2 4' }));
}

// ---------------------------------------------------------------- 03 affine maps

function updateAffine(L) {
  const a = +$('aa').value, b = +$('ab').value; $('aa-value').textContent = minus(a); $('ab-value').textContent = minus(b);
  const f = affineCf(L.cf, a, b), ys = draws(L.sample, AFFINE_DRAWS, 7).map(x => a * x + b), vs = grid(-4, 4, 400), dots = grid(-4, 4, 32);
  const m1 = L.moment(1);
  $('a-mean').textContent = Number.isNaN(m1) ? 'does not exist' : fmt(a * m1 + b, 3);
  const gaps = dots.map(v => { const e = empiricalCf(ys, v), t = f(v); return cabs([e[0] - t[0], e[1] - t[1]]); });
  $('a-gap').textContent = `${fmt(Math.max(...gaps), 3)} (${AFFINE_DRAWS} draws)`;
  const F = frame($('affplot'), 880, 320, { x0: -4, x1: 4, y0: -1.1, y1: 1.1, xlabel: 'v', xticks: [-4, -2, 0, 2, 4], yticks: [-1, 0, 1] });
  curve(F.g, F, vs, v => cabs(f(v)), line(), '1 0');
  curve(F.g, F, vs, v => f(v)[0], col(1)); curve(F.g, F, vs, v => f(v)[1], col(3), '7 5');
  for (const v of dots) { const e = empiricalCf(ys, v); F.g.append(el('circle', { cx: F.px(v), cy: F.py(e[0]), r: 3, fill: col(1) })); F.g.append(el('circle', { cx: F.px(v), cy: F.py(e[1]), r: 3, fill: col(3) })); }
}

// ---------------------------------------------------------------- 04 slices

export function sliceState() {
  const ang = +$('sang').value * Math.PI / 180, len = +$('slen').value, a = [len * Math.cos(ang), len * Math.sin(ang)].map(v => (Math.abs(v) < 1e-12 ? 0 : v));
  return { pr: pair($('pair').value), a, b: +$('sb').value };
}
function heatColor(t) { // 0 → dark, 1 → bright mint
  const lo = [24, 30, 44], hi = [139, 230, 217], c = lo.map((v, i) => Math.round(v + (hi[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
function updateSlice() {
  for (const id of ['sang', 'slen', 'sb']) $(`${id}-value`).textContent = minus($(id).value);
  const { pr, a, b } = sliceState(), M = sliceMoments(pr, a, b), f = sliceCf(pr, a, b);
  $('s-a').textContent = `(${fmt(a[0], 2)}, ${fmt(a[1], 2)})`; $('s-mv').textContent = `${fmt(M.mean, 3)}, ${fmt(M.variance, 3)}`;
  // heat map
  const svg = $('heat'); clear(svg); const S = 400, n = 48, cell = S / n, U = 6, g = el('g', { 'aria-hidden': 'true' });
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const u1 = -U + (i + 0.5) * 2 * U / n, u2 = U - (j + 0.5) * 2 * U / n;
    g.append(el('rect', { x: i * cell, y: j * cell, width: cell + 0.5, height: cell + 0.5, fill: heatColor(cabs(pr.cf(u1, u2))) }));
  }
  const toPx = (u1, u2) => [(u1 + U) / (2 * U) * S, (U - u2) / (2 * U) * S], ext = 2 * U / Math.max(1e-9, Math.hypot(...a));
  const [x1, y1] = toPx(-ext * a[0], -ext * a[1]), [x2, y2] = toPx(ext * a[0], ext * a[1]), [rx, ry] = toPx(a[0], a[1]);
  g.append(el('line', { x1, y1, x2, y2, stroke: col(2), 'stroke-width': 2.5 }));
  g.append(el('circle', { cx: rx, cy: ry, r: 6, fill: 'none', stroke: col(2), 'stroke-width': 2.5 }));
  svg.append(g);
  // density
  const r = createUniform(13), ys = Array.from({ length: SLICE_DRAWS }, () => { const x = pr.sample(r); return a[0] * x[0] + a[1] * x[1] + b; });
  const sd = Math.sqrt(M.variance), lo = M.mean - 4 * sd, hi = M.mean + 4 * sd, H = histogram(ys, lo, hi, 40), inv = invertDensity(f, H.map(h => h.x), INVERSION);
  const fine = grid(lo, hi, 160), invFine = invertDensity(f, fine, INVERSION), top = Math.max(...H.map(h => h.density), ...invFine) * 1.1;
  const gap = Math.max(...H.map((h, i) => Math.abs(h.density - inv[i])));
  $('s-gap').textContent = `${fmt(gap, 3)} (density units; peak ${fmt(top / 1.1, 3)})`;
  $('slice-status').textContent = Math.abs(a[0]) < 1e-9 || Math.abs(a[1]) < 1e-9 ? 'Only one coordinate enters Y, so φ_Y is a slice along an axis.' : '';
  const F = frame($('dens'), 440, 400, { x0: lo, x1: hi, y0: 0, y1: top, xlabel: 'y', yticks: [0, top / 2, top].map(v => +v.toFixed(2)) });
  const bw = F.px(lo + (hi - lo) / 40) - F.px(lo);
  H.forEach(h => F.g.append(el('rect', { x: F.px(h.x) - bw / 2, y: F.py(h.density), width: Math.max(0, bw - 1), height: Math.max(0, F.py(0) - F.py(h.density)), fill: col(3), opacity: 0.55 })));
  F.g.append(el('path', { d: pathOf(fine.map((y, i) => [F.px(y), F.py(Math.max(0, Math.min(top, invFine[i])))])), fill: 'none', stroke: col(1), 'stroke-width': 2.4 }));
}

// ---------------------------------------------------------------- 05 sums

export function sumLaws() { return [law($('sumx').value), law($('sumy').value)]; }
function updateSums() {
  const seed = Number($('sumseed').value);
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) { $('sum-error').textContent = 'The seed must be a whole number from 0 to 4294967295.'; return; }
  $('sum-error').textContent = '';
  const [A, B] = sumLaws(), us = grid(-4, 4, 40), res = sumCheck(A, B, { n: SUM_DRAWS, seed, us });
  $('sum-n').textContent = String(res.n); $('sum-gap').textContent = fmt(res.maxGap, 3);
  const fine = grid(-4, 4, 400), prod = u => { const p = A.cf(u), q = B.cf(u); return [p[0] * q[0] - p[1] * q[1], p[0] * q[1] + p[1] * q[0]]; };
  const F = frame($('sumplot'), 880, 320, { x0: -4, x1: 4, y0: -1.1, y1: 1.1, xlabel: 'u', xticks: [-4, -2, 0, 2, 4], yticks: [-1, 0, 1] });
  curve(F.g, F, fine, u => prod(u)[0], col(1)); curve(F.g, F, fine, u => prod(u)[1], col(3), '7 5');
  for (const row of res.rows) { F.g.append(el('circle', { cx: F.px(row.u), cy: F.py(row.empirical[0]), r: 3, fill: col(1) })); F.g.append(el('circle', { cx: F.px(row.u), cy: F.py(row.empirical[1]), r: 3, fill: col(3) })); }
}

// ---------------------------------------------------------------- 06 MGF strips

export function mgfRows(L) {
  const keyed = Object.keys(LAWS).map(k => { const M = k === L.key ? L : law(k); return { label: M.key === 'cauchy' ? 'Cauchy' : LAWS[k].label, dom: M.mgf }; });
  return [...keyed, { label: 'Standard Gaussian', dom: gaussianMgf() }, { label: 'Lognormal, σ = 0.7', dom: lognormal(0, 0.7).mgf }];
}
function updateMgf(L) {
  const rows = mgfRows(L), W = 880, H = 330, l = narrow() ? 250 : 190, r = 16, t = 14, S = 3, px = s => l + (s + S) / (2 * S) * (W - l - r), rowH = (H - t - 34) / rows.length;
  const svg = $('strip'); clear(svg); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); const g = el('g', { 'aria-hidden': 'true' });
  for (const s of [-3, -2, -1, 0, 1, 2, 3]) { g.append(el('line', { x1: px(s), x2: px(s), y1: t, y2: H - 34, stroke: line(), 'stroke-width': s === 0 ? 1.4 : 0.6 })); g.append(el('text', { x: px(s), y: H - 14, 'text-anchor': 'middle', 'font-size': 11 * fs(), fill: ink() }, minus(s))); }
  g.append(el('text', { x: W - r, y: H - 2, 'text-anchor': 'end', 'font-size': 12 * fs(), fill: ink() }, 's'));
  rows.forEach((row, i) => {
    const y = t + (i + 0.5) * rowH, { lo, hi, loClosed, hiClosed } = row.dom, a = Math.max(-S, lo), b = Math.min(S, hi);
    g.append(el('text', { x: l - 10, y: y + 4, 'text-anchor': 'end', 'font-size': 12 * fs(), fill: ink() }, row.label));
    if (b > a) g.append(el('line', { x1: px(a), x2: px(b), y1: y, y2: y, stroke: col(1), 'stroke-width': 6, 'stroke-linecap': 'butt' }));
    for (const [v, closed] of [[lo, loClosed], [hi, hiClosed]]) if (Number.isFinite(v) && Math.abs(v) <= S) g.append(el('circle', { cx: px(v), cy: y, r: 6, fill: closed ? col(1) : 'none', stroke: col(1), 'stroke-width': 2.5 }));
  });
  svg.append(g);
  const LN = lognormal(0, 0.7);
  $('ln-rows').replaceChildren(...[1, 2, 3, 4, 5, 6].map(k => { const tr = document.createElement('tr'), a = document.createElement('td'), b = document.createElement('td'); a.textContent = String(k); b.textContent = fmt(LN.moment(k), 3); tr.append(a, b); return tr; }));
}

// ---------------------------------------------------------------- practice

const LAW_TEXT = { exponential: p => `X is exponential with rate λ = ${p.lambda}`, laplace: p => `X is Laplace with mean 0 and scale β = ${p.beta}, density e^{−|x|/β}/(2β)`, uniform: () => 'X is uniform on [−1, 1]', binomial: p => `X is the sum of ${p.n} independent Bernoulli(${p.p}) variables` };
export const problemText = P => `${LAW_TEXT[P.kind](P.params)}, and Y = ${minus(P.a)}X ${P.b < 0 ? '−' : '+'} ${Math.abs(P.b)}. Take v₀ = ${P.v0}.`;
export function solutionText(P) {
  const L = law(P.kind, P.params), m1 = L.moment(1), v = L.moment(2) - m1 * m1, av = P.a * P.v0;
  const cfText = { exponential: `|φ_X(w)| = 1/√(1 + (w/λ)²)`, laplace: 'φ_X(w) = 1/(1 + β²w²)', uniform: 'φ_X(w) = sin w / w', binomial: '|φ_X(w)| = |1 − p + p e^{iw}|ⁿ' }[P.kind];
  return [`E[X] = ${fmt(m1, 4)} and Var X = ${fmt(v, 4)}, so E[Y] = aE[X] + b = ${fmt(P.answers.mean, 4)} and Var Y = a²Var X = ${fmt(P.answers.variance, 4)}.`,
    `|φ_Y(v₀)| = |e^{ibv₀}φ_X(av₀)| = |φ_X(${fmt(av, 2)})|: the shift only contributes a phase.`,
    `With ${cfText}, this is ${fmt(P.answers.modulus, 4)}.`];
}
let practice = null, practiceN = 1;
function showPractice() {
  practice = practiceProblem(practiceN);
  $('practice-id').textContent = `#${practiceN}`; $('practice-text').textContent = problemText(practice);
  for (const id of ['ans-mean', 'ans-var', 'ans-mod']) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-solution').hidden = true;
}
export function grade(answers, raw) {
  return ['mean', 'variance', 'modulus'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 0.005 * Math.max(Math.abs(answers[k]), 0.01); });
}

// ---------------------------------------------------------------- wiring

function updateLawPanels() {
  lawControls();
  let L; try { L = readLaw(); $('law-error').textContent = ''; } catch (e) { $('law-error').textContent = e.message; return; }
  updateCurve(L); updateMoments(L); updateAffine(L); updateMgf(L);
}
function redrawAll() { updateLawPanels(); updateSlice(); updateSums(); }
function init() {
  $('law').addEventListener('change', updateLawPanels);
  for (const id of ['plam', 'pbeta', 'pn', 'pp', 'pgam']) $(id).addEventListener('input', updateLawPanels);
  $('u').addEventListener('input', () => { lawControls(); try { updateCurve(readLaw()); } catch (e) { $('law-error').textContent = e.message; } });
  $('hexp').addEventListener('input', () => { try { updateMoments(readLaw()); } catch (e) { $('law-error').textContent = e.message; } });
  $('to-cauchy').addEventListener('click', () => { $('law').value = 'cauchy'; updateLawPanels(); });
  for (const id of ['aa', 'ab']) $(id).addEventListener('input', () => { try { updateAffine(readLaw()); } catch (e) { $('law-error').textContent = e.message; } });
  $('pair').addEventListener('change', updateSlice);
  for (const id of ['sang', 'slen', 'sb']) $(id).addEventListener('input', updateSlice);
  for (const id of ['sumx', 'sumy']) $(id).addEventListener('change', updateSums);
  $('sumseed').addEventListener('input', updateSums);
  showPractice();
  $('practice-new').addEventListener('click', () => { practiceN++; showPractice(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ok = grade(practice.answers, ['ans-mean', 'ans-var', 'ans-mod'].map(id => $(id).value));
    ['ans-mean', 'ans-var', 'ans-mod'].forEach((id, i) => $(id).setAttribute('aria-invalid', String(!ok[i])));
    const right = ok.filter(Boolean).length; $('practice-feedback').textContent = right === 3 ? 'All three correct.' : `${right} of 3 correct.`;
  });
  $('practice-show').addEventListener('click', () => { const sol = $('practice-solution'); sol.replaceChildren(...solutionText(practice).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); sol.hidden = false; });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(redrawAll));
  if (typeof matchMedia === 'function') matchMedia(NARROW).addEventListener('change', redrawAll);
  redrawAll();
}
if (typeof document !== 'undefined') init();
