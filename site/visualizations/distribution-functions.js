// Controller for the distribution-functions lesson. All mathematics lives in cdf-engine.js.
import { OMEGA, FIELDS, MAPS, measurability, lawOf, LAWS, F, Fplus, INTERVALS, intervalExact, bigJumps, practiceProblem } from './cdf-engine.js';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
export const DEFAULTS = { ca: 0, ia: 0, ib: 1.5, jn: 1 };
export const SELECTS = { mfield: 'four', mmap: 'steps', claw: 'mixed', cconv: 'lt', itype: 'cc' };
export const XIDS = OMEGA.map((_, i) => `xo-${i + 1}`);

const minus = s => String(s).replace(/-/g, '−');
export const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const K = () => ({ ink: css('--muted') || '#aab', line: css('--line') || '#333', a: css('--df1') || '#8be6d9', b: css('--df2') || '#f2c18c', fg: css('--df0') || '#eef3fb', bg: css('--df3') || '#111821' });
const NARROW = '(max-width: 650px)';
const narrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;
const fs = () => (narrow() ? 1.45 : 1);
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clear(svg) { [...svg.childNodes].forEach(n => { if (n.nodeName !== 'title' && n.nodeName !== 'desc') n.remove(); }); }
function frame(box, [x0, x1], [y0, y1]) { return { ...box, X: x => box.l + ((x - x0) / (x1 - x0)) * box.w, Y: y => box.t + box.h - ((y - y0) / (y1 - y0)) * box.h, x0, x1, y0, y1 }; }
function axes(g, P, c, { xl, yl, xt = 5, yt = 4 }) {
  g.append(el('rect', { x: P.l, y: P.t, width: P.w, height: P.h, fill: 'none', stroke: c.line }));
  for (let i = 0; i <= xt; i++) { const x = P.x0 + ((P.x1 - P.x0) * i) / xt; g.append(el('text', { x: P.X(x), y: P.t + P.h + 16 * fs(), 'text-anchor': 'middle', 'font-size': 11 * fs(), fill: c.ink }, fmt(x, 2).replace(/0$/, ''))); }
  for (let i = 0; i <= yt; i++) { const y = P.y0 + ((P.y1 - P.y0) * i) / yt; g.append(el('text', { x: P.l - 6, y: P.Y(y) + 4, 'text-anchor': 'end', 'font-size': 11 * fs(), fill: c.ink }, fmt(y, 2))); }
  if (xl) g.append(el('text', { x: P.l + P.w / 2, y: P.t + P.h + 34 * fs(), 'text-anchor': 'middle', 'font-size': 12 * fs(), fill: c.ink }, xl));
  if (yl) g.append(el('text', { x: 14, y: P.t + P.h / 2, 'text-anchor': 'middle', 'font-size': 12 * fs(), fill: c.ink, transform: `rotate(-90 14 ${P.t + P.h / 2})` }, yl));
}
/** Draw a CDF given atoms (location, mass) and a value function on open segments; conv 'lt' or 'le' sets which dot is filled. */
function drawCdf(g, P, { atoms, value, conv, c, maxDots = 40 }) {
  const shown = atoms.filter(([x]) => x > P.x0 && x < P.x1).slice(0, maxDots), br = [P.x0, ...shown.map(([x]) => x).sort((u, v) => u - v), P.x1];
  for (let i = 0; i + 1 < br.length; i++) {
    const l = br[i], r = br[i + 1], m = Math.max(2, Math.ceil(((r - l) / (P.x1 - P.x0)) * 200)), pts = [];
    for (let k = 0; k <= m; k++) { const t = l + ((r - l) * k) / m, inner = Math.min(Math.max(t, l + 1e-7 * (r - l)), r - 1e-7 * (r - l)); pts.push(`${k ? 'L' : 'M'}${P.X(t).toFixed(1)},${P.Y(value(inner)).toFixed(1)}`); }
    g.append(el('path', { d: pts.join(''), fill: 'none', stroke: c.a, 'stroke-width': 2.5 }));
  }
  for (const [x, p] of shown) {
    const lo = value(x - 1e-9), hi = lo + p, filled = conv === 'lt' ? lo : hi, open = conv === 'lt' ? hi : lo, r = Math.max(2.2, Math.min(5.5, 2 + 40 * p)) * fs();
    g.append(el('line', { x1: P.X(x), x2: P.X(x), y1: P.Y(lo), y2: P.Y(hi), stroke: c.line, 'stroke-dasharray': '3 3' }));
    g.append(el('circle', { cx: P.X(x), cy: P.Y(open), r, fill: c.bg, stroke: c.a, 'stroke-width': 2 }));
    g.append(el('circle', { cx: P.X(x), cy: P.Y(filled), r, fill: c.a }));
  }
}

