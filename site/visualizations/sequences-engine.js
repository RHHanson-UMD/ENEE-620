/** Real sequences, lim sup and lim inf, and Cauchy criteria (ENEE 620 Lectures 21–22). Original sequences only.
 *  Pure functions, no DOM. Indices start at n = 1. */
import { createUniform } from './prng.js';

export const HORIZON = 200000;

// ---------------------------------------------------------------- the sequences

/** Sequences with known lim sup and lim inf (±Infinity allowed). `limit` is set when they agree and are finite. */
export const SEQUENCES = {
  decay: { label: 'xₙ = 2 + (−1)ⁿ·3/√n: oscillation with decaying amplitude', x: n => 2 + (n % 2 ? -1 : 1) * 3 / Math.sqrt(n), limsup: 2, liminf: 2 },
  rise: { label: 'xₙ = 3 − 4/(n + 1): increasing and bounded', x: n => 3 - 4 / (n + 1), limsup: 3, liminf: 3, monotone: 'up' },
  fall: { label: 'xₙ = 1 + 5/(n + 2): decreasing and bounded', x: n => 1 + 5 / (n + 2), limsup: 1, liminf: 1, monotone: 'down' },
  log: { label: 'xₙ = ln n: increasing and unbounded', x: n => Math.log(n), limsup: Infinity, liminf: Infinity, monotone: 'up' },
  clusters: { label: 'xₙ = 0.5 + (−1)ⁿ(1 + 2/n): two cluster points', x: n => 0.5 + (n % 2 ? -1 : 1) * (1 + 2 / n), limsup: 1.5, liminf: -0.5 },
  grow: { label: 'xₙ = (−1)ⁿ√n: growing oscillation', x: n => (n % 2 ? -1 : 1) * Math.sqrt(n), limsup: Infinity, liminf: -Infinity },
  drift: { label: 'xₙ = sin √n: a slowly drifting cluster', x: n => Math.sin(Math.sqrt(n)), limsup: 1, liminf: -1 },
};
for (const S of Object.values(SEQUENCES)) if (S.limsup === S.liminf && Number.isFinite(S.limsup)) S.limit = S.limsup;
export const EPS_KEYS = ['decay', 'rise', 'fall', 'log'];
export const ENVELOPE_KEYS = ['decay', 'clusters', 'grow', 'drift'];
export function sequence(key) { const S = SEQUENCES[key]; if (!S) throw new RangeError(`Unknown sequence ${key}.`); return S; }
export const values = (key, n) => Array.from({ length: n }, (_, i) => sequence(key).x(i + 1));

const suffix = new Map();
/** sup_{k≥n} x_k and inf_{k≥n} x_k for n = 1..count, over k ≤ HORIZON; ±Infinity where the sequence is unbounded on that side. */
export function envelopes(key, count) {
  const S = sequence(key);
  if (!suffix.has(key)) {
    const hi = new Float64Array(HORIZON + 2).fill(-Infinity), lo = new Float64Array(HORIZON + 2).fill(Infinity);
    for (let n = HORIZON; n >= 1; n--) { const v = S.x(n); hi[n] = Math.max(v, hi[n + 1]); lo[n] = Math.min(v, lo[n + 1]); }
    suffix.set(key, { hi, lo });
  }
  const { hi, lo } = suffix.get(key);
  return { sup: Array.from({ length: count }, (_, i) => (S.limsup === Infinity ? Infinity : hi[i + 1])), inf: Array.from({ length: count }, (_, i) => (S.liminf === -Infinity ? -Infinity : lo[i + 1])) };
}

/** The smallest N with |x_n − L| < ε for every n ≥ N (checked to HORIZON; every preset's distance to its limit is
 *  eventually decreasing well before that). null when there is no finite limit. */
export function epsN(key, eps) {
  const S = sequence(key); if (S.limit == null) return null;
  for (let n = HORIZON; n >= 1; n--) if (!(Math.abs(S.x(n) - S.limit) < eps)) return n + 1;
  return 1;
}

// ---------------------------------------------------------------- limits of sets through indicators

/** A_n = [0, a_n) ⊂ [0, 1) with a_n = 0.5 + 0.3 sin n. The values sin n (n = 1, 2, …) are dense in [−1, 1] but never
 *  equal ±1, so a_n comes arbitrarily close to 0.8 and 0.2 infinitely often without reaching either:
 *  lim sup A_n = [0, 0.8) (0.8 is in no A_n) and lim inf A_n = [0, 0.2] (0.2 is in every A_n). */
