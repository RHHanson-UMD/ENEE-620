/** Working rules for conditional expectation, each checked two ways on original joint laws: the identity computed
 *  directly, and the orthogonality-principle test that characterises E[· | Y]: a candidate φ(Y) equals E[T | Y] when
 *  E[(T − φ(Y))·g(Y)] = 0 for every test function g. Also the MMSE property and, beyond the lecture, the law of total
 *  variance. ENEE 620 Lecture 17. Pure functions, no DOM.
 *
 *  Each law describes (Y, X₁, X₂, U): Y observed, X₁ and X₂ dependent on Y, U independent of (Y, X₁, X₂).
 */

// ---------------------------------------------------------------- the discrete law (exact sums)

/** Y ∈ {−1, 0, 1, 2} with P = 0.2, 0.3, 0.35, 0.15. Given Y = y, X₁ = y² − 1 + D with D ∈ {−1, 0, 2} (probabilities
 *  depend on y); X₂ = y·D + E with E ∈ {0, 1} fair and independent; U ∈ {1, 4} with P = 0.3, 0.7, independent. */
const TY = [-1, 0, 1, 2], PY = [0.2, 0.3, 0.35, 0.15], DV = [-1, 0, 2], PD = [[0.5, 0.3, 0.2], [0.2, 0.5, 0.3], [0.3, 0.3, 0.4], [0.6, 0.2, 0.2]];
function tableAtoms() {
  const out = [];
  TY.forEach((y, i) => DV.forEach((d, j) => [0, 1].forEach(e => [[1, 0.3], [4, 0.7]].forEach(([u, pu]) => out.push({ p: PY[i] * PD[i][j] * 0.5 * pu, y, x1: y * y - 1 + d, x2: y * d + e, u })))));
  return out;
}
const ATOMS = tableAtoms();

// ---------------------------------------------------------------- the density law (quadrature)

/** f_Y(y) = 3y²/2 on [−1, 1]. Given Y = y: X₁ ~ Uniform[y, y + 1 + y²]; X₂ = y·(X₁ − y) + 0.5·N with N ~ N(0, 1)
 *  independent; U ~ Uniform[0, 1] independent. The Gaussian layer of X₂ is integrated in closed form (its mean);
 *  every other integral is composite Simpson, split at y = 0 and y = 0.5 where test functions jump. */
const BREAKS = [-1, 0, 0.5, 1], NY = 200, NX = 16;
function simpson(f, a, b, n) { const h = (b - a) / n; let s = f(a) + f(b); for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * f(a + i * h); return (s * h) / 3; }
const fY = y => 1.5 * y * y;
/** E[φ(Y, X₁, X₂, U)] for the density law, where φ receives (y, x1, m2, u) with m2 = E[X₂ | Y = y, X₁ = x1] and u
 *  integrated over [0, 1] by Simpson as well. Valid for φ affine in x₂ (all uses here). */
function densityExpect(phi, uDepends = false) {
  let total = 0;
  for (let k = 0; k + 1 < BREAKS.length; k++) total += simpson(y => {
    const w = 1 + y * y, inner = simpson(x1 => { const m2 = y * (x1 - y); return uDepends ? simpson(u => phi(y, x1, m2, u), 0, 1, 4) : phi(y, x1, m2, 0.5); }, y, y + w, NX) / w;
    return fY(y) * inner;
  }, BREAKS[k], BREAKS[k + 1], NY);
  return total;
}

// ---------------------------------------------------------------- the laws, behind one interface

export const LAWS = {
  table: { label: 'Discrete: Y ∈ {−1, 0, 1, 2}, X₁, X₂ from a conditional table, U independent (exact sums)', discrete: true, ys: TY, tol: 1e-12 },
  density: { label: 'Density: f_Y(y) = 3y²/2 on [−1, 1], X₁ uniform on [y, y + 1 + y²] given Y = y (quadrature)', discrete: false, ys: null, tol: 1e-9 },
};
/** E[φ(Y, X₁, X₂, U)]. For the density law φ must be affine in x₂. */
export function E(law, phi) {
  if (law === 'table') return ATOMS.reduce((s, a) => s + a.p * phi(a.y, a.x1, a.x2, a.u), 0);
  return densityExpect(phi, phi.length >= 4 && phi.usesU === true);
}
const withU = f => Object.assign(f, { usesU: true });

