// Controller for the discrete-continuous-laws lesson. All mathematics lives in laws-engine.js.
import { fitSize, onWidthChange } from './narrow-fit.js';
import { pmfAtoms, PMFS, pmfF, pmfFplus, PDFS, spike, smallInterval, mixture, decompose, cantorF, cantorLevel, practiceProblem, problemText, solutionText, grade } from './laws-engine.js';
export { problemText, solutionText, grade };

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
export const DEFAULTS = { flam: 2.5, fx: 2, dc: 12, dx: 0.9, ddx: -1.5, malpha: 0.6, cn: 3 };
export const SELECTS = { fpmf: 'poisson', fpdf: 'gamma2', mpdf: 'gamma2' };
export const MIX_VIEW = [-2, 8];

const minus = s => String(s).replace(/-/g, '−');
export const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const sci = v => (v === 0 ? '0' : Math.abs(v) < 1e-3 ? minus(v.toExponential(1)) : fmt(v, 4));
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const K = () => ({ ink: css('--muted') || '#aab', line: css('--line') || '#333', a: css('--dl1') || '#8be6d9', b: css('--dl2') || '#f2c18c', fg: css('--dl0') || '#eef3fb', bg: css('--dl3') || '#111821' });
const NARROW = '(max-width: 650px)';
const narrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;
// fitted: the figure being drawn uses its on-screen width as its viewBox width (narrow screens), so its fonts need no
// extra scale and its axes use the narrow offsets in axes(). Otherwise the design size and the 1.45 narrow scale apply.
let fitted = false;
const fs = () => (narrow() && !fitted ? 1.45 : 1);
/** The plot box for svg: the design box at the design size W × H, or on narrow screens a box filling the on-screen
 *  width w with a height of max(240, min(H, 1.1w)). Sets the viewBox and the fitted flag. */
function place(svg, W, H, box) {
  const [w] = fitSize(svg, W, H);
  fitted = w < W;
  if (!fitted) { svg.setAttribute('viewBox', `0 0 ${W} ${H}`); return box; }
  const h = Math.round(Math.max(240, Math.min(H, 1.1 * w)));
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  return { l: box.l, t: box.t, w: w - box.l - 12, h: h - box.t - 50 };
}
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clear(svg) { [...svg.childNodes].forEach(n => { if (n.nodeName !== 'title' && n.nodeName !== 'desc') n.remove(); }); }
function frame(box, [x0, x1], [y0, y1]) { return { ...box, X: x => box.l + ((x - x0) / (x1 - x0)) * box.w, Y: y => box.t + box.h - ((y - y0) / (y1 - y0)) * box.h, x0, x1, y0, y1 }; }
function axes(g, P, c, { xl, yl, xt = 5, yt = 4, yd = 2 }) {
  g.append(el('rect', { x: P.l, y: P.t, width: P.w, height: P.h, fill: 'none', stroke: c.line }));
  const wide = !fitted && !narrow(), xo = fitted ? 18 : wide ? 20 : 16 * fs(), yo = fitted ? 8 : 6, yx = fitted ? 12 : 14;
  for (let i = 0; i <= xt; i++) { const x = P.x0 + ((P.x1 - P.x0) * i) / xt; g.append(el('text', { x: P.X(x), y: P.t + P.h + xo, 'text-anchor': 'middle', 'font-size': 11 * fs(), fill: c.ink }, fmt(x, Math.abs(P.x1 - P.x0) >= 5 ? 0 : 1))); }
  for (let i = 0; i <= yt; i++) { const y = P.y0 + ((P.y1 - P.y0) * i) / yt; g.append(el('text', { x: P.l - yo, y: P.Y(y) + 4, 'text-anchor': 'end', 'font-size': 11 * fs(), fill: c.ink }, fmt(y, yd))); }
  if (xl) g.append(el('text', { x: P.l + P.w / 2, y: P.t + P.h + (wide ? 38 : 34 * fs()), 'text-anchor': 'middle', 'font-size': 12 * fs(), fill: c.ink }, xl));
  if (yl) g.append(el('text', { x: yx, y: P.t + P.h / 2, 'text-anchor': 'middle', 'font-size': 12 * fs(), fill: c.ink, transform: `rotate(-90 ${yx} ${P.t + P.h / 2})` }, yl));
}
const path = (P, xs, f) => xs.map((x, k) => `${k ? 'L' : 'M'}${P.X(x).toFixed(1)},${P.Y(f(x)).toFixed(1)}`).join('');
const grid = (a, b, n) => Array.from({ length: n + 1 }, (_, k) => a + ((b - a) * k) / n);
/** Staircase with filled dots at F(xᵢ) and open dots at F(xᵢ+). */
function staircase(g, P, atoms, F, c, color) {
  const inView = atoms.filter(([x]) => x > P.x0 && x < P.x1).map(([x]) => x), br = [P.x0, ...inView, P.x1];
  for (let i = 0; i + 1 < br.length; i++) { const l = br[i], r = br[i + 1]; g.append(el('path', { d: path(P, grid(l, r, 60), t => F(Math.min(Math.max(t, l + 1e-9), r - 1e-9))), fill: 'none', stroke: color, 'stroke-width': 2.5 })); }
  for (const x of inView) { const lo = F(x), hi = F(x + 1e-9); if (hi - lo < 1e-6) continue; g.append(el('circle', { cx: P.X(x), cy: P.Y(hi), r: 4 * fs(), fill: c.bg, stroke: color, 'stroke-width': 2 })); g.append(el('circle', { cx: P.X(x), cy: P.Y(lo), r: 4 * fs(), fill: color })); }
}

