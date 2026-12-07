// Controller for change-of-variables.html. All probability calculations live in transform-engine.js.
import {model1, cdfY, branchesAt, densityY, atoms, rangeY, densityIntegral, sample1, ksDistance, conservation,
  makeLaw2, makeTransform2, densityY2, cellImage, cellProbability, sample2, mappedGrid,
  derivationSteps, practiceProblem, problemText, solutionText, grade} from './transform-engine.js';
import {fitSize, thinTicks, onWidthChange} from './narrow-fit.js';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
function el(name, attrs = {}, text) {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text != null) e.textContent = text;
  return e;
}
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const colors = () => ({mint: css('--mint') || '#81dbcf', warm: css('--warm') || '#f2c18c', violet: css('--violet') || '#b9a2ff',
  muted: css('--muted') || '#9aa7b2', line: css('--line') || '#33404a', ink: css('--ink') || '#eef2f4', bg: css('--bg') || '#0d1418'});
const fmt = (v, d = 4) => (!Number.isFinite(v) ? (v > 0 ? '∞' : '—') : (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d));
const fmtAxis = v => { const a = Math.abs(v); return a >= 1000 || (a > 0 && a < 0.01) ? v.toExponential(0) : +v.toFixed(2) + ''; };

function niceTicks(lo, hi, count = 5) {
  const span = hi - lo; if (!(span > 0)) return [lo];
  const raw = span / count, mag = 10 ** Math.floor(Math.log10(raw)), norm = raw / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9 * span; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out;
}

function readSeed(input) {
  const s = input.value.trim(), v = Number(s);
  if (s === '' || !Number.isInteger(v) || v < 0 || v > 4294967295) throw new RangeError('Seed must be a whole number from 0 to 4294967295.');
  return v;
}

// ------------------------------------------------------------------ one dimension
const D1 = {law: 'normal', transform: 'square', mu: 0, sigma: 1, ua: -1, ub: 2, rate: 1, alpha: 2, beta: 0, probe: 0.3, count: '10000', seed: '10'};
const PRESETS = {
  standard: {law: 'normal', mu: 0, sigma: 1, transform: 'square', probe: 0.3},
  decreasing: {law: 'normal', mu: 0, sigma: 1, transform: 'affine', alpha: -1.5, beta: 0.3, probe: 0.45},
  lognormal: {law: 'normal', mu: 0, sigma: 0.5, transform: 'exp', probe: 0.25},
  cube: {law: 'normal', mu: 0, sigma: 1, transform: 'cube', probe: 0.48},
  phase: {law: 'uniform', ua: -Math.PI, ub: Math.PI, transform: 'sine', probe: 0.7},
  many: {law: 'normal', mu: 0, sigma: 4, transform: 'sine', probe: 0.6},
  relu: {law: 'normal', mu: 0.5, sigma: 0.7, transform: 'relu', probe: 0.3},
  floor: {law: 'exponential', rate: 0.6, transform: 'floor', probe: 0.3},
};
const LOADS = {ex1: ['standard', null], ex2: [null, 'standard2'], ex3: ['relu', null], ex4: [null, 'polar']};
const sliderIds = ['mu', 'sigma', 'rate', 'alpha', 'beta', 'probe'];
let sampleSeedOffset = 0;
const cache1 = {key: null};
let probeOverride = null; // exact y for a worked example; cleared when the slider moves

function setControls(values) {
  for (const [k, v] of Object.entries(values)) {
    const node = $(k); if (!node) continue;
    node.value = k === 'ua' || k === 'ub' ? String(+v.toFixed(6)) : String(v);
  }
}

function lawSpec() {
  const kind = $('law').value;
  if (kind === 'normal') return {kind, mu: Number($('mu').value), sigma: Number($('sigma').value)};
  if (kind === 'uniform') {
    const a = Number($('ua').value), b = Number($('ub').value);
    if ($('ua').value.trim() === '' || $('ub').value.trim() === '' || !Number.isFinite(a) || !Number.isFinite(b)) throw new RangeError('Enter numbers for both ends of the uniform law.');
    if (Math.abs(a) > 10 || Math.abs(b) > 10) throw new RangeError('Keep the uniform ends within ±10.');
    if (!(b > a)) throw new RangeError('The uniform law needs a < b.');
    return {kind, a, b};
  }
  return {kind, rate: Number($('rate').value)};
}
function transformSpec() {
  const kind = $('transform').value;
  return kind === 'affine' ? {kind, a: Number($('alpha').value), b: Number($('beta').value)} : {kind};
}

/** Exact quantile of Y by bisection on the exact CDF (smallest y with F(y) ≥ p). */
function quantile(m, p) {
  let [lo, hi] = rangeY(m);
  if (cdfY(m, lo) >= p) return lo;
  for (let i = 0; i < 200 && hi - lo > 1e-12 * Math.max(1, Math.abs(lo) + Math.abs(hi)); i++) {
    const mid = (lo + hi) / 2; if (cdfY(m, mid) >= p) hi = mid; else lo = mid;
  }
  return hi;
}

