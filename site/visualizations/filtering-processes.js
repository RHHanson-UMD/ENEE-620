// Controller for the filtering-processes lesson. All mathematics lives in filter-engine.js.
import { INPUTS, FILTERS, inputModel, filterModel, outputPower, outputPowerNumeric, simulatePath, resonance, resonanceRecord, bartlett, periodogramMean, K_CHOICES, RECORD, practiceProblem, problemText, solutionText, grade, PRACTICE_FIELDS } from './filter-engine.js';
import { axisTicks } from './axis-ticks.js';

const $ = id => document.getElementById(id);
const SVGNS = 'http://www.w3.org/2000/svg';
/** Notation used in readouts and status lines, kept in one place. */
export const SYMBOLS = { SX: 'S_X', SY: 'S_Y', RY: 'R_Y', H2: '|H|²', BN: 'B_N', N0half: 'N₀/2', perp: '⊥' };
export const DEFAULTS = { inx: 'white', flt: 'rc', n0h: 0.4, inP: 2, ina: 6, inB: 4, fc: 2, f0: 5, bw: 2, L: 0.25, tflt: 'ar', ta: 0.7, tL: 5, ts2: 0.5, tn: '2000', tseed: 4, er: 0.9, eth: 0.3, ek: '8', eseed: 5 };
const IN_IDS = { N0h: 'n0h', P: 'inP', a: 'ina', B: 'inB' }, FILTER_IDS = { fc: 'fc', f0: 'f0', W: 'bw', L: 'L' };

