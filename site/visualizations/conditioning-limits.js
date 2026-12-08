import {
  makeModel, admissible, stripComparison, rateTable, sample, stripSample, ksDistance, ksThreshold, KS_MIN_COUNT,
  reassembleDensity, reassembleCdf, posterior, makeSumModel, sampleSum, sumComparison,
  practiceProblem, problemText, solutionText, grade, PRACTICE_FIELDS,
} from './conditioning-engine.js';
import { fitSize, onWidthChange, thinTicks } from './narrow-fit.js';

export { practiceProblem, problemText, solutionText, grade, PRACTICE_FIELDS };

const $ = id => document.getElementById(id);
const DEFAULTS = { model: 'triangle', y: 0.5, eps: 0.1, rho: 0.6, count: 20000, seed: 44, x0: 0.4 };
const PRESETS = {
  tri: { model: 'triangle', y: 0.5, eps: 0.1, x0: 0.4 },
  triedge: { model: 'triangle', y: 1, eps: 0.1, x0: 0.4 },
  trivertex: { model: 'triangle', y: 0, eps: 0.1, x0: 0.4 },
  sum: { model: 'sum', y: 0.4, eps: 0.1, x0: 0.3 },
  gauss: { model: 'gauss', rho: 0.6, y: 0.8, eps: 0.2, x0: 1 },
  atom: { model: 'atom', y: 1, eps: 0.3, x0: 0.7 },
  outside: { model: 'triangle', y: 1.2, eps: 0.05, x0: 0.4 },
};
/** Starting point when the joint law is changed from the menu. */
const MODEL_PRESET = { triangle: 'tri', sum: 'sum', gauss: 'gauss', atom: 'atom' };
const SUM_PRESETS = { exp: { skind: 'exp', lambda: 1 }, gaussdep: { skind: 'gauss', crho: 0.5 }, gaussind: { skind: 'gauss', crho: 0 } };
/** Slider ranges [min, max, step] per model: y covers the support plus a margin, x0 the support of X. */
export const Y_RANGES = { triangle: [-0.2, 1.2, 0.01], sum: [-0.2, 1.2, 0.01], gauss: [-3.5, 3.5, 0.05], atom: [-0.5, 1.5, 0.01] };
export const X0_RANGES = { triangle: [0, 1, 0.01], sum: [0, 1, 0.01], gauss: [-3, 3, 0.05], atom: [0, 1, 0.01] };
const RATE_EPS = [0.5, 0.32, 0.2, 0.125, 0.08, 0.05, 0.032, 0.02, 0.0125, 0.008, 0.005];

const fmt = (n, d = 4) => (n == null || !Number.isFinite(n) ? '—' : (Math.abs(n) < 0.5 * 10 ** -d ? 0 : n).toFixed(d));
const sci = n => (n == null || !Number.isFinite(n) ? '—' : n === 0 ? '0' : Math.abs(n) >= 1e-3 ? fmt(n, 4) : n.toExponential(1));
const round6 = v => Math.round(v * 1e6) / 1e6;
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const NS = 'http://www.w3.org/2000/svg';
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clearSvg(svg) { svg.replaceChildren(...svg.querySelectorAll('title,desc')); }
function niceStep(range) { const raw = range / 4, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; }
const colors = () => ({ ink: css('--muted') || '#aab', grid: css('--line') || '#444', mint: css('--mint') || '#8be6d9', warm: css('--warm') || '#f2c18c', violet: css('--violet') || '#b6a5fa', bg: css('--bg') || '#0d141f', faint: css('--faint') || '#778' });

/** Plot frame. On narrow screens (narrow-fit.js) it is drawn at the SVG's on-screen width, one unit per pixel, with a
 *  wider left margin that keeps the rotated y title clear of the tick labels, and a top band with one legend row per
 *  legend item; otherwise at the design size W × H. */
