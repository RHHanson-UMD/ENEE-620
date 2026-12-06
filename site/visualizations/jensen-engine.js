/** Jensen's inequality: chords, supporting lines and the gap E g(X) − g(EX). Original functions and laws for
 *  ENEE 620 Lecture 23. Pure functions, no DOM.
 *
 *  A convex g may take the value +∞ outside its domain; then E g(X) = +∞ whenever X leaves the domain with positive
 *  probability. Jensen: if E|X| < ∞ and g is convex, g(EX) ≤ E g(X).
 */
import { lgamma } from './staircase-engine.js';
import { createUniform } from './prng.js';

// ---------------------------------------------------------------- convex functions

const inDom = (d, x) => (d.openLo ? x > d.lo : x >= d.lo) && (d.openHi ? x < d.hi : x <= d.hi);
const R = { lo: -Infinity, hi: Infinity, openLo: true, openHi: true };
const PWL = [[-1, 0], [0.5, 0.6], [2, -1.8]];
/** Each g: f (with +∞ outside the domain), a subgradient sub(x) at interior points, its domain and, for the infinite-mean law, E g. */
export const G_PRESETS = {
  exp: { label: 'g(x) = eˣ', f: x => Math.exp(x), sub: x => Math.exp(x), dom: R },
  abs: { label: 'g(x) = |x|', f: x => Math.abs(x), sub: x => Math.sign(x), dom: R },
  quartic: { label: 'g(x) = x⁴', f: x => x ** 4, sub: x => 4 * x ** 3, dom: R },
  pwl: { label: 'g(x) = max(−x, 0.5x + 0.6, 2x − 1.8)', f: x => Math.max(...PWL.map(([a, b]) => a * x + b)), sub: x => { const v = Math.max(...PWL.map(([a, b]) => a * x + b)), act = PWL.filter(([a, b]) => Math.abs(a * x + b - v) < 1e-12).map(([a]) => a); return (Math.min(...act) + Math.max(...act)) / 2; }, dom: R },
  neglog: { label: 'g(x) = −log x on (0, ∞)', f: x => (x > 0 ? -Math.log(x) : Infinity), sub: x => -1 / x, dom: { lo: 0, hi: Infinity, openLo: true, openHi: true } },
  barrier: { label: 'g(x) = (x − 0.5)² on [−1, 2], +∞ outside', f: x => (x >= -1 && x <= 2 ? (x - 0.5) ** 2 : Infinity), sub: x => 2 * (x - 0.5), dom: { lo: -1, hi: 2, openLo: false, openHi: false } },
};
/** The "make it affine" replacement: ℓ(x) = 0.6x + 0.4. */
export const AFFINE = { label: 'g(x) = 0.6x + 0.4 (affine)', f: x => 0.6 * x + 0.4, sub: () => 0.6, dom: R };
export const gPreset = key => { const g = G_PRESETS[key]; if (!g) throw new RangeError(`Unknown function ${key}.`); return { key, ...g }; };

// ---------------------------------------------------------------- laws

const GA = { k: 2.5, s: 0.5 }, PARETO = { a: 0.8, xm: 1 };
const gammaDensity = x => (x <= 0 ? 0 : Math.exp((GA.k - 1) * Math.log(x) - x / GA.s - lgamma(GA.k) - GA.k * Math.log(GA.s)));
/** Each law: atoms [{x, p}] or a density {f, lo, hi}; its support [lo, hi]; its mean (∞ allowed). */
export const LAWS = {
  twopoint: { label: 'Two points: −0.6 (probability 0.65) or 1.4', atoms: [{ x: -0.6, p: 0.65 }, { x: 1.4, p: 0.35 }] },
  uniform: { label: 'Uniform on [0.2, 1.8]', density: { f: x => (x >= 0.2 && x <= 1.8 ? 1 / 1.6 : 0), lo: 0.2, hi: 1.8 }, mean: 1 },
  gamma: { label: 'Gamma, shape 2.5, scale 0.5', density: { f: gammaDensity, lo: 0, hi: 40 }, support: [0, Infinity], mean: GA.k * GA.s },
  discrete: { label: 'Four points: 0.3, 0.9, 1.5, 2.6', atoms: [{ x: 0.3, p: 0.2 }, { x: 0.9, p: 0.3 }, { x: 1.5, p: 0.4 }, { x: 2.6, p: 0.1 }] },
  point: { label: 'Point mass at 0.8', atoms: [{ x: 0.8, p: 1 }] },
  heavy: { label: 'Pareto tail, index 0.8 (E|X| = ∞)', heavy: true, support: [1, Infinity], mean: Infinity },
};
export function law(key) {
  const L = LAWS[key]; if (!L) throw new RangeError(`Unknown law ${key}.`);
  const mean = L.mean ?? L.atoms.reduce((s, t) => s + t.x * t.p, 0);
  const support = L.support ?? (L.atoms ? [Math.min(...L.atoms.map(t => t.x)), Math.max(...L.atoms.map(t => t.x))] : [L.density.lo, L.density.hi]);
  return { key, ...L, mean, support };
}

