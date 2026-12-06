// Controller for the conditional-expectation-operator lesson. All mathematics lives in condexp-engine.js.
import { TABLE, MODELS, samples, expectY, binned, changedSet, version, vectorSamples, vectorMean, practiceProblem } from './condexp-engine.js';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
export const DEFAULTS = { cy: 1, pt: 1, vy: 0.4 };
export const SELECTS = { cmodel: 'table', vver: 'null' };
export const N_SAMPLES = 4000, N_OMEGA = 24;
/** Threshold range, step and starting value for section 02, per joint law, so the curve is informative for each law. */
export const T_RANGE = { table: { min: -0.5, max: 3.5, step: 0.1, start: 1 }, plane: { min: 0, max: 1, step: 0.05, start: 0.5 }, wave: { min: -2, max: 2, step: 0.1, start: 0.5 } };
let lastKey = null;

const minus = s => String(s).replace(/-/g, '−');
export const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const col = i => css(`--ce${i}`) || ['#e8eef7', '#8be6d9', '#f2c18c', '#b6a5fa'][i];
const ink = () => css('--muted') || '#aab', line = () => css('--line') || '#333';
const NARROW = '(max-width: 650px)';
const narrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;
const fs = () => (narrow() ? 1.45 : 1);
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clear(svg) { [...svg.childNodes].forEach(n => { if (n.nodeName !== 'title' && n.nodeName !== 'desc') n.remove(); }); }
const pathOf = pts => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
function frame(svg, W, H, { x0, x1, y0, y1, xlabel = '', ylabel = '', xticks, yticks, l = 46 }) {
  clear(svg); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const r = 12, t = 12, b = 34, px = x => l + (x - x0) / (x1 - x0) * (W - l - r), py = y => t + (y1 - y) / (y1 - y0) * (H - t - b), g = el('g', { 'aria-hidden': 'true' });
  g.append(el('line', { x1: l, x2: W - r, y1: H - b, y2: H - b, stroke: line(), 'stroke-width': 1.2 })); g.append(el('line', { x1: l, x2: l, y1: t, y2: H - b, stroke: line(), 'stroke-width': 1.2 }));
  const lab = v => fmt(v, Number.isInteger(v) ? 0 : Math.abs(v) < 1 ? 2 : 1);
  for (const v of xticks ?? [x0, x1]) g.append(el('text', { x: px(v), y: H - b + 16 * fs(), 'text-anchor': 'middle', 'font-size': 11 * fs(), fill: ink() }, lab(v)));
  for (const v of yticks ?? [y0, y1]) g.append(el('text', { x: l - 6, y: py(v) + 4, 'text-anchor': 'end', 'font-size': 11 * fs(), fill: ink() }, lab(v)));
  if (xlabel) g.append(el('text', { x: W - r, y: H - 4, 'text-anchor': 'end', 'font-size': 12 * fs(), fill: ink() }, xlabel));
  if (ylabel) g.append(el('text', { x: l + 6, y: t + 12 * fs(), 'font-size': 12 * fs(), fill: ink() }, ylabel));
  svg.append(g); return { g, px, py };
}
const dots = (F, pts, color, r = 1.7, op = 0.4) => { const d = pts.map(([x, y]) => `M${F.px(x).toFixed(1)},${F.py(y).toFixed(1)}h0`).join(''); F.g.append(el('path', { d, stroke: color, 'stroke-width': 2 * r, 'stroke-linecap': 'round', opacity: op })); };
const FORMULA = { table: 'h(y) = Σₓ x·p(x, y) / P(Y = y)', plane: 'h(y) = (1/3 + y/2)/(y + 1/2)', wave: 'h(y) = 1.2 sin(πy)' };

// ---------------------------------------------------------------- 01 the recipe