function frame(svg, x0, x1, y0, y1, W0 = 440, H0 = 400, legendRows = 0, mlWide = 52) {
  const [fw] = fitSize(svg, W0, H0), narrow = fw < W0, W = fw, ml = narrow ? 60 : mlWide, mr = 14, mt = narrow ? 14 + 15 * legendRows : 34, mb = 44;
  const H = narrow ? Math.round(Math.max(W, mt + mb + 200)) : H0;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const px = x => ml + (x - x0) / (x1 - x0) * (W - ml - mr), py = y => mt + (y1 - y) / (y1 - y0) * (H - mt - mb);
  const clip = `clip-${svg.id}`, defs = el('defs'), cp = el('clipPath', { id: clip });
  cp.append(el('rect', { x: ml, y: mt, width: W - ml - mr, height: H - mt - mb })); defs.append(cp);
  return { W, H, ml, mr, mt, mb, px, py, x0, x1, y0, y1, narrow, defs, body: el('g', { 'clip-path': `url(#${clip})` }) };
}
/** Baseline offsets of the axis labels, in SVG units: x ticks below the x axis, y ticks below their tick, and the x
 *  title above the bottom edge. On wide screens the x ticks sit 21 below the axis, so the first x tick label clears the
 *  lowest y tick label at the corner, and the title sits 5 above the edge, clear of the tick row. */
export const axisOffsets = narrow => ({ xTick: narrow ? 16 : 21, yTick: 4, xTitle: narrow ? 8 : 5 });
/** Default ticks on [lo, hi] as [value, label] pairs. */
export const tickList = (lo, hi) => { const t = niceStep(hi - lo), out = []; for (let v = Math.ceil(lo / t) * t; v <= hi + 1e-9; v += t) out.push([v, +v.toFixed(3)]); return out; };
function axes(g, F, xl, yl, { xTicks, yTicks } = {}) {
  const { ink, grid } = colors(), off = axisOffsets(F.narrow), ticks = tickList;
  let xt = xTicks ?? ticks(F.x0, F.x1);
  // Narrow: drop x tick labels (keeping 0) until neighbours are a label width apart.
  if (F.narrow) xt = thinTicks(xt, F.px, Math.max(...xt.map(([, lab]) => String(lab).length), 1) * 7 + 8);
  for (const [v, lab] of xt) {
    g.append(el('line', { x1: F.px(v), y1: F.mt, x2: F.px(v), y2: F.H - F.mb, stroke: grid, 'stroke-width': Math.abs(v) < 1e-9 ? 1.6 : 0.8 }));
    g.append(el('text', { x: F.px(v), y: F.H - F.mb + off.xTick, 'text-anchor': 'middle', fill: ink, 'font-size': 11 }, lab));
  }
  for (const [v, lab] of yTicks ?? ticks(F.y0, F.y1)) {
    g.append(el('line', { x1: F.ml, y1: F.py(v), x2: F.W - F.mr, y2: F.py(v), stroke: grid, 'stroke-width': Math.abs(v) < 1e-9 ? 1.6 : 0.8 }));
    g.append(el('text', { x: F.ml - 6, y: F.py(v) + off.yTick, 'text-anchor': 'end', fill: ink, 'font-size': 11 }, lab));
  }
  g.append(el('text', { x: (F.ml + F.W - F.mr) / 2, y: F.H - off.xTitle, 'text-anchor': 'middle', fill: ink, 'font-size': 13 }, xl));
  const tx = F.narrow ? 10 : 14;
  // A one-character y title (one or two on narrow screens) is set upright: turned on its side, its box is too short to read.
  if (String(yl).length <= (F.narrow ? 2 : 1)) g.append(el('text', { x: 4, y: (F.mt + F.H - F.mb) / 2 + 4, 'text-anchor': 'start', fill: ink, 'font-size': 13 }, yl));
  else g.append(el('text', { x: tx, y: (F.mt + F.H - F.mb) / 2, 'text-anchor': 'middle', fill: ink, 'font-size': 13, transform: `rotate(-90 ${tx} ${(F.mt + F.H - F.mb) / 2})` }, yl));
}
const poly = (pts, F) => pts.filter(([, y]) => y != null && Number.isFinite(y)).map(([x, y]) => `${F.px(x).toFixed(2)},${F.py(y).toFixed(2)}`).join(' ');
function legend(g, F, items) {
  const { bg } = colors();
  if (F.narrow) { items.forEach(([color, text], i) => g.append(el('text', { x: 6, y: 14 + 15 * i, fill: color, 'font-size': 11, 'font-weight': 700, 'paint-order': 'stroke', stroke: bg, 'stroke-width': 3 }, text))); return; }
  let x = F.ml;
  for (const [color, text, w] of items) { g.append(el('text', { x, y: 20, fill: color, 'font-size': 11.5, 'font-weight': 700, 'paint-order': 'stroke', stroke: bg, 'stroke-width': 3 }, text)); x += w; }
}
function note(g, F, text) { const { ink } = colors(); g.append(el('text', { x: (F.ml + F.W - F.mr) / 2, y: (F.mt + F.H - F.mb) / 2, 'text-anchor': 'middle', fill: ink, 'font-size': 13 }, text)); }

