/** Modes of convergence: the implication map and its counterexamples.
 *  Original models for ENEE 620 Lectures 21–23. Pure functions, no DOM.
 *  CDF convention, as in the lectures: F(x) = P(X < x), left-continuous.
 */
import { createUniform, createNormal } from './prng.js';
import { normalCdf, NORMAL_CDF_MAX_ERROR } from './numerics.js';

// ---------------------------------------------------------------- the map

export const MODES = ['as', 'mean', 'prob', 'dist'];
export const MODE_LABEL = { as: 'almost surely', mean: 'in ν-th mean', prob: 'in probability', dist: 'in distribution' };
export const MODE_SHORT = { as: 'a.s.', mean: 'ν-th mean', prob: 'P', dist: 'D' };

/** The implications proved in the lectures; every other implication is a composition of these. */
export const DIRECT = Object.freeze([['as', 'prob'], ['mean', 'prob'], ['prob', 'dist']]);

/** Counterexample used for each implication that fails, keyed 'from>to'. */
export const COUNTEREXAMPLE = Object.freeze({
  'as>mean': 'spike', 'prob>mean': 'spike',
  'mean>as': 'bc', 'prob>as': 'bc',
  'dist>prob': 'reflect', 'dist>as': 'reflect', 'dist>mean': 'reflect',
});

/** Modes in which each counterexample converges (to 0 for spike and bc, to X for reflect),
 *  for the parameter ranges the panels use: spike with aν ≥ b, bc independent with α ≤ 1. */
export const WITNESS = Object.freeze({
  spike: { as: true, mean: false, prob: true, dist: true },
  bc: { as: false, mean: true, prob: true, dist: true },
  reflect: { as: false, mean: false, prob: false, dist: true },
});

/** Does convergence in mode `from` imply convergence in mode `to`? Reflexive-transitive closure of DIRECT. */
export function implies(from, to) {
  if (!MODES.includes(from) || !MODES.includes(to)) throw new RangeError(`Unknown mode ${from} or ${to}.`);
  const seen = new Set([from]), stack = [from];
  while (stack.length) { const m = stack.pop(); for (const [a, b] of DIRECT) if (a === m && !seen.has(b)) { seen.add(b); stack.push(b); } }
  return seen.has(to);
}

/** Every ordered pair of distinct modes, classified as 'direct', 'composite' or 'fails'. */
export function relations() {
  const out = [];
  for (const from of MODES) for (const to of MODES) {
    if (from === to) continue;
    const key = `${from}>${to}`;
    const kind = DIRECT.some(([a, b]) => a === from && b === to) ? 'direct' : implies(from, to) ? 'composite' : 'fails';
    out.push({ from, to, key, kind, counterexample: kind === 'fails' ? COUNTEREXAMPLE[key] : null });
  }
  return out;
}

// ---------------------------------------------------------------- the spike: X_n = n^a 1{U < n^(-b)}

export const SPIKE_LIMITS = { a: [0.25, 3], b: [0.25, 3], nu: [0.25, 4] };
function checkIn(name, v, [lo, hi]) {
  if (!Number.isFinite(v) || v < lo || v > hi) throw new RangeError(`${name} must be in [${lo}, ${hi}].`);
}
export function checkSpike(a, b, nu = 1) { checkIn('a', a, SPIKE_LIMITS.a); checkIn('b', b, SPIKE_LIMITS.b); checkIn('ν', nu, SPIKE_LIMITS.nu); }
function checkIndex(n) { if (!Number.isInteger(n) || n < 1) throw new RangeError('n must be a positive integer.'); }

