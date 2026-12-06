/** Probability spaces: three kinds of Ω, point masses, the axioms and their consequences. Original experiments for
 *  ENEE 620 Lectures 1–2. Pure functions, no DOM. */

// ---------------------------------------------------------------- finite Ω: a spinner with five unequal sectors

export const SECTORS = ['red', 'amber', 'green', 'blue', 'violet'];
export const SPIN = [0.32, 0.08, 0.21, 0.27, 0.12];
/** Parse "1,3" (sector numbers 1..5) into an index list; null on a bad token; empty text is ∅. */
export function parseEvent(text) {
  const t = String(text).trim(); if (t === '' || t === '∅') return [];
  const out = new Set(); for (const tok of t.replace(/[{}]/g, '').split(',')) { const k = Number(tok.trim()); if (!Number.isInteger(k) || k < 1 || k > SECTORS.length) return null; out.add(k - 1); }
  return [...out].sort((a, b) => a - b);
}
export const probOf = (p, E) => E.reduce((s, i) => s + p[i], 0);
/** (P1) P(E) ≥ 0, (P2) P(Ω) = 1, (P3) additivity on disjoint events: on a finite Ω, check every disjoint pair. */
export function axiomsFinite(p) {
  const n = p.length; let gap = 0, min = Infinity;
  for (let code = 0; code < 3 ** n; code++) { let c = code; const E = [], F = []; for (let i = 0; i < n; i++) { const d = c % 3; c = (c - d) / 3; if (d === 1) E.push(i); else if (d === 2) F.push(i); } gap = Math.max(gap, Math.abs(probOf(p, [...E, ...F]) - probOf(p, E) - probOf(p, F))); min = Math.min(min, probOf(p, E)); }
  return { P1: min >= 0, P2: probOf(p, p.map((_, i) => i)), addGap: gap };
}
export function normalize(w) { if (w.some(x => !(x >= 0) || !Number.isFinite(x))) return null; const t = w.reduce((s, x) => s + x, 0); return t > 0 ? w.map(x => x / t) : null; }

// ---------------------------------------------------------------- countable Ω: trials until the first pass

/** A part is tested until it first passes; each test passes with probability q, independently. N ∈ {1, 2, …}. */
export const pmfN = (q, k) => (k >= 1 ? (1 - q) ** (k - 1) * q : 0);
export const COUNT_EVENTS = {
  early: { label: 'N ≤ 3', P: q => 1 - (1 - q) ** 3 },
  middle: { label: '4 ≤ N ≤ 8', P: q => (1 - q) ** 3 - (1 - q) ** 8 },
  late: { label: 'N ≥ 10', P: q => (1 - q) ** 9 },
};
export const inCountEvent = (key, k) => (key === 'early' ? k <= 3 : key === 'middle' ? k >= 4 && k <= 8 : k >= 10);
/** Partial sums of the partition {N = k}: they reach 1 only in the limit; the shortfall after K terms is (1 − q)^K. */
export const partialSum = (q, K) => 1 - (1 - q) ** K;

// ---------------------------------------------------------------- uncountable Ω: a point uniform in the unit square

export const SQUARE_EVENTS = {
  strip: { label: 'x < 0.4', P: 0.4, has: (x, y) => x < 0.4 },
  corner: { label: 'x + y < 0.8', P: 0.32, has: (x, y) => x + y < 0.8 },
  curve: { label: 'y > x³', P: 0.75, has: (x, y) => y > x ** 3 },
};

// ---------------------------------------------------------------- why point masses are not enough

/** A law with point masses c/k² at the points ω_k = 1/(k + 1) of [0, 1) (c = 6/π², total 1). The set of points with
 *  mass ≥ 1/n has at most n members, because their masses add up to at most 1. */
export const C2 = 6 / Math.PI ** 2;
export const atomMass = k => C2 / (k * k);
export function heavyPoints(n) { const K = Math.floor(Math.sqrt(C2 * n) + 1e-12); const pts = []; for (let k = 1; k <= K; k++) if (atomMass(k) >= 1 / n - 1e-15) pts.push(k); return { count: pts.length, bound: n, ks: pts }; }

// ---------------------------------------------------------------- consequences of the axioms

/** For events A, B, C on the spinner: complement, monotonicity (when A ⊆ B), inclusion–exclusion for 2 and 3 sets,
 *  and the union bound. */
