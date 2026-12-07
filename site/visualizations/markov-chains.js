// Controller for the Markov-chains lesson. All mathematics lives in markov-engine.js.
import { PRESETS, preset, initialLaw, checkMatrix, normalizeRows, chainView, classify, samplePath, occupation, pathTarget, practiceProblem, problemText, solutionText, grade } from './markov-engine.js';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
export const DEFAULTS = { preset: 'mixing3', init: 'one', cn: 5, sstart: '1', sN: 2000, sseed: 1 };
export const N_MAX = 40, PATH_SHOWN = 120, MAX_STATES = 4;
/** Notation used by the readouts and status lines, kept in one place. */
export const SYMBOLS = { law: n => `π${n}`, limit: 'π̄', stationary: 'π', dist: 'd_TV' };

const minus = s => String(s).replace(/-/g, '−');
export const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
export const vec = v => `(${v.map(x => fmt(x, 4)).join(', ')})`;
const setOf = states => `{${states.map(s => s + 1).join(', ')}}`;
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const col = i => css(`--mk${i}`) || ['#8be6d9', '#f2c18c', '#b6a5fa', '#f59fb4'][i];
const strong = () => css('--mkink') || '#eef3fb', ink = () => css('--muted') || '#aab', line = () => css('--line') || '#333', bg = () => css('--bg') || '#111';
const NARROW = '(max-width: 650px)';
const narrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;
/** On narrow screens a figure is redrawn with a viewBox as wide as its on-screen box, so one SVG unit is one pixel and
 *  11-unit labels render at 11 px; on wide screens it keeps its design size. Returns [width, height]. */
function fit(svg, W, H, minH = 200) {
  if (!narrow()) return [W, H];
  const w = Math.round(svg.getBoundingClientRect().width);
  return w > 0 ? [w, Math.round(Math.max(minH, Math.min(H, (w * H / W) * 2)))] : [W, H];
}
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clear(svg) { [...svg.childNodes].forEach(n => { if (n.nodeName !== 'title' && n.nodeName !== 'desc') n.remove(); }); }
const pathOf = pts => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
function frame(svg, W0, H0, { x0, x1, y0, y1, xlabel = '', xticks, yticks, l = 46 }) {
  const [W, H] = fit(svg, W0, H0);
  clear(svg); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const r = 12, t = 12, b = 40, px = x => l + (x - x0) / (x1 - x0) * (W - l - r), py = y => t + (y1 - y) / (y1 - y0) * (H - t - b), g = el('g', { 'aria-hidden': 'true' });
  g.append(el('line', { x1: l, x2: W - r, y1: H - b, y2: H - b, stroke: line(), 'stroke-width': 1.2 })); g.append(el('line', { x1: l, x2: l, y1: t, y2: H - b, stroke: line(), 'stroke-width': 1.2 }));
  const lab = v => fmt(v, Number.isInteger(v) ? 0 : Math.abs(v) < 1 ? 2 : 1);
  for (const v of xticks ?? [x0, x1]) g.append(el('text', { x: px(v), y: H - b + 16, 'text-anchor': 'middle', 'font-size': 11, fill: ink() }, lab(v)));
  for (const v of yticks ?? [y0, y1]) g.append(el('text', { x: l - 6, y: py(v) + 4, 'text-anchor': 'end', 'font-size': 11, fill: ink() }, lab(v)));
  if (xlabel) g.append(el('text', { x: W - r, y: H - 3, 'text-anchor': 'end', 'font-size': 12, fill: ink() }, xlabel));
  svg.append(g); return { g, px, py, W, H };
}

// ---------------------------------------------------------------- pure readouts (tested without a DOM)

