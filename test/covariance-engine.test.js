import test from 'node:test';
import assert from 'node:assert/strict';
import {
  covarianceFromParams, eigenSymmetric2, classifyCovariance, representation,
  matMul, transpose, matVec, gaussianDensity, contour, erf, coverageProbability,
  sampleRepresentation, sampleCovariance, empiricalCoverage, derivationSteps,
  practiceProblem, checkNumeric,
} from '../site/visualizations/covariance-engine.js';

// Round-off tolerance for closed-form 2x2 algebra on O(1..100) entries.
const EPS = 1e-10;
const close = (a, b, tol = EPS, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} expected ${b}, got ${a} (tol ${tol})`);
const closeM = (A, B, tol = EPS) => { for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) close(A[i][j], B[i][j], tol, `[${i}][${j}]`); };
const diag = (a, b) => [[a, 0], [0, b]];

// Independent reference: power iteration for the dominant eigenpair
// (a different algorithm from the closed-form arctangent formula).
function powerIteration(R, iters = 500) {
  let v = [1, 0.37];
  for (let i = 0; i < iters; i++) { const w = matVec(R, v); const n = Math.hypot(...w); if (n === 0) return { lambda: 0, v }; v = [w[0] / n, w[1] / n]; }
  const Rv = matVec(R, v);
  return { lambda: v[0] * Rv[0] + v[1] * Rv[1], v };
}

const CASES = [
  [[2, 1], [1, 2]], [[4, 2], [2, 1]], [[9, -3], [-3, 5]], [[1, 0], [0, 4]],
  [[3, 0], [0, 3]], [[0.25, 0.1], [0.1, 0.09]], [[0, 0], [0, 0]], [[50, 49.9], [49.9, 50]],
];

test('eigendecomposition satisfies R q = lambda q, orthonormality, trace and determinant identities', () => {
  for (const R of CASES) {
    const e = eigenSymmetric2(R);
    assert.ok(e.lambda[0] >= e.lambda[1] - EPS, 'sorted descending');
    for (let i = 0; i < 2; i++) {
      const q = [e.Q[0][i], e.Q[1][i]];
      const Rq = matVec(R, q);
      close(Rq[0], e.lambda[i] * q[0], 1e-9); close(Rq[1], e.lambda[i] * q[1], 1e-9);
      // characteristic polynomial det(R - lambda I) = 0
      close((R[0][0] - e.lambda[i]) * (R[1][1] - e.lambda[i]) - R[0][1] * R[1][0], 0, 1e-8);
    }
    closeM(matMul(transpose(e.Q), e.Q), diag(1, 1));
    close(e.Q[0][0] * e.Q[1][1] - e.Q[0][1] * e.Q[1][0], 1, EPS, 'det Q = +1');
    assert.ok(e.Q[0][0] >= -EPS, 'sign convention Q[0][0] >= 0');
    closeM(matMul(matMul(e.Q, diag(...e.lambda)), transpose(e.Q)), R, 1e-9);
    close(e.lambda[0] + e.lambda[1], R[0][0] + R[1][1], 1e-9, 'trace');
    close(e.lambda[0] * e.lambda[1], R[0][0] * R[1][1] - R[0][1] ** 2, 1e-8, 'det');
  }
});

test('dominant eigenvalue agrees with independent power iteration', () => {
  for (const R of [[[2, 1], [1, 2]], [[9, -3], [-3, 5]], [[4, 2], [2, 1]], [[0.25, 0.1], [0.1, 0.09]]]) {
    const e = eigenSymmetric2(R), p = powerIteration(R);
    close(e.lambda[0], p.lambda, 1e-9);
    close(Math.abs(e.Q[0][0] * p.v[0] + e.Q[1][0] * p.v[1]), 1, 1e-8, '|<q1, v>| = 1');
  }
});

test('hand-worked examples: [[2,1],[1,2]] and rank-one [[4,2],[2,1]]', () => {
  const a = representation([[2, 1], [1, 2]]);
  close(a.lambda[0], 3); close(a.lambda[1], 1); assert.equal(a.rank, 2);
  closeM(a.Q, [[Math.SQRT1_2, -Math.SQRT1_2], [Math.SQRT1_2, Math.SQRT1_2]]);
  closeM(a.P, [[Math.sqrt(3) * Math.SQRT1_2, -Math.SQRT1_2], [Math.sqrt(3) * Math.SQRT1_2, Math.SQRT1_2]]);
  close(a.detP, Math.sqrt(3), EPS, '|det P| = sqrt(det R)');
  assert.equal(a.pIsOrthogonal, false);

  const b = representation([[4, 2], [2, 1]]);
  assert.equal(b.rank, 1); assert.equal(b.kind, 'singular');
  close(b.lambda[0], 5); assert.equal(b.lambda[1], 0);
  close(b.Q[0][0], 2 / Math.sqrt(5)); close(b.Q[1][0], 1 / Math.sqrt(5));
  assert.ok(Math.abs(b.detP) > 0.5, 'P is nonsingular even though R is singular');
});

test('representation reproduces R = P diag(I_r,0) P^T and P^{-1} R P^{-T} = diag(I_r,0)', () => {
  for (const R of CASES) {
    const rep = representation(R);
    const I = rep.zCovariance;
    closeM(matMul(matMul(rep.P, I), transpose(rep.P)), R, 1e-9);
    closeM(matMul(matMul(rep.Pinv, R), transpose(rep.Pinv)), I, 1e-9);
    closeM(matMul(rep.P, rep.Pinv), diag(1, 1), 1e-12);
    if (rep.rank === 2) close(Math.abs(rep.detP), Math.sqrt(R[0][0] * R[1][1] - R[0][1] ** 2), 1e-9);
  }
});

test('P is orthogonal only when the nonzero eigenvalues equal 1', () => {
  assert.equal(representation([[1, 0], [0, 1]]).pIsOrthogonal, true);
  assert.equal(representation([[1, 0], [0, 0]]).pIsOrthogonal, true);
  assert.equal(representation([[4, 0], [0, 1]]).pIsOrthogonal, false);
  // An orthogonal P would give P diag(I_r,0) P^T an eigenvalue of 1, contradicting lambda1 = 4.
});

test('degenerate cases: rho = +/-1, a zero standard deviation, the zero matrix, repeated eigenvalues', () => {
  for (const rho of [1, -1]) {
    const R = covarianceFromParams({ sigma1: 1.3, sigma2: 0.7, rho });
    const rep = representation(R);
    assert.equal(rep.rank, 1, `rho=${rho}`);
    close(rep.lambda[0], 1.3 ** 2 + 0.7 ** 2, 1e-9);
    close(rep.Q[1][0] / rep.Q[0][0], rho * 0.7 / 1.3, 1e-9, 'support line slope');
  }
  const zeroSd = representation(covarianceFromParams({ sigma1: 2, sigma2: 0, rho: 0.6 }));
  assert.equal(zeroSd.rank, 1); closeM(zeroSd.R, [[4, 0], [0, 0]]);
  const zero = representation([[0, 0], [0, 0]]);
  assert.equal(zero.rank, 0); closeM(zero.P, diag(1, 1)); closeM(zero.zCovariance, diag(0, 0));
  const iso = eigenSymmetric2([[3, 0], [0, 3]]);
  assert.equal(iso.repeated, true); closeM(iso.Q, diag(1, 1));
});

test('classification rejects non-symmetric, negative-variance and Cauchy-Schwarz-violating matrices', () => {
  assert.equal(classifyCovariance([[1, 0.2], [0.3, 1]]).kind, 'not-symmetric');
  const neg = classifyCovariance([[-1, 0], [0, 1]]);
  assert.equal(neg.kind, 'indefinite'); assert.match(neg.reason, /negative/);
  const cs = classifyCovariance([[1, 2], [2, 1]]);
  assert.equal(cs.kind, 'indefinite'); assert.match(cs.reason, /Cauchy-Schwarz/);
  assert.equal(classifyCovariance([[1, 0.5], [0.5, 1]]).kind, 'positive-definite');
  assert.throws(() => representation([[1, 2], [2, 1]]), RangeError);
  assert.throws(() => eigenSymmetric2([[1, NaN], [NaN, 1]]), RangeError);
  assert.throws(() => eigenSymmetric2([[1, 2, 3], [2, 1, 0]]), RangeError);
  assert.throws(() => covarianceFromParams({ sigma1: -1 }), RangeError);
  assert.throws(() => covarianceFromParams({ rho: 1.01 }), RangeError);
  assert.throws(() => covarianceFromParams({ rho: Infinity }), RangeError);
});

test('nearly singular input is not misreported: rho = 0.999999 stays full rank, round-off at rho = 1 does not', () => {
  assert.equal(representation(covarianceFromParams({ sigma1: 1, sigma2: 1, rho: 0.999999 })).rank, 2);
  assert.equal(representation(covarianceFromParams({ sigma1: 0.1, sigma2: 3, rho: 1 })).rank, 1);
});

test('density integrates to 1, matches independent product at rho = 0, and is null when singular', () => {
  const R = [[2, 0.9], [0.9, 1]], mu = [0.5, -1];
  const h = 0.04; let total = 0;
  for (let x = -9; x <= 10; x += h) for (let y = -10; y <= 8; y += h) total += gaussianDensity([x, y], mu, R) * h * h;
  close(total, 1, 2e-3, 'Riemann sum over a +/-6.5 sigma box');
  const phi = (x, s) => Math.exp(-x * x / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI));
  for (const [x, y] of [[0, 0], [1, -2], [-0.3, 0.8]]) close(gaussianDensity([x, y], [0, 0], diag(4, 0.25)), phi(x, 2) * phi(y, 0.5), 1e-14);
  assert.equal(gaussianDensity([0, 0], [0, 0], [[4, 2], [2, 1]]), null);
});

test('erf and coverage probabilities match reference values', () => {
  // Reference values of erf to 10 digits (standard tables).
  close(erf(0), 0, 1e-9); close(erf(0.5), 0.5204998778, 2e-7); close(erf(1), 0.8427007929, 2e-7); close(erf(-2), -0.9953222650, 2e-7);
  close(coverageProbability(1, 1), 0.6826894921, 2e-7);
  close(coverageProbability(2, 2), 1 - Math.exp(-2), 1e-15);
  assert.equal(coverageProbability(1.5, 0), 1);
  assert.throws(() => coverageProbability(-1, 2), RangeError);
});

test('contour: ellipse points satisfy the quadratic form; rank one gives a segment on the support line', () => {
  const R = [[2, 1], [1, 2]], rep = representation(R), mu = [1, -1], k = 1.7;
  const det = 3, Rinv = [[2 / det, -1 / det], [-1 / det, 2 / det]];
  for (const [x, y] of contour(mu, rep, k, 40)) {
    const u = [x - mu[0], y - mu[1]], q = matVec(Rinv, u);
    close(u[0] * q[0] + u[1] * q[1], k * k, 1e-9);
  }
  const seg = contour([0, 0], representation([[4, 2], [2, 1]]), 2, 40);
  for (const [x, y] of seg) close(x - 2 * y, 0, 1e-12, 'on line x1 = 2 x2');
  close(Math.max(...seg.map(p => Math.hypot(...p))), 2 * Math.sqrt(5), 1e-9, 'half-length k sqrt(lambda1)');
});

test('seeded sampling is reproducible and matches R within justified tolerances', () => {
  const R = [[2, 0.9], [0.9, 1]], rep = representation(R), mu = [0.5, -1], n = 20000;
  const a = sampleRepresentation(mu, rep, n, 7), b = sampleRepresentation(mu, rep, n, 7);
  assert.deepEqual(a.slice(0, 5), b.slice(0, 5));
  const s = sampleCovariance(a.map(p => p.x));
  // Std. error of a sample (co)variance is at most about sqrt(2/n) * max variance ~ 0.02 here; allow 5 SE.
  closeM(s.cov, R, 0.1);
  close(s.mean[0], mu[0], 0.05); close(s.mean[1], mu[1], 0.05);
  const z = sampleCovariance(a.map(p => p.z));
  closeM(z.cov, diag(1, 1), 0.05);
  // Coverage: binomial standard error sqrt(p(1-p)/n) ~ 0.0034; allow 4 SE.
  for (const k of [1, 2]) close(empiricalCoverage(a, rep, k), coverageProbability(k, 2), 4 * Math.sqrt(0.25 / n));
});

test('singular sampling stays exactly on the support line and the deterministic coordinate is constant', () => {
  const rep = representation([[4, 2], [2, 1]]);
  const s = sampleRepresentation([1, 1], rep, 3000, 99);
  for (const p of s) { close((p.x[0] - 1) - 2 * (p.x[1] - 1), 0, 1e-9); close(p.z[1], 0, 1e-12); }
  close(empiricalCoverage(s, rep, 1), coverageProbability(1, 1), 4 * Math.sqrt(0.25 / 3000));
  assert.equal(sampleCovariance([[1, 2]]), null);
  assert.throws(() => sampleRepresentation([0, 0], rep, 0, 1), RangeError);
  assert.throws(() => sampleRepresentation([0, 0], rep, 10, -1), RangeError);
});

test('derivation steps carry live numbers and the correct density branch', () => {
  const full = derivationSteps([[2, 1], [1, 2]]);
  assert.equal(full.length, 7);
  assert.match(full[1].formula, /λ1 = 3\.000,\s+λ2 = 1\.000/);
  assert.match(full[2].formula, /r = 2/);
  assert.match(full[6].formula, /√det R = 1\.732/);
  const sing = derivationSteps([[4, 2], [2, 1]]);
  assert.match(sing[2].formula, /r = 1/);
  assert.match(sing[6].formula, /No density/);
  assert.match(sing[3].detail, /not orthogonal/);
});

test('practice problems are deterministic, valid covariances, and include singular cases', () => {
  assert.deepEqual(practiceProblem(5), practiceProblem(5));
  let singular = 0, full = 0;
  for (let seed = 0; seed < 300; seed++) {
    const p = practiceProblem(seed), [[a, b], [b2, c]] = p.R;
    assert.equal(b, b2); assert.ok(Number.isInteger(a) && Number.isInteger(b) && Number.isInteger(c));
    assert.ok(b * b <= a * c, 'Cauchy-Schwarz');
    assert.equal(p.answers.det, a * c - b * b);
    close(p.answers.lambda1 + p.answers.lambda2, a + c, 1e-9);
    assert.equal(p.answers.hasDensity, p.answers.det > 0);
    if (p.answers.rank === 2) full++; else singular++;
  }
  assert.ok(singular >= 20 && full >= 150, `singular=${singular} full=${full}`);
});

test('answer checking uses the stated tolerance and rejects blanks', () => {
  assert.equal(checkNumeric(3, '3.004').ok, true);
  assert.equal(checkNumeric(3, '3.05').ok, false);
  assert.equal(checkNumeric(200, 200.9).ok, true);
  assert.equal(checkNumeric(0, '').ok, false);
  assert.equal(checkNumeric(0, 'abc').ok, false);
});
