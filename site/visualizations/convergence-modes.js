import {
  MODES, MODE_SHORT, MODE_LABEL, relations,
  spikeMoment, spikeTail, spikeExponentSign, spikeLastNonzero,
  bcPartialSum, bcTailSum, bcWindowProbability, simulateBC, bcSummable,
  SYMMETRIC_LAWS, reflectGap, simulateReflect, jumpValues,
  practiceProblem,
} from './convergence-engine.js';
import { createUniform } from './prng.js';

const $ = id => document.getElementById(id);

// ---------------------------------------------------------------- text for every arrow

/** Proof idea or counterexample for each ordered pair of modes, keyed 'from>to'. */
export const EXPLAIN = {
  'as>prob': { title: 'a.s. ⇒ P', body: [
    'Fix ε > 0 and let B_n(ε) = ∪_{m ≥ n} {|X_m − X| > ε}. These sets decrease in n. Their intersection is the event that |X_m − X| > ε for infinitely many m, which lies inside {X_n ↛ X} and so has probability 0.',
    'Sequential continuity of P (continuity from above) gives P(B_n(ε)) → 0, and P(|X_n − X| > ε) ≤ P(B_n(ε)).'] },
  'mean>prob': { title: 'ν-th mean ⇒ P', body: [
    'Apply Markov’s inequality to the nonnegative variable |X_n − X|^ν: P(|X_n − X| > ε) ≤ P(|X_n − X|^ν ≥ ε^ν) ≤ E|X_n − X|^ν / ε^ν → 0.',
    'Convergence in quadratic mean is the case ν = 2.'] },
  'prob>dist': { title: 'P ⇒ D', body: [
    'Use F(x) = P(X < x). If X_n < x and |X_n − X| < ε, then X < x + ε, so F_{X_n}(x) ≤ F_X(x + ε) + P(|X_n − X| ≥ ε). If X < x − ε and |X_n − X| < ε, then X_n < x, so F_X(x − ε) ≤ F_{X_n}(x) + P(|X_n − X| ≥ ε).',
    'Let n → ∞: F_X(x − ε) ≤ liminf F_{X_n}(x) ≤ limsup F_{X_n}(x) ≤ F_X(x + ε). At a continuity point x of F_X, let ε ↓ 0: both bounds tend to F_X(x).'] },
  'as>dist': { title: 'a.s. ⇒ D', body: ['Compose the two theorems: a.s. ⇒ P and P ⇒ D.'] },
  'mean>dist': { title: 'ν-th mean ⇒ D', body: ['Compose the two theorems: ν-th mean ⇒ P and P ⇒ D.'] },
  'as>mean': { title: 'a.s. ⇏ ν-th mean', go: ['spike', 'blowup'], body: [
    'The spike X_n = n^a · 1{U < n^(−b)} converges to 0 for every ω with U > 0, because it is 0 as soon as n^(−b) ≤ U. So X_n → 0 almost surely.',
    'But E|X_n|^ν = n^(aν − b), which does not tend to 0 when aν ≥ b.'] },
  'prob>mean': { title: 'P ⇏ ν-th mean', go: ['spike', 'blowup'], body: [
    'The same spike: P(|X_n| > ε) ≤ P(X_n ≠ 0) = n^(−b) → 0, so X_n → 0 in probability.',
    'Yet E|X_n|^ν = n^(aν − b) does not tend to 0 when aν ≥ b: rare values that grow fast enough keep the moment up.'] },
  'mean>as': { title: 'ν-th mean ⇏ a.s.', go: ['bc', 'div'], body: [
    'Independent indicators X_n = 1(A_n) with P(A_n) = c·n^(−α): E|X_n|^ν = P(A_n) → 0 for every ν.',
    'When α ≤ 1, Σ P(A_n) = ∞, and the second Borel–Cantelli lemma gives A_n infinitely often with probability 1. Since also P(A_n) → 0 forces X_n = 0 infinitely often, X_n has no almost-sure limit.'] },
  'prob>as': { title: 'P ⇏ a.s.', go: ['bc', 'div'], body: [
    'The same independent indicators: P(|X_n| > ε) ≤ P(A_n) → 0, so X_n → 0 in probability.',
    'For α ≤ 1 the second Borel–Cantelli lemma makes X_n = 1 infinitely often, almost surely. The lecture’s example of this gap uses a different construction.'] },
  'dist>prob': { title: 'D ⇏ P', go: ['reflect'], body: [
    'Let X be symmetric (−X has the same law as X), not 0 almost surely, and set X_n = −X. Every X_n has the law of X, so X_n → X in distribution.',
    'But |X_n − X| = 2|X|, so P(|X_n − X| > ε) = P(|X| > ε/2) is the same for every n and positive for small ε.'] },
  'dist>as': { title: 'D ⇏ a.s.', go: ['reflect'], body: [
    'If D implied a.s., it would imply P too, because a.s. ⇒ P; but D ⇏ P. Concretely, for X_n = −X with X symmetric, X_n − X = −2X does not tend to 0.'] },
  'dist>mean': { title: 'D ⇏ ν-th mean', go: ['reflect'], body: [
    'Likewise ν-th mean ⇒ P rules it out. For X_n = −X, E|X_n − X|^ν = 2^ν E|X|^ν, a positive constant.'] },
};

// ---------------------------------------------------------------- presets