// ---------------------------------------------------------------- 01 the two forms

export function formsState(pmf, lam, pdf, x) {
  const A = pmfAtoms(pmf, lam), atom = A.find(([a]) => Math.abs(a - x) < 1e-9), L = PDFS[pdf], e = 1e-5;
  return { atoms: A, jump: pmfFplus(A, x) - pmfF(A, x), p: atom ? atom[1] : 0, slope: (L.F(x + e) - L.F(x - e)) / (2 * e), f: L.f(x) };
}
function updateForms() {
  const pmf = $('fpmf').value, lam = +$('flam').value, pdf = $('fpdf').value, x = Math.round(+$('fx').value * 100) / 100, S = formsState(pmf, lam, pdf, x), c = K();
  $('flam-value').textContent = fmt(lam, 1); $('fx-value').textContent = fmt(x, 2);
  $('flam').disabled = pmf !== 'poisson';
  $('f-jump').textContent = fmt(S.jump); $('f-p').textContent = fmt(S.p); $('f-slope').textContent = fmt(S.slope); $('f-f').textContent = fmt(S.f);
  const BOX = { l: 56, t: 14, w: 340, h: 320 };
  let svg = $('fdisc'); clear(svg); let g = el('g', { 'aria-hidden': 'true' }); let P = frame(place(svg, 440, 400, BOX), PMFS[pmf].view, [0, 1]);
  axes(g, P, c, { xl: 'x', yl: 'F(x)  ·  2p(x)' });
  S.atoms.filter(([a]) => a > P.x0 && a < P.x1).forEach(([a, p]) => g.append(el('line', { x1: P.X(a), x2: P.X(a), y1: P.Y(0), y2: P.Y(Math.min(1, 2 * p)), stroke: c.b, 'stroke-width': 3, 'stroke-opacity': 0.75 })));
  staircase(g, P, S.atoms, t => pmfF(S.atoms, t), c, c.a);
  if (x > P.x0 && x < P.x1) g.append(el('line', { x1: P.X(x), x2: P.X(x), y1: P.t, y2: P.t + P.h, stroke: c.fg, 'stroke-dasharray': '4 4' }));
  svg.append(g);
  const L = PDFS[pdf], top = Math.max(...grid(L.view[0], L.view[1], 300).map(L.f)); svg = $('fcont'); clear(svg); g = el('g', { 'aria-hidden': 'true' }); P = frame(place(svg, 440, 400, BOX), L.view, [0, 1]);
  axes(g, P, c, { xl: 'x', yl: 'F(x)  ·  f(x) scaled' });
  const xs = grid(L.view[0], L.view[1], 300), sc = 0.9 / top;
  g.append(el('path', { d: `${path(P, xs, t => sc * L.f(t))}L${P.X(L.view[1])},${P.Y(0)}L${P.X(L.view[0])},${P.Y(0)}Z`, fill: c.b, 'fill-opacity': 0.25, stroke: c.b }));
  g.append(el('path', { d: path(P, xs, L.F), fill: 'none', stroke: c.a, 'stroke-width': 2.5 }));
  if (x > P.x0 && x < P.x1) { const w = (P.x1 - P.x0) * 0.08; g.append(el('line', { x1: P.X(x - w), x2: P.X(x + w), y1: P.Y(L.F(x) - S.f * w), y2: P.Y(L.F(x) + S.f * w), stroke: c.fg, 'stroke-dasharray': '5 4', 'stroke-width': 2 })); g.append(el('circle', { cx: P.X(x), cy: P.Y(L.F(x)), r: 4 * fs(), fill: c.fg })); }
  svg.append(g);
}

