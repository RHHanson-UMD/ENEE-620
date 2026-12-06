/** Independent random vectors: factorization of the CDF, the pmf or pdf, and the support; mutual against pairwise
 *  independence; functions of independent vectors; and E[∏Xᵢ] = ∏E[Xᵢ], including the complex case. Original laws
 *  for ENEE 620 Lecture 13. Pure functions, no DOM.
 *
 *  CDF convention, as in the lectures: F(x) = P(X < x), left-continuous; F(x, y) = P(X < x, Y < y).
 */

// ---------------------------------------------------------------- 01 a discrete pair and a continuous pair, each with a mixing weight λ

/** Discrete: X ∈ {0, 1, 2}, Y ∈ {0, 1, 2, 3}. p_λ(x, y) = pX(x)pY(y) + λ·c·u(x)v(y) with Σu = Σv = 0, so the marginals
 *  are pX and pY for every λ ∈ [0, 1]; λ = 0 is the product. */
export const DISC = { xs: [0, 1, 2], ys: [0, 1, 2, 3], pX: [0.2, 0.5, 0.3], pY: [0.1, 0.4, 0.3, 0.2], u: [1, -1, 0], v: [1, 0, -1, 0], c: 0.045 };
export function discTable(lambda) { return DISC.xs.map((_, i) => DISC.ys.map((__, j) => DISC.pX[i] * DISC.pY[j] + lambda * DISC.c * DISC.u[i] * DISC.v[j])); }

/** Continuous: X and Y uniform on [0, 1] for every λ. f_λ = (1 − λ)·1 + λ·b(x, y), where b is uniform on the two squares
 *  [0, A]² and [A, 1]² (density 1/A and 1/(1 − A)), whose marginals are also uniform. At λ = 1 the support is not a
 *  product set. */
export const A = 0.35;
const blockPdf = (x, y) => (x < A && y < A ? 1 / A : x >= A && y >= A ? 1 / (1 - A) : 0);
const blockCdf = (x, y) => { const cx = Math.min(Math.max(x, 0), 1), cy = Math.min(Math.max(y, 0), 1); return (Math.min(cx, A) * Math.min(cy, A)) / A + (Math.max(0, cx - A) * Math.max(0, cy - A)) / (1 - A); };
export const contPdf = (lambda, x, y) => (x < 0 || x > 1 || y < 0 || y > 1 ? 0 : (1 - lambda) + lambda * blockPdf(x, y));
export const contCdf = (lambda, x, y) => { const cx = Math.min(Math.max(x, 0), 1), cy = Math.min(Math.max(y, 0), 1); return (1 - lambda) * cx * cy + lambda * blockCdf(x, y); };

/** The three tests for the chosen law and λ. Discrete gaps are over every cell and every CDF corner; continuous gaps
 *  are over a 41 × 41 grid. Support: is {f > 0} (or {p > 0}) the product of the marginal supports? */
export function factorTests(law, lambda) {
  if (law === 'discrete') {
    const p = discTable(lambda), pmfGap = Math.max(...p.flatMap((row, i) => row.map((v, j) => Math.abs(v - DISC.pX[i] * DISC.pY[j]))));
    const cum = (arr, k) => arr.slice(0, k).reduce((s, v) => s + v, 0);
    let cdfGap = 0; for (let a = 0; a <= 3; a++) for (let b = 0; b <= 4; b++) { const F = p.slice(0, a).reduce((s, row) => s + cum(row, b), 0); cdfGap = Math.max(cdfGap, Math.abs(F - cum(DISC.pX, a) * cum(DISC.pY, b))); }
    const support = p.every((row, i) => row.every((v, j) => (v > 0) === (DISC.pX[i] > 0 && DISC.pY[j] > 0)));
    return { pdfGap: pmfGap, cdfGap, productSupport: support, table: p };
  }
  const g = Array.from({ length: 41 }, (_, i) => i / 40);
  let cdfGap = 0, pdfGap = 0, support = true;
  for (const x of g) for (const y of g) {
    cdfGap = Math.max(cdfGap, Math.abs(contCdf(lambda, x, y) - x * y));
    const xm = Math.min(x, 0.9999) + 1e-9, ym = Math.min(y, 0.9999) + 1e-9, f = contPdf(lambda, xm, ym); pdfGap = Math.max(pdfGap, Math.abs(f - 1)); if (!(f > 0)) support = false;
  }
  return { pdfGap, cdfGap, productSupport: support };
}

// ---------------------------------------------------------------- 02 mutual against pairwise

/** Ternary X, Y, Z: p_ε(x, y, z) = pX pY pZ + ε·a(x)b(y)c(z) with Σa = Σb = Σc = 0. Every pairwise marginal is a product
 *  for every ε (summing out one variable removes the ε term), but the joint is a product only at ε = 0. */
