/** Gaussian vectors: every projection is Gaussian. Scalar Gaussians with σ² ≥ 0 and their characteristic functions,
 *  X = μ + PZ for a learner-built PSD R, singular covariances, the density with √det R, independence and diagonal R,
 *  affine maps, and a sign-flipped pair with Gaussian marginals that is not jointly Gaussian. Original models for
 *  ENEE 620 Lectures 18–20. Pure functions, no DOM.
 *
 *  Conventions: F(x) = P(X < x), as in the lectures (left-continuous). Vectors are 2-D; R = [[r11, r12], [r12, r22]].
 */
import { erfc } from './tail-engine.js';
import { createNormal } from './prng.js';

export const Phi = x => (x === Infinity ? 1 : x === -Infinity ? 0 : 0.5 * erfc(-x / Math.SQRT2));
export const phi = x => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
const TOL = 1e-12;

// ---------------------------------------------------------------- 2 × 2 algebra

export const matR = (r11, r12, r22) => [[r11, r12], [r12, r22]];
export const det = M => M[0][0] * M[1][1] - M[0][1] * M[1][0];
export const mulMV = (M, v) => [M[0][0] * v[0] + M[0][1] * v[1], M[1][0] * v[0] + M[1][1] * v[1]];
export const mulMM = (A, B) => [[A[0][0] * B[0][0] + A[0][1] * B[1][0], A[0][0] * B[0][1] + A[0][1] * B[1][1]], [A[1][0] * B[0][0] + A[1][1] * B[1][0], A[1][0] * B[0][1] + A[1][1] * B[1][1]]];
export const transpose = M => [[M[0][0], M[1][0]], [M[0][1], M[1][1]]];
export const quad = (a, M, b = a) => a[0] * (M[0][0] * b[0] + M[0][1] * b[1]) + a[1] * (M[1][0] * b[0] + M[1][1] * b[1]);

/** Eigenvalues λ₁ ≥ λ₂ and orthonormal eigenvectors (columns of U) of a symmetric 2 × 2 matrix. */
export function eig(R) {
  const a = R[0][0], b = R[0][1], d = R[1][1], m = (a + d) / 2, s = Math.hypot((a - d) / 2, b), l1 = m + s, l2 = m - s;
  const th = 0.5 * Math.atan2(2 * b, a - d), u1 = [Math.cos(th), Math.sin(th)], u2 = [-Math.sin(th), Math.cos(th)];
  return { values: [l1, l2], U: [[u1[0], u2[0]], [u1[1], u2[1]]], angle: th };
}
/** PSD check, rank and the factor P with R = P diag(I_r, 0) Pᵀ (P invertible: √λᵢ uᵢ for λᵢ > 0, uᵢ otherwise). */
export function factor(R) {
  if (Math.abs(R[0][1] - R[1][0]) > TOL) throw new RangeError('R must be symmetric.');
  const scale = Math.max(1, Math.abs(R[0][0]), Math.abs(R[1][1])), E = eig(R), zero = v => Math.abs(v) <= 1e-9 * scale;
  if (E.values[1] < 0 && !zero(E.values[1])) throw new RangeError(`R is not positive semidefinite: an eigenvalue is ${E.values[1].toFixed(4)} < 0 (need r12² ≤ r11·r22 and r11, r22 ≥ 0).`);
  const lam = E.values.map(v => (zero(v) ? 0 : v)), rank = lam.filter(v => v > 0).length;
  const col = i => { const k = lam[i] > 0 ? Math.sqrt(lam[i]) : 1; return [E.U[0][i] * k, E.U[1][i] * k]; }, c1 = col(0), c2 = col(1);
  return { values: lam, U: E.U, rank, P: [[c1[0], c2[0]], [c1[1], c2[1]]], det: rank < 2 ? 0 : det(R) };
}

// ---------------------------------------------------------------- presets

