/** The tower property on finite probability spaces: conditional expectation as block averaging over the partition a
 *  random variable induces, both orders of smoothing, the ℝ³ projection analogy, equivalent observations, and
 *  conditioning first before taking an expectation. Original spaces for ENEE 620 Lectures 17–18. Pure functions, no DOM.
 *
 *  A space is { p, X, Y, Z, W, coarse }: outcome probabilities p[ω], values X(ω), Y(ω) ∈ {1, …}, a third variable
 *  Z(ω) ∈ {1, …}, a variable W(ω) that is not a function of Y, and the coarse function l(Y) as a map from y to a label.
 */

// ---------------------------------------------------------------- spaces

/** 16 equally likely outcomes ω = (i, j), i, j ∈ {0, 1, 2, 3}: X = i² − j + i·j/2, Y = i + 1 (row), Z = j + 1 (column),
 *  l(Y) = 1{Y ≥ 3}, W = 1{j ≥ 2}. */
function grid() {
  const p = [], X = [], Y = [], Z = [], W = [], names = [];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { p.push(1 / 16); X.push(i * i - j + (i * j) / 2); Y.push(i + 1); Z.push(j + 1); W.push(j >= 2 ? 1 : 0); names.push(`(${i}, ${j})`); }
  return { p, X, Y, Z, W, names, coarse: y => (y >= 3 ? 1 : 0), coarseText: 'l(Y) = 1 if Y ≥ 3, else 0', otherText: 'W = 1 if j ≥ 2, else 0 (the second coordinate)', zText: 'Z = j + 1, the column', xText: 'X = i² − j + ij/2 on outcome (i, j), Y = i + 1' };
}
/** 12 outcomes with probabilities (weights out of 30), Y in blocks of sizes 3, 3, 2, 4, and l(Y) = 1{Y ∈ {1, 4}}, which
 *  merges blocks that are not adjacent in the listing. W = 1 on outcomes 1, 2, 5, 9, 10: not a function of Y. */
