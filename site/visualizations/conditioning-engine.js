/** Pure engine for the lesson "Conditioning on a probability-zero event" (issue #44).
 *  No DOM access. Reuses numerics.js (normal CDF), prng.js (seeded draws) and gaussian-engine.js
 *  (conditional mean and variance of a Gaussian pair); no other engine is modified.
 *
 *  Conventions
 *  - (X, Y) is a pair of real random variables. A "cell" around y is C_ε = [y − ε, y + ε] intersected with
 *    the support of Y; at a support boundary the cell is one-sided.
 *  - The strip law is P(X < x | Y ∈ C_ε) = P(X < x, Y ∈ C_ε)/P(Y ∈ C_ε), defined only when P(Y ∈ C_ε) > 0.
 *  - The conditional law given {Y = y} is the limit ε ↓ 0 of the strip law. Where Y has a density with
 *    f_Y(y) > 0 and f_XY is continuous in y, the limit is F_X|Y(x|y) = ∫_{−∞}^x f_XY(u, y) du / f_Y(y).
 *    Where f_Y(y) = 0 the density ratio is undefined and conditionalCdf throws a RangeError.
 *  - At an atom of Y (P(Y = y) > 0) no limit is needed: the elementary ratio applies.
 *  - CDFs use the strict form F(x) = P(X < x) (left-continuous). Every law here is continuous in x, so
 *    P(X < x) = P(X ≤ x) and the formulas below may be read either way.
 *
 *  Exact, closed form or numerical (ROADMAP §3)
 *  - Triangle, x + y and two-point models: strip and limit CDFs are closed forms (polynomials, ratios).
 *  - Gaussian model: the limit uses Φ via normalCdf (|error| ≤ NORMAL_CDF_MAX_ERROR = 0.75e-7). The strip
 *    CDF is a Simpson-weighted average of Φ values, so its error is at most 0.75e-7 plus the Simpson
 *    discretization, which is estimated by step halving (an estimate, not a certified bound).
 *  - Integrals of the law of total probability, Bayes' formula and the convolution are composite Simpson
 *    sums split at kinks, with the step-halving estimate |S(2n) − S(n)|/15. On pieces where the integrand
 *    is a polynomial of degree ≤ 3, Simpson's rule is exact up to rounding.
 */
import { normalCdf, normalPdf as phi, NORMAL_CDF_MAX_ERROR } from './numerics.js';
import { createUniform, createNormal } from './prng.js';
import { gaussianModel } from './gaussian-engine.js';

export { NORMAL_CDF_MAX_ERROR };

const isNum = v => typeof v === 'number' && Number.isFinite(v);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Largest |ρ| accepted for the Gaussian models. |ρ| = 1 has no joint density; the cap keeps the
 *  conditional standard deviation √(1 − ρ²) ≥ 0.31 so plots and quadrature stay well resolved. */
export const RHO_MAX = 0.95;
/** Gaussian integration windows extend this many (conditional) standard deviations; the omitted
 *  probability is 2(1 − Φ(12)) < 4e-33 relative to the integrand's total mass. */
export const WINDOW_SD = 12;
/** Asymptotic Kolmogorov critical values c_α: P(√m·D_m > c_α) → α for a continuous CDF. */
export const KS_CRITICAL = Object.freeze({ '0.05': 1.358, '0.01': 1.628, '0.001': 1.949 });
/** Below this many draws the asymptotic KS values are not used. */
export const KS_MIN_COUNT = 35;

// ---------------------------------------------------------------- quadrature

/** Relative inset used for one-sided endpoint values in integrate(). */
export const ENDPOINT_INSET = 2 ** -40;

/** Composite Simpson's rule on [a, b] with n (even) panels. With inset > 0 the two endpoint values are taken
 *  at a + inset·(b − a) and b − inset·(b − a): one-sided limits for a piece that ends at a jump. */
export function simpson(f, a, b, n, inset = 0) {
  if (!(b > a)) return 0;
  const h = (b - a) / n, d = inset * (b - a);
  let s = f(a + d) + f(b - d);
  for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * f(a + i * h);
  return s * h / 3;
}

/** Simpson over [a, b], split at the interior breakpoints, with n and 2n panels per piece.
 *  Endpoint values of each piece are one-sided limits (taken ENDPOINT_INSET·width inside the piece), so an
 *  integrand that jumps at a breakpoint is integrated piece by piece correctly; for a continuous integrand the
 *  inset changes the result by at most about 1e-12·width·max|f′|.
 *  Returns the finer value and the step-halving estimate |S(2n) − S(n)|/15 of its discretization error. */
