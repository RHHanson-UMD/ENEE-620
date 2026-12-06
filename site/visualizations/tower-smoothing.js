// Controller for the tower-smoothing lesson. All mathematics lives in tower-engine.js.
import { SPACES, space, tower, MAPS, equivalent, LFUNS, pullOut, projections, practiceProblem } from './tower-engine.js';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
export const DEFAULTS = { tstage: 0, px: 1.2, py: 0.8, pz: 1.5, pphi: 30, ptau: 0 };
export const SELECTS = { tspace: 'grid', tsecond: 'coarse', torder: 'yz', tmap: 'cube', tl: 'z' };

const minus = s => String(s).replace(/-/g, '−');
export const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
export const sci = v => (v === 0 ? '0' : Math.abs(v) < 1e-3 ? minus(v.toExponential(1)) : fmt(v, 4));
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const K = () => ({ ink: css('--muted') || '#aab', line: css('--line') || '#333', a: css('--tw1') || '#8be6d9', b: css('--tw2') || '#f2c18c', fg: css('--tw0') || '#eef3fb', c: css('--tw3') || '#b6a5fa' });
const NARROW = '(max-width: 650px)';
const narrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;
const fs = () => (narrow() ? 1.45 : 1);
const hue = (k, n) => `hsl(${Math.round(170 + (300 * k) / Math.max(1, n))} 62% 62%)`;
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clear(svg) { [...svg.childNodes].forEach(n => { if (n.nodeName !== 'title' && n.nodeName !== 'desc') n.remove(); }); }
function cells(tbody, rows) { tbody.replaceChildren(...rows.map(r => { const tr = document.createElement('tr'); r.forEach((t, i) => { const c = document.createElement(i ? 'td' : 'th'); if (!i) c.scope = 'row'; c.textContent = t; tr.append(c); }); return tr; })); }

// ---------------------------------------------------------------- 01 blocks

const STAGES = { yz: ['X', 'E[X | Y]', 'E[E[X | Y] | ·]'], zy: ['X', 'E[X | ·]', 'E[E[X | ·] | Y]'] };
const seedOf = () => { const s = $('tseed').value.trim(); return /^\d+$/.test(s) && +s >= 1 && +s <= 99999 ? +s : null; };
export function blocksState(key, seed, second, order, stage) {
  const S = space(key, seed), T = tower(S, second), vals = [S.X, order === 'yz' ? T.EY : T.EZ, order === 'yz' ? T.EYthenZ : T.EZthenY][stage];
  const idx = S.X.map((_, k) => k).sort((a, b) => T.Z[a] - T.Z[b] || S.Y[a] - S.Y[b] || a - b);
  const name = second === 'coarse' ? 'l(Y)' : 'W';
  return { S, T, vals, idx, name, label: STAGES[order][stage].replace('·', name) };
}
let current = null;
function updateBlocks() {
  const key = $('tspace').value, seed = seedOf(), stage = +$('tstage').value; $('tstage-value').textContent = String(stage);
  $('tseed').disabled = key !== 'random';
  if (seed == null) { $('t-error').textContent = 'The seed must be a whole number from 1 to 99999.'; return; }
  $('t-error').textContent = '';
  const B = blocksState(key, seed, $('tsecond').value, $('torder').value, stage), { S, T } = B, c = K(); current = S;
  $('t-stage').textContent = B.label; $('t-second').textContent = T.nested ? S.coarseText : S.otherText;
  $('t-errYZ').textContent = sci(T.errYZ); $('t-errZY').textContent = sci(T.errZY); $('t-EX').textContent = fmt(T.EX, 4);
  $('t-verdict').textContent = T.nested ? `Nested: both orders end at E[X | ${B.name}].` : `Not nested: W is not a function of Y, and E[E[X | Y] | W] differs from E[X | W] by up to ${fmt(T.errYZ, 4)}.`;
  const svg = $('tomega'); clear(svg); const W = 880, H = 360, l = 50, r = 12, top = 16, base = 290, g = el('g', { 'aria-hidden': 'true' });
  const lo = Math.min(0, ...S.X), hi = Math.max(0, ...S.X), py = v => top + ((hi - v) / (hi - lo || 1)) * (base - 40 - top);
  const xs = []; let acc = 0; for (const k of B.idx) { xs.push([k, acc]); acc += S.p[k]; }
  const px = t => l + t * (W - l - r), ys = [...new Set(S.Y)].sort((a, b) => a - b);
  g.append(el('line', { x1: l, x2: W - r, y1: py(0), y2: py(0), stroke: c.line }));
  for (const v of [lo, hi]) g.append(el('text', { x: l - 6, y: py(v) + 4, 'text-anchor': 'end', 'font-size': 11 * fs(), fill: c.ink }, fmt(v, 1)));
  for (const [k, t] of xs) { const v = B.vals[k], x = px(t), w = px(t + S.p[k]) - x; g.append(el('rect', { x: x + 1, y: Math.min(py(v), py(0)), width: Math.max(1, w - 2), height: Math.max(1, Math.abs(py(v) - py(0))), fill: hue(ys.indexOf(S.Y[k]), ys.length), opacity: 0.85 })); }
  g.append(el('line', { x1: l, x2: W - r, y1: py(T.EX), y2: py(T.EX), stroke: c.fg, 'stroke-dasharray': '6 5' }));
  let start = 0; for (let i = 1; i <= xs.length; i++) if (i === xs.length || T.Z[xs[i][0]] !== T.Z[xs[start][0]]) {
    const x1 = px(xs[start][1]) + 2, x2 = px(i === xs.length ? 1 : xs[i][1]) - 2, yb = base - 22;
    g.append(el('path', { d: `M${x1},${yb - 6}V${yb}H${x2}V${yb - 6}`, fill: 'none', stroke: c.fg, 'stroke-width': 1.6 }));
    g.append(el('text', { x: (x1 + x2) / 2, y: yb + 15 * fs(), 'text-anchor': 'middle', 'font-size': 11 * fs(), fill: c.ink }, `${B.name} = ${T.Z[xs[start][0]]}`)); start = i;
  }
  ys.forEach((y, i) => { const x = l + i * 70 * fs(); g.append(el('rect', { x, y: H - 22, width: 12, height: 12, fill: hue(i, ys.length) })); g.append(el('text', { x: x + 16, y: H - 12, 'font-size': 11 * fs(), fill: c.ink }, `Y = ${y}`)); });
  svg.append(g);
  updateEquivalent(); updatePullOut();
}
let timer = null;
function play() {
  if (timer) { clearInterval(timer); timer = null; }
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || typeof setInterval !== 'function') { $('tstage').value = '2'; updateBlocks(); return; }
  $('tstage').value = '0'; updateBlocks();
  timer = setInterval(() => { const s = +$('tstage').value; if (s >= 2) { clearInterval(timer); timer = null; return; } $('tstage').value = String(s + 1); updateBlocks(); }, 1100);
}

