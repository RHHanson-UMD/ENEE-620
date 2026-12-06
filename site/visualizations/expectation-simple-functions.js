// Controller for the expectation-from-staircases lesson. All mathematics lives in staircase-engine.js.
import { MAX_N, law, staircase, staircaseExpectation, curve, signedLaw, signedExpectation, formulaMean, practiceProblem } from './staircase-engine.js';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
export const DEFAULTS = { law: 'mixed', n: 2, slaw: 'finite', sn: 3 };

const minus = s => String(s).replace(/-/g, '−');
export const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const col = i => css(`--es${i}`) || ['#e8eef7', '#8be6d9', '#f2c18c', '#b6a5fa'][i];
const ink = () => css('--muted') || '#aab', line = () => css('--line') || '#333';
const NARROW = '(max-width: 650px)';
const narrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;
const fs = () => (narrow() ? 1.45 : 1);
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clear(svg) { [...svg.childNodes].forEach(n => { if (n.nodeName !== 'title' && n.nodeName !== 'desc') n.remove(); }); }
const pathOf = pts => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
function frame(svg, W, H, { x0, x1, y0, y1, xlabel = '', xticks, yticks, l = 50 }) {
  clear(svg); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const r = 12, t = 12, b = 34, px = x => l + (x - x0) / (x1 - x0) * (W - l - r), py = y => t + (y1 - y) / (y1 - y0) * (H - t - b), g = el('g', { 'aria-hidden': 'true' });
  const yz = py(Math.min(y1, Math.max(y0, 0)));
  g.append(el('line', { x1: l, x2: W - r, y1: yz, y2: yz, stroke: line(), 'stroke-width': 1.2 })); g.append(el('line', { x1: l, x2: l, y1: t, y2: H - b, stroke: line(), 'stroke-width': 1.2 }));
  const lab = v => (Number.isInteger(v) ? minus(v) : fmt(v, Math.abs(v) < 10 ? 2 : 0));
  for (const v of xticks ?? [x0, x1]) g.append(el('text', { x: px(v), y: H - b + 16 * fs(), 'text-anchor': 'middle', 'font-size': 11 * fs(), fill: ink() }, lab(v)));
  for (const v of yticks ?? [y0, y1]) g.append(el('text', { x: l - 6, y: py(v) + 4, 'text-anchor': 'end', 'font-size': 11 * fs(), fill: ink() }, lab(v)));
  if (xlabel) g.append(el('text', { x: W - r, y: H - 4, 'text-anchor': 'end', 'font-size': 12 * fs(), fill: ink() }, xlabel));
  svg.append(g); return { g, px, py };
}
const OMEGA = Array.from({ length: 801 }, (_, i) => Math.min(i / 800, 0.99999));
const niceTop = v => { const p = 10 ** Math.floor(Math.log10(v)), m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; };

/** Shaded region under a step function sampled on OMEGA, between the curve and 0, clipped to [lo, hi]. */
function areaPath(F, vals, lo, hi) {
  const c = v => Math.max(lo, Math.min(hi, v)), pts = [[F.px(0), F.py(0)]];
  OMEGA.forEach((w, i) => { pts.push([F.px(w), F.py(c(vals[i]))]); if (i + 1 < OMEGA.length) pts.push([F.px(OMEGA[i + 1]), F.py(c(vals[i]))]); });
  pts.push([F.px(1), F.py(0)]);
  return pathOf(pts) + 'Z';
}

// ---------------------------------------------------------------- 01 + 02 + 04

