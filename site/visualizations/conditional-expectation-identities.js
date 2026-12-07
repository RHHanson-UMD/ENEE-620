// Controller for the conditional-expectation-identities lesson. All mathematics lives in identities-engine.js.
import { LAWS, E, closedForm, TESTS, opTest, TAKE_OUT, identities, mse, mmse, competitors, totalVariance, practiceProblem, problemText, solutionText, grade } from './identities-engine.js';
import { fitSize, onWidthChange } from './narrow-fit.js';
export { problemText, solutionText, grade };

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
export const DEFAULTS = { ca: 2, cb: -1, cc: 3, ceps: 0.5 };
export const SELECTS = { claw: 'table', ctake: 'y', cg: 'cos' };
export const N_COMPETITORS = 200;
export const LAW_TEXT = {
  table: 'Discrete law: Y ∈ {−1, 0, 1, 2} with probabilities 0.2, 0.3, 0.35, 0.15. Given Y = y, X₁ = y² − 1 + D with D ∈ {−1, 0, 2} (probabilities depending on y), X₂ = y·D + E with E ∈ {0, 1} fair and independent, and U ∈ {1, 4} with probabilities 0.3, 0.7, independent of everything else.',
  density: 'Density law: Y has density 3y²/2 on [−1, 1]. Given Y = y, X₁ is uniform on [y, y + 1 + y²], X₂ = y·(X₁ − y) + 0.5·N with N standard normal and independent, and U is uniform on [0, 1], independent of everything else.',
};

const minus = s => String(s).replace(/-/g, '−');
export const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
export const sci = v => (v === 0 ? '0' : Math.abs(v) < 1e-3 ? minus(v.toExponential(1)) : fmt(v, 4));
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const K = () => ({ ink: css('--muted') || '#aab', line: css('--line') || '#333', a: css('--ci1') || '#8be6d9', b: css('--ci2') || '#f2c18c', fg: css('--ci0') || '#eef3fb' });
const NARROW = '(max-width: 650px)';
const narrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;
const fs = () => (narrow() ? 1.45 : 1);
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clear(svg) { [...svg.childNodes].forEach(n => { if (n.nodeName !== 'title' && n.nodeName !== 'desc') n.remove(); }); }
const pathOf = pts => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
/** Drop ticks closer than gap pixels to one already kept, keeping the first (the 0 tick) and then in order. */
const spread = (ticks, py, gap) => ticks.reduce((kept, v) => (kept.every(u => Math.abs(py(u) - py(v)) >= gap) ? [...kept, v] : kept), []);
function frame(svg, W0, H0, { x0, x1, y0, y1, xlabel = '', xticks, yticks, l = 50 }) {
  // On narrow screens the figure is drawn at its on-screen width (fitSize), so 11-unit labels are 11 px; the x-axis
  // title then sits below the tick row and the y ticks are thinned to 14 px apart.
  clear(svg); const [W, H] = fitSize(svg, W0, H0), n = W !== W0; svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const f = n ? 1 : fs(), r = n ? 22 : 12, t = 12, b = n ? 48 : 34, c = K(), px = x => l + (x - x0) / (x1 - x0) * (W - l - r), py = y => t + (y1 - y) / (y1 - y0) * (H - t - b), g = el('g', { 'aria-hidden': 'true' });
  g.append(el('line', { x1: l, x2: W - r, y1: H - b, y2: H - b, stroke: c.line, 'stroke-width': 1.2 })); g.append(el('line', { x1: l, x2: l, y1: t, y2: H - b, stroke: c.line, 'stroke-width': 1.2 }));
  for (const v of xticks ?? [x0, x1]) g.append(el('text', { x: px(v), y: H - b + (n ? 20 : 16 * fs()), 'text-anchor': 'middle', 'font-size': 11 * f, fill: c.ink }, fmt(v, Number.isInteger(v) ? 0 : 2)));
  const ys = yticks ?? [y0, y1];
  for (const v of n ? spread(ys, py, 14) : ys) g.append(el('text', { x: l - 6, y: py(v) + 4, 'text-anchor': 'end', 'font-size': 11 * f, fill: c.ink }, fmt(v, 2)));
  if (xlabel) g.append(el('text', { x: W - r, y: H - 4, 'text-anchor': 'end', 'font-size': 12 * f, fill: c.ink }, xlabel));
  svg.append(g); return { g, px, py, c };
}
/** "g = 1: 0 · g = Y: 1.1e−16 · …" with a pass mark when every value is within tol. */
export function opText(op, tol) { const ok = op.every(t => Math.abs(t.value) <= tol); return `${ok ? 'Passes' : 'Fails'}: E[(T − φ)g] for g = ${op.map(t => `${t.label}: ${sci(t.value)}`).join(' · ')}`; }

