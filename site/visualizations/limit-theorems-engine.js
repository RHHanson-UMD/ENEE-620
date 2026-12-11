/** Laws of large numbers and the central limit theorem: running sample means, the Chebyshev weak law, the
 *  path view of the strong law, the standardized sum against the normal CDF, and the cases where the hypotheses
 *  fail. Original laws and parameters. Pure functions, no DOM.
 *
 *  X₁, X₂, … are i.i.d.; S_n = X₁ + … + X_n and X̄_n = S_n / n. A CDF is F(x) = P(X < x) (left-continuous);
 *  empirical CDFs follow the same convention. Simulations use the seeded generator in prng.js.
 */
import { createUniform } from './prng.js';
import { normalCdf } from './numerics.js';
import { lgamma } from './staircase-engine.js';

/** Notation used in readouts and practice text, kept in one place. */
export const SYMBOLS = { mean: 'X̄_n', sum: 'S_n', std: 'Z_n', Phi: 'Φ' };

// ---------------------------------------------------------------- laws

const ALPHA = 1.5; // Pareto index: E X = α/(α − 1) = 3, E X² = ∞
/** Each law: mean (NaN when E|X| = ∞), variance (∞ allowed), E|X|, a sampler from a uniform draw on [0, 1),
 *  the centre used for the ε-band (the mean, or the median when there is no mean), and the exponent β in
 *  "the spread of X̄_n scales like n^β". */
export const LAWS = {
  uniform: { label: 'Uniform on [0, 2]', mean: 1, variance: 1 / 3, absMean: 1, draw: u => 2 * u, center: 1, beta: -0.5 },
  exponential: { label: 'Exponential, mean 1', mean: 1, variance: 1, absMean: 1, draw: u => -Math.log(1 - u), center: 1, beta: -0.5 },
  bernoulli: { label: 'Bernoulli, p = 0.2', mean: 0.2, variance: 0.16, absMean: 0.2, draw: u => (u < 0.2 ? 1 : 0), center: 0.2, beta: -0.5 },
  pareto: { label: 'Pareto, index 1.5, minimum 1 (variance ∞)', mean: ALPHA / (ALPHA - 1), variance: Infinity, absMean: ALPHA / (ALPHA - 1), draw: u => (1 - u) ** (-1 / ALPHA), center: ALPHA / (ALPHA - 1), beta: 1 / ALPHA - 1 },
  cauchy: { label: 'Standard Cauchy (no mean)', mean: NaN, variance: Infinity, absMean: Infinity, draw: u => Math.tan(Math.PI * (u - 0.5)), center: 0, beta: 0 },
};
/** The laws with finite variance: the ones the central limit theorem section offers. */
export const CLT_LAWS = ['uniform', 'exponential', 'bernoulli'];
export function law(key) { const L = LAWS[key]; if (!L) throw new RangeError(`Unknown law ${key}.`); return { key, ...L }; }

/** Which hypotheses hold, and what follows. */
export function hypotheses(key) {
  const L = law(key), meanFinite = Number.isFinite(L.absMean), varFinite = Number.isFinite(L.variance);
  return { L, meanFinite, varFinite, weak: meanFinite, strong: meanFinite, clt: varFinite, beta: L.beta };
}

// ---------------------------------------------------------------- the weak law

/** Chebyshev's bound on P(|X̄_n − μ| ≥ ε): min(1, σ²/(nε²)); NaN when σ² = ∞ (no bound). */
export function chebyshevBound(variance, n, eps) {
  if (!(n >= 1) || !(eps > 0)) throw new RangeError('Need n ≥ 1 and ε > 0.');
  return Number.isFinite(variance) ? Math.min(1, variance / (n * eps * eps)) : NaN;
}
/** For the standard Cauchy law X̄_n is standard Cauchy for every n, so P(|X̄_n| ≥ ε) = 1 − (2/π) arctan ε. */
export const cauchyTail = eps => 1 - (2 / Math.PI) * Math.atan(eps);