const seedOf = () => { const s = $('cseed').value.trim(); return /^\d+$/.test(s) && +s <= 4294967295 ? +s : null; };
let cache = { key: '', xs: [] };
export function recipeState(key, seed) {
  const id = `${key}|${seed}`; if (cache.key !== id) cache = { key: id, xs: samples(key, N_SAMPLES, seed) };
  const M = MODELS[key], xs = cache.xs, mx = xs.reduce((a, [x]) => a + x, 0) / xs.length, mh = xs.reduce((a, [, y]) => a + M.h(y), 0) / xs.length;
  const B = binned(key, xs), worst = Math.max(...B.map(b => Math.abs(b.xbar - b.hbar)));
  return { M, xs, mx, mh, B, worst };
}
/** h at a y the learner picks: undefined where the conditional law is (Y off the table's support, or f_Y(y) = 0). */
export function hAt(key, y) { const M = MODELS[key]; if (M.discrete) return M.pY(y) > 0 ? M.h(y) : null; return M.fY(y) > 0 ? M.h(y) : null; }
const yTicks = M => (M.discrete ? [0, 1, 2] : [M.yRange[0], (M.yRange[0] + M.yRange[1]) / 2, M.yRange[1]]);
const jitter = (i, M) => (M.discrete ? (((i * 2654435761) >>> 0) / 4294967296 - 0.5) * 0.3 : 0);
function hCurve(F, M, color) {
  if (M.discrete) TABLE.ys.forEach(y => F.g.append(el('circle', { cx: F.px(y), cy: F.py(M.h(y)), r: 7, fill: color })));
  else { const [a, b] = M.yRange, ys = Array.from({ length: 201 }, (_, i) => a + ((b - a) * i) / 200); F.g.append(el('path', { d: pathOf(ys.map(y => [F.px(y), F.py(M.h(y))])), fill: 'none', stroke: color, 'stroke-width': 2.6 })); }
}
function updateRecipe() {
  const key = $('cmodel').value, M = MODELS[key], seed = seedOf();
  const [a, b] = M.yRange; $('cy').min = String(a); $('cy').max = String(b); if (+$('cy').value < a || +$('cy').value > b) $('cy').value = String((a + b) / 2);
  if (key !== lastKey) { const T = T_RANGE[key]; Object.assign($('pt'), { min: String(T.min), max: String(T.max), step: String(T.step) }); $('pt').value = String(T.start); lastKey = key; }
  const y = +$('cy').value; $('cy-value').textContent = fmt(y, 2);
  if (seed == null) { $('c-error').textContent = 'The seed must be a whole number from 0 to 4294967295.'; return; }
  $('c-error').textContent = '';
  const S = recipeState(key, seed), hy = hAt(key, y);
  $('c-hy').textContent = hy == null ? `undefined: P(Y = ${fmt(y, 2)}) = 0` : fmt(hy, 4); $('c-formula').textContent = FORMULA[key];
  $('c-EX').textContent = fmt(M.EX, 4); $('c-means').textContent = `${fmt(S.mx, 4)} and ${fmt(S.mh, 4)}`; $('c-bin').textContent = fmt(S.worst, 4);
  $('c-table-wrap').hidden = !M.discrete;
  if (M.discrete) $('c-rows').replaceChildren(...TABLE.ys.map((yy, i) => { const tr = document.createElement('tr'), th = document.createElement('th'); th.scope = 'row'; th.textContent = String(yy); tr.append(th); [...TABLE.counts[i], `${TABLE.counts[i].reduce((s, c) => s + c, 0)}/24`, fmt(M.h(yy), 4)].forEach(v => { const td = document.createElement('td'); td.textContent = String(v); tr.append(td); }); return tr; }));
  const [x0, x1] = M.xRange, F = frame($('cplot'), 440, 400, { x0: a - (M.discrete ? 0.4 : 0), x1: b + (M.discrete ? 0.4 : 0), y0: x0 - 0.2, y1: x1 + 0.2, xlabel: 'y', ylabel: 'x', xticks: yTicks(M), yticks: [x0, x1] });
  dots(F, S.xs.slice(0, 2000).map(([x, yy], i) => [yy + jitter(i, M), x + jitter(i + 7, M)]), col(3), 1.6, M.discrete ? 0.25 : 0.4); hCurve(F, M, col(1));
  if (hy != null) F.g.append(el('circle', { cx: F.px(y), cy: F.py(hy), r: 10, fill: 'none', stroke: col(2), 'stroke-width': 2.4 }));
  else F.g.append(el('line', { x1: F.px(y), x2: F.px(y), y1: F.py(x0 - 0.2), y2: F.py(x1 + 0.2), stroke: col(2), 'stroke-dasharray': '5 5' }));
  const om = S.xs.slice(0, N_OMEGA), G = frame($('comega'), 440, 400, { x0: 0, x1: N_OMEGA + 1, y0: x0 - 0.2, y1: x1 + 0.2, xlabel: 'outcome ω', xticks: [1, 12, 24], yticks: [x0, x1] });
  G.g.append(el('line', { x1: G.px(0), x2: G.px(N_OMEGA + 1), y1: G.py(M.EX), y2: G.py(M.EX), stroke: col(2), 'stroke-dasharray': '6 5' }));
  om.forEach(([x, yy], i) => { const hx = M.h(yy); G.g.append(el('line', { x1: G.px(i + 1), x2: G.px(i + 1), y1: G.py(x), y2: G.py(hx), stroke: line() })); G.g.append(el('circle', { cx: G.px(i + 1), cy: G.py(x), r: 3, fill: col(3) })); G.g.append(el('circle', { cx: G.px(i + 1), cy: G.py(hx), r: 6, fill: col(1) })); });
  updateCondProb(); updateVersions();
}