function xWindow(law) {
  if (law.kind === 'normal') return [law.mu - 4 * law.sigma, law.mu + 4 * law.sigma];
  if (law.kind === 'uniform') { const pad = 0.12 * (law.b - law.a); return [law.a - pad, law.b + pad]; }
  return [-0.4 / law.rate, 5 / law.rate];
}
function yWindow(m) {
  let lo = quantile(m, 0.002), hi = quantile(m, 0.998);
  const [rlo, rhi] = rangeY(m); lo = Math.max(lo, rlo); hi = Math.min(hi, rhi);
  if (!(hi - lo > 1e-9)) { lo -= 1; hi += 1; }
  const pad = 0.06 * (hi - lo); return [lo - pad, hi + pad];
}

/** The drawing size of a figure designed at W×H. On narrow screens it is drawn at its on-screen width w (one SVG unit
 *  per pixel) and height h(w); elsewhere at the design size. Sets the viewBox; n is true when drawn narrow. */
function sizeOf(svg, W, H, h = null) {
  const [w, fh] = fitSize(svg, W, H), n = w !== W, out = {w, h: n && h ? h(w) : fh, n};
  svg.setAttribute('viewBox', `0 0 ${out.w} ${out.h}`); return out;
}
function frame(svg, box, xr, yr, labels, c, n = false) {
  // n (narrow): every grid line is drawn but tick labels are thinned to fit (keeping 0), and the x tick row and
  // x-axis title sit a little lower so they clear the bottom y tick label.
  const {L, R, T, B} = box;
  const sx = v => L + (v - xr[0]) / (xr[1] - xr[0]) * (R - L), sy = v => B - (v - yr[0]) / (yr[1] - yr[0]) * (B - T);
  const xt = niceTicks(xr[0], xr[1]), yt = niceTicks(yr[0], yr[1]);
  const xl = n ? new Set(thinTicks(xt, sx, Math.max(...xt.map(v => fmtAxis(v).length)) * 6.6 + 10)) : null, yl = n ? new Set(thinTicks(yt, sy, 15)) : null;
  for (const v of xt) {
    svg.append(el('line', {x1: sx(v), y1: T, x2: sx(v), y2: B, stroke: c.line, 'stroke-width': 1}));
    if (!n || xl.has(v)) svg.append(el('text', {x: sx(v), y: B + (n ? 18 : 15), 'text-anchor': 'middle', fill: c.muted, 'font-size': 11}, fmtAxis(v)));
  }
  for (const v of yt) {
    svg.append(el('line', {x1: L, y1: sy(v), x2: R, y2: sy(v), stroke: c.line, 'stroke-width': 1}));
    if (!n || yl.has(v)) svg.append(el('text', {x: L - 5, y: sy(v) + 4, 'text-anchor': 'end', fill: c.muted, 'font-size': 11}, fmtAxis(v)));
  }
  svg.append(el('rect', {x: L, y: T, width: R - L, height: B - T, fill: 'none', stroke: c.muted, 'stroke-width': 1}));
  if (labels[0]) svg.append(el('text', {x: (L + R) / 2, y: B + (n ? 35 : 31), 'text-anchor': 'middle', fill: c.ink, 'font-size': 12}, labels[0]));
  // A one- or two-character y title is set upright on narrow screens: turned on its side, its box is too short to read.
  if (labels[1] && n && labels[1].length <= 2) svg.append(el('text', {x: 4, y: (T + B) / 2 + 4, 'text-anchor': 'start', fill: c.ink, 'font-size': 12}, labels[1]));
  else if (labels[1]) svg.append(el('text', {x: 12, y: (T + B) / 2, 'text-anchor': 'middle', fill: c.ink, 'font-size': 12, transform: `rotate(-90 12 ${(T + B) / 2})`}, labels[1]));
  return {sx, sy};
}
let clipId = 0;
function clipped(svg, box) {
  const id = `cv-clip-${++clipId}`, cp = el('clipPath', {id});
  cp.append(el('rect', {x: box.L, y: box.T, width: box.R - box.L, height: box.B - box.T}));
  const defs = el('defs'); defs.append(cp); svg.append(defs);
  const g = el('g', {'clip-path': `url(#${id})`}); svg.append(g); return g;
}
/** Remove the drawing but keep the SVG's accessible <title> and <desc>. */
function clear(svg) { for (const node of [...svg.childNodes]) if (!(node.nodeName === 'title' || node.nodeName === 'desc')) node.remove(); }
const pathOf = pts => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');

