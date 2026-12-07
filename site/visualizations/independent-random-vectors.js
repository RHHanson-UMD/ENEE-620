// Controller for the independent-random-vectors lesson. All mathematics lives in indvec-engine.js.
import { DISC, discTable, contPdf, factorTests, triple, G1, G2, functionsCheck, productMoments, charCheck, practiceProblem, problemText, solutionText, grade } from './indvec-engine.js';
export { problemText, solutionText, grade };
import { fitSize, onWidthChange } from './narrow-fit.js';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
export const DEFAULTS = { vlam: 0.5, veps: 0.02, vs: 0.7, vt: -1.3 };
export const SELECTS = { vlaw: 'discrete', vg1: 'prod', vg2: 'sq', vshare: 'separate' };
export const TOL = 1e-12;

const minus = s => String(s).replace(/-/g, '−');
export const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
export const sci = v => (v === 0 ? '0' : Math.abs(v) < 1e-3 ? minus(v.toExponential(1)) : fmt(v, 4));
export const cfmt = ([re, im]) => `${fmt(re, 4)} ${im < 0 ? '−' : '+'} ${fmt(Math.abs(im), 4)}i`;
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const K = () => ({ ink: css('--muted') || '#aab', line: css('--line') || '#333', a: css('--iv1') || '#8be6d9', b: css('--iv2') || '#f2c18c', fg: css('--iv0') || '#eef3fb' });
const NARROW = '(max-width: 650px)';
const narrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;
const fs = () => (narrow() ? 1.45 : 1);
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clear(svg) { [...svg.childNodes].forEach(n => { if (n.nodeName !== 'title' && n.nodeName !== 'desc') n.remove(); }); }

/** Shaded grid of M (rows by columns) in a box; top is the value for full shade; labels on the axes; optional numbers. */
function grid(g, M, { x0, y0, w, h, top, numbers, rowLabels, colLabels, signed = false, c, f = fs() }) {
  const R = M.length, C = M[0].length, cw = w / C, ch = h / R;
  M.forEach((row, i) => row.forEach((v, j) => {
    const zero = Math.abs(v) <= TOL;
    g.append(el('rect', { x: x0 + j * cw + (numbers ? 1 : 0), y: y0 + i * ch + (numbers ? 1 : 0), width: cw - (numbers ? 2 : 0), height: ch - (numbers ? 2 : 0), fill: zero ? 'none' : signed && v < 0 ? c.b : c.a, 'fill-opacity': zero ? 0 : Math.min(1, 0.08 + 0.92 * Math.abs(v) / top), stroke: numbers ? c.line : 'none' }));
    if (numbers) g.append(el('text', { x: x0 + (j + 0.5) * cw, y: y0 + (i + 0.5) * ch + 4, 'text-anchor': 'middle', 'font-size': Math.min(12, cw / 4.2) * f, fill: c.fg }, zero ? '0' : fmt(v, 3)));
  }));
  rowLabels?.forEach((t, i) => g.append(el('text', { x: x0 - 6, y: y0 + (i + 0.5) * ch + 4, 'text-anchor': 'end', 'font-size': 11 * f, fill: c.ink }, t)));
  colLabels?.forEach((t, j) => g.append(el('text', { x: x0 + (j + 0.5) * cw, y: y0 + h + 16 * f, 'text-anchor': 'middle', 'font-size': 11 * f, fill: c.ink }, t)));
}

// ---------------------------------------------------------------- 01 factorization

