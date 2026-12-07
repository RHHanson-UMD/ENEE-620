// Controller for the conditional-probability-bayes lesson. All mathematics lives in bayes-engine.js.
import { OUTCOMES, EVENTS, conditional, axioms, counts, pairLaw, complementGaps, SCENARIOS, bayes, practiceProblem, problemText, solutionText, grade } from './bayes-engine.js';
import { fitSize, onWidthChange } from './narrow-fit.js';
export { problemText, solutionText, grade };

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
export const DEFAULTS = { in: 3, ipe: 0.3, ipf: 0.6, idelta: 0, bl1: 0.02, bl2: 0.05, bl3: 0.11 };
export const SELECTS = { aev: 'low', bscen: 'sorter' };
export const WIDS = OUTCOMES.map((_, i) => `w-${i + 1}`);
export const TOL = 1e-12;

const minus = s => String(s).replace(/-/g, '−');
export const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const sci = v => (Math.abs(v) < 1e-12 ? '0' : Math.abs(v) < 1e-3 ? minus(v.toExponential(1)) : fmt(v, 4));
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const K = () => ({ ink: css('--muted') || '#aab', line: css('--line') || '#333', a: css('--cp1') || '#8be6d9', b: css('--cp2') || '#f2c18c', c: css('--cp4') || '#b6a4f5', fg: css('--cp0') || '#eef3fb' });
const NARROW = '(max-width: 650px)';
const narrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;
const fs = () => (narrow() ? 1.45 : 1);
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clear(svg) { [...svg.childNodes].forEach(n => { if (n.nodeName !== 'title' && n.nodeName !== 'desc') n.remove(); }); }
/** On narrow screens the figure is redrawn at its on-screen width w (one unit = one pixel) with height h; null otherwise,
 *  and the design viewBox is kept. */
