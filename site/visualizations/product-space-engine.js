/** Product spaces for repeated experiments: outcomes ω = (ω₁, ω₂, …) with each ωᵢ in S = {a, b, c}, coordinate
 *  events {ω : ωᵢ ∈ Bᵢ}, cylinder events (finite intersections of them), and their probabilities under two models on
 *  the same Ω: independent trials, and a dependent model with the same one-coordinate law. Original models and
 *  parameters. Pure functions, no DOM.
 *
 *  Conventions: coordinates are numbered from 1. A cylinder event is a map i → Bᵢ for finitely many i, written
 *  { 2: 'a', 5: 'bc' } for {ω : ω₂ = a, ω₅ ∈ {b, c}}; a coordinate not listed is free. Simulations use the seeded
 *  generator in prng.js.
 */
import { createUniform } from './prng.js';

/** The outcome set of one trial. */
export const S = ['a', 'b', 'c'];

/** Trial models on Ω = S × S × ⋯. `q` is the law of every single coordinate; `stay` is the probability that a
 *  coordinate repeats the previous one (0 for independent trials; otherwise a fresh draw from q happens with
 *  probability 1 − stay, so every coordinate still has law q). */
export const MODELS = {
  uniform: { label: 'Independent trials, each value with probability 1/3', q: [1 / 3, 1 / 3, 1 / 3], stay: 0 },
  skewed: { label: 'Independent trials, P(a) = 0.5, P(b) = 0.3, P(c) = 0.2', q: [0.5, 0.3, 0.2], stay: 0 },
  sticky: { label: 'Dependent trials: repeat the previous value with probability 1/2, else draw afresh (each value 1/3)', q: [1 / 3, 1 / 3, 1 / 3], stay: 0.5 },
};

/** Cylinder events for the figure, with Eᵢ = {ω : ωᵢ = a}. */
export const EVENTS = {
  example: { label: 'E₂ ∩ E₅ᶜ', cyl: { 2: 'a', 5: 'bc' } },
  single: { label: 'E₄', cyl: { 4: 'a' } },
  run: { label: 'E₁ ∩ E₂ ∩ E₃', cyl: { 1: 'a', 2: 'a', 3: 'a' } },
  mixed: { label: 'E₁ᶜ ∩ E₃ ∩ E₆ᶜ', cyl: { 1: 'bc', 3: 'a', 6: 'bc' } },
  prefix: { label: 'First eight coordinates fixed: ω₁ … ω₈ = a, c, b, b, a, c, a, b', cyl: { 1: 'a', 2: 'c', 3: 'b', 4: 'b', 5: 'a', 6: 'c', 7: 'a', 8: 'b' } },
};

const SUB = '₀₁₂₃₄₅₆₇₈₉';
export const sub = n => String(n).split('').map(d => SUB[+d]).join('');

export function modelOf(key) { const M = MODELS[key]; if (!M) throw new RangeError(`Unknown model ${key}.`); return M; }
export function eventOf(key) { const E = EVENTS[key]; if (!E) throw new RangeError(`Unknown event ${key}.`); return E.cyl; }

/** Checks a one-trial law: three non-negative probabilities for a, b, c summing to 1. */
export function trialLaw(q) {
  if (!Array.isArray(q) || q.length !== S.length || !q.every(x => Number.isFinite(x) && x >= 0)) throw new RangeError('A trial law is three non-negative probabilities for a, b and c.');
  if (Math.abs(q.reduce((s, x) => s + x, 0) - 1) > 1e-12) throw new RangeError('Trial probabilities must sum to 1.');
  return q;
}
/** Checks a cylinder event and returns its constrained coordinates in increasing order with their sets. */
export function constraints(cyl) {
  const out = Object.entries(cyl).map(([i, B]) => [Number(i), B]).sort((x, y) => x[0] - y[0]);
  if (!out.length) throw new RangeError('A cylinder event constrains at least one coordinate.');
  for (const [i, B] of out) {
    if (!Number.isInteger(i) || i < 1) throw new RangeError('Coordinates are numbered 1, 2, ….');
    if (typeof B !== 'string' || !B.length || [...B].some(x => !S.includes(x)) || new Set(B).size !== B.length) throw new RangeError('Each set Bᵢ is a non-empty set of distinct values from {a, b, c}.');
  }
  return out;
}
/** Does the finite prefix w (an array of values, w[0] = ω₁) meet every constraint? Coordinates beyond the prefix
 *  must not be constrained. */
export function inCylinder(cyl, w) {
  return constraints(cyl).every(([i, B]) => { if (i > w.length) throw new RangeError('The prefix is shorter than the last constrained coordinate.'); return B.includes(w[i - 1]); });
}
/** P(ωᵢ ∈ B) for a one-coordinate law q. */
export const setProb = (q, B) => [...B].reduce((s, x) => s + q[S.indexOf(x)], 0);
/** The product of the one-coordinate probabilities ∏ P(ωᵢ ∈ Bᵢ): P(C) under independent trials. */
export function productOfMarginals(q, cyl) { trialLaw(q); return constraints(cyl).reduce((p, [, B]) => p * setProb(q, B), 1); }

/** P(C) under a model: a forward pass over coordinates 1 … n (n the last constrained coordinate), keeping
 *  v(x) = P(constraints so far met, ωᵢ = x). The step kernel is K(x, y) = stay·[x = y] + (1 − stay)·q(y). */
