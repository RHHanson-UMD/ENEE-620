/** Tail bounds: Markov, Chebyshev, q-th moment and Chernoff against exact tails.
 *  Original models for ENEE 620 Lectures 11–12. Pure functions, no DOM.
 *  CDF convention, as in the lectures: F(x) = P(X < x). Upper tails are reported both as P(X ≥ t) and P(X > t).
 */
import { createUniform } from './prng.js';
export { createUniform };

// ---------------------------------------------------------------- special functions

const LANCZOS = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
  12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
/** log Γ(x) for x > 0 (Lanczos, g = 7; relative error about 1e-15). */
export function logGamma(x) {
  if (!(x > 0)) throw new RangeError('logGamma needs x > 0.');
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
  x -= 1; let a = LANCZOS[0]; const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += LANCZOS[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}
/** erfc(x) with small relative error in the far tail. (numerics.js has absolute error about 1e−7,
 *  which is too coarse for tails far below that.) Maclaurin series of erf for |x| < 2,
 *  Lentz continued fraction for x ≥ 2 (terms until the relative change is below 1e-16). */
export function erfc(x) {
  if (Number.isNaN(x)) return NaN;
  if (x < 0) return 2 - erfc(-x);
  if (x < 2) {
    let sum = x, term = x; const x2 = x * x;
    for (let n = 1; n < 200; n++) { term *= -x2 / n; const add = term / (2 * n + 1); sum += add; if (Math.abs(add) < 1e-17 * Math.abs(sum)) break; }
    return 1 - 2 / Math.sqrt(Math.PI) * sum;
  }
  if (x > 27) return 0;
  // erfc(x) = exp(−x²)/√π · 1/(x + (1/2)/(x + 1/(x + (3/2)/(x + …))))
  const tiny = 1e-300; let f = x, C = x, D = 0;
  for (let n = 1; n < 500; n++) {
    const a = n / 2; D = x + a * D; D = 1 / (Math.abs(D) < tiny ? tiny : D); C = x + a / C; if (Math.abs(C) < tiny) C = tiny;
    const delta = C * D; f *= delta; if (Math.abs(delta - 1) < 1e-16) break;
  }
  return Math.exp(-x * x) / (Math.sqrt(Math.PI) * f);
}
/** Upper normal tail Q(z) = P(Z ≥ z) = erfc(z/√2)/2. */
export const normalTail = z => 0.5 * erfc(z / Math.SQRT2);

// ---------------------------------------------------------------- laws

/** Parameter domains. Gamma shapes are integers, so the tail is the closed form e^(−x) Σ_(j<k) x^j/j!. */
export const LIMITS = {
  binom: { n: [1, 2000], p: [0.01, 0.99] }, poisson: { lambda: [0.1, 50] }, gamma: { k: [1, 20], theta: [0.1, 10] },
  gauss: { sigma: [0.1, 10] }, lognormal: { sigma: [0.1, 2] },
};
export const LAW_LABEL = { binom: 'Binomial (sum of Bernoullis)', poisson: 'Poisson', gamma: 'Gamma (integer shape; k = 1 is exponential)', gauss: 'Gaussian, mean 0', lognormal: 'Lognormal, ln X ~ N(0, σ²)' };
function check(kind, P) {
  const L = LIMITS[kind]; if (!L) throw new RangeError(`Unknown law ${kind}.`);
  for (const [k, [lo, hi]] of Object.entries(L)) { const v = P[k]; if (!Number.isFinite(v) || v < lo || v > hi) throw new RangeError(`${k} must be in [${lo}, ${hi}].`); }
  if ((kind === 'binom' && !Number.isInteger(P.n)) || (kind === 'gamma' && !Number.isInteger(P.k))) throw new RangeError('n and k must be integers.');
}
const isDiscrete = kind => kind === 'binom' || kind === 'poisson';

/** Probability mass at integer j (discrete laws). */
function pmf(kind, P, j) {
  if (j < 0 || !Number.isInteger(j)) return 0;
  if (kind === 'binom') { if (j > P.n) return 0; return Math.exp(logGamma(P.n + 1) - logGamma(j + 1) - logGamma(P.n - j + 1) + j * Math.log(P.p) + (P.n - j) * Math.log1p(-P.p)); }
  return Math.exp(-P.lambda + j * Math.log(P.lambda) - logGamma(j + 1));
}
/** Last index needed for Poisson sums: beyond it the remaining mass is below 1e-300 relative to the tail sums used. */
const poissonTop = lam => Math.ceil(lam + 40 * Math.sqrt(lam) + 200);
/** Sum f(j)·pmf(j) over the support, from the top down so that small terms are added first. */
function discreteSum(kind, P, f, from = 0) {
  const top = kind === 'binom' ? P.n : poissonTop(P.lambda); let s = 0;
  for (let j = top; j >= Math.max(0, from); j--) s += f(j) * pmf(kind, P, j);
  return s;
}

export function mean(kind, P) {
  check(kind, P);
  return { binom: P.n * P.p, poisson: P.lambda, gamma: P.k * P.theta, gauss: 0, lognormal: Math.exp(P.sigma ** 2 / 2) }[kind];
}
export function variance(kind, P) {
  check(kind, P);
  return { binom: P.n * P.p * (1 - P.p), poisson: P.lambda, gamma: P.k * P.theta ** 2, gauss: P.sigma ** 2, lognormal: (Math.exp(P.sigma ** 2) - 1) * Math.exp(P.sigma ** 2) }[kind];
}
/** E[X²]. */
export const secondMoment = (kind, P) => variance(kind, P) + mean(kind, P) ** 2;
/** E|X| (for Markov; equal to E[X] for the nonnegative laws). */
export function absMean(kind, P) { check(kind, P); return kind === 'gauss' ? P.sigma * Math.sqrt(2 / Math.PI) : mean(kind, P); }

/** Exact upper tails P(X ≥ t) and P(X > t). Continuous laws give the same value twice. */
export function tail(kind, P, t) {
  check(kind, P);
  if (!Number.isFinite(t)) throw new RangeError('t must be finite.');
  if (isDiscrete(kind)) {
    const ge = Math.ceil(t), gt = Number.isInteger(t) ? t + 1 : Math.ceil(t);
    return { ge: ge <= 0 ? 1 : discreteSum(kind, P, () => 1, ge), gt: gt <= 0 ? 1 : discreteSum(kind, P, () => 1, gt) };
  }
  let v;
  if (kind === 'gauss') v = normalTail(t / P.sigma);
  else if (kind === 'lognormal') v = t <= 0 ? 1 : normalTail(Math.log(t) / P.sigma);
  else { // Erlang: P(X ≥ t) = e^(−x) Σ_(j<k) x^j/j!, x = t/θ
    if (t <= 0) v = 1; else { const x = t / P.theta; let term = 1, s = 1; for (let j = 1; j < P.k; j++) { term *= x / j; s += term; } v = Math.exp(-x + Math.log(s)); }
  }
  return { ge: v, gt: v };
}

/** Composite Simpson on [a, b] with n (even) intervals. */
function simpson(f, a, b, n) {
  const h = (b - a) / n; let s = f(a) + f(b);
  for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * f(a + i * h);
  return s * h / 3;
}
/** Simpson split at a kink, with a step-halving error estimate |S_2n − S_n|/15. */
function integrate(f, a, kink, b, n = 4000) {
  const run = m => (kink > a && kink < b ? simpson(f, a, kink, m) + simpson(f, kink, b, m) : simpson(f, a, b, m));
  const coarse = run(n), fine = run(2 * n);
  return { value: fine, err: Math.abs(fine - coarse) / 15 };
}
/** E|X − EX|^q for real q > 0, with an error estimate (0 when computed by an exact sum or closed form). */
export function centralAbsMoment(kind, P, q) {
  check(kind, P);
  if (!(q > 0) || q > 8) throw new RangeError('q must be in (0, 8].');
  const m = mean(kind, P);
  if (isDiscrete(kind)) return { value: discreteSum(kind, P, j => Math.abs(j - m) ** q), err: 0 };
  if (kind === 'gauss') return { value: P.sigma ** q * 2 ** (q / 2) * Math.exp(logGamma((q + 1) / 2)) / Math.sqrt(Math.PI), err: 0 };
  if (kind === 'gamma') {
    const { k, theta } = P, c = -logGamma(k) - k * Math.log(theta), hi = theta * (k + 40 + 12 * Math.sqrt(k) + 4 * q);
    const f = x => (x <= 0 ? (k === 1 ? Math.abs(x - m) ** q * Math.exp(c) : 0) : Math.abs(x - m) ** q * Math.exp(c + (k - 1) * Math.log(x) - x / theta));
    return integrate(f, 0, m, hi);
  }
  // lognormal: integrate over u = ln x with the N(0, σ²) density
  const s = P.sigma, lo = -12 * s, hi = q * s * s + 12 * s + 1;
  const f = u => Math.abs(Math.exp(u) - m) ** q * Math.exp(-u * u / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI));
  return integrate(f, lo, Math.log(m), hi);
}