export function integrate(f, a, b, { breaks = [], n = 64 } = {}) {
  if (!(b > a)) return { value: 0, estimate: 0 };
  const pts = [a, ...breaks.filter(t => t > a && t < b).sort((p, q) => p - q), b];
  let coarse = 0, fine = 0;
  for (let i = 0; i + 1 < pts.length; i++) { coarse += simpson(f, pts[i], pts[i + 1], n, ENDPOINT_INSET); fine += simpson(f, pts[i], pts[i + 1], 2 * n, ENDPOINT_INSET); }
  return { value: fine, estimate: Math.abs(fine - coarse) / 15 };
}

// ---------------------------------------------------------------- joint models

export const MODEL_KINDS = ['triangle', 'sum', 'gauss', 'atom'];

function triangleModel() {
  const clip = (a, b) => [Math.max(a, 0), Math.min(b, 1)];
  const massY = (a, b) => { [a, b] = clip(a, b); return b > a ? b * b - a * a : 0; };
  const joint = (x, a, b) => {           // P(X ≤ x, a ≤ Y ≤ b) = ∫_a^b 2·min(x, t) dt
    [a, b] = clip(a, b);
    if (b <= a || x <= 0) return 0;
    x = Math.min(x, 1);
    if (x <= a) return 2 * x * (b - a);
    if (x >= b) return b * b - a * a;
    return x * x - a * a + 2 * x * (b - x);
  };
  return {
    kind: 'triangle', label: 'Uniform on the triangle 0 ≤ x ≤ y ≤ 1', support: '0 ≤ x ≤ y ≤ 1, f_XY = 2 there',
    params: {}, closedForm: true, xRange: [0, 1], yRange: [0, 1], ySupport: [0, 1],
    density: (x, y) => (x >= 0 && x <= y && y <= 1 ? 2 : 0),
    fY: y => (y >= 0 && y <= 1 ? 2 * y : 0),
    fX: x => (x >= 0 && x <= 1 ? 2 * (1 - x) : 0),
    FX: x => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - (1 - x) ** 2),
    condCdf: (x, y) => (x <= 0 ? 0 : x >= y ? 1 : x / y),
    condPdf: (x, y) => (x >= 0 && x <= y ? 1 / y : 0),
    xBreaks: y => [y], yBreaks: x => [x],
    tWindow: () => [0, 1], xWindow: () => [0, 1],
    massY, stripLaw: (a, b) => { const m = massY(a, b); return { mass: m, massEstimate: 0, cdf: x => [joint(x, a, b) / m, 0] }; },
  };
}

function sumModel() {
  const clip = (a, b) => [Math.max(a, 0), Math.min(b, 1)];
  const massY = (a, b) => { [a, b] = clip(a, b); return b > a ? (b * b - a * a) / 2 + (b - a) / 2 : 0; };
  const joint = (x, a, b) => {           // ∫_a^b (x²/2 + x·t) dt for 0 ≤ x ≤ 1
    [a, b] = clip(a, b);
    if (b <= a || x <= 0) return 0;
    x = Math.min(x, 1);
    return x * x / 2 * (b - a) + x * (b * b - a * a) / 2;
  };
  return {
    kind: 'sum', label: 'f(x, y) = x + y on the unit square', support: '0 ≤ x, y ≤ 1',
    params: {}, closedForm: true, xRange: [0, 1], yRange: [0, 1], ySupport: [0, 1],
    density: (x, y) => (x >= 0 && x <= 1 && y >= 0 && y <= 1 ? x + y : 0),
    fY: y => (y >= 0 && y <= 1 ? y + 0.5 : 0),
    fX: x => (x >= 0 && x <= 1 ? x + 0.5 : 0),
    FX: x => (x <= 0 ? 0 : x >= 1 ? 1 : (x * x + x) / 2),
    condCdf: (x, y) => (x <= 0 ? 0 : x >= 1 ? 1 : (x * x / 2 + x * y) / (y + 0.5)),
    condPdf: (x, y) => (x >= 0 && x <= 1 ? (x + y) / (y + 0.5) : 0),
    xBreaks: () => [], yBreaks: () => [],
    tWindow: () => [0, 1], xWindow: () => [0, 1],
    massY, stripLaw: (a, b) => { const m = massY(a, b); return { mass: m, massEstimate: 0, cdf: x => [joint(x, a, b) / m, 0] }; },
  };
}