export const SPIKE_PRESETS = { qm: { a: 0.5, b: 1.5, nu: 2 }, edge: { a: 0.75, b: 1.5, nu: 2 }, blowup: { a: 1.5, b: 0.5, nu: 1 } };
export const BC_PRESETS = {
  slow: { mode: 'independent', alpha: 0.5, c: 0.4 },
  div: { mode: 'independent', alpha: 0.8, c: 0.6 },
  conv: { mode: 'independent', alpha: 1.5, c: 0.6 },
  nested: { mode: 'nested', alpha: 0.8, c: 0.6 },
};
const SPIKE_DEFAULT = { ...SPIKE_PRESETS.qm, seed: 21 };
const BC_DEFAULT = { ...BC_PRESETS.div, horizon: 2000, seed: 23 };
const SPIKE_N = 10000, PATH_ROWS = 12, BC_ROWS = 1000, BC_SHOW = 40, REFLECT_COUNT = 20000, Z99 = 2.576;

// ---------------------------------------------------------------- drawing helpers

const fmt = (n, d = 4) => (n == null || Number.isNaN(n) ? '—' : n === Infinity ? '∞' : (Math.abs(n) < 0.5 * 10 ** -d ? 0 : n).toFixed(d));
const sci = n => (n == null || Number.isNaN(n) ? '—' : n === Infinity ? '∞' : n === 0 ? '0' : Math.abs(n) >= 1e-3 && Math.abs(n) < 1e5 ? fmt(n, 4) : n.toExponential(2));
const round6 = v => Math.round(v * 1e6) / 1e6;
const minus = t => String(t).replace(/^-/, '−');
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const NS = 'http://www.w3.org/2000/svg';
/** Phones: SVG text is scaled up so that labels stay at least about 9 px once the figure is shrunk to fit. */
const NARROW = '(max-width: 620px)';
const narrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;
const fs = () => (narrow() ? 1.4 : 1);
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clearSvg(svg) { svg.replaceChildren(...svg.querySelectorAll('title,desc')); }
const colors = () => ({ ink: css('--muted') || '#aab', text: css('--ink') || '#eef', grid: css('--line') || '#444', mint: css('--mint') || '#8be6d9', warm: css('--warm') || '#f2c18c', violet: css('--violet') || '#b6a5fa', bg: css('--bg') || '#0d141f', faint: css('--faint') || '#778' });
function niceStep(range) { const raw = range / 4, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; }

/** Plot frame with optional logarithmic axes (log10). */
function frame(svg, x0, x1, y0, y1, { W = 440, H = 400, logx = false, logy = false, ml = 58 } = {}) {
  const mr = 14, mt = 34, mb = 44, tx = logx ? Math.log10 : v => v, ty = logy ? Math.log10 : v => v;
  const px = x => ml + (tx(x) - tx(x0)) / (tx(x1) - tx(x0)) * (W - ml - mr);
  const py = y => mt + (ty(y1) - ty(y)) / (ty(y1) - ty(y0)) * (H - mt - mb);
  const clip = `clip-${svg.id}`, defs = el('defs'), cp = el('clipPath', { id: clip });
  cp.append(el('rect', { x: ml, y: mt, width: W - ml - mr, height: H - mt - mb })); defs.append(cp);
  return { W, H, ml, mr, mt, mb, px, py, x0, x1, y0, y1, logx, logy, defs, body: el('g', { 'clip-path': `url(#${clip})` }) };
}
function decadeTicks(lo, hi) {
  const a = Math.ceil(Math.log10(lo) - 1e-9), b = Math.floor(Math.log10(hi) + 1e-9), step = Math.max(1, Math.ceil((b - a + 1) / 6)), out = [];
  for (let k = a; k <= b; k += step) out.push([10 ** k, k === 0 ? '1' : k === 1 ? '10' : `10^${k}`]);
  return out;
}
function linTicks(lo, hi) { const t = niceStep(hi - lo), out = []; for (let v = Math.ceil(lo / t) * t; v <= hi + 1e-9; v += t) out.push([v, String(+v.toFixed(3))]); return out; }
function axes(g, F, xl, yl, { xTicks, yTicks } = {}) {
  const { ink, grid } = colors();
  for (const [v, lab] of xTicks ?? (F.logx ? decadeTicks(F.x0, F.x1) : linTicks(F.x0, F.x1))) {
    g.append(el('line', { x1: F.px(v), y1: F.mt, x2: F.px(v), y2: F.H - F.mb, stroke: grid, 'stroke-width': 0.8 }));
    g.append(el('text', { x: F.px(v), y: F.H - F.mb + 16, 'text-anchor': 'middle', fill: ink, 'font-size': 11 * fs() }, lab));
  }
  for (const [v, lab] of yTicks ?? (F.logy ? decadeTicks(F.y0, F.y1) : linTicks(F.y0, F.y1))) {
    g.append(el('line', { x1: F.ml, y1: F.py(v), x2: F.W - F.mr, y2: F.py(v), stroke: grid, 'stroke-width': 0.8 }));
    g.append(el('text', { x: F.ml - 6, y: F.py(v) + 4, 'text-anchor': 'end', fill: ink, 'font-size': 11 * fs() }, lab));
  }
  g.append(el('text', { x: (F.ml + F.W - F.mr) / 2, y: F.H - 8, 'text-anchor': 'middle', fill: ink, 'font-size': 13 * fs() }, xl));
  if (yl) g.append(el('text', { x: 14, y: (F.mt + F.H - F.mb) / 2, 'text-anchor': 'middle', fill: ink, 'font-size': 13 * fs(), transform: `rotate(-90 14 ${(F.mt + F.H - F.mb) / 2})` }, yl));
}
const poly = (pts, F) => pts.filter(([, y]) => Number.isFinite(y)).map(([x, y]) => `${F.px(x).toFixed(2)},${F.py(y).toFixed(2)}`).join(' ');
function legend(g, F, items) {
  const { bg } = colors(); let x = F.ml;
  for (const [color, text, w] of items) { g.append(el('text', { x, y: 20, fill: color, 'font-size': 11.5 * fs(), 'font-weight': 700, 'paint-order': 'stroke', stroke: bg, 'stroke-width': 3 }, text)); x += w; }
}
const logSpace = (lo, hi, k) => Array.from({ length: k }, (_, i) => lo * (hi / lo) ** (i / (k - 1)));
function readSeed(id, fallback) {
  const raw = $(id).value.trim(), v = Number(raw), ok = raw !== '' && Number.isInteger(v) && v >= 0 && v <= 4294967295;
  $(id).setAttribute('aria-invalid', ok ? 'false' : 'true');
  return ok ? v : fallback;
}
const press = (sel, btn) => { document.querySelectorAll(sel).forEach(b => b.setAttribute('aria-pressed', 'false')); if (btn) btn.setAttribute('aria-pressed', 'true'); };