// ---------------------------------------------------------------- 02 conditional probability

export function condProbState(key, t, xs) {
  const M = MODELS[key], g = y => M.tail(t, y), avg = expectY(key, g), emp = xs.filter(([x]) => x > t).length / xs.length;
  const ys = M.discrete ? TABLE.ys : Array.from({ length: 201 }, (_, i) => M.yRange[0] + ((M.yRange[1] - M.yRange[0]) * i) / 200), vals = ys.map(g);
  return { avg, emp, ys, vals, lo: Math.min(...vals), hi: Math.max(...vals) };
}
function updateCondProb() {
  const key = $('cmodel').value, M = MODELS[key], t = +$('pt').value; $('pt-value').textContent = fmt(t, 2);
  if (!cache.xs.length) return;
  const S = condProbState(key, t, cache.xs);
  $('p-avg').textContent = fmt(S.avg, 4); $('p-emp').textContent = fmt(S.emp, 4); $('p-range').textContent = `${fmt(S.lo, 3)} to ${fmt(S.hi, 3)}`;
  const [a, b] = M.yRange, F = frame($('pplot'), 880, 300, { x0: a - (M.discrete ? 0.4 : 0), x1: b + (M.discrete ? 0.4 : 0), y0: 0, y1: 1, xlabel: 'y', xticks: yTicks(M), yticks: [0, 0.5, 1] });
  F.g.append(el('line', { x1: F.px(a), x2: F.px(b), y1: F.py(S.avg), y2: F.py(S.avg), stroke: col(2), 'stroke-dasharray': '6 5' }));
  if (M.discrete) S.ys.forEach((y, i) => F.g.append(el('circle', { cx: F.px(y), cy: F.py(S.vals[i]), r: 7, fill: col(1) })));
  else F.g.append(el('path', { d: pathOf(S.ys.map((y, i) => [F.px(y), F.py(S.vals[i])])), fill: 'none', stroke: col(1), 'stroke-width': 2.6 }));
}

// ---------------------------------------------------------------- 03 versions

export function versionState(key, v, xs) { const M = MODELS[key], V = version(key, v), hits = xs.filter(([, y]) => V.h(y) !== M.h(y)).length; return { M, V, hits }; }
function updateVersions() {
  const key = $('cmodel').value, v = $('vver').value; if (!cache.xs.length) return;
  const { M, V, hits } = versionState(key, v, cache.xs);
  $('v-set').textContent = V.text; $('v-prob').textContent = fmt(V.prob, 4); $('v-hits').textContent = String(hits); $('v-mean').textContent = `${fmt(V.mean, 4)} against ${fmt(M.EX, 4)}`;
  $('v-verdict').textContent = v === 'same' ? 'The original version.' : V.prob === 0 ? 'h̃(Y) = h(Y) with probability 1: the same conditional expectation.' : `h̃(Y) ≠ h(Y) with probability ${fmt(V.prob, 4)}: not a version of E[X | Y], and its mean is no longer E[X].`;
  const [a, b] = M.yRange, [x0, x1] = M.xRange, F = frame($('vplot'), 880, 300, { x0: a - (M.discrete ? 0.4 : 0), x1: b + (M.discrete ? 0.4 : 0), y0: x0 - 0.2, y1: x1 + 2.4, xlabel: 'y', xticks: yTicks(M), yticks: [x0, x1] });
  hCurve(F, M, col(1));
  if (v === 'same') return;
  const pts = M.discrete ? (v === 'null' ? [0.5, 1.5] : [1]) : v === 'null' ? [0.25, 0.5] : null;
  if (pts) pts.forEach(y => { const base = M.h(y); F.g.append(el('circle', { cx: F.px(y), cy: F.py(V.h(y)), r: 6, fill: col(2) })); if (Number.isFinite(base)) F.g.append(el('line', { x1: F.px(y), x2: F.px(y), y1: F.py(base), y2: F.py(V.h(y)), stroke: col(2), 'stroke-dasharray': '4 4' })); });
  else { const ys = Array.from({ length: 41 }, (_, i) => 0.4 + (0.05 * i) / 40); F.g.append(el('path', { d: pathOf(ys.map(y => [F.px(y), F.py(V.h(y))])), fill: 'none', stroke: col(2), 'stroke-width': 3.2 })); }
}