function gaussModel(rho) {
  const s = Math.sqrt(1 - rho * rho);
  const cond = y => gaussianModel({ rho, y });   // conditional mean ρy and variance 1 − ρ² (σx = σy = 1)
  const N = 128;
  const stripLaw = (a, b) => {
    if (!(b > a)) return { mass: 0, massEstimate: 0, cdf: () => [NaN, NaN] };
    // Simpson nodes and weights for n and 2n panels; the strip CDF is the φ-weighted average of Φ((x − ρt)/s).
    const nodes = n => { const h = (b - a) / n; return Array.from({ length: n + 1 }, (_, i) => { const t = a + i * h; return [t, (i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * h / 3 * phi(t)]; }); };
    const coarse = nodes(N), fine = nodes(2 * N);
    const mc = coarse.reduce((acc, [, w]) => acc + w, 0), mf = fine.reduce((acc, [, w]) => acc + w, 0);
    const avg = (nw, m, x) => nw.reduce((acc, [t, w]) => acc + w * normalCdf((x - rho * t) / s), 0) / m;
    return { mass: mf, massEstimate: Math.abs(mf - mc) / 15, cdf: x => { const f = avg(fine, mf, x), c = avg(coarse, mc, x); return [f, Math.abs(f - c) / 15]; } };
  };
  return {
    kind: 'gauss', label: `Standard Gaussian pair, correlation ρ = ${rho}`, support: 'the whole plane; σx = σy = 1, means 0',
    params: { rho }, closedForm: false, xRange: [-4, 4], yRange: [-3.5, 3.5], ySupport: [-Infinity, Infinity],
    density: (x, y) => phi(y) * phi((x - rho * y) / s) / s,
    fY: phi, fX: phi, FX: normalCdf,
    condCdf: (x, y) => { const g = cond(y); return normalCdf((x - g.conditionalMean) / g.conditionalSD); },
    condPdf: (x, y) => { const g = cond(y); return phi((x - g.conditionalMean) / g.conditionalSD) / g.conditionalSD; },
    xBreaks: () => [], yBreaks: () => [],
    tWindow: (x, form) => (form === 'cdf' ? [-WINDOW_SD, WINDOW_SD] : [rho * x - WINDOW_SD * s, rho * x + WINDOW_SD * s]),
    xWindow: y => [rho * y - WINDOW_SD * s, rho * y + WINDOW_SD * s],
    massY: (a, b) => stripLaw(a, b).mass, stripLaw,
  };
}

function atomModel() {
  const atoms = [{ y: 0, p: 0.5 }, { y: 1, p: 0.5 }];
  const inCell = (a, b) => atoms.filter(t => t.y >= a && t.y <= b);
  const partial = (x, k) => (k === 0 ? clamp(x, 0, 0.5) : clamp(x - 0.5, 0, 0.5)); // P(X ≤ x, Y = k)
  const massY = (a, b) => inCell(a, b).reduce((acc, t) => acc + t.p, 0);
  return {
    kind: 'atom', label: 'Two-point Y: X uniform on [0, 1], Y = 1{X > ½}', support: 'X ∈ [0, 1]; Y ∈ {0, 1}',
    params: {}, closedForm: true, xRange: [0, 1], yRange: [-0.5, 1.5], ySupport: [-Infinity, Infinity], atoms,
    fY: () => 0, fX: x => (x >= 0 && x <= 1 ? 1 : 0), FX: x => clamp(x, 0, 1),
    condCdf: (x, y) => (y === 0 ? clamp(2 * x, 0, 1) : clamp(2 * x - 1, 0, 1)),
    condPdf: (x, y) => (y === 0 ? (x >= 0 && x <= 0.5 ? 2 : 0) : (x > 0.5 && x <= 1 ? 2 : 0)),
    xBreaks: () => [0.5], yBreaks: () => [], xWindow: () => [0, 1],
    massY, stripLaw: (a, b) => { const m = massY(a, b); return { mass: m, massEstimate: 0, cdf: x => [inCell(a, b).reduce((acc, t) => acc + partial(x, t.y), 0) / m, 0] }; },
  };
}

/** Build a joint model. Throws RangeError for an unknown kind or |ρ| > RHO_MAX. */
export function makeModel({ kind = 'triangle', rho = 0.6 } = {}) {
  if (!MODEL_KINDS.includes(kind)) throw new RangeError(`Unknown model kind "${kind}".`);
  if (kind === 'gauss') {
    if (!isNum(rho) || Math.abs(rho) > RHO_MAX) throw new RangeError(`Require a finite correlation with |ρ| ≤ ${RHO_MAX}.`);
    return gaussModel(rho);
  }
  return { triangle: triangleModel, sum: sumModel, atom: atomModel }[kind]();
}

const atomAt = (model, y) => model.atoms?.find(t => Math.abs(t.y - y) < 1e-12);

/** Is the conditional law given {Y = y} determined, and how? */
export function admissible(model, y) {
  if (!isNum(y)) return { ok: false, reason: 'y must be a finite number.' };
  if (model.atoms) {
    const t = atomAt(model, y);
    return t ? { ok: true, how: 'atom', p: t.p, y: t.y }
      : { ok: false, how: 'none', reason: `P(Y = ${+y.toFixed(4)}) = 0 and Y has no density, so the conditional law given Y = y is not determined.` };
  }
  const f = model.fY(y);
  return f > 0 ? { ok: true, how: 'density', fY: f }
    : { ok: false, how: 'none', reason: `f_Y(${+y.toFixed(4)}) = 0, so f_X|Y(x | y) = f_XY(x, y)/f_Y(y) is undefined. Conditional densities are determined only where f_Y > 0.` };
}

/** Limit law F_X|Y(x | y). Throws RangeError where it is not determined (f_Y(y) = 0, or a non-atom of a discrete Y). */
export function conditionalCdf(model, x, y) {
  const A = admissible(model, y);
  if (!A.ok) throw new RangeError(A.reason);
  return model.condCdf(x, A.how === 'atom' ? A.y : y);
}
export function conditionalPdf(model, x, y) {
  const A = admissible(model, y);
  if (!A.ok) throw new RangeError(A.reason);
  return model.condPdf(x, A.how === 'atom' ? A.y : y);
}

/** The cell C_ε = [y − ε, y + ε] ∩ support of Y, and its probability. */
export function cell(model, y, eps) {
  if (!isNum(y) || !isNum(eps) || eps <= 0) throw new RangeError('Require finite y and ε > 0.');
  const [lo, hi] = model.ySupport;
  const a = Math.max(y - eps, lo), b = Math.min(y + eps, hi);
  const law = model.stripLaw(y - eps, y + eps);
  return { y, eps, a, b, oneSided: a > y - eps || b < y + eps, mass: law.mass, massEstimate: law.massEstimate, law };
}

/** Strip CDF P(X < x | Y ∈ C_ε). Throws RangeError when P(Y ∈ C_ε) = 0. */
export function stripCdf(model, x, y, eps) {
  const C = cell(model, y, eps);
  if (!(C.mass > 0)) throw new RangeError('P(Y ∈ C_ε) = 0: the strip law is undefined.');
  return C.law.cdf(x)[0];
}

/** Compare the strip law with the limit law over x: curves, and sup_x |strip − limit| over a grid plus
 *  breakpoints, refined by golden-section search next to the best grid point. A grid maximum can only
 *  underestimate a supremum; the refinement removes most of that for a locally unimodal gap. */
export function stripComparison(model, y, eps, { grid = 401 } = {}) {
  const C = cell(model, y, eps);
  const A = admissible(model, y);
  if (!(C.mass > 0)) return { cell: C, defined: false, limitDefined: A.ok, reason: 'P(Y ∈ C_ε) = 0: the strip law is undefined for this cell.' };
  const [x0, x1] = model.xRange;
  const cand = new Set(Array.from({ length: grid }, (_, i) => x0 + (x1 - x0) * i / (grid - 1)));
  for (const t of [C.a, C.b, ...model.xBreaks(y)]) if (t > x0 && t < x1) cand.add(t);
  const xs = [...cand].sort((p, q) => p - q);
  let quadErr = 0;
  const strip = x => { const [v, e] = C.law.cdf(x); quadErr = Math.max(quadErr, e); return v; };
  const yA = A.ok && A.how === 'atom' ? A.y : y;
  const limit = x => (A.ok ? model.condCdf(x, yA) : null);
  const curve = xs.map(x => ({ x, strip: strip(x), limit: limit(x) }));
  if (!A.ok) return { cell: C, defined: true, limitDefined: false, reason: A.reason, curve, quadErr };
  const gap = x => Math.abs(strip(x) - limit(x));
  let k = 0;
  curve.forEach((p, i) => { if (Math.abs(p.strip - p.limit) > Math.abs(curve[k].strip - curve[k].limit)) k = i; });
  let best = xs[k], sup = gap(best);
  let lo = xs[Math.max(0, k - 1)], hi = xs[Math.min(xs.length - 1, k + 1)];
  const g = (Math.sqrt(5) - 1) / 2;
  for (let it = 0; it < 60 && hi - lo > 1e-13; it++) {
    const c = hi - g * (hi - lo), d = lo + g * (hi - lo);
    if (gap(c) >= gap(d)) hi = d; else lo = c;
  }
  const mid = (lo + hi) / 2, gm = gap(mid);
  if (gm > sup) { sup = gm; best = mid; }
  return { cell: C, defined: true, limitDefined: true, how: A.how, curve, sup, argmax: best, quadErr, phiErr: model.kind === 'gauss' ? NORMAL_CDF_MAX_ERROR : 0 };
}

/** sup-distance for a decreasing list of half-widths. The observed order log(d₁/d₂)/log(ε₁/ε₂) uses the two
 *  smallest ε only, and only when both distances exceed the numerical floor; exact is true when the distance
 *  at the smallest ε is at or below the floor (the strip law equals the limit for small cells). */
export function rateTable(model, y, epsList, { grid = 201 } = {}) {
  const rows = epsList.map(eps => { const r = stripComparison(model, y, eps, { grid }); return { eps, sup: r.defined && r.limitDefined ? r.sup : null, oneSided: r.cell.oneSided }; });
  const floor = model.kind === 'gauss' ? 1e-6 : 1e-12;
  const [p, q] = rows.slice(-2);
  const order = p && q && p.sup > floor && q.sup > floor ? Math.log(p.sup / q.sup) / Math.log(p.eps / q.eps) : null;
  const exact = q != null && q.sup != null && q.sup <= floor;
  return { rows, order, exact, floor };
}

/** Seeded draws of (X, Y) from the model. */
export function sample(model, n, seed) {
  if (!Number.isInteger(n) || n < 1 || n > 200000) throw new RangeError('Sample count must be an integer from 1 to 200000.');
  const out = [];
  if (model.kind === 'gauss') {
    const z = createNormal(seed), r = model.params.rho, s = Math.sqrt(1 - r * r);
    for (let i = 0; i < n; i++) { const z1 = z(), z2 = z(); out.push([r * z1 + s * z2, z1]); }
    return out;
  }
  const u = createUniform(seed);
  while (out.length < n) {
    if (model.kind === 'triangle') { const y = Math.sqrt(u()); out.push([y * u(), y]); }        // f_Y = 2y, then X | Y ~ U(0, Y)
    else if (model.kind === 'sum') { const x = u(), y = u(); if (2 * u() <= x + y) out.push([x, y]); } // rejection, max density 2
    else { const x = u(); out.push([x, x > 0.5 ? 1 : 0]); }
  }
  return out;
}

/** Sorted x-values of the draws whose y lies in the cell. */
export function stripSample(points, C) {
  return points.filter(([, y]) => y >= C.a && y <= C.b).map(([x]) => x).sort((p, q) => p - q);
}

/** Kolmogorov–Smirnov distance between the empirical CDF of sorted xs and a continuous CDF. */
export function ksDistance(sortedXs, cdf) {
  const m = sortedXs.length;
  if (m === 0) return null;
  let D = 0;
  sortedXs.forEach((x, i) => { const F = cdf(x); D = Math.max(D, (i + 1) / m - F, F - i / m); });
  return D;
}
/** KS acceptance threshold c_α/√m, or null when m < KS_MIN_COUNT. */
export function ksThreshold(m, alpha = '0.05') {
  return m >= KS_MIN_COUNT ? KS_CRITICAL[alpha] / Math.sqrt(m) : null;
}

// ---------------------------------------------------------------- total probability and Bayes

/** ∫ f_X|Y(x | y) dx over the support: 1 for every admissible y. */
export function conditionalMass(model, y) {
  const A = admissible(model, y);
  if (!A.ok) throw new RangeError(A.reason);
  const yy = A.how === 'atom' ? A.y : y;
  const [a, b] = model.xWindow(yy);
  return integrate(x => model.condPdf(x, yy), a, b, { breaks: model.xBreaks(yy) });
}

/** Law of total probability, density form: f_X(x) = ∫ f_X|Y(x | t) f_Y(t) dt, or Σ_k P(Y = k) f_X|Y(x | k).
 *  The integrand is set to 0 where f_Y(t) = 0, a null set for the law of Y. */
export function reassembleDensity(model, x) {
  if (model.atoms) return { value: model.atoms.reduce((acc, t) => acc + t.p * model.condPdf(x, t.y), 0), estimate: 0 };
  const [a, b] = model.tWindow(x, 'pdf');
  return integrate(t => { const f = model.fY(t); return f > 0 ? model.condPdf(x, t) * f : 0; }, a, b, { breaks: model.yBreaks(x) });
}
/** Law of total probability, CDF form: F_X(x) = ∫ F_X|Y(x | t) f_Y(t) dt, or Σ_k P(Y = k) F_X|Y(x | k). */
export function reassembleCdf(model, x) {
  if (model.atoms) return { value: model.atoms.reduce((acc, t) => acc + t.p * model.condCdf(x, t.y), 0), estimate: 0 };
  const [a, b] = model.tWindow(x, 'cdf');
  return integrate(t => { const f = model.fY(t); return f > 0 ? model.condCdf(x, t) * f : 0; }, a, b, { breaks: model.yBreaks(x) });
}

/** Bayes: f_Y|X(y | x) = f_X|Y(x | y) f_Y(y) / f_X(x), with f_X(x) reassembled by total probability.
 *  For a discrete Y the result is the posterior pmf P(Y = k | X = x). Throws RangeError where f_X(x) = 0. */
export function posterior(model, x, ys = null) {
  const fx = reassembleDensity(model, x);
  if (!(fx.value > 1e-12)) throw new RangeError(`f_X(${+x.toFixed(4)}) = 0: x is outside the support of X, so f_Y|X(· | x) is undefined.`);
  if (model.atoms) return { discrete: true, fX: fx, pmf: model.atoms.map(t => ({ y: t.y, p: t.p * model.condPdf(x, t.y) / fx.value })) };
  const at = y => { const f = model.fY(y); return f > 0 ? model.condPdf(x, y) * f / fx.value : 0; };
  const [a, b] = model.tWindow(x, 'pdf');
  const total = integrate(at, a, b, { breaks: model.yBreaks(x) });
  return { discrete: false, fX: fx, density: at, curve: (ys ?? []).map(y => ({ y, value: at(y) })), integral: total };
}

// ---------------------------------------------------------------- Z = X + Y

export const SUM_KINDS = ['exp', 'gauss'];
/** X, Y ~ Exp(λ) independent; or X, Y standard Gaussian with correlation ρ (independent only when ρ = 0). */
export function makeSumModel({ kind = 'exp', lambda = 1, rho = 0 } = {}) {
  if (!SUM_KINDS.includes(kind)) throw new RangeError(`Unknown sum model "${kind}".`);
  if (kind === 'exp') {
    if (!isNum(lambda) || lambda <= 0 || lambda > 10) throw new RangeError('Require a rate 0 < λ ≤ 10.');
    const f = t => (t >= 0 ? lambda * Math.exp(-lambda * t) : 0);
    return {
      kind, params: { lambda }, independent: true, zRange: [0, 10 / lambda],
      label: `X, Y independent Exp(${lambda})`, trueLaw: `Gamma(2, ${lambda})`,
      fX: f, fY: f, condX: (x, t) => f(x),
      trueDensity: z => (z >= 0 ? lambda * lambda * z * Math.exp(-lambda * z) : 0),
      trueCdf: z => (z <= 0 ? 0 : 1 - Math.exp(-lambda * z) * (1 + lambda * z)),
      convWindow: z => [0, Math.max(z, 0)], condWindow: z => [0, Math.max(z, 0)],
    };
  }
  if (!isNum(rho) || Math.abs(rho) > RHO_MAX) throw new RangeError(`Require |ρ| ≤ ${RHO_MAX}.`);
  const s = Math.sqrt(1 - rho * rho), v = 2 * (1 + rho), sz = Math.sqrt(v);
  return {
    kind, params: { rho }, independent: rho === 0, zRange: [-4 * sz, 4 * sz],
    label: `X, Y standard Gaussian, ρ = ${rho}`, trueLaw: `N(0, 2(1 + ρ)) = N(0, ${+v.toFixed(4)})`,
    fX: phi, fY: phi, condX: (x, t) => phi((x - rho * t) / s) / s,
    trueDensity: z => phi(z / sz) / sz, trueCdf: z => normalCdf(z / sz),
    // φ(z − t)φ(t) ∝ N(t; z/2, ½); f_X|Y(z − t | t) f_Y(t) ∝ N(t; z/2, (1 − ρ)/2)
    convWindow: z => [z / 2 - WINDOW_SD * Math.SQRT1_2, z / 2 + WINDOW_SD * Math.SQRT1_2],
    condWindow: z => { const w = WINDOW_SD * Math.sqrt((1 - rho) / 2); return [z / 2 - w, z / 2 + w]; },
  };
}
/** Convolution formula f_X * f_Y(z) = ∫ f_X(z − t) f_Y(t) dt: the law of X + Y only when X ⫫ Y. */
export function convolutionDensity(sm, z) {
  const [a, b] = sm.convWindow(z);
  return integrate(t => sm.fX(z - t) * sm.fY(t), a, b);
}
/** Conditioning on Y: f_Z(z) = ∫ f_X|Y(z − t | t) f_Y(t) dt, valid with or without independence. */
export function conditioningDensity(sm, z) {
  const [a, b] = sm.condWindow(z);
  return integrate(t => sm.condX(z - t, t) * sm.fY(t), a, b);
}
/** Seeded draws of Z = X + Y. */
export function sampleSum(sm, n, seed) {
  if (!Number.isInteger(n) || n < 1 || n > 200000) throw new RangeError('Sample count must be an integer from 1 to 200000.');
  const out = new Array(n);
  if (sm.kind === 'exp') {
    const u = createUniform(seed), L = sm.params.lambda;
    for (let i = 0; i < n; i++) out[i] = -Math.log(1 - u()) / L - Math.log(1 - u()) / L;
  } else {
    const z = createNormal(seed), r = sm.params.rho, s = Math.sqrt(1 - r * r);
    for (let i = 0; i < n; i++) { const z1 = z(), z2 = z(); out[i] = z1 + r * z1 + s * z2; }
  }
  return out;
}
/** Curves of the three densities on a z grid and the largest gaps to the true density. */
export function sumComparison(sm, points = 241) {
  const [z0, z1] = sm.zRange;
  let gapConv = 0, gapCond = 0, est = 0;
  const curve = Array.from({ length: points }, (_, i) => {
    const z = z0 + (z1 - z0) * i / (points - 1), t = sm.trueDensity(z), cv = convolutionDensity(sm, z), cd = conditioningDensity(sm, z);
    gapConv = Math.max(gapConv, Math.abs(cv.value - t)); gapCond = Math.max(gapCond, Math.abs(cd.value - t)); est = Math.max(est, cv.estimate, cd.estimate);
    return { z, true: t, conv: cv.value, cond: cd.value };
  });
  return { curve, gapConv, gapCond, estimate: est };
}

// ---------------------------------------------------------------- practice: a posterior and a convolution

function lcg(seed) { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
const pick = (r, xs) => xs[Math.floor(r() * xs.length)];
/** Signal alphabets, Gaussian noise standard deviations, uniform-noise half-widths and uniform widths. The half-widths
 *  are odd multiples of 0.25, so an observation on the 0.1 grid never lies exactly on the edge of a uniform window. */
export const SIGNAL_SETS = Object.freeze([[-1, 1], [0, 1], [0, 2], [-1, 0, 1], [0, 1, 2]]);
export const NOISE_SIGMAS = Object.freeze([0.5, 0.8, 1, 1.5]);
export const NOISE_HALF_WIDTHS = Object.freeze([0.75, 1.25, 1.75]);
export const UNIFORM_WIDTHS = Object.freeze([1, 2, 3, 4, 5]);

/** Density of the noise N at t: N(0, σ²), or uniform on [−c, c]. */
export function noiseDensity(noise, t) {
  if (noise.kind === 'gauss') return Math.exp(-t * t / (2 * noise.sigma * noise.sigma)) / (noise.sigma * Math.sqrt(2 * Math.PI));
  return Math.abs(t) <= noise.c ? 1 / (2 * noise.c) : 0;
}
/** Density of U + V for independent U ~ U[0, a], V ~ U[0, b]: (1/(ab))·length of [max(0, z − a), min(b, z)]. */
export function trapezoidDensity(a, b, z) { const len = Math.min(b, z) - Math.max(0, z - a); return len > 0 ? len / (a * b) : 0; }
/** Posterior pmf of S given X = x for X = S + N: prior × likelihood, normalised by f_X(x). */
export function signalPosterior(values, prior, noise, x) {
  const lik = values.map(s => noiseDensity(noise, x - s)), joint = lik.map((l, i) => prior[i] * l), fx = joint.reduce((p, q) => p + q, 0);
  if (!(fx > 0)) throw new RangeError('f_X(x) = 0: the observation is impossible.');
  return { lik, joint, fx, post: joint.map(j => j / fx) };
}

/** Practice: (a) the posterior of a discrete signal seen once through Gaussian or uniform noise, (b) the density of a
 *  sum of two independent uniforms with different widths at a point on a rising edge, the flat top or a falling edge. */
export function practiceProblem(seed) {
  const r = lcg(seed * 2654435761);
  const values = pick(r, SIGNAL_SETS), weights = values.map(() => 1 + Math.floor(r() * 4)), W = weights.reduce((p, q) => p + q, 0);
  const noise = r() < 0.5 ? { kind: 'gauss', sigma: pick(r, NOISE_SIGMAS) } : { kind: 'uniform', c: pick(r, NOISE_HALF_WIDTHS) };
  const kmax = noise.kind === 'gauss' ? 10 : Math.floor(noise.c * 10), k = Math.floor(r() * (2 * kmax + 1)) - kmax;
  const x = Math.round((pick(r, values) + k / 10) * 10) / 10;
  const K = values.length, iA = Math.floor(r() * K), iB = (iA + 1 + Math.floor(r() * (K - 1))) % K;
  const prior = weights.map(w => w / W), B = signalPosterior(values, prior, noise, x);
  const a = pick(r, UNIFORM_WIDTHS), b = pick(r, UNIFORM_WIDTHS.filter(w => w !== a)), m = Math.min(a, b), M = Math.max(a, b);
  const region = pick(r, ['rise', 'flat', 'fall']), [lo, hi] = region === 'rise' ? [0, m] : region === 'flat' ? [m, M] : [M, a + b];
  const grid = []; for (let t = lo + 0.25; t < hi - 1e-9; t += 0.25) grid.push(Math.round(t * 100) / 100);
  const z = pick(r, grid);
  return { values, weights, W, prior, noise, x, iA, iB, ...B, a, b, z, region, answers: { p1: B.post[iA], p2: B.post[iB], f: trapezoidDensity(a, b, z) } };
}

// ---------------------------------------------------------------- practice text, grading and form fields

const minus = s => String(s).replace(/-/g, '−');
const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
/** Four decimals, or four significant digits in scientific form for a small positive likelihood. */
const sig = v => (v === 0 ? '0' : v > 0 && v < 1e-3 ? minus(v.toExponential(3)).replace('e', ' × 10^') : fmt(v, 4));
const num = v => minus(String(v));
const noiseText = n => (n.kind === 'gauss' ? `Gaussian, N ~ N(0, σ²) with σ = ${num(n.sigma)}` : `uniform on [−${num(n.c)}, ${num(n.c)}]`);
const likText = n => (n.kind === 'gauss' ? `f_N(t) = exp(−t²/(2σ²))/(σ√(2π)) with σ = ${num(n.sigma)}` : `f_N(t) = 1/(2·${num(n.c)}) = ${fmt(1 / (2 * n.c), 4)} for |t| ≤ ${num(n.c)}, and 0 otherwise`);
const REGION_TEXT = { rise: 'on the rising edge, where f_Z(z) = z/(ab)', flat: 'on the flat top, where f_Z(z) = min(a, b)/(ab) = 1/max(a, b)', fall: 'on the falling edge, where f_Z(z) = (a + b − z)/(ab)' };

export function problemText(P) {
  const pr = P.values.map((s, i) => `P(S = ${num(s)}) = ${P.weights[i]}/${P.W}`).join(', '), sA = num(P.values[P.iA]), sB = num(P.values[P.iB]), x = num(P.x);
  return `(a) A signal S takes the values ${P.values.map(num).join(', ')} with ${pr}. It is observed once as X = S + N, where N is independent of S and ${noiseText(P.noise)}. Given the observation X = ${x}, find p₁ = P(S = ${sA} | X = ${x}) and p₂ = P(S = ${sB} | X = ${x}). (b) U ~ U[0, ${P.a}] and V ~ U[0, ${P.b}] are independent. Find the density of Z = U + V at z₀ = ${num(P.z)}.`;
}
export function solutionText(P) {
  const x = num(P.x), terms = P.values.map((s, i) => `f_N(${x} − ${s < 0 ? `(${num(s)})` : num(s)}) = ${sig(P.lik[i])}`).join(', ');
  const sum = P.values.map((s, i) => `${P.weights[i]}/${P.W}·${sig(P.lik[i])}`).join(' + ');
  const pmf = P.values.map((s, i) => `P(S = ${num(s)} | X = ${x}) = ${fmt(P.post[i], 4)}`).join(', ');
  const lo = Math.max(0, P.z - P.a), hi = Math.min(P.b, P.z), z = num(P.z);
  return [
    `(a) Likelihood. Given S = s, X = s + N with N independent of S, so f_X|S(x | s) = f_N(x − s), where ${likText(P.noise)}. At x = ${x}: ${terms}.`,
    `Total probability: f_X(${x}) = Σ_s P(S = s)·f_X|S(${x} | s) = ${sum} = ${sig(P.fx)}.`,
    `Bayes: P(S = s | X = ${x}) = P(S = s)·f_X|S(${x} | s)/f_X(${x}). The posterior pmf is ${pmf}; it sums to 1. So p₁ = ${fmt(P.answers.p1, 4)} and p₂ = ${fmt(P.answers.p2, 4)}.`,
    `(b) Condition on V = v: given V = v, Z = U + v has density f_U(z − v) = 1/${P.a} for v ≤ z ≤ v + ${P.a}. Total probability gives f_Z(z) = ∫ f_U(z − v) f_V(v) dv = (1/(${P.a}·${P.b}))·length of {v ∈ [0, ${P.b}] : z − ${P.a} ≤ v ≤ z}. At z₀ = ${z} that set is [${num(lo)}, ${num(hi)}], of length ${num(Math.round((hi - lo) * 100) / 100)}, so f_Z(${z}) = ${num(Math.round((hi - lo) * 100) / 100)}/${P.a * P.b} = ${fmt(P.answers.f, 4)}. The density is a trapezoid, and z₀ lies ${REGION_TEXT[P.region]}.`,
  ];
}
export function grade(answers, raw) { return ['p1', 'p2', 'f'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 1e-3; }); }
export const PRACTICE_FIELDS = [
  { id: 'ans-p1', label: '(a) p₁' },
  { id: 'ans-p2', label: '(a) p₂' },
  { id: 'ans-f', label: '(b) f_Z(z₀)' },
];
/** Raw strings, in PRACTICE_FIELDS order, that grade() accepts as fully correct. */
export function answerKey(P) { return [String(P.answers.p1), String(P.answers.p2), String(P.answers.f)]; }