export function properties(p, A, B, C) {
  const P = E => probOf(p, E), U = (...Es) => [...new Set(Es.flat())], I = (X, Y) => X.filter(i => Y.includes(i)), all = p.map((_, i) => i), comp = X => all.filter(i => !X.includes(i));
  const AB = I(A, B), AC = I(A, C), BC = I(B, C), ABC = I(AB, C);
  return {
    complement: { lhs: P(comp(A)), rhs: 1 - P(A) },
    monotone: A.every(i => B.includes(i)) ? { holds: P(A) <= P(B) + 1e-15, PA: P(A), PB: P(B) } : null,
    ie2: { lhs: P(U(A, B)), rhs: P(A) + P(B) - P(AB) },
    ie3: { lhs: P(U(A, B, C)), rhs: P(A) + P(B) + P(C) - P(AB) - P(AC) - P(BC) + P(ABC) },
    unionBound: { lhs: P(U(A, B, C)), rhs: P(A) + P(B) + P(C) },
  };
}

// ---------------------------------------------------------------- practice

export function lcg(seed) { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
/** Five sectors with masses from a list; A and B fixed overlapping events. Find P(A ∪ B), P(Aᶜ ∩ B) and P(A ∩ B). */
export function practiceProblem(seed) {
  const r = lcg(seed * 2654435761 + 83), pick = xs => xs[Math.floor(r() * xs.length)];
  const p = pick([[0.3, 0.1, 0.25, 0.2, 0.15], [0.15, 0.35, 0.1, 0.25, 0.15], [0.22, 0.18, 0.3, 0.05, 0.25], [0.4, 0.05, 0.15, 0.3, 0.1]]);
  const A = pick([[0, 1], [0, 2], [1, 3]]), B = pick([[1, 2, 4], [2, 3], [0, 3, 4]]);
  const PA = probOf(p, A), PB = probOf(p, B), AB = A.filter(i => B.includes(i)), PAB = probOf(p, AB);
  return { p, A, B, answers: { union: PA + PB - PAB, AcB: PB - PAB, inter: PAB } };
}

// ---------------------------------------------------------------- practice text, grading and answer fields
// (moved from probability-spaces.js so other pages can import them without the DOM controller)

const minus = s => String(s).replace(/-/g, '−');
const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const setName = E => (E.length === 0 ? '∅' : `{${E.map(i => i + 1).join(', ')}}`);
export const problemText = P => `A spinner has five sectors with probabilities ${P.p.map(String).join(', ')} (sectors 1 to 5). Let A = ${setName(P.A)} and B = ${setName(P.B)}. Find P(A ∪ B), P(Aᶜ ∩ B) and P(A ∩ B).`;
export function solutionText(P) {
  const AB = P.A.filter(i => P.B.includes(i)), PA = probOf(P.p, P.A), PB = probOf(P.p, P.B);
  return [`P(A) = ${fmt(PA, 4)}, P(B) = ${fmt(PB, 4)} and A ∩ B = ${setName(AB)}, so P(A ∪ B) = ${fmt(PA, 4)} + ${fmt(PB, 4)} − ${fmt(P.answers.inter, 4)} = ${fmt(P.answers.union, 4)}.`,
    `B splits into the disjoint pieces A ∩ B and Aᶜ ∩ B, so P(Aᶜ ∩ B) = P(B) − P(A ∩ B) = ${fmt(P.answers.AcB, 4)}.`,
    `P(A ∩ B) adds the masses of ${setName(AB)}: ${fmt(P.answers.inter, 4)}.`];
}
export function grade(answers, raw) { return ['union', 'AcB', 'inter'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 1e-3; }); }
/** One entry per answer control of the lesson practice form, in the order grade() reads raw. */
export const PRACTICE_FIELDS = [
  { id: 'ans-union', label: 'P(A ∪ B)' },
  { id: 'ans-acb', label: 'P(Aᶜ ∩ B)' },
  { id: 'ans-inter', label: 'P(A ∩ B)' },
];
/** The raw strings, in PRACTICE_FIELDS order, that grade() accepts as fully correct. */
export function answerKey(P) { return [String(P.answers.union), String(P.answers.AcB), String(P.answers.inter)]; }
