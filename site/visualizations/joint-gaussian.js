// Controller for the Gaussian-vectors lesson. All mathematics lives in gaussvec-engine.js.
import { matR, det, factor, PRESETS, PROJ_GAUSS, sampleGaussian, sampleStats, offSubspace, density, factorGap, cf, cfL1, scalarCdf, sampleFlip, flipCorr, C_STAR, flipProjection, gaussProjection, normalDistance, project, ks, alpha, flipDependence, affine, applyAffine, transpose, quad, practiceProblem } from './gaussvec-engine.js';
import { createNormal } from './prng.js';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
export const DEFAULTS = { pphi: 30, pc: 1.2, smu: 0.8, ssd: 0.6, r11: 2.5, r12: -0.9, r22: 1.2, bmu1: 0.5, bmu2: 1, a11: 1, a12: 0.5, a21: 0, a22: 1, ab1: 0, ab2: 0 };
export const SELECTS = { pmodel: 'gauss', pn: '2000', bpreset: 'tilted' };
export const BUILD_N = 4000, BUILD_SEED = 620;

const minus = s => String(s).replace(/-/g, '−');
export const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const sci = v => (v === 0 ? '0' : Math.abs(v) < 1e-3 ? minus(v.toExponential(1)) : fmt(v, 4));
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const col = i => css(`--jg${i}`) || ['#e8eef7', '#8be6d9', '#f2c18c', '#b6a5fa'][i];
const ink = () => css('--muted') || '#aab', line = () => css('--line') || '#333';
const NARROW = '(max-width: 650px)';
const narrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;
const fs = () => (narrow() ? 1.45 : 1);
function el(name, attrs = {}, text) { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; }
function clear(svg) { [...svg.childNodes].forEach(n => { if (n.nodeName !== 'title' && n.nodeName !== 'desc') n.remove(); }); }
const pathOf = pts => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
function frame(svg, W, H, { x0, x1, y0, y1, xlabel = '', ylabel = '', xticks, yticks, l = 46 }) {
  clear(svg); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const r = 12, t = 12, b = 34, px = x => l + (x - x0) / (x1 - x0) * (W - l - r), py = y => t + (y1 - y) / (y1 - y0) * (H - t - b), g = el('g', { 'aria-hidden': 'true' });
  g.append(el('line', { x1: l, x2: W - r, y1: H - b, y2: H - b, stroke: line(), 'stroke-width': 1.2 })); g.append(el('line', { x1: l, x2: l, y1: t, y2: H - b, stroke: line(), 'stroke-width': 1.2 }));
  const lab = v => fmt(v, Number.isInteger(v) ? 0 : 1);
  for (const v of xticks ?? [x0, x1]) g.append(el('text', { x: px(v), y: H - b + 16 * fs(), 'text-anchor': 'middle', 'font-size': 11 * fs(), fill: ink() }, lab(v)));
  for (const v of yticks ?? [y0, y1]) g.append(el('text', { x: l - 6, y: py(v) + 4, 'text-anchor': 'end', 'font-size': 11 * fs(), fill: ink() }, lab(v)));
  if (xlabel) g.append(el('text', { x: W - r, y: H - 4, 'text-anchor': 'end', 'font-size': 12 * fs(), fill: ink() }, xlabel));
  if (ylabel) g.append(el('text', { x: l + 6, y: t + 12 * fs(), 'font-size': 12 * fs(), fill: ink() }, ylabel));
  svg.append(g); return { g, px, py };
}
/** A square-ish 2-D frame centred on c with half-width h (aspect follows the viewBox). */
function plane(svg, W, H, c, h) {
  const asp = (W - 58) / (H - 46), hx = h * Math.max(1, asp), hy = h * Math.max(1, 1 / asp);
  const t = v => Math.round(v), xt = [t(c[0] - hx * 0.8), t(c[0]), t(c[0] + hx * 0.8)], yt = [t(c[1] - hy * 0.8), t(c[1]), t(c[1] + hy * 0.8)];
  return frame(svg, W, H, { x0: c[0] - hx, x1: c[0] + hx, y0: c[1] - hy, y1: c[1] + hy, xticks: [...new Set(xt)], yticks: [...new Set(yt)], xlabel: 'x₁', ylabel: 'x₂' });
}
const dots = (F, xs, color, { r = 1.7, op = 0.45, max = 2500 } = {}) => { const step = Math.max(1, Math.ceil(xs.length / max)); const d = []; for (let i = 0; i < xs.length; i += step) d.push(`M${F.px(xs[i][0]).toFixed(1)},${F.py(xs[i][1]).toFixed(1)}h0`); F.g.append(el('path', { d: d.join(''), stroke: color, 'stroke-width': 2 * r, 'stroke-linecap': 'round', opacity: op })); };
/** The level set (x − μ)ᵀR⁻¹(x − μ) = k² for invertible R, the segment μ ± k√λ₁u₁ for rank 1, nothing for rank 0. */
function drawShape(F, mu, R, color, k = 2) {
  const Fa = factor(R);
  if (Fa.rank === 2) { const pts = Array.from({ length: 121 }, (_, i) => { const t = (2 * Math.PI * i) / 120, w = [k * Math.cos(t), k * Math.sin(t)]; return [mu[0] + Fa.P[0][0] * w[0] + Fa.P[0][1] * w[1], mu[1] + Fa.P[1][0] * w[0] + Fa.P[1][1] * w[1]]; }); F.g.append(el('path', { d: pathOf(pts.map(([x, y]) => [F.px(x), F.py(y)])) + 'Z', fill: 'none', stroke: color, 'stroke-width': 2.2 })); }
  else if (Fa.rank === 1) { const u = [Fa.U[0][0], Fa.U[1][0]], s = 3 * Math.sqrt(Fa.values[0]) + 10; F.g.append(el('line', { x1: F.px(mu[0] - s * u[0]), y1: F.py(mu[1] - s * u[1]), x2: F.px(mu[0] + s * u[0]), y2: F.py(mu[1] + s * u[1]), stroke: color, 'stroke-width': 1.8, 'stroke-dasharray': '7 5' })); }
  F.g.append(el('circle', { cx: F.px(mu[0]), cy: F.py(mu[1]), r: 4.5, fill: color }));
}
const show = (id, d) => { $(`${id}-value`).textContent = d == null ? minus($(id).value) : fmt(+$(id).value, d); };
const rows = M => `[${fmt(M[0][0], 3)}, ${fmt(M[0][1], 3)}]; [${fmt(M[1][0], 3)}, ${fmt(M[1][1], 3)}]`;
const vec = (v, d = 3) => `(${fmt(v[0], d)}, ${fmt(v[1], d)})`;

