// Controller for the random-sequences lesson. All mathematics lives in process-engine.js.
import { T_MAX, Phi, process, family, fdd, fddCurve, STEPS, walkCovExact, walkSamples, sampleCov, ALWAYS, always, JUMP, jumpValue, jumpTimes, jumpMeanSquare, jumpMeanSquareMC, practiceProblem, problemText, solutionText, grade } from './process-engine.js';
import { fitSize, onWidthChange } from './narrow-fit.js';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
export const DEFAULTS = { proc: 'ar1', pw: 3, pt: 20, pseed: 1, fk: 2, fa1: 0.5, fa2: 0.2, fa3: 1, wstep: 'coin', wn: 5, aset: 'drift', aN: 10, ct: 0.5, ch: 0.1 };
export const SHOWN = 30, HIST = 600, MC = 20000, WALKS = 20000;

const minus = s => String(s).replace(/-/g, '−');
export const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const col = i => css(`--pr${i}`) || ['#e8eef7', '#8be6d9', '#f2c18c', '#b6a5fa'][i];
const ink = () => css('--muted') || '#aab', line = () => css('--line') || '#333';
const NARROW = '(max-width: 650px)';
const narrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;
const fs = () => (narrow() ? 1.45 : 1);
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clear(svg) { [...svg.childNodes].forEach(n => { if (n.nodeName !== 'title' && n.nodeName !== 'desc') n.remove(); }); }
const pathOf = pts => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
/** Axes. On narrow screens the figure is drawn at its on-screen width (11-unit labels are 11 px), with the tick row
 *  dropped clear of the lowest y label and the axis title below the tick row. */
function frame(svg, W0, H0, { x0, x1, y0, y1, xlabel = '', xticks, yticks, l = 46 }) {
  clear(svg);
  const [W, H] = fitSize(svg, W0, H0), fit = W < W0, f = fit ? 1 : fs(); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const r = 12, t = 12, b = fit ? 42 : 44, tickY = fit ? 20 : 20 * fs(), px = x => l + (x - x0) / (x1 - x0) * (W - l - r), py = y => t + (y1 - y) / (y1 - y0) * (H - t - b), g = el('g', { 'aria-hidden': 'true' });
  const yz = py(Math.min(y1, Math.max(y0, 0)));
  g.append(el('line', { x1: l, x2: W - r, y1: yz, y2: yz, stroke: line(), 'stroke-width': 1.2 })); g.append(el('line', { x1: l, x2: l, y1: t, y2: H - b, stroke: line(), 'stroke-width': 1.2 }));
  const lab = v => fmt(v, Number.isInteger(v) ? 0 : Math.abs(v) < 1 ? 2 : 1);
  for (const v of xticks ?? [x0, x1]) g.append(el('text', { x: px(v), y: H - b + tickY, 'text-anchor': 'middle', 'font-size': 11 * f, fill: ink() }, lab(v)));
  for (const v of yticks ?? [y0, y1]) g.append(el('text', { x: l - 6, y: py(v) + 4, 'text-anchor': 'end', 'font-size': 11 * f, fill: ink() }, lab(v)));
  if (xlabel) g.append(el('text', { x: W - r, y: H - 4, 'text-anchor': 'end', 'font-size': 12 * f, fill: ink() }, xlabel));
  svg.append(g); return { g, px, py };
}
const range = key => (key === 'iid' ? [-1.5, 2.5] : key === 'telegraph' ? [-1.6, 1.6] : [-3.5, 3.5]);

// ---------------------------------------------------------------- 01 slices

