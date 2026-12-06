// Controller for the real-sequences and Cauchy-criteria lesson. All mathematics lives in sequences-engine.js.
import { HORIZON, SEQUENCES, values, envelopes, epsN, setEnd, inSet, setFraction, inLimsup, inLiminf, indicatorLimits, CAUCHY, cauchyValues, cauchySup, cauchyN, tailSum, qmGap, qmSup, qmPaths, practiceProblem } from './sequences-engine.js';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
export const DEFAULTS = { eL: -1, vn: 20, om: 0.5, cL: -1, cn: 10, qp: 0.75, qn: 20 };
export const SELECTS = { eseq: 'decay', vseq: 'clusters', cseq: 'alt' };

const minus = s => String(s).replace(/-/g, '−');
export const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const C = () => ({ ink: css('--muted') || '#aab', line: css('--line') || '#333', a: css('--rs1') || '#8be6d9', b: css('--rs2') || '#f2c18c', c: css('--rs3') || '#b6a5fa', fg: css('--rs0') || '#eef3fb' });
const NARROW = '(max-width: 650px)';
const narrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;
const fs = () => (narrow() ? 1.45 : 1);
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clear(svg) { [...svg.childNodes].forEach(n => { if (n.nodeName !== 'title' && n.nodeName !== 'desc') n.remove(); }); }
const pathOf = pts => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
function frame(svg, W, H, { x0, x1, y0, y1, xlabel = '', xticks, yticks, xfmt, yfmt, l = 48 }) {
  clear(svg); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const r = 12, t = 12, b = 34, c = C(), px = x => l + (x - x0) / (x1 - x0) * (W - l - r), py = y => t + (y1 - y) / (y1 - y0) * (H - t - b), g = el('g', { 'aria-hidden': 'true' });
  g.append(el('line', { x1: l, x2: W - r, y1: H - b, y2: H - b, stroke: c.line, 'stroke-width': 1.2 })); g.append(el('line', { x1: l, x2: l, y1: t, y2: H - b, stroke: c.line, 'stroke-width': 1.2 }));
  const lab = v => fmt(v, Number.isInteger(v) ? 0 : Math.abs(v) < 1 ? 2 : 1);
  for (const v of xticks ?? [x0, x1]) g.append(el('text', { x: px(v), y: H - b + 16 * fs(), 'text-anchor': 'middle', 'font-size': 11 * fs(), fill: c.ink }, (xfmt ?? lab)(v)));
  for (const v of yticks ?? [y0, y1]) g.append(el('text', { x: l - 6, y: py(v) + 4, 'text-anchor': 'end', 'font-size': 11 * fs(), fill: c.ink }, (yfmt ?? lab)(v)));
  if (xlabel) g.append(el('text', { x: W - r, y: H - 4, 'text-anchor': 'end', 'font-size': 12 * fs(), fill: c.ink }, xlabel));
  svg.append(g); return { g, px, py, c, W, H, l, r, t, b };
}
const eps = id => 10 ** +$(id).value;
const show = id => { $(`${id}-value`).textContent = minus($(id).value); };

// ---------------------------------------------------------------- 01 ε–N

export function epsState(key, e) {
  const S = SEQUENCES[key], N = epsN(key, e);
  let ok = null; if (N != null) { ok = true; for (let n = N; n <= HORIZON; n++) if (!(Math.abs(S.x(n) - S.limit) < e)) { ok = false; break; } }
  return { S, N, ok };
}
function updateEps() {
  show('eL'); const key = $('eseq').value, e = eps('eL'), { S, N, ok } = epsState(key, e);
  $('e-lim').textContent = S.limit != null ? fmt(S.limit, 4) : `none: xₙ → ${fmt(S.limsup)}`; $('e-eps').textContent = fmt(e, 4);
  $('e-N').textContent = N == null ? 'none' : String(N); $('e-check').textContent = ok == null ? '—' : ok ? 'every term within ε' : 'a term outside ε';
  const T = 400, x = values(key, T), lo = key === 'log' ? 0 : Math.min(...x, S.limit - 1) - 0.2, hi = key === 'log' ? Math.log(T) + 0.3 : Math.max(...x, S.limit + 1) + 0.2;
  const F = frame($('epsplot'), 880, 300, { x0: 0, x1: T, y0: lo, y1: hi, xlabel: 'n', xticks: [1, 100, 200, 300, 400], yticks: [lo, hi].map(v => +v.toFixed(1)) });
  if (S.limit != null) {
    F.g.append(el('rect', { x: F.px(0), y: F.py(S.limit + e), width: F.px(T) - F.px(0), height: Math.max(1, F.py(S.limit - e) - F.py(S.limit + e)), fill: F.c.a, opacity: 0.18 }));
    F.g.append(el('line', { x1: F.px(0), x2: F.px(T), y1: F.py(S.limit), y2: F.py(S.limit), stroke: F.c.a, 'stroke-dasharray': '6 4' }));
    if (N <= T) F.g.append(el('line', { x1: F.px(N), x2: F.px(N), y1: F.py(lo), y2: F.py(hi), stroke: F.c.b, 'stroke-width': 2 }));
    else F.g.append(el('text', { x: F.px(T) - 4, y: F.py(hi) + 14 * fs(), 'text-anchor': 'end', 'font-size': 12 * fs(), fill: F.c.b }, `N(ε) = ${N} is off the right edge`));
  }
  x.forEach((v, i) => F.g.append(el('circle', { cx: F.px(i + 1), cy: F.py(v), r: 2, fill: N != null && i + 1 >= N ? F.c.a : F.c.fg, opacity: 0.85 })));
}

