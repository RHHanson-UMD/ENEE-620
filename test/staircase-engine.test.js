import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_N, lgamma, PRESETS, law, staircase, staircaseExpectation, curve, SIGNED, signedLaw, signedExpectation, formulaMean, practiceProblem,
} from '../site/visualizations/staircase-engine.js';

const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);
const OMEGA = Array.from({ length: 20000 }, (_, i) => (i + 0.5) / 20000);

test('X_n ≤ X_{n+1} ≤ X pointwise on a dense ω grid, for every preset', () => {
  for (const key of Object.keys(PRESETS)) {
    const L = law(key);
    for (const w of OMEGA) {
      const x = L.quantile(w);
      for (let n = 0; n < MAX_N; n++) { const a = staircase(x, n), b = staircase(x, n + 1); assert.ok(a <= b && b <= x + 1e-12, `${key} ω=${w} n=${n}: ${a}, ${b}, ${x}`); }
    }
  }
});

test('the quantile map has the stated law: P(X(ω) < x) = F(x) on a grid', () => {
  for (const key of Object.keys(PRESETS)) {
    const L = law(key), xs = OMEGA.map(L.quantile);
    for (const x of [0.3, 0.5, 0.9, 1.3, 1.7, 2.75, 3.5, 8]) close(xs.filter(v => v < x).length / xs.length, L.F(x), 2e-4, `${key} x=${x}`);
  }
});

test('E[X_n] from the F-only formula equals a direct quadrature of the staircase over ω', () => {
  for (const key of Object.keys(PRESETS)) for (const n of [0, 1, 2, 4, 6]) {
    const L = law(key), direct = OMEGA.reduce((s, w) => s + staircase(L.quantile(w), n), 0) / OMEGA.length;
    close(staircaseExpectation(L.F, n).value, direct, 3e-3 * Math.max(1, direct), `${key} n=${n}`);
  }
});

test('E[X_n] is nondecreasing in n and tends to E[X] for every finite-mean preset (within 4e−3 at n = 9)', () => {
  for (const key of ['mixed', 'weibull', 'uniform', 'discrete']) {
    const L = law(key), c = curve(L.F);
    for (let n = 1; n <= MAX_N; n++) assert.ok(c[n].value >= c[n - 1].value - 1e-12, `${key} n=${n}`);
    close(c[MAX_N].value, L.mean, 4e-3, key); assert.ok(c[MAX_N].value <= L.mean + 1e-12);
  }
});

test('the infinite-mean preset gives E[X_n] growing without bound', () => {
  const c = curve(law('heavy').F);
  for (let n = 1; n <= MAX_N; n++) assert.ok(c[n].value > c[n - 1].value);
  // for a Pareto tail with index 0.8 the increments grow roughly like 2^{0.2n}
  assert.ok(c[MAX_N].value > 2 * c[3].value && c[MAX_N].value - c[MAX_N - 1].value > c[4].value - c[3].value, JSON.stringify(c));
  assert.equal(law('heavy').mean, Infinity);
});

test('the count of distinct values is ≤ 2^{2n} + 1, and exact for the discrete preset', () => {
  for (const key of Object.keys(PRESETS)) for (let n = 0; n <= 6; n++) { const S = staircaseExpectation(law(key).F, n); assert.ok(S.distinctValues <= 4 ** n + 1, `${key} n=${n}`); assert.equal(S.bound, 4 ** n + 1); }
  // three atoms at 0.4, 1.3, 2.75: n = 0 → {0, 1}; n = 1 → {0, 1, 2}; n = 3 → three separate levels
  assert.deepEqual([0, 1, 3].map(n => staircaseExpectation(law('discrete').F, n).distinctValues), [2, 3, 3]);
});