function update1() {
  const status = $('status'); status.textContent = ''; status.classList.remove('error');
  for (const id of sliderIds) { const o = $(`${id}-value`); if (o && id !== 'probe') o.textContent = Number($(id).value).toFixed(2); }
  for (const node of document.querySelectorAll('[data-law]')) node.hidden = node.dataset.law !== $('law').value;
  for (const node of document.querySelectorAll('[data-map]')) node.hidden = node.dataset.map !== $('transform').value;
  let m, seed, key;
  try {
    const ls = lawSpec(), ts = transformSpec();
    seed = readSeed($('seed'));
    key = JSON.stringify([ls, ts, $('count').value, seed, sampleSeedOffset]);
    m = cache1.key === key ? cache1.m : model1(ls, ts);
  } catch (err) {
    status.textContent = err.message; status.classList.add('error');
    for (const id of ['nbranch', 'dens', 'edens', 'atoms', 'py', 'px', 'total', 'ks']) $(id).textContent = '—';
    return null;
  }
  const n = Number($('count').value), c = colors();
  if (cache1.key !== key) {
    const ys = sample1(m, n, (seed + sampleSeedOffset) >>> 0);
    Object.assign(cache1, {key, m, ys, ks: ksDistance(m, ys), yr: yWindow(m), integral: densityIntegral(m), atoms: atoms(m)});
  }
  const {ys, ks, yr} = cache1, xr = xWindow(m.law);
  const y = probeOverride ?? yr[0] + Number($('probe').value) * (yr[1] - yr[0]), dy = 0.02 * (yr[1] - yr[0]);
  $('probe-value').textContent = fmt(y, 3);
  const br = branchesAt(m, y), fy = densityY(m, y), at = cache1.atoms, cons = conservation(m, y, dy);
  const atomMass = at.reduce((s, a) => s + a.p, 0), integral = cache1.integral;
  let inB = 0, atomInB = false;
  for (const a of at) if (a.y > y && a.y <= y + dy) atomInB = true;
  for (const v of ys) if (v > y && v <= y + dy && !at.some(a => a.y === v)) inB++;
  $('nbranch').textContent = String(br.length);
  $('dens').textContent = fmt(fy);
  $('edens').textContent = fmt(inB / (n * dy));
  $('atoms').textContent = at.length ? `${fmt(atomMass)} (${at.length})` : 'none';
  $('py').textContent = fmt(cons.pY);
  $('px').textContent = `${fmt(cons.pX)} (${cons.preimages.length})`;
  $('total').textContent = fmt(integral + atomMass, 6);
  $('ks').textContent = fmt(ks);

  const notes = [];
  if (m.T.kind === 'affine' && m.T.a === 0) notes.push('α = 0 makes f constant: Y = β with probability 1, and there is no density at all.');
  else if (atomInB) notes.push('The slice B contains a point mass, so P(Y ∈ B) does not shrink to f_Y(y)·Δy.');
  else if (br.length === 0 && !at.length) notes.push('No inverse branch reaches this y: it lies outside the transformed support, so f_Y(y) = 0.');
  if (br.some(b => b.dinv > 50)) notes.push('|g′(y)| is very large here: the density is close to a singularity but stays integrable.');
  if (br.length > 4) notes.push(`${br.length} branches contribute; each carries a thin slice of probability.`);
  status.textContent = notes.join(' ');

  drawMap(m, xr, yr, y, dy, br, cons, c);
  drawDensity(m, ys, yr, y, dy, at, c);
  drawCdf(m, ys, yr, at, c);
  $('map-d').textContent = `${m.T.label}. Target slice from ${fmt(y, 3)} to ${fmt(y + dy, 3)} has ${cons.preimages.length} preimage interval(s), total probability ${fmt(cons.pX)}.`;
  $('dens-d').textContent = `Exact density of Y at the slice is ${fmt(fy)}; ${at.length} point mass(es) with total probability ${fmt(atomMass)}.`;
  $('cdf-d').textContent = `Exact and empirical CDFs; Kolmogorov–Smirnov distance ${fmt(ks)}.`;
  return {m, y, dy};
}