// ---------------------------------------------------------------- 01 measurability

export const readValues = () => XIDS.map(id => { const s = String($(id).value).trim().replace(/−/g, '-'); return s === '' ? NaN : Number(s); });
export function measState(field, values) { if (values.some(v => !Number.isFinite(v))) return { invalid: true }; const M = measurability(field, values); return { ...M, law: M.measurable ? lawOf(values) : null }; }
const setName = S => (S.length === 0 ? '∅' : S.length === OMEGA.length ? 'Ω' : `{${S.map(i => OMEGA[i]).join(', ')}}`);
function updateMeas() {
  const field = $('mfield').value, values = readValues(), S = measState(field, values), c = K();
  XIDS.forEach((id, i) => $(id).setAttribute('aria-invalid', String(!Number.isFinite(values[i]))));
  const sets = $('msets'), cdf = $('mcdf'); clear(sets); clear(cdf);
  if (S.invalid) { $('m-verdict').textContent = 'Enter a number for every outcome.'; return; }
  const W = S.witness;
  $('m-verdict').textContent = S.measurable ? 'X is a random variable for this σ-field: every set {X < a} is a union of blocks.' : `Not a random variable: for a = ${fmt(W.a, 2)}, {X < a} = ${setName(W.set)} splits a block, so it is not an event.`;
  const blocks = FIELDS[field].blocks, order = blocks.flat(), gap = 10, cw = (380 - gap * (blocks.length - 1)) / OMEGA.length, xs = new Map(); let x = 50;
  blocks.forEach(b => { b.forEach(i => { xs.set(i, x); x += cw; }); x += gap; });
  let gg = el('g', { 'aria-hidden': 'true' }); const rows = S.sets, rh = Math.min(42, 290 / rows.length);
  order.forEach(i => gg.append(el('text', { x: xs.get(i) + cw / 2, y: 18, 'text-anchor': 'middle', 'font-size': 13 * fs(), 'font-weight': 700, fill: c.fg }, `${OMEGA[i]}: ${fmt(values[i], 2).replace(/\.?0+$/, '')}`)));
  rows.forEach((r, k) => {
    const y = 30 + k * rh, has = new Set(r.set);
    gg.append(el('text', { x: 44, y: y + rh / 2 + 4, 'text-anchor': 'end', 'font-size': 11 * fs(), fill: r.event ? c.ink : c.b }, `a = ${fmt(r.a, 2).replace(/\.?0+$/, '')}`));
    order.forEach(i => gg.append(el('rect', { x: xs.get(i) + 2, y: y + 2, width: cw - 4, height: rh - 4, fill: has.has(i) ? (r.event ? c.a : c.b) : 'none', 'fill-opacity': 0.75, stroke: c.line })));
  });
  sets.append(gg);
  if (!S.law) return;
  gg = el('g', { 'aria-hidden': 'true' }); const lo = Math.min(...values), hi = Math.max(...values), pad = Math.max(0.5, (hi - lo) * 0.2), P = frame({ l: 56, t: 14, w: 360, h: 290 }, [lo - pad, hi + pad], [0, 1]);
  axes(gg, P, c, { xl: 'a', yl: 'F(a)' });
  drawCdf(gg, P, { atoms: S.law, value: a => S.law.reduce((s, [v, p]) => s + (v < a ? p : 0), 0), conv: 'lt', c });
  cdf.append(gg);
}
function loadMap() { MAPS[$('mmap').value].values.forEach((v, i) => { $(XIDS[i]).value = String(v); }); updateMeas(); }

