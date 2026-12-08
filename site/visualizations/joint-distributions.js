// Controller for the joint-distributions lesson. All mathematics lives in joint-engine.js.
import { LAWS, ATOMS, PMF, PAIRS, g, h, rectangle, regionExact, staircase, band, curveYpdf, lcg, practiceProblem, problemText, solutionText, grade } from './joint-engine.js';
import { fitSize, onWidthChange } from './narrow-fit.js';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
export const DEFAULTS = { ja: 0.6, jt: 0.3, ra1: 0.3, rb1: 0.7, ra2: 0.35, rb2: 0.8, gn: 6, sc: 0.5, cdelta: 0.05 };
export const SELECTS = { jlaw: 'logistic', glaw: 'quad', spair: 'quad' };

const minus = s => String(s).replace(/-/g, '−');
export const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const K = () => ({ ink: css('--muted') || '#aab', line: css('--line') || '#333', a: css('--jd1') || '#8be6d9', b: css('--jd2') || '#f2c18c', fg: css('--jd0') || '#eef3fb' });
const NARROW = '(max-width: 650px)';
const narrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;
const fs = () => (narrow() ? 1.45 : 1);
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clear(svg) { [...svg.childNodes].forEach(n => { if (n.nodeName !== 'title' && n.nodeName !== 'desc') n.remove(); }); }

/** Map a share s ∈ [0, 1] of a law's view to a coordinate. */
export const at = (law, s) => { const [lo, hi] = LAWS[law].view; return lo + (hi - lo) * s; };
/** A plot frame: data box [x0, x1] × [y0, y1] into the pixel box. */
/** On narrow screens the svg is redrawn at its on-screen width (fitSize): a square plot box with room for 11 px ticks,
 *  the y-axis title above the plot and the x-axis title below the ticks. Elsewhere the design box and viewBox stay. */