// ---------------------------------------------------------------- 02 projections

const deg = d => (d * Math.PI) / 180;
const iso = ([x, y, z]) => [440 + 62 * (x - y) * Math.cos(Math.PI / 6), 215 - 62 * (z - (x + y) * Math.sin(Math.PI / 6) * 0.6)];
export const vec = v => `(${v.map(t => fmt(t, 3)).join(', ')})`;
function updateProjection() {
  const x = ['px', 'py', 'pz'].map(id => { $(`${id}-value`).textContent = fmt(+$(id).value, 1); return +$(id).value; });
  const phi = +$('pphi').value, tau = +$('ptau').value; $('pphi-value').textContent = String(phi); $('ptau-value').textContent = String(tau);
  const P = projections(x, deg(phi), deg(tau)), c = K();
  $('p-two').textContent = vec(P.twoStep); $('p-direct').textContent = vec(P.direct); $('p-rev').textContent = vec(P.reversed); $('p-err').textContent = sci(P.err);
  const svg = $('tproj'); clear(svg); const g = el('g', { 'aria-hidden': 'true' }), pt = v => iso(v).map(t => t.toFixed(1)).join(',');
  g.append(el('polygon', { points: [[-2.6, -2.6, 0], [2.6, -2.6, 0], [2.6, 2.6, 0], [-2.6, 2.6, 0]].map(pt).join(' '), fill: c.c, 'fill-opacity': 0.14, stroke: c.line }));
  const u = P.u; g.append(el('line', { x1: iso(u.map(t => -3 * t))[0], y1: iso(u.map(t => -3 * t))[1], x2: iso(u.map(t => 3 * t))[0], y2: iso(u.map(t => 3 * t))[1], stroke: c.a, 'stroke-width': 2.2 }));
  const arrow = (to, color, w = 2.4, dash) => { const [x2, y2] = iso(to), [x1, y1] = iso([0, 0, 0]); g.append(el('line', { x1, y1, x2, y2, stroke: color, 'stroke-width': w, ...(dash ? { 'stroke-dasharray': dash } : {}) })); g.append(el('circle', { cx: x2, cy: y2, r: 4.5, fill: color })); };
  const drop = (a, b) => { const [x1, y1] = iso(a), [x2, y2] = iso(b); g.append(el('line', { x1, y1, x2, y2, stroke: c.ink, 'stroke-dasharray': '3 4' })); };
  drop(x, P.plane); drop(P.plane, P.twoStep); drop(x, P.direct);
  arrow(x, c.fg); arrow(P.plane, c.c, 2); arrow(P.direct, c.b, 3.4); arrow(P.twoStep, c.a, 1.6, '5 4');
  const lab = (v, t, dy = -8) => { const [sx, sy] = iso(v); g.append(el('text', { x: sx + 8, y: sy + dy, 'font-size': 12 * fs(), fill: c.ink }, t)); };
  lab(x, 'x'); lab(P.plane, 'on the plane', 16); lab(P.direct, 'on the line');
  svg.append(g);
}