function narrowBox(svg, W0, H0, h) {
  const [w] = fitSize(svg, W0, H0);
  if (w >= W0) { svg.setAttribute('viewBox', `0 0 ${W0} ${H0}`); return null; }
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`); return { w, h };
}

// ---------------------------------------------------------------- 01 conditioning

export const readWeights = () => WIDS.map(id => { const s = String($(id).value).trim().replace(/−/g, '-'); return s === '' ? NaN : Number(s); });
export function condState(weights, ev) { const C = conditional(weights, EVENTS[ev].set); if (!C || !C.cond) return C; return { ...C, ax: axioms(C.cond) }; }
function updateCond() {
  const w = readWeights(), ev = $('aev').value, S = condState(w, ev), c = K(), A = new Set(EVENTS[ev].set);
  WIDS.forEach((id, i) => $(id).setAttribute('aria-invalid', String(!(w[i] >= 0))));
  const svg = $('aplot'); clear(svg); const N = narrowBox(svg, 760, 320, 268);
  if (!S) { $('a-status').textContent = 'Enter nonnegative weights with a positive total.'; for (const id of ['a-PA', 'a-total', 'a-min', 'a-add']) $(id).textContent = '—'; return; }
  $('a-PA').textContent = fmt(S.PA);
  if (!S.cond) { $('a-status').textContent = 'P(A) = 0, so P(· | A) is not defined; give an outcome in A a positive weight.'; for (const id of ['a-total', 'a-min', 'a-add']) $(id).textContent = '—'; }
  else { $('a-total').textContent = fmt(S.ax.total, 6); $('a-min').textContent = fmt(Math.min(...S.cond), 4); $('a-add').textContent = sci(S.ax.addGap); $('a-status').textContent = 'P(· | A) is nonnegative, gives Ω probability 1 and is additive on all 6561 disjoint pairs: it is a probability measure.'; }
  const g = el('g', { 'aria-hidden': 'true' }), l = N ? 40 : 56, t = 14, W = N ? N.w - l - 6 : 680, H = N ? 200 : 250, top = Math.max(...S.P, ...(S.cond ?? [0])) * 1.1 || 1, cw = W / OUTCOMES.length;
  g.append(el('rect', { x: l, y: t, width: W, height: H, fill: 'none', stroke: c.line }));
  for (let k = 0; k <= 4; k++) { const v = (top * k) / 4; g.append(el('text', { x: l - 6, y: t + H - (H * k) / 4 + 4, 'text-anchor': 'end', 'font-size': N ? 11 : 11 * fs(), fill: c.ink }, fmt(v, 2))); }
  OUTCOMES.forEach((name, i) => {
    const x = l + i * cw, bw = cw * 0.34;
    if (A.has(i)) g.append(el('rect', { x: x + 2, y: t + 1, width: cw - 4, height: H - 2, fill: c.a, 'fill-opacity': 0.08 }));
    g.append(el('rect', { x: x + cw * 0.12, y: t + H - (H * S.P[i]) / top, width: bw, height: (H * S.P[i]) / top, fill: c.ink }));
    if (S.cond) g.append(el('rect', { x: x + cw * 0.54, y: t + H - (H * S.cond[i]) / top, width: bw, height: (H * S.cond[i]) / top, fill: c.a }));
    // Narrow: outcome names alternate between two rows so neighbouring names do not collide.
    g.append(el('text', { x: x + cw / 2, y: N ? t + H + 17 + (i % 2) * 17 : t + H + 18 * fs(), 'text-anchor': 'middle', 'font-size': N ? 11 : 12 * fs(), fill: A.has(i) ? c.fg : c.ink, 'font-weight': A.has(i) ? 700 : 400 }, `${name}${A.has(i) ? ' ∈ A' : ''}`));
  });
  svg.append(g);
}

// ---------------------------------------------------------------- 02 independence

export function compState(pE, pF, delta) { const T = pairLaw(pE, pF, delta); return T ? { table: T, gaps: complementGaps(T) } : null; }
function updateInd() {
  const n = +$('in').value, C = counts(n), c = K(); $('in-value').textContent = String(n); $('i-mutual').textContent = String(C.mutual); $('i-pair').textContent = String(C.pairwise);
  const svg = $('iplot'); clear(svg); const N = narrowBox(svg, 760, 300, 250); const g = el('g', { 'aria-hidden': 'true' }), l = N ? 44 : 56, t = 14, W = N ? N.w - l - 12 : 680, H = N ? 190 : 230, X = k => l + ((k - 2) / 8) * W, Y = v => t + H - (Math.log10(v) / Math.log10(1013)) * H;
  g.append(el('rect', { x: l, y: t, width: W, height: H, fill: 'none', stroke: c.line }));
  for (const v of [1, 10, 100, 1000]) g.append(el('text', { x: l - 6, y: Y(v) + 4, 'text-anchor': 'end', 'font-size': N ? 11 : 11 * fs(), fill: c.ink }, String(v)));
  for (let k = 2; k <= 10; k++) g.append(el('text', { x: X(k), y: t + H + (N ? 16 : 16 * fs()), 'text-anchor': 'middle', 'font-size': N ? 11 : 11 * fs(), fill: c.ink }, String(k)));
  for (const [key, col] of [['mutual', c.a], ['pairwise', c.b]]) {
    const pts = Array.from({ length: 9 }, (_, i) => [i + 2, counts(i + 2)[key]]);
    g.append(el('path', { d: pts.map(([k, v], i) => `${i ? 'L' : 'M'}${X(k).toFixed(1)},${Y(v).toFixed(1)}`).join(''), fill: 'none', stroke: col, 'stroke-width': 2.5 }));
    pts.forEach(([k, v]) => g.append(el('circle', { cx: X(k), cy: Y(v), r: (k === n ? 6 : 3.5) * fs(), fill: col })));
  }
  g.append(el('text', { x: l + W / 2, y: t + H + (N ? 38 : 34 * fs()), 'text-anchor': 'middle', 'font-size': N ? 12 : 12 * fs(), fill: c.ink }, 'number of events n'));
  svg.append(g);
  const pE = +$('ipe').value, pF = +$('ipf').value, d = +$('idelta').value, S = compState(pE, pF, d);
  $('ipe-value').textContent = fmt(pE, 2); $('ipf-value').textContent = fmt(pF, 2); $('idelta-value').textContent = fmt(d, 3);
  const ids = { 'E,F': 'c-ef', 'Eᶜ,F': 'c-ecf', 'E,Fᶜ': 'c-efc', 'Eᶜ,Fᶜ': 'c-ecfc' };
  if (!S) { for (const id of Object.values(ids)) $(id).textContent = '—'; $('c-status').textContent = 'This δ would make a probability negative for these P(E) and P(F); move δ toward 0.'; return; }
  for (const [k, id] of Object.entries(ids)) $(id).textContent = sci(S.gaps[k]);
  $('c-status').textContent = Math.abs(d) < TOL ? 'δ = 0: E and F are independent, and so is every pair of an event and a complement.' : `All four product rules fail by ${fmt(Math.abs(d), 3)}: independence fails for every pairing at once.`;
}

// ---------------------------------------------------------------- 03 Bayes

const LIKE = ['bl1', 'bl2', 'bl3'];
export function bayesState(scen, like) { const S = SCENARIOS[scen]; return { S, B: bayes(S.prior, like) }; }
const list = v => (v ? v.map(x => fmt(x, 3)).join(', ') : '—');
function loadScenario() { const S = SCENARIOS[$('bscen').value]; S.like.forEach((l, i) => { $(LIKE[i]).value = String(l); }); updateBayes(); }
function updateBayes() {
  const scen = $('bscen').value, like = LIKE.map(id => +$(id).value), { S, B } = bayesState(scen, like), c = K(), cols = [c.a, c.b, c.c];
  LIKE.forEach((id, i) => { $(`${id}-value`).textContent = fmt(like[i], 3); $(`${id}-name`).textContent = `P(${S.effect} | ${S.causes[i]})`; });
  $('b-total').textContent = fmt(B.total, 4); $('b-prior').textContent = list(S.prior); $('b-post').textContent = list(B.post);
  if (!B.post) $('b-status').textContent = 'P(E) = 0: the effect cannot occur, so there is nothing to condition on.';
  else { const k = B.post.indexOf(Math.max(...B.post)); $('b-status').textContent = `Given "${S.effect}", the most likely cause is ${S.causes[k]} (${fmt(B.post[k], 3)}), against a prior of ${fmt(S.prior[k], 3)}.`; }
  let svg = $('barea'); clear(svg); let g = el('g', { 'aria-hidden': 'true' }); const N = narrowBox(svg, 440, 380, 300), l = N ? 16 : 40, t = 14, W = N ? N.w - 2 * l : 360, H = N ? 240 : 300; let x = l;
  g.append(el('rect', { x: l, y: t, width: W, height: H, fill: 'none', stroke: c.line }));
  S.prior.forEach((p, i) => {
    const w = W * p; g.append(el('rect', { x, y: t, width: w, height: H, fill: cols[i], 'fill-opacity': 0.12, stroke: c.line }));
    g.append(el('rect', { x, y: t + H - H * like[i], width: w, height: H * like[i], fill: cols[i], 'fill-opacity': 0.85 }));
    // Narrow: the middle cause's name drops to a second row, clear of its neighbours.
    g.append(el('text', { x: x + w / 2, y: N ? t + H + 17 + (i % 2) * 16 : t + H + 18 * fs(), 'text-anchor': 'middle', 'font-size': N ? 11 : 11 * fs(), fill: c.ink }, S.causes[i])); x += w;
  });
  svg.append(g);
  svg = $('bbars'); clear(svg); g = el('g', { 'aria-hidden': 'true' });
  const M = narrowBox(svg, 440, 380, 300), BH = M ? 240 : H, bw = M ? Math.round(M.w * 0.3) : 100;
  [['prior', S.prior], ['posterior', B.post]].forEach(([name, v], k) => {
    const bx = M ? Math.round(M.w * (0.12 + k * 0.46)) : 80 + k * 170; let y = t + BH; g.append(el('text', { x: bx + bw / 2, y: t + BH + (M ? 18 : 18 * fs()), 'text-anchor': 'middle', 'font-size': M ? 12 : 12 * fs(), fill: c.ink }, name));
    if (!v) return; v.forEach((p, i) => { const h = BH * p; y -= h; g.append(el('rect', { x: bx, y, width: bw, height: h, fill: cols[i], 'fill-opacity': 0.85, stroke: c.line })); if (h > 16) g.append(el('text', { x: bx + bw / 2, y: y + h / 2 + 4, 'text-anchor': 'middle', 'font-size': M ? 12 : 12 * fs(), fill: '#111' }, fmt(p, 3))); });
  });
  svg.append(g);
}

// ---------------------------------------------------------------- practice

let practice = null, practiceN = 1;
function showPractice() {
  practice = practiceProblem(practiceN);
  $('practice-id').textContent = `#${practiceN}`; $('practice-text').textContent = problemText(practice);
  for (const id of ['ans-total', 'ans-post1', 'ans-no3']) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-solution').hidden = true;
}

