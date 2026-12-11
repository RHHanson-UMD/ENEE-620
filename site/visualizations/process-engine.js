/** Random sequences as functions of (ω, t): sample paths, finite-dimensional distributions, the random walk X = AZ,
 *  and events that involve infinitely many coordinates. Original models. Pure functions, no DOM.
 *
 *  Conventions: F(x) = P(X < x), following the course convention, and F⁽ᵏ⁾(a₁, …, a_k) = P(X₁ < a₁, …, X_k < a_k). Time t = 1, 2, ….
 */
import { createUniform, createNormal } from './prng.js';

export const T_MAX = 60;
const SQ2 = Math.SQRT2;
/** erfc by its Taylor series for |x| < 2.5 and a continued fraction beyond; relative error near 1e−15. */
function erfc(x) {
  if (x < 0) return 2 - erfc(-x);
  if (x < 2.5) { let s = x, t = x; for (let n = 1; n < 200; n++) { t *= -x * x / n; const d = t / (2 * n + 1); s += d; if (Math.abs(d) < 1e-17 * Math.abs(s)) break; } return 1 - (2 / Math.sqrt(Math.PI)) * s; }
  let f = 0; for (let n = 60; n >= 1; n--) f = (n / 2) / (x + f);
  return Math.exp(-x * x) / Math.sqrt(Math.PI) / (x + f);
}
export const Phi = x => (x === Infinity ? 1 : x === -Infinity ? 0 : 0.5 * erfc(-x / SQ2));
const phi = x => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);

// ---------------------------------------------------------------- the processes

/** Each process: label, a sampler path(rng uniform, normal, T) → [X₁..X_T], and its finite-dimensional CDF fdd(a) for consecutive times 1..k. */
const IID = { lo: -1, hi: 2 }, AR = { a: 0.75 }, TEL = { q: 0.2 };
const F1iid = x => Math.min(1, Math.max(0, (x - IID.lo) / (IID.hi - IID.lo)));
export const PROCESSES = {
  iid: { label: 'Independent, each uniform on [−1, 2]', path: (u, g, T) => Array.from({ length: T }, () => IID.lo + (IID.hi - IID.lo) * u()), marginal: F1iid },
  ar1: { label: 'Markov recursion X_t = 0.75 X_{t−1} + Z_t, with Z_t Gaussian of variance 1 − 0.75², so each X_t is N(0, 1)', path: (u, g, T) => { const s = Math.sqrt(1 - AR.a ** 2), x = [g()]; for (let t = 1; t < T; t++) x.push(AR.a * x[t - 1] + s * g()); return x; }, marginal: Phi },
  telegraph: { label: 'Telegraph signal: ±1, switching with probability 0.2 per step', path: (u, g, T) => { const x = [u() < 0.5 ? -1 : 1]; for (let t = 1; t < T; t++) x.push(u() < TEL.q ? -x[t - 1] : x[t - 1]); return x; }, marginal: a => (a > 1 ? 1 : a > -1 ? 0.5 : 0) },
};
export const process = key => { const P = PROCESSES[key]; if (!P) throw new RangeError(`Unknown process ${key}.`); return { key, ...P }; };

/** ω ↦ the whole path: path j of a seeded family is a deterministic function of (seed, j). */
export function family(key, seed, paths, T = T_MAX) {
  const P = process(key);
  return Array.from({ length: paths }, (_, j) => { const s = (seed * 1000003 + j * 7919 + 1) >>> 0; return P.path(createUniform(s), createNormal((s ^ 0x5bd1e995) >>> 0), T); });
}

/** F⁽ᵏ⁺¹⁾(a₁, …, a_k, b) at consecutive times 1..k+1, for every b in bs: exactly (iid, telegraph) or, for the Gaussian
 *  Markov recursion, by a forward recursion on a fine grid followed by an exact Gaussian CDF for the last step. */