function readSeed(id, fallback) {
  const raw = $(id).value.trim(), v = Number(raw);
  const ok = raw !== '' && Number.isInteger(v) && v >= 0 && v <= 4294967295;
  $(id).setAttribute('aria-invalid', ok ? 'false' : 'true');
  return ok ? v : fallback;
}

// ---------------------------------------------------------------- section 01

let lastSeed = DEFAULTS.seed, cache = { key: null, pts: null };
function draws(model, n, seed) {
  const key = `${model.kind}|${model.params.rho ?? ''}|${n}|${seed}`;
  if (cache.key !== key) cache = { key, pts: sample(model, n, seed) };
  return cache.pts;
}
function setRange(id, [min, max, step]) { const s = $(id); s.min = min; s.max = max; s.step = step; }

function drawScatter(svg, { model, R, pts, y }) {
  clearSvg(svg);
  const { mint, warm, faint, violet } = colors();
  const [x0, x1] = model.xRange, [ya, yb] = Y_RANGES[model.kind];
  const F = frame(svg, x0, x1, ya, yb, 440, 400, 3), g = el('g', { 'aria-hidden': 'true' });
  axes(g, F, 'x', 'y'); g.append(F.defs);
  const C = R.cell;
  if (C.b >= C.a) F.body.append(el('rect', { x: F.ml, y: F.py(Math.min(C.b, yb)), width: F.W - F.ml - F.mr, height: Math.max(1.5, F.py(Math.max(C.a, ya)) - F.py(Math.min(C.b, yb))), fill: violet, opacity: 0.18 }));
  const shown = pts.slice(0, 4000);
  for (const [x, t] of shown) { const inside = t >= C.a && t <= C.b; F.body.append(el('circle', { cx: F.px(x), cy: F.py(t), r: inside ? 2.2 : 1.6, fill: inside ? mint : faint, opacity: inside ? 0.8 : 0.3 })); }
  F.body.append(el('line', { x1: F.ml, x2: F.W - F.mr, y1: F.py(y), y2: F.py(y), stroke: warm, 'stroke-width': 2, 'stroke-dasharray': '6 4' }));
  g.append(F.body);
  legend(g, F, [[mint, '● in the cell', 104], [faint, '● outside', 86], [warm, '- - Y = y', 90]]);
  svg.append(g);
}

function drawCdf(svg, { model, R, xs }) {
  clearSvg(svg);
  const { ink, mint, warm, violet } = colors();
  const [x0, x1] = model.xRange, F = frame(svg, x0, x1, 0, 1, 440, 400, 3), g = el('g', { 'aria-hidden': 'true' });
  axes(g, F, 'x', 'conditional CDF at x'); g.append(F.defs);
  if (!R.defined) { g.append(F.body); note(g, F, 'P(Y ∈ C) = 0: no strip law'); svg.append(g); return; }
  if (xs.length) {
    const grid = R.curve.map(p => p.x);
    let j = 0; const emp = grid.map(x => { while (j < xs.length && xs[j] <= x) j++; return [x, j / xs.length]; });
    const steps = []; emp.forEach(([x, v], i) => { if (i) steps.push([x, emp[i - 1][1]]); steps.push([x, v]); });
    F.body.append(el('polyline', { points: poly(steps, F), fill: 'none', stroke: warm, 'stroke-width': 1.6, opacity: 0.9 }));
  }
  F.body.append(el('polyline', { points: poly(R.curve.map(p => [p.x, p.strip]), F), fill: 'none', stroke: mint, 'stroke-width': 2.8 }));
  if (R.limitDefined) {
    F.body.append(el('polyline', { points: poly(R.curve.map(p => [p.x, p.limit]), F), fill: 'none', stroke: violet, 'stroke-width': 2.4, 'stroke-dasharray': '8 5' }));
    F.body.append(el('line', { x1: F.px(R.argmax), x2: F.px(R.argmax), y1: F.py(0), y2: F.py(1), stroke: ink, 'stroke-width': 1, 'stroke-dasharray': '2 4' }));
  }
  g.append(F.body);
  legend(g, F, [[mint, '— strip law', 92], [violet, R.limitDefined ? '- - limit F_X|Y' : 'limit undefined', 122], [warm, '▁ empirical', 90]]);
  svg.append(g);
}

