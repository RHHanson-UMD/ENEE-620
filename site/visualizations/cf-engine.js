/** Characteristic functions: curves, moments from derivatives, affine maps, 2-D slices with numeric
 *  inversion, sums of independent variables and MGF finiteness. Original models for ENEE 620 Lectures 12–13.
 *  Pure functions, no DOM. Complex numbers are [re, im].
 *
 *  Conventions: φ_X(u) = E[e^{iuX}]; inversion f(x) = (2π)^{-1} ∫ e^{-iux} φ_X(u) du (and (2π)^{-n} in n dimensions).
 */
import { createUniform } from './prng.js';

// ---------------------------------------------------------------- complex arithmetic
export const cmul = ([a, b], [c, d]) => [a * c - b * d, a * d + b * c];
export const cdiv = ([a, b], [c, d]) => { const q = c * c + d * d; return [(a * c + b * d) / q, (b * c - a * d) / q]; };
export const cexpi = t => [Math.cos(t), Math.sin(t)];
export const cabs = ([a, b]) => Math.hypot(a, b);
export const cpow = (z, n) => { let r = [1, 0]; for (let k = 0; k < n; k++) r = cmul(r, z); return r; };

// ---------------------------------------------------------------- one-dimensional laws

const fact = n => { let f = 1; for (let k = 2; k <= n; k++) f *= k; return f; };
const binomPmf = (n, p) => { const out = []; let c = 1; for (let k = 0; k <= n; k++) { out.push(c * p ** k * (1 - p) ** (n - k)); c = c * (n - k) / (k + 1); } return out; };

/** Each law: cf(u), moment(k) (exact raw moment or NaN when it does not exist), sample(rand), pdf or pmf, label, mgf domain. */
export const LAWS = {
  exponential: {
    label: 'Exponential', params: { lambda: 1.5 },
    cf: ({ lambda }) => u => cdiv([lambda, 0], [lambda, -u]),
    moment: ({ lambda }) => k => fact(k) / lambda ** k,
    sample: ({ lambda }) => r => -Math.log(1 - r()) / lambda,
    pdf: ({ lambda }) => x => (x < 0 ? 0 : lambda * Math.exp(-lambda * x)),
    mgf: ({ lambda }) => ({ lo: -Infinity, hi: lambda, loClosed: false, hiClosed: false }),
  },
  laplace: {
    label: 'Laplace (mean 0)', params: { beta: 0.8 },
    cf: ({ beta }) => u => [1 / (1 + beta * beta * u * u), 0],
    moment: ({ beta }) => k => (k % 2 ? 0 : fact(k) * beta ** k),
    sample: ({ beta }) => r => { const e = -Math.log(1 - r()) * beta; return r() < 0.5 ? -e : e; },
    pdf: ({ beta }) => x => Math.exp(-Math.abs(x) / beta) / (2 * beta),
    mgf: ({ beta }) => ({ lo: -1 / beta, hi: 1 / beta, loClosed: false, hiClosed: false }),
  },
  uniform: {
    label: 'Uniform on [−1, 1]', params: {},
    cf: () => u => [Math.abs(u) < 1e-8 ? 1 - u * u / 6 : Math.sin(u) / u, 0],
    moment: () => k => (k % 2 ? 0 : 1 / (k + 1)),
    sample: () => r => 2 * r() - 1,
    pdf: () => x => (Math.abs(x) <= 1 ? 0.5 : 0),
    mgf: () => ({ lo: -Infinity, hi: Infinity, loClosed: false, hiClosed: false }),
  },
  binomial: {
    label: 'Sum of n Bernoulli(p)', params: { n: 6, p: 0.35 }, discrete: true,
    cf: ({ n, p }) => u => cpow([1 - p + p * Math.cos(u), p * Math.sin(u)], n),
    moment: ({ n, p }) => k => binomPmf(n, p).reduce((s, q, j) => s + q * j ** k, 0),
    sample: ({ n, p }) => r => { let s = 0; for (let j = 0; j < n; j++) if (r() < p) s++; return s; },
    pmf: ({ n, p }) => binomPmf(n, p),
    mgf: () => ({ lo: -Infinity, hi: Infinity, loClosed: false, hiClosed: false }),
  },
  cauchy: {
    label: 'Cauchy (no mean)', params: { gamma: 1 },
    cf: ({ gamma }) => u => [Math.exp(-gamma * Math.abs(u)), 0],
    moment: () => k => (k === 0 ? 1 : NaN),
    sample: ({ gamma }) => r => gamma * Math.tan(Math.PI * (r() - 0.5)),
    pdf: ({ gamma }) => x => gamma / (Math.PI * (gamma * gamma + x * x)),
    mgf: () => ({ lo: 0, hi: 0, loClosed: true, hiClosed: true }),
  },
};
export const LAW_KEYS = Object.keys(LAWS);
export function law(key, params = {}) {
  const L = LAWS[key]; if (!L) throw new RangeError(`Unknown law ${key}.`);
  const P = { ...L.params, ...params };
  if ('lambda' in P && !(P.lambda > 0)) throw new RangeError('The rate λ must be positive.');
  if ('beta' in P && !(P.beta > 0)) throw new RangeError('The scale β must be positive.');
  if ('gamma' in P && !(P.gamma > 0)) throw new RangeError('The scale γ must be positive.');
  if ('n' in P && !(Number.isInteger(P.n) && P.n >= 1 && P.n <= 60)) throw new RangeError('n must be a whole number from 1 to 60.');
  if ('p' in P && !(P.p >= 0 && P.p <= 1)) throw new RangeError('p must lie in [0, 1].');
  return { key, label: L.label, params: P, discrete: !!L.discrete, cf: L.cf(P), moment: L.moment(P), sample: L.sample(P), pdf: L.pdf?.(P), pmf: L.pmf?.(P), mgf: L.mgf(P) };
}
/** A lognormal for the MGF strip: every moment is finite, but ψ(s) = ∞ for every s > 0. */
export const lognormal = (mu = 0, sigma = 0.7) => ({
  moment: k => Math.exp(k * mu + (k * sigma) ** 2 / 2),
  mgf: { lo: -Infinity, hi: 0, loClosed: false, hiClosed: true },
});
export const gaussianMgf = () => ({ lo: -Infinity, hi: Infinity, loClosed: false, hiClosed: false });

