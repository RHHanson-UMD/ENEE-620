import test from 'node:test';
import assert from 'node:assert/strict';
import { OMEGA, PROB, FIELDS, MAPS, isEvent, measurability, lawOf, LAWS, F, Fdirect, Fle, Fplus, INTERVALS, intervalExact, bigJumps, practiceProblem } from '../site/visualizations/cdf-engine.js';

const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);

test('measurability: X is a random variable exactly when it is constant on every block, checked over all thresholds', () => {
  close(PROB.reduce((s, p) => s + p, 0), 1, 1e-15); assert.equal(OMEGA.length, 7);
  const r = (s => () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296))(11);
  for (const field of Object.keys(FIELDS)) {
    for (const M of Object.values(MAPS)) {
      const blockConst = FIELDS[field].blocks.every(b => b.every(i => M.values[i] === M.values[b[0]]));
      assert.equal(measurability(field, M.values).measurable, blockConst, `${field} ${M.label}`);
      // brute force over a fine grid of thresholds a
      let all = true; for (let a = -3; a <= 5; a += 0.125) all &&= isEvent(field, M.values.map((x, i) => (x < a ? i : -1)).filter(i => i >= 0)); assert.equal(all, blockConst);
    }
    for (let t = 0; t < 200; t++) { const v = OMEGA.map(() => Math.floor(r() * 4) / 2); const bc = FIELDS[field].blocks.every(b => b.every(i => v[i] === v[b[0]])); assert.equal(measurability(field, v).measurable, bc); }
  }
  assert.equal(measurability('all', MAPS.ramp.values).measurable, true);
  assert.equal(measurability('four', MAPS.indicator.values).measurable, true); assert.equal(measurability('two', MAPS.indicator.values).measurable, false);
  const W = measurability('two', MAPS.indicator.values).witness; assert.equal(isEvent('two', W.set), false);
  assert.deepEqual(lawOf(MAPS.steps.values).map(([x]) => x), [-1, 0, 1.5, 2]); close(lawOf(MAPS.steps.values).reduce((s, [, p]) => s + p, 0), 1, 1e-15);
});

test('every law: F is nondecreasing with limits 0 and 1, left-continuous at every atom, and jumps equal the atom masses', () => {
  for (const [k, L] of Object.entries(LAWS)) {
    const [lo, hi] = L.view; let prev = -1;
    for (let i = 0; i <= 2000; i++) { const a = lo + ((hi - lo) * i) / 2000, v = F(k, a); assert.ok(v >= prev - 1e-15, `${k} monotone at ${a}`); prev = v; }
    close(F(k, -50), 0, 1e-15, k); close(F(k, 50), 1, 1e-12, k);
    for (const [x, p] of L.atoms.slice(0, 20)) {
      close(F(k, x - 1e-12) , F(k, x), 1e-9, `${k} left-continuous at ${x}`);
      close(Fplus(k, x) - F(k, x), p, 1e-8, `${k} jump at ${x}`);
      close(Fle(k, x) - Fdirect(k, x), p, 1e-15, `${k} P(X = ${x})`);
    }
  }
  for (let a = -0.1; a < 1.3; a += 0.0007) close(F('reciprocal', a), Fdirect('reciprocal', a), 1e-15, `closed form ${a}`);
  for (const k of [1, 2, 3, 7, 10, 49]) close(F('reciprocal', 1 / k), 2 ** -k, 1e-15, `F(1/${k})`);
});

test('each interval formula from F matches the exact probability from the law, atoms on the endpoints included', () => {
  const pts = { mixed: [-1, -0.5, 0, 0.7, 1, 1.5, 2], reciprocal: [0, 0.1, 0.2, 0.25, 1 / 3, 0.5, 0.75, 1], weibull: [0, 0.3, 1, 2.2] };
  for (const [law, xs] of Object.entries(pts)) for (const a of xs) for (const b of xs) {
    if (b < a) continue;
    for (const type of Object.keys(INTERVALS)) { if (type !== 'pt' && b === a) continue; close(INTERVALS[type].calc(law, a, b), intervalExact(law, type, a, b), 2e-8, `${law} ${type} ${a},${b}`); }
  }
});

test('at most countably many jumps: fewer than n jumps exceed 1/n', () => {
  // masses 2^{−k} > 1/n exactly when 2^k < n
  for (const n of [1, 2, 5, 16, 100, 1000]) { const J = bigJumps(n); assert.ok(J.count < J.bound, `${n}`); let c = 0; for (let k = 1; 2 ** k < n; k++) c++; assert.equal(J.count, c, `${n}`); }
});

test('practice answers are checked against the strict and non-strict conventions', () => {
  for (let s = 1; s < 120; s++) {
    const P = practiceProblem(s), atoms = [[P.u, P.p], [P.v, P.q]], G = x => P.w * Math.min(Math.max(x / 4, 0), 1);
    const lt = a => atoms.reduce((t, [x, p]) => t + (x < a ? p : 0), 0) + G(a), le = a => atoms.reduce((t, [x, p]) => t + (x <= a ? p : 0), 0) + G(a);
    close(P.answers.Fu, lt(P.u), 1e-15); close(P.answers.le, le(P.u), 1e-15); close(P.answers.between, le(P.v) - le(P.u), 1e-15);
  }
});