// ---------------------------------------------------------------- 02 envelopes and sets

const TOP = { decay: [-2, 6], clusters: [-2, 3], grow: [-15, 15], drift: [-1.4, 1.4] };
function updateEnv() {
  show('vn'); const key = $('vseq').value, n = +$('vn').value, T = 200, x = values(key, T), E = envelopes(key, T);
  $('v-sup').textContent = fmt(E.sup[n - 1]); $('v-inf').textContent = fmt(E.inf[n - 1]); $('v-gap').textContent = fmt(E.sup[n - 1] - E.inf[n - 1]);
  const [lo, hi] = TOP[key], F = frame($('envplot'), 880, 320, { x0: 0, x1: T, y0: lo, y1: hi, xlabel: 'n', xticks: [1, 50, 100, 150, 200], yticks: [lo, 0, hi] });
  const clip = v => Math.max(lo, Math.min(hi, v));
  for (const [arr, color] of [[E.sup, F.c.b], [E.inf, F.c.c]]) {
    if (Number.isFinite(arr[0])) F.g.append(el('path', { d: pathOf(arr.map((v, i) => [F.px(i + 1), F.py(clip(v))])), fill: 'none', stroke: color, 'stroke-width': 2.2 }));
    else { const y = arr[0] > 0 ? hi : lo; F.g.append(el('line', { x1: F.px(1), x2: F.px(T), y1: F.py(y), y2: F.py(y), stroke: color, 'stroke-width': 2.2, 'stroke-dasharray': '2 5' })); F.g.append(el('text', { x: F.px(T) - 4, y: F.py(y) + (arr[0] > 0 ? 16 : -6) * fs(), 'text-anchor': 'end', 'font-size': 12 * fs(), fill: color }, arr[0] > 0 ? '↑ Sₙ = +∞' : '↓ Iₙ = −∞')); }
  }
  x.forEach((v, i) => F.g.append(el('circle', { cx: F.px(i + 1), cy: F.py(clip(v)), r: 2.4, fill: F.c.fg, opacity: 0.85 })));
  F.g.append(el('circle', { cx: F.px(n), cy: F.py(clip(x[n - 1])), r: 7, fill: 'none', stroke: F.c.a, 'stroke-width': 2 }));
}
function fillLimitsTable() {
  $('v-rows').replaceChildren(...Object.values(SEQUENCES).map(S => {
    const tr = document.createElement('tr'), th = document.createElement('th'); th.scope = 'row'; th.textContent = S.label.split(':')[0]; tr.append(th);
    for (const v of [fmt(S.limsup, 1), fmt(S.liminf, 1), S.limit != null ? fmt(S.limit, 1) : S.limsup === S.liminf ? `${fmt(S.limsup)} (diverges)` : 'none']) { const td = document.createElement('td'); td.textContent = v; tr.append(td); }
    return tr;
  }));
}
function updateSets() {
  const w = +$('om').value; $('om-value').textContent = w.toFixed(2);
  const L = indicatorLimits(w), yes = b => (b ? 'yes' : 'no');
  $('i-frac').textContent = fmt(setFraction(w), 4); $('i-sup').textContent = String(L.limsup); $('i-inf').textContent = String(L.liminf); $('i-insup').textContent = yes(inLimsup(w)); $('i-ininf').textContent = yes(inLiminf(w));
  const T = 60, F = frame($('indplot'), 880, 300, { x0: 0.3, x1: T + 0.7, y0: 0, y1: 1, xlabel: 'n', xticks: [1, 10, 20, 30, 40, 50, 60], yticks: [0, 0.2, 0.8, 1] });
  for (let n = 1; n <= T; n++) {
    F.g.append(el('rect', { x: F.px(n - 0.3), y: F.py(setEnd(n)), width: F.px(n + 0.3) - F.px(n - 0.3), height: F.py(0) - F.py(setEnd(n)), fill: F.c.c, opacity: 0.45 }));
    if (inSet(w, n)) F.g.append(el('circle', { cx: F.px(n), cy: F.py(w), r: 3.4, fill: F.c.a }));
  }
  for (const y of [0.8, 0.2]) F.g.append(el('line', { x1: F.px(0.3), x2: F.px(T + 0.7), y1: F.py(y), y2: F.py(y), stroke: F.c.ink, 'stroke-dasharray': '6 4' }));
  F.g.append(el('line', { x1: F.px(0.3), x2: F.px(T + 0.7), y1: F.py(w), y2: F.py(w), stroke: F.c.a, 'stroke-width': 1.6 }));
}