let fam = null, famKey = '';
function seed() { const s = $('pseed').value.trim(), n = Number(s), ok = s !== '' && Number.isInteger(n) && n >= 0 && n <= 4294967295; $('pseed').setAttribute('aria-invalid', String(!ok)); return ok ? n : null; }
export function sliceState(key, sd, w, t, F = family(key, sd, HIST)) {
  const col = F.map(p => p[t - 1]), mean = col.reduce((s, v) => s + v, 0) / col.length, frac = col.filter(v => v < 0).length / col.length;
  return { F, value: F[w - 1][t - 1], mean, frac, F0: process(key).marginal(0), col };
}
function updatePaths() {
  const key = $('proc').value, sd = seed(); $('p-error').textContent = sd == null ? 'The seed must be a whole number from 0 to 4294967295.' : '';
  if (sd == null) return;
  if (famKey !== `${key}:${sd}`) { fam = family(key, sd, HIST); famKey = `${key}:${sd}`; }
  const w = +$('pw').value, t = +$('pt').value; $('pw-value').textContent = String(w); $('pt-value').textContent = String(t);
  const S = sliceState(key, sd, w, t, fam);
  $('p-val').textContent = fmt(S.value, 3); $('p-mean').textContent = fmt(S.mean, 3); $('p-frac').textContent = `${fmt(S.frac, 3)} against ${fmt(S.F0, 3)}`;
  const [lo, hi] = range(key), F = frame($('pathplot'), 560, 360, { x0: 1, x1: T_MAX, y0: lo, y1: hi, xlabel: 't', xticks: [1, 20, 40, 60], yticks: [lo, 0, hi].map(v => +v.toFixed(1)) });
  const clip = v => Math.max(lo, Math.min(hi, v));
  fam.slice(0, SHOWN).forEach((p, j) => F.g.append(el('path', { d: pathOf(p.map((v, i) => [F.px(i + 1), F.py(clip(v))])), fill: 'none', stroke: j === w - 1 ? col(1) : col(0), 'stroke-width': j === w - 1 ? 2.6 : 0.8, opacity: j === w - 1 ? 1 : 0.3 })));
  F.g.append(el('line', { x1: F.px(t), x2: F.px(t), y1: F.py(lo), y2: F.py(hi), stroke: col(2), 'stroke-width': 1.6 }));
  F.g.append(el('circle', { cx: F.px(t), cy: F.py(clip(S.value)), r: 5, fill: col(2) }));
  // histogram of X_t
  const bins = key === 'telegraph' ? 2 : 24, width = (hi - lo) / bins, counts = new Array(bins).fill(0);
  if (key === 'telegraph') S.col.forEach(v => counts[v > 0 ? 1 : 0]++); else S.col.forEach(v => { const b = Math.floor((clip(v) - lo) / width); counts[Math.min(bins - 1, Math.max(0, b))]++; });
  const dens = key === 'telegraph' ? counts.map(c => c / S.col.length) : counts.map(c => c / S.col.length / width);
  const top = Math.max(...dens, key === 'iid' ? 1 / 3 : key === 'ar1' ? 0.4 : 0.5) * 1.15;
  const H = frame($('histplot'), 360, 360, { x0: lo, x1: hi, y0: 0, y1: top, xlabel: 'x', xticks: [lo, 0, hi].map(v => +v.toFixed(1)), yticks: [0, +top.toFixed(2)] });
  if (key === 'telegraph') [-1, 1].forEach((x, i) => { H.g.append(el('rect', { x: H.px(x) - 18, y: H.py(dens[i]), width: 36, height: H.py(0) - H.py(dens[i]), fill: col(1), opacity: 0.6 })); H.g.append(el('circle', { cx: H.px(x), cy: H.py(0.5), r: 5, fill: col(2) })); });
  else {
    counts.forEach((_, b) => H.g.append(el('rect', { x: H.px(lo + b * width) + 0.5, y: H.py(dens[b]), width: Math.max(0.5, H.px(lo + (b + 1) * width) - H.px(lo + b * width) - 1), height: H.py(0) - H.py(dens[b]), fill: col(1), opacity: 0.6 })));
    const f = key === 'iid' ? x => (x >= -1 && x <= 2 ? 1 / 3 : 0) : x => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
    H.g.append(el('path', { d: pathOf(Array.from({ length: 301 }, (_, i) => { const x = lo + (hi - lo) * i / 300; return [H.px(x), H.py(f(x))]; })), fill: 'none', stroke: col(2), 'stroke-width': 2 }));
  }
}

// ---------------------------------------------------------------- 02 finite-dimensional laws