export const PRESETS = {
  tilted: { label: 'Tilted: r11 = 2.5, r12 = −0.9, r22 = 1.2 (rank 2)', R: [2.5, -0.9, 1.2], mu: [0.5, 1] },
  line: { label: 'On a line: r11 = 1, r12 = −1.5, r22 = 2.25 (rank 1)', R: [1, -1.5, 2.25], mu: [0.5, 1] },
  flat: { label: 'Constant second coordinate: r11 = 2.25, r22 = 0 (rank 1)', R: [2.25, 0, 0], mu: [0.5, 1] },
  diagonal: { label: 'Diagonal: r11 = 1.69, r22 = 0.64 (independent coordinates)', R: [1.69, 0, 0.64], mu: [0.5, 1] },
  point: { label: 'R = 0: a point mass at μ (rank 0)', R: [0, 0, 0], mu: [0.5, 1] },
};
/** The Gaussian used in section 01. */
export const PROJ_GAUSS = { R: matR(2.5, -0.9, 1.2), mu: [0.5, 1] };

// ---------------------------------------------------------------- sampling X = μ + P diag(I_r, 0) Z

export function sampleGaussian(mu, R, n, seed) {
  const F = factor(R), z = createNormal(seed), out = [];
  for (let k = 0; k < n; k++) {
    const z1 = z(), z2 = z(), w = [F.values[0] > 0 ? z1 : 0, F.values[1] > 0 ? z2 : 0], v = mulMV(F.P, w);
    out.push([mu[0] + v[0], mu[1] + v[1]]);
  }
  return out;
}
export function sampleStats(xs) {
  const n = xs.length, m = [0, 1].map(i => xs.reduce((s, x) => s + x[i], 0) / n);
  const c = (i, j) => xs.reduce((s, x) => s + (x[i] - m[i]) * (x[j] - m[j]), 0) / (n - 1);
  return { mean: m, cov: matR(c(0, 0), c(0, 1), c(1, 1)) };
}
/** Largest distance of a sample from μ + range(R): along the null directions of R. */
export function offSubspace(xs, mu, R) {
  const F = factor(R), nulls = [0, 1].filter(i => F.values[i] === 0).map(i => [F.U[0][i], F.U[1][i]]);
  let worst = 0; for (const x of xs) for (const u of nulls) worst = Math.max(worst, Math.abs((x[0] - mu[0]) * u[0] + (x[1] - mu[1]) * u[1]));
  return worst;
}

// ---------------------------------------------------------------- density

export function density(x, mu, R) {
  const D = det(R); if (!(D > 0)) return NaN;
  const Ri = [[R[1][1] / D, -R[0][1] / D], [-R[1][0] / D, R[0][0] / D]], d = [x[0] - mu[0], x[1] - mu[1]];
  return Math.exp(-0.5 * quad(d, Ri)) / (2 * Math.PI * Math.sqrt(D));
}
/** ∫∫ f over the box μ ± 9 sd by the midpoint rule on a G × G grid (G = 600 gives about 1e−9 for these covariances). */
export function densityIntegral(mu, R, G = 600) {
  const s = [Math.sqrt(R[0][0]), Math.sqrt(R[1][1])], h = s.map(v => (18 * v) / G); let sum = 0;
  for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) sum += density([mu[0] - 9 * s[0] + (i + 0.5) * h[0], mu[1] - 9 * s[1] + (j + 0.5) * h[1]], mu, R);
  return sum * h[0] * h[1];
}
/** max |f(x, y) − f₁(x)f₂(y)| over a grid, with f₁, f₂ the N(μᵢ, rᵢᵢ) marginal densities. */
export function factorGap(mu, R, G = 81) {
  const s = [Math.sqrt(R[0][0]), Math.sqrt(R[1][1])]; let worst = 0;
  for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) {
    const x = mu[0] + s[0] * (-4 + (8 * i) / (G - 1)), y = mu[1] + s[1] * (-4 + (8 * j) / (G - 1));
    const f1 = phi((x - mu[0]) / s[0]) / s[0], f2 = phi((y - mu[1]) / s[1]) / s[1]; worst = Math.max(worst, Math.abs(density([x, y], mu, R) - f1 * f2));
  }
  return worst;
}

// ---------------------------------------------------------------- the scalar case and its CF