// ---------------------------------------------------------------- MGF and Chernoff

/** log ψ_X(s) = log E[e^(sX)]; +∞ where the MGF is infinite. */
export function logMgf(kind, P, s) {
  check(kind, P);
  if (!Number.isFinite(s)) throw new RangeError('s must be finite.');
  switch (kind) {
    case 'binom': return P.n * Math.log1p(P.p * Math.expm1(s));
    case 'poisson': return P.lambda * Math.expm1(s);
    case 'gamma': return s < 1 / P.theta ? -P.k * Math.log1p(-P.theta * s) : Infinity;
    case 'gauss': return P.sigma ** 2 * s * s / 2;
    default: return s > 0 ? Infinity : s === 0 ? 0 : NaN; // lognormal: finite for s ≤ 0 only; only s ≥ 0 is used here
  }
}
/** Largest s considered, and whether ψ is finite on a neighbourhood of 0 (needed for Chernoff and the derivative formula). */
export function mgfDomain(kind, P) {
  check(kind, P);
  if (kind === 'lognormal') return { finiteNearZero: false, sMax: 0 };
  return { finiteNearZero: true, sMax: kind === 'gamma' ? 1 / P.theta : Infinity };
}
/** Chernoff bound ψ(s)e^(−st) for one s ≥ 0. */
export function chernoffAt(kind, P, t, s) { const l = logMgf(kind, P, s); return l === Infinity ? Infinity : Math.exp(l - s * t); }
/** Closed-form optimum s* and bound when t exceeds the mean (otherwise s* = 0 and the bound is 1). */
export function chernoffClosed(kind, P, t) {
  check(kind, P);
  const m = mean(kind, P);
  if (kind === 'lognormal') return { s: null, bound: Infinity, available: false };
  if (!(t > m)) return { s: 0, bound: 1, available: true };
  let s;
  if (kind === 'gauss') s = t / P.sigma ** 2;
  else if (kind === 'poisson') s = Math.log(t / P.lambda);
  else if (kind === 'gamma') s = 1 / P.theta - P.k / t;
  else { if (t >= P.n) return { s: Infinity, bound: t === P.n ? P.p ** P.n : 0, available: true }; s = Math.log(t * (1 - P.p) / ((P.n - t) * P.p)); }
  return { s, bound: Math.exp(logMgf(kind, P, s) - s * t), available: true };
}
/** Numerical minimization of log ψ(s) − st over s ≥ 0 by golden-section search (the objective is convex). */
export function chernoffSearch(kind, P, t) {
  const D = mgfDomain(kind, P); if (!D.finiteNearZero) return { s: null, bound: Infinity };
  const h = s => logMgf(kind, P, s) - s * t;
  let hi = Number.isFinite(D.sMax) ? D.sMax * (1 - 1e-9) : 1;
  if (!Number.isFinite(D.sMax)) while (h(2 * hi) < h(hi) && hi < 1e6) hi *= 2;
  if (!Number.isFinite(D.sMax)) hi *= 2;
  let a = 0, b = hi; const g = (Math.sqrt(5) - 1) / 2;
  let c = b - g * (b - a), d = a + g * (b - a);
  for (let i = 0; i < 200; i++) { if (h(c) < h(d)) b = d; else a = c; c = b - g * (b - a); d = a + g * (b - a); }
  const s = (a + b) / 2, best = Math.min(h(s), 0);
  return { s: h(s) <= 0 ? s : 0, bound: Math.exp(best) };
}

