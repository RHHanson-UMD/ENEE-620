/** Expectation built from simple random variables: the dyadic staircase X_n, its expectation from the CDF alone, the
 *  monotone limit, the split X = X⁺ − X⁻, and the pmf and pdf formulas. Original models for ENEE 620 Lectures 6–7.
 *  Pure functions, no DOM.
 *
 *  Conventions: F(x) = P(X < x), as in the lectures; G(x) = P(X ≤ x) is used internally. On Ω = [0, 1) with uniform P,
 *  X(ω) = sup{x : F(x) ≤ ω} has the given law.
 *  X_n = k/2ⁿ on {k/2ⁿ ≤ X < (k+1)/2ⁿ} for k = 0, …, 4ⁿ − 1, and X_n = 2ⁿ on {X ≥ 2ⁿ}.
 */

export const MAX_N = 9;

/** log Γ by the Lanczos approximation (g = 7, 9 terms); relative error near 1e−15 for x > 0. */
const LANCZOS = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
export function lgamma(x) {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  x -= 1; let a = LANCZOS[0]; const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += LANCZOS[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

// ---------------------------------------------------------------- laws

/** Each law: F (P(X < x)), G (P(X ≤ x)), quantile on [0, 1), atoms [{x, p}], density part {f, lo, hi, weight}, exact mean. */
function weibull(k, lam) {
  const G = x => (x <= 0 ? 0 : 1 - Math.exp(-((x / lam) ** k)));
  return { F: G, G, quantile: w => lam * (-Math.log(1 - w)) ** (1 / k), atoms: [], density: { f: x => (x <= 0 ? 0 : (k / lam) * (x / lam) ** (k - 1) * Math.exp(-((x / lam) ** k))), lo: 0, hi: lam * 40 ** (1 / k), weight: 1 }, mean: lam * Math.exp(lgamma(1 + 1 / k)) };
}
function uniform(a, b) {
  const G = x => Math.min(1, Math.max(0, (x - a) / (b - a)));
  return { F: G, G, quantile: w => a + w * (b - a), atoms: [], density: { f: x => (x >= a && x <= b ? 1 / (b - a) : 0), lo: a, hi: b, weight: 1 }, mean: (a + b) / 2 };
}
/** Atoms (sorted) plus an optional uniform piece on [a, b] with the remaining probability. */
function mixed(atoms, piece) {
  const wAtoms = atoms.reduce((s, t) => s + t.p, 0), w = 1 - wAtoms, U = piece ? uniform(piece.a, piece.b) : null;
  const F = x => atoms.reduce((s, t) => s + (t.x < x ? t.p : 0), 0) + (U ? w * U.G(x) : 0);
  const G = x => atoms.reduce((s, t) => s + (t.x <= x ? t.p : 0), 0) + (U ? w * U.G(x) : 0);
  // quantile: sup{x : F(x) ≤ ω}; bisection on a monotone function, exact at atoms
  const pts = [...atoms.map(t => t.x), ...(U ? [piece.a, piece.b] : [])], lo = Math.min(...pts), hi = Math.max(...pts);
  const quantile = wv => { for (const t of atoms) if (F(t.x) <= wv && wv < G(t.x)) return t.x; let a = lo, b = hi; for (let i = 0; i < 80; i++) { const m = (a + b) / 2; if (F(m) <= wv) a = m; else b = m; } return a; };
  return { F, G, quantile, atoms, density: U ? { f: x => w * U.density.f(x), lo: piece.a, hi: piece.b, weight: w } : null, mean: atoms.reduce((s, t) => s + t.x * t.p, 0) + (U ? w * U.mean : 0) };
}
function pareto(alpha, xm) {
  const G = x => (x <= xm ? 0 : 1 - (xm / x) ** alpha);
  return { F: G, G, quantile: w => xm * (1 - w) ** (-1 / alpha), atoms: [], density: { f: x => (x < xm ? 0 : alpha * xm ** alpha / x ** (alpha + 1)), lo: xm, hi: Infinity, weight: 1 }, mean: alpha > 1 ? alpha * xm / (alpha - 1) : Infinity };
}

export const PRESETS = {
  mixed: { label: 'Atom at 0.5 (probability 0.25) plus uniform on [1, 3]', make: () => mixed([{ x: 0.5, p: 0.25 }], { a: 1, b: 3 }) },
  weibull: { label: 'Weibull, shape 1.5, scale 2', make: () => weibull(1.5, 2) },
  uniform: { label: 'Uniform on [0.5, 2.5]', make: () => uniform(0.5, 2.5) },
  discrete: { label: 'Three values: 0.4, 1.3, 2.75', make: () => mixed([{ x: 0.4, p: 0.5 }, { x: 1.3, p: 0.3 }, { x: 2.75, p: 0.2 }], null) },
  heavy: { label: 'Pareto tail, index 0.8 (infinite mean)', make: () => pareto(0.8, 1) },
};
export const law = key => { const P = PRESETS[key]; if (!P) throw new RangeError(`Unknown law ${key}.`); return { key, label: P.label, ...P.make() }; };

// ---------------------------------------------------------------- the staircase

export function checkN(n) { if (!(Number.isInteger(n) && n >= 0 && n <= MAX_N)) throw new RangeError(`n must be a whole number from 0 to ${MAX_N}.`); }
/** X_n as a function of the value x ≥ 0. */
export function staircase(x, n) { const top = 2 ** n; return x >= top ? top : Math.floor(x * top) / top; }
/** E[X_n] from F alone: Σ_k (k/2ⁿ)[F((k+1)/2ⁿ) − F(k/2ⁿ)] + 2ⁿ[1 − F(2ⁿ)], with the level masses. */
export function staircaseExpectation(F, n) {
  checkN(n);
  const h = 2 ** -n, K = 4 ** n; let s = 0, values = 0, prev = F(0);
  for (let k = 0; k < K; k++) { const next = F((k + 1) * h), mass = next - prev; if (mass > 1e-15) { s += k * h * mass; values++; } prev = next; }
  const topMass = 1 - F(2 ** n); if (topMass > 1e-15) { s += 2 ** n * topMass; values++; }
  return { value: s, distinctValues: values, bound: 4 ** n + 1 };
}
export const curve = (F, nMax = MAX_N) => Array.from({ length: nMax + 1 }, (_, n) => ({ n, value: staircaseExpectation(F, n).value }));

// ---------------------------------------------------------------- signed laws

/** A signed law from a mixture of pieces: {w, law, sign}. X = sign·Y with Y ≥ 0 drawn from the piece's law. */
function signedMixture(pieces) {
  // P(X < x) for the mixture
  const F = x => pieces.reduce((s, { w, L, sign }) => s + w * (sign > 0 ? L.F(x) : 1 - L.G(-x)), 0);
  const G = x => pieces.reduce((s, { w, L, sign }) => s + w * (sign > 0 ? L.G(x) : 1 - L.F(-x)), 0);
  const Fplus = x => (x <= 0 ? 0 : F(x)), Fminus = x => (x <= 0 ? 0 : 1 - G(-x));
  const partMean = sgn => pieces.filter(p => p.sign === sgn).reduce((s, p) => s + p.w * p.L.mean, 0);
  const quantile = wv => { let a = -1e9, b = 1e9; for (let i = 0; i < 200; i++) { const m = (a + b) / 2; if (F(m) <= wv) a = m; else b = m; } return a; };
  return { F, G, Fplus, Fminus, quantile, plusMean: partMean(1), minusMean: partMean(-1) };
}
export const SIGNED = {
  finite: { label: 'Uniform on [−1, 2]', make: () => { const U = uniform(-1, 2); const S = { F: U.F, G: U.G, Fplus: x => (x <= 0 ? 0 : U.F(x)), Fminus: x => (x <= 0 ? 0 : 1 - U.G(-x)), quantile: U.quantile, plusMean: 2 / 3, minusMean: 1 / 6 }; return S; } },
  minusInfinite: { label: 'Uniform on [0, 1] or minus a Pareto(0.8) tail, half and half', make: () => signedMixture([{ w: 0.5, L: uniform(0, 1), sign: 1 }, { w: 0.5, L: pareto(0.8, 1), sign: -1 }]) },
  undefined: { label: '± a Pareto(0.9) tail, + with probability 0.6', make: () => signedMixture([{ w: 0.6, L: pareto(0.9, 1), sign: 1 }, { w: 0.4, L: pareto(0.9, 1), sign: -1 }]) },
};
export const signedLaw = key => { const P = SIGNED[key]; if (!P) throw new RangeError(`Unknown law ${key}.`); return { key, label: P.label, ...P.make() }; };
/** E[X] = E[X⁺] − E[X⁻] when at least one part is finite; otherwise undefined. */
export function signedExpectation(plus, minus) {
  if (plus === Infinity && minus === Infinity) return { defined: false, value: NaN, text: 'undefined (∞ − ∞)' };
  const v = plus - minus; return { defined: true, value: v, text: Number.isFinite(v) ? String(v) : v > 0 ? '+∞' : '−∞' };
}

// ---------------------------------------------------------------- pmf and pdf formulas

/** Σ x p(x) over the atoms and ∫ x f(x) dx over the density part (Simpson; ∞ when the integral diverges). */
export function formulaMean(L, { steps = 200000 } = {}) {
  const atomPart = L.atoms.reduce((s, t) => s + t.x * t.p, 0);
  let densityPart = 0;
  if (L.density) {
    if (!Number.isFinite(L.density.hi)) densityPart = L.mean === Infinity ? Infinity : NaN;
    else { const { f, lo, hi } = L.density, h = (hi - lo) / steps; let s = lo * f(lo) + hi * f(hi); for (let j = 1; j < steps; j++) { const x = lo + j * h; s += (j % 2 ? 4 : 2) * x * f(x); } densityPart = (s * h) / 3; }
  }
  return { atomPart, densityPart, total: atomPart + densityPart };
}

// ---------------------------------------------------------------- practice

const pickFrom = (r, xs) => xs[Math.floor(r() * xs.length)];
function uniformGen(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** A three-point law; answers E[X_1], E[X_2] and E[X]. */
export function practiceProblem(seed) {
  const r = uniformGen(seed), pool = [0.3, 0.8, 1.1, 1.6, 2.2, 2.9, 3.7, 4.6], xs = [];
  while (xs.length < 3) { const x = pickFrom(r, pool); if (!xs.includes(x)) xs.push(x); }
  xs.sort((a, b) => a - b);
  const ps = pickFrom(r, [[0.5, 0.3, 0.2], [0.2, 0.5, 0.3], [0.25, 0.25, 0.5], [0.4, 0.4, 0.2]]);
  const atoms = xs.map((x, i) => ({ x, p: ps[i] })), e = n => atoms.reduce((s, t) => s + staircase(t.x, n) * t.p, 0);
  return { atoms, answers: { e1: e(1), e2: e(2), mean: atoms.reduce((s, t) => s + t.x * t.p, 0) } };
}

// ---------------------------------------------------------------- practice text, grading and form fields

const minus = s => String(s).replace(/-/g, '−');
const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
export const problemText = P => `X takes the values ${P.atoms.map(a => a.x).join(', ')} with probabilities ${P.atoms.map(a => a.p).join(', ')}.`;
export function solutionText(P) {
  const row = n => P.atoms.map(a => `${a.x} → ${staircase(a.x, n)}`).join(', ');
  return [`n = 1 (grid 1/2, cap 2): ${row(1)}. E[X_1] = ${P.atoms.map(a => `${staircase(a.x, 1)}·${a.p}`).join(' + ')} = ${fmt(P.answers.e1)}.`,
    `n = 2 (grid 1/4, cap 4): ${row(2)}. E[X_2] = ${fmt(P.answers.e2)}.`,
    `E[X] = Σ x p(x) = ${P.atoms.map(a => `${a.x}·${a.p}`).join(' + ')} = ${fmt(P.answers.mean)}, and E[X_1] ≤ E[X_2] ≤ E[X].`];
}
export function grade(answers, raw) {
  return ['e1', 'e2', 'mean'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 1e-3; });
}
export const PRACTICE_FIELDS = [
  { id: 'ans-e1', label: 'E[X_1]' },
  { id: 'ans-e2', label: 'E[X_2]' },
  { id: 'ans-mean', label: 'E[X]' },
];
/** Raw strings, in PRACTICE_FIELDS order, that grade() accepts as fully correct. */
export function answerKey(P) { return [String(P.answers.e1), String(P.answers.e2), String(P.answers.mean)]; }