// ---------------------------------------------------------------- 01 projections

const seedOf = id => { const s = $(id).value.trim(); return /^\d+$/.test(s) && +s <= 4294967295 ? +s : null; };
let projCache = { key: '', xs: [] };
export function projState(model, deg, c, n, seed) {
  const key = `${model}|${model === 'flip' ? c : ''}|${n}|${seed}`;
  if (projCache.key !== key) projCache = { key, xs: model === 'flip' ? sampleFlip(c, n, seed) : sampleGaussian(PROJ_GAUSS.mu, PROJ_GAUSS.R, n, seed) };
  const law = model === 'flip' ? flipProjection(deg, c) : gaussProjection(deg, PROJ_GAUSS.mu, PROJ_GAUSS.R), vals = project(projCache.xs, deg);
  return { xs: projCache.xs, law, vals, dist: normalDistance(law), ks: ks(vals, law.cdf), corr: model === 'flip' ? flipCorr(c) : PROJ_GAUSS.R[0][1] / Math.sqrt(PROJ_GAUSS.R[0][0] * PROJ_GAUSS.R[1][1]) };
}
function updateProj() {
  show('pphi'); show('pc', 3);
  const model = $('pmodel').value, seed = seedOf('pseed'); $('pc').disabled = model !== 'flip'; $('p-cstar').disabled = model !== 'flip';
  if (seed == null) { $('p-error').textContent = 'The seed must be a whole number from 0 to 4294967295.'; return; }
  $('p-error').textContent = '';
  const deg = +$('pphi').value, c = +$('pc').value, S = projState(model, deg, c, +$('pn').value, seed), L = S.law;
  $('p-mean').textContent = fmt(L.mean, 4); $('p-var').textContent = fmt(L.variance, 4); $('p-corr').textContent = fmt(S.corr, 4);
  $('p-atom').textContent = L.atom > 0 && L.variance > 0 ? fmt(L.atom, 4) : 'none'; $('p-dist').textContent = sci(S.dist); $('p-ks').textContent = fmt(S.ks, 4);
  $('p-verdict').textContent = model === 'gauss' ? `Normal, as for every direction: αᵀX ~ N(${fmt(L.mean, 3)}, ${fmt(L.variance, 3)}). The sample distance is sampling noise of order 1/√n.`
    : S.dist < 1e-9 ? `Exactly N(0, ${fmt(L.variance, 3)}) in this direction${deg % 180 === 0 || deg === 90 ? ': a coordinate is standard normal' : ''}. Try φ = 45° or 135°.`
    : `Not normal: the exact law differs from N(0, ${fmt(L.variance, 3)}) by ${fmt(S.dist, 4)}${L.atom > 0 ? `, including an atom of mass ${fmt(L.atom, 4)} at 0` : ''}. So (X₁, X₂) is not a Gaussian vector.`;
  const al = alpha(deg), h = 4.2, c0 = model === 'flip' ? [0, 0] : PROJ_GAUSS.mu, F = plane($('pscatter'), 440, 440, c0, h);
  dots(F, S.xs, col(1));
  F.g.append(el('line', { x1: F.px(c0[0] - 2 * h * al[0]), y1: F.py(c0[1] - 2 * h * al[1]), x2: F.px(c0[0] + 2 * h * al[0]), y2: F.py(c0[1] + 2 * h * al[1]), stroke: col(2), 'stroke-width': 1.4, 'stroke-dasharray': '6 5' }));
  const tip = [c0[0] + 2 * al[0], c0[1] + 2 * al[1]]; F.g.append(el('line', { x1: F.px(c0[0]), y1: F.py(c0[1]), x2: F.px(tip[0]), y2: F.py(tip[1]), stroke: col(2), 'stroke-width': 3 })); F.g.append(el('circle', { cx: F.px(tip[0]), cy: F.py(tip[1]), r: 5, fill: col(2) }));
  const sd = Math.sqrt(L.variance) || 1, x0 = L.mean - 4 * sd, x1 = L.mean + 4 * sd, G = frame($('pcdf'), 440, 440, { x0, x1, y0: 0, y1: 1, xlabel: 't', xticks: [x0, L.mean, x1].map(v => +v.toFixed(1)), yticks: [0, 0.5, 1] });
  const ts = Array.from({ length: 401 }, (_, i) => x0 + ((x1 - x0) * i) / 400);
  const sorted = S.vals.slice().sort((p, q) => p - q), emp = []; let k = 0; for (const t of ts) { while (k < sorted.length && sorted[k] < t) k++; emp.push([G.px(t), G.py(k / sorted.length)]); }
  G.g.append(el('path', { d: emp.map(([x, y], i) => (i ? `H${x.toFixed(1)}V${y.toFixed(1)}` : `M${x.toFixed(1)},${y.toFixed(1)}`)).join(''), fill: 'none', stroke: col(3), 'stroke-width': 1.3, opacity: 0.8 }));
  G.g.append(el('path', { d: pathOf(ts.map(t => [G.px(t), G.py(scalarCdf(t, L.mean, L.variance))])), fill: 'none', stroke: col(2), 'stroke-width': 1.8, 'stroke-dasharray': '7 5' }));
  G.g.append(el('path', { d: pathOf(ts.map(t => [G.px(t), G.py(L.cdf(t))])), fill: 'none', stroke: col(1), 'stroke-width': 2.4 }));
}