// ---------------------------------------------------------------- all bounds at one threshold

/** Every bound on P(X ≥ t) at once. Bounds that do not apply are null (with a reason). */
export function bounds(kind, P, t, { q = 3, s = null } = {}) {
  const m = mean(kind, P), exact = tail(kind, P, t), out = { exact, mean: m };
  out.markov = t > 0 ? absMean(kind, P) / t : null; // P(X ≥ t) ≤ P(|X| ≥ t) ≤ E|X|/t
  out.secondUncentered = t > 0 ? secondMoment(kind, P) / t ** 2 : null; // ≤ P(|X| ≥ t) ≤ E[X²]/t²
  out.chebyshev = t > m ? variance(kind, P) / (t - m) ** 2 : null; // ≤ P(|X − m| ≥ t − m)
  const cq = centralAbsMoment(kind, P, q);
  out.moment = t > m ? cq.value / (t - m) ** q : null; out.momentErr = t > m ? cq.err / (t - m) ** q : 0;
  out.chernoffStar = chernoffClosed(kind, P, t);
  out.chernoffAtS = s == null ? null : chernoffAt(kind, P, t, s);
  return out;
}

// ---------------------------------------------------------------- generalized Markov

/** Generalized Markov with g(y) = (y − m + c)², c ≥ 0, which is nonnegative and nondecreasing for y ≥ m − c:
 *  P(X ≥ t) ≤ E g(X) / g(t) = (σ² + c²)/(t − m + c)² for t > m. The best c is σ²/(t − m), giving σ²/(σ² + (t − m)²). */