function drawRate(svg, { rt, eps, sup }) {
  clearSvg(svg);
  const { ink, mint, warm, violet } = colors();
  const lx0 = Math.log10(0.004), lx1 = Math.log10(0.6);
  const pos = rt.rows.filter(r => r.sup != null && r.sup > rt.floor);
  const g = el('g', { 'aria-hidden': 'true' });
  if (!pos.length) {
    const F = frame(svg, lx0, lx1, 0, 1); axes(g, F, 'log₁₀ ε', '', { yTicks: [] }); g.append(F.defs, F.body);
    note(g, F, rt.exact ? 'Distance is 0: strip law = limit' : 'No limit law at this y');
    svg.append(g); return;
  }
  const ly = pos.map(r => Math.log10(r.sup));
  let lo = Math.floor(Math.min(...ly) - 0.3), hi = Math.ceil(Math.max(...ly) + 0.3);
  const F = frame(svg, lx0, lx1, lo, hi, 440, 400, 3, 64);
  const pw = (a, b) => { const out = []; for (let k = Math.ceil(a); k <= Math.floor(b); k++) out.push([k, `10^${k}`]); return out; };
  axes(g, F, 'cell half-width ε (log scale)', 'sup-distance (log scale)', { xTicks: pw(lx0, lx1), yTicks: pw(lo, hi) });
  g.append(F.defs);
  const last = pos[pos.length - 1], ax = Math.log10(last.eps), ay = Math.log10(last.sup);
  for (const [slope, color] of [[1, warm], [2, violet]]) F.body.append(el('line', { x1: F.px(lx0), y1: F.py(ay + slope * (lx0 - ax)), x2: F.px(lx1), y2: F.py(ay + slope * (lx1 - ax)), stroke: color, 'stroke-width': 1.4, 'stroke-dasharray': '5 5' }));
  F.body.append(el('polyline', { points: poly(pos.map(r => [Math.log10(r.eps), Math.log10(r.sup)]), F), fill: 'none', stroke: mint, 'stroke-width': 2 }));
  for (const r of pos) F.body.append(el('circle', { cx: F.px(Math.log10(r.eps)), cy: F.py(Math.log10(r.sup)), r: 3.4, fill: mint }));
  if (sup != null && sup > rt.floor) F.body.append(el('circle', { cx: F.px(Math.log10(eps)), cy: F.py(Math.log10(sup)), r: 7, fill: 'none', stroke: ink, 'stroke-width': 2 }));
  g.append(F.body);
  legend(g, F, [[mint, '● sup-distance', 112], [warm, '- - slope 1', 86], [violet, '- - slope 2', 86]]);
  svg.append(g);
}

