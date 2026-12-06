import test from 'node:test';
import assert from 'node:assert/strict';
import { HORIZON, SEQUENCES, EPS_KEYS, ENVELOPE_KEYS, values, envelopes, epsN, setEnd, inSet, setFraction, inLimsup, inLiminf, indicatorLimits, CAUCHY, cauchyValues, cauchySup, cauchyN, tailSum, qmGap, qmSup, qmPaths, practiceProblem } from '../site/visualizations/sequences-engine.js';

const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);

test('lim inf ≤ lim sup for every preset, and the envelopes are monotone and bracket the sequence', () => {
  for (const [key, S] of Object.entries(SEQUENCES)) {
    assert.ok(S.liminf <= S.limsup, key);
    const n = 300, x = values(key, n), { sup, inf } = envelopes(key, n);
    for (let i = 0; i < n; i++) { assert.ok(inf[i] <= x[i] && x[i] <= sup[i], `${key} ${i}`); if (i) { assert.ok(sup[i] <= sup[i - 1], `${key} sup`); assert.ok(inf[i] >= inf[i - 1], `${key} inf`); } }
    if (Number.isFinite(S.limsup)) close(sup[n - 1], S.limsup, 0.2, `${key} sup → lim sup`); else assert.equal(sup[0], Infinity);
    if (Number.isFinite(S.liminf)) close(inf[n - 1], S.liminf, 0.2, `${key} inf → lim inf`); else if (S.liminf === -Infinity) assert.equal(inf[0], -Infinity);
  }
  // the envelopes meet exactly when the limit exists
  const d = envelopes('decay', 20000); close(d.sup.at(-1) - d.inf.at(-1), 0, 0.05);
  const c = envelopes('clusters', 20000); close(c.sup.at(-1), 1.5, 1e-3); close(c.inf.at(-1), -0.5, 1e-3);
  const w = envelopes('drift', 300); assert.ok(w.sup.every(v => v > 0.99999) && w.inf.every(v => v < -0.99999));
  for (const k of EPS_KEYS) assert.ok(SEQUENCES[k]); for (const k of ENVELOPE_KEYS) assert.ok(SEQUENCES[k]);
});

test('monotone sequences: bounded ones converge to their sup or inf; ln n is unbounded', () => {
  const up = values('rise', 5000), down = values('fall', 5000), lg = values('log', 5000);
  for (let i = 1; i < 5000; i++) { assert.ok(up[i] > up[i - 1] && down[i] < down[i - 1] && lg[i] > lg[i - 1]); }
  assert.ok(up.every(v => v < 3) && down.every(v => v > 1)); assert.equal(SEQUENCES.log.limit, undefined); assert.ok(lg.at(-1) > 8);
});

test('N(ε) satisfies the definition on a long tail, and N(ε) − 1 does not', () => {
  for (const key of ['decay', 'rise', 'fall']) for (const eps of [1, 0.3, 0.1, 0.05, 0.03]) {
    const S = SEQUENCES[key], N = epsN(key, eps);
    for (let n = N; n < N + 50000; n++) assert.ok(Math.abs(S.x(n) - S.limit) < eps, `${key} ε=${eps} n=${n}`);
    if (N > 1) assert.ok(!(Math.abs(S.x(N - 1) - S.limit) < eps)); assert.ok(N < HORIZON / 10);
  }
  // closed forms: 3/√n < ε ⇔ n > 9/ε², and 4/(n+1) < ε ⇔ n > 4/ε − 1 (checked away from the boundary)
  assert.equal(epsN('decay', 0.07), Math.floor(9 / 0.0049) + 1); assert.equal(epsN('rise', 0.3), Math.floor(4 / 0.3 - 1) + 1);
  assert.equal(epsN('log', 0.1), null); assert.equal(epsN('grow', 0.1), null);
});

test('the indicator identity: lim sup 1_{A_n} = 1_{lim sup A_n} and lim inf 1_{A_n} = 1_{lim inf A_n}', () => {
  for (let n = 1; n <= 200000; n++) { const a = setEnd(n); assert.ok(a > 0.2 && a < 0.8, `n=${n}`); }
  for (let i = 0; i <= 100; i++) {
    const w = i / 100, L = indicatorLimits(w);
    assert.equal(L.limsup, inLimsup(w) ? 1 : 0, `ω=${w}`); assert.equal(L.liminf, inLiminf(w) ? 1 : 0, `ω=${w}`);
  }
  // endpoints: 0.8 is in no A_n, 0.2 in every A_n; 0.79 is in A_n only rarely but infinitely often
  assert.ok(!inLimsup(0.8) && inLimsup(0.7999) && inLiminf(0.2) && !inLiminf(0.2001));
  const f = setFraction(0.79); close(f, Math.acos((0.79 - 0.5) / 0.3) / Math.PI, 0.003); assert.ok(f > 0.07 && f < 0.09, f);
});