const minus = s => String(s).replace(/-/g, '−');
export const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const col = i => css(`--fp${i}`) || ['#e8eef7', '#8be6d9', '#f2c18c', '#b6a5fa'][i];
const ink = () => css('--muted') || '#aab', line = () => css('--line') || '#333';
const FS = 12;
function el(name, attrs = {}, text) { const e = document.createElementNS(SVGNS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clear(svg) { [...svg.childNodes].forEach(n => { if (n.nodeName !== 'title' && n.nodeName !== 'desc') n.remove(); }); }
const pathOf = pts => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
/** Axes; ticks are [value, label] pairs (see the axis helpers below). Tick labels sit above the axis title, which is bottom right. */
function frame(svg, W, H, { x0, x1, y0, y1, xlabel = '', xticks, yticks, l = 52, r = 16 }) {
  clear(svg);
  const t = 14, b = 40, px = x => l + (x - x0) / (x1 - x0) * (W - l - r), py = y => t + (y1 - y) / (y1 - y0) * (H - t - b), g = el('g', { 'aria-hidden': 'true' });
  const yz = py(Math.min(y1, Math.max(y0, 0))), xz = px(Math.min(x1, Math.max(x0, 0)));
  g.append(el('line', { x1: l, x2: W - r, y1: yz, y2: yz, stroke: line(), 'stroke-width': 1.2 })); g.append(el('line', { x1: xz, x2: xz, y1: t, y2: H - b, stroke: line(), 'stroke-width': 1.2 }));
  for (const [v, s] of xticks) g.append(el('text', { x: px(v), y: H - b + 20, 'text-anchor': 'middle', 'font-size': FS, fill: ink() }, s));
  for (const [v, s] of yticks) g.append(el('text', { x: l - 6, y: py(v) + 4, 'text-anchor': 'end', 'font-size': FS, fill: ink() }, s));
  if (xlabel) g.append(el('text', { x: W - r, y: H - 3, 'text-anchor': 'end', 'font-size': FS, fill: ink() }, xlabel));
  svg.append(g); return { g, px, py, x0, x1, y0, y1, l, r, t, b, W, H };
}
const sample = (f, a, b, n = 600) => Array.from({ length: n + 1 }, (_, i) => { const x = a + (b - a) * i / n; return [x, f(x)]; });

// ---------------------------------------------------------------- 02 shaping a spectrum

/** Axis ticks of each figure as [value, label] pairs, computed from the data the figure draws; labels take their
 *  decimals from the tick step (axis-ticks.js). Exported for the axis tests. */
const SPEC_X = 15, intTicks = vs => vs.map(v => [v, minus(String(v))]);
export const shapingAxes = V => ({ xticks: intTicks([-15, -10, -5, 0, 5, 10, 15]), yticks: axisTicks(0, Math.max(1e-9, ...sample(V.X.S, -SPEC_X, SPEC_X, 1500).map(p => p[1]))) });
export const PATH_SHOWN = 150;
export function pathAxes(S) {
  const m = Math.max(...[...S.x.slice(0, PATH_SHOWN), ...S.y.slice(0, PATH_SHOWN)].map(Math.abs)) * 1.05;
  const lo = Math.min(0, ...S.theory, ...S.emp), hi = Math.max(...S.theory, ...S.emp) * 1.1;
  return { m, lo, hi, path: { xticks: intTicks([0, 25, 50, 75, 100, 125]), yticks: axisTicks(-m, m) }, ry: { xticks: intTicks([0, 5, 10, 15, 20]), yticks: axisTicks(lo, hi) } };
}
const db = v => 10 * Math.log10(Math.max(v, 1e-12));
export function estimationAxes(A) {
  const curve = sample(w => db(A.S(w)), 0, Math.PI, 700), sMax = Math.max(...curve.map(p => p[1])), sMin = Math.min(...curve.map(p => p[1]));
  const y1 = Math.ceil((sMax + 6) / 10) * 10, y0 = Math.floor((sMin - 22) / 10) * 10;
  return { curve, y0, y1, per: { xticks: [[0, '0'], [Math.PI / 4, 'π/4'], [Math.PI / 2, 'π/2'], [3 * Math.PI / 4, '3π/4'], [Math.PI, 'π']], yticks: axisTicks(y0, y1, y1 - y0 > 60 ? 20 : 10) },
    vr: { xticks: K_CHOICES.map(k => [Math.log2(k), String(k)]), yticks: [[-2, '0.01'], [-1, '0.1'], [0, '1']] } };
}
const fromIds = ids => Object.fromEntries(Object.entries(ids).map(([k, id]) => [k, +$(id).value]));
export function shapingView(inKey, fKey, inParams, fParams) {
  const X = inputModel(inKey, inParams), F = filterModel(fKey, fParams), out = outputPower(X, F), num = outputPowerNumeric(X, F);
  let status;
  if (inKey === 'white') status = `White input: ${SYMBOLS.RY}(0) = (${SYMBOLS.N0half}) ∫ ${SYMBOLS.H2} df = ${fmt(X.p.N0h, 2)} × ${fmt(F.energy)} = ${fmt(out)}, finite although the input power is infinite. Equivalently ${SYMBOLS.RY}(0) = N₀ ${SYMBOLS.BN} with ${SYMBOLS.BN} = ${fmt(F.BN)} Hz.`;
  else status = `The filter keeps ${fmt(100 * out / X.power, 1)}% of the input power: ${SYMBOLS.RY}(0) = ∫ ${SYMBOLS.H2} ${SYMBOLS.SX} df = ${fmt(out)} of ${fmt(X.power)}.`;
  if (fKey === 'bp') status += F.H0 ? ' The band reaches f = 0 (f₀ < W/2), so the passband is |f| ≤ f₀ + W/2.' : ' H(0) = 0: a band-pass filter would block any mean of the input.';
  if (fKey === 'rc') status += ` For this filter ${SYMBOLS.BN} = π f_c/2 is wider than the half-power cutoff f_c = ${fmt(F.p.fc, 1)} Hz.`;
  return { X, F, out, num, status, usesIn: INPUTS[inKey].uses, usesF: FILTERS[fKey].uses };
}
function updateShaping() {
  for (const id of [...Object.values(IN_IDS), ...Object.values(FILTER_IDS)]) $(`${id}-value`).textContent = $(id).value;
  const V = shapingView($('inx').value, $('flt').value, fromIds(IN_IDS), fromIds(FILTER_IDS));
  for (const [k, id] of Object.entries(IN_IDS)) $(id).disabled = !V.usesIn.includes(k);
  for (const [k, id] of Object.entries(FILTER_IDS)) $(id).disabled = !V.usesF.includes(k);
  $('o-in').textContent = fmt(V.X.power); $('o-out').textContent = fmt(V.out); $('o-num').textContent = fmt(V.num); $('o-bn').textContent = fmt(V.F.BN); $('o-status').textContent = V.status;
  const X0 = SPEC_X, Sx = sample(V.X.S, -X0, X0, 1500), Sy = Sx.map(([f, s]) => [f, V.F.H2(f) * s]), top = Math.max(1e-9, ...Sx.map(p => p[1]));
  const Fr = frame($('specplot'), 640, 320, { x0: -X0, x1: X0, y0: 0, y1: 1.12 * top, xlabel: 'f (Hz)', ...shapingAxes(V), r: 44 });
  const base = Fr.py(0), pts = Sx.map(([x, y]) => [Fr.px(x), Fr.py(y)]);
  Fr.g.append(el('path', { d: pathOf([[Fr.px(-X0), base], ...pts, [Fr.px(X0), base]]) + 'Z', fill: col(3), opacity: 0.28 }));
  Fr.g.append(el('path', { d: pathOf(pts), fill: 'none', stroke: col(3), 'stroke-width': 1.6 }));
  Fr.g.append(el('path', { d: pathOf(Sy.map(([x, y]) => [Fr.px(x), Fr.py(y)])), fill: 'none', stroke: col(1), 'stroke-width': 2.6 }));
  // |H|² on its own 0–1 scale, right-hand axis
  const hy = v => Fr.py(0) - v * (Fr.py(0) - Fr.py(top));
  Fr.g.append(el('path', { d: pathOf(sample(V.F.H2, -X0, X0, 1500).map(([x, y]) => [Fr.px(x), hy(y)])), fill: 'none', stroke: col(2), 'stroke-width': 1.8, 'stroke-dasharray': '6 4' }));
  for (const v of [0.5, 1]) Fr.g.append(el('text', { x: 640 - 44 + 6, y: hy(v) + 4, 'font-size': FS, fill: col(2) }, String(v)));
}

// ---------------------------------------------------------------- 04 discrete time

export function pathView(key, a, L, s2, N, seed) {
  const S = simulatePath(key, { a, L }, s2, N, seed);
  const err = Math.abs(S.emp[0] - S.theory[0]) / S.theory[0];
  const status = key === 'ar'
    ? `Y[n] = ${minus(a)}·Y[n−1] + W[n]: R_Y[k] = σ² a^|k|/(1 − a²)${a < 0 ? ', alternating in sign because a < 0' : ''}. The empirical R_Y[0] is ${fmt(100 * err, 1)}% from the theory; R_YX[1] = σ² h[1] = ${fmt(S.cross1)} (empirical ${fmt(S.crossEmp1)}).`
    : `A moving average of length ${L}: R_Y[k] = σ²(L − |k|)/L² vanishes for |k| ≥ L, so Y[n] ${SYMBOLS.perp} Y[n + k] once k ≥ L. The empirical R_Y[0] is ${fmt(100 * err, 1)}% from the theory.`;
  return { S, status };
}
function updatePath() {
  for (const id of ['ta', 'tL', 'ts2', 'tseed']) $(`${id}-value`).textContent = minus($(id).value);
  const key = $('tflt').value, a = +$('ta').value, L = +$('tL').value, s2 = +$('ts2').value, N = +$('tn').value, seed = +$('tseed').value;
  $('ta').disabled = key !== 'ar'; $('tL').disabled = key !== 'ma';
  const { S, status } = pathView(key, a, L, s2, N, seed);
  $('t-r0').textContent = fmt(S.theory[0]); $('t-r0e').textContent = fmt(S.emp[0]); $('t-r1').textContent = fmt(S.theory[1]); $('t-r1e').textContent = fmt(S.emp[1]); $('t-status').textContent = status;
  const n = PATH_SHOWN, xs = [...S.x.slice(0, n)], ys = [...S.y.slice(0, n)], AX = pathAxes(S), m = AX.m;
  const P = frame($('pathplot'), 640, 260, { x0: 0, x1: n - 1, y0: -m, y1: m, xlabel: 'n', ...AX.path });
  P.g.append(el('path', { d: pathOf(xs.map((v, i) => [P.px(i), P.py(v)])), fill: 'none', stroke: col(0), 'stroke-width': 0.9, opacity: 0.55 }));
  P.g.append(el('path', { d: pathOf(ys.map((v, i) => [P.px(i), P.py(v)])), fill: 'none', stroke: col(1), 'stroke-width': 2.4 }));
  const { lo, hi } = AX, span = hi - lo;
  const R = frame($('ryplot'), 640, 280, { x0: -0.5, x1: 20.5, y0: lo - 0.05 * span, y1: hi, xlabel: 'lag k', ...AX.ry });
  S.theory.forEach((v, k) => { R.g.append(el('line', { x1: R.px(k), x2: R.px(k), y1: R.py(0), y2: R.py(v), stroke: col(3), 'stroke-width': 3 })); });
  S.emp.forEach((v, k) => R.g.append(el('circle', { cx: R.px(k), cy: R.py(v), r: 4.2, fill: col(2) })));
}

// ---------------------------------------------------------------- 05 spectral estimation

let recCache = null;
const record = (r, th, seed) => { const key = `${r}|${th}|${seed}`; if (!recCache || recCache.key !== key) { const A = resonance(r, th * Math.PI); recCache = { key, A, x: resonanceRecord(A, seed), all: null }; } return recCache; };
export function estimationView(r, th, K, seed) {
  const C = record(r, th, seed);
  if (!C.all) C.all = K_CHOICES.map(k => bartlett(C.A, C.x, k));
  const B = C.all[K_CHOICES.indexOf(K)], single = C.all[0];
  const status = K === 1
    ? `One periodogram of all ${RECORD} samples: the finest resolution, but its relative variance is about 1, whatever the length.`
    : `Averaging K = ${K} segments of N = ${B.N}: the relative variance is ${fmt(B.relVar, 3)}, against 1/K = ${fmt(1 / K, 3)}; the bins are ${K} times coarser than for one long periodogram${B.N <= 64 ? ', and the dashed mean shows the peak smoothed by the short window' : ''}.`;
  return { A: C.A, B, single, all: C.all, status };
}
function updateEstimation() {
  for (const id of ['er', 'eth', 'eseed']) $(`${id}-value`).textContent = $(id).value;
  const r = +$('er').value, th = +$('eth').value, K = +$('ek').value, seed = +$('eseed').value;
  const V = estimationView(r, th, K, seed), B = V.B, A = V.A;
  $('e-n').textContent = String(B.N); $('e-res').textContent = fmt(B.resolution); $('e-rv').textContent = fmt(B.relVar); $('e-inv').textContent = fmt(1 / K); $('e-status').textContent = V.status;
  const AX = estimationAxes(A), { curve, y0, y1 } = AX;
  const F = frame($('perplot'), 640, 320, { x0: 0, x1: Math.PI, y0, y1, xlabel: 'ω (rad/sample)', ...AX.per });
  const clampY = v => F.py(Math.max(y0, Math.min(y1, v)));
  F.g.append(el('line', { x1: F.l, x2: 640 - F.r, y1: F.py(y0), y2: F.py(y0), stroke: line() }));
  for (const b of V.single.bins) F.g.append(el('circle', { cx: F.px(b.w), cy: clampY(db(b.P)), r: 1.3, fill: col(0), opacity: 0.35 }));
  F.g.append(el('path', { d: pathOf(curve.map(([x, y]) => [F.px(x), clampY(y)])), fill: 'none', stroke: col(1), 'stroke-width': 2.4 }));
  F.g.append(el('path', { d: pathOf(sample(w => db(periodogramMean(A, B.N, w)), 0, Math.PI, 300).map(([x, y]) => [F.px(x), clampY(y)])), fill: 'none', stroke: col(3), 'stroke-width': 1.8, 'stroke-dasharray': '6 4' }));
  for (const b of B.bins) F.g.append(el('circle', { cx: F.px(b.w), cy: clampY(db(b.P)), r: B.N > 256 ? 2 : 3.6, fill: col(2) }));
  // relative variance against K, log–log
  const lx = k => Math.log2(k), ly = v => Math.log10(Math.max(v, 1e-4));
  const G = frame($('varplot'), 640, 260, { x0: -0.3, x1: 6.3, y0: -2.5, y1: 0.5, xlabel: 'segments K', ...AX.vr });
  G.g.append(el('path', { d: pathOf(sample(u => ly(2 ** -u), 0, 6, 60).map(([x, y]) => [G.px(x), G.py(y)])), fill: 'none', stroke: col(3), 'stroke-width': 2 }));
  for (const b of V.all) G.g.append(el('circle', { cx: G.px(lx(b.K)), cy: G.py(ly(b.relVar)), r: 4.5, fill: col(2) }));
  G.g.append(el('circle', { cx: G.px(lx(K)), cy: G.py(ly(B.relVar)), r: 9, fill: 'none', stroke: col(1), 'stroke-width': 2.4 }));
}

// ---------------------------------------------------------------- practice

let practice = null, practiceN = 1;
export { problemText, solutionText, grade };
const ANSWER_IDS = PRACTICE_FIELDS.map(f => f.id);
function showPractice() {
  practice = practiceProblem(practiceN);
  $('practice-id').textContent = `#${practiceN}`; $('practice-text').textContent = problemText(practice);
  for (const id of ANSWER_IDS) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-solution').hidden = true;
}

// ---------------------------------------------------------------- wiring

function redrawAll() { updateShaping(); updatePath(); updateEstimation(); }
function init() {
  for (const id of ['inx', 'flt']) $(id).addEventListener('change', updateShaping);
  for (const id of [...Object.values(IN_IDS), ...Object.values(FILTER_IDS)]) $(id).addEventListener('input', updateShaping);
  for (const id of ['ta', 'tL', 'ts2', 'tseed']) $(id).addEventListener('input', updatePath);
  for (const id of ['tflt', 'tn']) $(id).addEventListener('change', updatePath);
  for (const id of ['er', 'eth', 'eseed']) $(id).addEventListener('input', updateEstimation);
  $('ek').addEventListener('change', updateEstimation);
  showPractice();
  $('practice-new').addEventListener('click', () => { practiceN++; showPractice(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ok = grade(practice.answers, ANSWER_IDS.map(id => $(id).value));
    ANSWER_IDS.forEach((id, i) => $(id).setAttribute('aria-invalid', String(!ok[i])));
    const right = ok.filter(Boolean).length; $('practice-feedback').textContent = right === 4 ? 'All four correct.' : `${right} of 4 correct.`;
  });
  $('practice-show').addEventListener('click', () => { const sol = $('practice-solution'); sol.replaceChildren(...solutionText(practice).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); sol.hidden = false; });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(redrawAll));
  redrawAll();
}
if (typeof document !== 'undefined') init();