export function cylinderProb(model, cyl) {
  const { q, stay } = model; trialLaw(q);
  if (!(stay >= 0 && stay <= 1)) throw new RangeError('stay is a probability.');
  const C = new Map(constraints(cyl)), n = Math.max(...C.keys());
  const mask = (i, v) => (C.has(i) ? v.map((p, k) => (C.get(i).includes(S[k]) ? p : 0)) : v);
  let v = mask(1, [...q]);
  for (let i = 2; i <= n; i++) {
    const total = v.reduce((s, p) => s + p, 0);
    v = mask(i, v.map((p, y) => stay * p + (1 - stay) * q[y] * total));
  }
  return v.reduce((s, p) => s + p, 0);
}

/** `count` seeded outcomes, each drawn to its first n coordinates (the rest are not needed for a cylinder event
 *  on those coordinates). */
export function sample(model, count, n, seed = 1) {
  const { q, stay } = model, r = createUniform(seed);
  const draw = () => { const u = r(); return u < q[0] ? 'a' : u < q[0] + q[1] ? 'b' : 'c'; };
  return Array.from({ length: count }, () => {
    const w = [draw()];
    for (let i = 1; i < n; i++) w.push(stay > 0 && r() < stay ? w[i - 1] : draw());
    return w;
  });
}

/** A readable form of a cylinder event: {ω : ω₂ = a, ω₅ ≠ a}. */
export function setText(B) {
  if (B.length === 1) return `= ${B}`;
  const rest = S.filter(x => !B.includes(x));
  return rest.length === 1 ? `≠ ${rest[0]}` : `∈ {${[...B].join(', ')}}`;
}
export const cylinderText = cyl => `{ω : ${constraints(cyl).map(([i, B]) => `ω${sub(i)} ${setText(B)}`).join(', ')}}`;

// ---------------------------------------------------------------- practice

const pick = (r, xs) => xs[Math.floor(r() * xs.length)];
/** Practice trial laws on {a, b, c}. */
const PRACTICE_LAWS = [[0.5, 0.3, 0.2], [0.2, 0.5, 0.3], [0.4, 0.4, 0.2], [0.1, 0.6, 0.3], [0.25, 0.25, 0.5], [0.3, 0.3, 0.4], [0.6, 0.1, 0.3], [0.45, 0.35, 0.2]];
const round6 = v => Math.round(v * 1e6) / 1e6;
/** Independent trials with law p: C = {ω : ωᵢ = u, ωⱼ ≠ v} with i < j, and D = {ω : ωᵢ = ωⱼ}. */
export function practiceProblem(seed) {
  const r = createUniform(seed >>> 0), p = pick(r, PRACTICE_LAWS), i = 1 + Math.floor(r() * 6), j = i + 1 + Math.floor(r() * 4);
  const u = pick(r, S), v = pick(r, S);
  const cyl = { [i]: u, [j]: S.filter(x => x !== v).join('') };
  return { p, i, j, u, v, cyl, answers: { cyl: round6(productOfMarginals(p, cyl)), same: round6(p.reduce((s, x) => s + x * x, 0)) } };
}
const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d));
export const problemText = P => `The trials are independent, and each coordinate takes the value a with probability ${P.p[0]}, b with probability ${P.p[1]} and c with probability ${P.p[2]}. Find P(C) for the cylinder event C = {ω : ω${sub(P.i)} = ${P.u}, ω${sub(P.j)} ≠ ${P.v}}, and P(D) for D = {ω : ω${sub(P.i)} = ω${sub(P.j)}}.`;
export function solutionText(P) {
  const pu = P.p[S.indexOf(P.u)], pv = P.p[S.indexOf(P.v)];
  return [`C fixes only coordinates ${P.i} and ${P.j}, and the trials are independent, so P(C) = P(ω${sub(P.i)} = ${P.u})·P(ω${sub(P.j)} ≠ ${P.v}) = ${pu}·(1 − ${pv}) = ${fmt(P.answers.cyl)}.`,
    `D is the disjoint union of the three cylinder events {ω${sub(P.i)} = x, ω${sub(P.j)} = x}, x = a, b, c, so P(D) = ${P.p[0]}² + ${P.p[1]}² + ${P.p[2]}² = ${fmt(P.answers.same)}.`];
}
export function grade(answers, raw) {
  const val = s => {
    const t = String(s).trim().replace(/−/g, '-'), f = t.match(/^(-?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
    return t === '' ? NaN : f ? Number(f[1]) / Number(f[2]) : Number(t);
  };
  const a = val(raw[0]), b = val(raw[1]);
  return [Number.isFinite(a) && Math.abs(a - answers.cyl) <= 1e-3, Number.isFinite(b) && Math.abs(b - answers.same) <= 1e-3];
}
/** One entry per answer control of the lesson practice form, in the order grade() reads raw. */
export const PRACTICE_FIELDS = [
  { id: 'ans-cyl', label: 'P(C)' },
  { id: 'ans-same', label: 'P(D)' },
];
/** The raw strings, in PRACTICE_FIELDS order, that grade() accepts as fully correct. */
export function answerKey(P) { return [String(P.answers.cyl), String(P.answers.same)]; }
