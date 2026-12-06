import test from 'node:test';
import assert from 'node:assert/strict';
import { OUTCOMES, WEIGHTS, EVENTS, conditional, axioms, counts, pairLaw, complementGaps, SCENARIOS, bayes, sequential, simulate, lcg, practiceProblem } from '../site/visualizations/bayes-engine.js';

const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);

test('P(· | A) satisfies the axioms on every preset event and on random spaces and events', () => {
  assert.equal(OUTCOMES.length, WEIGHTS.length);
  const r = lcg(5);
  const cases = [...Object.values(EVENTS).map(E => [WEIGHTS, E.set]), ...Array.from({ length: 30 }, () => { const w = OUTCOMES.map(() => Math.floor(r() * 6)); const A = OUTCOMES.map((_, i) => i).filter(() => r() < 0.5); return [w, A]; })];
  for (const [w, A] of cases) {
    const C = conditional(w, A); if (!C || !C.cond) continue;
    const X = axioms(C.cond); assert.ok(X.nonneg); close(X.total, 1, 1e-14); assert.ok(X.addGap < 1e-14);
    A.forEach(i => close(C.cond[i], C.P[i] / C.PA, 1e-15)); C.cond.forEach((q, i) => { if (!A.includes(i)) assert.equal(q, 0); });
  }
  assert.equal(conditional([1, -1, 0, 0, 0, 0, 0, 0], [0]), null); assert.equal(conditional(WEIGHTS, [])?.cond, null);
});

test('counting conditions: 2ⁿ − 1 − n for mutual against n(n − 1)/2 for pairwise', () => {
  for (let n = 2; n <= 10; n++) { let m = 0; for (let mask = 0; mask < 2 ** n; mask++) { let k = 0; for (let b = mask; b; b >>= 1) k += b & 1; if (k >= 2) m++; } assert.equal(counts(n).mutual, m); assert.equal(counts(n).pairwise, (n * (n - 1)) / 2); }
  assert.deepEqual(counts(3), { mutual: 4, pairwise: 3 });
});

test('independence passes to complements on random independent pairs, and all four gaps share one size when it fails', () => {
  const r = lcg(77);
  for (let t = 0; t < 300; t++) {
    const pE = r(), pF = r(), T = pairLaw(pE, pF); close(T.reduce((s, v) => s + v, 0), 1, 1e-15);
    for (const g of Object.values(complementGaps(T))) assert.ok(Math.abs(g) < 1e-15);
    const d = 0.5 * Math.min(pE * (1 - pF), (1 - pE) * pF), D = pairLaw(pE, pF, d); assert.ok(D);
    for (const g of Object.values(complementGaps(D))) close(Math.abs(g), d, 1e-15);
    close(D[0] + D[1], pE, 1e-15); close(D[0] + D[2], pF, 1e-15);
  }
  assert.equal(pairLaw(0.5, 0.5, 0.3), null);
});

test('Bayes: the posterior sums to 1, matches a simulated population (seed 2026, n = 200000, within 0.01), and sequential updating equals one joint update', () => {
  for (const S of Object.values(SCENARIOS)) {
    close(S.prior.reduce((s, p) => s + p, 0), 1, 1e-15);
    const B = bayes(S.prior, S.like); close(B.post.reduce((s, p) => s + p, 0), 1, 1e-15); close(B.total, S.prior.reduce((s, p, i) => s + p * S.like[i], 0), 1e-15);
    const M = simulate(S.prior, S.like, 200000, 2026); close(M.total, B.total, 0.01); M.post.forEach((p, i) => close(p, B.post[i], 0.01, S.label));
    const Q = sequential(S.prior, S.like, S.second.like); Q.second.post.forEach((p, i) => close(p, Q.joint.post[i], 1e-14));
  }
  assert.equal(bayes([0.5, 0.5], [0, 0]).post, null);
});

test('practice answers are checked against a direct table', () => {
  for (let s = 1; s < 120; s++) {
    const P = practiceProblem(s), cells = P.prior.map((p, i) => [p * P.like[i], p * (1 - P.like[i])]);
    const D = cells.reduce((t, c) => t + c[0], 0), N = cells.reduce((t, c) => t + c[1], 0);
    close(P.answers.total, D, 1e-15); close(P.answers.post1, cells[0][0] / D, 1e-14); close(P.answers.postNo3, cells[2][1] / N, 1e-14);
  }
});