function place(svg, box, W, H) {
  const [w] = fitSize(svg, W, H);
  if (w === W) { svg.setAttribute('viewBox', `0 0 ${W} ${H}`); return box; }
  const l = 44, t = 26, pw = w - l - 12, ph = Math.round(pw * box.h / box.w);
  svg.setAttribute('viewBox', `0 0 ${w} ${t + ph + 46}`);
  return { l, t, w: pw, h: ph, narrow: true };
}
function frame(box, [x0, x1], [y0, y1]) { return { ...box, X: x => box.l + ((x - x0) / (x1 - x0)) * box.w, Y: y => box.t + box.h - ((y - y0) / (y1 - y0)) * box.h, x0, x1, y0, y1 }; }
function axes(g, P, c, { xl, yl, ticks = 4 }) {
  g.append(el('rect', { x: P.l, y: P.t, width: P.w, height: P.h, fill: 'none', stroke: c.line }));
  if (P.narrow) { axesNarrow(g, P, c, { xl, yl, ticks }); return; }
  for (let i = 0; i <= ticks; i++) {
    const x = P.x0 + ((P.x1 - P.x0) * i) / ticks, y = P.y0 + ((P.y1 - P.y0) * i) / ticks;
    g.append(el('text', { x: P.X(x), y: P.t + P.h + 20 * fs(), 'text-anchor': 'middle', 'font-size': 11 * fs(), fill: c.ink }, fmt(x, Math.abs(P.x1 - P.x0) > 3 ? 0 : 1)));
    g.append(el('text', { x: P.l - 6, y: P.Y(y) + 4, 'text-anchor': 'end', 'font-size': 11 * fs(), fill: c.ink }, fmt(y, Math.abs(P.y1 - P.y0) > 3 ? 0 : 1)));
  }
  if (xl) g.append(el('text', { x: P.l + P.w / 2, y: P.t + P.h + 40 * fs(), 'text-anchor': 'middle', 'font-size': 12 * fs(), fill: c.ink }, xl));
  // A one-letter y title is set upright: turned on its side, its box is too short to read.
  if (yl && yl.length === 1) g.append(el('text', { x: 4, y: P.t + P.h / 2 + 4, 'text-anchor': 'start', 'font-size': 12 * fs(), fill: c.ink }, yl));
  else if (yl) g.append(el('text', { x: 14, y: P.t + P.h / 2, 'text-anchor': 'middle', 'font-size': 12 * fs(), fill: c.ink, transform: `rotate(-90 14 ${P.t + P.h / 2})` }, yl));
}
/** Narrow axes: 11 px ticks (x ticks low enough to clear the bottom y tick), titles horizontal and off the tick rows. */
function axesNarrow(g, P, c, { xl, yl, ticks }) {
  for (let i = 0; i <= ticks; i++) {
    const x = P.x0 + ((P.x1 - P.x0) * i) / ticks, y = P.y0 + ((P.y1 - P.y0) * i) / ticks;
    g.append(el('text', { x: P.X(x), y: P.t + P.h + 20, 'text-anchor': 'middle', 'font-size': 11, fill: c.ink }, fmt(x, Math.abs(P.x1 - P.x0) > 3 ? 0 : 1)));
    g.append(el('text', { x: P.l - 6, y: P.Y(y) + 4, 'text-anchor': 'end', 'font-size': 11, fill: c.ink }, fmt(y, Math.abs(P.y1 - P.y0) > 3 ? 0 : 1)));
  }
  if (xl) g.append(el('text', { x: P.l + P.w / 2, y: P.t + P.h + 39, 'text-anchor': 'middle', 'font-size': 12, fill: c.ink }, xl));
  if (yl) g.append(el('text', { x: P.l, y: P.t - 10, 'text-anchor': 'start', 'font-size': 12, fill: c.ink }, yl));
}
const BOX = { l: 56, t: 14, w: 360, h: 340 };
const N = 40;
/** Shade a scalar field f over the frame; top is full shade. */
function shade(g, P, f, top, color) {
  const dx = (P.x1 - P.x0) / N, dy = (P.y1 - P.y0) / N;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const v = f(P.x0 + (i + 0.5) * dx, P.y0 + (j + 0.5) * dy); if (!(v > 1e-12)) continue;
    g.append(el('rect', { x: P.X(P.x0 + i * dx), y: P.Y(P.y0 + (j + 1) * dy), width: P.w / N + 0.4, height: P.h / N + 0.4, fill: color, 'fill-opacity': Math.min(1, 0.06 + (0.94 * v) / top) }));
  }
}
/** Draw the law itself: pdf shading, atoms, or the curve. */
function drawLaw(grp, P, law, c) {
  const L = LAWS[law];
  if (L.kind === 'pdf') { let top = 0; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) top = Math.max(top, L.pdf(P.x0 + ((i + 0.5) * (P.x1 - P.x0)) / N, P.y0 + ((j + 0.5) * (P.y1 - P.y0)) / N)); shade(grp, P, L.pdf, top, c.a); }
  else if (L.kind === 'pmf') PMF.forEach((row, i) => row.forEach((p, j) => grp.append(el('circle', { cx: P.X(ATOMS[i]), cy: P.Y(ATOMS[j]), r: 4 + 60 * p, fill: c.a, 'fill-opacity': 0.75 }))));
  else grp.append(el('path', { d: Array.from({ length: 201 }, (_, k) => `${k ? 'L' : 'M'}${P.X(k / 200).toFixed(1)},${P.Y(g(k / 200)).toFixed(1)}`).join(''), fill: 'none', stroke: c.a, 'stroke-width': 2.5 }));
}

// ---------------------------------------------------------------- 01 the joint CDF