// ---------------------------------------------------------------- 02 the scalar case

function updateScalar() {
  show('smu', 1); show('ssd', 2);
  const mu = +$('smu').value, s = +$('ssd').value, s2 = s * s;
  $('s-l1').textContent = s2 > 0 ? `${fmt(cfL1(s2), 4)} = √(2π)/σ` : '+∞: not integrable'; $('s-dens').textContent = s2 > 0 ? fmt(1 / (s * Math.sqrt(2 * Math.PI)), 4) : 'none (a point mass)';
  $('s-Fmu').textContent = s2 > 0 ? '0.5' : '0: the atom at μ is not below μ';
  const us = Array.from({ length: 321 }, (_, i) => -8 + (16 * i) / 320), F = frame($('scf'), 440, 340, { x0: -8, x1: 8, y0: -1.1, y1: 1.1, xlabel: 'u', xticks: [-8, 0, 8], yticks: [-1, 0, 1] });
  for (const sg of [1, -1]) F.g.append(el('path', { d: pathOf(us.map(u => [F.px(u), F.py(sg * Math.exp(-s2 * u * u / 2))])), fill: 'none', stroke: col(0), 'stroke-width': 1.2, opacity: 0.4 }));
  F.g.append(el('path', { d: pathOf(us.map(u => [F.px(u), F.py(cf(u, mu, s2).im)])), fill: 'none', stroke: col(2), 'stroke-width': 1.8, 'stroke-dasharray': '6 4' }));
  F.g.append(el('path', { d: pathOf(us.map(u => [F.px(u), F.py(cf(u, mu, s2).re)])), fill: 'none', stroke: col(1), 'stroke-width': 2.3 }));
  const G = frame($('scdf'), 440, 340, { x0: -4, x1: 4, y0: 0, y1: 1, xlabel: 'x', xticks: [-4, 0, 4], yticks: [0, 0.5, 1] }), xs = Array.from({ length: 401 }, (_, i) => -4 + (8 * i) / 400);
  if (s2 > 0) G.g.append(el('path', { d: pathOf(xs.map(x => [G.px(x), G.py(scalarCdf(x, mu, s2))])), fill: 'none', stroke: col(1), 'stroke-width': 2.4 }));
  else {
    G.g.append(el('line', { x1: G.px(-4), x2: G.px(mu), y1: G.py(0), y2: G.py(0), stroke: col(1), 'stroke-width': 2.4 })); G.g.append(el('line', { x1: G.px(mu), x2: G.px(4), y1: G.py(1), y2: G.py(1), stroke: col(1), 'stroke-width': 2.4 }));
    G.g.append(el('line', { x1: G.px(mu), x2: G.px(mu), y1: G.py(0), y2: G.py(1), stroke: col(1), 'stroke-width': 1, 'stroke-dasharray': '3 4' }));
    G.g.append(el('circle', { cx: G.px(mu), cy: G.py(0), r: 5, fill: col(1) })); G.g.append(el('circle', { cx: G.px(mu), cy: G.py(1), r: 5, fill: 'none', stroke: col(1), 'stroke-width': 2 }));
  }
}

