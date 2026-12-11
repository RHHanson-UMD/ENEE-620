/** Martingales in discrete time: a random walk S_k = ξ₁ + … + ξ_k with independent steps taking the values −1, 0 and 2,
 *  its conditional mean given the information up to k, the sub/super classification under drift, the compensated
 *  square S_k² − kσ², and a product of independent mean-1 factors. Original models and parameters. Pure functions,
 *  no DOM.
 *
 *  Conventions: ℱ_k = σ(ξ₁, …, ξ_k) with ℱ₀ trivial; S₀ = 0. Equalities between conditional expectations hold almost
 *  surely. Simulations use the seeded generator in prng.js.
 */
import { createUniform } from './prng.js';

/** The values a step can take. */
export const VALUES = [-1, 0, 2];
/** Step laws for the figure: probabilities of −1, 0 and 2. */
export const LAWS = {
  fair: { label: 'P(ξ = −1) = 1/2, P(ξ = 0) = 1/4, P(ξ = 2) = 1/4: mean 0', p: [0.5, 0.25, 0.25] },
  up: { label: 'P(ξ = −1) = 0.4, P(ξ = 0) = 0.3, P(ξ = 2) = 0.3: mean 0.2', p: [0.4, 0.3, 0.3] },
  down: { label: 'P(ξ = −1) = 0.6, P(ξ = 0) = 0.2, P(ξ = 2) = 0.2: mean −0.2', p: [0.6, 0.2, 0.2] },
};
/** Means of the step laws used here are multiples of 0.05, so a |mean| below this is a zero mean, not rounding. */
export const ZERO_MEAN = 1e-12;

/** Checks a step law: three probabilities, non-negative, summing to 1. */
export function stepLaw(p) {
  if (!Array.isArray(p) || p.length !== VALUES.length || !p.every(x => Number.isFinite(x) && x >= 0)) throw new RangeError('A step law is three non-negative probabilities for −1, 0 and 2.');
  if (Math.abs(p.reduce((a, b) => a + b, 0) - 1) > 1e-12) throw new RangeError('Step probabilities must sum to 1.');
  return p;
}
export const lawOf = key => { const L = LAWS[key]; if (!L) throw new RangeError(`Unknown step law ${key}.`); return L.p; };
/** E ξ and Var ξ. */
export const stepMean = p => stepLaw(p).reduce((s, q, i) => s + q * VALUES[i], 0);
export const stepVariance = p => { const m = stepMean(p); return p.reduce((s, q, i) => s + q * (VALUES[i] - m) ** 2, 0); };
/** E[S_m | ℱ_k] = S_k + (m − k)·E ξ for m ≥ k, on an outcome where S_k = s. */
export function conditionalMean(p, s, k, m) {
  if (!(Number.isInteger(k) && Number.isInteger(m) && k >= 0 && m >= k)) throw new RangeError('Need whole numbers 0 ≤ k ≤ m.');
  return s + (m - k) * stepMean(p);
}
/** Martingale, submartingale (E ξ > 0) or supermartingale (E ξ < 0). */
export function classify(p) { const m = stepMean(p); return Math.abs(m) < ZERO_MEAN ? 'martingale' : m > 0 ? 'submartingale' : 'supermartingale'; }

/** One step from a uniform draw on [0, 1). */
const draw = (p, u) => (u < p[0] ? VALUES[0] : u < p[0] + p[1] ? VALUES[1] : VALUES[2]);
/** `count` seeded walks S₀ = 0, S₁, …, S_K. */
export function walks(p, count, K, seed = 1) {
  stepLaw(p); const r = createUniform(seed);
  return Array.from({ length: count }, () => { const s = [0]; for (let k = 1; k <= K; k++) s.push(s[k - 1] + draw(p, r())); return s; });
}
/** The three possible next values S_k + v with their probabilities, and their mean. */
export function nextValues(p, s) { return { values: VALUES.map((v, i) => ({ value: s + v, prob: p[i] })), mean: s + stepMean(p) }; }