export function generalizedMarkov(kind, P, t, c) {
  const m = mean(kind, P), v = variance(kind, P);
  if (!(t > m)) return null;
  if (!(c >= 0) || !Number.isFinite(c)) throw new RangeError('c must be a finite number ≥ 0.');
  return (v + c * c) / (t - m + c) ** 2;
}
export const bestShift = (kind, P, t) => { const m = mean(kind, P); return t > m ? variance(kind, P) / (t - m) : null; };

/** The indicator picture: |y|^k ≥ ε^k·𝟙(|y| > ε) pointwise, the step behind every moment bound. */
export function indicatorPicture(k, eps, ys) {
  if (!(k > 0) || !(eps > 0)) throw new RangeError('Need k > 0 and ε > 0.');
  return ys.map(y => ({ y, power: Math.abs(y) ** k, step: Math.abs(y) > eps ? eps ** k : 0 }));
}

/** Original parameter presets, one per law. */
export const PRESETS = {
  binom: { n: 36, p: 0.15 }, poisson: { lambda: 3.5 }, gamma: { k: 3, theta: 1.5 }, exponential: { k: 1, theta: 2 },
  gauss: { sigma: 1.2 }, lognormal: { sigma: 0.7 },
};
export const presetKind = key => (key === 'exponential' ? 'gamma' : key);

// ---------------------------------------------------------------- sample mean of Bernoulli draws

/** Relative entropy D(a ‖ p) between Bernoulli(a) and Bernoulli(p), in nats. */
export function klBernoulli(a, p) {
  if (!(p > 0 && p < 1) || !(a >= 0 && a <= 1)) throw new RangeError('Need 0 < p < 1 and 0 ≤ a ≤ 1.');
  const term = (x, y) => (x === 0 ? 0 : x * Math.log(x / y));
  return term(a, p) + term(1 - a, 1 - p);
}
/** P(X̄_n ≥ a) for X̄_n the mean of n Bernoulli(p): exact, Chebyshev and Chernoff exp(−n D(a‖p)). */
export function sampleMeanBounds(p, a, n) {
  if (!Number.isInteger(n) || n < 1 || n > 2000) throw new RangeError('n must be an integer from 1 to 2000.');
  if (!(a > p && a < 1)) throw new RangeError('Need p < a < 1.');
  const P = { n, p }, k = Math.ceil(n * a - 1e-12);
  return { exact: k > n ? 0 : discreteSum('binom', P, () => 1, k), chebyshev: p * (1 - p) / (n * (a - p) ** 2), chernoff: Math.exp(-n * klBernoulli(a, p)) };
}

// ---------------------------------------------------------------- practice