function redrawAll() { updateCond(); updateInd(); updateBayes(); }
function init() {
  $('aev').addEventListener('change', updateCond); for (const id of WIDS) $(id).addEventListener('input', updateCond);
  for (const id of ['in', 'ipe', 'ipf', 'idelta']) $(id).addEventListener('input', updateInd);
  $('bscen').addEventListener('change', loadScenario); for (const id of LIKE) $(id).addEventListener('input', updateBayes);
  showPractice();
  $('practice-new').addEventListener('click', () => { practiceN++; showPractice(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ids = ['ans-total', 'ans-post1', 'ans-no3'], ok = grade(practice.answers, ids.map(id => $(id).value));
    ids.forEach((id, i) => $(id).setAttribute('aria-invalid', String(!ok[i])));
    const right = ok.filter(Boolean).length; $('practice-feedback').textContent = right === 3 ? 'All three correct.' : `${right} of 3 correct.`;
  });
  $('practice-show').addEventListener('click', () => { const sol = $('practice-solution'); sol.replaceChildren(...solutionText(practice).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); sol.hidden = false; });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(redrawAll));
  if (typeof matchMedia === 'function') matchMedia(NARROW).addEventListener('change', redrawAll);
  onWidthChange(['aplot', 'iplot', 'barea', 'bbars'].map($), redrawAll);
  redrawAll();
}
if (typeof document !== 'undefined') init();
