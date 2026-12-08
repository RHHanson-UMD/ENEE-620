// Controller for the Jensen's-inequality lesson. All mathematics lives in jensen-engine.js.
import { gPreset, law, jensen, chord, consequences, PRACTICE_G, practiceProblem, problemText, solutionText, grade } from './jensen-engine.js';
import { fitSize, thinTicks, onWidthChange } from './narrow-fit.js';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
export const DEFAULTS = { cg: 'exp', cx: -1.2, cxp: 1.8, ca: 0.35, jg: 'exp', jlaw: 'discrete', cp: 2 };

const minus = s => String(s).replace(/-/g, '−');
export const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const col = i => css(`--jn${i}`) || ['#e8eef7', '#8be6d9', '#f2c18c', '#b6a5fa'][i];
const ink = () => css('--muted') || '#aab', line = () => css('--line') || '#333';
const NARROW = '(max-width: 650px)';
const narrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;
const fs = () => (narrow() ? 1.45 : 1);
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clear(svg) { [...svg.childNodes].forEach(n => { if (n.nodeName !== 'title' && n.nodeName !== 'desc') n.remove(); }); }
const pathOf = pts => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
function frame(svg, W, H, opts) {
  const [w, h] = fitSize(svg, W, H, { minH: 260 });
  if (w !== W) return frameNarrow(svg, w, h, opts);
  const { x0, x1, y0, y1, xlabel = '', xticks, yticks, l = 52 } = opts;
  clear(svg); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  // The x tick row sits 20 below the axis, clear of the lowest y tick, with the axis title on its own row beneath it.
  const r = 12, t = 12, b = 44, px = x => l + (x - x0) / (x1 - x0) * (W - l - r), py = y => t + (y1 - y) / (y1 - y0) * (H - t - b), g = el('g', { 'aria-hidden': 'true' });
  const yz = py(Math.min(y1, Math.max(y0, 0)));
  g.append(el('line', { x1: l, x2: W - r, y1: yz, y2: yz, stroke: line(), 'stroke-width': 1.2 })); g.append(el('line', { x1: l, x2: l, y1: t, y2: H - b, stroke: line(), 'stroke-width': 1.2 }));
  const lab = v => fmt(v, Number.isInteger(v) ? 0 : Math.abs(v) < 10 ? 1 : 0);
  for (const v of xticks ?? [x0, x1]) g.append(el('text', { x: px(v), y: H - b + 20 * fs(), 'text-anchor': 'middle', 'font-size': 11 * fs(), fill: ink() }, lab(v)));
  for (const v of yticks ?? [y0, y1]) g.append(el('text', { x: l - 6, y: py(v) + 4, 'text-anchor': 'end', 'font-size': 11 * fs(), fill: ink() }, lab(v)));
  if (xlabel) g.append(el('text', { x: W - r, y: H - 4, 'text-anchor': 'end', 'font-size': 12 * fs(), fill: ink() }, xlabel));
  svg.append(g); return { g, px, py, x0, x1, y0, y1 };
}
/** Narrow screens: drawn at on-screen width with 11 px ticks, thinned so labels keep apart (0 kept), the x ticks
 *  below the lowest y tick and the axis title under the tick row. */