export function stairState(key, n) {
  const L = law(key), S = staircaseExpectation(L.F, n);
  return { L, S, gap: L.mean - S.value, curve: curve(L.F) };
}
function updateStair() {
  const key = $('law').value, n = +$('n').value; $('n-value').textContent = String(n);
  const { L, S, gap, curve: c } = stairState(key, n);
  $('en').textContent = fmt(S.value); $('ex').textContent = fmt(L.mean); $('gap').textContent = fmt(gap);
  $('nvals').textContent = `${S.distinctValues} (bound ${S.bound.toLocaleString('en-US')})`;
  $('stair-status').textContent = L.mean === Infinity ? 'E[X] = +∞: every E[X_n] is finite, but they grow without bound (section 02).' : `E[X_n] ≤ E[X], and the gap shrinks as n grows: at most 1/2ⁿ = ${fmt(2 ** -n, 4)} from rounding, plus whatever lies above the cap 2ⁿ.`;
  const xs = OMEGA.map(L.quantile), stair = xs.map(x => staircase(x, n));
  const top = niceTop(Math.max(1, Math.min(L.quantile(0.97) * 1.15, Math.max(...stair) * 1.1, 2 ** n * 1.1)));
  const F = frame($('stair'), 880, 360, { x0: 0, x1: 1, y0: 0, y1: top, xlabel: 'ω', xticks: [0, 0.25, 0.5, 0.75, 1].map(v => v), yticks: [0, top / 2, top] });
  F.g.append(el('path', { d: areaPath(F, stair, 0, top), fill: col(1), opacity: 0.35, stroke: col(1), 'stroke-width': 1.5 }));
  F.g.append(el('path', { d: pathOf(OMEGA.map((w, i) => [F.px(w), F.py(Math.min(top, xs[i]))])), fill: 'none', stroke: col(0), 'stroke-width': 1.6 }));
  if (2 ** n <= top) F.g.append(el('line', { x1: F.px(0), x2: F.px(1), y1: F.py(2 ** n), y2: F.py(2 ** n), stroke: col(2), 'stroke-width': 1.2, 'stroke-dasharray': '4 4' }));
  // 02: the limit
  const maxV = Number.isFinite(L.mean) ? Math.max(L.mean, ...c.map(p => p.value)) : Math.max(...c.map(p => p.value)), ytop = niceTop(maxV * 1.1);
  const G = frame($('limplot'), 880, 320, { x0: -0.5, x1: MAX_N + 0.5, y0: 0, y1: ytop, xlabel: 'n', xticks: c.map(p => p.n), yticks: [0, ytop / 2, ytop] });
  if (Number.isFinite(L.mean)) G.g.append(el('line', { x1: G.px(-0.5), x2: G.px(MAX_N + 0.5), y1: G.py(L.mean), y2: G.py(L.mean), stroke: col(2), 'stroke-width': 1.5, 'stroke-dasharray': '7 5' }));
  G.g.append(el('path', { d: pathOf(c.map(p => [G.px(p.n), G.py(p.value)])), fill: 'none', stroke: col(1), 'stroke-width': 1.2, opacity: 0.6 }));
  c.forEach(p => G.g.append(el('circle', { cx: G.px(p.n), cy: G.py(p.value), r: p.n === n ? 7 : 4, fill: p.n === n ? 'none' : col(1), stroke: col(1), 'stroke-width': 2 })));
  $('lim-rows').replaceChildren(...c.map((p, i) => { const tr = document.createElement('tr'); for (const t of [String(p.n), fmt(p.value), i ? fmt(p.value - c[i - 1].value) : '—']) { const td = document.createElement('td'); td.textContent = t; tr.append(td); } return tr; }));
  // 04: formulas
  const M = formulaMean(L);
  $('f-atoms').textContent = L.atoms.length ? fmt(M.atomPart) : '0 (no atoms)'; $('f-dens').textContent = L.density ? fmt(M.densityPart) : '0 (no density part)';
  $('f-total').textContent = fmt(M.total); $('f-stair').textContent = fmt(c[MAX_N].value);
}

// ---------------------------------------------------------------- 03 signed