function drawMap(m, xr, yr, y, dy, br, cons, c) {
  const svg = $('map-plot'); clear(svg);
  const S = sizeOf(svg, 440, 400), box = {L: 96, R: S.w - 10, T: 14, B: 296};
  const {sx, sy} = frame(svg, box, xr, yr, ['', ''], c, S.n);
  svg.append(el('text', {x: S.n ? S.w / 2 : (box.L + box.R) / 2, y: 392, 'text-anchor': 'middle', fill: c.ink, 'font-size': 12}, 'x  (density of X below the axis)'));
  svg.append(el('text', {x: 10, y: 160, 'text-anchor': 'middle', fill: c.ink, 'font-size': 12, transform: 'rotate(-90 10 160)'}, 'y  (density of Y at left)'));
  const g = clipped(svg, box);
  // target band and preimage bands
  g.append(el('rect', {x: box.L, y: sy(y + dy), width: box.R - box.L, height: Math.max(2, sy(y) - sy(y + dy)), fill: c.warm, opacity: 0.28}));
  for (const p of cons.preimages) {
    const x0 = sx(Math.max(p.lo, xr[0])), x1 = sx(Math.min(p.hi, xr[1]));
    if (x1 < box.L || x0 > box.R) continue;
    g.append(el('rect', {x: x0, y: box.T, width: Math.max(2, x1 - x0), height: box.B - box.T, fill: p.kind === 'const' ? c.violet : c.mint, opacity: 0.25}));
  }
  // the curve, broken at jumps
  const N = 700, span = yr[1] - yr[0];
  let seg = [], prev = null, d = '';
  for (let i = 0; i <= N; i++) {
    const x = xr[0] + (xr[1] - xr[0]) * i / N, v = m.T.f(x);
    if (prev != null && (Math.abs(v - prev) > 0.25 * span || !Number.isFinite(v))) { d += pathOf(seg); seg = []; }
    if (Number.isFinite(v)) seg.push([sx(x), sy(Math.max(yr[0] - span, Math.min(yr[1] + span, v)))]);
    prev = v;
  }
  d += pathOf(seg);
  g.append(el('path', {d, fill: 'none', stroke: c.ink, 'stroke-width': 2.2}));
  for (const b of br) if (b.x >= xr[0] && b.x <= xr[1]) g.append(el('circle', {cx: sx(b.x), cy: sy(y), r: 4, fill: c.mint, stroke: c.bg, 'stroke-width': 1.2}));
  // density of X under the axis
  const baseX = 378, hX = 52, pts = [];
  let pmax = 0; for (let i = 0; i <= 300; i++) pmax = Math.max(pmax, m.law.pdf(xr[0] + (xr[1] - xr[0]) * i / 300));
  for (let i = 0; i <= 300; i++) { const x = xr[0] + (xr[1] - xr[0]) * i / 300; pts.push([sx(x), baseX - hX * m.law.pdf(x) / pmax]); }
  for (const p of cons.preimages) {
    const x0 = sx(Math.max(p.lo, xr[0])), x1 = sx(Math.min(p.hi, xr[1]));
    if (x1 >= box.L && x0 <= box.R) svg.append(el('rect', {x: x0, y: baseX - hX, width: Math.max(2, x1 - x0), height: hX, fill: p.kind === 'const' ? c.violet : c.mint, opacity: 0.3}));
  }
  svg.append(el('path', {d: pathOf(pts), fill: 'none', stroke: c.mint, 'stroke-width': 1.8}));
  svg.append(el('line', {x1: box.L, y1: baseX, x2: box.R, y2: baseX, stroke: c.muted}));
  // density of Y at the left, growing leftwards from x = 62
  const baseY = 62, wY = 50, vals = [];
  for (let i = 0; i <= 300; i++) { const v = yr[0] + (yr[1] - yr[0]) * i / 300; vals.push([v, densityY(m, v)]); }
  const sorted = vals.map(v => v[1]).filter(Number.isFinite).sort((a, b) => a - b), cap = sorted[Math.floor(0.97 * (sorted.length - 1))] * 1.3 || 1;
  svg.append(el('rect', {x: baseY - wY, y: sy(y + dy), width: wY, height: Math.max(2, sy(y) - sy(y + dy)), fill: c.warm, opacity: 0.3}));
  svg.append(el('path', {d: pathOf(vals.map(([v, f]) => [baseY - wY * Math.min(1, f / cap), sy(v)])), fill: 'none', stroke: c.warm, 'stroke-width': 1.8}));
  svg.append(el('line', {x1: baseY, y1: box.T, x2: baseY, y2: box.B, stroke: c.muted}));
  for (const a of atoms(m)) if (a.y >= yr[0] && a.y <= yr[1]) {
    svg.append(el('line', {x1: baseY, y1: sy(a.y), x2: baseY - wY, y2: sy(a.y), stroke: c.violet, 'stroke-width': 3}));
  }
}