function frameNarrow(svg, W, H, { x0, x1, y0, y1, xlabel = '', xticks, yticks }) {
  clear(svg); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const l = 40, r = 10, t = 12, b = 40, px = x => l + (x - x0) / (x1 - x0) * (W - l - r), py = y => t + (y1 - y) / (y1 - y0) * (H - t - b), g = el('g', { 'aria-hidden': 'true' });
  const yz = py(Math.min(y1, Math.max(y0, 0)));
  g.append(el('line', { x1: l, x2: W - r, y1: yz, y2: yz, stroke: line(), 'stroke-width': 1.2 })); g.append(el('line', { x1: l, x2: l, y1: t, y2: H - b, stroke: line(), 'stroke-width': 1.2 }));
  const lab = v => fmt(v, Number.isInteger(v) ? 0 : Math.abs(v) < 10 ? 1 : 0), xs = xticks ?? [x0, x1], ys = yticks ?? [y0, y1];
  const wide = Math.max(...xs.map(v => lab(v).length));
  for (const v of thinTicks(xs, px, wide * 6.5 + 10)) g.append(el('text', { x: px(v), y: H - b + 18, 'text-anchor': 'middle', 'font-size': 11, fill: ink() }, lab(v)));
  for (const v of thinTicks(ys, py, 18)) g.append(el('text', { x: l - 8, y: py(v) + 4, 'text-anchor': 'end', 'font-size': 11, fill: ink() }, lab(v)));
  if (xlabel) g.append(el('text', { x: W - r, y: H - 4, 'text-anchor': 'end', 'font-size': 12, fill: ink() }, xlabel));
  svg.append(g); return { g, px, py, x0, x1, y0, y1 };
}
/** The graph of f over [x0, x1], split where f is infinite and clipped to [y0, y1]. */
function graph(F, f, steps = 600) {
  const segs = []; let cur = [];
  for (let i = 0; i <= steps; i++) {
    const x = F.x0 + (F.x1 - F.x0) * i / steps, y = f(x);
    if (!Number.isFinite(y)) { if (cur.length) segs.push(cur); cur = []; continue; }
    cur.push([F.px(x), F.py(Math.max(F.y0, Math.min(F.y1, y)))]);
  }
  if (cur.length) segs.push(cur);
  return segs.map(pathOf).join('');
}
const niceStep = span => { const p = 10 ** Math.floor(Math.log10(span / 4)), m = span / 4 / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : 5) * p; };
const ticks = (a, b) => { const s = niceStep(b - a), out = []; for (let v = Math.ceil(a / s) * s; v <= b + 1e-9; v += s) out.push(+v.toFixed(6)); return out; };

// ---------------------------------------------------------------- 01 chord

export function chordView(gKey, x, xp, a) {
  const C = chord(gKey, x, xp, a), g = gPreset(gKey);
  const status = !Number.isFinite(C.rhs) ? 'The chord is at +∞ because g is +∞ at an endpoint, so the inequality holds trivially.'
    : `Holds: the graph is ${fmt(C.rhs - C.lhs)} below the chord at this point.`;
  return { C, g, status };
}
function updateChord() {
  const gk = $('cg').value, x = +$('cx').value, xp = +$('cxp').value, a = +$('ca').value;
  for (const k of ['cx', 'cxp', 'ca']) $(`${k}-value`).textContent = minus($(k).value);
  const { C, g, status } = chordView(gk, x, xp, a);
  $('c-m').textContent = fmt(C.m, 3); $('c-lhs').textContent = fmt(C.lhs); $('c-rhs').textContent = fmt(C.rhs); $('c-status').textContent = status;
  const vals = [];
  for (let i = 0; i <= 600; i++) { const v = g.f(-3 + 6 * i / 600); if (Number.isFinite(v)) vals.push(v); }
  for (const v of [g.f(x), g.f(xp)]) if (Number.isFinite(v)) vals.push(v);
  const lo = Math.min(0, ...vals), hiRaw = Math.max(...[g.f(x), g.f(xp), C.lhs].filter(Number.isFinite), 1), hi = Math.min(Math.max(...vals), Math.max(hiRaw * 1.25, 2));
  const F = frame($('chordplot'), 880, 360, { x0: -3, x1: 3, y0: lo, y1: hi, xlabel: 'x', xticks: [-3, -2, -1, 0, 1, 2, 3], yticks: ticks(lo, hi) });
  F.g.append(el('path', { d: graph(F, g.f), fill: 'none', stroke: col(0), 'stroke-width': 2 }));
  if (Number.isFinite(g.f(x)) && Number.isFinite(g.f(xp))) {
    const cl = v => F.py(Math.max(lo, Math.min(hi, v)));
    F.g.append(el('line', { x1: F.px(x), y1: cl(g.f(x)), x2: F.px(xp), y2: cl(g.f(xp)), stroke: col(2), 'stroke-width': 2 }));
    F.g.append(el('circle', { cx: F.px(C.m), cy: cl(C.rhs), r: 5, fill: col(2) }));
  }
  for (const v of [x, xp]) F.g.append(el('line', { x1: F.px(v), x2: F.px(v), y1: F.py(lo), y2: F.py(hi), stroke: line(), 'stroke-dasharray': '3 4' }));
  if (Number.isFinite(C.lhs)) F.g.append(el('circle', { cx: F.px(C.m), cy: F.py(Math.max(lo, Math.min(hi, C.lhs))), r: 7, fill: 'none', stroke: col(1), 'stroke-width': 2.5 }));
}

// ---------------------------------------------------------------- 02 tangent

