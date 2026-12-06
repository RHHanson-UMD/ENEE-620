/** Conditioning, independence of events, and Bayes' rule: original spaces and scenarios for ENEE 620 Lecture 4.
 *  Pure functions, no DOM. */

// ---------------------------------------------------------------- 01 P(· | A) on a finite space

export const OUTCOMES = ['ω₁', 'ω₂', 'ω₃', 'ω₄', 'ω₅', 'ω₆', 'ω₇', 'ω₈'];
export const WEIGHTS = [3, 1, 4, 1, 5, 2, 6, 3];
export const EVENTS = {
  low: { label: 'A = {ω₁, ω₂, ω₃, ω₄}', set: [0, 1, 2, 3] },
  spread: { label: 'A = {ω₂, ω₅, ω₇}', set: [1, 4, 6] },
  most: { label: 'A = {ω₁, ω₃, ω₄, ω₅, ω₆, ω₈}', set: [0, 2, 3, 4, 5, 7] },
};
/** Normalize nonnegative weights to P; condition on A. Returns null when a weight is invalid or P(A) = 0. */
export function conditional(weights, A) {
  if (weights.some(w => !(w >= 0) || !Number.isFinite(w))) return null;
  const tot = weights.reduce((s, w) => s + w, 0); if (!(tot > 0)) return null;
  const P = weights.map(w => w / tot), inA = new Set(A), PA = A.reduce((s, i) => s + P[i], 0);
  if (!(PA > 0)) return { P, PA, cond: null };
  return { P, PA, cond: P.map((p, i) => (inA.has(i) ? p / PA : 0)) };
}
const prob = (Q, S) => S.reduce((s, i) => s + Q[i], 0);
/** Axioms for Q on 2^Ω: nonnegative, Q(Ω) = 1, and additivity on every pair of disjoint events (all 3^8 pairs). */
export function axioms(Q) {
  const n = Q.length; let addGap = 0;
  for (let code = 0; code < 3 ** n; code++) { let c = code; const E = [], F = []; for (let i = 0; i < n; i++) { const d = c % 3; c = (c - d) / 3; if (d === 1) E.push(i); else if (d === 2) F.push(i); } addGap = Math.max(addGap, Math.abs(prob(Q, [...E, ...F]) - prob(Q, E) - prob(Q, F))); }
  return { nonneg: Q.every(q => q >= 0), total: prob(Q, Q.map((_, i) => i)), addGap };
}

// ---------------------------------------------------------------- 02 independence of events

/** Conditions for n events: mutual needs every subfamily of size ≥ 2, 2ⁿ − 1 − n; pairwise needs n(n − 1)/2. */
export const counts = n => ({ mutual: 2 ** n - 1 - n, pairwise: (n * (n - 1)) / 2 });
/** Two events E, F as a 2 × 2 table [E∩F, E∩Fᶜ, Eᶜ∩F, Eᶜ∩Fᶜ]: independent at δ = 0, and δ moves P(E ∩ F) while keeping
 *  P(E) and P(F). Returns null if a cell would be negative. */
export function pairLaw(pE, pF, delta = 0) {
  const t = [pE * pF + delta, pE * (1 - pF) - delta, (1 - pE) * pF - delta, (1 - pE) * (1 - pF) + delta];
  return t.every(v => v >= -1e-15) ? t : null;
}
/** The four product-rule gaps for (E, F), (Eᶜ, F), (E, Fᶜ), (Eᶜ, Fᶜ). */
export function complementGaps(t) {
  const pE = t[0] + t[1], pF = t[0] + t[2];
  return { 'E,F': t[0] - pE * pF, 'Eᶜ,F': t[2] - (1 - pE) * pF, 'E,Fᶜ': t[1] - pE * (1 - pF), 'Eᶜ,Fᶜ': t[3] - (1 - pE) * (1 - pF) };
}

// ---------------------------------------------------------------- 03 total probability and Bayes