export function cdfState(law, sa, st) { const L = LAWS[law], a = at(law, sa), t = at(law, st), F = L.F(a, t), FX = L.FX(a); return { a, t, F, FX, gap: FX - F }; }
let playing = 0;
function updateCdf() {
  const law = $('jlaw').value, S = cdfState(law, +$('ja').value, +$('jt').value), L = LAWS[law], c = K();
  $('ja-value').textContent = fmt(S.a, 2); $('jt-value').textContent = fmt(S.t, 2);
  $('c-point').textContent = `(${fmt(S.a, 2)}, ${fmt(S.t, 2)})`; $('c-F').textContent = fmt(S.F); $('c-FX').textContent = fmt(S.FX); $('c-gap').textContent = fmt(S.gap, 6);
  $('c-status').textContent = S.gap <= 1e-12 ? 'F(a₁, a₂) has reached the marginal F_X(a₁): every point of the law with X < a₁ already has Y < a₂.' : S.gap < 1e-3 ? 'F(a₁, a₂) is within 0.001 of F_X(a₁). This law has unbounded support, so the limit is approached but not reached.' : `F(a₁, a₂) is still ${fmt(S.gap, 4)} below F_X(a₁); raise a₂.`;
  const [lo, hi] = L.view, heat = $('jheat'); clear(heat); let gg = el('g', { 'aria-hidden': 'true' }); const P = frame(place(heat, BOX, 440, 420), [lo, hi], [lo, hi]);
  shade(gg, P, L.F, 1, c.a); axes(gg, P, c, { xl: 'a₁', yl: 'a₂' });
  gg.append(el('line', { x1: P.X(S.a), x2: P.X(S.a), y1: P.t, y2: P.t + P.h, stroke: c.fg, 'stroke-dasharray': '5 4' }));
  const ty = Math.min(S.t, hi); gg.append(el('circle', { cx: P.X(S.a), cy: P.Y(ty), r: 6, fill: c.b, stroke: c.fg }));
  if (S.t > hi) gg.append(el('text', { x: P.X(S.a) + 10, y: P.t + 14, 'font-size': P.narrow ? 12 : 12 * fs(), fill: c.fg }, `a₂ = ${fmt(S.t, 2)} ↑`));
  heat.append(gg);
  const lim = $('jlim'); clear(lim); gg = el('g', { 'aria-hidden': 'true' }); const top = lo + 2 * (hi - lo), Q = frame(place(lim, BOX, 440, 420), [lo, top], [0, 1]);
  axes(gg, Q, c, { xl: 'a₂', yl: 'F(a₁, a₂)' });
  gg.append(el('line', { x1: Q.l, x2: Q.l + Q.w, y1: Q.Y(S.FX), y2: Q.Y(S.FX), stroke: c.b, 'stroke-dasharray': '6 4' }));
  gg.append(el('path', { d: Array.from({ length: 301 }, (_, k) => { const t = lo + ((top - lo) * k) / 300; return `${k ? 'L' : 'M'}${Q.X(t).toFixed(1)},${Q.Y(L.F(S.a, t)).toFixed(1)}`; }).join(''), fill: 'none', stroke: c.a, 'stroke-width': 2.5 }));
  gg.append(el('circle', { cx: Q.X(S.t), cy: Q.Y(S.F), r: 6, fill: c.b, stroke: c.fg }));
  lim.append(gg);
}
function play() {
  const id = ++playing, step = () => { if (id !== playing) return; const v = Math.min(2, +$('jt').value + 0.02); $('jt').value = String(v); updateCdf(); if (v < 2) requestAnimationFrame(step); };
  if (+$('jt').value >= 2) $('jt').value = String(DEFAULTS.jt); requestAnimationFrame(step);
}

// ---------------------------------------------------------------- 02 rectangles