/** Closed-form conditional means h(y) = E[· | Y = y] (the candidates the checks test). */
export function closedForm(law) {
  if (law === 'table') {
    const ed = TY.map((_, i) => PD[i].reduce((s, p, j) => s + p * DV[j], 0)), at = y => TY.indexOf(y);
    const ed2 = TY.map((_, i) => PD[i].reduce((s, p, j) => s + p * DV[j] ** 2, 0));
    return { h1: y => y * y - 1 + ed[at(y)], h2: y => y * ed[at(y)] + 0.5, EU: 0.3 * 1 + 0.7 * 4, v1: y => ed2[at(y)] - ed[at(y)] ** 2 };
  }
  return { h1: y => y + (1 + y * y) / 2, h2: y => (y * (1 + y * y)) / 2, EU: 0.5, v1: y => (1 + y * y) ** 2 / 12 };
}
/** h(y) computed independently of the closed form: exact conditional sums, or quadrature over x₁. */
export function directMean(law, which, y) {
  if (law === 'table') { const A = ATOMS.filter(a => a.y === y), s = A.reduce((t, a) => t + a.p, 0); return A.reduce((t, a) => t + a.p * a[which], 0) / s; }
  const w = 1 + y * y; return simpson(x1 => (which === 'x1' ? x1 : y * (x1 - y)), y, y + w, NX) / w;
}

// ---------------------------------------------------------------- the orthogonality-principle test

export const TESTS = [
  { id: 'one', label: '1', g: () => 1 },
  { id: 'y', label: 'Y', g: y => y },
  { id: 'y2', label: 'Y²', g: y => y * y },
  { id: 'step', label: '1{Y > 0.5}', g: y => (y > 0.5 ? 1 : 0) },
  { id: 'cos', label: 'cos(πY)', g: y => Math.cos(Math.PI * y) },
];
/** E[(T − φ(Y))·g(Y)] for each test g, where T = target(y, x1, x2, u). */
export function opTest(law, target, cand, usesU = false) {
  return TESTS.map(t => { const f = (y, x1, x2, u) => (target(y, x1, x2, u) - cand(y)) * t.g(y); if (usesU) withU(f); return { id: t.id, label: t.label, value: E(law, f) }; });
}

// ---------------------------------------------------------------- the identities

export const TAKE_OUT = { y: { label: 'l(y) = y', l: y => y }, sq: { label: 'l(y) = y² + 1', l: y => y * y + 1 }, sgn: { label: 'l(y) = sign(y)', l: y => (y > 0 ? 1 : y < 0 ? -1 : 0) }, cos: { label: 'l(y) = cos(πy/2)', l: y => Math.cos((Math.PI * y) / 2) } };

export function identities(law, { a = 2, b = -1, c = 3, take = 'y' } = {}) {
  const C = closedForm(law), l = TAKE_OUT[take].l, ys = LAWS[law].discrete ? TY : Array.from({ length: 41 }, (_, i) => -1 + i / 20);
  const maxOver = f => Math.max(...ys.map(f));
  const lin = { cand: y => a * C.h1(y) + b * C.h2(y), op: opTest(law, (y, x1, x2) => a * x1 + b * x2, y => a * C.h1(y) + b * C.h2(y)),
    direct: maxOver(y => Math.abs(a * directMean(law, 'x1', y) + b * directMean(law, 'x2', y) - (a * C.h1(y) + b * C.h2(y)))) };
  const EX1 = E(law, (y, x1) => x1), Eh1 = E(law, y => C.h1(y));
  const unb = { EX1, Eh1, op: opTest(law, (y, x1) => x1, C.h1).filter(t => t.id === 'one') };
  const ind = { EU: E(law, withU((y, x1, x2, u) => u)), closed: C.EU, op: opTest(law, (y, x1, x2, u) => u, () => C.EU, true) };
  const con = { op: opTest(law, () => c, () => c), opKnown: opTest(law, y => l(y), y => l(y)) };
  const El = E(law, y => l(y)), tko = { op: opTest(law, (y, x1) => l(y) * x1, y => l(y) * C.h1(y)), wrong: opTest(law, (y, x1) => l(y) * x1, y => El * C.h1(y)), El };
  return { C, lin, unb, ind, con, tko };
}