export function factorState(law, lambda) { return factorTests(law, lambda); }
const N_IMG = 40;
function lawImages(law, lambda) {
  if (law === 'discrete') { const p = discTable(lambda); return { joint: p, prod: DISC.pX.map(px => DISC.pY.map(py => px * py)), rows: DISC.xs.map(String), cols: DISC.ys.map(String), numbers: true }; }
  const cells = Array.from({ length: N_IMG }, (_, i) => (i + 0.5) / N_IMG);
  return { joint: cells.slice().reverse().map(y => cells.map(x => contPdf(lambda, x, y))), prod: cells.map(() => cells.map(() => 1)), rows: null, cols: null, numbers: false };
}
function updateFactor() {
  const law = $('vlaw').value, lambda = +$('vlam').value; $('vlam-value').textContent = fmt(lambda, 2);
  const T = factorState(law, lambda), c = K();
  $('f-cdf').textContent = sci(T.cdfGap); $('f-pdf').textContent = sci(T.pdfGap); $('f-support').textContent = T.productSupport ? 'yes' : 'no: fails at once';
  const ind = T.cdfGap <= TOL && T.pdfGap <= TOL;
  $('f-verdict').textContent = ind ? 'Every test passes: X and Y are independent.' : T.productSupport ? 'The support is a product set, but the CDF and the pmf or pdf do not factor: dependent.' : 'The support is not a product set, so X and Y are dependent; the other tests fail too.';
  const I = lawImages(law, lambda), top = Math.max(...I.joint.flat(), ...I.prod.flat());
  for (const [id, M, title] of [['vjoint', I.joint, 'joint'], ['vprod', I.prod, 'product']]) {
    const svg = $(id); clear(svg); const g = el('g', { 'aria-hidden': 'true' }), [w] = fitSize(svg, 440, 400);
    if (w === 440) {
      svg.setAttribute('viewBox', '0 0 440 400');
      grid(g, M, { x0: 60, y0: 20, w: 350, h: 330, top, numbers: I.numbers, rowLabels: I.rows, colLabels: I.cols, c });
      g.append(el('text', { x: 235, y: 392, 'text-anchor': 'middle', 'font-size': 12 * fs(), fill: c.ink }, law === 'discrete' ? 'columns: y · rows: x' : 'x from 0 to 1 →, y from 0 (bottom) to 1 (top)'));
    } else {
      // Narrow screens: drawn at on-screen width; the caption sits below the column labels, on two lines when long.
      const x0 = 26, gw = w - x0 - 8, gh = Math.round(gw * 330 / 350), H = 10 + gh + (law === 'discrete' ? 46 : 42);
      svg.setAttribute('viewBox', `0 0 ${w} ${H}`);
      grid(g, M, { x0, y0: 10, w: gw, h: gh, top, numbers: I.numbers, rowLabels: I.rows, colLabels: I.cols, c, f: 1 });
      const cx = x0 + gw / 2, note = el('text', { x: cx, y: H - 6, 'text-anchor': 'middle', 'font-size': 12, fill: c.ink });
      if (law === 'discrete') note.textContent = 'columns: y · rows: x';
      else { note.setAttribute('y', H - 22); note.append(el('tspan', { x: cx }, 'x from 0 to 1 →, '), el('tspan', { x: cx, dy: 16 }, 'y from 0 (bottom) to 1 (top)')); }
      g.append(note);
    }
    svg.append(g); void title;
  }
  updateProduct();
}

// ---------------------------------------------------------------- 02 pairwise

export function pairState(eps) { return triple(eps); }
function updatePairs() {
  const eps = +$('veps').value; $('veps-value').textContent = fmt(eps, 3);
  const T = pairState(eps), c = K();
  $('p-pairs').textContent = [T.pairs.XY, T.pairs.XZ, T.pairs.YZ].map(sci).join(', '); $('p-mutual').textContent = sci(T.mutual); $('p-min').textContent = fmt(T.min, 4);
  $('p-verdict').textContent = T.mutual <= TOL ? 'ε = 0: mutually independent.' : 'Every pair is independent, but the three are not mutually independent.';
  const svg = $('vtrip'); clear(svg); const g = el('g', { 'aria-hidden': 'true' }), R = [0, 1, 2];
  const dev = R.map(z => R.map(x => R.map(y => T.p[x][y][z] - T.margins[0][x] * T.margins[1][y] * T.margins[2][z]))), top = Math.max(0.02, ...dev.flat(2).map(Math.abs));
  const [w] = fitSize(svg, 880, 240);
  if (w === 880) {
    svg.setAttribute('viewBox', '0 0 880 240');
    dev.forEach((M, z) => { const x0 = 40 + z * 285; g.append(el('text', { x: x0 + 105, y: 18, 'text-anchor': 'middle', 'font-size': 12 * fs(), fill: c.ink }, `z = ${z}`)); grid(g, M, { x0, y0: 28, w: 210, h: 180, top, numbers: true, rowLabels: R.map(String), colLabels: R.map(String), signed: true, c }); });
  } else {
    // Narrow screens: drawn at on-screen width with the three blocks stacked, one per z.
    const x0 = 26, bw = w - x0 - 8, bh = 90, step = 140;
    svg.setAttribute('viewBox', `0 0 ${w} ${3 * step}`);
    dev.forEach((M, z) => { const top0 = z * step; g.append(el('text', { x: x0 + bw / 2, y: top0 + 16, 'text-anchor': 'middle', 'font-size': 12, fill: c.ink }, `z = ${z}`)); grid(g, M, { x0, y0: top0 + 26, w: bw, h: bh, top, numbers: true, rowLabels: R.map(String), colLabels: R.map(String), signed: true, c, f: 1 }); });
  }
  svg.append(g);
}

