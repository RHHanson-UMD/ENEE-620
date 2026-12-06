import test from 'node:test';
import assert from 'node:assert/strict';
import { SECTORS, SPIN, parseEvent, probOf, axiomsFinite, normalize, pmfN, COUNT_EVENTS, inCountEvent, partialSum, SQUARE_EVENTS, atomMass, heavyPoints, properties, lcg, practiceProblem } from '../site/visualizations/space-engine.js';

const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);

test('the axioms hold for every preset: the spinner, the trials count and the uniform square', () => {
  close(SPIN.reduce((s, v) => s + v, 0), 1, 1e-15); assert.equal(SECTORS.length, 5);
  const X = axiomsFinite(SPIN); assert.ok(X.P1); close(X.P2, 1, 1e-15); assert.ok(X.addGap < 1e-15);
  for (const q of [0.15, 0.35, 0.8]) {
    let s = 0; for (let k = 1; k < 2000; k++) { assert.ok(pmfN(q, k) >= 0); s += pmfN(q, k); } close(s, 1, 1e-12, `q=${q}`);
    for (const [key, E] of Object.entries(COUNT_EVENTS)) { let d = 0; for (let k = 1; k < 3000; k++) if (inCountEvent(key, k)) d += pmfN(q, k); close(E.P(q), d, 1e-12, key); }
    close(COUNT_EVENTS.early.P(q) + COUNT_EVENTS.middle.P(q) + (1 - q) ** 8 , 1, 1e-15);
  }
  const r = lcg(31), M = 400000; for (const [k, E] of Object.entries(SQUARE_EVENTS)) { let c = 0; for (let i = 0; i < M; i++) if (E.has(r(), r())) c++; close(c / M, E.P, 3e-3, k); }
  assert.equal(normalize([1, -1, 0, 0, 0]), null); assert.deepEqual(normalize([1, 1, 2, 0, 0]), [0.25, 0.25, 0.5, 0, 0]);
  assert.deepEqual(parseEvent('3, 1,1'), [0, 2]); assert.equal(parseEvent('6'), null); assert.deepEqual(parseEvent(''), []);
});

test('σ-additivity: the partial sums over {N = k} stay below 1 and reach it only in the limit', () => {
  for (const q of [0.1, 0.35, 0.9]) { let prev = 0; for (let K = 1; K < 200; K++) { const s = partialSum(q, K); let d = 0; for (let k = 1; k <= K; k++) d += pmfN(q, k); close(s, d, 1e-13); if ((1 - q) ** K > 1e-14) assert.ok(s > prev && s < 1, `${q} ${K}`); prev = s; } close(partialSum(q, 2000), 1, 1e-12); }
});

test('the count of points with mass ≥ 1/n never exceeds n', () => {
  let tot = 0; for (let k = 1; k < 1e6; k++) tot += atomMass(k); close(tot, 1, 2e-6);
  for (let n = 1; n <= 5000; n++) { const H = heavyPoints(n); assert.ok(H.count <= n, `${n}`); let c = 0; for (let k = 1; k < 200; k++) if (atomMass(k) >= 1 / n - 1e-15) c++; assert.equal(H.count, c, `${n}`); }
});

test('inclusion–exclusion is exact for 2 and 3 sets, the union bound holds on random families (seed 4), and complements and monotonicity check out', () => {
  const r = lcg(4);
  for (let t = 0; t < 2000; t++) {
    const p = normalize(SECTORS.map(() => r())), ev = () => SECTORS.map((_, i) => i).filter(() => r() < 0.45), A = ev(), B = ev(), C = ev(), Q = properties(p, A, B, C);
    close(Q.complement.lhs, Q.complement.rhs, 1e-15); close(Q.ie2.lhs, Q.ie2.rhs, 1e-15); close(Q.ie3.lhs, Q.ie3.rhs, 1e-15); assert.ok(Q.unionBound.lhs <= Q.unionBound.rhs + 1e-15);
    if (Q.monotone) assert.ok(Q.monotone.holds);
  }
  assert.ok(properties(SPIN, [0], [0, 1], [3]).monotone.holds); assert.equal(properties(SPIN, [0, 2], [0, 1], [3]).monotone, null);
});

test('practice answers are checked against direct sums', () => {
  for (let s = 1; s < 120; s++) {
    const P = practiceProblem(s), u = [...new Set([...P.A, ...P.B])];
    close(P.answers.union, probOf(P.p, u), 1e-15); close(P.answers.AcB, probOf(P.p, P.B.filter(i => !P.A.includes(i))), 1e-15); close(P.answers.inter, probOf(P.p, P.A.filter(i => P.B.includes(i))), 1e-15);
    close(P.p.reduce((a, b) => a + b, 0), 1, 1e-15);
  }
});
