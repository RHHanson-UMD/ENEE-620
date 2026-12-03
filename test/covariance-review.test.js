// Regression tests for the post-merge mathematical review of the covariance lesson (PR #32):
// numerical versus mathematical rank, reconstruction below the tolerance, sample-covariance
// singularity, erf as a numerical evaluation, and the whitening qualification.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classifyCovariance, representation, gaussianDensity, sampleCovariance, erf, ERF_MAX_ERROR, coverageProbability } from '../site/visualizations/covariance-engine.js';
import { createNormal } from '../site/visualizations/prng.js';

const html = readFileSync(new URL('../site/visualizations/covariance-eigenbasis.html', import.meta.url), 'utf8');

test('a strictly positive eigenvalue below the tolerance is flagged, not silently presented as zero', () => {
  const R = [[1, 0], [0, 1e-12]];
  const c = classifyCovariance(R);
  assert.equal(c.numericalRank, 1);
  assert.equal(c.belowTolerance, true);
  assert.equal(c.lambdaComputed[1], 1e-12, 'the computed eigenvalue is kept unchanged');
  assert.equal(c.lambda[1], 0, 'the rank decision zeroes it');
  assert.match(c.reason, /numerically singular/);
  assert.match(c.reason, /mathematically positive definite/);
  // A genuinely singular R with exact zero is not flagged.
  const s = classifyCovariance([[1, 1], [1, 1]]);
  assert.equal(s.numericalRank, 1); assert.equal(s.belowTolerance, false);
  // Just above the tolerance the matrix is full rank with an ordinary density.
  const f = classifyCovariance([[1, 0], [0, 1e-9]]);
  assert.equal(f.numericalRank, 2); assert.equal(f.belowTolerance, false);
  assert.ok(gaussianDensity([0, 0], [0, 0], [[1, 0], [0, 1e-9]]) > 1e3);
});

test('reconstruction P diag(I_r, 0) Pᵀ differs from R by exactly the dropped eigenvalue', () => {
  const below = representation([[1, 0], [0, 1e-12]]);
  assert.ok(Math.abs(below.reconstructionError - 1e-12) < 1e-20, `${below.reconstructionError}`);
  assert.ok(below.reconstructionError <= below.tolerance);
  for (const R of [[[4, 1.2], [1.2, 1]], [[1, 1], [1, 1]], [[2, -2], [-2, 2]], [[0, 0], [0, 0]]]) {
    assert.ok(representation(R).reconstructionError < 1e-12, `R = ${JSON.stringify(R)}`);
  }
});

test('a sample covariance can be singular for a full-rank R (n = 2), and is not for generic n ≥ 3', () => {
  const z = createNormal(31);
  const draw = () => { const a = z(), b = z(); return [2 * a, 0.6 * a + 0.8 * b]; }; // R = [[4, 1.2], [1.2, 1]], full rank
  const det = C => C[0][0] * C[1][1] - C[0][1] * C[1][0];
  const two = sampleCovariance([draw(), draw()]).cov;
  assert.ok(Math.abs(det(two)) <= 1e-12 * Math.max(1, two[0][0] * two[1][1]), `n = 2 determinant ${det(two)}`);
  const three = sampleCovariance([draw(), draw(), draw()]).cov;
  assert.ok(Math.abs(det(three)) > 1e-6, 'three generic draws give an invertible sample covariance');
  assert.doesNotMatch(html, /never exactly singular/);
});

test('erf is a numerical approximation within its stated bound; coverage is labelled accordingly', () => {
  // Reference values of erf to 16 digits (independent of the approximation).
  const ref = [[0.1, 0.1124629160182849], [0.5, 0.5204998778130465], [1, 0.8427007929497149], [Math.SQRT2, 0.9544997361036416], [2, 0.9953222650189527], [3, 0.9999779095030014]];
  for (const [x, v] of ref) assert.ok(Math.abs(erf(x) - v) <= ERF_MAX_ERROR, `erf(${x})`);
  assert.ok(Math.abs(coverageProbability(2, 1) - 0.9544997361036416) <= ERF_MAX_ERROR);
  assert.equal(coverageProbability(2, 2), 1 - Math.exp(-2));
  assert.match(html, /numerical erf/);
  assert.doesNotMatch(html, /computed exactly by the engine/);
  assert.doesNotMatch(html, /The theoretical probability is exact;/);
});

test('whitening and rank wording are qualified for singular covariances', () => {
  assert.match(html, /when R is nonsingular, applying P⁻¹/);
  assert.match(html, /When R is singular, only r components are unit-variance noise/);
  assert.match(html, /Numerical rank r/);
  assert.match(html, /<em>numerical<\/em> rank/);
});

test('rank, symmetry and tolerance decisions are invariant under rescaling R', () => {
  const base = [[4, 1.2], [1.2, 1]], near = [[1, 0], [0, 1e-12]], exact = [[1, 1], [1, 1]];
  for (const c of [1e-12, 1e-6, 1, 1e6]) {
    const sc = R => R.map(row => row.map(v => c * v));
    assert.equal(classifyCovariance(sc(base)).rank, 2, `full rank at scale ${c}`);
    const n = classifyCovariance(sc(near));
    assert.equal(n.rank, 1, `near-singular at scale ${c}`); assert.equal(n.belowTolerance, true);
    assert.equal(classifyCovariance(sc(exact)).rank, 1, `exactly singular at scale ${c}`);
    assert.equal(classifyCovariance([[c, 1e-3 * c], [0, c]]).kind, 'not-symmetric', `asymmetry at scale ${c}`);
  }
  const zero = classifyCovariance([[0, 0], [0, 0]]);
  assert.equal(zero.rank, 0); assert.equal(zero.belowTolerance, false);
  assert.doesNotMatch(html, /max\(1, λ₁\)/);
});