let mcFam = null, mcKey = '';
export function fddState(key, a, mcPaths) {
  const k = a.length, Fk = fdd(key, a), Fk1 = fddCurve(key, a, [6])[0];
  const mc = mcPaths ? mcPaths.filter(p => a.every((ai, t) => p[t] < ai)).length / mcPaths.length : NaN;
  return { Fk, Fk1, mc, k };
}
function updateFdd() {
  const key = $('proc').value, k = +$('fk').value, a = ['fa1', 'fa2', 'fa3'].slice(0, k).map(id => +$(id).value);
  for (const id of ['fk', 'fa1', 'fa2', 'fa3']) $(`${id}-value`).textContent = minus($(id).value);
  ['fa2', 'fa3'].forEach((id, i) => { $(id).disabled = i + 2 > k; });
  if (mcKey !== key) { mcFam = family(key, 77, MC, 3); mcKey = key; }
  const S = fddState(key, a, mcFam);
  $('f-k').textContent = fmt(S.Fk); $('f-mc').textContent = fmt(S.mc); $('f-k1').textContent = fmt(S.Fk1);
  const [lo, hi] = [-3, 3], F = frame($('f1plot'), 360, 340, { x0: lo, x1: hi, y0: 0, y1: 1.05, xlabel: 'a', xticks: [-3, 0, 3], yticks: [0, 0.5, 1] }), M = process(key).marginal;
  if (key === 'telegraph') {
    const seg = [[-3, -1, 0], [-1, 1, 0.5], [1, 3, 1]];
    seg.forEach(([x0, x1, v]) => F.g.append(el('line', { x1: F.px(x0), x2: F.px(x1), y1: F.py(v), y2: F.py(v), stroke: col(1), 'stroke-width': 2.4 })));
    for (const [x, lower, upper] of [[-1, 0, 0.5], [1, 0.5, 1]]) { F.g.append(el('circle', { cx: F.px(x), cy: F.py(lower), r: 5, fill: col(1) })); F.g.append(el('circle', { cx: F.px(x), cy: F.py(upper), r: 5, fill: 'none', stroke: col(1), 'stroke-width': 2 })); }
  } else F.g.append(el('path', { d: pathOf(Array.from({ length: 301 }, (_, i) => { const x = lo + (hi - lo) * i / 300; return [F.px(x), F.py(M(x))]; })), fill: 'none', stroke: col(1), 'stroke-width': 2.4 }));
  F.g.append(el('line', { x1: F.px(a[0]), x2: F.px(a[0]), y1: F.py(0), y2: F.py(1.05), stroke: col(2), 'stroke-dasharray': '4 4' }));
  const bs = Array.from({ length: 121 }, (_, i) => -3 + 9 * i / 120), ys = fddCurve(key, a, bs), top = Math.max(S.Fk, ...ys) * 1.15 || 1;
  const G = frame($('fkplot'), 560, 340, { x0: -3, x1: 6, y0: 0, y1: top, xlabel: 'b', xticks: [-3, 0, 3, 6], yticks: [0, +top.toFixed(2)] });
  G.g.append(el('line', { x1: G.px(-3), x2: G.px(6), y1: G.py(S.Fk), y2: G.py(S.Fk), stroke: col(2), 'stroke-width': 1.6, 'stroke-dasharray': '7 5' }));
  G.g.append(el('path', { d: pathOf(bs.map((b, i) => [G.px(b), G.py(ys[i])])), fill: 'none', stroke: col(1), 'stroke-width': 2.4 }));
}

// ---------------------------------------------------------------- 03 walk