// ---------------------------------------------------------------- 03 X = PZ, 04 independence, 05 affine

let buildCache = { key: '', S: null };
/** Samples of X = μ + P diag(I_r, 0)Z, with the Z draws, for the current R. Throws RangeError for a non-PSD R. */
export function buildState(r11, r12, r22, mu) {
  const R = matR(r11, r12, r22), F = factor(R), key = `${r11}|${r12}|${r22}|${mu}`;
  if (buildCache.key !== key) {
    const z = createNormal(BUILD_SEED), zs = Array.from({ length: BUILD_N }, () => [z(), z()]), xs = sampleGaussian(mu, R, BUILD_N, BUILD_SEED);
    buildCache = { key, S: { R, F, mu, zs, xs, stats: sampleStats(xs), off: offSubspace(xs, mu, R) } };
  }
  return buildCache.S;
}
/** An exact A set by a button (Uᵀ has irrational entries); the sliders show it rounded until one of them moves. */
let exactA = null;
const readA = () => exactA ?? [[+$('a11').value, +$('a12').value], [+$('a21').value, +$('a22').value]];
function current() { return buildState(+$('r11').value, +$('r12').value, +$('r22').value, [+$('bmu1').value, +$('bmu2').value]); }
function updateBuild() {
  for (const id of ['r11', 'r12', 'r22']) show(id, 2); show('bmu1', 1); show('bmu2', 1);
  let S; try { S = current(); } catch (e) { $('b-error').textContent = minus(e.message); for (const id of ['b-eig', 'b-rank', 'b-P', 'b-cov', 'b-off', 'b-dens', 'i-diag', 'i-gap', 'a-mu', 'a-R', 'a-sample', 'a-rank']) $(id).textContent = '—'; for (const id of ['bscatter', 'bz', 'ascatter']) clear($(id)); return; }
  $('b-error').textContent = '';
  const { R, F, mu } = S;
  $('b-eig').textContent = `${fmt(F.values[0], 3)}, ${fmt(F.values[1], 3)}`; $('b-rank').textContent = `r = ${F.rank}, det R = ${fmt(det(R), 4)}`; $('b-P').textContent = rows(F.P);
  $('b-cov').textContent = rows(S.stats.cov); $('b-off').textContent = F.rank === 2 ? 'R is invertible: the cloud fills the plane' : sci(S.off);
  $('b-dens').textContent = F.rank === 2 ? `f(μ) = 1/(2π√det R) = ${fmt(density(mu, mu, R), 4)}` : 'none: R is singular';
  const h = Math.max(3, 3.2 * Math.sqrt(Math.max(R[0][0], R[1][1]))), G = plane($('bscatter'), 440, 440, mu, h); dots(G, S.xs, col(1)); drawShape(G, mu, R, col(2));
  const Z = plane($('bz'), 440, 440, [0, 0], 4), use = [F.values[0] > 0, F.values[1] > 0];
  dots(Z, S.zs.map(z => [use[0] ? z[0] : 0, use[1] ? z[1] : 0]), col(1)); if (F.rank < 2) dots(Z, S.zs, col(0), { op: 0.12 });
  updateIndependence(S); updateAffine();
}
function updateIndependence(S) {
  const diag = Math.abs(S.R[0][1]) < 1e-12;
  $('i-diag').textContent = diag ? 'yes: r12 = 0' : `no: r12 = ${fmt(S.R[0][1], 2)}`;
  $('i-gap').textContent = S.F.rank === 2 ? sci(factorGap(S.mu, S.R)) : 'no density; the CF factors when r12 = 0';
}
function drawIndependence() {
  const D = flipDependence(); $('i-cstar').textContent = fmt(C_STAR, 4); $('i-joint').textContent = fmt(D.joint, 4); $('i-prod').textContent = fmt(D.product, 4);
  const xs = sampleFlip(C_STAR, 2000, 620), F = plane($('iscatter'), 880, 340, [0, 0], 3.6);
  F.g.append(el('rect', { x: F.px(-1), y: F.py(1), width: F.px(1) - F.px(-1), height: F.py(-1) - F.py(1), fill: col(3), opacity: 0.16 }));
  F.g.append(el('rect', { x: F.px(-C_STAR), y: F.py(C_STAR), width: F.px(C_STAR) - F.px(-C_STAR), height: F.py(-C_STAR) - F.py(C_STAR), fill: 'none', stroke: col(2), 'stroke-dasharray': '5 5' }));
  dots(F, xs, col(1), { r: 2.2, op: 0.55 });
}
function updateAffine() {
  for (const id of ['a11', 'a12', 'a21', 'a22', 'ab1', 'ab2']) show(id, 1);
  let S; try { S = current(); } catch { return; }
  const A = readA(), b = [+$('ab1').value, +$('ab2').value], Y = affine(A, b, S.mu, S.R), ys = applyAffine(A, b, S.xs), st = sampleStats(ys), FY = factor(Y.R);
  $('a-mu').textContent = vec(Y.mu); $('a-R').textContent = exactA ? `${rows(Y.R)} (exact Uᵀ; the sliders show it rounded)` : rows(Y.R); $('a-sample').textContent = `${vec(st.mean)}; ${rows(st.cov)}`; $('a-rank').textContent = String(FY.rank);
  const h = Math.max(3, 3.2 * Math.sqrt(Math.max(Y.R[0][0], Y.R[1][1], 0.1))), F = plane($('ascatter'), 880, 360, Y.mu, h); dots(F, ys, col(1)); drawShape(F, Y.mu, Y.R, col(2));
}
function setA(M) { [['a11', M[0][0]], ['a12', M[0][1]], ['a21', M[1][0]], ['a22', M[1][1]]].forEach(([id, v]) => { $(id).value = String(Math.round(v * 10) / 10); }); exactA = M.flat().every(v => Number.isInteger(v * 10)) ? null : M; updateAffine(); }