export const SCENARIOS = {
  sorter: { label: 'Sorting machine fed by three lines', causes: ['Line 1', 'Line 2', 'Line 3'], prior: [0.5, 0.3, 0.2], like: [0.02, 0.05, 0.11], effect: 'flagged as faulty',
    second: { like: [0.30, 0.65, 0.40], effect: 'underweight' } },
  sensor: { label: 'Sensor with three fault modes', causes: ['Drift', 'Stuck output', 'Loose cable'], prior: [0.55, 0.15, 0.3], like: [0.15, 0.95, 0.4], effect: 'reading out of range',
    second: { like: [0.6, 0.05, 0.7], effect: 'error clears on restart' } },
};
export function bayes(prior, like) {
  const joint = prior.map((p, i) => p * like[i]), total = joint.reduce((s, v) => s + v, 0);
  return { joint, total, post: total > 0 ? joint.map(v => v / total) : null };
}
/** Two observations whose results are independent given the cause: update after the first, then use that posterior as
 *  the prior for the second. Equals one update with the product likelihood. */
export function sequential(prior, like1, like2) { const s1 = bayes(prior, like1); const s2 = s1.post ? bayes(s1.post, like2) : null; return { first: s1, second: s2, joint: bayes(prior, like1.map((l, i) => l * like2[i])) }; }
/** Simulated population: n units drawn with the prior, each flagged with its cause's likelihood. */
export function simulate(prior, like, n, seed) {
  const r = lcg(seed), counts = prior.map(() => 0), flagged = prior.map(() => 0);
  for (let u = 0; u < n; u++) { let x = r(), i = 0; while (i < prior.length - 1 && x >= prior[i]) { x -= prior[i]; i++; } counts[i]++; if (r() < like[i]) flagged[i]++; }
  const F = flagged.reduce((s, v) => s + v, 0); return { counts, flagged, total: F / n, post: flagged.map(v => v / F) };
}

// ---------------------------------------------------------------- practice

export function lcg(seed) { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
/** Three suppliers with shares and defect rates; find P(defect), P(supplier 1 | defect), P(supplier 3 | no defect). */
export function practiceProblem(seed) {
  const r = lcg(seed * 2654435761 + 67), pick = xs => xs[Math.floor(r() * xs.length)];
  const prior = pick([[0.45, 0.35, 0.2], [0.5, 0.25, 0.25], [0.4, 0.4, 0.2], [0.6, 0.25, 0.15]]), like = [pick([0.01, 0.02, 0.03]), pick([0.04, 0.05]), pick([0.08, 0.1, 0.12])];
  const B = bayes(prior, like), notLike = like.map(l => 1 - l), N = bayes(prior, notLike);
  return { prior, like, answers: { total: B.total, post1: B.post[0], postNo3: N.post[2] } };
}

// ---------------------------------------------------------------- practice text, grading and form fields

const minus = s => String(s).replace(/-/g, '−');
const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const num = v => String(v);
export const problemText = P => `A plant buys a part from three suppliers, with shares ${P.prior.map(num).join(', ')}. Their defect rates are ${P.like.map(num).join(', ')}. A part is chosen at random. Find P(defective), P(supplier 1 | defective) and P(supplier 3 | not defective).`;
export function solutionText(P) {
  const j = P.prior.map((p, i) => p * P.like[i]), n = P.prior.map((p, i) => p * (1 - P.like[i])), N = n.reduce((s, v) => s + v, 0);
  return [`Total probability: P(defective) = ${P.prior.map((p, i) => `${num(p)}·${num(P.like[i])}`).join(' + ')} = ${fmt(P.answers.total, 4)}.`,
    `Bayes: P(supplier 1 | defective) = ${fmt(j[0], 4)}/${fmt(P.answers.total, 4)} = ${fmt(P.answers.post1, 4)}.`,
    `With the complementary likelihoods 1 − rate: P(not defective) = ${fmt(N, 4)}, so P(supplier 3 | not defective) = ${fmt(n[2], 4)}/${fmt(N, 4)} = ${fmt(P.answers.postNo3, 4)}.`];
}
export function grade(answers, raw) { return ['total', 'post1', 'postNo3'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 1e-3; }); }
export const PRACTICE_FIELDS = [
  { id: 'ans-total', label: 'P(defective)' },
  { id: 'ans-post1', label: 'P(supplier 1 | defective)' },
  { id: 'ans-no3', label: 'P(supplier 3 | not defective)' },
];
/** Raw strings, in PRACTICE_FIELDS order, that grade() accepts as fully correct. */
export function answerKey(P) { return [String(P.answers.total), String(P.answers.post1), String(P.answers.postNo3)]; }