export const cf = (u, mu, s2) => { const m = Math.exp(-s2 * u * u / 2); return { re: m * Math.cos(u * mu), im: m * Math.sin(u * mu) }; };
/** ∫|φ(u)|du = √(2π/σ²); infinite for σ² = 0, so the inversion formula for a density does not apply. */
export const cfL1 = s2 => (s2 > 0 ? Math.sqrt((2 * Math.PI) / s2) : Infinity);
/** F(x) = P(X < x) for X ~ N(μ, σ²), σ² ≥ 0: a unit step at μ (left-continuous) when σ² = 0. */
export const scalarCdf = (x, mu, s2) => (s2 > 0 ? Phi((x - mu) / Math.sqrt(s2)) : x > mu ? 1 : 0);

// ---------------------------------------------------------------- the sign-flipped pair

/** X₁ = Z; X₂ = Z when |Z| ≤ c and −Z when |Z| > c. Both coordinates are N(0, 1). */
export function sampleFlip(c, n, seed) { const z = createNormal(seed), out = []; for (let k = 0; k < n; k++) { const v = z(); out.push([v, Math.abs(v) <= c ? v : -v]); } return out; }
/** E[Z²; |Z| ≤ c] = 2Φ(c) − 1 − 2cφ(c). */
export const innerSecond = c => 2 * Phi(c) - 1 - 2 * c * phi(c);
/** corr(X₁, X₂) = E[Z²; |Z| ≤ c] − E[Z²; |Z| > c] = 2E[Z²; |Z| ≤ c] − 1. */
export const flipCorr = c => 2 * innerSecond(c) - 1;
/** The c > 0 at which the pair is uncorrelated (bisection; about 1.538). */
export const C_STAR = (() => { let lo = 0.5, hi = 3; for (let k = 0; k < 200; k++) { const m = (lo + hi) / 2; if (flipCorr(m) < 0) lo = m; else hi = m; } return (lo + hi) / 2; })();
/** P(aZ < t, Z ∈ S) for S = [−c, c] (inner) or its complement (outer), exactly. */
function piece(a, t, c, inner) {
  const mass = inner ? 2 * Phi(c) - 1 : 2 * Phi(-c);
  if (a === 0) return t > 0 ? mass : 0;
  const q = t / a; // aZ < t ⇔ Z < q (a > 0) or Z > q (a < 0)
  if (inner) return a > 0 ? Math.max(0, Phi(Math.min(q, c)) - Phi(-c)) : Math.max(0, Phi(c) - Phi(Math.max(q, -c)));
  return a > 0 ? Phi(Math.min(q, -c)) + Math.max(0, Phi(q) - Phi(c)) : 1 - Phi(Math.max(q, c)) + Math.max(0, Phi(-c) - Phi(q));
}
const alpha = deg => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
export { alpha };
/** The exact law of αᵀX for the flip pair: F(t) = P(αᵀX < t), mean 0, variance, and any atom at 0. */
export function flipProjection(deg, c) {
  const [a1, a2] = alpha(deg), a = a1 + a2, b = a1 - a2, near = v => (Math.abs(v) < 1e-12 ? 0 : v), A = near(a), B = near(b);
  const variance = a1 * a1 + a2 * a2 + 2 * a1 * a2 * flipCorr(c);
  const atom = (A === 0 ? 2 * Phi(c) - 1 : 0) + (B === 0 ? 2 * Phi(-c) : 0);
  return { mean: 0, variance, atom, cdf: t => piece(A, t, c, true) + piece(B, t, c, false) };
}
/** The Gaussian projection: αᵀX ~ N(αᵀμ, αᵀRα), F(t) = P(αᵀX < t). */
export function gaussProjection(deg, mu, R) {
  const al = alpha(deg), m = al[0] * mu[0] + al[1] * mu[1], v = Math.max(0, quad(al, R));
  return { mean: m, variance: v, atom: v === 0 ? 1 : 0, cdf: t => scalarCdf(t, m, v) };
}
/** sup_t |F(t) − F_N(t)| against the normal law with the same mean and variance (checked on a fine grid and at both sides of every atom). */
export function normalDistance(law, G = 4001) {
  const sd = Math.sqrt(law.variance), ref = t => scalarCdf(t, law.mean, law.variance); if (!(sd > 0)) return 0;
  let worst = 0; const pts = Array.from({ length: G }, (_, i) => law.mean + sd * (-6 + (12 * i) / (G - 1)));
  if (law.atom > 0) pts.push(law.mean, law.mean + 1e-12 * sd);
  for (const t of pts) worst = Math.max(worst, Math.abs(law.cdf(t) - ref(t)));
  return worst;
}
/** Empirical F_n(t) = #{x < t}/n of the projections. */
/** αᵀx for each sample; values within 1e−12 of 0 are set to 0, so an atom at 0 is not split by rounding. */
export const project = (xs, deg) => { const al = alpha(deg); return xs.map(x => { const v = al[0] * x[0] + al[1] * x[1]; return Math.abs(v) < 1e-12 ? 0 : v; }); };
/** Kolmogorov distance between the empirical law and F, tie-aware: at each distinct value v compare #{x < v}/n with F(v)
 *  and #{x ≤ v}/n with F(v+). */