export function walkState(stepKey, n) {
  const exact = walkCovExact(stepKey, n), est = sampleCov(walkSamples(stepKey, n, WALKS, 31));
  let err = 0; exact.forEach((r, i) => r.forEach((v, j) => { err = Math.max(err, Math.abs(v - est[i][j])); }));
  return { exact, est, err, v: STEPS[stepKey].variance };
}
function updateWalk() {
  const key = $('wstep').value, n = +$('wn').value; $('wn-value').textContent = String(n);
  const S = walkState(key, n);
  $('w-var').textContent = fmt(S.v, 2); $('w-err').textContent = fmt(S.err, 3);
  const hr = document.createElement('tr'), th0 = document.createElement('th'); th0.textContent = ''; hr.append(th0);
  for (let j = 1; j <= n; j++) { const th = document.createElement('th'); th.scope = 'col'; th.textContent = `X${j}`; hr.append(th); }
  $('w-head').replaceChildren(hr);
  $('w-rows').replaceChildren(...S.exact.map((r, i) => { const tr = document.createElement('tr'), th = document.createElement('th'); th.scope = 'row'; th.textContent = `X${i + 1}`; tr.append(th); r.forEach((v, j) => { const td = document.createElement('td'); td.textContent = `${fmt(v, 2)} / ${fmt(S.est[i][j], 2)}`; tr.append(td); }); return tr; }));
  const T = 40, paths = walkSamples(key, T, 12, 8), lim = Math.ceil(2.4 * Math.sqrt(S.v * T));
  const F = frame($('walkplot'), 880, 300, { x0: 1, x1: T, y0: -lim, y1: lim, xlabel: 'n', xticks: [1, 10, 20, 30, 40], yticks: [-lim, 0, lim] });
  for (const sgn of [1, -1]) F.g.append(el('path', { d: pathOf(Array.from({ length: T }, (_, i) => [F.px(i + 1), F.py(sgn * 2 * Math.sqrt(S.v * (i + 1)))])), fill: 'none', stroke: col(2), 'stroke-dasharray': '6 4' }));
  paths.forEach(p => F.g.append(el('path', { d: pathOf(p.map((v, i) => [F.px(i + 1), F.py(Math.max(-lim, Math.min(lim, v)))])), fill: 'none', stroke: col(1), 'stroke-width': 1.2, opacity: 0.7 })));
}

// ---------------------------------------------------------------- 04 infinitely many

function updateAlways() {
  const key = $('aset').value, N = +$('aN').value; $('aN-value').textContent = String(N);
  const { curve, limit } = always(key, 40);
  $('a-pN').textContent = fmt(curve[N - 1], 5); $('a-lim').textContent = fmt(limit, 5);
  const F = frame($('alwaysplot'), 880, 300, { x0: 0.5, x1: 40.5, y0: 0, y1: 1, xlabel: 'N', xticks: [1, 10, 20, 30, 40], yticks: [0, 0.5, 1] });
  F.g.append(el('line', { x1: F.px(0.5), x2: F.px(40.5), y1: F.py(limit), y2: F.py(limit), stroke: col(2), 'stroke-width': 1.6, 'stroke-dasharray': '7 5' }));
  curve.forEach((v, i) => F.g.append(el('circle', { cx: F.px(i + 1), cy: F.py(v), r: i + 1 === N ? 7 : 3.5, fill: i + 1 === N ? 'none' : col(1), stroke: col(1), 'stroke-width': 2 })));
}

// ---------------------------------------------------------------- 06 continuity in time

const JUMPS = jumpTimes();
/** Readouts for the jump process X(t) = 1{t ≥ U} at time t and offset h: the exact |h|, the fraction of the seeded draws
 *  of U whose paths differ at t and t + h, and which of the drawn paths jump between the two times. */