export const TRIPLE = { pX: [0.3, 0.4, 0.3], pY: [0.25, 0.35, 0.4], pZ: [0.4, 0.3, 0.3], a: [1, 0, -1], b: [1, -1, 0], c: [0, 1, -1], epsMax: 0.02 };
export function triple(eps) {
  if (!(Math.abs(eps) <= TRIPLE.epsMax + 1e-15)) throw new RangeError(`ε must lie in [−${TRIPLE.epsMax}, ${TRIPLE.epsMax}].`);
  const T = TRIPLE, R = [0, 1, 2], p = R.map(x => R.map(y => R.map(z => T.pX[x] * T.pY[y] * T.pZ[z] + eps * T.a[x] * T.b[y] * T.c[z])));
  const sum = f => R.reduce((s, x) => s + R.reduce((t, y) => t + R.reduce((u, z) => u + f(x, y, z), 0), 0), 0);
  const m = (which, k) => sum((x, y, z) => ([x, y, z][which] === k ? p[x][y][z] : 0));
  const margins = [0, 1, 2].map(w => R.map(k => m(w, k)));
  const pairGap = (i, j) => Math.max(...R.flatMap(s => R.map(t => Math.abs(sum((x, y, z) => ([x, y, z][i] === s && [x, y, z][j] === t ? p[x][y][z] : 0)) - margins[i][s] * margins[j][t]))));
  const mutual = Math.max(...R.flatMap(x => R.flatMap(y => R.map(z => Math.abs(p[x][y][z] - margins[0][x] * margins[1][y] * margins[2][z])))));
  return { p, margins, pairs: { XY: pairGap(0, 1), XZ: pairGap(0, 2), YZ: pairGap(1, 2) }, mutual, min: Math.min(...p.flat(2)) };
}

// ---------------------------------------------------------------- 03 functions of independent vectors

/** U = (W₁, W₂) and V = (W₃, W₄) built from four independent ternary coordinates; maps g₁ of U and g₂ of V. The contrast
 *  map g₂′ uses (W₂, W₃), so it shares W₂ with U. */
export const FAM = [[0.3, 0.45, 0.25], [0.5, 0.2, 0.3], [0.2, 0.3, 0.5], [0.35, 0.35, 0.3]];
export const G1 = { prod: { label: 'g₁(u) = u₁·u₂', f: (a, b) => a * b }, lin: { label: 'g₁(u) = u₁ + 2u₂', f: (a, b) => a + 2 * b }, ind: { label: 'g₁(u) = 1 if u₁ > u₂, else 0', f: (a, b) => (a > b ? 1 : 0) } };
export const G2 = { sq: { label: 'g₂(v) = v₁² − v₂', f: (a, b) => a * a - b }, prod: { label: 'g₂(v) = v₁·v₂', f: (a, b) => a * b }, ind: { label: 'g₂(v) = 1 if v₁ + v₂ ≥ 3, else 0', f: (a, b) => (a + b >= 3 ? 1 : 0) } };
export function functionsCheck(g1, g2, shared = false) {
  const R = [0, 1, 2], joint = new Map(), m1 = new Map(), m2 = new Map(), add = (M, k, p) => M.set(k, (M.get(k) ?? 0) + p);
  for (const a of R) for (const b of R) for (const c of R) for (const d of R) {
    const p = FAM[0][a] * FAM[1][b] * FAM[2][c] * FAM[3][d], s = G1[g1].f(a, b), t = shared ? G2[g2].f(b, c) : G2[g2].f(c, d);
    add(joint, `${s}|${t}`, p); add(m1, s, p); add(m2, t, p);
  }
  let gap = 0; for (const [s, ps] of m1) for (const [t, pt] of m2) gap = Math.max(gap, Math.abs((joint.get(`${s}|${t}`) ?? 0) - ps * pt));
  return { gap, values1: [...m1.keys()].sort((x, y) => x - y), values2: [...m2.keys()].sort((x, y) => x - y) };
}

// ---------------------------------------------------------------- 04 expectation of a product

/** E[XY] against E[X]E[Y] on the discrete pair (exact) and the continuous pair (closed form for the block part, checked
 *  by quadrature in the tests); and the joint characteristic function E[e^{i(sX + tY)}] against φ_X(s)φ_Y(t). */