// ---------------------------------------------------------------- 01 the map

const NODES = { as: [110, 80], mean: [110, 300], prob: [330, 190], dist: [550, 190] };
const NODE_W = { as: 150, mean: 150, prob: 120, dist: 120 }, NODE_H = 52;
/** Drawn arrows: [key, start, end, bend]. Table cells cover every pair, including dist>as and dist>mean. */
const MAP_ARROWS = [
  ['as>prob', [185, 100], [272, 168], 0], ['mean>prob', [185, 280], [272, 212], 0], ['prob>dist', [390, 182], [488, 182], 0],
  ['as>dist', [150, 54], [520, 162], -70], ['mean>dist', [150, 326], [520, 218], 70],
  ['prob>as', [290, 162], [192, 82], -26], ['prob>mean', [290, 218], [192, 298], 26], ['dist>prob', [492, 202], [392, 202], -22],
  ['as>mean', [80, 106], [80, 274], 0], ['mean>as', [140, 274], [140, 106], 0],
];
let selected = null;
function drawMap() {
  const svg = $('map-svg'), C = colors(), R = Object.fromEntries(relations().map(r => [r.key, r]));
  clearSvg(svg);
  const defs = el('defs');
  for (const [id, col] of [['mint', C.mint], ['warm', C.warm], ['ink', C.ink]]) {
    const m = el('marker', { id: `head-${id}`, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' });
    m.append(el('path', { d: 'M0,0 L10,5 L0,10 z', fill: col })); defs.append(m);
  }
  svg.append(defs);
  for (const [key, [x0, y0], [x1, y1], bend] of MAP_ARROWS) {
    const r = R[key], len = Math.hypot(x1 - x0, y1 - y0), cx = (x0 + x1) / 2 - bend * (y1 - y0) / len, cy = (y0 + y1) / 2 + bend * (x1 - x0) / len;
    const d = `M${x0},${y0} Q${cx},${cy} ${x1},${y1}`, fails = r.kind === 'fails', col = fails ? C.warm : r.kind === 'direct' ? C.mint : C.ink;
    const g = el('g', { class: 'rel', role: 'button', tabindex: 0, 'data-rel': key, 'aria-pressed': key === selected ? 'true' : 'false',
      'aria-label': `${MODE_LABEL[r.from]} to ${MODE_LABEL[r.to]}: ${fails ? 'fails, show counterexample' : r.kind === 'direct' ? 'theorem, show proof idea' : 'holds by composition'}` });
    g.append(el('path', { d, class: 'hit', fill: 'none', stroke: 'transparent', 'stroke-width': 16 }));
    g.append(el('path', { d, fill: 'none', stroke: col, 'stroke-width': r.kind === 'direct' ? 2.6 : 1.8, 'stroke-dasharray': fails ? '7 5' : r.kind === 'composite' ? '2 5' : 'none', 'marker-end': `url(#head-${fails ? 'warm' : r.kind === 'direct' ? 'mint' : 'ink'})` }));
    if (fails) { const mx = 0.25 * x0 + 0.5 * cx + 0.25 * x1, my = 0.25 * y0 + 0.5 * cy + 0.25 * y1; g.append(el('text', { x: mx, y: my + 5, 'text-anchor': 'middle', fill: C.warm, 'font-size': 15 * fs(), 'font-weight': 700, 'paint-order': 'stroke', stroke: C.bg, 'stroke-width': 4 }, '✗')); }
    g.addEventListener('click', () => selectRelation(key));
    g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectRelation(key); } });
    svg.append(g);
  }
  for (const m of MODES) {
    const [x, y] = NODES[m], w = NODE_W[m];
    svg.append(el('rect', { x: x - w / 2, y: y - NODE_H / 2, width: w, height: NODE_H, rx: 12, fill: C.bg, stroke: C.text, 'stroke-width': 1.4 }));
    svg.append(el('text', { x, y: y + 5, 'text-anchor': 'middle', fill: C.text, 'font-size': 15 * fs(), 'font-weight': 700 }, MODE_SHORT[m]));
  }
}
function buildMatrix() {
  const t = $('matrix'), R = Object.fromEntries(relations().map(r => [r.key, r]));
  const head = `<thead><tr><th scope="col">from \\ to</th>${MODES.map(m => `<th scope="col">${MODE_SHORT[m]}</th>`).join('')}</tr></thead>`;
  const rows = MODES.map(f => `<tr><th scope="row">${MODE_SHORT[f]}</th>${MODES.map(to => {
    if (f === to) return '<td class="diag">—</td>';
    const r = R[`${f}>${to}`], holds = r.kind !== 'fails', sym = r.kind === 'direct' ? '⇒' : r.kind === 'composite' ? '⇒ via P' : '✗';
    return `<td><button type="button" class="${holds ? 'holds' : 'fails'}" data-rel="${r.key}" aria-pressed="false" aria-label="${MODE_LABEL[f]} to ${MODE_LABEL[to]}: ${holds ? 'holds' : 'fails'}">${sym}</button></td>`;
  }).join('')}</tr>`).join('');
  t.insertAdjacentHTML('beforeend', head + `<tbody>${rows}</tbody>`);
  t.querySelectorAll('button[data-rel]').forEach(b => b.addEventListener('click', () => selectRelation(b.dataset.rel)));
}
function selectRelation(key) {
  selected = key;
  const r = relations().find(x => x.key === key), E = EXPLAIN[key];
  $('rel-title').textContent = E.title;
  const kind = $('rel-kind');
  kind.className = `detail-kind ${r.kind === 'fails' ? 'fails' : 'holds'}`;
  kind.textContent = r.kind === 'direct' ? 'THEOREM · PROOF IDEA' : r.kind === 'composite' ? 'HOLDS · BY COMPOSITION' : 'FAILS · COUNTEREXAMPLE';
  $('rel-body').replaceChildren(...E.body.map(t => { const p = document.createElement('p'); p.textContent = t; return p; }));
  const go = $('rel-go'); go.hidden = !E.go; go.dataset.go = E.go ? E.go.join(':') : '';
  document.querySelectorAll('[data-rel]').forEach(b => b.setAttribute('aria-pressed', b.dataset.rel === key ? 'true' : 'false'));
}
function openCounterexample() {
  const [section, preset] = $('rel-go').dataset.go.split(':');
  if (section === 'spike') applySpike(SPIKE_PRESETS[preset], document.querySelector(`[data-spike="${preset}"]`));
  if (section === 'bc') applyBC(BC_PRESETS[preset], document.querySelector(`[data-bc="${preset}"]`));
  $(section).scrollIntoView({ block: 'start' });
  $(section).querySelector('input,select').focus({ preventScroll: true });
}