/** X_n(u) for U = u uniform on [0, 1): the spike sits on the half-open interval [0, n^(−b)). */
export function spikeValue(a, b, n, u) { checkSpike(a, b); checkIndex(n); return u < n ** -b ? n ** a : 0; }
/** P(X_n ≠ 0) = n^(−b) for n ≥ 1 (the interval [0, n^(−b)) lies inside [0, 1)). */
export function spikeTail(b, n) { checkIndex(n); return n ** -b; }
/** E|X_n|^ν = n^(aν) · n^(−b) = n^(aν − b). */
export function spikeMoment(a, b, nu, n) { checkSpike(a, b, nu); checkIndex(n); return n ** (a * nu - b); }
/** Sign of aν − b. Slider values are multiples of 0.05, so a product that equals b mathematically
 *  is within 1e-12 of it in floating point; the tolerance below is far smaller than the 0.0025 grid gap. */
export function spikeExponentSign(a, b, nu) { checkSpike(a, b, nu); const d = a * nu - b; return Math.abs(d) < 1e-9 ? 0 : Math.sign(d); }
/** lim E|X_n|^ν: 0 when aν < b, 1 when aν = b, ∞ when aν > b. */
export function spikeMeanLimit(a, b, nu) { const s = spikeExponentSign(a, b, nu); return s < 0 ? 0 : s === 0 ? 1 : Infinity; }
/** The largest n with X_n(u) ≠ 0, i.e. with u < n^(−b); finite for every u > 0, which is why X_n → 0 a.s.
 *  Exact while it is below 2^52; beyond that the floating-point estimate ⌈u^(−1/b)⌉ − 1 is returned. */
export function spikeLastNonzero(b, u) {
  checkIn('b', b, SPIKE_LIMITS.b);
  if (!(u >= 0 && u < 1)) throw new RangeError('u must be in [0, 1).');
  if (u === 0) return Infinity;
  const est = Math.ceil(u ** (-1 / b)) - 1;
  // Above 2^52 consecutive integers are no longer all representable, so the estimate is returned as is.
  if (est > 2 ** 52) return est;
  let n = Math.max(0, est);
  while (u < (n + 1) ** -b) n++;
  while (n >= 1 && !(u < n ** -b)) n--;
  return n;
}

// ---------------------------------------------------------------- Borel–Cantelli playground

export const BC_LIMITS = { c: [0.05, 1], alpha: [0.25, 3] };
export function checkBC(c, alpha) { checkIn('c', c, BC_LIMITS.c); checkIn('α', alpha, BC_LIMITS.alpha); }
/** p_n = c·n^(−α) ≤ 1 because c ≤ 1; nonincreasing in n. */
export function bcProb(c, alpha, n) { checkBC(c, alpha); checkIndex(n); return c * n ** -alpha; }
/** Σ p_n < ∞ exactly when α > 1 (p-series). */
export const bcSummable = (c, alpha) => { checkBC(c, alpha); return alpha > 1; };

/** Σ_{n=1}^{N} p_n. Plain summation from the smallest term upward; relative rounding error below N·2^(−53). */
export function bcPartialSum(c, alpha, N) {
  checkBC(c, alpha); checkIndex(N);
  let s = 0; for (let n = N; n >= 1; n--) s += c * n ** -alpha; return s;
}
/** Bounds on the tail Σ_{n ≥ M} p_n. Infinite when α ≤ 1. Otherwise the first K − M terms are summed and the rest
 *  bracketed by the integral test for a decreasing f: ∫_K^∞ f ≤ Σ_{n ≥ K} f(n) ≤ f(K) + ∫_K^∞ f. */
export function bcTailSum(c, alpha, M, terms = 20000) {
  checkBC(c, alpha); checkIndex(M);
  if (alpha <= 1) return { lo: Infinity, hi: Infinity };
  const K = M + terms;
  let s = 0; for (let n = K - 1; n >= M; n--) s += c * n ** -alpha;
  const integral = c * K ** (1 - alpha) / (alpha - 1);
  return { lo: s + integral, hi: s + integral + c * K ** -alpha };
}
/** Exact P(at least one event with M ≤ n ≤ N).
 *  Independent: 1 − Π(1 − p_n), evaluated as −expm1(Σ log1p(−p_n)).
 *  Nested A_n = {U < p_n}: the events decrease, so the union is A_M and the probability is p_M. */
