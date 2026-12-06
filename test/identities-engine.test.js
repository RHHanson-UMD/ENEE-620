import test from 'node:test';
import assert from 'node:assert/strict';
import { LAWS, E, closedForm, directMean, TESTS, opTest, TAKE_OUT, identities, mse, mmse, competitors, totalVariance, practiceProblem } from '../site/visualizations/identities-engine.js';

const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);
const allZero = (op, tol, msg) => op.forEach(t => close(t.value, 0, tol, `${msg} g=${t.label}`));
const KEYS = Object.keys(LAWS);

test('the laws are normalised, and the closed-form conditional means match an independent computation', () => {
  for (const law of KEYS) {
    close(E(law, () => 1), 1, LAWS[law].tol, law);
    const ys = law === 'table' ? LAWS.table.ys : [-1, -0.6, 0, 0.3, 0.5, 0.9, 1];
    for (const y of ys) { close(directMean(law, 'x1', y), closedForm(law).h1(y), 1e-12, `${law} h1(${y})`); close(directMean(law, 'x2', y), closedForm(law).h2(y), 1e-12, `${law} h2(${y})`); }
  }
});

test('each identity passes its orthogonality-principle test: 1e−10 exactly on the discrete law, 1e−9 by quadrature on the density', () => {
  for (const law of KEYS) {
    const tol = law === 'table' ? 1e-10 : 1e-9;
    for (const [a, b] of [[2, -1], [0.5, 3], [-1.5, 0]]) for (const take of Object.keys(TAKE_OUT)) {
      const I = identities(law, { a, b, c: 3, take });
      allZero(I.lin.op, tol, `${law} linearity`); assert.ok(I.lin.direct < 1e-12);
      close(I.unb.EX1, I.unb.Eh1, tol, `${law} unbiasedness`);
      close(I.ind.EU, I.ind.closed, tol, `${law} E[U]`); allZero(I.ind.op, tol, `${law} independence`);
      allZero(I.con.op, tol, 'constant'); allZero(I.con.opKnown, tol, 'known');
      allZero(I.tko.op, tol, `${law} take out ${take}`);
    }
  }
});

test('the wrong candidates fail the test: a nonconstant E[X₁ | Y] is not E[X₁], and E[l(Y)]·h(Y) is not E[l(Y)X₁ | Y]', () => {
  for (const law of KEYS) {
    const C = closedForm(law), EX1 = E(law, (y, x1) => x1);
    assert.ok(Math.max(...opTest(law, (y, x1) => x1, () => EX1).map(t => Math.abs(t.value))) > 0.05, law);
    for (const take of ['y', 'sgn']) assert.ok(Math.max(...identities(law, { take }).tko.wrong.map(t => Math.abs(t.value))) > 0.05, `${law} ${take}`);
    assert.ok(C);
  }
});

test('the MMSE property: E[X₁ | Y] beats 200 random competitors, MSE(h + εg) = MSE(h) + ε²E[g²], and E[X₁] is the best constant', () => {
  for (const law of KEYS) {
    const tol = law === 'table' ? 1e-10 : 1e-8, M = mmse(law), base = mse(law, closedForm(law).h1);
    for (const phi of competitors(law, 200, 620)) assert.ok(mse(law, phi) >= base - tol, law);
    for (const eps of [-0.7, 0.2, 1.3]) close(M.perturbed(eps), M.base + eps * eps * M.Eg2, tol, `${law} ε=${eps}`);
    for (const c of [M.EX1 - 1, M.EX1 + 0.4]) close(mse(law, () => c), M.constant(c), tol, `${law} c=${c}`);
    assert.ok(M.base < M.varX1);
  }
});

test('beyond the lecture: the law of total variance holds, with an independent conditional-variance computation', () => {
  for (const law of KEYS) {
    const T = totalVariance(law); assert.ok(T.err < (law === 'table' ? 1e-10 : 1e-8), `${law} ${T.err}`); assert.ok(T.within > 0 && T.between > 0);
    const C = closedForm(law);
    // E[var(X₁ | Y)] = E[X₁²] − E[h₁(Y)²], computed without the conditional-variance formula.
    close(T.within, E(law, (y, x1) => x1 * x1) - E(law, y => C.h1(y) ** 2), law === 'table' ? 1e-10 : 1e-8);
  }
});

test('practice answers are checked independently', () => {
  for (let s = 1; s < 200; s++) {
    const P = practiceProblem(s);
    close(P.answers.lin, 3 * P.m1 - 2, 1e-15); close(P.answers.take, (2 + 1) * P.m2, 1e-15); close(P.answers.mean, P.m1 + P.q * (P.m2 - P.m1), 1e-14);
  }
});