// ---------------------------------------------------------------- 03 equivalent observations

function updateEquivalent() {
  if (!current) return;
  const m = $('tmap').value, Q = equivalent(current, m), g = MAPS[m].g;
  $('q-count').textContent = `${Q.ys.length} / ${Q.zs.length}`; $('q-err').textContent = sci(Q.err);
  $('q-verdict').textContent = Q.oneToOne ? 'One-to-one: a and b are different functions, but a(Y) = b(V) on every outcome, and a = b ∘ k.' : `Not one-to-one: k merges values of Y, so b(V) averages over merged blocks and differs from a(Y) by up to ${fmt(Q.err, 4)}.`;
  cells($('q-rows'), Q.ys.map((y, i) => { const v = g(y); return [String(y), fmt(Q.a[i], 4), fmt(v, 3), fmt(Q.b[Q.zs.indexOf(v)], 4)]; }));
}

// ---------------------------------------------------------------- 04 condition first, then pull out

function updatePullOut() {
  if (!current) return;
  const P = pullOut(current, $('tl').value);
  $('g-Z').textContent = current.zText; $('g-err').textContent = sci(P.err); $('g-wrong').textContent = fmt(P.wrongGap, 4); $('g-special').textContent = sci(P.special);
  cells($('g-rows'), P.rows.map(r => [String(r.y), fmt(r.left, 4), fmt(r.right, 4), fmt(r.wrong, 4)]));
  $('g-warm-direct').textContent = fmt(P.warm.direct, 4); $('g-warm-via').textContent = fmt(P.warm.viaY, 4);
}

// ---------------------------------------------------------------- practice

let practice = null, practiceN = 1;
const list = a => a.join(', ');
export const problemText = P => `Eight equally likely outcomes ω₁, …, ω₈ have X = ${list(P.X)} and Y = ${list(P.Y)}. Let l(Y) = 0 if Y ≤ 2 and l(Y) = 1 if Y = 3. Find E[X | Y = 1], E[X | Y = 2] and E[X | l(Y) = 0].`;
export function solutionText(P) {
  const on = ys => P.X.filter((_, k) => ys.includes(P.Y[k])), n1 = on([1]).length, n2 = on([2]).length;
  return [`Y = 1 on ${n1} outcome${n1 > 1 ? 's' : ''} with X = ${list(on([1]))}, so E[X | Y = 1] = ${fmt(P.answers.a1, 4)}. Y = 2 on ${n2} outcome${n2 > 1 ? 's' : ''} with X = ${list(on([2]))}, so E[X | Y = 2] = ${fmt(P.answers.a2, 4)}.`,
    `l(Y) = 0 on the ${n1 + n2} outcomes with Y ≤ 2, so E[X | l(Y) = 0] = (${on([1, 2]).join(' + ')})/${n1 + n2} = ${fmt(P.answers.c, 4)}.`,
    `Tower check: averaging E[X | Y] over the same block gives (${n1}·${fmt(P.answers.a1, 4)} + ${n2}·${fmt(P.answers.a2, 4)})/${n1 + n2} = ${fmt((n1 * P.answers.a1 + n2 * P.answers.a2) / (n1 + n2), 4)}, the same value.`];
}
export function grade(answers, raw) { return ['a1', 'a2', 'c'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 1e-3; }); }
function showPractice() {
  practice = practiceProblem(practiceN);
  $('practice-id').textContent = `#${practiceN}`; $('practice-text').textContent = problemText(practice);
  for (const id of ['ans-a1', 'ans-a2', 'ans-c']) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-solution').hidden = true;
}

function redrawAll() { updateBlocks(); updateProjection(); }
function init() {
  for (const id of ['tspace', 'tseed', 'tsecond', 'torder']) $(id).addEventListener('change', updateBlocks);
  $('tstage').addEventListener('input', updateBlocks); $('tplay').addEventListener('click', play);
  for (const id of ['px', 'py', 'pz', 'pphi', 'ptau']) $(id).addEventListener('input', updateProjection);
  $('tmap').addEventListener('change', updateEquivalent); $('tl').addEventListener('change', updatePullOut);
  showPractice();
  $('practice-new').addEventListener('click', () => { practiceN++; showPractice(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ids = ['ans-a1', 'ans-a2', 'ans-c'], ok = grade(practice.answers, ids.map(id => $(id).value));
    ids.forEach((id, i) => $(id).setAttribute('aria-invalid', String(!ok[i])));
    const right = ok.filter(Boolean).length; $('practice-feedback').textContent = right === 3 ? 'All three correct.' : `${right} of 3 correct.`;
  });
  $('practice-show').addEventListener('click', () => { const sol = $('practice-solution'); sol.replaceChildren(...solutionText(practice).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); sol.hidden = false; });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(redrawAll));
  if (typeof matchMedia === 'function') matchMedia(NARROW).addEventListener('change', redrawAll);
  redrawAll();
}
if (typeof document !== 'undefined') init();