// ---------------------------------------------------------------- 01 the rules

let lawKey = 'table';
const compCache = new Map();
export function rulesState(law, opts) { return identities(law, opts); }
function updateRules() {
  lawKey = $('claw').value; const law = lawKey, tol = LAWS[law].tol;
  const a = +$('ca').value, b = +$('cb').value, c = +$('cc').value, take = $('ctake').value;
  $('ca-value').textContent = fmt(a, 1); $('cb-value').textContent = fmt(b, 1); $('cc-value').textContent = fmt(c, 1);
  $('c-law').textContent = LAW_TEXT[law];
  $('c-tol').textContent = law === 'table' ? `Exact sums: a test passes when every value is within ${sci(tol)} (rounding only).` : `Quadrature: a test passes when every value is within ${sci(tol)}.`;
  const I = rulesState(law, { a, b, c, take });
  $('lin-direct').textContent = sci(I.lin.direct); $('lin-op').textContent = opText(I.lin.op, tol);
  $('unb-EX').textContent = fmt(I.unb.EX1, 6); $('unb-Eh').textContent = fmt(I.unb.Eh1, 6); $('unb-op').textContent = opText(I.unb.op, tol);
  $('ind-EU').textContent = `${fmt(I.ind.EU, 6)} / ${fmt(I.ind.closed, 6)}`; $('ind-op').textContent = opText(I.ind.op, tol);
  $('ind-contrast').textContent = opText(opTest(law, (y, x1) => x1, () => I.unb.EX1), tol);
  $('con-op').textContent = `c: ${opText(I.con.op, tol)}`; $('con-known-op').textContent = `${TAKE_OUT[take].label}: ${opText(I.con.opKnown, tol)}`;
  $('tko-op').textContent = opText(I.tko.op, tol); $('tko-El').textContent = fmt(I.tko.El, 4); $('tko-wrong').textContent = opText(I.tko.wrong, tol);
  updateMmse(); updateTv();
}

// ---------------------------------------------------------------- 02 MMSE and total variance