/** MSE of the estimator φ(Y) for X₁. */
export const mse = (law, phi) => E(law, (y, x1) => (x1 - phi(y)) ** 2);
/** The MMSE property: MSE(h₁ + ε·g) = MSE(h₁) + ε²·E[g(Y)²] by orthogonality; the best constant is E[X₁]. */
export function mmse(law, gId = 'cos') {
  const C = closedForm(law), g = TESTS.find(t => t.id === gId).g, base = mse(law, C.h1), Eg2 = E(law, y => g(y) ** 2), EX1 = E(law, (y, x1) => x1), varX1 = E(law, (y, x1) => (x1 - EX1) ** 2);
  return { base, Eg2, EX1, varX1, perturbed: eps => mse(law, y => C.h1(y) + eps * g(y)), constant: c => varX1 + (c - EX1) ** 2 };
}
/** Random competitor estimators φ(y) = h₁(y) + Σ cₖ gₖ(y) and linear ones α + βy (seeded). */
export function competitors(law, n, seed) {
  let s = (seed >>> 0) || 1; const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296) * 2 - 1, C = closedForm(law);
  return Array.from({ length: n }, (_, i) => {
    const c = TESTS.map(() => r()), al = 2 * r(), be = 2 * r();
    return i % 2 ? (y => C.h1(y) + TESTS.reduce((t, T, k) => t + c[k] * T.g(y), 0)) : (y => al + be * y);
  });
}
/** Beyond the lecture: var X₁ = E[var(X₁ | Y)] + var(E[X₁ | Y]). */
export function totalVariance(law) {
  const C = closedForm(law), EX1 = E(law, (y, x1) => x1), varX1 = E(law, (y, x1) => (x1 - EX1) ** 2);
  const within = E(law, y => C.v1(y)), between = E(law, y => (C.h1(y) - EX1) ** 2);
  return { varX1, within, between, err: Math.abs(varX1 - within - between) };
}

// ---------------------------------------------------------------- practice

function lcg(seed) { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
/** Y ∈ {1, 2} with P(Y = 2) = q, E[X | Y = 1] = m1, E[X | Y = 2] = m2. Find E[3X − 2 | Y = 1], E[(Y + 1)X | Y = 2] and E[X]. */
export function practiceProblem(seed) {
  const r = lcg(seed * 2654435761 + 11), pick = xs => xs[Math.floor(r() * xs.length)];
  const q = pick([0.25, 0.4, 0.6, 0.75]), m1 = pick([-2, -1, 1, 3, 4]), m2 = pick([0.5, 1.5, 2, 5]);
  return { q, m1, m2, answers: { lin: 3 * m1 - 2, take: 3 * m2, mean: (1 - q) * m1 + q * m2 } };
}

// ---------------------------------------------------------------- practice text, grading and form fields

const minus = s => String(s).replace(/-/g, '−');
const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const num = v => fmt(v, Number.isInteger(v) ? 0 : 2);
export const problemText = P => `Y takes the values 1 and 2 with P(Y = 2) = ${num(P.q)}. E[X | Y = 1] = ${num(P.m1)} and E[X | Y = 2] = ${num(P.m2)}. Find E[3X − 2 | Y = 1], E[(Y + 1)X | Y = 2] and E[X].`;
export function solutionText(P) {
  return [`Linearity and constants: E[3X − 2 | Y = 1] = 3·E[X | Y = 1] − 2 = 3·(${num(P.m1)}) − 2 = ${fmt(P.answers.lin, 4)}.`,
    `Taking out what is known: on {Y = 2} the factor Y + 1 equals 3, so E[(Y + 1)X | Y = 2] = 3·E[X | Y = 2] = 3·${num(P.m2)} = ${fmt(P.answers.take, 4)}.`,
    `Unbiasedness: E[X] = E[E[X | Y]] = ${num(1 - P.q)}·(${num(P.m1)}) + ${num(P.q)}·${num(P.m2)} = ${fmt(P.answers.mean, 4)}.`];
}
export function grade(answers, raw) { return ['lin', 'take', 'mean'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 1e-3; }); }
export const PRACTICE_FIELDS = [
  { id: 'ans-lin', label: 'E[3X − 2 | Y = 1]' },
  { id: 'ans-take', label: 'E[(Y + 1)X | Y = 2]' },
  { id: 'ans-mean', label: 'E[X]' },
];
/** Raw strings, in PRACTICE_FIELDS order, that grade() accepts as fully correct. */
export function answerKey(P) { return [String(P.answers.lin), String(P.answers.take), String(P.answers.mean)]; }