const pick = (r, xs) => xs[Math.floor(r() * xs.length)];
/** A practice problem: a nonnegative law, a threshold, and the Markov, Chebyshev and best-Chernoff numbers. */
export function practiceProblem(seed) {
  const r = createUniform(seed), kind = pick(r, ['poisson', 'gamma', 'binom']);
  const P = kind === 'poisson' ? { lambda: pick(r, [1.5, 2.5, 4, 6]) } : kind === 'gamma' ? { k: pick(r, [1, 2, 3]), theta: pick(r, [0.5, 1.5, 2]) } : { n: pick(r, [10, 20, 30]), p: pick(r, [0.1, 0.25, 0.4]) };
  // binomial thresholds stay below n (at t = n the Chernoff bound equals the exact tail pⁿ)
  const m = mean(kind, P), t = Math.round(m * pick(r, kind === 'binom' ? [1.5, 2] : [2, 2.5, 3]) * 2) / 2;
  const B = bounds(kind, P, t, { q: 2 });
  return { kind, P, t, answers: { markov: B.markov, chebyshev: B.chebyshev, chernoff: B.chernoffStar.bound } };
}

// ---- practice text, solution and grading (moved from the page controller) ----

const minus = s => String(s).replace(/-/g, '−');
/** Probabilities over many decades: fixed digits near 1, scientific notation when small (as on the page). */
function prob(v) {
  if (v == null || Number.isNaN(v)) return '—';
  if (v === Infinity) return '∞';
  if (v === 0) return '0';
  return v >= 1e-3 ? minus(v.toPrecision(4)).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '') : minus(v.toExponential(2)).replace('e', ' × 10^');
}
const fix = (v, d = 3) => (v == null || !Number.isFinite(v) ? '—' : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));

/** Answer controls of the practice form, in grading order. */
export const PRACTICE_FIELDS = [
  { id: 'ans-markov', label: 'Markov' },
  { id: 'ans-cheb', label: 'Chebyshev' },
  { id: 'ans-chern', label: 'Chernoff' },
];

export function problemText(p) {
  const law = { poisson: `X ~ Poisson(λ = ${p.P.lambda})`, gamma: p.P.k === 1 ? `X ~ exponential with mean θ = ${p.P.theta}` : `X ~ Gamma(k = ${p.P.k}, θ = ${p.P.theta})`, binom: `X ~ Binomial(n = ${p.P.n}, p = ${p.P.p})` }[p.kind];
  return `${law}, and t = ${p.t}.`;
}
export function solutionText(p) {
  const m = mean(p.kind, p.P), v = variance(p.kind, p.P), C = chernoffClosed(p.kind, p.P, p.t);
  const mgf = { poisson: 'ψ_X(s) = exp(λ(e^s − 1)), so s* = ln(t/λ)', gamma: 'ψ_X(s) = (1 − θs)^(−k) for s < 1/θ, so s* = 1/θ − k/t', binom: 'ψ_X(s) = (1 − p + pe^s)^n, so s* = ln(t(1 − p)/((n − t)p))' }[p.kind];
  return [`m = E[X] = ${fix(m, 4)} and σ² = ${fix(v, 4)}.`,
    `Markov: m/t = ${fix(m, 4)}/${p.t} = ${prob(p.answers.markov)}.`,
    `Chebyshev: σ²/(t − m)² = ${fix(v, 4)}/${fix(p.t - m, 4)}² = ${prob(p.answers.chebyshev)}.`,
    `Chernoff: ${mgf} = ${fix(C.s, 4)}, and ψ_X(s*)e^(−s*t) = ${prob(p.answers.chernoff)}. The exact tail is ${prob(tail(p.kind, p.P, p.t).ge)}.`];
}

/** One boolean per PRACTICE_FIELDS entry: within 1% relative; accepts "−" and "a × 10^b" forms. */
export function grade(answers, raw) {
  return [answers.markov, answers.chebyshev, answers.chernoff].map((want, i) => {
    const r = String(raw[i] ?? '').trim().replace('−', '-').replace(/\s*[x×]\s*10\^?/i, 'e'), v = Number(r);
    return r !== '' && Number.isFinite(v) && Math.abs(v - want) <= 0.01 * Math.abs(want);
  });
}

/** Fully correct raw entries, in PRACTICE_FIELDS order. */
export function answerKey(p) {
  const A = p.answers;
  return [A.markov, A.chebyshev, A.chernoff].map(String);
}