export function continuityState(t, h, us = JUMPS) {
  const a = Math.min(t, t + h), b = Math.max(t, t + h), shown = us.slice(0, JUMP.paths);
  return { exact: jumpMeanSquare(t, h), mc: jumpMeanSquareMC(t, h, us), hits: shown.map(u => jumpValue(u, t + h) !== jumpValue(u, t)), shown, a, b };
}
function updateContinuity() {
  const t = +$('ct').value, h = +$('ch').value; $('ct-value').textContent = fmt(t, 2); $('ch-value').textContent = fmt(h, 2);
  const S = continuityState(t, h), n = S.hits.filter(Boolean).length;
  $('c-exact').textContent = fmt(S.exact); $('c-mc').textContent = fmt(S.mc); $('c-shown').textContent = `${n} of ${JUMP.paths}`;
  const rows = JUMP.paths, F = frame($('contplot'), 880, 300, { x0: 0, x1: 1, y0: 0, y1: rows, xlabel: 't', xticks: [0, 0.25, 0.5, 0.75, 1], yticks: [] });
  F.g.append(el('rect', { x: F.px(S.a), y: F.py(rows), width: Math.max(1, F.px(S.b) - F.px(S.a)), height: F.py(0) - F.py(rows), fill: col(2), opacity: 0.18 }));
  F.g.append(el('line', { x1: F.px(t), x2: F.px(t), y1: F.py(0), y2: F.py(rows), stroke: col(2), 'stroke-width': 1.6 }));
  F.g.append(el('line', { x1: F.px(t + h), x2: F.px(t + h), y1: F.py(0), y2: F.py(rows), stroke: col(2), 'stroke-width': 1.2, 'stroke-dasharray': '5 4' }));
  S.shown.forEach((u, j) => {
    const lo = j + 0.2, hi = j + 0.75, c = S.hits[j] ? col(1) : col(0), w = S.hits[j] ? 2.6 : 1.4, op = S.hits[j] ? 1 : 0.6;
    F.g.append(el('path', { d: pathOf([[F.px(0), F.py(lo)], [F.px(u), F.py(lo)]]), fill: 'none', stroke: c, 'stroke-width': w, opacity: op }));
    F.g.append(el('path', { d: pathOf([[F.px(u), F.py(hi)], [F.px(1), F.py(hi)]]), fill: 'none', stroke: c, 'stroke-width': w, opacity: op }));
    F.g.append(el('circle', { cx: F.px(u), cy: F.py(lo), r: 3.5, fill: 'none', stroke: c, 'stroke-width': 1.6, opacity: op }));
    F.g.append(el('circle', { cx: F.px(u), cy: F.py(hi), r: 3.5, fill: c, opacity: op }));
  });
}

// ---------------------------------------------------------------- practice

let practice = null, practiceN = 1;
export { problemText, solutionText, grade };
function showPractice() {
  practice = practiceProblem(practiceN);
  $('practice-id').textContent = `#${practiceN}`; $('practice-text').textContent = problemText(practice);
  for (const id of ['ans-cov', 'ans-var', 'ans-all']) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-solution').hidden = true;
}

// ---------------------------------------------------------------- wiring

function redrawAll() { updatePaths(); updateFdd(); updateWalk(); updateAlways(); updateContinuity(); }
function init() {
  $('proc').addEventListener('change', () => { updatePaths(); updateFdd(); });
  for (const id of ['pw', 'pt']) $(id).addEventListener('input', updatePaths);
  $('pseed').addEventListener('change', updatePaths);
  for (const id of ['fk', 'fa1', 'fa2', 'fa3']) $(id).addEventListener('input', updateFdd);
  $('wstep').addEventListener('change', updateWalk); $('wn').addEventListener('input', updateWalk);
  $('aset').addEventListener('change', updateAlways); $('aN').addEventListener('input', updateAlways);
  for (const id of ['ct', 'ch']) $(id).addEventListener('input', updateContinuity);
  showPractice();
  $('practice-new').addEventListener('click', () => { practiceN++; showPractice(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ids = ['ans-cov', 'ans-var', 'ans-all'], ok = grade(practice.answers, ids.map(id => $(id).value));
    ids.forEach((id, i) => $(id).setAttribute('aria-invalid', String(!ok[i])));
    const right = ok.filter(Boolean).length; $('practice-feedback').textContent = right === 3 ? 'All three correct.' : `${right} of 3 correct.`;
  });
  $('practice-show').addEventListener('click', () => { const sol = $('practice-solution'); sol.replaceChildren(...solutionText(practice).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); sol.hidden = false; });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(redrawAll));
  if (typeof matchMedia === 'function') matchMedia(NARROW).addEventListener('change', redrawAll);
  onWidthChange(['pathplot', 'histplot', 'f1plot', 'fkplot', 'walkplot', 'alwaysplot', 'contplot'].map($), redrawAll);
  redrawAll();
}
if (typeof document !== 'undefined') init();
export { Phi };
