// Controller for the martingales lesson. All mathematics lives in martingale-engine.js.
import { LAWS, lawOf, stepMean, classify, walks, nextValues, practiceProblem, problemText, solutionText, grade } from './martingale-engine.js';
import { fitSize, onWidthChange, NARROW } from './narrow-fit.js';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
export const DEFAULTS = { mlaw: 'fair', mk: 10 };
/** Walk length, paths drawn, and seeded walks averaged for E S_k. */
export const SIZES = { K: 30, shown: 8, many: 4000, seed: 3 };

const minus = s => String(s).replace(/-/g, '−');
export const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const col = i => css(`--mg${i}`) || ['#e8eef7', '#8be6d9', '#f2c18c', '#b6a5fa'][i];
const ink = () => css('--muted') || '#aab', line = () => css('--line') || '#333';
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clear(svg) { [...svg.childNodes].forEach(n => { if (n.nodeName !== 'title' && n.nodeName !== 'desc') n.remove(); }); }
const pathOf = pts => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
/** Axes drawn at the figure's on-screen width on narrow screens (fitSize), so 11-unit labels are 11 px. */
function frame(svg, W0, H0, { x0, x1, y0, y1, xlabel = '', xticks, yticks, l = 46 }) {
  const [W, H] = fitSize(svg, W0, H0);
  clear(svg); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const r = 12, t = 12, b = 40, px = x => l + (x - x0) / (x1 - x0) * (W - l - r), py = y => t + (y1 - y) / (y1 - y0) * (H - t - b), g = el('g', { 'aria-hidden': 'true' });
  g.append(el('line', { x1: l, x2: W - r, y1: H - b, y2: H - b, stroke: line(), 'stroke-width': 1.2 })); g.append(el('line', { x1: l, x2: l, y1: t, y2: H - b, stroke: line(), 'stroke-width': 1.2 }));
  if (y0 < 0 && y1 > 0) g.append(el('line', { x1: l, x2: W - r, y1: py(0), y2: py(0), stroke: line(), 'stroke-width': 0.8, 'stroke-dasharray': '2 4' }));
  for (const v of xticks ?? [x0, x1]) g.append(el('text', { x: px(v), y: H - b + 16, 'text-anchor': 'middle', 'font-size': 11, fill: ink() }, minus(v)));
  for (const v of yticks ?? [y0, y1]) g.append(el('text', { x: l - 6, y: py(v) + 4, 'text-anchor': 'end', 'font-size': 11, fill: ink() }, minus(v)));
  if (xlabel) g.append(el('text', { x: W - r, y: H - 3, 'text-anchor': 'end', 'font-size': 12, fill: ink() }, xlabel));
  svg.append(g); return { g, px, py, W, H };
}

// ---------------------------------------------------------------- pure readouts (tested without a DOM)

const cache = new Map();
const walksFor = key => { if (!cache.has(key)) cache.set(key, { shown: walks(lawOf(key), SIZES.shown, SIZES.K, SIZES.seed), many: walks(lawOf(key), SIZES.many, SIZES.K, SIZES.seed + 1) }); return cache.get(key); };
const TYPE_TEXT = { martingale: 'martingale (E ξ = 0)', submartingale: 'submartingale (E ξ > 0)', supermartingale: 'supermartingale (E ξ < 0)' };
/** Readouts at index k for a step law: the highlighted path's S_k, the conditional mean of S_{k+1}, E ξ, the type,
 *  E S_k = k·E ξ and the average of S_k over the seeded walks. */
export function walkState(key, k) {
  const p = lawOf(key), W = walksFor(key), s = W.shown[0][k], mean = stepMean(p);
  const avg = W.many.reduce((a, w) => a + w[k], 0) / W.many.length;
  return { p, s, next: nextValues(p, s), mean, type: classify(p), typeText: TYPE_TEXT[classify(p)], es: k * mean, avg, shown: W.shown };
}