/** M independent paths of the running mean X̄_1, …, X̄_N. means[p·N + (n − 1)] = X̄_n on path p. */
export function simulatePaths(key, { paths = 200, steps = 2000, seed = 1 } = {}) {
  const L = law(key), r = createUniform(seed >>> 0), means = new Float64Array(paths * steps);
  for (let p = 0; p < paths; p++) { let s = 0; for (let n = 1; n <= steps; n++) { s += L.draw(r()); means[p * steps + n - 1] = s / n; } }
  return { key, M: paths, N: steps, means };
}
/** outsideAt[n] = fraction of paths with |X̄_n − c| ≥ ε (the weak-law view, one n at a time);
 *  outsideAfter[n] = fraction of paths with |X̄_m − c| ≥ ε for some m in [n, N] (the strong-law view, within the horizon). */
export function bandStats(sim, center, eps) {
  const { M, N, means } = sim, at = new Float64Array(N + 1), last = new Int32Array(M);
  for (let p = 0; p < M; p++) for (let n = 1; n <= N; n++) if (Math.abs(means[p * N + n - 1] - center) >= eps) { at[n]++; last[p] = n; }
  const after = new Float64Array(N + 2);
  for (const l of last) after[l]++;
  for (let n = N - 1; n >= 1; n--) after[n] += after[n + 1];
  for (let n = 1; n <= N; n++) { at[n] /= M; after[n] /= M; }
  return { outsideAt: at, outsideAfter: after.subarray(0, N + 1) };
}

// ---------------------------------------------------------------- the central limit theorem

/** R independent copies of Z_n = (S_n − nμ)/(σ√n), sorted ascending. Finite-variance laws only. */
export function standardizedSums(key, n, { reps = 4000, seed = 1 } = {}) {
  const L = law(key);
  if (!Number.isFinite(L.variance)) throw new RangeError('Z_n needs a finite variance.');
  const r = createUniform(seed >>> 0), out = new Float64Array(reps), sd = Math.sqrt(L.variance * n);
  for (let k = 0; k < reps; k++) { let s = 0; for (let i = 0; i < n; i++) s += L.draw(r()); out[k] = (s - n * L.mean) / sd; }
  return out.sort();
}
/** Number of entries of a sorted array that are < x (binary search). */
export function countLess(sorted, x) { let lo = 0, hi = sorted.length; while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < x) lo = m + 1; else hi = m; } return lo; }
/** Empirical CDF in the page's convention: F̂(x) = #{Z_i < x}/R. */
export const ecdf = (sorted, x) => countLess(sorted, x) / sorted.length;
/** Kolmogorov distance sup_x |F̂(x) − F(x)| for a continuous F, and a point where it is attained.
 *  Between order statistics F̂ is constant, so the supremum is reached next to some Z_(i): there F̂ takes the
 *  values i/R (just before or at) and (i + 1)/R (just after). With ties the extremes of the run are the endpoints. */
export function kolmogorov(sorted, F = normalCdf) {
  const R = sorted.length; let D = 0, at = NaN;
  for (let i = 0; i < R; i++) { const f = F(sorted[i]), d = Math.max(Math.abs(i / R - f), Math.abs((i + 1) / R - f)); if (d > D) { D = d; at = sorted[i]; } }
  return { D, at };
}
/** Exact P(Z_n < x) where the law of S_n is known in closed form: Gamma(n, 1) for the exponential law, and
 *  Binomial(n, 0.2) for the Bernoulli law. NaN for the other laws. */
export function exactLess(key, n, x) {
  const L = law(key), t = n * L.mean + x * Math.sqrt(L.variance * n);
  if (key === 'exponential') {
    if (t <= 0) return 0;
    let q = 0; for (let k = 0; k < n; k++) q += Math.exp(-t + k * Math.log(t) - lgamma(k + 1));
    return Math.min(1, Math.max(0, 1 - q));
  }
  if (key === 'bernoulli') {
    const p = 0.2, kmax = Math.min(n, Math.ceil(t) - 1); let s = 0;
    for (let k = 0; k <= kmax; k++) s += Math.exp(lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1) + k * Math.log(p) + (n - k) * Math.log(1 - p));
    return Math.min(1, s);
  }
  return NaN;
}