function drawDensity(m, ys, yr, y, dy, at, c) {
  const svg = $('dens-plot'); clear(svg);
  const S = sizeOf(svg, 440, 400), box = {L: 58, R: S.w - 12, T: 14, B: 352}, bins = 60, w = (yr[1] - yr[0]) / bins, counts = new Array(bins).fill(0), n = ys.length;
  const atomSet = new Set(at.map(a => a.y));
  for (const v of ys) { if (atomSet.has(v)) continue; const k = Math.floor((v - yr[0]) / w); if (k >= 0 && k < bins) counts[k]++; }
  const heights = counts.map(k => k / (n * w));
  const curve = []; for (let i = 0; i <= 400; i++) { const v = yr[0] + (yr[1] - yr[0]) * i / 400; curve.push([v, densityY(m, v)]); }
  const fin = curve.map(p => p[1]).filter(Number.isFinite).sort((a, b) => a - b);
  let top = Math.max(Math.max(...heights), fin[Math.floor(0.97 * (fin.length - 1))] ?? 0) * 1.25;
  if (!(top > 0)) top = 1;
  const {sx, sy} = frame(svg, box, yr, [0, top], ['y', 'density'], c, S.n);
  const g = clipped(svg, box);
  g.append(el('rect', {x: sx(y), y: box.T, width: Math.max(2, sx(y + dy) - sx(y)), height: box.B - box.T, fill: c.warm, opacity: 0.2}));
  heights.forEach((h, i) => { if (h > 0) g.append(el('rect', {x: sx(yr[0] + i * w) + 0.5, y: sy(h), width: Math.max(0.5, sx(yr[0] + (i + 1) * w) - sx(yr[0] + i * w) - 1), height: box.B - sy(h), fill: c.mint, opacity: 0.38})); });
  const segs = []; let seg = [];
  for (const [v, f] of curve) { if (f > 0 || (seg.length && f === 0)) seg.push([sx(v), sy(Math.min(f, top * 1.5))]); else if (seg.length) { segs.push(seg); seg = []; } }
  if (seg.length) segs.push(seg);
  g.append(el('path', {d: segs.map(pathOf).join(''), fill: 'none', stroke: c.warm, 'stroke-width': 2.2}));
  // Narrow screens: a point-mass label that would run into an earlier one moves down a row until it is clear.
  const placed = [], rowOf = (x, y, t) => { if (!S.n) return y; const w = 0.62 * 13 * t.length + 4; let yy = y; while (placed.some(b => x < b.x + b.w && b.x < x + w && Math.abs(b.y - yy) < 19)) yy += 19; placed.push({x, y: yy, w}); return yy; };
  at.filter(a => a.y >= yr[0] && a.y <= yr[1]).slice(0, 40).forEach(a => {
    const x = sx(a.y), yTop = box.B - (box.B - box.T) * Math.min(0.92, 0.15 + a.p);
    g.append(el('line', {x1: x, y1: box.B, x2: x, y2: yTop, stroke: c.violet, 'stroke-width': 3}));
    g.append(el('path', {d: `M${x - 6},${yTop + 9}L${x},${yTop}L${x + 6},${yTop + 9}`, fill: 'none', stroke: c.violet, 'stroke-width': 3}));
    if (at.length <= 8 || a.p > 0.05) g.append(el('text', {x: x + 7, y: rowOf(x + 7, yTop + 4, `P = ${a.p.toFixed(3)}`), fill: c.violet, 'font-size': 13, 'font-weight': 700, stroke: c.bg, 'stroke-width': 3, 'paint-order': 'stroke'}, `P = ${a.p.toFixed(3)}`));
  });
}

function drawCdf(m, ys, yr, at, c) {
  const svg = $('cdf-plot'); clear(svg);
  const S = sizeOf(svg, 440, 400), box = {L: 58, R: S.w - 12, T: 14, B: 352};
  const {sx, sy} = frame(svg, box, yr, [0, 1.02], ['y', 'P(Y ≤ y)'], c, S.n);
  const g = clipped(svg, box);
  const sorted = Float64Array.from(ys).sort(), n = sorted.length;
  const ecdf = v => { let lo = 0, hi = n; while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid] <= v) lo = mid + 1; else hi = mid; } return lo / n; };
  const grid = []; for (let i = 0; i <= 500; i++) grid.push(yr[0] + (yr[1] - yr[0]) * i / 500);
  for (const a of at) if (a.y > yr[0] && a.y < yr[1]) grid.push(a.y - 1e-9 * Math.max(1, Math.abs(a.y)), a.y);
  grid.sort((a, b) => a - b);
  g.append(el('path', {d: pathOf(grid.map(v => [sx(v), sy(ecdf(v))])), fill: 'none', stroke: c.mint, 'stroke-width': 2, 'stroke-dasharray': '6 4'}));
  g.append(el('path', {d: pathOf(grid.map(v => [sx(v), sy(cdfY(m, v))])), fill: 'none', stroke: c.warm, 'stroke-width': 2.2}));
}

// ------------------------------------------------------------------ two dimensions
const D2 = {law2: 'normal2', map2: 'linear', a11: 2, a12: 1, a21: 0.5, a22: 1, cellx: 0.4, celly: 0.2, cellw: 0.3};
const PRESETS2 = {
  standard2: {law2: 'normal2', map2: 'linear', a11: 2, a12: 1, a21: 0.5, a22: 1, cellx: 0.4, celly: 0.2, cellw: 0.3},
  singular: {law2: 'normal2', map2: 'linear', a11: 1, a12: 2, a21: 0.5, a22: 1, cellx: 0.4, celly: 0.2, cellw: 0.3},
  polar: {law2: 'normal2', map2: 'polar', cellx: 0.6, celly: 0.4, cellw: 0.3},
  fold: {law2: 'square2', map2: 'fold', cellx: 0.3, celly: -0.2, cellw: 0.3},
};