const RECT = ['ra1', 'rb1', 'ra2', 'rb2'];
export function rectState(law, [sa1, sb1, sa2, sb2]) { const [a1, b1, a2, b2] = [sa1, sb1, sa2, sb2].map(s => at(law, s)); return { a1, b1, a2, b2, ...rectangle(law, a1, b1, a2, b2) }; }
const RBOX = { l: 56, t: 14, w: 560, h: 390 };
function updateRect() {
  const law = $('jlaw').value, R = rectState(law, RECT.map(id => +$(id).value)), c = K(), [lo, hi] = LAWS[law].view;
  RECT.forEach((id, i) => { $(`${id}-value`).textContent = fmt([R.a1, R.b1, R.a2, R.b2][i], 2); });
  $('r-bb').textContent = fmt(R.corners.bb); $('r-ab').textContent = fmt(R.corners.ab); $('r-ba').textContent = fmt(R.corners.ba); $('r-aa').textContent = fmt(R.corners.aa); $('r-prob').textContent = fmt(R.prob);
  $('r-status').textContent = R.b1 <= R.a1 || R.b2 <= R.a2 ? 'Empty rectangle: each upper end must exceed its lower end.' : `P(${fmt(R.a1, 2)} ≤ X < ${fmt(R.b1, 2)}, ${fmt(R.a2, 2)} ≤ Y < ${fmt(R.b2, 2)}) = ${fmt(R.prob)}.`;
  const svg = $('rmap'); clear(svg); const gg = el('g', { 'aria-hidden': 'true' }), P = frame(place(svg, RBOX, 640, 460), [lo, hi], [lo, hi]);
  drawLaw(gg, P, law, c); axes(gg, P, c, { xl: 'x', yl: 'y' });
  if (R.b1 > R.a1 && R.b2 > R.a2) gg.append(el('rect', { x: P.X(R.a1), y: P.Y(R.b2), width: P.X(R.b1) - P.X(R.a1), height: P.Y(R.a2) - P.Y(R.b2), fill: c.fg, 'fill-opacity': 0.1, stroke: c.fg, 'stroke-width': 2 }));
  for (const [x, y, sign] of [[R.b1, R.b2, '+'], [R.a1, R.b2, '−'], [R.b1, R.a2, '−'], [R.a1, R.a2, '+']]) {
    gg.append(el('circle', { cx: P.X(x), cy: P.Y(y), r: P.narrow ? 9 : 9 * fs(), fill: sign === '+' ? c.a : c.b, stroke: c.fg }));
    gg.append(el('text', { x: P.X(x), y: P.Y(y) + (P.narrow ? 4 : 4 * fs()), 'text-anchor': 'middle', 'font-size': P.narrow ? 13 : 13 * fs(), 'font-weight': 700, fill: '#111' }, sign));
  }
  svg.append(gg); svg._frame = P;
}
/** Dragging: the nearest corner follows the pointer and writes its two sliders. */
function enableDrag() {
  const svg = $('rmap'); let active = null;
  const toData = e => { const P = svg._frame, m = svg.getScreenCTM?.(); if (!P || !m || !svg.createSVGPoint) return null; const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(m.inverse()); return { sx: (q.x - P.l) / P.w, sy: (P.t + P.h - q.y) / P.h }; };
  const clamp = v => Math.min(1, Math.max(0, Math.round(v * 100) / 100));
  svg.addEventListener('pointerdown', e => {
    const d = toData(e); if (!d) return;
    const v = RECT.map(id => +$(id).value), corners = [['ra1', 'ra2', v[0], v[2]], ['rb1', 'ra2', v[1], v[2]], ['ra1', 'rb2', v[0], v[3]], ['rb1', 'rb2', v[1], v[3]]];
    active = corners.reduce((b, k) => (Math.hypot(k[2] - d.sx, k[3] - d.sy) < Math.hypot(b[2] - d.sx, b[3] - d.sy) ? k : b)); svg.setPointerCapture?.(e.pointerId); e.preventDefault?.();
  });
  svg.addEventListener('pointermove', e => { if (!active) return; const d = toData(e); if (!d) return; $(active[0]).value = String(clamp(d.sx)); $(active[1]).value = String(clamp(d.sy)); updateRect(); });
  for (const t of ['pointerup', 'pointercancel']) svg.addEventListener(t, () => { active = null; });
}

// ---------------------------------------------------------------- 03 region