function updateWalk() {
  const key = $('mlaw').value, k = +$('mk').value; $('mk-value').textContent = String(k);
  const S = walkState(key, k), K = SIZES.K;
  $('m-s').textContent = minus(S.s); $('m-next').textContent = fmt(S.next.mean); $('m-mean').textContent = fmt(S.mean);
  $('m-type').textContent = S.typeText; $('m-es').textContent = fmt(S.es); $('m-avg').textContent = fmt(S.avg);
  const all = S.shown.flat(), end = S.s + (K - k) * S.mean, lo = Math.min(-6, ...all, end), hi = Math.max(8, ...all, end);
  const y0 = 2 * Math.floor(lo / 2), y1 = 2 * Math.ceil(hi / 2);
  const F = frame($('walkplot'), 880, 340, { x0: 0, x1: K, y0, y1, xlabel: 'k', xticks: [0, 10, 20, 30], yticks: [y0, 0, y1] });
  F.g.append(el('line', { x1: F.px(k), x2: F.px(k), y1: F.py(y0), y2: F.py(y1), stroke: ink(), 'stroke-width': 1, 'stroke-dasharray': '3 4' }));
  const steps = w => w.flatMap((v, i) => (i ? [[F.px(i), F.py(w[i - 1])], [F.px(i), F.py(v)]] : [[F.px(0), F.py(v)]]));
  S.shown.slice(1).forEach(w => F.g.append(el('path', { d: pathOf(steps(w)), fill: 'none', stroke: col(0), 'stroke-width': 1, opacity: 0.35 })));
  const main = S.shown[0];
  F.g.append(el('path', { d: pathOf(steps(main.slice(0, k + 1))), fill: 'none', stroke: col(1), 'stroke-width': 2.6 }));
  F.g.append(el('path', { d: pathOf(steps(main).slice(2 * k)), fill: 'none', stroke: col(1), 'stroke-width': 1.2, opacity: 0.45 }));
  // conditional means E[S_m | ℱ_k] = S_k + (m − k)E ξ for m ≥ k: flat when E ξ = 0
  F.g.append(el('line', { x1: F.px(k), y1: F.py(S.s), x2: F.px(K), y2: F.py(S.s + (K - k) * S.mean), stroke: col(2), 'stroke-width': 2, 'stroke-dasharray': '8 5' }));
  if (k < K) {
    for (const v of S.next.values) F.g.append(el('circle', { cx: F.px(k + 1), cy: F.py(v.value), r: 2.5 + 7 * Math.sqrt(v.prob), fill: 'none', stroke: col(3), 'stroke-width': 1.6 }));
    F.g.append(el('rect', { x: F.px(k + 1) - 4, y: F.py(S.next.mean) - 4, width: 8, height: 8, fill: col(2), transform: `rotate(45 ${F.px(k + 1)} ${F.py(S.next.mean)})` }));
  }
  F.g.append(el('circle', { cx: F.px(k), cy: F.py(S.s), r: 5, fill: col(1) }));
}

// ---------------------------------------------------------------- practice

let practice = null, practiceN = 1;
export { problemText, solutionText, grade };
const FIELDS = ['ans-mean', 'ans-cond', 'ans-type'];
function showPractice() {
  practice = practiceProblem(practiceN);
  $('practice-id').textContent = `#${practiceN}`; $('practice-text').textContent = problemText(practice);
  for (const id of FIELDS) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-solution').hidden = true;
}

// ---------------------------------------------------------------- wiring

function init() {
  $('mlaw').addEventListener('change', updateWalk); $('mk').addEventListener('input', updateWalk);
  showPractice();
  $('practice-new').addEventListener('click', () => { practiceN++; showPractice(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ok = grade(practice.answers, FIELDS.map(id => $(id).value));
    FIELDS.forEach((id, i) => $(id).setAttribute('aria-invalid', String(!ok[i])));
    const right = ok.filter(Boolean).length; $('practice-feedback').textContent = right === 3 ? 'All three correct.' : `${right} of 3 correct.`;
  });
  $('practice-show').addEventListener('click', () => { const sol = $('practice-solution'); sol.replaceChildren(...solutionText(practice).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); sol.hidden = false; });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(updateWalk));
  if (typeof matchMedia === 'function') matchMedia(NARROW).addEventListener('change', updateWalk);
  onWidthChange([$('walkplot')], updateWalk);
  updateWalk();
}
if (typeof document !== 'undefined') init();
export { LAWS };