/** Section 02 readouts for a matrix, an initial-law key and a step n. */
export function chainReadout(P, initKey, n) {
  const V = chainView(P, initialLaw(initKey, P.length), n, N_MAX);
  if (!V.ok) return { V, pin: '—', pi: '—', lim: '—', tv: '—', status: `Not a transition matrix yet: ${V.problems.map(p => p.text).join(' ')} Edit the entries or press Normalise rows.` };
  const C = V.C, k = V.stat.length;
  const pi = k === 1 ? vec(V.stat[0]) : `${V.stat.map(vec).join(' or ')}, and their mixtures`;
  let status;
  if (C.irreducible && C.aperiodic) status = `Irreducible and aperiodic: ${SYMBOLS.law('_n')} → ${SYMBOLS.stationary} for every π₀; ${SYMBOLS.dist} = ${fmt(V.tv)} at n = ${n}.`;
  else if (C.irreducible) status = `Irreducible with period ${C.period}: ${SYMBOLS.stationary} is unique, but ${SYMBOLS.law('_n')} can oscillate; only the long-run averages are sure to converge.`;
  else if (k === 1) status = `Reducible with one closed class: ${SYMBOLS.stationary} is unique and puts no mass on the transient states.`;
  else status = `Reducible with ${k} closed classes: each carries its own stationary law, so the long-run law depends on π₀.`;
  return { V, pin: vec(V.pin), pi, lim: vec(V.lim), tv: fmt(V.tv), status };
}
/** Section 03 readouts: one row per communicating class. */
export function classReadout(P) {
  const C = classify(P), closed = C.classes.filter(c => c.closed).length;
  const rows = C.classes.map(c => [setOf(c.states), c.closed ? 'yes' : 'no', c.recurrent ? 'recurrent' : 'transient', c.period == null ? 'none (no return)' : String(c.period)]);
  const summary = C.irreducible ? (C.aperiodic ? 'irreducible, aperiodic' : `irreducible, period ${C.period}`) : `reducible, ${closed} closed ${closed === 1 ? 'class' : 'classes'}`;
  const transient = C.classes.filter(c => !c.closed).flatMap(c => c.states);
  const status = transient.length ? `Transient: ${setOf(transient)}. Each is left for good after finitely many visits, a.s.` : 'Every state is recurrent.';
  return { C, count: String(C.classes.length), summary, rows, status };
}
/** Section 05 readouts for one seeded path. */
export function pathState(P, start, N, seed) {
  const path = samplePath(P, start, N, seed), occ = occupation(path, P.length), target = pathTarget(P, path);
  const err = target ? Math.max(...occ.map((o, j) => Math.abs(o - target[j]))) : NaN;
  const C = classify(P), cls = C.classes.find(c => c.states.includes(path[N - 1]));
  let status;
  if (!target) status = 'The path has not left the transient states yet; try a longer path.';
  else if (C.irreducible) status = `Irreducible: the fractions approach ${SYMBOLS.stationary} a.s.; at N = ${N} the largest gap is ${fmt(err)}.`;
  else status = `Reducible: this path settled in the closed class ${setOf(cls.states)}, so its fractions approach that class's stationary law. Another seed may settle elsewhere.`;
  return { path, occ, target, err, last: path[N - 1], status };
}

// ---------------------------------------------------------------- 02 the chain

let m = 3;
const cell = (i, j) => $(`p${i + 1}${j + 1}`);
function readMatrix() { return Array.from({ length: m }, (_, i) => Array.from({ length: m }, (_, j) => { const s = cell(i, j).value.trim(); return s === '' ? NaN : Number(s); })); }
function writeMatrix(P) {
  for (let i = 0; i < MAX_STATES; i++) for (let j = 0; j < MAX_STATES; j++) cell(i, j).value = i < P.length && j < P.length ? String(+P[i][j].toFixed(6)) : (i === j ? '1' : '0');
}
function showSize(k) {
  m = k;
  document.querySelectorAll('#chain [data-col="4"]').forEach(e => { e.hidden = k < 4; });
  document.querySelector('#chain tr[data-row="4"]').hidden = k < 4;
  for (let i = 0; i < MAX_STATES; i++) $(`rs${i + 1}`).hidden = i >= k;
}
function loadPreset() { const P = preset($('preset').value); showSize(P.length); writeMatrix(P); }

