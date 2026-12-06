// Controller for the probability-spaces lesson. All mathematics lives in space-engine.js.
import { SECTORS, parseEvent, probOf, axiomsFinite, normalize, pmfN, COUNT_EVENTS, inCountEvent, partialSum, SQUARE_EVENTS, atomMass, heavyPoints, properties, practiceProblem } from './space-engine.js';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
export const DEFAULTS = { cq: 0.35, pn: 20, sk: 10 };
export const SELECTS = { cev: 'early', uev: 'strip' };
export const WIDS = SECTORS.map((_, i) => `w-${i + 1}`);
export const TEXTS = { sev: '1,3', va: '1,2', vb: '2,3,4', vc: '4,5' };

const minus = s => String(s).replace(/-/g, '−');
export const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const sci = v => (Math.abs(v) < 1e-15 ? '0' : Math.abs(v) < 1e-3 ? minus(v.toExponential(1)) : fmt(v, 4));
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const K = () => ({ ink: css('--muted') || '#aab', line: css('--line') || '#333', a: css('--ps1') || '#8be6d9', b: css('--ps2') || '#f2c18c', c: css('--ps4') || '#b6a4f5', fg: css('--ps0') || '#eef3fb' });
const SECTOR_COLORS = ['#e06c75', '#e5c07b', '#98c379', '#61afef', '#c678dd'];
const NARROW = '(max-width: 650px)';
const narrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;
const fs = () => (narrow() ? 1.45 : 1);
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clear(svg) { [...svg.childNodes].forEach(n => { if (n.nodeName !== 'title' && n.nodeName !== 'desc') n.remove(); }); }
const setName = E => (E.length === 0 ? '∅' : `{${E.map(i => i + 1).join(', ')}}`);

// ---------------------------------------------------------------- 01 spaces