// ---------------------------------------------------------------- 02 spike

function spikeParams() { return { a: round6(+$('a').value), b: round6(+$('b').value), nu: round6(+$('nu').value) }; }
function updateSpike() {
  const { a, b, nu } = spikeParams(), seed = readSeed('sseed', SPIKE_DEFAULT.seed), s = spikeExponentSign(a, b, nu), C = colors();
  $('a-value').textContent = a.toFixed(2); $('b-value').textContent = b.toFixed(2); $('nu-value').textContent = nu.toFixed(2);
  $('crit').textContent = fmt(b / a, 3); $('gap').textContent = minus(fmt(s === 0 ? 0 : a * nu - b, 3));
  $('mom-n').textContent = sci(spikeMoment(a, b, nu, SPIKE_N)); $('tail-n').textContent = sci(spikeTail(b, SPIKE_N));
  $('spike-status').textContent = s < 0
    ? `aν = ${fmt(a * nu, 2)} < b = ${fmt(b, 2)}: E|X_n|^ν = n^(${minus(fmt(a * nu - b, 2))}) → 0, so X_n → 0 in ν-th mean as well as almost surely and in probability. Raise ν above ν* = ${fmt(b / a, 3)} to break it.`
    : s === 0
      ? `aν = b = ${fmt(b, 2)}: E|X_n|^ν = 1 for every n, so X_n does not converge to 0 in ν-th mean. It still converges almost surely and in probability.`
      : `aν = ${fmt(a * nu, 2)} > b = ${fmt(b, 2)}: E|X_n|^ν = n^(${minus(fmt(a * nu - b, 2))}) → ∞. No convergence in ν-th mean, although X_n → 0 almost surely and in probability.`;

  // moments, log–log
  let svg = $('moment'); clearSvg(svg);
  const ns = logSpace(1, SPIKE_N, 200), mom = ns.map(n => (Math.max(1, n)) ** (a * nu - b)), tail = ns.map(n => n ** -b);
  const all = [...mom, ...tail], lo = 10 ** Math.floor(Math.log10(Math.min(...all))), hi = 10 ** Math.ceil(Math.log10(Math.max(...all)) + 1e-9);
  let F = frame(svg, 1, SPIKE_N, lo, hi === lo ? lo * 10 : hi, { logx: true, logy: true }), g = el('g');
  axes(g, F, 'n', '');
  F.body.append(el('polyline', { points: poly(ns.map((n, i) => [n, tail[i]]), F), fill: 'none', stroke: C.violet, 'stroke-width': 2, 'stroke-dasharray': '6 4' }));
  F.body.append(el('polyline', { points: poly(ns.map((n, i) => [n, mom[i]]), F), fill: 'none', stroke: s < 0 ? C.mint : C.warm, 'stroke-width': 2.6 }));
  legend(g, F, [[s < 0 ? C.mint : C.warm, 'E|X_n|^ν', 86], [C.violet, '- - P(X_n ≠ 0)', 120]]);
  svg.append(F.defs, g, F.body);

  // sample paths
  svg = $('paths'); clearSvg(svg);
  const rand = createUniform(seed), rows = Array.from({ length: PATH_ROWS }, () => { const u = rand(); return { u, last: spikeLastNonzero(b, u) }; });
  F = frame(svg, 1, SPIKE_N, 0, PATH_ROWS, { logx: true, ml: 92 }); g = el('g');
  axes(g, F, 'n', '', { yTicks: [] });
  rows.forEach(({ u, last }, i) => {
    const y = F.py(PATH_ROWS - i - 0.5);
    g.append(el('text', { x: F.ml - 6, y: y + 4, 'text-anchor': 'end', fill: C.ink, 'font-size': 10.5 * fs() }, `U = ${u.toFixed(3)}`));
    if (last >= 1) {
      const end = Math.min(last, SPIKE_N);
      F.body.append(el('line', { x1: F.px(1), y1: y, x2: Math.max(F.px(end), F.px(1) + 3), y2: y, stroke: C.warm, 'stroke-width': 7, 'stroke-linecap': 'round' }));
      g.append(el('text', { x: Math.min(Math.max(F.px(end), F.px(1)) + 8, F.W - F.mr - 4), y: y + 4, 'text-anchor': last > 3000 ? 'end' : 'start', fill: C.text, 'font-size': 10.5 * fs(), 'paint-order': 'stroke', stroke: C.bg, 'stroke-width': 3 }, last > SPIKE_N ? `last n = ${last} (off chart)` : `last n = ${last}`));
    } else g.append(el('text', { x: F.px(1) + 6, y: y + 4, fill: C.faint, 'font-size': 10.5 * fs() }, 'X_n = 0 for all n'));
  });
  legend(g, F, [[C.warm, 'X_n(ω) ≠ 0', 100]]);
  svg.append(F.defs, g, F.body);
}
function applySpike(p, btn) {
  for (const k of ['a', 'b', 'nu']) $(k).value = p[k];
  press('[data-spike]', btn); updateSpike();
}