/** E f(X) for a finite-valued f: exact sums for atoms, composite Simpson for densities. */
export function expect(f, L, steps = 20000) {
  if (L.atoms) return L.atoms.reduce((s, t) => s + t.p * f(t.x), 0);
  if (L.heavy) throw new RangeError('Use expectG for the infinite-mean law.');
  const { f: dens, lo, hi } = L.density, h = (hi - lo) / steps, term = x => { const d = dens(x); return d === 0 ? 0 : f(x) * d; };
  let s = term(lo) + term(hi);
  for (let j = 1; j < steps; j++) s += (j % 2 ? 4 : 2) * term(lo + j * h);
  return (s * h) / 3;
}
/** E g(X), +∞ when X leaves the domain of g with positive probability (or, for the Pareto law, when g grows at least linearly). */
export function expectG(g, L) {
  // a density puts no mass on the endpoints of its support, so only atoms need the open/closed distinction
  const leaves = L.atoms ? L.atoms.some(t => !inDom(g.dom, t.x)) : L.support[0] < g.dom.lo || L.support[1] > g.dom.hi;
  if (leaves) return Infinity;
  if (L.heavy) return g.key === 'neglog' ? -1 / PARETO.a : Infinity; // E[−log X] = −1/α for this Pareto law; every other g grows at least linearly
  return expect(g.f, L);
}

// ---------------------------------------------------------------- the gap

/** g(EX), E g(X), the gap and the supporting line at EX. With flip, the concave −g and its reversed gap. */
export function jensen(gKey, lawKey, { affine = false, flip = false } = {}) {
  const g = affine ? { key: 'affine', ...AFFINE } : gPreset(gKey), L = law(lawKey);
  if (!Number.isFinite(L.mean)) return { g, L, valid: false, EX: L.mean, gEX: NaN, Eg: (flip ? -1 : 1) * expectG(g, L), gap: NaN, line: null, flip };
  const EX = L.mean, gEX = g.f(EX), Eg = expectG(g, L), interior = inDom(g.dom, EX) && Number.isFinite(gEX);
  const line = interior ? { slope: g.sub(EX), intercept: gEX - g.sub(EX) * EX } : null;
  const gap = Eg === Infinity ? Infinity : Eg - gEX, s = flip ? -1 : 1;
  return { g, L, valid: true, EX, gEX: s * gEX, Eg: s * Eg, gap: s * gap, line: line && { slope: s * line.slope, intercept: s * line.intercept }, flip };
}

/** g(αx + (1−α)x′) against αg(x) + (1−α)g(x′). */
export function chord(gKey, x, xp, alpha) {
  if (!(alpha >= 0 && alpha <= 1)) throw new RangeError('α must lie in [0, 1].');
  const g = gPreset(gKey), m = alpha * x + (1 - alpha) * xp, lhs = g.f(m);
  const rhs = (alpha > 0 ? alpha * g.f(x) : 0) + (alpha < 1 ? (1 - alpha) * g.f(xp) : 0);
  return { m, lhs, rhs, holds: lhs <= rhs + 1e-12 * Math.max(1, Math.abs(rhs)) };
}

// ---------------------------------------------------------------- consequences