export function productMoments(law, lambda) {
  if (law === 'discrete') {
    const p = discTable(lambda), EXY = p.reduce((s, row, i) => s + row.reduce((t, v, j) => t + v * DISC.xs[i] * DISC.ys[j], 0), 0);
    const EX = DISC.pX.reduce((s, v, i) => s + v * DISC.xs[i], 0), EY = DISC.pY.reduce((s, v, j) => s + v * DISC.ys[j], 0);
    return { EXY, EX, EY };
  }
  // Block part: E[XY] = A·(A/2)² + (1 − A)·((1 + A)/2)²; product part: 1/4.
  const EXYb = A * (A / 2) ** 2 + (1 - A) * ((1 + A) / 2) ** 2;
  return { EXY: (1 - lambda) / 4 + lambda * EXYb, EX: 0.5, EY: 0.5 };
}
const cexp = th => [Math.cos(th), Math.sin(th)];
const cmul = ([a, b], [c, d]) => [a * c - b * d, a * d + b * c];
export function charCheck(lambda, s, t) {
  const p = discTable(lambda); let J = [0, 0];
  p.forEach((row, i) => row.forEach((v, j) => { const e = cexp(s * DISC.xs[i] + t * DISC.ys[j]); J = [J[0] + v * e[0], J[1] + v * e[1]]; }));
  const phiX = DISC.pX.reduce((acc, v, i) => { const e = cexp(s * DISC.xs[i]); return [acc[0] + v * e[0], acc[1] + v * e[1]]; }, [0, 0]);
  const phiY = DISC.pY.reduce((acc, v, j) => { const e = cexp(t * DISC.ys[j]); return [acc[0] + v * e[0], acc[1] + v * e[1]]; }, [0, 0]);
  const prod = cmul(phiX, phiY); return { joint: J, prod, gap: Math.hypot(J[0] - prod[0], J[1] - prod[1]) };
}

// ---------------------------------------------------------------- practice

function lcg(seed) { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
/** X and Y independent with pX on {0, 1, 2} and pY on {1, 3}. Find P(X = 2, Y = 3), P(X < 2, Y < 3) and E[XY]. */
export function practiceProblem(seed) {
  const r = lcg(seed * 2654435761 + 17), pick = xs => xs[Math.floor(r() * xs.length)];
  const pX = pick([[0.2, 0.3, 0.5], [0.5, 0.25, 0.25], [0.1, 0.6, 0.3], [0.4, 0.4, 0.2]]), q = pick([0.3, 0.45, 0.6, 0.75]), pY = [1 - q, q];
  const EX = pX[1] + 2 * pX[2], EY = pY[0] * 1 + pY[1] * 3;
  return { pX, pY, answers: { point: pX[2] * pY[1], cdf: (pX[0] + pX[1]) * pY[0], EXY: EX * EY } };
}

// ---------------------------------------------------------------- practice text, grading and form fields

const minus = s => String(s).replace(/-/g, '−');
const fmt = (v, d = 4) => (v == null || Number.isNaN(v) ? '—' : !Number.isFinite(v) ? (v > 0 ? '+∞' : '−∞') : minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d)));
const num = v => fmt(v, Number.isInteger(v) ? 0 : 2);
export const problemText = P => `X and Y are independent. P(X = 0, 1, 2) = ${P.pX.map(num).join(', ')} and P(Y = 1) = ${num(P.pY[0])}, P(Y = 3) = ${num(P.pY[1])}. With F(x, y) = P(X < x, Y < y), find P(X = 2, Y = 3), F(2, 3) and E[XY].`;
export function solutionText(P) {
  const EX = P.pX[1] + 2 * P.pX[2], EY = P.pY[0] + 3 * P.pY[1];
  return [`The pmf factors: P(X = 2, Y = 3) = ${num(P.pX[2])}·${num(P.pY[1])} = ${fmt(P.answers.point, 4)}.`,
    `The CDF factors, with strict inequalities: F(2, 3) = P(X < 2)·P(Y < 3) = (${num(P.pX[0])} + ${num(P.pX[1])})·${num(P.pY[0])} = ${fmt(P.answers.cdf, 4)}.`,
    `E[X] = ${fmt(EX, 4)} and E[Y] = ${fmt(EY, 4)}, so E[XY] = E[X]E[Y] = ${fmt(P.answers.EXY, 4)}.`];
}
export function grade(answers, raw) { return ['point', 'cdf', 'EXY'].map((k, i) => { const s = String(raw[i]).trim().replace(/−/g, '-'), v = Number(s); return s !== '' && Number.isFinite(v) && Math.abs(v - answers[k]) <= 1e-3; }); }
export const PRACTICE_FIELDS = [
  { id: 'ans-point', label: 'P(X = 2, Y = 3)' },
  { id: 'ans-cdf', label: 'F(2, 3) = P(X < 2, Y < 3)' },
  { id: 'ans-exy', label: 'E[XY]' },
];
/** Raw strings, in PRACTICE_FIELDS order, that grade() accepts as fully correct. */
export function answerKey(P) { return [String(P.answers.point), String(P.answers.cdf), String(P.answers.EXY)]; }