// ---------------------------------------------------------------- 03 Borel–Cantelli

let lastBseed = BC_DEFAULT.seed;
function updateBC() {
  const mode = $('bmode').value, alpha = round6(+$('alpha').value), c = round6(+$('c').value), N = +$('horizon').value, M = N / 4, C = colors();
  const seed = readSeed('bseed', BC_DEFAULT.seed); lastBseed = seed;
  $('alpha-value').textContent = alpha.toFixed(2); $('c-value').textContent = c.toFixed(2);
  const sim = simulateBC({ c, alpha, N, rows: BC_ROWS, seed, mode });
  const counts = sim.map(r => r.events.length), hits = sim.filter(r => r.events.some(n => n >= M)).length / BC_ROWS;
  const exact = bcWindowProbability(c, alpha, M, N, mode), half = Z99 * Math.sqrt(exact * (1 - exact) / BC_ROWS);
  const tail = bcTailSum(c, alpha, M), summable = bcSummable(c, alpha);
  $('psum').textContent = fmt(bcPartialSum(c, alpha, N), 3);
  $('tail').textContent = summable ? `between ${sci(tail.lo)} and ${sci(tail.hi)}` : '∞ (α ≤ 1)';
  $('bcverdict').textContent = summable ? 'Σ < ∞: BC(i), finitely many A_n' : mode === 'independent' ? 'Σ = ∞, independent: BC(ii), A_n i.o.' : 'Σ = ∞ but dependent: BC(ii) does not apply';
  $('avgcount').textContent = fmt(counts.reduce((s, k) => s + k, 0) / BC_ROWS, 3);
  $('maxcount').textContent = String(Math.max(...counts));
  $('win-exact').textContent = fmt(exact, 4); $('win-sim').textContent = fmt(hits, 3);
  $('win-band').textContent = `[${fmt(Math.max(0, exact - half), 3)}, ${fmt(Math.min(1, exact + half), 3)}]`;
  const inBand = Math.abs(hits - exact) <= half + 1e-12;
  $('bc-status').textContent = (summable
    ? `α = ${alpha.toFixed(2)} > 1, so Σ p_n < ∞. By BC(i) only finitely many A_n occur, with probability 1, and X_n → 0 almost surely. The window M ≤ n ≤ N is hit with probability ${fmt(exact, 4)}, which tends to 0 as M grows.`
    : mode === 'independent'
      ? `α = ${alpha.toFixed(2)} ≤ 1 and the events are independent, so BC(ii) applies: A_n occurs infinitely often with probability 1, and X_n has no almost-sure limit, although P(A_n) → 0 gives convergence to 0 in probability and in every mean. Even the late window M ≤ n ≤ N is hit with probability ${fmt(exact, 4)}, and that tends to 1 as N grows.`
      : `α = ${alpha.toFixed(2)} ≤ 1, so Σ p_n = ∞, but the nested events are not independent. Each ω with U > 0 sees exactly the events A_1, …, A_K with K finite, so X_n → 0 almost surely. The window is hit only when U < p_M = ${fmt(exact, 4)}.`)
    + (inBand ? ' The simulated fraction lies inside the 99% band.' : ' The simulated fraction lies outside the 99% band; at the 1% level this happens for about one seed in a hundred.');

  // raster
  let svg = $('raster'); clearSvg(svg);
  let F = frame(svg, 1, N, 0, BC_SHOW, { logx: true, ml: 40 }), g = el('g');
  axes(g, F, 'n', 'ω', { yTicks: [[BC_SHOW, '1'], [0, String(BC_SHOW)]] });
  F.body.append(el('rect', { x: F.px(M), y: F.mt, width: F.px(N) - F.px(M), height: F.H - F.mt - F.mb, fill: C.violet, 'fill-opacity': 0.12 }));
  sim.slice(0, BC_SHOW).forEach((r, i) => {
    const y = F.py(BC_SHOW - i - 0.5), path = r.events.map(n => `M${F.px(n).toFixed(1)},${(y - 3).toFixed(1)}v6`).join('');
    if (path) F.body.append(el('path', { d: path, stroke: C.warm, 'stroke-width': 1.6 }));
  });
  legend(g, F, [[C.warm, '| A_n occurs', 92], [C.violet, 'window M ≤ n ≤ N', 140]]);
  svg.append(F.defs, g, F.body);

  // running counts
  svg = $('sums'); clearSvg(svg);
  const occ = new Float64Array(N + 1); for (const r of sim) for (const n of r.events) occ[n]++;
  const cumP = new Float64Array(N + 1), cumS = new Float64Array(N + 1);
  for (let n = 1; n <= N; n++) { cumP[n] = cumP[n - 1] + c * n ** -alpha; cumS[n] = cumS[n - 1] + occ[n] / BC_ROWS; }
  const top = Math.max(cumP[N], cumS[N]) * 1.08 || 1;
  F = frame(svg, 1, N, 0, top, { logx: true }); g = el('g');
  axes(g, F, 'n', 'events up to n');
  const grid = [...new Set(logSpace(1, N, 160).map(Math.round))];
  F.body.append(el('polyline', { points: poly(grid.map(n => [n, cumP[n]]), F), fill: 'none', stroke: C.mint, 'stroke-width': 2.4 }));
  for (const n of [...new Set(logSpace(1, N, 28).map(Math.round))]) F.body.append(el('circle', { cx: F.px(n), cy: F.py(cumS[n]), r: 3, fill: C.warm }));
  legend(g, F, [[C.mint, 'Σ_{k≤n} p_k', 100], [C.warm, '● average count', 120]]);
  svg.append(F.defs, g, F.body);
}
function applyBC(p, btn) {
  $('bmode').value = p.mode; $('alpha').value = p.alpha; $('c').value = p.c;
  press('[data-bc]', btn); updateBC();
}