export const setEnd = n => 0.5 + 0.3 * Math.sin(n);
export const inSet = (omega, n) => omega >= 0 && omega < setEnd(n);
export const inLimsup = omega => omega >= 0 && omega < 0.8;
export const inLiminf = omega => omega >= 0 && omega <= 0.2;
/** lim sup and lim inf of the indicator sequence 1_{A_n}(ω), read from the terms n ∈ [m, 2m). Exact for every ω at least
 *  0.002 from 0.2 and 0.8, and at 0.2 and 0.8 themselves; points closer than that need longer ranges. */
/** The fraction of n ≤ count with ω ∈ A_n. */
export function setFraction(omega, count = 200000) { let c = 0; for (let n = 1; n <= count; n++) if (inSet(omega, n)) c++; return c / count; }
export function indicatorLimits(omega, m = 100000) {
  let hi = 0, lo = 1; for (let n = m; n < 2 * m; n++) { const v = inSet(omega, n) ? 1 : 0; hi = Math.max(hi, v); lo = Math.min(lo, v); }
  return { limsup: hi, liminf: lo };
}

// ---------------------------------------------------------------- Cauchy criterion for real sequences

export const CAUCHY = {
  alt: { label: 'sₙ = 1 − 1/2 + 1/3 − … ± 1/n: converges (to ln 2)', limit: Math.LN2 },
  harm: { label: 'Hₙ = 1 + 1/2 + … + 1/n: gaps shrink, but it diverges', limit: Infinity },
  drift: { label: 'xₙ = sin √n: gaps shrink, but it keeps wandering', limit: null },
};
const cauchyCache = new Map();
/** The first `count` terms of a Cauchy-panel sequence (count ≤ HORIZON). */
export function cauchyValues(key, count) {
  if (!CAUCHY[key]) throw new RangeError(`Unknown sequence ${key}.`);
  if (!cauchyCache.has(key)) {
    const v = new Float64Array(HORIZON + 1); let s = 0;
    for (let n = 1; n <= HORIZON; n++) { if (key === 'alt') s += (n % 2 ? 1 : -1) / n; else if (key === 'harm') s += 1 / n; else s = Math.sin(Math.sqrt(n)); v[n] = s; }
    cauchyCache.set(key, v);
  }
  return Array.from(cauchyCache.get(key).subarray(1, count + 1));
}
/** sup_{k≥1} |x_{n+k} − x_n| for n = 1..count: exactly 1/(n + 1) for the alternating sum, +∞ for the harmonic sum,
 *  and over k ≤ HORIZON − n for sin √n. */
export function cauchySup(key, count) {
  if (key === 'alt') return Array.from({ length: count }, (_, i) => 1 / (i + 2));
  if (key === 'harm') return new Array(count).fill(Infinity);
  const v = cauchyValues('drift', HORIZON), hi = new Float64Array(HORIZON + 1).fill(-Infinity), lo = new Float64Array(HORIZON + 1).fill(Infinity);
  for (let n = HORIZON - 1; n >= 1; n--) { hi[n] = Math.max(v[n], hi[n + 1]); lo[n] = Math.min(v[n], lo[n + 1]); }
  return Array.from({ length: count }, (_, i) => Math.max(hi[i + 2] - v[i], v[i] - lo[i + 2]));
}
/** The smallest N with sup_{k≥1} |x_{n+k} − x_n| < ε for every n ≥ N, or null if there is none. */
export function cauchyN(key, eps) {
  if (key === 'harm') return null;
  if (key === 'alt') { let n = 1; while (!(1 / (n + 1) < eps)) n++; return n; }
  return null; // sin √n: lim sup is 1 and lim inf is −1, so the sup over k never drops below 1
}

// ---------------------------------------------------------------- the q.m. Cauchy criterion

/** Σ_{t>n} t^{−s} for s > 1 (direct sum to M, then Euler–Maclaurin); +∞ for s ≤ 1. */
export function tailSum(s, n) {
  if (!(s > 1)) return Infinity;
  const M = Math.max(n + 1, 64); let sum = 0;
  for (let t = n + 1; t < M; t++) sum += t ** -s;
  return sum + M ** (1 - s) / (s - 1) + M ** -s / 2 + s * M ** (-s - 1) / 12 - s * (s + 1) * (s + 2) * M ** (-s - 3) / 720 + s * (s + 1) * (s + 2) * (s + 3) * (s + 4) * M ** (-s - 5) / 30240;
}
/** E|X_{n+k} − X_n|² = var(Z)·Σ_{t=n+1}^{n+k} t^{−2p} for X_n = Σ_{t≤n} t^{−p} Z_t. */
export const qmGap = (p, n, k, v = 1) => { let s = 0; for (let t = n + 1; t <= n + k; t++) s += t ** (-2 * p); return v * s; };
/** sup_{k≥1} E|X_{n+k} − X_n|² = var(Z)·Σ_{t>n} t^{−2p}: finite and tending to 0 exactly when p > 1/2. */
export const qmSup = (p, n, v = 1) => v * tailSum(2 * p, n);
export const STEP = { label: 'uniform on [−√3, √3]', variance: 1 };
/** Seeded paths X_1..X_T of X_n = Σ_{t≤n} t^{−p} Z_t with Z_t uniform on [−√3, √3]. */
export function qmPaths(p, T, count, seed) {
  return Array.from({ length: count }, (_, j) => {
    const u = createUniform((seed * 1000003 + j * 7919 + 1) >>> 0), x = new Array(T); let s = 0;
    for (let t = 1; t <= T; t++) { s += t ** -p * Math.sqrt(3) * (2 * u() - 1); x[t - 1] = s; }
    return x;
  });
}