export function mmseState(law, gId, eps) {
  const M = mmse(law, gId);
  if (!compCache.has(law)) compCache.set(law, Math.min(...competitors(law, N_COMPETITORS, 620).map(phi => mse(law, phi))));
  return { M, pert: M.perturbed(eps), check: M.base + eps * eps * M.Eg2, best: compCache.get(law) };
}
function updateMmse() {
  const law = lawKey, gId = $('cg').value, eps = +$('ceps').value; $('ceps-value').textContent = fmt(eps, 2);
  const S = mmseState(law, gId, eps), { M } = S, c = K();
  $('m-base').textContent = fmt(M.base, 5); $('m-pert').textContent = fmt(S.pert, 5); $('m-check').textContent = fmt(S.check, 5);
  $('m-const').textContent = `${fmt(M.EX1, 4)}, with MSE ${fmt(M.varX1, 4)}`; $('m-comp').textContent = `${fmt(S.best, 5)} (≥ ${fmt(M.base, 5)})`;
  const top = M.base + 1.5 * 1.5 * M.Eg2, F = frame($('mplot-eps'), 440, 340, { x0: -1.5, x1: 1.5, y0: 0, y1: top * 1.05, xlabel: 'ε', xticks: [-1.5, 0, 1.5], yticks: [0, M.base, top] });
  const es = Array.from({ length: 61 }, (_, i) => -1.5 + i * 0.05);
  F.g.append(el('path', { d: pathOf(es.map(e => [F.px(e), F.py(M.base + e * e * M.Eg2)])), fill: 'none', stroke: c.a, 'stroke-width': 2.4 }));
  F.g.append(el('line', { x1: F.px(-1.5), x2: F.px(1.5), y1: F.py(M.base), y2: F.py(M.base), stroke: c.ink, 'stroke-dasharray': '5 5' }));
  F.g.append(el('circle', { cx: F.px(eps), cy: F.py(S.pert), r: 6, fill: c.b }));
  const lo = M.EX1 - 2.5, hi = M.EX1 + 2.5, ctop = M.varX1 + 6.25, G = frame($('mplot-c'), 440, 340, { x0: lo, x1: hi, y0: 0, y1: ctop * 1.05, xlabel: 'constant c', xticks: [lo, M.EX1, hi], yticks: [0, M.varX1, ctop] });
  const cs = Array.from({ length: 61 }, (_, i) => lo + (i * (hi - lo)) / 60);
  G.g.append(el('path', { d: pathOf(cs.map(v => [G.px(v), G.py(M.constant(v))])), fill: 'none', stroke: c.b, 'stroke-width': 2.4 }));
  G.g.append(el('line', { x1: G.px(lo), x2: G.px(hi), y1: G.py(M.base), y2: G.py(M.base), stroke: c.a, 'stroke-dasharray': '6 5' }));
  G.g.append(el('circle', { cx: G.px(M.EX1), cy: G.py(M.varX1), r: 6, fill: c.b }));
}
function updateTv() {
  const T = totalVariance(lawKey), c = K();
  $('tv-var').textContent = fmt(T.varX1, 5); $('tv-within').textContent = fmt(T.within, 5); $('tv-between').textContent = fmt(T.between, 5); $('tv-err').textContent = sci(T.err);
  // On narrow screens the bar is drawn at its on-screen width and the two labels are stacked, left-aligned, at 12 px.
  const svg = $('tvbar'); clear(svg); const [SW, SH] = fitSize(svg, 880, 90), n = SW !== 880; svg.setAttribute('viewBox', n ? `0 0 ${SW} 106` : `0 0 ${SW} ${SH}`);
  const g = el('g', { 'aria-hidden': 'true' }), W = n ? SW - 20 : 860, x0 = 10, w1 = (W * T.within) / T.varX1, w2 = (W * T.between) / T.varX1;
  g.append(el('rect', { x: x0, y: 14, width: w1, height: 36, fill: c.a, opacity: 0.8 })); g.append(el('rect', { x: x0 + w1, y: 14, width: w2, height: 36, fill: c.b, opacity: 0.8 }));
  g.append(el('text', { x: n ? x0 : x0 + 6, y: 72, 'font-size': 12 * (n ? 1 : fs()), fill: c.ink }, `within: E[var(X₁ | Y)] = ${fmt(T.within, 3)}`));
  g.append(el('text', n ? { x: x0, y: 94, 'font-size': 12, fill: c.ink } : { x: x0 + W, y: 72, 'text-anchor': 'end', 'font-size': 12 * fs(), fill: c.ink }, `between: var(E[X₁ | Y]) = ${fmt(T.between, 3)}`));
  svg.append(g);
}

// ---------------------------------------------------------------- practice

let practice = null, practiceN = 1;
function showPractice() {
  practice = practiceProblem(practiceN);
  $('practice-id').textContent = `#${practiceN}`; $('practice-text').textContent = problemText(practice);
  for (const id of ['ans-lin', 'ans-take', 'ans-mean']) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-solution').hidden = true;
}

function init() {
  $('claw').addEventListener('change', updateRules); $('ctake').addEventListener('change', updateRules);
  for (const id of ['ca', 'cb', 'cc']) $(id).addEventListener('input', updateRules);
  $('ceps').addEventListener('input', updateMmse); $('cg').addEventListener('change', updateMmse);
  showPractice();
  $('practice-new').addEventListener('click', () => { practiceN++; showPractice(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ids = ['ans-lin', 'ans-take', 'ans-mean'], ok = grade(practice.answers, ids.map(id => $(id).value));
    ids.forEach((id, i) => $(id).setAttribute('aria-invalid', String(!ok[i])));
    const right = ok.filter(Boolean).length; $('practice-feedback').textContent = right === 3 ? 'All three correct.' : `${right} of 3 correct.`;
  });
  $('practice-show').addEventListener('click', () => { const sol = $('practice-solution'); sol.replaceChildren(...solutionText(practice).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); sol.hidden = false; });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(updateRules));
  onWidthChange(['mplot-eps', 'mplot-c', 'tvbar'].map($), updateRules);
  updateRules();
}
if (typeof document !== 'undefined') init();