// ---------------------------------------------------------------- 04 reflection

let lastRseed = 5;
function updateReflect() {
  const name = $('law').value, L = SYMMETRIC_LAWS[name], eps = round6(+$('eps').value), seed = readSeed('rseed', 5), C = colors();
  lastRseed = seed;
  $('eps-value').textContent = eps.toFixed(2);
  const [x0, x1] = L.range, xs = Array.from({ length: 601 }, (_, i) => x0 + (x1 - x0) * i / 600);
  const diff = Math.max(...xs.map(x => Math.abs(L.cdf(x) - (1 - L.cdf(-x)))));
  const exact = reflectGap(name, eps), sim = simulateReflect(name, eps, REFLECT_COUNT, seed), half = Z99 * Math.sqrt(exact * (1 - exact) / REFLECT_COUNT);
  $('cdfdiff').textContent = sci(diff); $('gap-exact').textContent = fmt(exact, 4); $('gap-sim').textContent = fmt(sim, 4);
  $('gap-band').textContent = `[${fmt(Math.max(0, exact - half), 4)}, ${fmt(Math.min(1, exact + half), 4)}]`;
  $('ref-status').textContent = exact > 0
    ? `The laws agree for every n, yet P(|X_n − X| > ${eps.toFixed(2)}) = P(|X| > ${(eps / 2).toFixed(3)}) = ${fmt(exact, 4)} for every n, so it cannot tend to 0.`
    : `At ε = ${eps.toFixed(2)} the gap probability is 0 because |X| < 1; take a smaller ε. Convergence in probability needs P(|X_n − X| > ε) → 0 for every ε > 0, and it fails for every ε < 2.`;

  let svg = $('rcdf'); clearSvg(svg);
  let F = frame(svg, x0, x1, 0, 1), g = el('g');
  axes(g, F, 'x', 'CDF');
  F.body.append(el('polyline', { points: poly(xs.map(x => [x, L.cdf(x)]), F), fill: 'none', stroke: C.mint, 'stroke-width': 3 }));
  F.body.append(el('polyline', { points: poly(xs.map(x => [x, 1 - L.cdf(-x)]), F), fill: 'none', stroke: C.warm, 'stroke-width': 2, 'stroke-dasharray': '7 5' }));
  legend(g, F, [[C.mint, 'F_X', 50], [C.warm, '- - F_{X_n}, X_n = −X', 160]]);
  svg.append(F.defs, g, F.body);

  svg = $('rgap'); clearSvg(svg);
  F = frame(svg, 0, 3, 0, 1); g = el('g');
  axes(g, F, 'ε', 'P(|X_n − X| > ε)');
  const es = Array.from({ length: 301 }, (_, i) => 0.0001 + 3 * i / 300);
  F.body.append(el('polyline', { points: poly(es.map(e => [e, reflectGap(name, e)]), F), fill: 'none', stroke: C.mint, 'stroke-width': 2.6 }));
  F.body.append(el('circle', { cx: F.px(eps), cy: F.py(sim), r: 7, fill: 'none', stroke: C.warm, 'stroke-width': 2.4 }));
  legend(g, F, [[C.mint, 'exact, every n', 110], [C.warm, '○ simulated', 90]]);
  svg.append(F.defs, g, F.body);
}

// ---------------------------------------------------------------- 05 continuity points