// ---------------------------------------------------------------- practice

const pick = (r, xs) => xs[Math.floor(r() * xs.length)];
/** ε–N for c + (−1)ⁿb/√n, lim sup and lim inf of c + a(−1)ⁿ + d/n, and a q.m. gap. ε = num/den is kept rational. */
export function practiceProblem(seed) {
  const r = createUniform(seed >>> 0);
  const b = pick(r, [2, 3, 5]), [num, den] = pick(r, [[1, 10], [1, 5], [1, 4], [2, 5]]), c = pick(r, [-1, 1, 4]);
  const a = pick(r, [1, 2, 3]), d = pick(r, [1, 4]), c2 = pick(r, [0, 0.5, 2]);
  const p = pick(r, [0.5, 0.75, 1.5]), v = pick(r, [1, 2, 3]), n = pick(r, [1, 2, 3]), k = pick(r, [2, 3]);
  const N = Math.floor((b * b * den * den) / (num * num)) + 1; // |x_n − c| = b/√n < ε ⇔ n > b²/ε²
  return { b, eps: num / den, epsText: `${num}/${den}`, c, a, d, c2, p, v, n, k, answers: { N, limsup: c2 + a, liminf: c2 - a, gap: qmGap(p, n, k, v) } };
}

// ---------------------------------------------------------------- practice text, grading and answer fields
// (moved from real-sequences-cauchy.js so other pages can import them without the DOM controller)

const minus = s => String(s).replace(/-/g, '−');
const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const num = v => minus(String(v)), less = v => (v < 0 ? `+ ${-v}` : `− ${v}`);
export const problemText = P => `(a) xₙ = ${num(P.c)} + (−1)ⁿ·${P.b}/√n converges to ${num(P.c)}; find the smallest N with |xₙ ${less(P.c)}| < ε = ${P.epsText} for all n ≥ N. (b) For yₙ = ${P.c2} + ${P.a}·(−1)ⁿ + ${P.d}/n, give lim sup yₙ and lim inf yₙ. (c) Xₙ = Σ_{t≤n} t^{−${P.p}} Z_t with independent zero-mean Z_t of variance ${P.v}; give E|X_${P.n + P.k} − X_${P.n}|².`;
export function solutionText(P) {
  const b2 = P.b * P.b;
  return [`(a) |xₙ ${less(P.c)}| = ${P.b}/√n < ${P.epsText} exactly when n > ${b2}/(${P.epsText})² = ${fmt(b2 / P.eps ** 2, 2)}, so N = ${P.answers.N}.`,
    `(b) Even terms are ${P.c2} + ${P.a} + ${P.d}/n, decreasing to ${fmt(P.answers.limsup, 2)}; odd terms are ${P.c2} − ${P.a} + ${P.d}/n, decreasing to ${fmt(P.answers.liminf, 2)}. So lim sup = ${fmt(P.answers.limsup, 2)} and lim inf = ${fmt(P.answers.liminf, 2)}.`,
    `(c) The terms are independent with mean 0, so E|X_${P.n + P.k} − X_${P.n}|² = ${P.v}·Σ_{t=${P.n + 1}}^{${P.n + P.k}} t^{−${2 * P.p}} = ${fmt(P.answers.gap, 4)}.`];
}
export function grade(answers, raw) {
  return ['N', 'limsup', 'liminf', 'gap'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 1e-3; });
}
/** One entry per answer control of the lesson practice form, in the order grade() reads raw. */
export const PRACTICE_FIELDS = [
  { id: 'ans-N', label: 'N(ε)' },
  { id: 'ans-sup', label: 'lim sup yₙ' },
  { id: 'ans-inf', label: 'lim inf yₙ' },
  { id: 'ans-gap', label: 'E|X_{n+k} − Xₙ|²' },
];
/** The raw strings, in PRACTICE_FIELDS order, that grade() accepts as fully correct. */
export function answerKey(P) { return [String(P.answers.N), String(P.answers.limsup), String(P.answers.liminf), String(P.answers.gap)]; }