function updateRegion() {
  const law = $('glaw').value, n = Math.round(+$('gn').value), S = staircase(law, n), ex = regionExact(law), c = K();
  $('gn-value').textContent = String(n); $('g-lower').textContent = fmt(S.lower, 6); $('g-exact').textContent = fmt(ex, 6); $('g-upper').textContent = fmt(S.upper, 6); $('g-width').textContent = fmt(S.upper - S.lower, 6);
  const svg = $('gmap'); clear(svg); let gg = el('g', { 'aria-hidden': 'true' }); const P = frame(place(svg, BOX, 440, 420), [0, 1], [0, 1]);
  shade(gg, P, LAWS[law].pdf, law === 'quad' ? 3 : law === 'tilt' ? 1.8 : 1.6, c.a); axes(gg, P, c, { xl: 'x', yl: 'y' });
  for (let k = 1; k <= n; k++) { const l = (k - 1) / n, r = k / n;
    gg.append(el('rect', { x: P.X(l), y: P.Y(h(l)), width: P.X(r) - P.X(l), height: P.Y(0) - P.Y(h(l)), fill: c.fg, 'fill-opacity': 0.22, stroke: 'none' }));
    gg.append(el('rect', { x: P.X(l), y: P.Y(h(r)), width: P.X(r) - P.X(l), height: P.Y(0) - P.Y(h(r)), fill: 'none', stroke: c.b, 'stroke-width': 1.2 })); }
  gg.append(el('path', { d: Array.from({ length: 101 }, (_, k) => `${k ? 'L' : 'M'}${P.X(k / 100).toFixed(1)},${P.Y(h(k / 100)).toFixed(1)}`).join(''), fill: 'none', stroke: c.fg, 'stroke-width': 2.5 }));
  svg.append(gg);
  const conv = $('gconv'); clear(conv); gg = el('g', { 'aria-hidden': 'true' });
  const all = Array.from({ length: 64 }, (_, i) => staircase(law, i + 1)), lo = Math.min(...all.map(s => s.lower)), hi = Math.max(...all.map(s => s.upper)), Q = frame(place(conv, BOX, 440, 420), [1, 64], [Math.floor(lo * 10) / 10, Math.ceil(hi * 10) / 10]);
  axes(gg, Q, c, { xl: 'n', yl: 'probability' });
  gg.append(el('line', { x1: Q.l, x2: Q.l + Q.w, y1: Q.Y(ex), y2: Q.Y(ex), stroke: c.fg, 'stroke-dasharray': '6 4' }));
  for (const [key, col] of [['lower', c.a], ['upper', c.b]]) gg.append(el('path', { d: all.map((s, i) => `${i ? 'L' : 'M'}${Q.X(i + 1).toFixed(1)},${Q.Y(s[key]).toFixed(1)}`).join(''), fill: 'none', stroke: col, 'stroke-width': 2.5 }));
  gg.append(el('line', { x1: Q.X(n), x2: Q.X(n), y1: Q.t, y2: Q.t + Q.h, stroke: c.ink, 'stroke-dasharray': '3 3' }));
  conv.append(gg);
}

// ---------------------------------------------------------------- 04 same marginals

export function sameState(pair, cside) {
  const [p, q] = PAIRS[pair]; let marg = 0;
  for (let t = -0.1; t <= 1.1 + 1e-9; t += 0.01) marg = Math.max(marg, Math.abs(LAWS[p].FX(t) - LAWS[q].FX(t)), Math.abs(LAWS[p].FY(t) - LAWS[q].FY(t)));
  return { p, q, marg, p1: LAWS[p].F(cside, cside), p2: LAWS[q].F(cside, cside) };
}
function updateSame() {
  const S = sameState($('spair').value, +$('sc').value), c = K(), cs = +$('sc').value;
  $('sc-value').textContent = fmt(cs, 2); $('s-marg').textContent = S.marg === 0 ? '0' : minus(S.marg.toExponential(1)); $('s-p1').textContent = fmt(S.p1); $('s-p2').textContent = fmt(S.p2);
  $('s-status').textContent = cs >= 1 ? 'With c = 1 the square is the whole support, so both probabilities are 1; shrink c.' : Math.abs(S.p1 - S.p2) < 1e-12 ? 'At this c the two square probabilities happen to agree; move c.' : `Same marginals, yet P([0, c)²) differs by ${fmt(Math.abs(S.p1 - S.p2), 4)}.`;
  $('s-cap1').textContent = `First law: ${LAWS[S.p].label}`; $('s-cap2').textContent = `Second law: ${LAWS[S.q].label}`;
  const top = S.p === 'quad' ? 3 : 1.8;
  for (const [id, law] of [['smap1', S.p], ['smap2', S.q]]) {
    const svg = $(id); clear(svg); const gg = el('g', { 'aria-hidden': 'true' }), P = frame(place(svg, BOX, 440, 420), [0, 1], [0, 1]);
    shade(gg, P, LAWS[law].pdf, top, c.a); axes(gg, P, c, { xl: 'x', yl: 'y' });
    gg.append(el('rect', { x: P.X(0), y: P.Y(cs), width: P.X(cs) - P.X(0), height: P.Y(0) - P.Y(cs), fill: 'none', stroke: c.b, 'stroke-width': 2.5 }));
    svg.append(gg);
  }
}

// ---------------------------------------------------------------- 05 curve