// ---------------------------------------------------------------- spread of the sample mean

/** Type-7 quantile of a sorted array. */
export function quantile(sorted, q) { const h = (sorted.length - 1) * q, i = Math.floor(h); return i + 1 < sorted.length ? sorted[i] + (h - i) * (sorted[i + 1] - sorted[i]) : sorted[i]; }
export const SPREAD_NS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000];
/** Interquartile range of X̄_n across the paths, at each n in SPREAD_NS (n ≤ N). */
export function spreadCurve(sim, ns = SPREAD_NS) {
  return ns.filter(n => n <= sim.N).map(n => {
    const col = new Float64Array(sim.M); for (let p = 0; p < sim.M; p++) col[p] = sim.means[p * sim.N + n - 1];
    col.sort(); return { n, iqr: quantile(col, 0.75) - quantile(col, 0.25) };
  });
}
/** Least-squares slope of log IQR against log n, over the points with n ≥ nMin. */
export function fitSlope(points, nMin = 10) {
  const pts = points.filter(p => p.n >= nMin && p.iqr > 0).map(p => [Math.log(p.n), Math.log(p.iqr)]);
  const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  return pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
}
/** Reference IQR of X̄_n: 2·z₀.₇₅·σ/√n from the CLT for finite variance; exactly 2 for the standard Cauchy law. */
export const Z75 = 0.6744897501960817;
export function referenceIqr(key, n) { const L = law(key); return Number.isFinite(L.variance) ? 2 * Z75 * Math.sqrt(L.variance / n) : key === 'cauchy' ? 2 : NaN; }

// ---------------------------------------------------------------- unequal variances

/** Var X̄_n = (1/n²) Σ σ_k² for pairwise uncorrelated terms with the given variances σ₁², …, σ_n²
 *  (the cross covariances vanish). Each variance must be finite and non-negative. */
export function meanVariance(variances) {
  if (!Array.isArray(variances) || !variances.length) throw new RangeError('Give at least one variance.');
  let s = 0; for (const v of variances) { if (!(Number.isFinite(v) && v >= 0)) throw new RangeError('Variances must be finite and non-negative.'); s += v; }
  return s / (variances.length * variances.length);
}
/** The variance sequences in the section 01 table: σ_k² as a function of k = 1, 2, … */
export const VARIANCE_SEQUENCES = {
  equal: { label: '1', variance: () => 1 },
  sqrt: { label: '√k', variance: k => Math.sqrt(k) },
  linear: { label: 'k', variance: k => k },
};
/** (1/n²) Σ_{k=1}^{n} σ_k² for a named sequence: Var X̄_n, and the quantity that must tend to 0 (o(n²) condition). */
export function varianceRatio(key, n) {
  const S = VARIANCE_SEQUENCES[key]; if (!S) throw new RangeError(`Unknown variance sequence ${key}.`);
  if (!(Number.isInteger(n) && n >= 1)) throw new RangeError('n must be a positive integer.');
  return meanVariance(Array.from({ length: n }, (_, i) => S.variance(i + 1)));
}

// ---------------------------------------------------------------- practice

