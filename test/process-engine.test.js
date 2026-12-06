import test from 'node:test';
import assert from 'node:assert/strict';
import { T_MAX, Phi, PROCESSES, process, family, fdd, STEPS, walkMatrix, walkCovExact, walkSamples, sampleCov, ALWAYS, always, practiceProblem } from '../site/visualizations/process-engine.js';

const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);

test('Φ reference values', () => {
  close(Phi(0), 0.5, 1e-15); close(Phi(1), 0.8413447460685429, 1e-14); close(Phi(-2), 0.022750131948179195, 1e-15); close(Phi(3.5), 0.9997673709209645, 1e-14); close(Phi(-6), 9.865876450376946e-10, 1e-22);
});

test('a family is a function of (ω, t): the same seed and path index give the same path', () => {
  for (const key of Object.keys(PROCESSES)) {
    const A = family(key, 9, 5), B = family(key, 9, 5), C = family(key, 10, 5);
    assert.deepEqual(A, B); assert.notDeepEqual(A, C); assert.equal(A[0].length, T_MAX);
  }
  for (const x of family('telegraph', 3, 20).flat()) assert.ok(x === 1 || x === -1);
});

test('marginalizing F⁽ᵏ⁺¹⁾ (last argument to +∞) reproduces F⁽ᵏ⁾', () => {
  const pts = [[0.3], [-0.4, 0.9], [0.5, 0.1, 1.2], [1.5, -0.2, 0.7]];
  for (const key of Object.keys(PROCESSES)) for (const a of pts) {
    if (key === 'telegraph' && a.length > 3) continue;
    close(fdd(key, [...a, Infinity]), fdd(key, a), key === 'ar1' ? 2e-6 : 1e-15, `${key} ${a}`);
  }
  close(fdd('ar1', [0.4]), Phi(0.4), 1e-15);
});

test('finite-dimensional CDFs agree with seeded Monte Carlo (200 000 paths, tolerance 0.006)', () => {
  const cases = { iid: [[0.5, 1.2], [0, 0.4, 1.5]], ar1: [[0.3, -0.2], [0.5, 0.8, 0.1]], telegraph: [[0, 2], [2, 0, 2]] };
  for (const [key, list] of Object.entries(cases)) {
    const paths = family(key, 21, 200000, 3);
    for (const a of list) { const mc = paths.filter(p => a.every((ai, t) => p[t] < ai)).length / paths.length; close(fdd(key, a), mc, 0.006, `${key} ${a}`); }
  }
});

test('the CDF convention is left-continuous: the telegraph F⁽¹⁾ jumps after ±1', () => {
  assert.equal(fdd('telegraph', [-1]), 0); assert.equal(fdd('telegraph', [-0.999]), 0.5); assert.equal(fdd('telegraph', [1]), 0.5); assert.equal(fdd('telegraph', [1.001]), 1);
});

test('the random walk: the sample covariance of AZ matches AAᵀ scaled by the step variance (fixed seed)', () => {
  assert.deepEqual(walkMatrix(3), [[1, 0, 0], [1, 1, 0], [1, 1, 1]]);
  for (const key of Object.keys(STEPS)) {
    const n = 6, exact = walkCovExact(key, n), est = sampleCov(walkSamples(key, n, 60000, 5));
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { close(exact[i][j], STEPS[key].variance * Math.min(i + 1, j + 1), 1e-12); close(est[i][j], exact[i][j], 0.03 * (1 + exact[i][j]), `${key} ${i},${j}`); }
  }
});

test('P(first N coordinates ≥ 0) is non-increasing in N and matches the exact product; the limit is the sequential-continuity limit', () => {
  for (const key of Object.keys(ALWAYS)) {
    const { curve, limit } = always(key, 40);
    for (let i = 1; i < curve.length; i++) assert.ok(curve[i] <= curve[i - 1] + 1e-15, key);
    assert.ok(curve[39] >= limit - 1e-15, key);
  }
  always('iid', 10).curve.forEach((v, i) => close(v, (2 / 3) ** (i + 1), 1e-15));
  const d = always('drift', 10); let p = 1; d.curve.forEach((v, i) => { p *= 1 - Phi(-(1 + (i + 1) / 2)); close(v, p, 1e-14); });
  assert.ok(d.limit > 0.6 && d.limit < d.curve[9], `drift limit ${d.limit}`);
  // Monte Carlo for the telegraph signal
  const paths = family('telegraph', 4, 100000, 6), mc = paths.filter(q => q.every(x => x >= 0)).length / paths.length;
  close(mc, always('telegraph', 6).curve[5], 0.006);
});

test('practice answers are checked independently', () => {
  for (let s = 1; s < 200; s++) {
    const P = practiceProblem(s); assert.ok(P.j > P.i);
    const C = walkCovExact('coin', Math.max(P.j, P.n)).map(r => r.map(x => x * P.v));
    close(P.answers.cov, C[P.i - 1][P.j - 1], 1e-12); close(P.answers.varn, C[P.n - 1][P.n - 1], 1e-12);
    let p = 1; for (let k = 0; k < P.N; k++) p *= P.q; close(P.answers.allpos, p, 1e-15);
  }
  assert.throws(() => process('nope'), RangeError);
});