function weighted() {
  const w = [1, 2, 3, 2, 4, 1, 3, 2, 5, 3, 2, 2];
  return { p: w.map(v => v / 30), X: [4, -1, 2, 0, 3, 5, -2, 1, 2, 6, 0, 3], Y: [1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 4, 4], Z: [1, 2, 3, 1, 1, 3, 2, 3, 1, 2, 2, 3], W: w.map((_, k) => ([0, 1, 4, 8, 9].includes(k) ? 1 : 0)), names: w.map((_, k) => `ω${k + 1}`), coarse: y => (y === 1 || y === 4 ? 1 : 0), coarseText: 'l(Y) = 1 if Y ∈ {1, 4}, else 0', otherText: 'W = 1 on outcomes 1, 2, 5, 9 and 10, else 0', zText: 'Z = 1, 2, 3, 1, 1, 3, 2, 3, 1, 2, 2, 3 along the outcome list', xText: 'X = 4, −1, 2, 0, 3, 5, −2, 1, 2, 6, 0, 3; Y = 1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 4, 4; weights 1, 2, 3, 2, 4, 1, 3, 2, 5, 3, 2, 2 out of 30' };
}
function lcg(seed) { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
/** A seeded random space: 14 outcomes, weights 1–5, X ∈ {−3, …, 6}, Y ∈ {1, …, 5}, l a random map onto {0, 1, 2}. */
export function randomSpace(seed, n = 14) {
  const r = lcg(seed * 2654435761 + 7), int = (a, b) => a + Math.floor(r() * (b - a + 1));
  const w = Array.from({ length: n }, () => int(1, 5)), tot = w.reduce((a, b) => a + b, 0), lmap = [0, ...Array.from({ length: 5 }, () => int(0, 2))];
  return { p: w.map(v => v / tot), X: w.map(() => int(-3, 6)), Y: w.map(() => int(1, 5)), Z: w.map(() => int(1, 4)), W: w.map(() => int(0, 1)), names: w.map((_, k) => `ω${k + 1}`), coarse: y => lmap[y], coarseText: `l(1), …, l(5) = ${lmap.slice(1).join(', ')}`, otherText: 'W a random 0/1 label on each outcome', zText: 'Z random in {1, 2, 3, 4}', xText: '14 outcomes with random weights 1–5, X ∈ {−3, …, 6}, Y ∈ {1, …, 5}' };
}
export const SPACES = { grid: 'Two four-valued coordinates, 16 equally likely outcomes', weighted: '12 outcomes with unequal probabilities', random: 'A random finite space (seeded)' };
export function space(key, seed = 1) { if (key === 'grid') return grid(); if (key === 'weighted') return weighted(); if (key === 'random') return randomSpace(seed); throw new RangeError(`Unknown space ${key}.`); }

// ---------------------------------------------------------------- conditional expectation by block averaging

/** E[V | label] as a random variable: on each block {ω : label(ω) = c}, the p-weighted average of V. */
export function condExp(p, V, label) {
  const num = new Map(), den = new Map();
  label.forEach((c, k) => { num.set(c, (num.get(c) ?? 0) + p[k] * V[k]); den.set(c, (den.get(c) ?? 0) + p[k]); });
  return label.map(c => num.get(c) / den.get(c));
}
export const expect = (p, V) => V.reduce((a, v, k) => a + p[k] * v, 0);
export const maxDiff = (A, B) => Math.max(...A.map((a, k) => Math.abs(a - B[k])));
/** Both orders of smoothing with a second variable that is either l(Y) (nested) or W (not a function of Y). */
export function tower(S, second = 'coarse') {
  const Z = second === 'coarse' ? S.Y.map(S.coarse) : S.W;
  const EY = condExp(S.p, S.X, S.Y), EZ = condExp(S.p, S.X, Z), EYZ = condExp(S.p, EY, Z), EZY = condExp(S.p, EZ, S.Y);
  return { Z, EY, EZ, EYthenZ: EYZ, EZthenY: EZY, errYZ: maxDiff(EYZ, EZ), errZY: maxDiff(EZY, EZ), nested: second === 'coarse', EX: expect(S.p, S.X) };
}

// ---------------------------------------------------------------- equivalent observations

/** Maps v = k(y) for y ∈ {1, …, 5}. Two are one-to-one on the values Y takes; the square is not. */
export const MAPS = {
  cube: { label: 'V = (Y − 2.5)³ (one-to-one)', g: y => (y - 2.5) ** 3, invertible: true },
  exp: { label: 'V = 2^Y (one-to-one)', g: y => 2 ** y, invertible: true },
  square: { label: 'V = (Y − 2.5)² (not one-to-one)', g: y => (y - 2.5) ** 2, invertible: false },
};
/** a(y) = E[X | Y = y] and b(v) = E[X | V = v] as tables, and the two random variables a(Y) and b(V). */
export function equivalent(S, mapKey) {
  const g = MAPS[mapKey].g, Z = S.Y.map(g), aY = condExp(S.p, S.X, S.Y), bZ = condExp(S.p, S.X, Z);
  const ys = [...new Set(S.Y)].sort((a, b) => a - b), a = ys.map(y => aY[S.Y.indexOf(y)]);
  const zs = [...new Set(Z)].sort((x, y) => x - y), b = zs.map(z => bZ[Z.indexOf(z)]);
  const oneToOne = new Set(ys.map(g)).size === ys.length;
  return { ys, a, zs, b, aY, bZ, err: maxDiff(aY, bZ), oneToOne };
}

// ---------------------------------------------------------------- condition first, then pull out

/** Functions l̃ of the third variable Z. */
export const LFUNS = { z: { label: 'l̃(z) = z', f: z => z }, sq: { label: 'l̃(z) = z² − 5', f: z => z * z - 5 }, ind: { label: 'l̃(z) = 1 if z ≥ 3, else 0', f: z => (z >= 3 ? 1 : 0) }, cos: { label: 'l̃(z) = cos(πz/3)', f: z => Math.cos((Math.PI * z) / 3) } };
/** Condition on (Y, Z) first, pull out l̃(Z), then condition down to Y:
 *    left(y)  = E[l̃(Z)X | Y = y] directly;
 *    right(y) = E[l̃(Z)·h(Y, Z) | Y = y] with h(y, z) = E[X | Y = y, Z = z];
 *    wrong(y) = E[l̃(Z) | Y = y]·E[X | Y = y], a shortcut that is not valid in general.
 *  Also the special case E[E[X | Y, Z] | Y] = E[X | Y], and the unconditional warm-up E[Y·X] = E[Y·E[X | Y]]. */
export function pullOut(S, lKey) {
  const f = LFUNS[lKey].f, lZ = S.Z.map(f), YZ = S.Y.map((y, k) => `${y},${S.Z[k]}`), h = condExp(S.p, S.X, YZ), EY = condExp(S.p, S.X, S.Y);
  const L = condExp(S.p, lZ.map((v, k) => v * S.X[k]), S.Y), R = condExp(S.p, lZ.map((v, k) => v * h[k]), S.Y), Wr = condExp(S.p, lZ, S.Y).map((v, k) => v * EY[k]);
  const ys = [...new Set(S.Y)].sort((a, b) => a - b), at = (A, y) => A[S.Y.indexOf(y)];
  const rows = ys.map(y => ({ y, left: at(L, y), right: at(R, y), wrong: at(Wr, y) }));
  const special = maxDiff(condExp(S.p, h, S.Y), EY);
  const warm = { direct: expect(S.p, S.Y.map((y, k) => y * S.X[k])), viaY: expect(S.p, S.Y.map((y, k) => y * EY[k])) };
  return { rows, err: maxDiff(L, R), wrongGap: maxDiff(L, Wr), special, warm };
}

// ---------------------------------------------------------------- the ℝ³ projection analogy

/** Project x onto the plane z = 0 and then onto a line, against projecting directly onto the line. The line has
 *  azimuth φ in the plane and is tilted out of it by τ; with τ = 0 the line lies in the plane (nested subspaces). */
export function lineDir(phi, tau) { return [Math.cos(tau) * Math.cos(phi), Math.cos(tau) * Math.sin(phi), Math.sin(tau)]; }
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const projLine = (x, u) => u.map(c => c * dot(x, u));
export const projPlane = x => [x[0], x[1], 0];
export function projections(x, phi, tau) {
  const u = lineDir(phi, tau), plane = projPlane(x), twoStep = projLine(plane, u), direct = projLine(x, u), reversed = projPlane(direct);
  return { u, plane, twoStep, direct, reversed, err: Math.hypot(...twoStep.map((v, k) => v - direct[k])) };
}

// ---------------------------------------------------------------- practice

/** Eight equally likely outcomes; Y takes values 1, 2, 3 in contiguous blocks whose sizes vary; l merges Y = 1 and Y = 2. */
export function practiceProblem(seed) {
  const r = lcg(seed * 2246822519 + 3), pick = xs => xs[Math.floor(r() * xs.length)];
  const Y = pick([[1, 1, 1, 2, 2, 3, 3, 3], [1, 2, 2, 2, 3, 3, 3, 3], [1, 1, 2, 2, 2, 2, 3, 3], [1, 1, 1, 2, 3, 3, 3, 3]]), X = Array.from({ length: 8 }, () => pick([0, 1, 2, 3, 4, 5, 6]));
  const mean = ys => { const v = X.filter((_, k) => ys.includes(Y[k])); return v.reduce((a, b) => a + b, 0) / v.length; };
  return { X, Y, answers: { a1: mean([1]), a2: mean([2]), c: mean([1, 2]) } };
}

// ---------------------------------------------------------------- practice text, grading and answer fields
// (moved from tower-smoothing.js so other pages can import them without the DOM controller)

const minus = s => String(s).replace(/-/g, '−');
const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const list = a => a.join(', ');
export const problemText = P => `Eight equally likely outcomes ω₁, …, ω₈ have X = ${list(P.X)} and Y = ${list(P.Y)}. Let l(Y) = 0 if Y ≤ 2 and l(Y) = 1 if Y = 3. Find E[X | Y = 1], E[X | Y = 2] and E[X | l(Y) = 0].`;
export function solutionText(P) {
  const on = ys => P.X.filter((_, k) => ys.includes(P.Y[k])), n1 = on([1]).length, n2 = on([2]).length;
  return [`Y = 1 on ${n1} outcome${n1 > 1 ? 's' : ''} with X = ${list(on([1]))}, so E[X | Y = 1] = ${fmt(P.answers.a1, 4)}. Y = 2 on ${n2} outcome${n2 > 1 ? 's' : ''} with X = ${list(on([2]))}, so E[X | Y = 2] = ${fmt(P.answers.a2, 4)}.`,
    `l(Y) = 0 on the ${n1 + n2} outcomes with Y ≤ 2, so E[X | l(Y) = 0] = (${on([1, 2]).join(' + ')})/${n1 + n2} = ${fmt(P.answers.c, 4)}.`,
    `Tower check: averaging E[X | Y] over the same block gives (${n1}·${fmt(P.answers.a1, 4)} + ${n2}·${fmt(P.answers.a2, 4)})/${n1 + n2} = ${fmt((n1 * P.answers.a1 + n2 * P.answers.a2) / (n1 + n2), 4)}, the same value.`];
}
export function grade(answers, raw) { return ['a1', 'a2', 'c'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 1e-3; }); }
/** One entry per answer control of the lesson practice form, in the order grade() reads raw. */
export const PRACTICE_FIELDS = [
  { id: 'ans-a1', label: 'E[X | Y = 1]' },
  { id: 'ans-a2', label: 'E[X | Y = 2]' },
  { id: 'ans-c', label: 'E[X | l(Y) = 0]' },
];
/** The raw strings, in PRACTICE_FIELDS order, that grade() accepts as fully correct. */
export function answerKey(P) { return [String(P.answers.a1), String(P.answers.a2), String(P.answers.c)]; }