function update() {
  document.querySelectorAll('[data-for]').forEach(l => { l.hidden = l.dataset.for !== $('model').value; });
  const kind = $('model').value, y = round6(+$('y').value), eps = round6(+$('eps').value), rho = round6(+$('rho').value), n = +$('count').value;
  $('y-value').textContent = fmt(y, 2); $('eps-value').textContent = fmt(eps, 3); $('rho-value').textContent = fmt(rho, 2);
  lastSeed = readSeed('seed', lastSeed);
  const model = makeModel({ kind, rho });
  const R = stripComparison(model, y, eps), C = R.cell, A = admissible(model, y);
  const pts = draws(model, n, lastSeed), xs = R.defined ? stripSample(pts, C) : [];
  const rt = rateTable(model, y, RATE_EPS);
  $('cellinfo').textContent = C.b >= C.a ? `[${fmt(C.a, 3)}, ${fmt(C.b, 3)}]${C.oneSided ? ', one-sided' : ''}` : 'empty';
  $('mass').textContent = sci(C.mass);
  $('fy').textContent = A.ok ? (A.how === 'atom' ? `P = ${fmt(A.p, 2)}` : fmt(A.fY)) : (model.atoms ? 'P(Y = y) = 0' : 'f_Y(y) = 0');
  $('sup').textContent = R.limitDefined && R.defined ? sci(R.sup) : '—';
  $('order').textContent = rt.exact ? 'exact: 0' : rt.order == null ? '—' : fmt(rt.order, 2);
  const m = xs.length, ks = m ? ksDistance(xs, x => C.law.cdf(x)[0]) : null, thr = ksThreshold(m);
  $('m').textContent = String(m); $('ks').textContent = fmt(ks); $('ksthr').textContent = thr == null ? `need m ≥ ${KS_MIN_COUNT}` : fmt(thr);
  const v = $('verdict'), notes = [];
  if (!R.defined) { v.className = 'verdict dep'; v.textContent = 'P(Y ∈ C) = 0: the strip law is undefined.'; if (!A.ok) notes.push(A.reason); }
  else if (!R.limitDefined) { v.className = 'verdict und'; v.textContent = 'The strip law exists, but the conditional law at this y is not determined.'; notes.push(A.reason); if (model.kind === 'triangle' && y === 0) notes.push('Here the strip laws still converge as ε ↓ 0 (to a point mass at x = 0), but the density ratio cannot express that limit.'); }
  else if (A.how === 'atom') { v.className = 'verdict ind'; v.textContent = `Y = ${y} is an atom with P(Y = y) = ${A.p}: the elementary ratio applies and no limit is needed.`; notes.push('Every cell that holds this atom and no other gives exactly the same law; the distance is 0.'); }
  else {
    v.className = 'verdict ind';
    v.textContent = `sup |strip − limit| = ${sci(R.sup)} at x ≈ ${fmt(R.argmax, 3)}.`;
    if (rt.exact) notes.push('For small cells the strip law equals the limit exactly: f_XY is linear in y, so averaging over a symmetric cell returns the value at its midpoint. Large cells that reach the edge of the support are one-sided and do not cancel.');
    else if (rt.order != null) notes.push(`It shrinks like ε^${fmt(rt.order, 2)} as ε ↓ 0${rt.order < 1.5 ? ' (first order: the cell is one-sided, or the gap peaks at a kink of the density)' : ' (second order: a symmetric cell and a smooth density cancel the first-order term)'}.`);
  }
  if (C.oneSided && R.defined) notes.push('The cell is one-sided: it is cut by the edge of the support.');
  if (model.kind === 'gauss' && R.defined) notes.push(`Strip CDF step-halving estimate ${sci(R.quadErr)}; erf approximation ≤ 7.5e-8.`);
  if (thr != null) notes.push(ks <= thr ? `The ${m} draws in the cell are consistent with the strip law at the 5% level.` : `The KS distance of the ${m} draws exceeds the 5% threshold; for a correct model that happens about once in 20 seeds.`);
  else if (R.defined) notes.push(`Only ${m} draws fell in the cell: too few for the KS threshold. Widen ε or raise n.`);
  if ($('seed').getAttribute('aria-invalid') === 'true') notes.push(`Seed must be a whole number from 0 to 4294967295; still using ${lastSeed}.`);
  $('notes').textContent = notes.join(' ');
  drawScatter($('scatter'), { model, R, pts, y });
  drawCdf($('cdf'), { model, R, xs });
  drawRate($('rate'), { rt, eps, sup: R.limitDefined ? R.sup : null });
  $('scatter-d').textContent = `${Math.min(pts.length, 4000)} of ${pts.length} draws shown; ${m} lie in the cell [${fmt(C.a, 3)}, ${fmt(C.b, 3)}].`;
  $('cdf-d').textContent = R.defined ? (R.limitDefined ? `Strip and limit CDFs differ by at most ${sci(R.sup)}.` : 'Strip CDF shown; the limit law is not determined.') : 'No strip law: the cell has probability zero.';
  $('rate-d').textContent = rt.exact ? 'The distance is zero for every ε.' : rt.order == null ? 'No convergence rate: the limit is undefined.' : `Observed order ${fmt(rt.order, 2)}.`;
  updateTotal(model);
}

// ---------------------------------------------------------------- section 02