/** Narrow screens: a square plot box in a w-wide figure, with room for the tick labels and axis titles. */
const planeBox = w => ({L: 62, R: w - 12, T: 12, B: 12 + (w - 74)}), planeH = w => w - 74 + 12 + 44;
function update2() {
  const status = $('status2'); status.textContent = ''; status.classList.remove('error');
  for (const id of ['cellx', 'celly', 'cellw']) $(`${id}-value`).textContent = Number($(id).value).toFixed(2);
  for (const node of document.querySelectorAll('[data-map2]')) node.hidden = node.dataset.map2 !== $('map2').value;
  let law, T;
  try {
    law = makeLaw2($('law2').value);
    const A = [[$('a11'), $('a12')], [$('a21'), $('a22')]].map(r => r.map(i => { const s = i.value.trim(), v = Number(s); if (s === '' || !Number.isFinite(v)) throw new RangeError('Enter a number in every entry of A.'); return v; }));
    T = makeTransform2({kind: $('map2').value, A});
  } catch (err) {
    status.textContent = err.message; status.classList.add('error');
    for (const id of ['jac', 'ratio', 'pcell', 'fcell', 'nb2', 'd2', 'd2b', 'ed2']) $(id).textContent = '—';
    return;
  }
  const c = colors(), w = Number($('cellw').value), x0 = Number($('cellx').value), y0 = Number($('celly').value);
  const centre = [x0 + w / 2, y0 + w / 2], fc = T.f(centre), jac = T.detJf(centre);
  const img = cellImage(T, [x0, y0], w, 32), pc = cellProbability(law, [x0, y0], w);
  const pts = sample2(law.kind, 60000, 620); // estimates use all of them; plots show the first 2500
  let inCell = 0; for (const p of pts) if (p[0] >= x0 && p[0] <= x0 + w && p[1] >= y0 && p[1] <= y0 + w) inCell++;
  const mapped = pts.map(T.f);
  // y-plane window: central 98% of the mapped samples plus the cell image, equal scales
  const q = (arr, p) => arr[Math.floor(p * (arr.length - 1))];
  const u = mapped.map(p => p[0]).sort((a, b) => a - b), v = mapped.map(p => p[1]).sort((a, b) => a - b);
  let ux = [q(u, 0.01), q(u, 0.99)], vy = [q(v, 0.01), q(v, 0.99)];
  for (const p of img.polygon) { ux = [Math.min(ux[0], p[0]), Math.max(ux[1], p[0])]; vy = [Math.min(vy[0], p[1]), Math.max(vy[1], p[1])]; }
  const half = 0.55 * Math.max(ux[1] - ux[0], vy[1] - vy[0], 1e-6), cu = (ux[0] + ux[1]) / 2, cv = (vy[0] + vy[1]) / 2;
  const yBox = [[cu - half, cu + half], [cv - half, cv + half]];
  const h = (2 * half) / 25;
  let near = 0; for (const p of mapped) if (Math.abs(p[0] - fc[0]) <= h / 2 && Math.abs(p[1] - fc[1]) <= h / 2) near++;
  const branches = T.branches(fc), dens = densityY2(law, T, fc);
  $('jac').textContent = fmt(jac);
  const folds = T.kind === 'fold' && x0 < 0 && x0 + w > 0, splits = T.kind === 'polar' && x0 < 0 && y0 < 0 && y0 + w > 0;
  $('ratio').textContent = folds ? 'n/a (image folds)' : splits ? 'n/a (image splits)' : fmt(img.area / (w * w));
  $('pcell').textContent = fmt(pc);
  $('fcell').textContent = fmt(inCell / pts.length);
  $('nb2').textContent = T.singular ? 'a whole line' : String(branches.length);
  $('d2').textContent = dens == null ? 'none (singular)' : fmt(dens);
  $('d2b').textContent = T.singular ? '∞ (det = 0)' : fmt(law.pdf(centre) / Math.abs(jac));
  $('ed2').textContent = T.singular ? 'grows without bound' : fmt(near / (pts.length * h * h));
  const notes = [];
  if (T.singular) notes.push('det A = 0: every Y lies on one line, so Y has no joint density. The cell’s image has zero area yet still carries probability P(X ∈ cell).');
  if (T.kind === 'fold' && x0 < 0 && x0 + w > 0) notes.push('The cell straddles x₁ = 0, where det J_f = 0: its image folds over itself, and the area ratio no longer matches |det J_f|.');
  if (T.kind === 'fold' && !(x0 < 0 && x0 + w > 0)) notes.push('Two cells, mirror images in x₁, land on the same image: f_Y adds both branches.');
  if (T.kind === 'polar' && x0 < 0 && x0 + w > 0 && y0 < 0 && y0 + w > 0) notes.push('The cell contains the origin, where the polar map is singular (det J_f = 1/r → ∞).');
  if (splits) notes.push('The cell crosses the cut θ = ±π, so its image splits into two pieces.');
  if (pc === 0) notes.push('The cell lies outside the support of X: it carries no probability.');
  status.textContent = notes.join(' ');

  const xBox = law.kind === 'square2' ? [[-1.4, 1.4], [-1.4, 1.4]] : [[-3.4, 3.4], [-3.4, 3.4]];
  const gridBox = law.kind === 'square2' ? [[-1, 1], [-1, 1]] : [[-3, 3], [-3, 3]];
  const shown = pts.slice(0, 2500);
  // x-plane
  {
    const svg = $('x-plane'); clear(svg);
    const S = sizeOf(svg, 440, 440, planeH), box = S.n ? planeBox(S.w) : {L: 50, R: 428, T: 12, B: 390};
    const {sx, sy} = frame(svg, box, xBox[0], xBox[1], ['x₁', 'x₂'], c, S.n);
    const g = clipped(svg, box);
    for (const line of mappedGrid({f: p => p}, gridBox, 9, 2)) g.append(el('path', {d: pathOf(line.map(p => [sx(p[0]), sy(p[1])])), fill: 'none', stroke: c.violet, 'stroke-width': 1, opacity: 0.55}));
    const dots = el('g', {'aria-hidden': 'true'}); for (const p of shown) dots.append(el('circle', {cx: sx(p[0]).toFixed(1), cy: sy(p[1]).toFixed(1), r: 1.5, fill: c.mint, opacity: 0.4})); g.append(dots);
    g.append(el('rect', {x: sx(x0), y: sy(y0 + w), width: sx(x0 + w) - sx(x0), height: sy(y0) - sy(y0 + w), fill: c.warm, 'fill-opacity': 0.3, stroke: c.warm, 'stroke-width': 2}));
    if (T.kind === 'fold') g.append(el('rect', {x: sx(-x0 - w), y: sy(y0 + w), width: sx(x0 + w) - sx(x0), height: sy(y0) - sy(y0 + w), fill: 'none', stroke: c.warm, 'stroke-width': 1.5, 'stroke-dasharray': '4 3'}));
  }
  // y-plane
  {
    const svg = $('y-plane'); clear(svg);
    const S = sizeOf(svg, 440, 440, planeH), box = S.n ? planeBox(S.w) : {L: 50, R: 428, T: 12, B: 390};
    const labels = T.kind === 'polar' ? ['r', 'θ'] : ['y₁', 'y₂'];
    const {sx, sy} = frame(svg, box, yBox[0], yBox[1], labels, c, S.n);
    const g = clipped(svg, box), jump = half;
    for (const line of mappedGrid(T, gridBox, 9, 80)) {
      let d = '', seg = [];
      for (let i = 0; i < line.length; i++) {
        if (i && Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]) > jump) { d += pathOf(seg); seg = []; }
        seg.push([sx(line[i][0]), sy(line[i][1])]);
      }
      d += pathOf(seg);
      g.append(el('path', {d, fill: 'none', stroke: c.violet, 'stroke-width': 1, opacity: 0.55}));
    }
    const dots = el('g', {'aria-hidden': 'true'}); for (const p of mapped.slice(0, 2500)) dots.append(el('circle', {cx: sx(p[0]).toFixed(1), cy: sy(p[1]).toFixed(1), r: 1.5, fill: c.mint, opacity: 0.4})); g.append(dots);
    let d = '', seg = [];
    img.polygon.forEach((p, i) => { if (i && Math.hypot(p[0] - img.polygon[i - 1][0], p[1] - img.polygon[i - 1][1]) > jump) { d += pathOf(seg); seg = []; } seg.push([sx(p[0]), sy(p[1])]); });
    d += pathOf(seg) + (seg.length === img.polygon.length ? 'Z' : '');
    g.append(el('path', {d, fill: c.warm, 'fill-opacity': 0.3, stroke: c.warm, 'stroke-width': 2}));
    g.append(el('circle', {cx: sx(fc[0]), cy: sy(fc[1]), r: 4, fill: c.warm, stroke: c.bg}));
  }
  $('xp-d').textContent = `Samples of X with the cell [${fmt(x0, 2)}, ${fmt(x0 + w, 2)}] × [${fmt(y0, 2)}, ${fmt(y0 + w, 2)}], probability ${fmt(pc)}.`;
  $('yp-d').textContent = `${T.label}. ${folds || splits ? 'The cell’s image folds or splits, so its area is not compared with the cell’s' : `Image of the cell has area ${fmt(img.area)}, ${fmt(img.area / (w * w))} times the cell's`}; det J_f at the centre is ${fmt(jac)}.`;
}