// ---------------------------------------------------------------- 02 the CDF

function updateCdf() {
  const law = $('claw').value, conv = $('cconv').value, a = Math.round(+$('ca').value * 100) / 100, L = LAWS[law], c = K();
  $('ca-value').textContent = fmt(a, 2);
  const lt = F(law, a), le = Fplus(law, a), jump = le - lt;
  $('c-lt').textContent = fmt(lt); $('c-le').textContent = fmt(le); $('c-jump').textContent = fmt(jump);
  $('c-status').textContent = jump > 1e-7 ? `a = ${fmt(a, 2)} is an atom: F jumps by ${fmt(jump)}, and F(a) = ${fmt(lt)} is the value before the jump.` : a < L.view[0] || a > L.view[1] ? 'The probe is outside the plotted range.' : 'No atom at a: P(X < a) = P(X ≤ a).';
  $('c-cap').textContent = conv === 'lt' ? 'F(a) = P(X < a): filled dots at the bottom of each jump' : 'P(X ≤ a): filled dots at the top of each jump';
  const svg = $('cplot'); clear(svg); const gg = el('g', { 'aria-hidden': 'true' }), P = frame({ l: 56, t: 14, w: 680, h: 310 }, L.view, [0, 1]);
  axes(gg, P, c, { xl: 'a', yl: conv === 'lt' ? 'P(X < a)' : 'P(X ≤ a)', xt: 8 });
  drawCdf(gg, P, { atoms: L.atoms, value: t => F(law, t), conv, c, maxDots: 24 });
  if (a >= L.view[0] && a <= L.view[1]) gg.append(el('line', { x1: P.X(a), x2: P.X(a), y1: P.t, y2: P.t + P.h, stroke: c.b, 'stroke-width': 1.5 }));
  svg.append(gg);
  updateIntervals();
}

// ---------------------------------------------------------------- 03 intervals

export function intervalState(law, type, a, b) { return { calc: INTERVALS[type].calc(law, a, b), exact: intervalExact(law, type, a, b) }; }
function updateIntervals() {
  const law = $('claw').value, type = $('itype').value, a = Math.round(+$('ia').value * 100) / 100, b = Math.round(+$('ib').value * 100) / 100, I = INTERVALS[type];
  $('ia-value').textContent = fmt(a, 2); $('ib-value').textContent = fmt(b, 2);
  $('i-formula').textContent = `P(X ∈ ${I.label}) = ${I.formula}`;
  if (type !== 'pt' && b <= a) { $('i-calc').textContent = '—'; $('i-exact').textContent = '—'; $('i-status').textContent = 'Choose b > a (for {b}, only b matters).'; return; }
  const S = intervalState(law, type, a, b);
  $('i-calc').textContent = fmt(S.calc, 6); $('i-exact').textContent = fmt(S.exact, 6);
  $('i-status').textContent = Math.abs(S.calc - S.exact) < 1e-7 ? `The formula from F matches the law: ${fmt(S.exact, 6)}.` : `Mismatch: ${fmt(S.calc, 6)} against ${fmt(S.exact, 6)}.`;
}

// ---------------------------------------------------------------- 04 jumps