function updateTotal(model) {
  const x = round6(+$('x0').value);
  $('x0-value').textContent = fmt(x, 2);
  const [x0, x1] = model.xRange, xsGrid = Array.from({ length: 41 }, (_, i) => x0 + (x1 - x0) * i / 40);
  let errF = 0, errC = 0, est = 0;
  const dots = xsGrid.map(t => {
    const d = reassembleDensity(model, t), c = reassembleCdf(model, t);
    errF = Math.max(errF, Math.abs(d.value - model.fX(t))); errC = Math.max(errC, Math.abs(c.value - model.FX(t))); est = Math.max(est, d.estimate, c.estimate);
    return [t, d.value];
  });
  $('reerr').textContent = sci(errF); $('recdf').textContent = sci(errC); $('restep').textContent = sci(est);
  let post = null, msg = '';
  const [ya, yb] = model.atoms ? [-0.5, 1.5] : model.ySupport.map((v, i) => (Number.isFinite(v) ? v : model.yRange[i]));
  try { post = posterior(model, x, Array.from({ length: 241 }, (_, i) => ya + (yb - ya) * i / 240)); }
  catch (e) { if (!(e instanceof RangeError)) throw e; msg = e.message; }
  $('postint').textContent = post ? fmt(post.discrete ? post.pmf.reduce((s, p) => s + p.p, 0) : post.integral.value, 6) : '—';
  $('total-status').textContent = msg || (model.kind === 'gauss' ? `Posterior is N(ρx, 1 − ρ²) = N(${fmt(model.params.rho * x, 3)}, ${fmt(1 - model.params.rho ** 2, 3)}).` : model.kind === 'triangle' ? `Posterior is uniform on [x, 1] = [${fmt(x, 2)}, 1].` : model.kind === 'atom' ? 'Observing X decides Y exactly: Y = 1{X > ½}.' : 'Posterior (x + y)/(x + ½) is linear in y.');
  drawMarg($('marg'), model, dots);
  drawPost($('post'), model, post, [ya, yb]);
  $('marg-d').textContent = `Largest density reassembly error ${sci(errF)}.`;
  $('post-d').textContent = post ? `Posterior given X = ${fmt(x, 2)}.` : msg;
}
function drawMarg(svg, model, dots) {
  clearSvg(svg);
  const { ink, mint } = colors(), [x0, x1] = model.xRange;
  const line = Array.from({ length: 241 }, (_, i) => { const t = x0 + (x1 - x0) * i / 240; return [t, model.fX(t)]; });
  const top = Math.max(...line.map(p => p[1])) * 1.12;
  const F = frame(svg, x0, x1, 0, top, 440, 400, 2), g = el('g', { 'aria-hidden': 'true' });
  axes(g, F, 'x', 'density of X'); g.append(F.defs);
  F.body.append(el('polyline', { points: poly(line, F), fill: 'none', stroke: ink, 'stroke-width': 2.4 }));
  for (const [t, v] of dots) F.body.append(el('circle', { cx: F.px(t), cy: F.py(v), r: 3.6, fill: mint }));
  g.append(F.body); legend(g, F, [[ink, '— analytic f_X', 116], [mint, '● ∫ f_X|Y f_Y dt', 130]]); svg.append(g);
}
function drawPost(svg, model, post, [ya, yb]) {
  clearSvg(svg);
  const { mint, violet } = colors(), g = el('g', { 'aria-hidden': 'true' });
  if (!post) { const F = frame(svg, ya, yb, 0, 1); axes(g, F, 'y', 'posterior'); g.append(F.defs, F.body); note(g, F, 'f_X(x) = 0: no posterior'); svg.append(g); return; }
  if (post.discrete) {
    const F = frame(svg, -0.5, 1.5, 0, 1.1); axes(g, F, 'y', 'P(Y = y | X = x)', { xTicks: [[0, '0'], [1, '1']] }); g.append(F.defs);
    for (const { y, p } of post.pmf) F.body.append(el('rect', { x: F.px(y) - 18, y: F.py(p), width: 36, height: F.py(0) - F.py(p), fill: violet, opacity: 0.85 }));
    g.append(F.body); svg.append(g); return;
  }
  const top = Math.max(...post.curve.map(p => p.value), 0.1) * 1.12, F = frame(svg, ya, yb, 0, top);
  axes(g, F, 'y', 'f_Y|X(y | x)'); g.append(F.defs);
  F.body.append(el('polyline', { points: poly(post.curve.map(p => [p.y, p.value]), F), fill: 'none', stroke: mint, 'stroke-width': 2.6 }));
  g.append(F.body); svg.append(g);
}