// ---------------------------------------------------------------- 02 density is not a probability

function updateDensity() {
  const cc = +$('dc').value, x = +$('dx').value, dx = 10 ** +$('ddx').value, S = smallInterval(cc, x, dx), c = K();
  $('dc-value').textContent = String(cc); $('dx-value').textContent = fmt(x, 2); $('ddx-value').textContent = `s = ${fmt(+$('ddx').value, 2)}, dx = ${dx < 1e-3 ? minus(dx.toExponential(1)) : fmt(dx, 4)}`;
  $('d-peak').textContent = fmt(spike.f(cc, 1 - 1e-12), 2); $('d-f').textContent = fmt(spike.f(cc, x)); $('d-fdx').textContent = sci(S.fdx); $('d-P').textContent = sci(S.P); $('d-gap').textContent = `${fmt((100 * Math.abs(S.fdx - S.P)) / S.P, 2)}%`;
  const svg = $('dplot'); clear(svg); const g = el('g', { 'aria-hidden': 'true' }), top = Math.max(1, cc + 1), P = frame(place(svg, 760, 340, { l: 56, t: 14, w: 680, h: 270 }), [0, 1], [0, top]);
  axes(g, P, c, { xl: 'x', yl: 'f_c(x)', yd: 0 });
  const r = Math.min(x + dx, 1); g.append(el('path', { d: `M${P.X(x)},${P.Y(0)}${path(P, grid(x, r, 40), t => spike.f(cc, Math.min(t, 1 - 1e-12))).replace(/^M/, 'L')}L${P.X(r)},${P.Y(0)}Z`, fill: c.b, 'fill-opacity': 0.55 }));
  g.append(el('path', { d: path(P, grid(0, 1 - 1e-9, 400), t => spike.f(cc, t)), fill: 'none', stroke: c.a, 'stroke-width': 2.5 }));
  g.append(el('line', { x1: P.l, x2: P.l + P.w, y1: P.Y(1), y2: P.Y(1), stroke: c.ink, 'stroke-dasharray': '3 4' }));
  g.append(el('text', { x: P.l + 6, y: P.Y(1) - 5, 'font-size': 11 * fs(), fill: c.ink }, 'height 1'));
  svg.append(g);
}

// ---------------------------------------------------------------- 03 mixtures

export function mixState(alpha, pdf) {
  const M = mixture(alpha, pdf, 'four'), D = decompose(M.F, M.Fplus, MIX_VIEW);
  let err = 0; if (alpha > 0) for (const x of grid(MIX_VIEW[0], MIX_VIEW[1], 400)) err = Math.max(err, Math.abs(D.Fcont(x) - M.Fc(x)));
  return { M, D, err: alpha > 0 ? err : NaN };
}
function updateMix() {
  const alpha = +$('malpha').value, pdf = $('mpdf').value, S = mixState(alpha, pdf), c = K();
  $('malpha-value').textContent = fmt(alpha, 2); $('m-alpha').textContent = fmt(S.D.alpha, 6);
  $('m-jumps').textContent = S.D.jumps.length ? S.D.jumps.map(([x, s]) => `${fmt(x, 2)}: ${fmt(s, 3)}`).join(', ') : 'none';
  $('m-err').textContent = alpha > 0 ? sci(S.err) : '—';
  $('m-status').textContent = alpha === 0 ? 'α = 0: the law is purely discrete, so there is no continuous part to recover.' : alpha === 1 ? 'α = 1: no jumps, so the law is purely absolutely continuous.' : `The jumps add up to ${fmt(1 - S.D.alpha, 4)} = 1 − α, and the rest is α times the continuous CDF.`;
  const BOX = { l: 56, t: 14, w: 340, h: 300 }, xs = grid(MIX_VIEW[0], MIX_VIEW[1], 400);
  let svg = $('mmix'); clear(svg); let g = el('g', { 'aria-hidden': 'true' }); let P = frame(place(svg, 440, 380, BOX), MIX_VIEW, [0, 1]);
  axes(g, P, c, { xl: 'x', yl: 'F(x)' }); staircase(g, P, S.M.atoms, S.M.F, c, c.a); svg.append(g);
  svg = $('mparts'); clear(svg); g = el('g', { 'aria-hidden': 'true' }); P = frame(place(svg, 440, 380, BOX), MIX_VIEW, [0, 1]); axes(g, P, c, { xl: 'x', yl: 'parts' });
  if (S.D.alpha > 1e-12) g.append(el('path', { d: path(P, xs, t => S.D.alpha * S.D.Fcont(t)), fill: 'none', stroke: c.a, 'stroke-width': 2.5 }));
  const Fd = t => S.D.jumps.reduce((u, [y, s]) => u + (y < t ? s : 0), 0); staircase(g, P, S.D.jumps, Fd, c, c.b);
  svg.append(g);
}