/** State-diagram geometry: the design size on wide screens, and a square as wide as the figure on narrow ones. */
export const DIAGRAM_WIDE = { w: 420, h: 380, R: 112, r: 26, loop: 14, loopOff: 12, labelOff: 38, font: 11, node: 17 };
export const diagramNarrow = w => ({ w, h: w, R: Math.max(56, w / 2 - 50), r: 20, loop: 11, loopOff: 10, labelOff: 30, font: 11, node: 15 });
/** A text box estimate, generous for digits and the decimal point (0.62 em per character). */
export const labelBox = (x, y, text, font) => { const w = text.length * 0.62 * font + 6, h = 1.35 * font; return { x: x - w / 2, y: y - h / 2, w, h }; };
/** Pure layout of the diagram: node centres, loops, curved edges with arrowheads, and every text label with its box. */
export function diagramLayout(P, G) {
  // lay out once, then shift so the boxes of all labels and node numbers are centred in the figure
  const first = layoutAt(P, G, G.w / 2, G.h / 2), all = [...first.labels, ...first.nodes].map(l => l.box);
  const x0 = Math.min(...all.map(b => b.x)), x1 = Math.max(...all.map(b => b.x + b.w)), y0 = Math.min(...all.map(b => b.y)), y1 = Math.max(...all.map(b => b.y + b.h));
  return layoutAt(P, G, G.w / 2 + (G.w - x0 - x1) / 2, G.h / 2 + (G.h - y0 - y1) / 2);
}
function layoutAt(P, G, cx, cy) {
  const k = P.length, { R, r } = G;
  const angles = k === 3 ? [-90, 30, 150] : k === 4 ? [-135, -45, 45, 135] : Array.from({ length: k }, (_, i) => -90 + 360 * i / k);
  const pos = angles.map(a => [cx + R * Math.cos(a * Math.PI / 180), cy + R * Math.sin(a * Math.PI / 180)]);
  const loops = [], edges = [], labels = [], text = p => String(+p.toFixed(3));
  const addLabel = (x, y, p) => labels.push({ x, y, text: text(p), box: labelBox(x, y, text(p), G.font) });
  for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) {
    const p = P[i][j]; if (!(p > 0)) continue;
    if (i === j) {
      const o = [pos[i][0] - cx, pos[i][1] - cy], L = Math.hypot(...o), u = [o[0] / L, o[1] / L];
      loops.push({ cx: pos[i][0] + u[0] * (r + G.loopOff), cy: pos[i][1] + u[1] * (r + G.loopOff), rad: G.loop, p });
      addLabel(pos[i][0] + u[0] * (r + G.labelOff), pos[i][1] + u[1] * (r + G.labelOff), p); continue;
    }
    const [A, B] = [pos[i], pos[j]], dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy), nr = [-dy / L, dx / L];
    const Cq = [(A[0] + B[0]) / 2 + nr[0] * 0.2 * L, (A[1] + B[1]) / 2 + nr[1] * 0.2 * L];
    const unit = (P0, Q) => { const vx = Q[0] - P0[0], vy = Q[1] - P0[1], n = Math.hypot(vx, vy); return [vx / n, vy / n]; };
    const us = unit(A, Cq), ue = unit(B, Cq), S = [A[0] + us[0] * r, A[1] + us[1] * r], E = [B[0] + ue[0] * (r + 2), B[1] + ue[1] * (r + 2)];
    const dir = [-ue[0], -ue[1]], base = [E[0] - dir[0] * 11, E[1] - dir[1] * 11], pp = [-dir[1], dir[0]];
    edges.push({ d: `M${S[0].toFixed(1)},${S[1].toFixed(1)}Q${Cq[0].toFixed(1)},${Cq[1].toFixed(1)} ${E[0].toFixed(1)},${E[1].toFixed(1)}`, arrow: [E, [base[0] + pp[0] * 5.5, base[1] + pp[1] * 5.5], [base[0] - pp[0] * 5.5, base[1] - pp[1] * 5.5]], p });
    addLabel(0.25 * S[0] + 0.5 * Cq[0] + 0.25 * E[0] + nr[0] * 4, 0.25 * S[1] + 0.5 * Cq[1] + 0.25 * E[1] + nr[1] * 4, p);
  }
  const nodes = pos.map(([x, y], i) => ({ x, y, text: String(i + 1), box: labelBox(x, y, String(i + 1), G.node) }));
  return { pos, loops, edges, labels, nodes };
}
function drawDiagram(P, law, C) {
  const svg = $('diagram'), G = narrow() && svg.getBoundingClientRect().width > 0 ? diagramNarrow(Math.round(svg.getBoundingClientRect().width)) : DIAGRAM_WIDE;
  clear(svg); svg.setAttribute('viewBox', `0 0 ${G.w} ${G.h}`);
  const D = diagramLayout(P, G), transient = new Set(C.classes.filter(c => !c.closed).flatMap(c => c.states)), g = el('g', { 'aria-hidden': 'true' });
  for (const L of D.loops) g.append(el('circle', { cx: L.cx, cy: L.cy, r: L.rad, fill: 'none', stroke: strong(), 'stroke-width': 1 + 2.5 * L.p, opacity: 0.75 }));
  for (const E of D.edges) {
    g.append(el('path', { d: E.d, fill: 'none', stroke: strong(), 'stroke-width': 1 + 2.5 * E.p, opacity: 0.75 }));
    g.append(el('polygon', { points: E.arrow.map(q => q.map(v => v.toFixed(1)).join(',')).join(' '), fill: strong(), opacity: 0.85 }));
  }
  D.nodes.forEach((N, i) => {
    g.append(el('circle', { cx: N.x, cy: N.y, r: G.r, fill: col(i), 'fill-opacity': 0.12 + 0.8 * law[i], stroke: col(i), 'stroke-width': 2.6, 'stroke-dasharray': transient.has(i) ? '5 4' : 'none' }));
    g.append(el('text', { x: N.x, y: N.y + 0.35 * G.node, 'text-anchor': 'middle', 'font-size': G.node, 'font-weight': 700, fill: strong() }, N.text));
  });
  for (const L of D.labels) {
    g.append(el('rect', { x: L.box.x, y: L.box.y, width: L.box.w, height: L.box.h, rx: 3, fill: bg(), opacity: 0.85 }));
    g.append(el('text', { x: L.x, y: L.y + 0.35 * G.font, 'text-anchor': 'middle', 'font-size': G.font, fill: strong() }, L.text));
  }
  svg.append(g);
}
function drawLaws(V, n) {
  const k = V.pin.length, F = frame($('lawplot'), 560, 380, { x0: 0, x1: N_MAX, y0: 0, y1: 1, xlabel: 'n', xticks: [0, 10, 20, 30, 40], yticks: [0, 0.5, 1] });
  F.g.append(el('line', { x1: F.px(n), x2: F.px(n), y1: F.py(0), y2: F.py(1), stroke: ink(), 'stroke-width': 1.2, 'stroke-dasharray': '3 4' }));
  for (let j = 0; j < k; j++) {
    F.g.append(el('line', { x1: F.px(0), x2: F.px(N_MAX), y1: F.py(V.lim[j]), y2: F.py(V.lim[j]), stroke: col(j), 'stroke-width': 1.3, 'stroke-dasharray': '7 5', opacity: 0.8 }));
    const pts = V.path.slice(0, N_MAX + 1).map((l, t) => [F.px(t), F.py(l[j])]);
    F.g.append(el('path', { d: pathOf(pts), fill: 'none', stroke: col(j), 'stroke-width': 2 }));
    F.g.append(el('circle', { cx: F.px(n), cy: F.py(V.path[n][j]), r: 5, fill: col(j) }));
    F.g.append(el('text', { x: F.W - 12, y: 26 + 17 * j, 'text-anchor': 'end', 'font-size': 12, 'font-weight': 700, fill: col(j) }, `state ${j + 1}`));
  }
}
function drawTv(V, n) {
  const F = frame($('tvplot'), 880, 260, { x0: 0, x1: N_MAX, y0: 0, y1: 1, xlabel: 'n', xticks: [0, 10, 20, 30, 40], yticks: [0, 0.5, 1] });
  V.tvs.slice(0, N_MAX + 1).forEach((d, t) => F.g.append(el('circle', { cx: F.px(t), cy: F.py(Math.min(1, d)), r: t === n ? 7 : 3.5, fill: t === n ? 'none' : col(0), stroke: col(0), 'stroke-width': 2 })));
}
function updateChain() {
  const n = +$('cn').value; $('cn-value').textContent = String(n);
  const P = readMatrix(), bad = new Set(checkMatrix(P).map(p => p.row));
  for (let i = 0; i < MAX_STATES; i++) for (let j = 0; j < MAX_STATES; j++) { const c = cell(i, j); if (i < m && j < m && bad.has(i)) c.setAttribute('aria-invalid', 'true'); else c.removeAttribute('aria-invalid'); }
  P.forEach((row, i) => { const s = row.reduce((a, b) => a + b, 0); $(`rs${i + 1}`).textContent = Number.isFinite(s) ? String(+s.toFixed(4)) : '—'; $(`rs${i + 1}`).classList.toggle('bad', bad.has(i)); });
  const S = chainReadout(P, $('init').value, n);
  $('c-pin').textContent = S.pin; $('c-pi').textContent = S.pi; $('c-lim').textContent = S.lim; $('c-tv').textContent = S.tv; $('c-status').textContent = S.status;
  if (S.V.ok) { drawDiagram(P, S.V.pin, S.V.C); drawLaws(S.V, n); drawTv(S.V, n); }
  updateClasses(S.V.ok ? P : null); updatePath(S.V.ok ? P : null);
}