// ---------------------------------------------------------------- 03 Cauchy for reals

const HEAT = 60;
export function cauchyState(key, e, n) {
  const x = cauchyValues(key, 2 * HEAT + 1), sup = cauchySup(key, HEAT);
  return { x, step: Math.abs(x[n] - x[n - 1]), sup: sup[n - 1], N: cauchyN(key, e) };
}
function updateCauchy() {
  show('cL'); show('cn'); const key = $('cseq').value, e = eps('cL'), n = +$('cn').value, S = cauchyState(key, e, n);
  $('c-step').textContent = fmt(S.step, 5); $('c-sup').textContent = fmt(S.sup, 5); $('c-N').textContent = S.N == null ? 'none: not Cauchy' : String(S.N);
  const F = frame($('heatplot'), 440, 440, { x0: 0.5, x1: HEAT + 0.5, y0: 0.5, y1: HEAT + 0.5, xlabel: 'n', xticks: [1, 20, 40, 60], yticks: [1, 20, 40, 60], l: 40 });
  const cw = F.px(1.5) - F.px(0.5), ch = F.py(0.5) - F.py(1.5);
  for (let i = 1; i <= HEAT; i++) for (let k = 1; k <= HEAT; k++) {
    const d = Math.abs(S.x[i + k - 1] - S.x[i - 1]), below = d < e;
    F.g.append(el('rect', { x: F.px(i - 0.5), y: F.py(k + 0.5), width: cw + 0.3, height: ch + 0.3, fill: below ? F.c.a : F.c.b, opacity: below ? 0.75 : Math.min(1, 0.25 + 0.75 * Math.min(1, d / (10 * e))) }));
  }
  F.g.append(el('line', { x1: F.px(n), x2: F.px(n), y1: F.py(0.5), y2: F.py(HEAT + 0.5), stroke: F.c.fg, 'stroke-width': 2 }));
  const L = CAUCHY[key].limit, T = 2000, xs = cauchyValues(key, T), lx = Math.log10, ylo = Math.min(...xs) - 0.1, yhi = Math.max(...xs) + 0.1;
  const G = frame($('cseqplot'), 440, 440, { x0: 0, x1: lx(T), y0: ylo, y1: yhi, xlabel: 'n', xticks: [0, 1, 2, 3].filter(v => v <= lx(T)), xfmt: v => String(10 ** v), yticks: [ylo, yhi].map(v => +v.toFixed(1)), l: 40 });
  if (Number.isFinite(L)) G.g.append(el('line', { x1: G.px(0), x2: G.px(lx(T)), y1: G.py(L), y2: G.py(L), stroke: G.c.a, 'stroke-dasharray': '6 4' }));
  G.g.append(el('path', { d: pathOf(xs.map((v, i) => [G.px(lx(i + 1)), G.py(v)])), fill: 'none', stroke: G.c.fg, 'stroke-width': 1.4 }));
}

// ---------------------------------------------------------------- 04 q.m.

export function qmState(p, n) { const total = tailSum(2 * p, 0); return { total, sup: qmSup(p, n), cauchy: p > 0.5 }; }
function updateQm() {
  show('qp'); show('qn'); const p = +$('qp').value, n = +$('qn').value, S = qmState(p, n);
  $('q-sum').textContent = fmt(S.total, 4); $('q-sup').textContent = fmt(S.sup, 4);
  $('q-verdict').textContent = S.cauchy ? `yes: p > 1/2, and the sup → 0 like n^{${fmt(1 - 2 * p, 2)}}` : 'no: p ≤ 1/2, the sup is infinite';
  const ks = Array.from({ length: 81 }, (_, i) => Math.round(10 ** (4 * i / 80))), gaps = ks.map(k => qmGap(p, n, k)), lx = Math.log10;
  const top = Math.max(...gaps, Number.isFinite(S.sup) ? S.sup : 0) * 1.1;
  const F = frame($('qgapplot'), 440, 340, { x0: 0, x1: 4, y0: 0, y1: top, xlabel: 'k', xticks: [0, 1, 2, 3, 4], xfmt: v => String(10 ** v), yticks: [0, +top.toPrecision(2)], l: 44 });
  if (Number.isFinite(S.sup)) F.g.append(el('line', { x1: F.px(0), x2: F.px(4), y1: F.py(S.sup), y2: F.py(S.sup), stroke: F.c.b, 'stroke-dasharray': '6 4', 'stroke-width': 1.6 }));
  F.g.append(el('path', { d: pathOf(ks.map((k, i) => [F.px(lx(k)), F.py(gaps[i])])), fill: 'none', stroke: F.c.a, 'stroke-width': 2.2 }));
  const T = 400, P = qmPaths(p, T, 12, 5), lim = Math.max(1, ...P.flat().map(Math.abs)) * 1.05;
  const G = frame($('qpaths'), 440, 340, { x0: 1, x1: T, y0: -lim, y1: lim, xlabel: 'n', xticks: [1, 200, 400], yticks: [-lim, 0, lim].map(v => +v.toFixed(1)), l: 44 });
  P.forEach(x => G.g.append(el('path', { d: pathOf(x.map((v, i) => [G.px(i + 1), G.py(v)])), fill: 'none', stroke: G.c.a, 'stroke-width': 1.1, opacity: 0.7 })));
}