export function tangentView(gKey, lawKey, affine, flip) {
  const J = jensen(gKey, lawKey, { affine, flip }), s = flip ? '−g' : 'g', name = flip ? 'E[−g(X)] − (−g)(EX)' : 'E g(X) − g(EX)';
  const labels = { gex: `${s}(EX)`, eg: `E ${s}(X)`, gap: `Gap ${name}` };
  let status;
  if (!J.valid) status = 'E|X| = +∞: EX is not a number, so there is no point at which to draw ℓ, and Jensen says nothing about this law.';
  else if (!Number.isFinite(J.gEX)) status = `EX = ${fmt(J.EX)} lies outside the domain of g, so g(EX) = +∞; convexity then forces E g(X) = +∞ as well.`;
  else if (!Number.isFinite(J.gap)) status = `X leaves the domain of g with positive probability, so E ${s}(X) = ${flip ? '−∞' : '+∞'}, and the inequality holds trivially.`;
  else if (Math.abs(J.gap) < 5e-7) status = affine ? 'g is affine, so g = ℓ and the gap is 0 for every law.' : J.L.key === 'point' ? 'X is constant, so X = EX and the gap is 0 for every g.' : 'The gap is 0: on every value X takes, g coincides with the supporting line ℓ.';
  else status = flip ? `Concave: E ${s}(X) ≤ ${s}(EX), with gap ${fmt(J.gap)} ≤ 0.` : `Convex: E g(X) ≥ g(EX), with gap ${fmt(J.gap)} ≥ 0.`;
  return { J, labels, status };
}
function lawRange(L) {
  if (L.heavy) return [0, 6];
  if (L.atoms) { const [a, b] = L.support, pad = Math.max(0.6, (b - a) * 0.25); return [a - pad, b + pad]; }
  return L.key === 'gamma' ? [-0.3, 4] : [L.support[0] - 0.5, L.support[1] + 0.5];
}
function updateTangent() {
  const gk = $('jg').value, lk = $('jlaw').value, affine = $('jaffine').checked, flip = $('jflip').checked;
  $('jg').disabled = affine;
  const { J, labels, status } = tangentView(gk, lk, affine, flip), s = flip ? -1 : 1, f = x => s * J.g.f(x);
  $('j-ex').textContent = fmt(J.EX); $('j-gex').textContent = fmt(J.gEX); $('j-eg').textContent = fmt(J.Eg); $('j-gap').textContent = fmt(J.gap);
  $('j-gex-label').textContent = labels.gex; $('j-eg-label').textContent = labels.eg; $('j-gap-label').textContent = labels.gap; $('j-status').textContent = status;
  const [x0, x1] = lawRange(J.L), vals = [];
  for (let i = 0; i <= 400; i++) { const v = f(x0 + (x1 - x0) * i / 400); if (Number.isFinite(v)) vals.push(v); }
  for (const v of [J.gEX, J.Eg]) if (Number.isFinite(v)) vals.push(v);
  let lo = Math.min(0, ...vals), hi = Math.max(0.5, ...vals);
  const cap = Math.max(...[J.gEX, J.Eg, 2].filter(Number.isFinite).map(Math.abs)) * 2.2; hi = Math.min(hi, cap); lo = Math.max(lo, -cap);
  const pad = 0.08 * (hi - lo); lo -= pad; hi += pad;
  const F = frame($('jplot'), 880, 380, { x0, x1, y0: lo, y1: hi, xlabel: 'x', xticks: ticks(x0, x1), yticks: ticks(lo, hi) });
  const L = J.L;
  if (L.density) { const top = Math.max(...Array.from({ length: 201 }, (_, i) => L.density.f(x0 + (x1 - x0) * i / 200))), band = 0.18 * (hi - lo); F.g.append(el('path', { d: pathOf([[F.px(x0), F.py(lo)], ...Array.from({ length: 401 }, (_, i) => { const x = x0 + (x1 - x0) * i / 400; return [F.px(x), F.py(lo + band * L.density.f(x) / top)]; }), [F.px(x1), F.py(lo)]]) + 'Z', fill: col(3), opacity: 0.3 })); }
  F.g.append(el('path', { d: graph(F, f), fill: 'none', stroke: col(0), 'stroke-width': 2.2 }));
  if (J.line) {
    const l = x => J.line.slope * x + J.line.intercept, cl = v => F.py(Math.max(lo, Math.min(hi, v)));
    F.g.append(el('line', { x1: F.px(x0), y1: cl(l(x0)), x2: F.px(x1), y2: cl(l(x1)), stroke: col(2), 'stroke-width': 1.8, 'stroke-dasharray': '7 5' }));
  }
  if (L.atoms) for (const t of L.atoms) { const v = f(t.x); if (Number.isFinite(v)) F.g.append(el('circle', { cx: F.px(t.x), cy: F.py(Math.max(lo, Math.min(hi, v))), r: 4 + 10 * Math.sqrt(t.p), fill: col(3), opacity: 0.75 })); }
  if (J.valid && Number.isFinite(J.gEX)) {
    const yA = F.py(Math.max(lo, Math.min(hi, J.gEX))), yB = F.py(Math.max(lo, Math.min(hi, Number.isFinite(J.Eg) ? J.Eg : (flip ? lo : hi))));
    F.g.append(el('rect', { x: F.px(J.EX) - 6, y: Math.min(yA, yB), width: 12, height: Math.max(1, Math.abs(yA - yB)), fill: col(1), opacity: 0.45 }));
    F.g.append(el('circle', { cx: F.px(J.EX), cy: yA, r: 5, fill: col(2) })); F.g.append(el('circle', { cx: F.px(J.EX), cy: yB, r: 6, fill: 'none', stroke: col(1), 'stroke-width': 2.5 }));
  }
  updateCards();
}