function updateJumps() {
  const n = Math.round(10 ** +$('jn').value), J = bigJumps(n), c = K();
  $('jn-value').textContent = String(n); $('j-count').textContent = String(J.count); $('j-bound').textContent = `fewer than ${n}`;
  $('j-where').textContent = J.count === 0 ? 'none' : J.atoms.slice(0, 6).map(([x]) => (x === 1 ? '1' : `1/${Math.round(1 / x)}`)).join(', ') + (J.count > 6 ? ', …' : '');
  const svg = $('jplot'); clear(svg); const gg = el('g', { 'aria-hidden': 'true' }), P = frame({ l: 56, t: 14, w: 680, h: 250 }, [0, 1.05], [0, 0.55]);
  axes(gg, P, c, { xl: 'location 1/k', yl: 'jump size', xt: 7, yt: 5 });
  LAWS.reciprocal.atoms.slice(0, 40).forEach(([x, p]) => gg.append(el('line', { x1: P.X(x), x2: P.X(x), y1: P.Y(0), y2: P.Y(p), stroke: p > 1 / n ? c.a : c.line, 'stroke-width': 3 })));
  if (1 / n <= 0.55) gg.append(el('line', { x1: P.l, x2: P.l + P.w, y1: P.Y(1 / n), y2: P.Y(1 / n), stroke: c.b, 'stroke-dasharray': '6 4' }));
  svg.append(gg);
}

// ---------------------------------------------------------------- practice

let practice = null, practiceN = 1;
const num = v => (Number.isInteger(v) ? String(v) : String(v));
export const problemText = P => `X has an atom at u = ${num(P.u)} with mass ${num(P.p)}, an atom at v = ${num(P.v)} with mass ${num(P.q)}, and its remaining mass ${fmt(P.w, 2)} spread uniformly over [0, 4]. With F(a) = P(X < a), find F(u), P(X ≤ u) and P(u < X ≤ v).`;
export function solutionText(P) {
  const Gu = P.answers.Fu, Gv = P.w * (P.v / 4);
  return [`Below u there is only the uniform part: F(u) = ${fmt(P.w, 2)} · ${num(P.u)}/4 = ${fmt(Gu, 4)}.`,
    `P(X ≤ u) = F(u+) adds the atom at u: ${fmt(Gu, 4)} + ${num(P.p)} = ${fmt(P.answers.le, 4)}.`,
    `P(u < X ≤ v) = F(v+) − F(u+): the uniform mass between u and v, ${fmt(Gv - Gu, 4)}, plus the atom at v, ${num(P.q)}, gives ${fmt(P.answers.between, 4)}.`];
}
export function grade(answers, raw) { return ['Fu', 'le', 'between'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 1e-3; }); }
function showPractice() {
  practice = practiceProblem(practiceN);
  $('practice-id').textContent = `#${practiceN}`; $('practice-text').textContent = problemText(practice);
  for (const id of ['ans-fu', 'ans-le', 'ans-btw']) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-solution').hidden = true;
}

function redrawAll() { updateMeas(); updateCdf(); updateJumps(); }
function init() {
  $('mfield').addEventListener('change', updateMeas); $('mmap').addEventListener('change', loadMap);
  for (const id of XIDS) $(id).addEventListener('input', updateMeas);
  for (const id of ['claw', 'cconv']) $(id).addEventListener('change', updateCdf); $('ca').addEventListener('input', updateCdf);
  $('itype').addEventListener('change', updateIntervals); for (const id of ['ia', 'ib']) $(id).addEventListener('input', updateIntervals);
  $('jn').addEventListener('input', updateJumps);
  showPractice();
  $('practice-new').addEventListener('click', () => { practiceN++; showPractice(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ids = ['ans-fu', 'ans-le', 'ans-btw'], ok = grade(practice.answers, ids.map(id => $(id).value));
    ids.forEach((id, i) => $(id).setAttribute('aria-invalid', String(!ok[i])));
    const right = ok.filter(Boolean).length; $('practice-feedback').textContent = right === 3 ? 'All three correct.' : `${right} of 3 correct.`;
  });
  $('practice-show').addEventListener('click', () => { const sol = $('practice-solution'); sol.replaceChildren(...solutionText(practice).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); sol.hidden = false; });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(redrawAll));
  if (typeof matchMedia === 'function') matchMedia(NARROW).addEventListener('change', redrawAll);
  redrawAll();
}
if (typeof document !== 'undefined') init();