// ---------------------------------------------------------------- practice

let practice = null, practiceN = 1;
const num = v => minus(String(v)), less = v => (v < 0 ? `+ ${-v}` : `− ${v}`);
export const problemText = P => `(a) xₙ = ${num(P.c)} + (−1)ⁿ·${P.b}/√n converges to ${num(P.c)}; find the smallest N with |xₙ ${less(P.c)}| < ε = ${P.epsText} for all n ≥ N. (b) For yₙ = ${P.c2} + ${P.a}·(−1)ⁿ + ${P.d}/n, give lim sup yₙ and lim inf yₙ. (c) Xₙ = Σ_{t≤n} t^{−${P.p}} Z_t with independent zero-mean Z_t of variance ${P.v}; give E|X_${P.n + P.k} − X_${P.n}|².`;
export function solutionText(P) {
  const b2 = P.b * P.b;
  return [`(a) |xₙ ${less(P.c)}| = ${P.b}/√n < ${P.epsText} exactly when n > ${b2}/(${P.epsText})² = ${fmt(b2 / P.eps ** 2, 2)}, so N = ${P.answers.N}.`,
    `(b) Even terms are ${P.c2} + ${P.a} + ${P.d}/n, decreasing to ${fmt(P.answers.limsup, 2)}; odd terms are ${P.c2} − ${P.a} + ${P.d}/n, decreasing to ${fmt(P.answers.liminf, 2)}. So lim sup = ${fmt(P.answers.limsup, 2)} and lim inf = ${fmt(P.answers.liminf, 2)}.`,
    `(c) The terms are independent with mean 0, so E|X_${P.n + P.k} − X_${P.n}|² = ${P.v}·Σ_{t=${P.n + 1}}^{${P.n + P.k}} t^{−${2 * P.p}} = ${fmt(P.answers.gap, 4)}.`];
}
export function grade(answers, raw) {
  return ['N', 'limsup', 'liminf', 'gap'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 1e-3; });
}
function showPractice() {
  practice = practiceProblem(practiceN);
  $('practice-id').textContent = `#${practiceN}`; $('practice-text').textContent = problemText(practice);
  for (const id of ['ans-N', 'ans-sup', 'ans-inf', 'ans-gap']) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-solution').hidden = true;
}

// ---------------------------------------------------------------- wiring

function redrawAll() { updateEps(); updateEnv(); updateSets(); updateCauchy(); updateQm(); }
function init() {
  $('eseq').addEventListener('change', updateEps); $('eL').addEventListener('input', updateEps);
  $('vseq').addEventListener('change', updateEnv); $('vn').addEventListener('input', updateEnv);
  $('om').addEventListener('input', updateSets);
  $('cseq').addEventListener('change', updateCauchy); for (const id of ['cL', 'cn']) $(id).addEventListener('input', updateCauchy);
  for (const id of ['qp', 'qn']) $(id).addEventListener('input', updateQm);
  fillLimitsTable(); showPractice();
  $('practice-new').addEventListener('click', () => { practiceN++; showPractice(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ids = ['ans-N', 'ans-sup', 'ans-inf', 'ans-gap'], ok = grade(practice.answers, ids.map(id => $(id).value));
    ids.forEach((id, i) => $(id).setAttribute('aria-invalid', String(!ok[i])));
    const right = ok.filter(Boolean).length; $('practice-feedback').textContent = right === 4 ? 'All four correct.' : `${right} of 4 correct.`;
  });
  $('practice-show').addEventListener('click', () => { const sol = $('practice-solution'); sol.replaceChildren(...solutionText(practice).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); sol.hidden = false; });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(redrawAll));
  if (typeof matchMedia === 'function') matchMedia(NARROW).addEventListener('change', redrawAll);
  redrawAll();
}
if (typeof document !== 'undefined') init();