export const readMasses = () => normalize(WIDS.map(id => { const s = String($(id).value).trim(); return s === '' ? NaN : Number(s); }));
export function finiteState(p, text) { if (!p) return null; const E = parseEvent(text); return { E, PE: E ? probOf(p, E) : NaN, ax: axiomsFinite(p) }; }
function arc(cx, cy, r, a0, a1) { const p = a => [cx + r * Math.sin(a), cy - r * Math.cos(a)], [x0, y0] = p(a0), [x1, y1] = p(a1); return `M${cx},${cy}L${x0.toFixed(1)},${y0.toFixed(1)}A${r},${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1.toFixed(1)},${y1.toFixed(1)}Z`; }
function updateSpaces() {
  const p = readMasses(), S = finiteState(p, $('sev').value), c = K();
  WIDS.forEach(id => $(id).setAttribute('aria-invalid', String(!p))); $('sev').setAttribute('aria-invalid', String(!!S && !S.E));
  if (!S) { for (const id of ['s-PE', 's-p1', 's-p2', 's-p3']) $(id).textContent = '—'; $('s-status').textContent = 'Enter nonnegative weights with a positive total.'; }
  else if (!S.E) { $('s-PE').textContent = '—'; $('s-status').textContent = 'Type the event as sector numbers 1 to 5, separated by commas.'; }
  if (S) { $('s-p1').textContent = fmt(Math.min(...p), 4); $('s-p2').textContent = fmt(S.ax.P2, 6); $('s-p3').textContent = sci(S.ax.addGap); }
  if (S && S.E) { $('s-PE').textContent = fmt(S.PE); $('s-status').textContent = S.E.length ? `P(${setName(S.E)}) = ${S.E.map(i => fmt(p[i], 3)).join(' + ')} = ${fmt(S.PE)}. All three axioms hold.` : 'P(∅) = 0, since the empty event contains no outcomes. All three axioms hold.'; }
  const q = +$('cq').value, ev = $('cev').value; $('cq-value').textContent = fmt(q, 2); $('c-P').textContent = fmt(COUNT_EVENTS[ev].P(q)); $('c-max').textContent = fmt(pmfN(q, 1));
  const ue = $('uev').value; $('u-P').textContent = fmt(SQUARE_EVENTS[ue].P, 4);
  let svg = $('splot'); clear(svg); let g = el('g', { 'aria-hidden': 'true' });
  if (p) { let a = 0; p.forEach((m, i) => { const b = a + 2 * Math.PI * m; if (m > 0) g.append(el('path', { d: arc(100, 150, 85, a, Math.min(b, a + 2 * Math.PI - 1e-6)), fill: SECTOR_COLORS[i], 'fill-opacity': S?.E?.includes(i) ? 0.95 : 0.3, stroke: S?.E?.includes(i) ? c.fg : c.line, 'stroke-width': S?.E?.includes(i) ? 2.5 : 1 })); const mid = (a + b) / 2; if (m > 0.04) g.append(el('text', { x: 100 + 60 * Math.sin(mid), y: 154 - 60 * Math.cos(mid), 'text-anchor': 'middle', 'font-size': 12 * fs(), 'font-weight': 700, fill: '#111' }, String(i + 1))); a = b; }); }
  g.append(el('text', { x: 100, y: 268, 'text-anchor': 'middle', 'font-size': 12 * fs(), fill: c.ink }, 'spinner'));
  const top = pmfN(q, 1), bx = 210, bw = 210 / 15;
  for (let k = 1; k <= 15; k++) { const h = (200 * pmfN(q, k)) / top; g.append(el('rect', { x: bx + (k - 1) * bw + 1, y: 250 - h, width: bw - 2, height: h, fill: inCountEvent(ev, k) ? c.a : c.line })); if (k === 1 || k % 5 === 0) g.append(el('text', { x: bx + (k - 0.5) * bw, y: 266, 'text-anchor': 'middle', 'font-size': 11 * fs(), fill: c.ink }, String(k))); }
  g.append(el('text', { x: bx + 105, y: 290, 'text-anchor': 'middle', 'font-size': 12 * fs(), fill: c.ink }, 'P(N = k), k = 1 … 15'));
  svg.append(g);
  svg = $('uplot'); clear(svg); g = el('g', { 'aria-hidden': 'true' }); const l = 70, t = 20, W = 300, n = 60, cw = W / n, has = SQUARE_EVENTS[ue].has;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (has((i + 0.5) / n, (j + 0.5) / n)) g.append(el('rect', { x: l + i * cw, y: t + W - (j + 1) * cw, width: cw + 0.3, height: cw + 0.3, fill: c.a, 'fill-opacity': 0.6 }));
  g.append(el('rect', { x: l, y: t, width: W, height: W, fill: 'none', stroke: c.line }));
  for (const v of [0, 0.5, 1]) { g.append(el('text', { x: l + v * W, y: t + W + 16 * fs(), 'text-anchor': 'middle', 'font-size': 11 * fs(), fill: c.ink }, String(v))); g.append(el('text', { x: l - 6, y: t + W - v * W + 4, 'text-anchor': 'end', 'font-size': 11 * fs(), fill: c.ink }, String(v))); }
  svg.append(g);
  updateSigma(); updateVenn();
}

// ---------------------------------------------------------------- 02 points

function updatePoints() {
  const n = +$('pn').value, H = heavyPoints(n), c = K(); $('pn-value').textContent = String(n);
  $('p-count').textContent = String(H.count); $('p-bound').textContent = `at most ${n}`; $('p-mass').textContent = fmt(H.ks.reduce((s, k) => s + atomMass(k), 0), 4);
  const svg = $('pplot'); clear(svg); const g = el('g', { 'aria-hidden': 'true' }), l = 56, t = 14, W = 680, H0 = 240, top = atomMass(1) * 1.05, Y = v => t + H0 - (v / top) * H0, X = x => l + x * W;
  g.append(el('rect', { x: l, y: t, width: W, height: H0, fill: 'none', stroke: c.line }));
  for (let k = 1; k <= 60; k++) { const m = atomMass(k); g.append(el('line', { x1: X(1 / (k + 1)), x2: X(1 / (k + 1)), y1: Y(0), y2: Y(m), stroke: m >= 1 / n - 1e-15 ? c.a : c.line, 'stroke-width': 2.5 })); }
  if (1 / n <= top) g.append(el('line', { x1: l, x2: l + W, y1: Y(1 / n), y2: Y(1 / n), stroke: c.b, 'stroke-dasharray': '6 4' }));
  for (const v of [0, 0.25, 0.5]) g.append(el('text', { x: X(v), y: t + H0 + 16 * fs(), 'text-anchor': 'middle', 'font-size': 11 * fs(), fill: c.ink }, String(v)));
  for (const v of [0, 0.3, 0.6]) g.append(el('text', { x: l - 6, y: Y(v) + 4, 'text-anchor': 'end', 'font-size': 11 * fs(), fill: c.ink }, String(v)));
  svg.append(g);
}