test('discrete and continuous: the limit equals Σ x p(x) and ∫ x f(x) dx', () => {
  for (const key of ['mixed', 'weibull', 'uniform', 'discrete']) {
    const L = law(key), M = formulaMean(L);
    close(M.total, L.mean, 1e-6, key); close(staircaseExpectation(L.F, MAX_N).value, M.total, 4e-3, key);
  }
  const D = formulaMean(law('discrete')); close(D.atomPart, 0.5 * 0.4 + 0.3 * 1.3 + 0.2 * 2.75, 1e-15); assert.equal(D.densityPart, 0);
  const W = formulaMean(law('mixed')); close(W.atomPart, 0.125, 1e-15); close(W.densityPart, 0.75 * 2, 1e-9);
  assert.equal(formulaMean(law('heavy')).total, Infinity);
});

test('log Γ matches known values, so the Weibull mean is right', () => {
  close(lgamma(1), 0, 1e-14); close(lgamma(0.5), Math.log(Math.sqrt(Math.PI)), 1e-14); close(lgamma(6), Math.log(120), 1e-13); close(lgamma(5 / 3), Math.log(0.9027452929509336), 1e-13);
});

test('signed laws: the X⁺ and X⁻ staircases, E[X] = E[X⁺] − E[X⁻], and "undefined" when both parts are infinite', () => {
  const S = signedLaw('finite'), p = staircaseExpectation(S.Fplus, MAX_N).value, m = staircaseExpectation(S.Fminus, MAX_N).value;
  close(p, 2 / 3, 4e-3); close(m, 1 / 6, 4e-3); close(signedExpectation(S.plusMean, S.minusMean).value, 0.5, 1e-15);
  // X⁺ and X⁻ laws are consistent with the signed law on a grid of x
  for (const key of Object.keys(SIGNED)) {
    const L = signedLaw(key), xs = OMEGA.map(L.quantile);
    for (const x of [0.25, 0.8, 1.5, 4]) {
      close(xs.filter(v => Math.max(v, 0) < x).length / xs.length, L.Fplus(x), 3e-4, `${key} X⁺ x=${x}`);
      close(xs.filter(v => Math.max(-v, 0) < x).length / xs.length, L.Fminus(x), 3e-4, `${key} X⁻ x=${x}`);
    }
  }
  const mi = signedLaw('minusInfinite'), E1 = signedExpectation(mi.plusMean, mi.minusMean);
  close(mi.plusMean, 0.25, 1e-15); assert.equal(mi.minusMean, Infinity); assert.equal(E1.defined, true); assert.equal(E1.text, '−∞');
  const un = signedLaw('undefined'), E2 = signedExpectation(un.plusMean, un.minusMean);
  assert.equal(E2.defined, false); assert.match(E2.text, /^undefined/);
  const cu = curve(un.Fplus), cm = curve(un.Fminus);
  assert.ok(cu[MAX_N].value > 2 * cu[3].value && cm[MAX_N].value > 2 * cm[3].value);
});

test('practice answers are checked independently', () => {
  const stair = (x, n) => Math.min(Math.floor(x * 2 ** n) / 2 ** n, 2 ** n);
  for (let s = 1; s < 200; s++) {
    const P = practiceProblem(s);
    assert.equal(P.atoms.length, 3); close(P.atoms.reduce((t, a) => t + a.p, 0), 1, 1e-12);
    close(P.answers.e1, P.atoms.reduce((t, a) => t + stair(a.x, 1) * a.p, 0), 1e-12);
    close(P.answers.e2, P.atoms.reduce((t, a) => t + stair(a.x, 2) * a.p, 0), 1e-12);
    // the same values from the F-only formula
    const F = x => P.atoms.reduce((t, a) => t + (a.x < x ? a.p : 0), 0);
    close(staircaseExpectation(F, 1).value, P.answers.e1, 1e-12); close(staircaseExpectation(F, 2).value, P.answers.e2, 1e-12);
  }
});

test('validation', () => {
  assert.throws(() => staircaseExpectation(x => x, MAX_N + 1), RangeError); assert.throws(() => law('nope'), RangeError); assert.throws(() => signedLaw('nope'), RangeError);
  assert.equal(staircase(5, 2), 4); assert.equal(staircase(1.3, 1), 1); assert.equal(staircase(0.74, 2), 0.5);
});