// ---------------------------------------------------------------- moments from derivatives

/** Central differences at 0: φ'(0) ≈ (φ(h) − φ(−h))/2h = i·E[X]; φ''(0) ≈ (φ(h) − 2 + φ(−h))/h² = −E[X²].
 *  Also the one-sided quotients (φ(h) − 1)/h and (1 − φ(−h))/h, which disagree when φ has a kink. */
export function derivativeMoments(cf, h) {
  const p = cf(h), m = cf(-h);
  const d1 = [(p[0] - m[0]) / (2 * h), (p[1] - m[1]) / (2 * h)], d2 = [(p[0] - 2 + m[0]) / (h * h), (p[1] + m[1]) / (h * h)];
  return { mean: d1[1], second: -d2[0], right: [(p[0] - 1) / h, p[1] / h], left: [(1 - m[0]) / h, -m[1] / h] };
}

// ---------------------------------------------------------------- affine maps and empirical CFs

/** φ_{aX+b}(v) = e^{ibv} φ_X(av). */
export const affineCf = (cf, a, b) => v => cmul(cexpi(b * v), cf(a * v));
export function draws(sample, n, seed) { const r = createUniform(seed >>> 0); return Array.from({ length: n }, () => sample(r)); }
export function empiricalCf(xs, u) { let re = 0, im = 0; for (const x of xs) { re += Math.cos(u * x); im += Math.sin(u * x); } return [re / xs.length, im / xs.length]; }

// ---------------------------------------------------------------- two-dimensional pairs and slices