export function bcWindowProbability(c, alpha, M, N, mode = 'independent') {
  checkBC(c, alpha); checkIndex(M); checkIndex(N);
  if (N < M) throw new RangeError('N must be at least M.');
  if (mode === 'nested') return c * M ** -alpha;
  if (mode !== 'independent') throw new RangeError(`Unknown mode ${mode}.`);
  let s = 0;
  for (let n = M; n <= N; n++) { const p = c * n ** -alpha; if (p >= 1) return 1; s += Math.log1p(-p); }
  return -Math.expm1(s);
}
/** Number of nested events {U < p_n} that occur at U = u: #{n ≥ 1 : c·n^(−α) > u}, finite for every u > 0. */
export function nestedCount(c, alpha, u) {
  checkBC(c, alpha);
  if (!(u >= 0 && u < 1)) throw new RangeError('u must be in [0, 1).');
  if (u === 0) return Infinity;
  if (u >= c) return 0;
  const est = Math.ceil((c / u) ** (1 / alpha)) - 1;
  if (est > 2 ** 52) return est; // beyond exact integer resolution; see spikeLastNonzero
  let k = Math.max(0, est);
  while (c * (k + 1) ** -alpha > u) k++;
  while (k >= 1 && !(c * k ** -alpha > u)) k--;
  return k;
}
/** Seeded occurrence rasters: for each ω (row), the indices n ≤ N at which A_n occurs.
 *  Independent rows draw one uniform per n; nested rows draw one U and take A_n = {U < p_n}. */
export function simulateBC({ c, alpha, N, rows, seed, mode = 'independent' }) {
  checkBC(c, alpha); checkIndex(N); checkIndex(rows);
  if (mode !== 'independent' && mode !== 'nested') throw new RangeError(`Unknown mode ${mode}.`);
  const rand = createUniform(seed), p = Float64Array.from({ length: N + 1 }, (_, n) => (n ? c * n ** -alpha : 0)), out = [];
  for (let r = 0; r < rows; r++) {
    const events = [];
    if (mode === 'independent') { for (let n = 1; n <= N; n++) if (rand() < p[n]) events.push(n); }
    else { const u = rand(); for (let n = 1; n <= N && u < p[n]; n++) events.push(n); out.push({ events, u }); continue; }
    out.push({ events });
  }
  return out;
}

// ---------------------------------------------------------------- reflection: X_n = −X for symmetric X

/** Symmetric laws with F(x) = P(X < x) (continuous, so P(X ≤ x) is the same) and P(|X| > t). */
export const SYMMETRIC_LAWS = Object.freeze({
  uniform: {
    label: 'Uniform on [−1, 1)', range: [-1.5, 1.5], cdfError: 0,
    cdf: x => (x <= -1 ? 0 : x >= 1 ? 1 : (x + 1) / 2),
    absTail: t => (t < 0 ? 1 : t >= 1 ? 0 : 1 - t),
    sampler: seed => { const r = createUniform(seed); return () => 2 * r() - 1; },
  },
  gauss: {
    label: 'Standard Gaussian', range: [-3.5, 3.5], cdfError: NORMAL_CDF_MAX_ERROR,
    cdf: x => normalCdf(x),
    absTail: t => (t < 0 ? 1 : 2 * (1 - normalCdf(t))),
    sampler: seed => createNormal(seed),
  },
  laplace: {
    label: 'Laplace, density ½e^(−|x|)', range: [-5, 5], cdfError: 0,
    cdf: x => (x < 0 ? 0.5 * Math.exp(x) : 1 - 0.5 * Math.exp(-x)),
    absTail: t => (t < 0 ? 1 : Math.exp(-t)),
    sampler: seed => { const r = createUniform(seed); return () => { const e = -Math.log(1 - r()); return r() < 0.5 ? -e : e; }; },
  },
});
function law(name) { const L = SYMMETRIC_LAWS[name]; if (!L) throw new RangeError(`Unknown law ${name}.`); return L; }
/** P(|X_n − X| > ε) = P(2|X| > ε) = P(|X| > ε/2), the same for every n. */
export function reflectGap(name, eps) {
  if (!(eps > 0) || !Number.isFinite(eps)) throw new RangeError('ε must be positive.');
  return law(name).absTail(eps / 2);
}
/** Seeded draws: the fraction with |X_n − X| = 2|X| > ε. */
export function simulateReflect(name, eps, count, seed) {
  if (!(eps > 0) || !Number.isFinite(eps)) throw new RangeError('ε must be positive.');
  checkIndex(count);
  const draw = law(name).sampler(seed); let k = 0;
  for (let i = 0; i < count; i++) { const x = draw(); if (Math.abs(-x - x) > eps) k++; }
  return k / count;
}