const pick = (r, xs) => xs[Math.floor(r() * xs.length)];
const round3 = v => Math.round(v * 1000) / 1000;
/** Practice laws: text, mean and variance. */
const PRACTICE_LAWS = [
  ...[[0, 4], [1, 7], [-2, 2], [0, 6]].map(([a, b]) => ({ text: `uniform on [${a}, ${b}]`.replace(/-/g, '−'), mean: (a + b) / 2, variance: (b - a) ** 2 / 12 })),
  ...[0.5, 2, 4, 5].map(t => ({ text: `exponential with mean ${t}`, mean: t, variance: t * t })),
  ...[0.1, 0.25, 0.4, 0.6].map(p => ({ text: `Bernoulli with p = ${p}`, mean: p, variance: p * (1 - p) })),
  ...[1.5, 3, 4.5, 8].map(l => ({ text: `Poisson with mean ${l}`, mean: l, variance: l })),
];
/** Smallest n with σ²/(nε²) ≤ δ. */
export const chebyshevN = (variance, eps, delta) => Math.max(1, Math.ceil(variance / (delta * eps * eps) - 1e-9));
/** A law, n, ε and δ: give Chebyshev's bound on P(|X̄_n − μ| ≥ ε), its normal approximation, and the smallest n
 *  for which Chebyshev's bound is at most δ. */
export function practiceProblem(seed) {
  const r = createUniform(seed >>> 0), lawP = pick(r, PRACTICE_LAWS), n = pick(r, [25, 40, 64, 100, 150, 250, 400]);
  const z = pick(r, [1, 1.25, 1.5, 2, 2.5]), sigma = Math.sqrt(lawP.variance), eps = Math.max(0.001, round3(z * sigma / Math.sqrt(n))), delta = pick(r, [0.1, 0.05, 0.02, 0.01]);
  const cheb = Math.min(1, lawP.variance / (n * eps * eps)), zEff = eps * Math.sqrt(n) / sigma;
  return { law: lawP, n, eps, delta, sigma, zEff, answers: { cheb, normal: 2 * (1 - normalCdf(zEff)), nmin: chebyshevN(lawP.variance, eps, delta) } };
}

const minus = s => String(s).replace(/-/g, '−');
const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
export const problemText = P => `X₁, X₂, … are i.i.d., ${P.law.text}. Take n = ${P.n} and ε = ${P.eps}. Give Chebyshev's bound on P(|X̄_n − μ| ≥ ε), the normal approximation 2(1 − Φ(ε√n/σ)) to the same probability, and the smallest n for which Chebyshev's bound is at most δ = ${P.delta}.`;
export function solutionText(P) {
  const v = P.law.variance;
  return [`μ = ${fmt(P.law.mean)} and σ² = ${fmt(v)}, so σ = ${fmt(P.sigma)}.`,
    `Chebyshev: σ²/(nε²) = ${fmt(v)}/(${P.n}·${P.eps}²) = ${fmt(v / (P.n * P.eps * P.eps))}${v / (P.n * P.eps * P.eps) > 1 ? ', capped at 1' : ''}, so the bound is ${fmt(P.answers.cheb)}.`,
    `Normal approximation: (X̄_n − μ)√n/σ is approximately N(0, 1), so P(|X̄_n − μ| ≥ ε) ≈ 2(1 − Φ(${fmt(P.zEff)})) = ${fmt(P.answers.normal)}.`,
    `σ²/(nε²) ≤ ${P.delta} means n ≥ σ²/(δε²) = ${fmt(v / (P.delta * P.eps * P.eps), 2)}, so the smallest n is ${P.answers.nmin}.`];
}
export function grade(answers, raw) {
  const num = s => { const t = String(s).trim().replace(/−/g, '-'); return t === '' ? NaN : Number(t); };
  const a = num(raw[0]), b = num(raw[1]), c = num(raw[2]);
  return [Number.isFinite(a) && Math.abs(a - answers.cheb) <= 1e-3, Number.isFinite(b) && Math.abs(b - answers.normal) <= 1e-3, Number.isInteger(c) && c === answers.nmin];
}
/** One entry per answer control of the lesson practice form, in the order grade() reads raw. */
export const PRACTICE_FIELDS = [
  { id: 'ans-cheb', label: 'Chebyshev bound' },
  { id: 'ans-norm', label: 'Normal approximation' },
  { id: 'ans-n', label: 'Smallest n' },
];
/** The raw strings, in PRACTICE_FIELDS order, that grade() accepts as fully correct. */
export function answerKey(P) { return [String(P.answers.cheb), String(P.answers.normal), String(P.answers.nmin)]; }