function updateJump() {
  const dir = +$('dir').value, c = round6(+$('cpt').value), n = +$('nidx').value, J = jumpValues(dir, n), Cc = colors();
  $('cpt-value').textContent = c.toFixed(2); $('nidx-value').textContent = String(n);
  $('jl').textContent = String(J.less); $('jle').textContent = String(J.lessEq);
  $('jlim-l').textContent = String(J.limitLess); $('jlim-le').textContent = String(J.limitLessEq);
  $('jok-l').textContent = J.less === J.limitLess ? 'yes' : 'no'; $('jok-le').textContent = J.lessEq === J.limitLessEq ? 'yes' : 'no';
  $('jump-status').textContent = dir > 0
    ? 'From above: P(X_n < c) = 0 = P(c < c), so the course’s F happens to converge at c, but P(X_n ≤ c) = 0 never reaches P(c ≤ c) = 1. c is a jump of the limit, so the definition does not ask for convergence there.'
    : 'From below: P(X_n < c) = 1 for every n, while P(c < c) = 0, so the course’s F does not converge at c, although P(X_n ≤ c) = 1 = P(c ≤ c) does. c is a jump of the limit, so the definition does not ask for convergence there.';

  const svg = $('jump'); clearSvg(svg);
  const W = narrow() ? 440 : 880; svg.setAttribute('viewBox', `0 0 ${W} 400`);
  const xn = c + dir / n, lo = c - 1.25, hi = c + 1.25, F = frame(svg, lo, hi, -0.08, 1.12, { W }), g = el('g');
  axes(g, F, 'x', 'P(· < x)', { yTicks: [[0, '0'], [1, '1']] });
  F.body.append(el('line', { x1: F.px(c), y1: F.mt, x2: F.px(c), y2: F.H - F.mb, stroke: Cc.faint, 'stroke-width': 1, 'stroke-dasharray': '3 4' }));
  const step = (at, color, dash, width) => {
    const s = dash ? { 'stroke-dasharray': dash } : {};
    F.body.append(el('line', { x1: F.px(lo), y1: F.py(0), x2: F.px(at), y2: F.py(0), stroke: color, 'stroke-width': width, ...s }));
    F.body.append(el('line', { x1: F.px(at), y1: F.py(1), x2: F.px(hi), y2: F.py(1), stroke: color, 'stroke-width': width, ...s }));
    F.body.append(el('circle', { cx: F.px(at), cy: F.py(0), r: 5, fill: color }));
    F.body.append(el('circle', { cx: F.px(at), cy: F.py(1), r: 5, fill: Cc.bg, stroke: color, 'stroke-width': 2 }));
  };
  if (xn >= lo && xn <= hi) step(xn, Cc.warm, null, 3);
  step(c, Cc.mint, '7 5', 2);
  g.append(el('text', { x: F.px(c), y: F.H - F.mb + 30, 'text-anchor': 'middle', fill: Cc.text, 'font-size': 11 * fs() }, 'c'));
  legend(g, F, [[Cc.warm, `F_{X_n}, X_n = c ${dir > 0 ? '+' : '−'} 1/${n}`, 190], [Cc.mint, '- - limit F_X, X = c', 160]]);
  svg.append(F.defs, g, F.body);
}

// ---------------------------------------------------------------- 07 practice