// ---------------------------------------------------------------- practice

let practice = null, practiceN = 1;
const par = v => (v < 0 ? `(${minus(v)})` : String(v));
const lin = (w, name) => { const t = [[w[0], `${name}₁`], [w[1], `${name}₂`]].filter(([c]) => c !== 0).map(([c, s], i) => `${i ? (c < 0 ? ' − ' : ' + ') : c < 0 ? '−' : ''}${Math.abs(c) === 1 ? '' : Math.abs(c)}${s}`); return t.join(''); };
export const problemText = P => `X is a Gaussian vector with μ = ${vec(P.mu, 0)} and R = [[${minus(P.R[0][0])}, ${minus(P.R[0][1])}], [${minus(P.R[1][0])}, ${minus(P.R[1][1])}]]. Let Y₁ = ${lin(P.al, 'X')} and Y₂ = ${lin(P.be, 'X')}. Find E Y₁, var Y₁ and cov(Y₁, Y₂).`;
export function solutionText(P) {
  const { al, be, R } = P;
  return [`E Y₁ = αᵀμ with α = ${vec(al, 0)}: ${fmt(P.answers.mean, 4)}.`,
    `var Y₁ = αᵀRα = α₁²r11 + 2α₁α₂r12 + α₂²r22 = ${par(al[0] ** 2)}·${par(R[0][0])} + 2·${par(al[0] * al[1])}·${par(R[0][1])} + ${par(al[1] ** 2)}·${par(R[1][1])} = ${fmt(P.answers.variance, 4)}.`,
    `cov(Y₁, Y₂) = αᵀRβ with β = ${vec(be, 0)}: ${fmt(P.answers.cov, 4)}. (Y₁, Y₂) = AX is a Gaussian vector, so Y₁ and Y₂ are independent exactly when this is 0; here they ${Math.abs(P.answers.cov) < 1e-12 ? 'are' : 'are not'}.`];
}
export function grade(answers, raw) { return ['mean', 'variance', 'cov'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 1e-3; }); }
function showPractice() {
  practice = practiceProblem(practiceN);
  $('practice-id').textContent = `#${practiceN}`; $('practice-text').textContent = problemText(practice);
  for (const id of ['ans-mean', 'ans-var', 'ans-cov']) { $(id).value = ''; $(id).removeAttribute('aria-invalid'); }
  $('practice-feedback').textContent = ''; $('practice-solution').hidden = true;
}