// ---------------------------------------------------------------- 03 functions

function updateFunctions() {
  const R = functionsCheck($('vg1').value, $('vg2').value, $('vshare').value === 'shared');
  $('g-gap').textContent = sci(R.gap); $('g-values').textContent = `${R.values1.map(v => fmt(v, 0)).join(', ')} / ${R.values2.map(v => fmt(v, 0)).join(', ')}`;
  $('g-verdict').textContent = R.gap <= TOL ? 'The joint pmf factors: g₁(U) and g₂(V) are independent.' : 'Not independent: both maps read W₂.';
}

// ---------------------------------------------------------------- 04 product

function updateProduct() {
  const law = $('vlaw').value, lambda = +$('vlam').value, s = +$('vs').value, t = +$('vt').value; $('vs-value').textContent = fmt(s, 2); $('vt-value').textContent = fmt(t, 2);
  const M = productMoments(law, lambda), C = charCheck(lambda, s, t);
  $('m-exy').textContent = fmt(M.EXY, 6); $('m-prod').textContent = fmt(M.EX * M.EY, 6); $('m-cf').textContent = cfmt(C.joint); $('m-cfprod').textContent = cfmt(C.prod);
  const diff = Math.abs(M.EXY - M.EX * M.EY);
  $('m-verdict').textContent = diff <= TOL && C.gap <= TOL ? 'Both factor, as independence requires.' : `E[XY] − E[X]E[Y] = ${fmt(M.EXY - M.EX * M.EY, 6)}; the characteristic functions differ by ${sci(C.gap)}.`;
}

// ---------------------------------------------------------------- practice

let practice = null, practiceN = 1;
function showPractice() {
  practice = practiceProblem(practiceN);
  $('practice-id').textContent = `#${practiceN}`; $('practice-text').textContent = problemText(practice);
  for (const id of ['ans-point', 'ans-cdf', 'ans-exy']) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-solution').hidden = true;
}

function redrawAll() { updateFactor(); updatePairs(); updateFunctions(); }
function init() {
  $('vlaw').addEventListener('change', updateFactor); $('vlam').addEventListener('input', updateFactor);
  $('veps').addEventListener('input', updatePairs);
  for (const id of ['vg1', 'vg2', 'vshare']) $(id).addEventListener('change', updateFunctions);
  for (const id of ['vs', 'vt']) $(id).addEventListener('input', updateProduct);
  showPractice();
  $('practice-new').addEventListener('click', () => { practiceN++; showPractice(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ids = ['ans-point', 'ans-cdf', 'ans-exy'], ok = grade(practice.answers, ids.map(id => $(id).value));
    ids.forEach((id, i) => $(id).setAttribute('aria-invalid', String(!ok[i])));
    const right = ok.filter(Boolean).length; $('practice-feedback').textContent = right === 3 ? 'All three correct.' : `${right} of 3 correct.`;
  });
  $('practice-show').addEventListener('click', () => { const sol = $('practice-solution'); sol.replaceChildren(...solutionText(practice).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); sol.hidden = false; });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(redrawAll));
  if (typeof matchMedia === 'function') matchMedia(NARROW).addEventListener('change', redrawAll);
  onWidthChange(['vjoint', 'vprod', 'vtrip'].map($), redrawAll);
  redrawAll();
}
if (typeof document !== 'undefined') init();