/** Product martingale M_k = Y₁⋯Y_k with independent factors Y = 1/2 or 3/2, probability 1/2 each (E Y = 1). */
export const FACTORS = { values: [0.5, 1.5], p: [0.5, 0.5] };

// ---------------------------------------------------------------- practice

const pick = (r, xs) => xs[Math.floor(r() * xs.length)];
/** Practice step laws on {−1, 0, 2}: four with mean 0 and five with a drift. */
const PRACTICE_LAWS = [[0.2, 0.7, 0.1], [0.4, 0.4, 0.2], [0.5, 0.25, 0.25], [0.6, 0.1, 0.3], [0.3, 0.4, 0.3], [0.5, 0.3, 0.2], [0.2, 0.5, 0.3], [0.6, 0.25, 0.15], [0.4, 0.5, 0.1]];
/** Values S₃ can take: sums of three steps from {−1, 0, 2}. */
export const S3_VALUES = [-3, -2, -1, 0, 1, 2, 3, 4, 6];
const round6 = v => Math.round(v * 1e6) / 1e6;
/** A step law, an observed S₃ = s and a later index m: give E ξ, E[S_m | ℱ₃] and the type of (S_k). */
export function practiceProblem(seed) {
  const r = createUniform(seed >>> 0), p = pick(r, PRACTICE_LAWS), s = pick(r, S3_VALUES), m = pick(r, [5, 6, 8, 10]);
  const mean = round6(stepMean(p));
  return { p, s, k: 3, m, answers: { mean, cond: round6(conditionalMean(p, s, 3, m)), type: classify(p) } };
}
const minus = s => String(s).replace(/-/g, '−');
const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const num = v => minus(String(v));
export const TYPES = [['martingale', 'Martingale'], ['submartingale', 'Submartingale'], ['supermartingale', 'Supermartingale']];
export const problemText = P => `The steps ξ₁, ξ₂, … are independent, each taking the value −1 with probability ${P.p[0]}, 0 with probability ${P.p[1]} and 2 with probability ${P.p[2]}, and S_k = ξ₁ + … + ξ_k. On an outcome where S₃ = ${num(P.s)}, give E ξ, E[S_${P.m} | ℱ₃], and say whether (S_k) is a martingale, a submartingale or a supermartingale with respect to ℱ_k = σ(ξ₁, …, ξ_k).`;
export function solutionText(P) {
  const t = TYPES.find(x => x[0] === P.answers.type)[1].toLowerCase();
  return [`E ξ = (−1)(${P.p[0]}) + 0(${P.p[1]}) + 2(${P.p[2]}) = ${fmt(P.answers.mean)}.`,
    `The steps after index 3 are independent of ℱ₃, so E[S_${P.m} | ℱ₃] = S₃ + (${P.m} − 3)·E ξ = ${num(P.s)} + ${P.m - 3}·${fmt(P.answers.mean)} = ${fmt(P.answers.cond)}.`,
    `E[S_{k+1} | ℱ_k] = S_k + E ξ, and E ξ ${P.answers.type === 'martingale' ? '= 0' : P.answers.type === 'submartingale' ? '> 0' : '< 0'}, so (S_k) is a ${t}.`];
}
export function grade(answers, raw) {
  const val = s => { const t = String(s).trim().replace(/−/g, '-'); return t === '' ? NaN : Number(t); };
  const a = val(raw[0]), b = val(raw[1]);
  return [Number.isFinite(a) && Math.abs(a - answers.mean) <= 1e-3, Number.isFinite(b) && Math.abs(b - answers.cond) <= 1e-3, raw[2] === answers.type];
}
/** One entry per answer control of the lesson practice form, in the order grade() reads raw. */
export const PRACTICE_FIELDS = [
  { id: 'ans-mean', label: 'E ξ' },
  { id: 'ans-cond', label: 'E[S_m | ℱ₃]' },
  { id: 'ans-type', label: 'Type of (S_k)', options: [['', 'Choose…'], ...TYPES] },
];
/** The raw strings, in PRACTICE_FIELDS order, that grade() accepts as fully correct. */
export function answerKey(P) { return [String(P.answers.mean), String(P.answers.cond), P.answers.type]; }