const KEYS = ['as', 'mean', 'prob', 'dist'];
let problemSeed = 1, problem = null, hintsShown = 0;
const HINTS = [
  'Start with convergence in probability. If it fails, almost-sure convergence and convergence in ν-th mean fail too, because each of them implies it.',
  'For ν-th mean, compute E|X_n − limit|^ν exactly. For almost sure, ask whether each ω eventually stays at the limit; for independent events, Borel–Cantelli decides it.',
  'Convergence in distribution compares only laws. It holds whenever convergence in probability does, and can hold without it.',
];
const yes = b => (b ? 'Yes' : 'No');
export function problemText(p) {
  switch (p.kind) {
    case 'spike': return `U is uniform on [0, 1) and X_n = n^${p.a} · 1{U < n^(−${p.b})}. Limit: 0. Take ν = ${p.nu}.`;
    case 'bc': return `X_n = 1(A_n) for independent events with P(A_n) = ${p.c}·n^(−${p.alpha}). Limit: 0. Take ν = ${p.nu}.`;
    case 'nested': return `U is uniform on [0, 1) and X_n = 1{U < ${p.c}·n^(−${p.alpha})}. Limit: 0. Take ν = ${p.nu}.`;
    default: return `X has the law “${SYMMETRIC_LAWS[p.law].label}” and X_n = −X for every n. Limit: X. Take ν = ${p.nu}.`;
  }
}
export function solutionText(p) {
  const A = p.answers;
  switch (p.kind) {
    case 'spike': {
      const e = round6(p.a * p.nu - p.b);
      return [`Almost surely: ${yes(A.as)}. For U > 0, X_n = 0 once n^(−${p.b}) ≤ U, so every path is eventually 0.`,
        `ν-th mean: ${yes(A.mean)}. E|X_n|^${p.nu} = n^(${p.a}·${p.nu} − ${p.b}) = n^(${minus(e)}), which ${e < 0 ? '→ 0' : e === 0 ? 'equals 1 for every n' : '→ ∞'}.`,
        `In probability: ${yes(A.prob)}. P(X_n ≠ 0) = n^(−${p.b}) → 0.`, `In distribution: ${yes(A.dist)}, implied by convergence in probability.`];
    }
    case 'bc': return [
      A.as ? `Almost surely: Yes. α = ${p.alpha} > 1, so Σ P(A_n) < ∞ and BC(i) gives finitely many A_n with probability 1.`
        : `Almost surely: No. α = ${p.alpha} ≤ 1, so Σ P(A_n) = ∞; the events are independent, so BC(ii) gives X_n = 1 infinitely often, while X_n = 0 infinitely often too.`,
      `ν-th mean: Yes. E|X_n|^${p.nu} = P(A_n) = ${p.c}·n^(−${p.alpha}) → 0.`, `In probability: Yes. P(|X_n| > ε) ≤ P(A_n) → 0.`, 'In distribution: Yes, implied by convergence in probability.'];
    case 'nested': return [
      `Almost surely: Yes. A fixed U > 0 lies below ${p.c}·n^(−${p.alpha}) for only finitely many n${p.alpha <= 1 ? ', even though Σ P(A_n) = ∞: the events are nested, not independent, so BC(ii) does not apply' : ''}.`,
      `ν-th mean: Yes. E|X_n|^${p.nu} = P(U < ${p.c}·n^(−${p.alpha})) → 0.`, 'In probability: Yes.', 'In distribution: Yes.'];
    default: return [
      'Almost surely: No. X_n − X = −2X, which is not 0 unless X = 0, an event of probability 0.',
      `ν-th mean: No. E|X_n − X|^${p.nu} = 2^${p.nu}·E|X|^${p.nu}, a positive constant.`,
      'In probability: No. P(|X_n − X| > ε) = P(|X| > ε/2) is the same for every n and positive for small ε.',
      'In distribution: Yes. X is symmetric, so every X_n = −X has the law of X.'];
  }
}
function showProblem() {
  problem = practiceProblem(problemSeed);
  $('practice-id').textContent = `#${problemSeed}`; $('practice-text').textContent = problemText(problem);
  for (const k of KEYS) { $(`ans-${k}`).value = ''; $(`ans-${k}`).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-hints').replaceChildren(); $('practice-solution').hidden = true; hintsShown = 0;
}

// ---------------------------------------------------------------- wiring

function init() {
  buildMatrix(); drawMap();
  $('rel-go').addEventListener('click', openCounterexample);

  for (const id of ['a', 'b', 'nu']) $(id).addEventListener('input', () => { press('[data-spike]'); updateSpike(); });
  $('sseed').addEventListener('input', updateSpike);
  $('spike-resample').addEventListener('click', () => { $('sseed').value = (readSeed('sseed', SPIKE_DEFAULT.seed) + 1) % 4294967296; updateSpike(); });
  $('spike-reset').addEventListener('click', () => { $('sseed').value = SPIKE_DEFAULT.seed; applySpike(SPIKE_DEFAULT, document.querySelector('[data-spike="qm"]')); });
  document.querySelectorAll('[data-spike]').forEach(b => { b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => applySpike(SPIKE_PRESETS[b.dataset.spike], b)); });

  for (const id of ['alpha', 'c']) $(id).addEventListener('input', () => { press('[data-bc]'); updateBC(); });
  for (const id of ['bmode', 'horizon']) $(id).addEventListener('change', () => { press('[data-bc]'); updateBC(); });
  $('bseed').addEventListener('input', updateBC);
  $('bc-resample').addEventListener('click', () => { $('bseed').value = (lastBseed + 1) % 4294967296; updateBC(); });
  $('bc-reset').addEventListener('click', () => { $('bseed').value = BC_DEFAULT.seed; $('horizon').value = BC_DEFAULT.horizon; applyBC(BC_DEFAULT, document.querySelector('[data-bc="div"]')); });
  document.querySelectorAll('[data-bc]').forEach(b => { b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => applyBC(BC_PRESETS[b.dataset.bc], b)); });

  $('law').addEventListener('change', updateReflect); $('eps').addEventListener('input', updateReflect); $('rseed').addEventListener('input', updateReflect);
  $('r-resample').addEventListener('click', () => { $('rseed').value = (lastRseed + 1) % 4294967296; updateReflect(); });

  $('dir').addEventListener('change', updateJump); $('cpt').addEventListener('input', updateJump); $('nidx').addEventListener('input', updateJump);

  showProblem();
  $('practice-new').addEventListener('click', () => { problemSeed = (problemSeed + 1) % 4294967296; showProblem(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ok = KEYS.map(k => { const good = $(`ans-${k}`).value === (problem.answers[k] ? 'yes' : 'no'); $(`ans-${k}`).setAttribute('aria-invalid', good ? 'false' : 'true'); return good; });
    const right = ok.filter(Boolean).length;
    $('practice-feedback').textContent = right === 4 ? 'All four correct.' : `${right} of 4 correct.${hintsShown < HINTS.length ? ' Try a hint.' : ''}`;
  });
  $('practice-hint').addEventListener('click', () => {
    if (hintsShown < HINTS.length) { const li = document.createElement('li'); li.textContent = HINTS[hintsShown++]; $('practice-hints').append(li); }
    if (hintsShown >= HINTS.length) $('practice-feedback').textContent = 'All hints shown.';
  });
  $('practice-show').addEventListener('click', () => {
    const sol = $('practice-solution');
    sol.replaceChildren(...solutionText(problem).map(t => { const p = document.createElement('p'); p.textContent = t; return p; }));
    sol.hidden = false;
  });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(() => { drawMap(); updateSpike(); updateBC(); updateReflect(); updateJump(); }));

  if (typeof matchMedia === 'function') matchMedia(NARROW).addEventListener('change', () => { drawMap(); updateSpike(); updateBC(); updateReflect(); updateJump(); });
  updateSpike(); updateBC(); updateReflect(); updateJump();
}
if (typeof document !== 'undefined') init();