// ---------------------------------------------------------------- 03 Venn

export function vennState(p, ta, tb, tc) { if (!p) return null; const [A, B, C] = [ta, tb, tc].map(parseEvent); if (!A || !B || !C) return { bad: true }; return { A, B, C, Q: properties(p, A, B, C) }; }
const pair = ({ lhs, rhs }) => `${fmt(lhs)} = ${fmt(rhs)}`;
function updateVenn() {
  const p = readMasses(), S = vennState(p, $('va').value, $('vb').value, $('vc').value), c = K();
  for (const id of ['va', 'vb', 'vc']) $(id).setAttribute('aria-invalid', String(!!S?.bad && parseEvent($(id).value) === null));
  const svg = $('vplot'); clear(svg);
  if (!S || S.bad) { for (const id of ['v-comp', 'v-mono', 'v-ie2', 'v-ie3', 'v-ub']) $(id).textContent = '—'; $('v-status').textContent = !S ? 'Fix the sector weights in section 01 first.' : 'Type each event as sector numbers 1 to 5, separated by commas.'; return; }
  const Q = S.Q; $('v-comp').textContent = pair(Q.complement); $('v-mono').textContent = Q.monotone ? `${fmt(Q.monotone.PA)} ≤ ${fmt(Q.monotone.PB)}` : 'A ⊄ B'; $('v-ie2').textContent = pair(Q.ie2); $('v-ie3').textContent = pair(Q.ie3); $('v-ub').textContent = `${fmt(Q.unionBound.lhs)} ≤ ${fmt(Q.unionBound.rhs)}`;
  $('v-status').textContent = `Every identity holds exactly; the union bound is off by ${fmt(Q.unionBound.rhs - Q.unionBound.lhs)}, the probability counted more than once in the overlaps.`;
  const g = el('g', { 'aria-hidden': 'true' }), circ = [[300, 140, 'A', c.a], [420, 140, 'B', c.b], [360, 235, 'C', c.c]];
  for (const [x, y, name, col] of circ) { g.append(el('circle', { cx: x, cy: y, r: 100, fill: col, 'fill-opacity': 0.12, stroke: col, 'stroke-width': 2 })); }
  g.append(el('text', { x: 190, y: 70, 'font-size': 15 * fs(), 'font-weight': 700, fill: c.a }, 'A')); g.append(el('text', { x: 520, y: 70, 'font-size': 15 * fs(), 'font-weight': 700, fill: c.b }, 'B')); g.append(el('text', { x: 470, y: 320, 'font-size': 15 * fs(), 'font-weight': 700, fill: c.c }, 'C'));
  const spots = { '100': [250, 120], '010': [470, 120], '001': [360, 290], '110': [360, 105], '101': [305, 205], '011': [415, 205], '111': [360, 170], '000': [640, 300] };
  const mass = {}; p.forEach((m, i) => { const k = `${+S.A.includes(i)}${+S.B.includes(i)}${+S.C.includes(i)}`; mass[k] = (mass[k] ?? 0) + m; });
  for (const [k, [x, y]] of Object.entries(spots)) g.append(el('text', { x, y, 'text-anchor': 'middle', 'font-size': 13 * fs(), fill: c.fg }, `${k === '000' ? 'outside: ' : ''}${fmt(mass[k] ?? 0, 3)}`));
  svg.append(g);
}

// ---------------------------------------------------------------- 04 σ-additivity