// ---------------------------------------------------------------- continuity points: X_n = c ± 1/n → c

/** One-sided values at the jump point c for X_n = c + dir/n (dir = +1 from above, −1 from below) and its limit X = c.
 *  Computed from the order of X_n and c, not from floating-point c ± 1/n. */
export function jumpValues(dir, n) {
  if (dir !== 1 && dir !== -1) throw new RangeError('dir must be +1 or −1.');
  checkIndex(n);
  const below = dir < 0 ? 1 : 0; // X_n < c exactly when X_n approaches from below
  return { less: below, lessEq: below, limitLess: 0, limitLessEq: 1 };
}
/** P(X_n < x) for the point mass at c + dir/n. */
export function shiftCdf(c, dir, n, x) { jumpValues(dir, n); return x > c + dir / n ? 1 : 0; }

// ---------------------------------------------------------------- practice

const pick = (rand, list) => list[Math.floor(rand() * list.length)];
const NU = [0.5, 1, 2, 3];

/** Which modes hold for a practice sequence. The limit is 0 for spike, bc and nested, and X for reflect. */
export function modesOf(p) {
  switch (p.kind) {
    case 'spike': return { as: true, mean: p.a * p.nu < p.b - 1e-9, prob: true, dist: true };
    case 'bc': return { as: p.alpha > 1, mean: true, prob: true, dist: true };
    case 'nested': return { as: true, mean: true, prob: true, dist: true };
    case 'reflect': return { as: false, mean: false, prob: false, dist: true };
    default: throw new RangeError(`Unknown practice kind ${p.kind}.`);
  }
}
/** Seeded original practice problem: a sequence, a ν, and the four yes/no answers. */
export function practiceProblem(seed) {
  const rand = createUniform(seed), kind = pick(rand, ['spike', 'bc', 'nested', 'reflect']), nu = pick(rand, NU);
  let p;
  if (kind === 'spike') p = { kind, nu, a: pick(rand, [0.5, 0.75, 1.5, 2.5]), b: pick(rand, [0.5, 1.5, 3]) };
  else if (kind === 'bc') p = { kind, nu, c: pick(rand, [0.3, 0.5, 0.7, 0.9]), alpha: pick(rand, [0.5, 0.7, 0.8, 1.2, 1.5, 2.5]) };
  else if (kind === 'nested') p = { kind, nu, c: pick(rand, [0.3, 0.5, 0.7, 0.9]), alpha: pick(rand, [0.5, 0.8]) };
  else p = { kind, nu, law: pick(rand, ['uniform', 'gauss', 'laplace']) };
  return { ...p, answers: modesOf(p) };
}

// ---- practice text, solution and grading (moved from the page controller) ----

const yes = b => (b ? 'Yes' : 'No');
const round6 = v => Math.round(v * 1e6) / 1e6;
const minus = t => String(t).replace(/^-/, '−');

const YES_NO = [['', 'Choose…'], ['yes', 'Yes'], ['no', 'No']];
/** Answer controls of the practice form, in grading order (the MODES order). */
export const PRACTICE_FIELDS = [
  { id: 'ans-as', label: 'Almost surely?', options: YES_NO },
  { id: 'ans-mean', label: 'In ν-th mean?', options: YES_NO },
  { id: 'ans-prob', label: 'In probability?', options: YES_NO },
  { id: 'ans-dist', label: 'In distribution?', options: YES_NO },
];