export function fddCurve(key, a, bs) {
  const k = a.length;
  if (key === 'iid') { const head = a.reduce((s, ai) => s * F1iid(ai), 1); return bs.map(b => head * F1iid(b)); }
  if (key === 'telegraph') {
    if (k === 0) return bs.map(b => PROCESSES.telegraph.marginal(b));
    let v = [0.5 * (-1 < a[0]), 0.5 * (1 < a[0])];
    const step = w => [w[0] * (1 - TEL.q) + w[1] * TEL.q, w[1] * (1 - TEL.q) + w[0] * TEL.q];
    for (let t = 1; t < k; t++) { const w = step(v); v = [w[0] * (-1 < a[t]), w[1] * (1 < a[t])]; }
    const w = step(v); return bs.map(b => w[0] * (-1 < b) + w[1] * (1 < b));
  }
  if (key === 'ar1') {
    if (k === 0) return bs.map(Phi);
    const G = 1201, L = 8, h = 2 * L / (G - 1), xs = Array.from({ length: G }, (_, i) => -L + i * h), s = Math.sqrt(1 - AR.a ** 2);
    // each node stands for the cell [x − h/2, x + h/2); weight it by the fraction of that cell below aₜ (second-order accurate)
    const ind = (x, ai) => Math.min(1, Math.max(0, (ai - (x - h / 2)) / h));
    let g = xs.map(x => phi(x) * ind(x, a[0]));
    for (let t = 1; t < k; t++) g = xs.map(y => { const w = ind(y, a[t]); if (!w) return 0; let sum = 0; for (let i = 0; i < G; i++) if (g[i]) sum += g[i] * phi((y - AR.a * xs[i]) / s) / s; return w * sum * h; });
    return bs.map(b => { let tot = 0; for (let i = 0; i < G; i++) if (g[i]) tot += g[i] * Phi((b - AR.a * xs[i]) / s); return tot * h; });
  }
  throw new RangeError(`Unknown process ${key}.`);
}
/** F⁽ᵏ⁾(a₁, …, a_k) at consecutive times 1..k. */
export const fdd = (key, a) => (a.length === 0 ? 1 : fddCurve(key, a.slice(0, -1), [a[a.length - 1]])[0]);

// ---------------------------------------------------------------- the random walk X = AZ

export const STEPS = {
  coin: { label: 'Steps ±1 with probability ½ each', draw: u => (u() < 0.5 ? -1 : 1), variance: 1 },
  uniform: { label: 'Steps uniform on [−1.5, 1.5]', draw: u => -1.5 + 3 * u(), variance: 0.75 },
};
/** A = the n × n lower-triangular matrix of ones; X = AZ. */
export const walkMatrix = n => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (j <= i ? 1 : 0)));
export function walkCovExact(stepKey, n) { const v = STEPS[stepKey].variance, A = walkMatrix(n); return A.map(r => A.map(c => v * r.reduce((s, x, k) => s + x * c[k], 0))); }
export function walkSamples(stepKey, n, count, seed) {
  const u = createUniform(seed >>> 0), S = STEPS[stepKey]; if (!S) throw new RangeError(`Unknown step law ${stepKey}.`);
  return Array.from({ length: count }, () => { let x = 0; return Array.from({ length: n }, () => (x += S.draw(u))); });
}
export function sampleCov(rows) {
  const n = rows[0].length, N = rows.length, m = Array.from({ length: n }, (_, i) => rows.reduce((s, r) => s + r[i], 0) / N);
  return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => rows.reduce((s, r) => s + (r[i] - m[i]) * (r[j] - m[j]), 0) / (N - 1)));
}

// ---------------------------------------------------------------- infinitely many coordinates

/** P(X₁ ≥ 0, …, X_N ≥ 0) for N = 1..Nmax, and the limit P(X_t ≥ 0 for all t) by sequential continuity. */
export const ALWAYS = {
  iid: { label: 'Independent, each uniform on [−1, 2]', curve: N => Array.from({ length: N }, (_, i) => (2 / 3) ** (i + 1)), limit: 0 },
  drift: { label: 'Independent Gaussians with means 1 + t/2, unit variance', curve: N => { let p = 1; return Array.from({ length: N }, (_, i) => (p *= Phi(1 + (i + 1) / 2))); }, limit: null },
  telegraph: { label: 'The telegraph signal above', curve: N => Array.from({ length: N }, (_, i) => 0.5 * (1 - TEL.q) ** i), limit: 0 },
};
export function always(key, N) {
  const A = ALWAYS[key]; if (!A) throw new RangeError(`Unknown preset ${key}.`);
  const c = A.curve(N), limit = A.limit ?? A.curve(400)[399];
  return { curve: c, limit };
}

