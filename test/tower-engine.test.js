import test from 'node:test';
import assert from 'node:assert/strict';
import { SPACES, space, randomSpace, condExp, expect, maxDiff, tower, MAPS, equivalent, LFUNS, pullOut, projections, practiceProblem } from '../site/visualizations/tower-engine.js';

const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);

test('conditional expectation by block averaging: a hand-computed case and the defining property on every space', () => {
  const E = condExp([0.1, 0.3, 0.2, 0.4], [1, 5, 2, 7], ['a', 'a', 'b', 'b']);
  close(E[0], 4, 1e-15); close(E[1], 4, 1e-15); close(E[2], 16 / 3, 1e-14);
  for (const key of Object.keys(SPACES)) for (const seed of [1, 2, 3]) {
    const S = space(key, seed), EY = condExp(S.p, S.X, S.Y);
    for (const y of new Set(S.Y)) { const ind = S.Y.map(v => (v === y ? 1 : 0)); close(expect(S.p, ind.map((i, k) => i * S.X[k])), expect(S.p, ind.map((i, k) => i * EY[k])), 1e-12, `${key} y=${y}`); }
    close(S.p.reduce((a, b) => a + b, 0), 1, 1e-12);
  }
});

test('both tower identities hold exactly on random finite spaces (fixed seed)', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const T = tower(randomSpace(seed));
    assert.ok(T.errYZ < 1e-12 && T.errZY < 1e-12, `seed ${seed}: ${T.errYZ} ${T.errZY}`);
  }
  for (const key of ['grid', 'weighted']) { const T = tower(space(key)); assert.ok(T.errYZ < 1e-12 && T.errZY < 1e-12, key); }
});

test('with a second variable that is not a function of Y, E[E[X|Y]|W] differs from E[X|W] on the presets', () => {
  for (const key of ['grid', 'weighted']) {
    const S = space(key), T = tower(S, 'other'); assert.ok(T.errYZ > 0.1, `${key} ${T.errYZ}`);
    assert.ok([...new Set(S.Y)].some(y => new Set(S.W.filter((_, k) => S.Y[k] === y)).size > 1), `${key}: W must not be a function of Y`);
  }
  let differs = 0; for (let seed = 1; seed <= 100; seed++) if (tower(randomSpace(seed), 'other').errYZ > 1e-9) differs++;
  assert.ok(differs > 80, `${differs}`);
});

test('equivalent observations: one-to-one maps give equal random variables while the functions a and b differ', () => {
  for (const key of Object.keys(SPACES)) for (const m of ['cube', 'exp']) {
    const Q = equivalent(space(key, 5), m); assert.ok(Q.oneToOne); assert.ok(Q.err < 1e-12, `${key} ${m}`);
    assert.notDeepEqual(Q.ys, Q.zs); Q.ys.forEach((y, i) => close(Q.b[Q.zs.indexOf(MAPS[m].g(y))], Q.a[i], 1e-12));
  }
  for (const key of ['grid', 'weighted']) { const Q = equivalent(space(key), 'square'); assert.ok(!Q.oneToOne); assert.ok(Q.err > 0.1, `${key} ${Q.err}`); }
});

test('condition on (Y, Z) first: E[l̃(Z)X | Y] = E[l̃(Z)E[X | Y, Z] | Y] for every y and l̃, while the shortcut generally differs', () => {
  for (const key of Object.keys(SPACES)) for (const seed of [1, 9, 23]) for (const l of Object.keys(LFUNS)) {
    const P = pullOut(space(key, seed), l); assert.ok(P.err < 1e-12, `${key} ${l}`); assert.ok(P.special < 1e-12);
    P.rows.forEach(r => close(r.left, r.right, 1e-12)); close(P.warm.direct, P.warm.viaY, 1e-12);
  }
  for (const key of ['grid', 'weighted']) for (const l of Object.keys(LFUNS)) assert.ok(pullOut(space(key), l).wrongGap > 0.05, `${key} ${l}`);
  // Independent check on the grid: Y = i + 1, Z = j + 1 uniform and independent, X = i² − j + ij/2, so for l̃(z) = z,
  // E[ZX | Y = i + 1] = Σ_j (j + 1)(i² − j + ij/2)/4.
  const P = pullOut(space('grid'), 'z');
  for (let i = 0; i < 4; i++) close(P.rows[i].left, [0, 1, 2, 3].reduce((a, j) => a + ((j + 1) * (i * i - j + (i * j) / 2)) / 4, 0), 1e-12);
});

test('the projection analogy: two steps equal one for a line in the plane, not for a tilted line', () => {
  for (const x of [[1, 2, 3], [-1.5, 0.4, 2], [0.3, -2, -1]]) for (const phi of [0, 0.7, 2.5]) {
    const P = projections(x, phi, 0); assert.ok(P.err < 1e-14); P.reversed.forEach((v, k) => close(v, P.direct[k], 1e-14));
    assert.ok(projections(x, phi, 0.6).err > 1e-3 || Math.abs(x[2]) < 1e-9);
  }
});

test('practice answers are checked independently', () => {
  for (let s = 1; s < 200; s++) {
    const P = practiceProblem(s), p = new Array(8).fill(1 / 8);
    assert.equal(P.X.length, 8); assert.equal(P.Y.length, 8); for (let k = 1; k < 8; k++) assert.ok(P.Y[k] >= P.Y[k - 1]);
    const E = condExp(p, P.X, P.Y), C = condExp(p, P.X, P.Y.map(y => (y <= 2 ? 0 : 1)));
    close(P.answers.a1, E[P.Y.indexOf(1)], 1e-12); close(P.answers.a2, E[P.Y.indexOf(2)], 1e-12); close(P.answers.c, C[P.Y.indexOf(1)], 1e-12);
    close(condExp(p, E, P.Y.map(y => (y <= 2 ? 0 : 1)))[P.Y.indexOf(1)], P.answers.c, 1e-12);
  }
});