export function signedState(key, n) {
  const S = signedLaw(key), p = staircaseExpectation(S.Fplus, n).value, m = staircaseExpectation(S.Fminus, n).value;
  return { S, p, m, E: signedExpectation(S.plusMean, S.minusMean), cp: curve(S.Fplus), cm: curve(S.Fminus) };
}
function updateSigned() {
  const key = $('slaw').value, n = +$('sn').value; $('sn-value').textContent = String(n);
  const { S, p, m, E, cp, cm } = signedState(key, n);
  $('spm').textContent = `${fmt(p)}, ${fmt(m)}`; $('slim').textContent = `${fmt(S.plusMean)}, ${fmt(S.minusMean)}`;
  $('sex').textContent = E.defined ? fmt(E.value) : E.text;
  const xs = OMEGA.map(S.quantile), plus = xs.map(x => staircase(Math.max(x, 0), n)), neg = xs.map(x => -staircase(Math.max(-x, 0), n));
  const lim = niceTop(Math.max(1.2, Math.min(8, Math.max(Math.abs(S.quantile(0.03)), Math.abs(S.quantile(0.97))) * 1.15)));
  const F = frame($('splot'), 440, 380, { x0: 0, x1: 1, y0: -lim, y1: lim, xlabel: 'ω', xticks: [0, 0.5, 1], yticks: [-lim, 0, lim] });
  F.g.append(el('path', { d: areaPath(F, plus, 0, lim), fill: col(1), opacity: 0.35, stroke: col(1), 'stroke-width': 1.2 }));
  F.g.append(el('path', { d: areaPath(F, neg, -lim, 0), fill: col(2), opacity: 0.35, stroke: col(2), 'stroke-width': 1.2 }));
  F.g.append(el('path', { d: pathOf(OMEGA.map((w, i) => [F.px(w), F.py(Math.max(-lim, Math.min(lim, xs[i])))])), fill: 'none', stroke: col(0), 'stroke-width': 1.5 }));
  const ytop = niceTop(Math.max(...cp.map(q => q.value), ...cm.map(q => q.value)) * 1.1);
  const G = frame($('scurve'), 440, 380, { x0: -0.5, x1: MAX_N + 0.5, y0: 0, y1: ytop, xlabel: 'n', xticks: [0, 3, 6, 9], yticks: [0, ytop / 2, ytop] });
  G.g.append(el('path', { d: pathOf(cp.map(q => [G.px(q.n), G.py(q.value)])), fill: 'none', stroke: col(1), 'stroke-width': 2.2 }));
  G.g.append(el('path', { d: pathOf(cm.map(q => [G.px(q.n), G.py(q.value)])), fill: 'none', stroke: col(2), 'stroke-width': 2.2, 'stroke-dasharray': '7 5' }));
  for (const [arr, c] of [[cp, col(1)], [cm, col(2)]]) arr.forEach(q => G.g.append(el('circle', { cx: G.px(q.n), cy: G.py(q.value), r: q.n === n ? 6 : 3, fill: q.n === n ? 'none' : c, stroke: c, 'stroke-width': 2 })));
}

// ---------------------------------------------------------------- practice

let practice = null, practiceN = 1;
export const problemText = P => `X takes the values ${P.atoms.map(a => a.x).join(', ')} with probabilities ${P.atoms.map(a => a.p).join(', ')}.`;
export function solutionText(P) {
  const row = n => P.atoms.map(a => `${a.x} → ${staircase(a.x, n)}`).join(', ');
  return [`n = 1 (grid 1/2, cap 2): ${row(1)}. E[X_1] = ${P.atoms.map(a => `${staircase(a.x, 1)}·${a.p}`).join(' + ')} = ${fmt(P.answers.e1)}.`,
    `n = 2 (grid 1/4, cap 4): ${row(2)}. E[X_2] = ${fmt(P.answers.e2)}.`,
    `E[X] = Σ x p(x) = ${P.atoms.map(a => `${a.x}·${a.p}`).join(' + ')} = ${fmt(P.answers.mean)}, and E[X_1] ≤ E[X_2] ≤ E[X].`];
}
export function grade(answers, raw) {
  return ['e1', 'e2', 'mean'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 1e-3; });
}
function showPractice() {
  practice = practiceProblem(practiceN);
  $('practice-id').textContent = `#${practiceN}`; $('practice-text').textContent = problemText(practice);
  for (const id of ['ans-e1', 'ans-e2', 'ans-mean']) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-solution').hidden = true;
}

// ---------------------------------------------------------------- wiring

function redrawAll() { updateStair(); updateSigned(); }
function init() {
  $('law').addEventListener('change', updateStair); $('n').addEventListener('input', updateStair);
  $('slaw').addEventListener('change', updateSigned); $('sn').addEventListener('input', updateSigned);
  showPractice();
  $('practice-new').addEventListener('click', () => { practiceN++; showPractice(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ids = ['ans-e1', 'ans-e2', 'ans-mean'], ok = grade(practice.answers, ids.map(id => $(id).value));
    ids.forEach((id, i) => $(id).setAttribute('aria-invalid', String(!ok[i])));
    const right = ok.filter(Boolean).length; $('practice-feedback').textContent = right === 3 ? 'All three correct.' : `${right} of 3 correct.`;
  });
  $('practice-show').addEventListener('click', () => { const sol = $('practice-solution'); sol.replaceChildren(...solutionText(practice).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); sol.hidden = false; });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(redrawAll));
  if (typeof matchMedia === 'function') matchMedia(NARROW).addEventListener('change', redrawAll);
  redrawAll();
}
if (typeof document !== 'undefined') init();