// ---------------------------------------------------------------- wiring

function redrawAll() { updateProj(); updateScalar(); updateBuild(); drawIndependence(); }
function init() {
  for (const id of ['pmodel', 'pn', 'pseed']) $(id).addEventListener('change', updateProj);
  for (const id of ['pphi', 'pc']) $(id).addEventListener('input', updateProj);
  $('p-cstar').addEventListener('click', () => { $('pc').value = C_STAR.toFixed(3); updateProj(); });
  for (const id of ['smu', 'ssd']) $(id).addEventListener('input', updateScalar);
  $('bpreset').addEventListener('change', () => { const P = PRESETS[$('bpreset').value]; [['r11', P.R[0]], ['r12', P.R[1]], ['r22', P.R[2]], ['bmu1', P.mu[0]], ['bmu2', P.mu[1]]].forEach(([id, v]) => { $(id).value = String(v); }); exactA = null; updateBuild(); });
  for (const id of ['r11', 'r12', 'r22', 'bmu1', 'bmu2']) $(id).addEventListener('input', () => { exactA = null; updateBuild(); });
  for (const id of ['a11', 'a12', 'a21', 'a22']) $(id).addEventListener('input', () => { exactA = null; updateAffine(); });
  for (const id of ['ab1', 'ab2']) $(id).addEventListener('input', updateAffine);
  $('a-identity').addEventListener('click', () => setA([[1, 0], [0, 1]]));
  $('a-decor').addEventListener('click', () => { try { const U = factor(current().R).U; setA(transpose(U)); } catch { /* the error is shown in section 03 */ } });
  $('a-proj').addEventListener('click', () => setA([[1, 0], [0, 0]]));
  showPractice();
  $('practice-new').addEventListener('click', () => { practiceN++; showPractice(); });
  $('practice-form').addEventListener('submit', e => {
    e.preventDefault();
    const ids = ['ans-mean', 'ans-var', 'ans-cov'], ok = grade(practice.answers, ids.map(id => $(id).value));
    ids.forEach((id, i) => $(id).setAttribute('aria-invalid', String(!ok[i])));
    const right = ok.filter(Boolean).length; $('practice-feedback').textContent = right === 3 ? 'All three correct.' : `${right} of 3 correct.`;
  });
  $('practice-show').addEventListener('click', () => { const sol = $('practice-solution'); sol.replaceChildren(...solutionText(practice).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); sol.hidden = false; });
  $('theme-toggle').addEventListener('click', () => requestAnimationFrame(redrawAll));
  if (typeof matchMedia === 'function') matchMedia(NARROW).addEventListener('change', redrawAll);
  redrawAll();
}
if (typeof document !== 'undefined') init();
export { quad };