export const DRAWS = (() => { const r = lcg(620); return Array.from({ length: 400 }, () => { const x = r(); return [x, g(x)]; }); })();
function updateCurve() {
  const d = +$('cdelta').value, B = band(d), c = K();
  $('cdelta-value').textContent = fmt(d, 3); $('v-prob').textContent = fmt(B.prob, 0); $('v-area').textContent = fmt(B.area, 3); $('v-ratio').textContent = fmt(B.ratio, 1);
  const svg = $('cmap'); clear(svg); let gg = el('g', { 'aria-hidden': 'true' }); const P = frame(place(svg, BOX, 440, 420), [0, 1], [0, 1]);
  axes(gg, P, c, { xl: 'x', yl: 'y' });
  const up = Array.from({ length: 201 }, (_, k) => [k / 200, g(k / 200) + d]), dn = Array.from({ length: 201 }, (_, k) => [1 - k / 200, g(1 - k / 200) - d]);
  gg.append(el('path', { d: [...up, ...dn].map(([x, y], i) => `${i ? 'L' : 'M'}${P.X(x).toFixed(1)},${P.Y(y).toFixed(1)}`).join('') + 'Z', fill: c.b, 'fill-opacity': 0.25, stroke: 'none' }));
  for (const [x, y] of DRAWS) gg.append(el('circle', { cx: P.X(x), cy: P.Y(y), r: 2.2, fill: c.a }));
  svg.append(gg);
  const pdf = $('cpdf'); clear(pdf); gg = el('g', { 'aria-hidden': 'true' }); const Q = frame(place(pdf, BOX, 440, 420), [0, 1], [0, 5]);
  axes(gg, Q, c, { xl: 'y', yl: 'pdf of Y', ticks: 5 });
  gg.append(el('path', { d: Array.from({ length: 401 }, (_, k) => { const y = 0.1501 + (0.6998 * k) / 400; return `${k ? 'L' : 'M'}${Q.X(y).toFixed(1)},${Q.Y(Math.min(5, curveYpdf(y))).toFixed(1)}`; }).join(''), fill: 'none', stroke: c.a, 'stroke-width': 2.5 }));
  pdf.append(gg);
}

// ---------------------------------------------------------------- practice

let practice = null, practiceN = 1;
export { problemText, solutionText, grade };
function showPractice() {
  practice = practiceProblem(practiceN);
  $('practice-id').textContent = `#${practiceN}`; $('practice-text').textContent = problemText(practice);
  for (const id of ['ans-rect', 'ans-marg', 'ans-strip']) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-solution').hidden = true;
}

function redrawAll() { updateCdf(); updateRect(); updateRegion(); updateSame(); updateCurve(); }
function init() {
  $('jlaw').addEventListener('change', () => { playing++; updateCdf(); updateRect(); });
  for (const id of ['ja', 'jt']) $(id).addEventListener('input', () => { playing++; updateCdf(); });
  $('jplay').addEventListener('click', play);
  for (const id of RECT) $(id).addEventListener('input', updateRect);
  enableDrag();
  $('glaw').addEventListener('change', updateRegion); $('gn').addEventListener('input', updateRegion);
  $('spair').addEventListener('change', updateSame); $('sc').addEventListener('input', updateSame);
  $('cdelta').addEventListener('input', updateCurve);
  showPractice();
  $('practice-new').addEventListener('click', () => { practiceN++; showPractice(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ids = ['ans-rect', 'ans-marg', 'ans-strip'], ok = grade(practice.answers, ids.map(id => $(id).value));
    ids.forEach((id, i) => $(id).setAttribute('aria-invalid', String(!ok[i])));
    const right = ok.filter(Boolean).length; $('practice-feedback').textContent = right === 3 ? 'All three correct.' : `${right} of 3 correct.`;
  });
  $('practice-show').addEventListener('click', () => { const sol = $('practice-solution'); sol.replaceChildren(...solutionText(practice).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); sol.hidden = false; });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(redrawAll));
  if (typeof matchMedia === 'function') matchMedia(NARROW).addEventListener('change', redrawAll);
  onWidthChange(['jheat', 'jlim', 'rmap', 'gmap', 'gconv', 'smap1', 'smap2', 'cmap', 'cpdf'].map($), redrawAll);
  redrawAll();
}
if (typeof document !== 'undefined') init();