// ---------------------------------------------------------------- section 03

let lastCseed = 7, ccache = { key: null, zs: null };
function updateConv() {
  const kind = $('skind').value, lambda = +$('lambda').value, rho = round6(+$('crho').value);
  document.querySelectorAll('[data-sum-for]').forEach(l => { l.hidden = l.dataset.sumFor !== kind; });
  $('lambda-value').textContent = fmt(lambda, 2); $('crho-value').textContent = fmt(rho, 2);
  lastCseed = readSeed('cseed', lastCseed);
  const sm = makeSumModel({ kind, lambda, rho }), cmp = sumComparison(sm, 161);
  const key = `${kind}|${lambda}|${rho}|${lastCseed}`;
  if (ccache.key !== key) ccache = { key, zs: sampleSum(sm, 20000, lastCseed).sort((a, b) => a - b) };
  const zs = ccache.zs, ks = ksDistance(zs, sm.trueCdf), thr = ksThreshold(zs.length);
  $('gapconv').textContent = sci(cmp.gapConv); $('gapcond').textContent = sci(cmp.gapCond); $('cks').textContent = fmt(ks); $('cksthr').textContent = fmt(thr);
  $('conv-status').textContent = (sm.independent
    ? `X ⫫ Y here, so f_X|Y(· | t) = f_X and both formulas give ${sm.trueLaw}.`
    : `X and Y are dependent (ρ = ${rho}). The convolution gives the N(0, 2) density, which is wrong; conditioning on Y gives ${sm.trueLaw}.`)
    + (ks <= thr ? ' The draws are consistent with the true law at the 5% level.' : ' The KS distance exceeds the 5% threshold; for a correct law that happens about once in 20 seeds.');
  drawConv($('conv'), sm, cmp, zs);
  $('conv-d').textContent = `Largest convolution gap ${sci(cmp.gapConv)}; conditioning gap ${sci(cmp.gapCond)}.`;
}
function drawConv(svg, sm, cmp, zs) {
  clearSvg(svg);
  const { ink, mint, warm, faint } = colors(), [z0, z1] = sm.zRange, bins = 60, w = (z1 - z0) / bins, counts = new Array(bins).fill(0);
  for (const z of zs) { const k = Math.floor((z - z0) / w); if (k >= 0 && k < bins) counts[k]++; }
  const hist = counts.map(c => c / (zs.length * w));
  const top = Math.max(...hist, ...cmp.curve.map(p => Math.max(p.true, p.conv))) * 1.1;
  const F = frame(svg, z0, z1, 0, top, 880, 400, 4), g = el('g', { 'aria-hidden': 'true' });
  axes(g, F, 'z', 'density of Z = X + Y'); g.append(F.defs);
  hist.forEach((h, k) => F.body.append(el('rect', { x: F.px(z0 + k * w) + 0.5, y: F.py(h), width: Math.max(0, F.px(z0 + (k + 1) * w) - F.px(z0 + k * w) - 1), height: F.py(0) - F.py(h), fill: faint, opacity: 0.35 })));
  F.body.append(el('polyline', { points: poly(cmp.curve.map(p => [p.z, p.true]), F), fill: 'none', stroke: ink, 'stroke-width': 2.6 }));
  F.body.append(el('polyline', { points: poly(cmp.curve.map(p => [p.z, p.conv]), F), fill: 'none', stroke: warm, 'stroke-width': 2.4, 'stroke-dasharray': '9 5' }));
  F.body.append(el('polyline', { points: poly(cmp.curve.map(p => [p.z, p.cond]), F), fill: 'none', stroke: mint, 'stroke-width': 2.6, 'stroke-dasharray': '2 5', 'stroke-linecap': 'round' }));
  g.append(F.body);
  legend(g, F, [[ink, `— true f_Z: ${sm.trueLaw}`, 250], [warm, '- - f_X * f_Y', 110], [mint, '· · conditioning on Y', 160], [faint, '▮ draws', 80]]);
  svg.append(g);
}