// ---------------------------------------------------------------- continuity in time (T = [0, 1])

/** The jump process X(t) = 1{t ≥ U}, U uniform on [0, 1], t ∈ [0, 1]: each path is 0 before U and 1 from U on. */
export const JUMP = { paths: 6, draws: 4000, seed: 5 };
export const jumpValue = (u, t) => (t >= u ? 1 : 0);
/** Rejects a time outside [0, 1]; 1e-12 of slack absorbs the rounding in t + h from slider steps of 0.01. */
const inUnit = (x, what) => { if (!(Number.isFinite(x) && x >= -1e-12 && x <= 1 + 1e-12)) throw new RangeError(`${what} must lie in [0, 1].`); };
/** Seeded draws of U, one per path ω. */
export function jumpTimes(count = JUMP.draws, seed = JUMP.seed) { const r = createUniform(seed); return Array.from({ length: count }, () => r()); }
/** E|X(t + h) − X(t)|² = P(U between t and t + h) = |h|, exactly, for t and t + h in [0, 1]. */
export function jumpMeanSquare(t, h) { inUnit(t, 't'); inUnit(t + h, 't + h'); return Math.abs(h); }
/** The same expectation estimated from draws of U: the fraction of paths whose values at t and t + h differ. */
export function jumpMeanSquareMC(t, h, us) { inUnit(t, 't'); inUnit(t + h, 't + h'); let c = 0; for (const u of us) c += (jumpValue(u, t + h) - jumpValue(u, t)) ** 2; return c / us.length; }

// ---------------------------------------------------------------- practice

const pick = (r, xs) => xs[Math.floor(r() * xs.length)];
/** Random walk with step variance v: Cov(X_i, X_j), Var(X_n); and an iid law with P(X ≥ 0) = q: P(X₁..X_N ≥ 0). */
export function practiceProblem(seed) {
  const r = createUniform(seed >>> 0), v = pick(r, [0.5, 1, 2, 3, 4]), i = pick(r, [2, 3, 4, 5]), j = i + pick(r, [1, 2, 3, 6]), n = pick(r, [5, 8, 10, 12]), q = pick(r, [0.6, 0.75, 0.8, 0.9]), N = pick(r, [3, 4, 5, 6]);
  return { v, i, j, n, q, N, answers: { cov: v * Math.min(i, j), varn: v * n, allpos: q ** N } };
}

// ---------------------------------------------------------------- practice text, grading and answer fields
// (moved from process-models.js so other pages can import them without the DOM controller)

const minus = s => String(s).replace(/-/g, '−');
const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
export const problemText = P => `A random walk X_n = Z₁ + … + Z_n has independent steps with variance ${P.v}. Give Cov(X_${P.i}, X_${P.j}) and var(X_${P.n}). Separately, Y₁, Y₂, … are independent with P(Y_t ≥ 0) = ${P.q} each; give P(Y₁ ≥ 0, …, Y_${P.N} ≥ 0).`;
export function solutionText(P) {
  return [`Cov(X_i, X_j) = var(Z)·min(i, j) = ${P.v}·${Math.min(P.i, P.j)} = ${fmt(P.answers.cov, 4)}.`,
    `var(X_n) = var(Z)·n = ${P.v}·${P.n} = ${fmt(P.answers.varn, 4)}.`,
    `By independence the probability is a product: ${P.q}^${P.N} = ${fmt(P.answers.allpos, 4)}.`];
}
export function grade(answers, raw) {
  return ['cov', 'varn', 'allpos'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 1e-3; });
}
/** One entry per answer control of the lesson practice form, in the order grade() reads raw. */
export const PRACTICE_FIELDS = [
  { id: 'ans-cov', label: 'Cov(X_i, X_j)' },
  { id: 'ans-var', label: 'var(X_n)' },
  { id: 'ans-all', label: 'P(Y₁, …, Y_N ≥ 0)' },
];
/** The raw strings, in PRACTICE_FIELDS order, that grade() accepts as fully correct. */
export function answerKey(P) { return [String(P.answers.cov), String(P.answers.varn), String(P.answers.allpos)]; }