export const PAIRS = {
  exponential: { label: 'Independent exponential pair', params: { l1: 1, l2: 2.5 } },
  laplace: { label: 'Independent Laplace pair', params: { b1: 0.6, b2: 1.3 } },
  gauss: { label: 'Gaussian pair (correlated)', params: { s1: 1, s2: 0.7, rho: 0.55 } },
};
export function pair(key, params = {}) {
  const P = { ...PAIRS[key].params, ...params };
  if (key === 'exponential') {
    const A = law('exponential', { lambda: P.l1 }), B = law('exponential', { lambda: P.l2 });
    return { key, P, cf: (u1, u2) => cmul(A.cf(u1), B.cf(u2)), sample: r => [A.sample(r), B.sample(r)], mean: [1 / P.l1, 1 / P.l2], cov: [[1 / P.l1 ** 2, 0], [0, 1 / P.l2 ** 2]] };
  }
  if (key === 'laplace') {
    const A = law('laplace', { beta: P.b1 }), B = law('laplace', { beta: P.b2 });
    return { key, P, cf: (u1, u2) => cmul(A.cf(u1), B.cf(u2)), sample: r => [A.sample(r), B.sample(r)], mean: [0, 0], cov: [[2 * P.b1 ** 2, 0], [0, 2 * P.b2 ** 2]] };
  }
  if (key === 'gauss') {
    if (!(Math.abs(P.rho) < 1)) throw new RangeError('Need |ρ| < 1.');
    const c12 = P.rho * P.s1 * P.s2, cov = [[P.s1 ** 2, c12], [c12, P.s2 ** 2]];
    return {
      key, P, cov, mean: [0, 0],
      cf: (u1, u2) => [Math.exp(-0.5 * (cov[0][0] * u1 * u1 + 2 * c12 * u1 * u2 + cov[1][1] * u2 * u2)), 0],
      sample: r => { const g = () => Math.sqrt(-2 * Math.log(Math.max(1 - r(), 1e-300))) * Math.cos(2 * Math.PI * r()), z1 = g(), z2 = g(); return [P.s1 * z1, P.s2 * (P.rho * z1 + Math.sqrt(1 - P.rho ** 2) * z2)]; },
    };
  }
  throw new RangeError(`Unknown pair ${key}.`);
}
/** Y = aᵀX + b: φ_Y(v) = e^{ibv} φ_X(v·a), the slice of φ_X along the line t·a. */
export const sliceCf = (pr, a, b) => v => cmul(cexpi(b * v), pr.cf(v * a[0], v * a[1]));
export function sliceMoments(pr, a, b) {
  const m = a[0] * pr.mean[0] + a[1] * pr.mean[1] + b, C = pr.cov;
  return { mean: m, variance: a[0] ** 2 * C[0][0] + 2 * a[0] * a[1] * C[0][1] + a[1] ** 2 * C[1][1] };
}

// ---------------------------------------------------------------- numeric inversion

/** f(y) = (1/π) ∫₀^V Re(e^{−ivy} φ(v)) dv by Simpson's rule (uses φ(−v) = conj φ(v) for a real variable). */
export function invertDensity(cf, ys, { V = 300, steps = 12000 } = {}) {
  const h = V / steps, vals = new Array(steps + 1);
  for (let j = 0; j <= steps; j++) vals[j] = cf(j * h);
  return ys.map(y => {
    let s = 0;
    for (let j = 0; j <= steps; j++) {
      const v = j * h, c = Math.cos(v * y), sn = Math.sin(v * y), re = vals[j][0] * c + vals[j][1] * sn;
      s += (j === 0 || j === steps ? 1 : j % 2 ? 4 : 2) * re;
    }
    return (s * h) / 3 / Math.PI;
  });
}
export function histogram(xs, lo, hi, bins) {
  const w = (hi - lo) / bins, c = new Array(bins).fill(0);
  for (const x of xs) { const k = Math.floor((x - lo) / w); if (k >= 0 && k < bins) c[k]++; }
  return c.map((v, k) => ({ x: lo + (k + 0.5) * w, density: v / (xs.length * w) }));
}

// ---------------------------------------------------------------- sums of independent variables