// ------------------------------------------------------------------ steps
let stepIndex = 0, lastModel = null;
function renderSteps() {
  const dots = $('step-dots');
  if (!lastModel) { $('step-title').textContent = 'Fix the inputs above to see the steps.'; $('step-formula').textContent = '—'; $('step-detail').textContent = ''; return; }
  const steps = derivationSteps(lastModel.m, lastModel.y, lastModel.dy);
  stepIndex = Math.min(stepIndex, steps.length - 1);
  if (dots.children.length !== steps.length) {
    dots.replaceChildren(...steps.map((_, i) => { const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.textContent = String(i + 1); b.setAttribute('aria-label', `Step ${i + 1}`); b.addEventListener('click', () => { stepIndex = i; renderSteps(); }); li.append(b); return li; }));
  }
  [...dots.querySelectorAll('button')].forEach((b, i) => (i === stepIndex ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
  const s = steps[stepIndex];
  $('step-count').textContent = `STEP ${stepIndex + 1} OF ${steps.length}`;
  $('step-title').textContent = s.title; $('step-formula').textContent = s.formula; $('step-detail').textContent = s.detail;
  $('step-prev').disabled = stepIndex === 0; $('step-next').disabled = stepIndex === steps.length - 1;
}

// ------------------------------------------------------------------ practice
let practiceSeed = 1, problem = null, hintCount = 0;
const HINTS = [
  'x(L − x) = y has two roots in [0, L] when 0 < y < L²/4: x± = (L ± √(L² − 4y))/2.',
  'Y ≤ y₀ exactly when X ≤ x₋ or X ≥ x₊, and F_X(x) = x²/L² on [0, L].',
  'Each branch contributes f_X(xᵢ)/|L − 2xᵢ|, and |L − 2x±| = √(L² − 4y₀).',
];
function newProblem() {
  problem = practiceProblem(practiceSeed); hintCount = 0;
  $('practice-id').textContent = `#${practiceSeed}`;
  $('practice-text').textContent = problemText(problem);
  for (const id of ['ans-cdf', 'ans-dens']) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-hints').replaceChildren(); $('practice-solution').hidden = true; $('practice-solution').replaceChildren();
}
function checkPractice(e) {
  e.preventDefault();
  const ids = ['ans-cdf', 'ans-dens'], ok = grade(problem.answers, ids.map(id => $(id).value));
  const results = ids.map((id, i) => [id, ok[i]]);
  for (const [id, ok] of results) $(id).setAttribute('aria-invalid', ok ? 'false' : 'true');
  const right = results.filter(r => r[1]).length;
  $('practice-feedback').textContent = right === 2 ? 'Both correct.' : `${right} of 2 correct. Fields marked invalid need another look.`;
}
function showSolution() {
  const sol = $('practice-solution');
  sol.replaceChildren(...solutionText(problem).map(t => { const p = document.createElement('p'); p.textContent = t; return p; }));
  sol.hidden = false;
}

// ------------------------------------------------------------------ wiring
function refresh1() { lastModel = update1(); renderSteps(); }
function setPressed(attr, name) { for (const b of document.querySelectorAll(`[${attr}]`)) b.setAttribute('aria-pressed', String(b.getAttribute(attr) === name)); }
function applyPreset(name) { probeOverride = null; setControls({...D1, ...PRESETS[name]}); setPressed('data-preset', name); stepIndex = 0; refresh1(); }
function applyPreset2(name) { setControls({...D2, ...PRESETS2[name]}); setPressed('data-preset2', name); update2(); }

for (const id of ['law', 'transform', 'mu', 'sigma', 'ua', 'ub', 'rate', 'alpha', 'beta', 'probe', 'count', 'seed']) {
  $(id).addEventListener('input', () => { if (id !== 'probe' && id !== 'seed' && id !== 'count') setPressed('data-preset', ''); if (id !== 'seed' && id !== 'count') probeOverride = null; refresh1(); });
}
for (const id of ['law2', 'map2', 'a11', 'a12', 'a21', 'a22', 'cellx', 'celly', 'cellw']) {
  $(id).addEventListener('input', () => { if (!id.startsWith('cell')) setPressed('data-preset2', ''); update2(); });
}
for (const b of document.querySelectorAll('[data-preset]')) b.addEventListener('click', () => applyPreset(b.dataset.preset));
for (const b of document.querySelectorAll('[data-preset2]')) b.addEventListener('click', () => applyPreset2(b.dataset.preset2));
for (const b of document.querySelectorAll('[data-load]')) b.addEventListener('click', () => {
  const [p1, p2] = LOADS[b.dataset.load];
  if (p1) { applyPreset(p1); if (b.dataset.load === 'ex1') { setProbeTo(1); } $('experiment').scrollIntoView({behavior: 'smooth'}); }
  if (p2) { applyPreset2(p2); $('plane').scrollIntoView({behavior: 'smooth'}); }
});
/** Put the probe slice at a given y value (worked example 1 uses y = 1). */
function setProbeTo(yValue) {
  const m = model1(lawSpec(), transformSpec()), yr = yWindow(m);
  $('probe').value = String(Math.min(1, Math.max(0, (yValue - yr[0]) / (yr[1] - yr[0]))));
  probeOverride = yValue;
  refresh1();
}
$('reset').addEventListener('click', () => { sampleSeedOffset = 0; probeOverride = null; setControls(D1); setPressed('data-preset', ''); stepIndex = 0; refresh1(); });
$('resample').addEventListener('click', () => { sampleSeedOffset = (sampleSeedOffset + 1) >>> 0; refresh1(); });
$('reset2').addEventListener('click', () => applyPreset2('standard2'));
$('step-prev').addEventListener('click', () => { stepIndex = Math.max(0, stepIndex - 1); renderSteps(); });
$('step-next').addEventListener('click', () => { stepIndex += 1; renderSteps(); });
$('practice-new').addEventListener('click', () => { practiceSeed += 1; newProblem(); });
$('practice-form').addEventListener('submit', checkPractice);
$('practice-hint').addEventListener('click', () => {
  if (hintCount >= HINTS.length) return;
  const li = document.createElement('li'); li.textContent = HINTS[hintCount++]; $('practice-hints').append(li);
});
$('practice-show').addEventListener('click', showSolution);
$('theme-toggle')?.addEventListener('click', () => requestAnimationFrame(() => { refresh1(); update2(); }));

onWidthChange(['map-plot', 'dens-plot', 'cdf-plot', 'x-plane', 'y-plane'].map($), () => { refresh1(); update2(); });
applyPreset('standard');
applyPreset2('standard2');
newProblem();