// ---------------------------------------------------------------- 04 vector X

export function vectorState(y) { const A = vectorSamples('indep', y, 1500, 620), B = vectorSamples('mirror', y, 1500, 621), mean = s => [0, 1].map(i => s.reduce((a, v) => a + v[i], 0) / s.length); return { A, B, mA: mean(A), mB: mean(B), exact: vectorMean('indep', y) }; }
function updateVector() {
  const y = +$('vy').value; $('vy-value').textContent = fmt(y, 2);
  const S = vectorState(y); $('x-mean').textContent = `(${fmt(y, 2)}, ${fmt(y, 2)})`; $('x-samp').textContent = `(${fmt(S.mA[0], 3)}, ${fmt(S.mA[1], 3)}) / (${fmt(S.mB[0], 3)}, ${fmt(S.mB[1], 3)})`; $('x-corr').textContent = '0 / −1';
  for (const [id, pts] of [['xindep', S.A], ['xmirror', S.B]]) {
    const F = frame($(id), 440, 400, { x0: -4.5, x1: 4.5, y0: -4.5, y1: 4.5, xlabel: 'x₁', ylabel: 'x₂', xticks: [-4, 0, 4], yticks: [-4, 0, 4] });
    dots(F, pts, col(3), 1.7, 0.45); F.g.append(el('circle', { cx: F.px(y), cy: F.py(y), r: 9, fill: 'none', stroke: col(1), 'stroke-width': 2.6 }));
  }
}

// ---------------------------------------------------------------- practice

let practice = null, practiceN = 1;
export const problemText = P => `X takes values 0, 1, 2 and Y takes values 0, 1. The joint counts out of 12 are: for Y = 0, (${P.rows[0].join(', ')}); for Y = 1, (${P.rows[1].join(', ')}), listed for X = 0, 1, 2. Find h(0) = E[X | Y = 0], h(1) = E[X | Y = 1] and P(X ≥ 1 | Y = 1).`;
export function solutionText(P) {
  const s0 = P.rows[0].reduce((a, b) => a + b, 0), s1 = P.rows[1].reduce((a, b) => a + b, 0);
  return [`P(Y = 0) = ${s0}/12, so h(0) = (0·${P.rows[0][0]} + 1·${P.rows[0][1]} + 2·${P.rows[0][2]})/${s0} = ${fmt(P.answers.h0, 4)}.`,
    `P(Y = 1) = ${s1}/12, so h(1) = (0·${P.rows[1][0]} + 1·${P.rows[1][1]} + 2·${P.rows[1][2]})/${s1} = ${fmt(P.answers.h1, 4)}.`,
    `P(X ≥ 1 | Y = 1) = (${P.rows[1][1]} + ${P.rows[1][2]})/${s1} = ${fmt(P.answers.p, 4)}. As a check, E[h(Y)] = (${s0}·h(0) + ${s1}·h(1))/12 = ${fmt((s0 * P.answers.h0 + s1 * P.answers.h1) / 12, 4)}, which is E[X].`];
}
export function grade(answers, raw) { return ['h0', 'h1', 'p'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 1e-3; }); }
function showPractice() {
  practice = practiceProblem(practiceN);
  $('practice-id').textContent = `#${practiceN}`; $('practice-text').textContent = problemText(practice);
  for (const id of ['ans-h0', 'ans-h1', 'ans-p']) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-solution').hidden = true;
}

function redrawAll() { updateRecipe(); updateVector(); }
function init() {
  $('cmodel').addEventListener('change', updateRecipe); $('cseed').addEventListener('change', updateRecipe); $('cy').addEventListener('input', updateRecipe);
  $('pt').addEventListener('input', updateCondProb); $('vver').addEventListener('change', updateVersions); $('vy').addEventListener('input', updateVector);
  showPractice();
  $('practice-new').addEventListener('click', () => { practiceN++; showPractice(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ids = ['ans-h0', 'ans-h1', 'ans-p'], ok = grade(practice.answers, ids.map(id => $(id).value));
    ids.forEach((id, i) => $(id).setAttribute('aria-invalid', String(!ok[i])));
    const right = ok.filter(Boolean).length; $('practice-feedback').textContent = right === 3 ? 'All three correct.' : `${right} of 3 correct.`;
  });
  $('practice-show').addEventListener('click', () => { const sol = $('practice-solution'); sol.replaceChildren(...solutionText(practice).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); sol.hidden = false; });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(redrawAll));
  if (typeof matchMedia === 'function') matchMedia(NARROW).addEventListener('change', redrawAll);
  redrawAll();
}
if (typeof document !== 'undefined') init();