export const productCf = (cfA, cfB) => u => cmul(cfA(u), cfB(u));
export function sumCheck(A, B, { n = 20000, seed = 11, us } = {}) {
  const r = createUniform(seed >>> 0), xs = Array.from({ length: n }, () => A.sample(r) + B.sample(r)), prod = productCf(A.cf, B.cf);
  const grid = us ?? Array.from({ length: 61 }, (_, i) => -6 + i * 0.2);
  const rows = grid.map(u => ({ u, product: prod(u), empirical: empiricalCf(xs, u) }));
  return { rows, maxGap: Math.max(...rows.map(r => cabs([r.product[0] - r.empirical[0], r.product[1] - r.empirical[1]]))), n };
}

// ---------------------------------------------------------------- practice

const pick = (r, xs) => xs[Math.floor(r() * xs.length)];
/** Y = aX + b for a seeded law: E[Y], Var Y and |φ_Y(v₀)| = |φ_X(a v₀)|. */
export function practiceProblem(seed) {
  const r = createUniform(seed >>> 0), kind = pick(r, ['exponential', 'laplace', 'uniform', 'binomial']);
  const params = kind === 'exponential' ? { lambda: pick(r, [0.5, 2, 4]) } : kind === 'laplace' ? { beta: pick(r, [0.5, 1.5, 2]) } : kind === 'binomial' ? { n: pick(r, [5, 8, 10]), p: pick(r, [0.2, 0.3, 0.7]) } : {};
  const L = law(kind, params), a = pick(r, [-3, -1.5, 0.5, 2.5]), b = pick(r, [-2, 1, 3]), v0 = pick(r, [0.4, 0.8, 1.2]);
  const m1 = L.moment(1), m2 = L.moment(2);
  return { kind, params, a, b, v0, answers: { mean: a * m1 + b, variance: a * a * (m2 - m1 * m1), modulus: cabs(L.cf(a * v0)) } };
}

// ---------------------------------------------------------------- practice text, grading and form fields

const minus = s => String(s).replace(/-/g, '−');
const fmt = (v, d = 3) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const LAW_TEXT = { exponential: p => `X is exponential with rate λ = ${p.lambda}`, laplace: p => `X is Laplace with mean 0 and scale β = ${p.beta}, density e^{−|x|/β}/(2β)`, uniform: () => 'X is uniform on [−1, 1]', binomial: p => `X is the sum of ${p.n} independent Bernoulli(${p.p}) variables` };
export const problemText = P => `${LAW_TEXT[P.kind](P.params)}, and Y = ${minus(P.a)}X ${P.b < 0 ? '−' : '+'} ${Math.abs(P.b)}. Take v₀ = ${P.v0}.`;
export function solutionText(P) {
  const L = law(P.kind, P.params), m1 = L.moment(1), v = L.moment(2) - m1 * m1, av = P.a * P.v0;
  const cfText = { exponential: `|φ_X(w)| = 1/√(1 + (w/λ)²)`, laplace: 'φ_X(w) = 1/(1 + β²w²)', uniform: 'φ_X(w) = sin w / w', binomial: '|φ_X(w)| = |1 − p + p e^{iw}|ⁿ' }[P.kind];
  return [`E[X] = ${fmt(m1, 4)} and Var X = ${fmt(v, 4)}, so E[Y] = aE[X] + b = ${fmt(P.answers.mean, 4)} and Var Y = a²Var X = ${fmt(P.answers.variance, 4)}.`,
    `|φ_Y(v₀)| = |e^{ibv₀}φ_X(av₀)| = |φ_X(${fmt(av, 2)})|: the shift only contributes a phase.`,
    `With ${cfText}, this is ${fmt(P.answers.modulus, 4)}.`];
}
export function grade(answers, raw) {
  return ['mean', 'variance', 'modulus'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 0.005 * Math.max(Math.abs(answers[k]), 0.01); });
}
export const PRACTICE_FIELDS = [
  { id: 'ans-mean', label: 'E[Y]' },
  { id: 'ans-var', label: 'Var Y' },
  { id: 'ans-mod', label: '|φ_Y(v₀)|' },
];
/** Raw strings, in PRACTICE_FIELDS order, that grade() accepts as fully correct. */
export function answerKey(P) { return [String(P.answers.mean), String(P.answers.variance), String(P.answers.modulus)]; }