// ---------------------------------------------------------------- practice

const FIELD_IDS = PRACTICE_FIELDS.map(f => f.id);
let problemSeed = 1, problem = null, hintsShown = 0;
const HINTS = [
  '(a) The likelihood of each signal value s is the noise density at x − s. For uniform noise it is either 1/(2c) or 0.',
  '(a) Multiply each prior by its likelihood; the sum of these products is f_X(x) by total probability. Divide each product by that sum.',
  '(b) Condition on V = v: f_Z(z) = ∫ f_U(z − v) f_V(v) dv is 1/(ab) times the length of the set of v in [0, b] with z − a ≤ v ≤ z.',
];
function showProblem() {
  problem = practiceProblem(problemSeed);
  $('practice-id').textContent = `#${problemSeed}`;
  $('practice-text').textContent = problemText(problem);
  for (const id of FIELD_IDS) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-hints').replaceChildren(); $('practice-solution').hidden = true; hintsShown = 0;
}

// ---------------------------------------------------------------- wiring

function applyPreset(p) {
  if (p.model) { $('model').value = p.model; setRange('y', Y_RANGES[p.model]); setRange('x0', X0_RANGES[p.model]); }
  for (const k of ['y', 'eps', 'rho', 'x0']) if (p[k] != null) $(k).value = p[k];
  document.querySelectorAll('[data-preset]').forEach(b => b.setAttribute('aria-pressed', 'false'));
  update();
}
function init() {
  for (const id of ['y', 'eps', 'rho']) $(id).addEventListener('input', update);
  $('x0').addEventListener('input', () => updateTotal(makeModel({ kind: $('model').value, rho: round6(+$('rho').value) })));
  $('model').addEventListener('change', () => { const { model, ...rest } = PRESETS[MODEL_PRESET[$('model').value]]; applyPreset({ model: $('model').value, ...rest, eps: +$('eps').value }); });
  $('count').addEventListener('change', update);
  $('seed').addEventListener('input', update);
  $('resample').addEventListener('click', () => { $('seed').value = (lastSeed + 1) % 4294967296; update(); });
  $('reset').addEventListener('click', () => { $('seed').value = DEFAULTS.seed; $('count').value = DEFAULTS.count; applyPreset(DEFAULTS); });
  document.querySelectorAll('[data-preset]').forEach(b => { b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => { applyPreset(PRESETS[b.dataset.preset]); b.setAttribute('aria-pressed', 'true'); }); });

  for (const id of ['skind', 'lambda', 'crho', 'cseed']) $(id).addEventListener(id === 'skind' ? 'change' : 'input', updateConv);
  $('cresample').addEventListener('click', () => { $('cseed').value = (lastCseed + 1) % 4294967296; updateConv(); });
  document.querySelectorAll('[data-sum]').forEach(b => { b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => {
    const p = SUM_PRESETS[b.dataset.sum]; $('skind').value = p.skind; if (p.lambda != null) $('lambda').value = p.lambda; if (p.crho != null) $('crho').value = p.crho;
    document.querySelectorAll('[data-sum]').forEach(c => c.setAttribute('aria-pressed', 'false')); b.setAttribute('aria-pressed', 'true'); updateConv();
  }); });


  showProblem();
  $('practice-new').addEventListener('click', () => { problemSeed = (problemSeed + 1) % 4294967296; showProblem(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ok = grade(problem.answers, FIELD_IDS.map(id => $(id).value));
    FIELD_IDS.forEach((id, i) => $(id).setAttribute('aria-invalid', ok[i] ? 'false' : 'true'));
    const right = ok.filter(Boolean).length;
    $('practice-feedback').textContent = right === ok.length ? 'All correct.' : `${right} of ${ok.length} correct.${hintsShown < HINTS.length ? ' Try a hint.' : ''}`;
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
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(() => { update(); updateConv(); }));

  setRange('y', Y_RANGES[DEFAULTS.model]); setRange('x0', X0_RANGES[DEFAULTS.model]);
  update(); updateConv();
  onWidthChange(['scatter', 'cdf', 'rate', 'marg', 'post', 'conv'].map($), () => { update(); updateConv(); });
}
if (typeof document !== 'undefined') init();