// ---------------------------------------------------------------- 03 classes

function updateClasses(P) {
  if (!P) { $('k-count').textContent = '—'; $('k-summary').textContent = '—'; $('k-rows').replaceChildren(); $('k-status').textContent = 'Fix the transition matrix in section 02 first.'; return; }
  const K = classReadout(P);
  $('k-count').textContent = K.count; $('k-summary').textContent = K.summary; $('k-status').textContent = K.status;
  $('k-rows').replaceChildren(...K.rows.map(r => { const tr = document.createElement('tr'); r.forEach((t, i) => { const c = document.createElement(i ? 'td' : 'th'); if (!i) c.scope = 'row'; c.textContent = t; tr.append(c); }); return tr; }));
}

// ---------------------------------------------------------------- 05 one path

function seed() { const s = $('sseed').value.trim(), n = Number(s), ok = s !== '' && Number.isInteger(n) && n >= 0 && n <= 4294967295; $('sseed').setAttribute('aria-invalid', String(!ok)); return ok ? n : null; }
let lastP = null;
function updatePath(P = lastP) {
  lastP = P;
  const N = +$('sN').value, sd = seed(); $('sN-value').textContent = String(N);
  const blank = msg => { for (const id of ['s-occ', 's-target', 's-err', 's-last']) $(id).textContent = '—'; $('s-status').textContent = msg; };
  if (!P) return blank('Fix the transition matrix in section 02 first.');
  if (sd == null) return blank('The seed must be a whole number from 0 to 4294967295.');
  const S = pathState(P, +$('sstart').value - 1, N, sd), k = P.length;
  $('s-occ').textContent = vec(S.occ); $('s-target').textContent = S.target ? vec(S.target) : '—'; $('s-err').textContent = fmt(S.err); $('s-last').textContent = String(S.last + 1); $('s-status').textContent = S.status;
  const T = Math.min(PATH_SHOWN, N), F = frame($('pathplot'), 560, 320, { x0: 0, x1: T, y0: 0.5, y1: k + 0.5, xlabel: 'k', xticks: [0, T / 2, T], yticks: Array.from({ length: k }, (_, i) => i + 1) });
  const pts = []; for (let t = 0; t < T; t++) { pts.push([F.px(t), F.py(S.path[t] + 1)], [F.px(t + 1), F.py(S.path[t] + 1)]); }
  F.g.append(el('path', { d: pathOf(pts), fill: 'none', stroke: strong(), 'stroke-width': 1.4, opacity: 0.7 }));
  for (let t = 0; t < T; t++) F.g.append(el('circle', { cx: F.px(t + 0.5), cy: F.py(S.path[t] + 1), r: 2.6, fill: col(S.path[t]) }));
  const top = Math.max(0.5, ...S.occ, ...(S.target ?? [0])) * 1.1;
  const G = frame($('occplot'), 360, 320, { x0: 0.5, x1: k + 0.5, y0: 0, y1: top, xlabel: 'state', xticks: Array.from({ length: k }, (_, i) => i + 1), yticks: [0, +top.toFixed(2)] });
  for (let j = 0; j < k; j++) {
    const w = G.px(1.3) - G.px(1);
    G.g.append(el('rect', { x: G.px(j + 1) - w - 1, y: G.py(S.occ[j]), width: w, height: G.py(0) - G.py(S.occ[j]), fill: col(j), opacity: 0.85 }));
    if (S.target) G.g.append(el('rect', { x: G.px(j + 1) + 1, y: G.py(S.target[j]), width: w, height: G.py(0) - G.py(S.target[j]), fill: 'none', stroke: col(j), 'stroke-width': 2 }));
  }
}