function updateSigma() {
  const q = +$('cq').value, Kk = +$('sk').value, c = K(); $('sk-value').textContent = String(Kk);
  $('g-sum').textContent = fmt(partialSum(q, Kk), 6); $('g-short').textContent = sci((1 - q) ** Kk);
  const svg = $('gplot'); clear(svg); const g = el('g', { 'aria-hidden': 'true' }), l = 56, t = 14, W = 680, H = 240, X = k => l + ((k - 1) / 59) * W, Y = v => t + H - v * H;
  g.append(el('rect', { x: l, y: t, width: W, height: H, fill: 'none', stroke: c.line }));
  g.append(el('line', { x1: l, x2: l + W, y1: Y(1), y2: Y(1), stroke: c.fg, 'stroke-dasharray': '6 4' }));
  for (let k = 1; k <= 60; k++) g.append(el('circle', { cx: X(k), cy: Y(partialSum(q, k)), r: (k === Kk ? 6 : 3) * fs(), fill: c.a, stroke: k === Kk ? c.fg : 'none' }));
  for (const k of [1, 10, 20, 30, 40, 50, 60]) g.append(el('text', { x: X(k), y: t + H + 16 * fs(), 'text-anchor': 'middle', 'font-size': 11 * fs(), fill: c.ink }, String(k)));
  for (const v of [0, 0.5, 1]) g.append(el('text', { x: l - 6, y: Y(v) + 4, 'text-anchor': 'end', 'font-size': 11 * fs(), fill: c.ink }, String(v)));
  svg.append(g);
}

// ---------------------------------------------------------------- practice

let practice = null, practiceN = 1;
export const problemText = P => `A spinner has five sectors with probabilities ${P.p.map(String).join(', ')} (sectors 1 to 5). Let A = ${setName(P.A)} and B = ${setName(P.B)}. Find P(A ∪ B), P(Aᶜ ∩ B) and P(A ∩ B).`;
export function solutionText(P) {
  const AB = P.A.filter(i => P.B.includes(i)), PA = probOf(P.p, P.A), PB = probOf(P.p, P.B);
  return [`P(A) = ${fmt(PA, 4)}, P(B) = ${fmt(PB, 4)} and A ∩ B = ${setName(AB)}, so P(A ∪ B) = ${fmt(PA, 4)} + ${fmt(PB, 4)} − ${fmt(P.answers.inter, 4)} = ${fmt(P.answers.union, 4)}.`,
    `B splits into the disjoint pieces A ∩ B and Aᶜ ∩ B, so P(Aᶜ ∩ B) = P(B) − P(A ∩ B) = ${fmt(P.answers.AcB, 4)}.`,
    `P(A ∩ B) adds the masses of ${setName(AB)}: ${fmt(P.answers.inter, 4)}.`];
}
export function grade(answers, raw) { return ['union', 'AcB', 'inter'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 1e-3; }); }
function showPractice() {
  practice = practiceProblem(practiceN);
  $('practice-id').textContent = `#${practiceN}`; $('practice-text').textContent = problemText(practice);
  for (const id of ['ans-union', 'ans-acb', 'ans-inter']) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-solution').hidden = true;
}

function redrawAll() { updateSpaces(); updatePoints(); }
function init() {
  for (const id of [...WIDS, 'sev', 'cq']) $(id).addEventListener('input', updateSpaces);
  for (const id of ['cev', 'uev']) $(id).addEventListener('change', updateSpaces);
  $('pn').addEventListener('input', updatePoints); $('sk').addEventListener('input', updateSigma);
  for (const id of ['va', 'vb', 'vc']) $(id).addEventListener('input', updateVenn);
  showPractice();
  $('practice-new').addEventListener('click', () => { practiceN++; showPractice(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ids = ['ans-union', 'ans-acb', 'ans-inter'], ok = grade(practice.answers, ids.map(id => $(id).value));
    ids.forEach((id, i) => $(id).setAttribute('aria-invalid', String(!ok[i])));
    const right = ok.filter(Boolean).length; $('practice-feedback').textContent = right === 3 ? 'All three correct.' : `${right} of 3 correct.`;
  });
  $('practice-show').addEventListener('click', () => { const sol = $('practice-solution'); sol.replaceChildren(...solutionText(practice).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); sol.hidden = false; });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(redrawAll));
  if (typeof matchMedia === 'function') matchMedia(NARROW).addEventListener('change', redrawAll);
  redrawAll();
}
if (typeof document !== 'undefined') init();
