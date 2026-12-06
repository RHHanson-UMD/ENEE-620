import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LAW_KINDS, TRANSFORM_KINDS, makeLaw, makeTransform, model1, cdfY, densityY, branchesAt, atoms, rangeY, densityIntegral,
  sample1, ksDistance, conservation, makeLaw2, makeTransform2, densityY2, numericDetJf, cellImage, cellProbability, sample2,
  mappedGrid, derivationSteps, practiceProblem, checkNumeric, problemText, solutionText, grade, answerKey, PRACTICE_FIELDS,
} from '../site/visualizations/transform-engine.js';
import { createUniform } from '../site/visualizations/prng.js';

const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} expected ${b}, got ${a} (tol ${tol})`);
const LAWS = [{kind: 'normal', mu: 0, sigma: 1}, {kind: 'normal', mu: 0.5, sigma: 0.7}, {kind: 'uniform', a: -1, b: 2}, {kind: 'exponential', rate: 1.5}];
const TRANSFORMS = [...TRANSFORM_KINDS.map(kind => ({kind})), {kind: 'affine', a: -1.5, b: 0.3}, {kind: 'affine', a: 0, b: 1}];
const phi = x => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);

test('conservation of total probability: ∫ f_Y + Σ atoms = 1 for every law and transform', () => {
  for (const L of LAWS) for (const T of TRANSFORMS) {
    const m = model1(L, T);
    close(densityIntegral(m) + atoms(m).reduce((s, a) => s + a.p, 0), 1, 1e-6, `${L.kind}/${T.kind}`);
    close(cdfY(m, rangeY(m)[1] + 1), 1, 1e-9, `${L.kind}/${T.kind} F(∞)`);
  }
});

test('density formula equals the derivative of the exact preimage CDF (two independent routes)', () => {
  for (const L of LAWS) for (const T of TRANSFORMS) {
    const m = model1(L, T), [lo, hi] = rangeY(m);
    const span = Math.min(hi, 50) - Math.max(lo, -50);
    for (let i = 1; i < 12; i++) {
      const y = Math.max(lo, -50) + span * (i + 0.37) / 12.5, h = 1e-5 * Math.max(1, Math.abs(y));
      if (atoms(m).some(a => Math.abs(a.y - y) < 4 * h) || branchesAt(m, y - 2 * h).length !== branchesAt(m, y + 2 * h).length) continue;
      const fd = (cdfY(m, y + h) - cdfY(m, y - h)) / (2 * h), d = densityY(m, y);
      close(d, fd, 2e-4 * Math.max(1, d), `${L.kind}/${T.kind} at y = ${y}`);
    }
  }
});

test('lecture example: X ~ N(0,1), Y = X² has density e^(−a/2)/√(2πa) for a > 0 and 0 otherwise', () => {
  const m = model1({kind: 'normal'}, {kind: 'square'});
  for (const a of [0.01, 0.3, 1, 2.5, 7]) close(densityY(m, a), Math.exp(-a / 2) / Math.sqrt(2 * Math.PI * a), 1e-12, `a = ${a}`);
  assert.equal(densityY(m, -0.5), 0);
  assert.equal(branchesAt(m, 1).length, 2, 'two inverse branches ±√a');
  close(cdfY(m, 1), 0.6826894921, 3e-7, 'P(X² ≤ 1) = P(|X| ≤ 1)');
});

test('independent reference densities for monotone and many-to-one maps', () => {
  const N = {kind: 'normal', mu: 0.5, sigma: 0.7};
  const aff = model1(N, {kind: 'affine', a: -1.5, b: 0.3});
  for (const y of [-2, -0.5, 1]) close(densityY(aff, y), phi((y - (0.3 - 0.75)) / 1.05) / 1.05, 1e-12, 'affine → N(aμ + b, |a|σ)');
  const ln = model1(N, {kind: 'exp'});
  for (const y of [0.2, 1, 3]) close(densityY(ln, y), phi((Math.log(y) - 0.5) / 0.7) / (0.7 * y), 1e-12, 'lognormal');
  const half = model1({kind: 'normal'}, {kind: 'abs'});
  for (const y of [0.1, 1, 2]) close(densityY(half, y), 2 * phi(y), 1e-12, 'half-normal');
  const arc = model1({kind: 'uniform', a: -Math.PI, b: Math.PI}, {kind: 'sine'});
  for (const y of [-0.9, 0.1, 0.5]) close(densityY(arc, y), 1 / (Math.PI * Math.sqrt(1 - y * y)), 1e-12, 'arcsine law'); // y = 0 is a support-boundary point (measure zero)
  assert.equal(branchesAt(arc, 0.5).length, 2);
  const many = model1({kind: 'normal', mu: 0, sigma: 4}, {kind: 'sine'});
  assert.ok(branchesAt(many, 0.3).length > 20, 'a wide normal input gives many inverse branches');
  const cube = model1({kind: 'normal'}, {kind: 'cube'});
  for (const y of [-2, 0.001, 0.5]) close(densityY(cube, y), phi(Math.cbrt(y)) / (3 * Math.cbrt(y) ** 2), 1e-12);
  assert.ok(densityY(cube, 1e-9) > 1e4, 'g′ is unbounded at y = 0, so the density is too, yet it integrates to 1');
});

test('non-invertible flat pieces: ReLU has an atom P(X ≤ 0); ⌊X⌋ is discrete with p(k) = P(k ≤ X < k + 1)', () => {
  const relu = model1({kind: 'normal', mu: 0.5, sigma: 0.7}, {kind: 'relu'});
  const at = atoms(relu);
  assert.equal(at.length, 1); assert.equal(at[0].y, 0);
  close(at[0].p, 0.2375252620, 3e-7, 'Φ(−0.5/0.7)');
  close(cdfY(relu, 0) - cdfY(relu, -1e-9), at[0].p, 1e-12, 'CDF jumps by the atom');
  const fl = model1({kind: 'exponential', rate: 1.5}, {kind: 'floor'});
  for (const k of [0, 1, 3]) close(atoms(fl).find(a => a.y === k).p, Math.exp(-1.5 * k) - Math.exp(-1.5 * (k + 1)), 1e-12, `k = ${k}`);
  close(densityIntegral(fl), 0, 0, 'no continuous part');
  const flat = model1({kind: 'normal'}, {kind: 'affine', a: 0, b: 1});
  assert.deepEqual(atoms(flat), [{y: 1, p: 1}]);
});

test('conservation on small intervals: P(Y ∈ B) equals the sum over preimage intervals', () => {
  for (const [L, T, y] of [[{kind: 'normal'}, {kind: 'square'}, 0.8], [{kind: 'normal', mu: 0, sigma: 4}, {kind: 'sine'}, 0.2], [{kind: 'uniform', a: -1, b: 2}, {kind: 'square'}, 0.5], [{kind: 'normal'}, {kind: 'relu'}, -0.01]]) {
    const c = conservation(model1(L, T), y, 0.05);
    close(c.pX, c.pY, 1e-9, `${T.kind} at ${y}`);
  }
  assert.equal(conservation(model1({kind: 'uniform', a: -1, b: 2}, {kind: 'square'}), 0.5, 0.05).preimages.length, 2);
  assert.equal(conservation(model1({kind: 'uniform', a: -1, b: 2}, {kind: 'square'}), 2, 0.05).preimages.length, 1, 'beyond a² only the positive branch remains');
});

test('Monte Carlo samples agree with the exact CDF (Kolmogorov–Smirnov, 40 000 draws)', () => {
  // 1.95/√n is the 0.1% KS critical value; seeds are fixed, so this cannot flake.
  for (const L of LAWS) for (const T of TRANSFORMS) {
    const m = model1(L, T);
    const d = ksDistance(m, sample1(m, 40000, 620));
    assert.ok(d < 1.95 / Math.sqrt(40000), `${L.kind}/${T.kind}: KS ${d}`);
  }
  const m = model1({kind: 'normal'}, {kind: 'square'});
  assert.deepEqual(sample1(m, 10, 3), sample1(m, 10, 3));
});

test('two dimensions, lecture example: Y = AX with X standard normal has the Gaussian density with covariance AAᵀ', () => {
  const law = makeLaw2('normal2');
  for (const A of [[[2, 1], [0.5, 1]], [[1, -2], [3, 0.5]], [[0, 1], [1, 0]]]) {
    const T = makeTransform2({kind: 'linear', A}), d = A[0][0] * A[1][1] - A[0][1] * A[1][0];
    const S = [[A[0][0] ** 2 + A[0][1] ** 2, A[0][0] * A[1][0] + A[0][1] * A[1][1]], [0, A[1][0] ** 2 + A[1][1] ** 2]]; S[1][0] = S[0][1];
    const dS = S[0][0] * S[1][1] - S[0][1] ** 2;
    for (const y of [[0.3, -1], [2, 1.5]]) {
      const q = (S[1][1] * y[0] ** 2 - 2 * S[0][1] * y[0] * y[1] + S[0][0] * y[1] ** 2) / dS;
      close(densityY2(law, T, y), Math.exp(-q / 2) / (2 * Math.PI * Math.abs(d)), 1e-12, `A = ${JSON.stringify(A)}`);
    }
    close(T.branches([1, 1])[0].absDetJg, 1 / Math.abs(d), 1e-12, '|det J_g| = 1/|det A|');
  }
  const S = makeTransform2({kind: 'linear', A: [[1, 2], [0.5, 1]]});
  assert.equal(S.singular, true); assert.equal(densityY2(law, S, [1, 0.5]), null, 'singular A: Y lives on a line and has no density');
});

test('two dimensions: polar coordinates give Rayleigh × uniform; the fold (X₁², X₂) sums two branches', () => {
  const law = makeLaw2('normal2'), P = makeTransform2({kind: 'polar'});
  for (const [r, t] of [[0.5, 1], [1.7, -2.5], [3, 0.1]]) close(densityY2(law, P, [r, t]), r * Math.exp(-r * r / 2) / (2 * Math.PI), 1e-12);
  assert.equal(densityY2(law, P, [-1, 0]), 0, 'outside the support r > 0');
  const F = makeTransform2({kind: 'fold'});
  for (const [u, v] of [[0.4, 0.2], [2, -1]]) close(densityY2(law, F, [u, v]), Math.exp(-u / 2) / Math.sqrt(2 * Math.PI * u) * phi(v), 1e-12, 'χ²₁ × N(0,1)');
  assert.equal(F.branches([1, 0]).length, 2);
  // Jacobian determinants agree with central differences of the forward map.
  for (const T of [P, F, makeTransform2({kind: 'linear', A: [[1, -2], [3, 0.5]]})]) for (const x of [[0.7, -0.4], [-1.2, 0.9]]) close(T.detJf(x), numericDetJf(T, x), 1e-6, T.kind);
});

test('two dimensions: a small cell maps to area ≈ |det J_f|·area and carries the same probability', () => {
  for (const T of [makeTransform2({kind: 'polar'}), makeTransform2({kind: 'fold'}), makeTransform2({kind: 'linear', A: [[2, 1], [0.5, 1]]})]) {
    const x0 = [0.6, 0.3], w = 0.01, img = cellImage(T, x0, w);
    close(img.area / (w * w), Math.abs(T.detJf([x0[0] + w / 2, x0[1] + w / 2])), 2e-3 * Math.abs(T.detJf(x0)) + 1e-6, T.kind);
  }
  // Probability of a cell under X equals the Monte Carlo frequency of its image under Y (same points).
  const law = makeLaw2('square2'), T = makeTransform2({kind: 'linear', A: [[2, 1], [0.5, 1]]}), pts = sample2('square2', 200000, 9);
  const x0 = [-0.2, 0.1], w = 0.4, inCell = ([a, b]) => a >= x0[0] && a <= x0[0] + w && b >= x0[1] && b <= x0[1] + w;
  const freq = pts.filter(inCell).length / pts.length, p = cellProbability(law, x0, w);
  close(p, 0.04, 1e-12); close(freq, p, 4 * Math.sqrt(p * (1 - p) / pts.length));
  // Total probability of Y: the density integrates to 1 over the image of the square (parallelogram, area 4|det A|).
  let s = 0; const n = 400, box = [[-3, 3], [-1.5, 1.5]], hx = 6 / n, hy = 3 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) s += densityY2(law, T, [box[0][0] + (i + 0.5) * hx, box[1][0] + (j + 0.5) * hy]) * hx * hy;
  close(s, 1, 0.01, 'midpoint rule on a discontinuous density');
  assert.equal(mappedGrid(T, law.box, 5, 10).length, 10);
});

test('invalid inputs are rejected', () => {
  assert.throws(() => makeLaw({kind: 'cauchy'}), RangeError);
  assert.throws(() => makeLaw({kind: 'normal', sigma: 0}), RangeError);
  assert.throws(() => makeLaw({kind: 'uniform', a: 1, b: 1}), RangeError);
  assert.throws(() => makeTransform({kind: 'tan'}), RangeError);
  assert.throws(() => makeTransform({kind: 'affine', a: 20}), RangeError);
  assert.throws(() => sample1(model1({kind: 'normal'}, {kind: 'exp'}), 1, 1), RangeError);
  assert.throws(() => makeTransform2({kind: 'linear', A: [[1, NaN], [0, 1]]}), RangeError);
  assert.throws(() => makeLaw2('normal3'), RangeError);
  assert.equal(LAW_KINDS.length, 3);
});

test('derivation steps carry live numbers', () => {
  const st = derivationSteps(model1({kind: 'normal'}, {kind: 'square'}), 1, 0.05);
  assert.equal(st.length, 6);
  assert.match(st[1].formula, /2 preimage intervals/);
  assert.match(st[3].formula, /f_X\(-1\.0000\)·0\.5000 \+ f_X\(1\.0000\)·0\.5000 = 0\.2420/);
  assert.match(st[5].formula, /= 1\.0000$/);
  assert.match(derivationSteps(model1({kind: 'normal'}, {kind: 'relu'}), 1)[4].formula, /P\(Y = 0\) = 0\.5000/);
});

test('practice: parameters stay strictly inside the two-branch range and the problem is deterministic', () => {
  assert.deepEqual(practiceProblem(5), practiceProblem(5));
  const seen = new Set();
  for (let s = 0; s < 300; s++) {
    const p = practiceProblem(s);
    assert.ok([2, 3, 4].includes(p.L), `seed ${s}`);
    assert.ok(p.y0 > 0 && p.y0 < p.L ** 2 / 4, `seed ${s}: y0 = ${p.y0}`);
    assert.ok(0 < p.xMinus && p.xMinus < p.L / 2 && p.L / 2 < p.xPlus && p.xPlus < p.L, `seed ${s}`);
    close(p.xMinus * (p.L - p.xMinus), p.y0, 1e-12); close(p.xPlus * (p.L - p.xPlus), p.y0, 1e-12);
    seen.add(`${p.L}/${p.y0}`);
  }
  assert.ok(seen.size >= 8, `${seen.size} distinct problems`);
});

// Independent route: roots of x(L − x) = y by bisection, F_X by Simpson's rule on the density 2x/L².
function numericCdf(L, y) {
  const g = x => x * (L - x) - y;
  const bisect = (lo, hi) => { for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (Math.sign(g(m)) === Math.sign(g(lo))) lo = m; else hi = m; } return (lo + hi) / 2; };
  const simpson = (a, b, n = 2000) => { const h = (b - a) / n, f = x => 2 * x / (L * L); let s = f(a) + f(b); for (let i = 1; i < n; i++) s += f(a + i * h) * (i % 2 ? 4 : 2); return s * h / 3; };
  const lo = bisect(0, L / 2), hi = bisect(L / 2, L);
  return simpson(0, lo) + simpson(hi, L);
}

test('practice answers agree with bisection plus Simpson, a numerical derivative and Monte Carlo', () => {
  for (let s = 0; s < 60; s++) {
    const p = practiceProblem(s), {L, y0} = p, A = p.answers;
    close(A.cdf, numericCdf(L, y0), 1e-10, `cdf seed ${s}`);
    const h = 1e-5 * L * L;
    close(A.density, (numericCdf(L, y0 + h) - numericCdf(L, y0 - h)) / (2 * h), 1e-4 * A.density, `density seed ${s}`);
  }
  // Monte Carlo with a fixed seed: X = L√U has density 2x/L² on [0, L].
  const p = practiceProblem(7), u = createUniform(20251), n = 200000;
  let below = 0, near = 0; const w = 0.002 * p.L * p.L;
  for (let i = 0; i < n; i++) { const x = p.L * Math.sqrt(u()), y = x * (p.L - x); if (y <= p.y0) below++; if (Math.abs(y - p.y0) < w) near++; }
  close(below / n, p.answers.cdf, 0.006, 'Monte Carlo P(Y ≤ y0)');
  close(near / (n * 2 * w), p.answers.density, 0.06 * p.answers.density, 'Monte Carlo f_Y(y0)');
});

test('practice text, solution and grading agree with the answer key', () => {
  for (let s = 0; s < 40; s++) {
    const p = practiceProblem(s), sol = solutionText(p);
    assert.match(problemText(p), /^X has density f_X\(x\) = 2x\/\d+ on \[0, \d\], and Y = X\(\d − X\)\./);
    assert.equal(sol.length, 3);
    assert.ok(sol[1].includes(`= ${p.answers.cdf.toFixed(4)}.`), sol[1]);
    assert.ok(sol[2].endsWith(`= ${p.answers.density.toFixed(4)}.`), sol[2]);
    assert.deepEqual(grade(p.answers, answerKey(p)), [true, true]);
    assert.deepEqual(grade(p.answers, [p.answers.cdf.toFixed(4), p.answers.density.toFixed(4)]), [true, true]);
    assert.deepEqual(grade(p.answers, ['', String(p.answers.density * 1.02)]), [false, false]);
  }
  assert.deepEqual(PRACTICE_FIELDS.map(f => f.id), ['ans-cdf', 'ans-dens']);
  assert.equal(checkNumeric(0.25, '1/4'), true); assert.equal(checkNumeric(0.25, '0.3'), false);
});