// ---------------------------------------------------------------- 04 Cantor

export function cantorState(n) { let sup = 0; for (let i = 0; i <= 1500; i++) { const x = i / 1500; sup = Math.max(sup, Math.abs(cantorF(n, x) - cantorF(Infinity, x))); } return { ...cantorLevel(n), sup }; }
function pieces(n) { let iv = [[0, 1]]; for (let k = 0; k < n; k++) iv = iv.flatMap(([a, b]) => { const t = (b - a) / 3; return [[a, a + t], [b - t, b]]; }); return iv; }
function updateCantor() {
  const n = +$('cn').value, S = cantorState(n), c = K();
  $('cn-value').textContent = String(n); $('k-pieces').textContent = String(S.pieces); $('k-len').textContent = fmt(S.length, 4); $('k-height').textContent = fmt(S.height, 2); $('k-sup').textContent = sci(S.sup);
  const svg = $('kplot'); clear(svg); const g = el('g', { 'aria-hidden': 'true' }), P = frame(place(svg, 760, 380, { l: 56, t: 14, w: 680, h: 290 }), [0, 1], [0, 1]), xs = grid(0, 1, 1458);
  axes(g, P, c, { xl: 'x', yl: 'F(x)' });
  g.append(el('path', { d: path(P, xs, x => cantorF(Infinity, x)), fill: 'none', stroke: c.b, 'stroke-width': 2, 'stroke-dasharray': '6 4' }));
  g.append(el('path', { d: path(P, xs, x => cantorF(n, x)), fill: 'none', stroke: c.a, 'stroke-width': 2.5 }));
  if (n <= 7) for (const [a, b] of pieces(n)) g.append(el('rect', { x: P.X(a), y: P.Y(0) - 8, width: Math.max(0.6, P.X(b) - P.X(a)), height: 6, fill: c.a }));
  svg.append(g);
}

// ---------------------------------------------------------------- practice

let practice = null, practiceN = 1;
function showPractice() {
  practice = practiceProblem(practiceN);
  $('practice-id').textContent = `#${practiceN}`; $('practice-text').textContent = problemText(practice);
  for (const id of ['ans-f1', 'ans-atom', 'ans-closed']) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-solution').hidden = true;
}

function redrawAll() { updateForms(); updateDensity(); updateMix(); updateCantor(); }
function init() {
  for (const id of ['fpmf', 'fpdf']) $(id).addEventListener('change', updateForms); for (const id of ['flam', 'fx']) $(id).addEventListener('input', updateForms);
  for (const id of ['dc', 'dx', 'ddx']) $(id).addEventListener('input', updateDensity);
  $('malpha').addEventListener('input', updateMix); $('mpdf').addEventListener('change', updateMix);
  $('cn').addEventListener('input', updateCantor);
  showPractice();
  $('practice-new').addEventListener('click', () => { practiceN++; showPractice(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ids = ['ans-f1', 'ans-atom', 'ans-closed'], ok = grade(practice.answers, ids.map(id => $(id).value));
    ids.forEach((id, i) => $(id).setAttribute('aria-invalid', String(!ok[i])));
    const right = ok.filter(Boolean).length; $('practice-feedback').textContent = right === 3 ? 'All three correct.' : `${right} of 3 correct.`;
  });
  $('practice-show').addEventListener('click', () => { const sol = $('practice-solution'); sol.replaceChildren(...solutionText(practice).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); sol.hidden = false; });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(redrawAll));
  if (typeof matchMedia === 'function') matchMedia(NARROW).addEventListener('change', redrawAll);
  onWidthChange(['fdisc', 'fcont', 'dplot', 'mmix', 'mparts', 'kplot'].map($), redrawAll);
  redrawAll();
}
if (typeof document !== 'undefined') init();