export function problemText(p) {
  switch (p.kind) {
    case 'spike': return `U is uniform on [0, 1) and X_n = n^${p.a} · 1{U < n^(−${p.b})}. Limit: 0. Take ν = ${p.nu}.`;
    case 'bc': return `X_n = 1(A_n) for independent events with P(A_n) = ${p.c}·n^(−${p.alpha}). Limit: 0. Take ν = ${p.nu}.`;
    case 'nested': return `U is uniform on [0, 1) and X_n = 1{U < ${p.c}·n^(−${p.alpha})}. Limit: 0. Take ν = ${p.nu}.`;
    default: return `X has the law “${SYMMETRIC_LAWS[p.law].label}” and X_n = −X for every n. Limit: X. Take ν = ${p.nu}.`;
  }
}
export function solutionText(p) {
  const A = p.answers;
  switch (p.kind) {
    case 'spike': {
      const e = round6(p.a * p.nu - p.b);
      return [`Almost surely: ${yes(A.as)}. For U > 0, X_n = 0 once n^(−${p.b}) ≤ U, so every path is eventually 0.`,
        `ν-th mean: ${yes(A.mean)}. E|X_n|^${p.nu} = n^(${p.a}·${p.nu} − ${p.b}) = n^(${minus(e)}), which ${e < 0 ? '→ 0' : e === 0 ? 'equals 1 for every n' : '→ ∞'}.`,
        `In probability: ${yes(A.prob)}. P(X_n ≠ 0) = n^(−${p.b}) → 0.`, `In distribution: ${yes(A.dist)}, implied by convergence in probability.`];
    }
    case 'bc': return [
      A.as ? `Almost surely: Yes. α = ${p.alpha} > 1, so Σ P(A_n) < ∞ and BC(i) gives finitely many A_n with probability 1.`
        : `Almost surely: No. α = ${p.alpha} ≤ 1, so Σ P(A_n) = ∞; the events are independent, so BC(ii) gives X_n = 1 infinitely often, while X_n = 0 infinitely often too.`,
      `ν-th mean: Yes. E|X_n|^${p.nu} = P(A_n) = ${p.c}·n^(−${p.alpha}) → 0.`, `In probability: Yes. P(|X_n| > ε) ≤ P(A_n) → 0.`, 'In distribution: Yes, implied by convergence in probability.'];
    case 'nested': return [
      `Almost surely: Yes. A fixed U > 0 lies below ${p.c}·n^(−${p.alpha}) for only finitely many n${p.alpha <= 1 ? ', even though Σ P(A_n) = ∞: the events are nested, not independent, so BC(ii) does not apply' : ''}.`,
      `ν-th mean: Yes. E|X_n|^${p.nu} = P(U < ${p.c}·n^(−${p.alpha})) → 0.`, 'In probability: Yes.', 'In distribution: Yes.'];
    default: return [
      'Almost surely: No. X_n − X = −2X, which is not 0 unless X = 0, an event of probability 0.',
      `ν-th mean: No. E|X_n − X|^${p.nu} = 2^${p.nu}·E|X|^${p.nu}, a positive constant.`,
      'In probability: No. P(|X_n − X| > ε) = P(|X| > ε/2) is the same for every n and positive for small ε.',
      'In distribution: Yes. X is symmetric, so every X_n = −X has the law of X.'];
  }
}

/** One boolean per PRACTICE_FIELDS entry: each yes/no select must match the mode's truth value. */
export function grade(answers, raw) {
  return MODES.map((k, i) => raw[i] === (answers[k] ? 'yes' : 'no'));
}

/** Fully correct raw entries, in PRACTICE_FIELDS order. */
export function answerKey(p) {
  return MODES.map(k => (p.answers[k] ? 'yes' : 'no'));
}
