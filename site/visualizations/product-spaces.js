// Controller for the product-spaces lesson. All mathematics lives in product-space-engine.js.
import { S, MODELS, EVENTS, modelOf, eventOf, constraints, inCylinder, productOfMarginals, cylinderProb, sample, cylinderText, setText, sub, practiceProblem, problemText, solutionText, grade } from './product-space-engine.js';
import { fitSize, onWidthChange, NARROW } from './narrow-fit.js';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
export const DEFAULTS = { pev: 'example', pmod: 'uniform' };
/** Coordinates drawn, outcomes drawn, seeded outcomes counted for the frequency, and the seed. */
export const SIZES = { n: 8, rows: 10, many: 4000, seed: 5 };
/** P(C) and the product of the one-coordinate probabilities count as equal within this tolerance. */
export const SAME = 1e-12;

export const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d));
const css = n => (typeof document === 'undefined' ? '' : getComputedStyle(document.documentElement).getPropertyValue(n).trim());
const col = i => css(`--ps${i}`) || ['#8be6d9', '#f2c18c', '#b6a5fa', '#e8eef7'][i];
const ink = () => css('--ink') || '#f6f8fc', muted = () => css('--muted') || '#aab', line = () => css('--line') || '#333';
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clear(svg) { [...svg.childNodes].forEach(n => { if (n.nodeName !== 'title' && n.nodeName !== 'desc') n.remove(); }); }

// ---------------------------------------------------------------- pure readouts (tested without a DOM)

const cache = new Map();
const outcomesFor = key => { if (!cache.has(key)) cache.set(key, { shown: sample(modelOf(key), SIZES.rows, SIZES.n, SIZES.seed), many: sample(modelOf(key), SIZES.many, SIZES.n, SIZES.seed + 1) }); return cache.get(key); };
/** Readouts for an event and a model: the event as a set, the number of constrained coordinates, the product of the
 *  one-coordinate probabilities, P(C) under the model, the frequency of C over the seeded outcomes, and which of the
 *  drawn outcomes lie in C. */
export function cylinderState(eventKey, modelKey) {
  const cyl = eventOf(eventKey), M = modelOf(modelKey), O = outcomesFor(modelKey);
  const prod = productOfMarginals(M.q, cyl), exact = cylinderProb(M, cyl);
  const freq = O.many.filter(w => inCylinder(cyl, w)).length / O.many.length, inC = O.shown.map(w => inCylinder(cyl, w));
  return { cyl, text: cylinderText(cyl), k: constraints(cyl).length, prod, exact, freq, shown: O.shown, inC, same: Math.abs(exact - prod) <= SAME };
}

function update() {
  const ek = $('pev').value, mk = $('pmod').value, R = cylinderState(ek, mk);
  $('p-event').textContent = R.text; $('p-k').textContent = String(R.k);
  $('p-prod').textContent = fmt(R.prod); $('p-exact').textContent = fmt(R.exact); $('p-freq').textContent = fmt(R.freq);
  $('p-rows').textContent = `${R.inC.filter(Boolean).length} of ${SIZES.rows}`;
  $('p-verdict').textContent = R.same ? 'equal' : 'different';
  draw(R);
}

/** The grid: one row per drawn outcome, one column per coordinate; constrained columns are shaded and carry their
 *  condition; rows in C are drawn at full strength and marked on the right. On narrow screens the viewBox is the
 *  on-screen width (fitSize), so the 12-unit letters are 12 px. */
function draw(R) {
  const svg = $('seqgrid'), [W, H] = fitSize(svg, 760, 360, { minH: 320 });
  clear(svg); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const l = 8, r = W < 500 ? 44 : 64, t = 50, b = 8, n = SIZES.n, rows = SIZES.rows;
  const cw = (W - l - r) / n, rh = (H - t - b) / rows, cx = i => l + (i - 0.5) * cw, ry = j => t + j * rh;
  const C = new Map(constraints(R.cyl)), g = el('g', { 'aria-hidden': 'true' });
  for (let i = 1; i <= n; i++) {
    const on = C.has(i);
    if (on) g.append(el('rect', { x: l + (i - 1) * cw + 1, y: 4, width: cw - 2, height: H - 8, rx: 4, fill: col(3), opacity: 0.12 }));
    g.append(el('text', { x: cx(i), y: 18, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': on ? 700 : 400, fill: on ? ink() : muted() }, `ω${sub(i)}`));
    if (on) g.append(el('text', { x: cx(i), y: 38, 'text-anchor': 'middle', 'font-size': 12, fill: ink() }, setText(C.get(i))));
  }
  g.append(el('text', { x: W - r / 2, y: 18, 'text-anchor': 'middle', 'font-size': 12, fill: muted() }, 'in C'));
  g.append(el('line', { x1: l, x2: W - 4, y1: t - 4, y2: t - 4, stroke: line(), 'stroke-width': 1 }));
  R.shown.forEach((w, j) => {
    const hit = R.inC[j], y = ry(j);
    w.forEach((x, k) => {
      const i = k + 1, ok = !C.has(i) || C.get(i).includes(x);
      g.append(el('rect', { x: l + k * cw + 3, y: y + 2, width: cw - 6, height: rh - 4, rx: 3, fill: col(S.indexOf(x)), opacity: hit ? 0.45 : 0.14, stroke: C.has(i) && !ok ? col(1) : 'none', 'stroke-width': 1.5 }));
      g.append(el('text', { x: cx(i), y: y + rh / 2 + 4, 'text-anchor': 'middle', 'font-size': 12, fill: ink(), opacity: hit ? 1 : 0.45 }, x));
    });
    if (hit) g.append(el('circle', { cx: W - r / 2, cy: y + rh / 2, r: Math.min(7, rh / 3), fill: col(0) }));
    else g.append(el('circle', { cx: W - r / 2, cy: y + rh / 2, r: Math.min(5, rh / 4), fill: 'none', stroke: muted(), 'stroke-width': 1 }));
  });
  svg.append(g);
}

// ---------------------------------------------------------------- practice

let practice = null, practiceN = 1;
export { problemText, solutionText, grade };
const FIELDS = ['ans-cyl', 'ans-same'];
function showPractice() {
  practice = practiceProblem(practiceN);
  $('practice-id').textContent = `#${practiceN}`; $('practice-text').textContent = problemText(practice);
  for (const id of FIELDS) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-solution').hidden = true;
}

// ---------------------------------------------------------------- wiring

function init() {
  $('pev').addEventListener('change', update); $('pmod').addEventListener('change', update);
  showPractice();
  $('practice-new').addEventListener('click', () => { practiceN++; showPractice(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ok = grade(practice.answers, FIELDS.map(id => $(id).value));
    FIELDS.forEach((id, i) => $(id).setAttribute('aria-invalid', String(!ok[i])));
    const right = ok.filter(Boolean).length; $('practice-feedback').textContent = right === 2 ? 'Both correct.' : `${right} of 2 correct.`;
  });
  $('practice-show').addEventListener('click', () => { const sol = $('practice-solution'); sol.replaceChildren(...solutionText(practice).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); sol.hidden = false; });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(update));
  if (typeof matchMedia === 'function') matchMedia(NARROW).addEventListener('change', update);
  onWidthChange([$('seqgrid')], update);
  update();
}
if (typeof document !== 'undefined') init();
export { MODELS, EVENTS };