test('Cauchy for real sequences: the alternating sum’s sup gap is 1/(n + 1); harmonic gaps shrink while the sum diverges', () => {
  const alt = cauchyValues('alt', HORIZON); close(alt.at(-1), Math.LN2, 1e-5);
  const sup = cauchySup('alt', 50);
  for (let n = 1; n <= 50; n++) { let m = 0; for (let k = 1; k <= 20000; k++) m = Math.max(m, Math.abs(alt[n + k - 1] - alt[n - 1])); close(m, sup[n - 1], 1e-12, `n=${n}`); }
  assert.equal(cauchyN('alt', 0.05), 20); assert.equal(cauchyN('alt', 0.3), 3);
  const H = cauchyValues('harm', 100000);
  for (let n = 1; n < 1000; n++) close(H[n] - H[n - 1], 1 / (n + 1), 1e-15);
  assert.ok(H[99999] > Math.log(100001) && H[99999] > 12); assert.equal(cauchyN('harm', 0.5), null);
  // for every n, some k makes the harmonic gap exceed 1: H_{2m} − H_m ≥ 1/2, twice
  for (const n of [10, 1000, 24000]) assert.ok(H[4 * n - 1] - H[n - 1] > 1, `n=${n}`);
  const d = cauchyValues('drift', 2000); for (let n = 1000; n < 1999; n++) assert.ok(Math.abs(d[n] - d[n - 1]) <= 1 / (2 * Math.sqrt(n)) + 1e-12);
  assert.ok(cauchySup('drift', 300).every(v => v >= 1)); assert.equal(cauchyN('drift', 0.5), null);
});

test('tail sums agree with exact zeta values', () => {
  for (const n of [0, 1, 5, 40, 300]) {
    let h2 = 0, h4 = 0; for (let t = 1; t <= n; t++) { h2 += t ** -2; h4 += t ** -4; }
    close(tailSum(2, n), Math.PI ** 2 / 6 - h2, 1e-13); close(tailSum(4, n), Math.PI ** 4 / 90 - h4, 1e-13);
  }
  let s = 0; for (let t = 11; t <= 4000000; t++) s += t ** -1.3; close(tailSum(1.3, 10), s + 4000000 ** -0.3 / 0.3, 1e-6);
  assert.equal(tailSum(1, 5), Infinity); assert.equal(tailSum(0.8, 5), Infinity);
});

test('q.m. Cauchy: the sup over k of E|X_{n+k} − X_n|² is the exact tail sum; it → 0 iff p > 1/2', () => {
  for (const p of [0.6, 0.75, 1.2]) for (const n of [1, 10, 100]) {
    const sup = qmSup(p, n); let prev = 0;
    for (const k of [1, 10, 100, 1000, 100000]) { const g = qmGap(p, n, k); assert.ok(g >= prev && g <= sup + 1e-12); prev = g; }
    for (const k of [10, 1000, 100000]) close(sup - qmGap(p, n, k), qmSup(p, n + k), 1e-9 * sup, `p=${p} n=${n} k=${k}`); // the rest of the sup is exactly the tail beyond n + k
  }
  for (const p of [0.6, 0.75, 1.2]) { const s = [1, 10, 100, 1000, 10000].map(n => qmSup(p, n)); for (let i = 1; i < s.length; i++) assert.ok(s[i] < s[i - 1]); close(s.at(-1) / (10000 ** (1 - 2 * p) / (2 * p - 1)), 1, 0.01, `p=${p} rate`); } // → 0 like n^{1−2p}/(2p − 1)
  // p ≤ 1/2: the sup is infinite, and for every n checked some k pushes the gap above 1
  for (const p of [0.3, 0.45, 0.5]) { assert.equal(qmSup(p, 10), Infinity); for (const n of [1, 100, 1000]) { let k = 1; while (qmGap(p, n, k) <= 1) k *= 2; assert.ok(k < 2 ** 26, `p=${p} n=${n}`); } }
  // Monte Carlo: the variance of X_{n+k} − X_n over seeded paths matches the exact gap
  const P = qmPaths(0.75, 40, 20000, 4); let m = 0, q = 0; for (const x of P) { const g = x[39] - x[9]; m += g; q += g * g; }
  close(q / P.length - (m / P.length) ** 2, qmGap(0.75, 10, 30), 0.04 * qmGap(0.75, 10, 30));
  assert.deepEqual(qmPaths(0.75, 10, 2, 4), qmPaths(0.75, 10, 2, 4));
});

test('practice answers are checked independently', () => {
  for (let s = 1; s < 300; s++) {
    const P = practiceProblem(s);
    // N: the first n from which b/√n < ε, found by scanning
    let n = 1; for (let m = 1; m < 100000; m++) if (!(P.b / Math.sqrt(m) < P.eps - 1e-12)) n = m + 1;
    assert.equal(P.answers.N, n, `seed ${s}: b=${P.b} ε=${P.epsText}`);
    assert.equal(P.answers.limsup, P.c2 + P.a); assert.equal(P.answers.liminf, P.c2 - P.a);
    let g = 0; for (let t = P.n + 1; t <= P.n + P.k; t++) g += P.v / t ** (2 * P.p); close(P.answers.gap, g, 1e-12);
  }
});
