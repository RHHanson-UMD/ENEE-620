import test from 'node:test';
import assert from 'node:assert/strict';
import { Phi, TABLE, MODELS, samples, expectY, planeQuadrature, binned, VERSIONS, changedSet, version, VECTOR, vectorSamples, vectorMean, vectorCorr, practiceProblem } from '../site/visualizations/condexp-engine.js';

const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);
const N = 60000, SEED = 620;

test('h(y) by exact sums and quadrature: the table, the plane density and the wave model', () => {
  close(MODELS.table.h(0), 4 / 6, 1e-15); close(MODELS.table.h(1), 12 / 8, 1e-15); close(MODELS.table.h(2), 24 / 10, 1e-15);
  assert.equal(TABLE.counts.flat().reduce((a, b) => a + b, 0), TABLE.total);
  for (const y of [0, 0.1, 0.37, 0.8, 1]) close(MODELS.plane.h(y), planeQuadrature(y), 1e-12, `plane ${y}`);
  close(expectY('plane', () => 1), 1, 1e-12); close(expectY('wave', () => 1), 1, 1e-12);
  close(MODELS.wave.tail(0.4, 0.5), 1 - Phi((0.4 - 1.2) / 0.3), 1e-15);
});

test('h(y) matches a binned Monte Carlo estimate (fixed seed, within 4 standard errors per bin)', () => {
  for (const key of Object.keys(MODELS)) {
    const xs = samples(key, N, SEED), B = binned(key, xs), sd = key === 'wave' ? 0.3 : key === 'plane' ? 0.3 : 1;
    for (const b of B) assert.ok(Math.abs(b.xbar - b.hbar) <= 4 * sd / Math.sqrt(b.n) + 0.01, `${key} y=${b.y.toFixed(2)}: ${b.xbar} vs ${b.hbar} (n=${b.n})`);
  }
});

test('E[h(Y)] = E[X], exactly and on samples', () => {
  for (const [key, M] of Object.entries(MODELS)) {
    close(expectY(key, M.h), M.EX, 1e-10, key);
    const xs = samples(key, N, SEED + 1), mx = xs.reduce((a, [x]) => a + x, 0) / N, mh = xs.reduce((a, [, y]) => a + M.h(y), 0) / N;
    close(mx, M.EX, 0.02, `${key} sample E[X]`); close(mh, M.EX, 0.02, `${key} sample E[h(Y)]`);
  }
});

test('conditional probability as an expectation: E[P(X > t | Y)] = P(X > t)', () => {
  for (const key of Object.keys(MODELS)) for (const t of [-0.5, 0.3, 1.5]) {
    const xs = samples(key, N, SEED + 2), emp = xs.filter(([x]) => x > t).length / N;
    close(expectY(key, y => MODELS[key].tail(t, y)), emp, 0.01, `${key} t=${t}`);
  }
});

test('essential uniqueness: a change on a P = 0 set leaves h(Y) unchanged on every sample; a change on a set of positive probability does not', () => {
  for (const key of Object.keys(MODELS)) {
    const xs = samples(key, 20000, SEED + 3), M = MODELS[key], V0 = version(key, 'null'), V1 = version(key, 'positive');
    assert.equal(changedSet(key, 'null').prob, 0); assert.ok(xs.every(([, y]) => V0.h(y) === M.h(y)), key);
    close(V0.mean, M.EX, 0, `${key} null version mean`);
    const p = changedSet(key, 'positive').prob; assert.ok(p > 0.01, `${key} ${p}`);
    const gap = xs.reduce((a, [, y]) => a + V1.h(y) - M.h(y), 0) / xs.length; close(gap, 2 * p, 0.01, key); close(V1.mean - M.EX, 2 * p, 1e-15); assert.ok(xs.some(([, y]) => V1.h(y) !== M.h(y)));
    if (!M.discrete) close(p, expectY(key, y => (y >= 0.4 && y <= 0.45 ? 1 : 0)), 1e-3, `${key} interval probability`);
  }
  assert.deepEqual(Object.keys(VERSIONS), ['same', 'null', 'positive']);
});

test('vector X: the two conditional models give the same E[X | Y = y] but different joint laws', () => {
  for (const y of [-0.8, 0, 0.55]) {
    const A = vectorSamples('indep', y, 40000, 1), B = vectorSamples('mirror', y, 40000, 2), mean = s => [0, 1].map(i => s.reduce((a, v) => a + v[i], 0) / s.length);
    assert.deepEqual(vectorMean('indep', y), vectorMean('mirror', y));
    for (const s of [A, B]) mean(s).forEach(m => close(m, y, 0.03));
    const corr = s => { const m = mean(s); let c = 0, v1 = 0, v2 = 0; for (const [a, b] of s) { c += (a - m[0]) * (b - m[1]); v1 += (a - m[0]) ** 2; v2 += (b - m[1]) ** 2; } return c / Math.sqrt(v1 * v2); };
    close(corr(A), vectorCorr('indep'), 0.03); close(corr(B), vectorCorr('mirror'), 1e-9);
    for (const s of [A, B]) { const v = s.reduce((a, [, b]) => a + (b - y) ** 2, 0) / s.length; close(v, 1, 0.04); }
  }
  assert.deepEqual(Object.keys(VECTOR), ['indep', 'mirror']);
});

test('practice answers are checked independently', () => {
  for (let s = 1; s < 200; s++) {
    const P = practiceProblem(s), tot = P.rows.flat().reduce((a, b) => a + b, 0); assert.equal(tot, 12);
    for (const [i, k] of [[0, 'h0'], [1, 'h1']]) { const r = P.rows[i]; close(P.answers[k], (r[1] + 2 * r[2]) / (r[0] + r[1] + r[2]), 1e-15); }
    close(P.answers.p, 1 - P.rows[1][0] / P.rows[1].reduce((a, b) => a + b, 0), 1e-15);
  }
});