// ---------------------------------------------------------------- 03 consequences

export function cardTexts(lawKey, p) {
  const c = consequences(lawKey, p);
  if (!c.finite) return ['EX is not finite for this law, so the card does not apply.', 'E|X| = +∞ for this law, so both sides are +∞.', 'EX = +∞ for this law, so the bound exp(E log X) ≤ EX holds trivially.'];
  return [`E X² = ${fmt(c.EX2)} ≥ (EX)² = ${fmt(c.sqMean)}; the difference is the variance, ${fmt(c.EX2 - c.sqMean)}.`,
    `(E|X|)^${p} = ${fmt(c.powMean)} ≤ E|X|^${p} = ${fmt(c.EabsP)}.`,
    c.positive ? `exp(E log X) = ${fmt(c.gm)} ≤ EX = ${fmt(c.am)}.` : 'This law puts mass on x ≤ 0, so log X is not defined everywhere and the card does not apply.'];
}
function updateCards() {
  const p = +$('cp').value; $('cp-value').textContent = String(p);
  const [a, b, c] = cardTexts($('jlaw').value, p); $('k-var').textContent = a; $('k-pow').textContent = b; $('k-amgm').textContent = c;
}

// ---------------------------------------------------------------- practice

let practice = null, practiceN = 1;
export { problemText, solutionText, grade };
function showPractice() {
  practice = practiceProblem(practiceN);
  $('practice-id').textContent = `#${practiceN}`; $('practice-text').textContent = problemText(practice);
  for (const id of ['ans-gex', 'ans-eg', 'ans-gap']) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-solution').hidden = true;
}

// ---------------------------------------------------------------- wiring

function redrawAll() { updateChord(); updateTangent(); }
function init() {
  $('cg').addEventListener('change', updateChord); for (const k of ['cx', 'cxp', 'ca']) $(k).addEventListener('input', updateChord);
  for (const k of ['jg', 'jlaw', 'jaffine', 'jflip']) $(k).addEventListener('change', updateTangent);
  $('cp').addEventListener('input', updateCards);
  showPractice();
  $('practice-new').addEventListener('click', () => { practiceN++; showPractice(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ids = ['ans-gex', 'ans-eg', 'ans-gap'], ok = grade(practice.answers, ids.map(id => $(id).value));
    ids.forEach((id, i) => $(id).setAttribute('aria-invalid', String(!ok[i])));
    const right = ok.filter(Boolean).length; $('practice-feedback').textContent = right === 3 ? 'All three correct.' : `${right} of 3 correct.`;
  });
  $('practice-show').addEventListener('click', () => { const sol = $('practice-solution'); sol.replaceChildren(...solutionText(practice).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); sol.hidden = false; });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(redrawAll));
  if (typeof matchMedia === 'function') matchMedia(NARROW).addEventListener('change', redrawAll);
  onWidthChange([$('chordplot'), $('jplot')], redrawAll);
  redrawAll();
}
if (typeof document !== 'undefined') init();