export function ks(values, cdf) {
  const s = values.slice().sort((p, q) => p - q), n = s.length; let d = 0, i = 0;
  while (i < n) { const v = s[i]; let j = i; while (j < n && s[j] === v) j++; d = Math.max(d, Math.abs(cdf(v) - i / n), Math.abs(cdf(v + 1e-12 * (1 + Math.abs(v))) - j / n)); i = j; }
  return d;
}
/** For the flip pair at any c: P(|X₁| ≤ 1, |X₂| ≤ 1) = P(|Z| ≤ 1), since |X₂| = |X₁|, against P(|X₁| ≤ 1)P(|X₂| ≤ 1). */
export function flipDependence() { const p = 2 * Phi(1) - 1; return { joint: p, product: p * p }; }

// ---------------------------------------------------------------- affine maps

export const affine = (A, b, mu, R) => ({ mu: [mulMV(A, mu)[0] + b[0], mulMV(A, mu)[1] + b[1]], R: mulMM(mulMM(A, R), transpose(A)) });
export const applyAffine = (A, b, xs) => xs.map(x => { const v = mulMV(A, x); return [v[0] + b[0], v[1] + b[1]]; });

// ---------------------------------------------------------------- practice

const pick = (r, xs) => xs[Math.floor(r() * xs.length)];
function lcg(seed) { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
const P_R = [[3, 1, 2], [2, -1, 5], [3, 1.5, 1], [5, -2, 2], [2, 1, 3], [3, -1, 5]];
/** Given μ and R, Y₁ = αᵀX and Y₂ = βᵀX: E Y₁, var Y₁ and cov(Y₁, Y₂). */
export function practiceProblem(seed) {
  const r = lcg(seed * 2654435761), [r11, r12, r22] = pick(r, P_R), mu = pick(r, [[0, 2], [1, 1], [-1, 3], [2, 0]]), al = pick(r, [[1, 1], [1, -2], [2, 1]]), be = pick(r, [[1, 0], [0, 1], [1, -1]]);
  const R = matR(r11, r12, r22);
  return { R, mu, al, be, answers: { mean: al[0] * mu[0] + al[1] * mu[1], variance: quad(al, R), cov: quad(al, R, be) } };
}

// ---------------------------------------------------------------- practice text, grading and answer fields
// (moved from joint-gaussian.js so other pages can import them without the DOM controller)

const minus = s => String(s).replace(/-/g, '−');
const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const vec = (v, d = 3) => `(${fmt(v[0], d)}, ${fmt(v[1], d)})`;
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
/** One entry per answer control of the lesson practice form, in the order grade() reads raw. */
export const PRACTICE_FIELDS = [
  { id: 'ans-mean', label: 'E Y₁' },
  { id: 'ans-var', label: 'var Y₁' },
  { id: 'ans-cov', label: 'cov(Y₁, Y₂)' },
];
/** The raw strings, in PRACTICE_FIELDS order, that grade() accepts as fully correct. */
export function answerKey(P) { return [String(P.answers.mean), String(P.answers.variance), String(P.answers.cov)]; }