/** E X² ≥ (EX)²; (E|X|)ᵖ ≤ E|X|ᵖ; and, for X > 0, exp(E log X) ≤ EX. */
export function consequences(lawKey, p) {
  if (!(p >= 1)) throw new RangeError('p must be at least 1.');
  const L = law(lawKey);
  if (L.heavy) return { L, finite: false };
  const EX = L.mean, EX2 = expect(x => x * x, L), Eabs = expect(Math.abs, L), EabsP = expect(x => Math.abs(x) ** p, L);
  const positive = L.support[0] > 0 || (Boolean(L.density) && L.support[0] === 0);
  const gm = positive ? Math.exp(expect(x => (x > 0 ? Math.log(x) : 0), L)) : NaN;
  return { L, finite: true, EX, EX2, sqMean: EX * EX, Eabs, powMean: Eabs ** p, EabsP, positive, gm, am: EX };
}
/** Weighted AM–GM on a positive tuple: Σ wᵢxᵢ ≥ Π xᵢ^{wᵢ}, Jensen with log. */
export function amgm(xs, ws = xs.map(() => 1 / xs.length)) {
  if (xs.some(x => !(x > 0))) throw new RangeError('AM–GM needs positive numbers.');
  return { am: xs.reduce((s, x, i) => s + ws[i] * x, 0), gm: Math.exp(xs.reduce((s, x, i) => s + ws[i] * Math.log(x), 0)) };
}

// ---------------------------------------------------------------- practice

const pick = (r, xs) => xs[Math.floor(r() * xs.length)];
export const PRACTICE_G = { square: { text: 'g(x) = x²', f: x => x * x }, absShift: { text: 'g(x) = |x − 1|', f: x => Math.abs(x - 1) }, pow2: { text: 'g(x) = 2ˣ', f: x => 2 ** x } };
/** A three-point law and a convex g: give g(EX), E g(X) and the gap. */
export function practiceProblem(seed) {
  const r = createUniform(seed >>> 0), pool = [-1.5, -0.5, 0, 0.5, 1, 2, 2.5, 3], xs = [];
  while (xs.length < 3) { const x = pick(r, pool); if (!xs.includes(x)) xs.push(x); }
  xs.sort((a, b) => a - b);
  const ps = pick(r, [[0.5, 0.3, 0.2], [0.2, 0.5, 0.3], [0.25, 0.25, 0.5], [0.4, 0.4, 0.2]]), gk = pick(r, Object.keys(PRACTICE_G)), f = PRACTICE_G[gk].f;
  const atoms = xs.map((x, i) => ({ x, p: ps[i] })), EX = atoms.reduce((s, t) => s + t.x * t.p, 0), Eg = atoms.reduce((s, t) => s + t.p * f(t.x), 0);
  return { atoms, g: gk, answers: { gEX: f(EX), Eg, gap: Eg - f(EX) }, EX };
}

// ---------------------------------------------------------------- practice text, grading and answer fields
// (moved from jensen-inequality.js so other pages can import them without the DOM controller)

const minus = s => String(s).replace(/-/g, '−');
const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
export const problemText = P => `X takes the values ${P.atoms.map(a => minus(a.x)).join(', ')} with probabilities ${P.atoms.map(a => a.p).join(', ')}, and ${PRACTICE_G[P.g].text}.`;
export function solutionText(P) {
  const f = PRACTICE_G[P.g].f;
  return [`EX = ${P.atoms.map(a => `${minus(a.x)}·${a.p}`).join(' + ')} = ${fmt(P.EX)}, so g(EX) = ${fmt(P.answers.gEX)}.`,
    `E g(X) = ${P.atoms.map(a => `${fmt(f(a.x), 4)}·${a.p}`).join(' + ')} = ${fmt(P.answers.Eg)}.`,
    `Gap = ${fmt(P.answers.Eg)} − ${fmt(P.answers.gEX)} = ${fmt(P.answers.gap)} ≥ 0, as Jensen requires.`];
}
export function grade(answers, raw) {
  return ['gEX', 'Eg', 'gap'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 1e-3; });
}
/** One entry per answer control of the lesson practice form, in the order grade() reads raw. */
export const PRACTICE_FIELDS = [
  { id: 'ans-gex', label: 'g(EX)' },
  { id: 'ans-eg', label: 'E g(X)' },
  { id: 'ans-gap', label: 'Gap' },
];
/** The raw strings, in PRACTICE_FIELDS order, that grade() accepts as fully correct. */
export function answerKey(P) { return [String(P.answers.gEX), String(P.answers.Eg), String(P.answers.gap)]; }