// ---------------------------------------------------------------- practice

let practice = null, practiceN = 1;
export { problemText, solutionText, grade };
const FIELDS = ['ans-step', 'ans-law', 'ans-stat'];
function showPractice() {
  practice = practiceProblem(practiceN);
  $('practice-id').textContent = `#${practiceN}`; $('practice-text').textContent = problemText(practice);
  for (const id of FIELDS) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-solution').hidden = true;
}

// ---------------------------------------------------------------- wiring

function init() {
  $('preset').addEventListener('change', () => { loadPreset(); updateChain(); });
  $('init').addEventListener('change', updateChain); $('cn').addEventListener('input', updateChain);
  for (let i = 0; i < MAX_STATES; i++) for (let j = 0; j < MAX_STATES; j++) cell(i, j).addEventListener('input', updateChain);
  $('c-normalise').addEventListener('click', () => { const P = normalizeRows(readMatrix()); writeMatrix(P); updateChain(); });
  document.querySelectorAll('[data-load]').forEach(b => b.addEventListener('click', () => { $('preset').value = b.dataset.load; $('preset').dispatchEvent(new Event('change', { bubbles: true })); $('chain').scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
  $('sstart').addEventListener('change', () => updatePath()); $('sN').addEventListener('input', () => updatePath()); $('sseed').addEventListener('change', () => updatePath());
  showPractice();
  $('practice-new').addEventListener('click', () => { practiceN++; showPractice(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ok = grade(practice.answers, FIELDS.map(id => $(id).value));
    FIELDS.forEach((id, i) => $(id).setAttribute('aria-invalid', String(!ok[i])));
    const right = ok.filter(Boolean).length; $('practice-feedback').textContent = right === 3 ? 'All three correct.' : `${right} of 3 correct.`;
  });
  $('practice-show').addEventListener('click', () => { const sol = $('practice-solution'); sol.replaceChildren(...solutionText(practice).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); sol.hidden = false; });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(updateChain));
  if (typeof matchMedia === 'function') matchMedia(NARROW).addEventListener('change', updateChain);
  let resizeTimer = 0, lastWidth = window.innerWidth;
  window.addEventListener('resize', () => { if (window.innerWidth === lastWidth) return; lastWidth = window.innerWidth; clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (narrow()) updateChain(); }, 120); });
  showSize(PRESETS[$('preset').value].P.length);
  updateChain();
}
if (typeof document !== 'undefined') init();
