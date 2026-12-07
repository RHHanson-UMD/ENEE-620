import test from 'node:test';
import assert from 'node:assert/strict';
import { LAWS, CLT_LAWS, law, hypotheses, chebyshevBound, cauchyTail, simulatePaths, bandStats, standardizedSums, countLess, ecdf, kolmogorov, exactLess,
  quantile, spreadCurve, fitSlope, referenceIqr, Z75, chebyshevN, practiceProblem, problemText, solutionText, grade, answerKey, PRACTICE_FIELDS } from '../site/visualizations/limit-theorems-engine.js';

const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);
// Φ from the Taylor series of erf, independent of numerics.js: erf(z) = (2/√π) Σ (−1)ᵏ z^{2k+1}/(k!(2k+1)).
const Phi = x => { const z = x / Math.SQRT2; let term = z, s = z; for (let k = 1; k < 200; k++) { term *= -z * z / k; s += term / (2 * k + 1); } return 0.5 + s / Math.sqrt(Math.PI); };

test('the samplers are the stated quantile transforms', () => {
  close(LAWS.uniform.draw(0.25), 0.5, 1e-15); close(LAWS.exponential.draw(0.5), Math.LN2, 1e-15);
  assert.equal(LAWS.bernoulli.draw(0.19), 1); assert.equal(LAWS.bernoulli.draw(0.2), 0);
  close(LAWS.pareto.draw(0.5), 2 ** (2 / 3), 1e-12); close(LAWS.cauchy.draw(0.5), 0, 1e-15); close(LAWS.cauchy.draw(0.75), 1, 1e-12);
  // moments of the finite-variance laws from a long seeded sample (4σ/√m tolerance on the mean)
  for (const k of CLT_LAWS) {
    const L = law(k), sim = simulatePaths(k, { paths: 1, steps: 200000, seed: 17 }), m = sim.means[199999];
    close(m, L.mean, 4 * Math.sqrt(L.variance / 200000), k);
  }
  assert.equal(law('pareto').mean, 3); assert.equal(law('pareto').variance, Infinity); assert.ok(Number.isNaN(law('cauchy').mean));
  assert.throws(() => law('nope'), RangeError);
});

test('hypotheses: E|X| decides both laws of large numbers, σ² decides the CLT', () => {
  const t = k => { const H = hypotheses(k); return [H.weak, H.strong, H.clt]; };
  for (const k of CLT_LAWS) assert.deepEqual(t(k), [true, true, true], k);
  assert.deepEqual(t('pareto'), [true, true, false]); assert.deepEqual(t('cauchy'), [false, false, false]);
  close(hypotheses('pareto').beta, -1 / 3, 1e-15); assert.equal(hypotheses('cauchy').beta, 0); assert.equal(hypotheses('uniform').beta, -0.5);
});

test('Chebyshev bound σ²/(nε²), capped at 1; none when σ² = ∞', () => {
  close(chebyshevBound(1, 400, 0.25), 0.04, 1e-15); close(chebyshevBound(1 / 3, 100, 0.1), 1 / 3, 1e-15);
  assert.equal(chebyshevBound(1, 10, 0.1), 1); assert.ok(Number.isNaN(chebyshevBound(Infinity, 100, 0.2)));
  assert.throws(() => chebyshevBound(1, 0, 0.1), RangeError); assert.throws(() => chebyshevBound(1, 10, 0), RangeError);
  close(cauchyTail(1), 0.5, 1e-15); close(cauchyTail(0), 1, 1e-15);
});

test('band statistics agree with a direct count, and the strong-law curve dominates the weak-law one', () => {
  const sim = simulatePaths('exponential', { paths: 60, steps: 300, seed: 5 }), eps = 0.2, B = bandStats(sim, 1, eps);
  for (const n of [1, 7, 50, 120, 299, 300]) {
    let at = 0, after = 0;
    for (let p = 0; p < 60; p++) {
      const row = sim.means.subarray(p * 300, p * 300 + 300);
      if (Math.abs(row[n - 1] - 1) >= eps) at++;
      if (row.slice(n - 1).some(v => Math.abs(v - 1) >= eps)) after++;
    }
    close(B.outsideAt[n], at / 60, 1e-15, `at ${n}`); close(B.outsideAfter[n], after / 60, 1e-15, `after ${n}`);
  }
  for (let n = 1; n < 300; n++) { assert.ok(B.outsideAfter[n] >= B.outsideAt[n]); assert.ok(B.outsideAfter[n] >= B.outsideAfter[n + 1]); }
  assert.equal(B.outsideAfter[300], B.outsideAt[300]);
  // the running mean is S_n/n of the same draws
  // the running means are S_n/n of one stream of draws: the increments nX̄_n − (n−1)X̄_{n−1} are uniform draws on [0, 2]
  const s = simulatePaths('uniform', { paths: 1, steps: 50, seed: 9 }).means;
  for (let n = 1; n <= 50; n++) { const x = n * s[n - 1] - (n - 1) * (n > 1 ? s[n - 2] : 0); assert.ok(x >= -1e-12 && x <= 2 + 1e-12, `draw ${n}: ${x}`); }
});

test('simulated weak-law fractions respect Chebyshev up to noise, and the Cauchy fraction does not shrink', () => {
  for (const k of CLT_LAWS) {
    const L = law(k), B = bandStats(simulatePaths(k, { paths: 200, steps: 2000, seed: 1001 }), L.center, 0.1);
    for (const n of [50, 200, 1000, 2000]) { const c = chebyshevBound(L.variance, n, 0.1); assert.ok(B.outsideAt[n] <= c + 3 * Math.sqrt(c * (1 - c) / 200) + 1e-12, `${k} n=${n}`); }
    assert.ok(B.outsideAt[2000] < 0.05, k);
  }
  const B = bandStats(simulatePaths('cauchy', { paths: 200, steps: 2000, seed: 1001 }), 0, 1);
  for (const n of [10, 100, 2000]) close(B.outsideAt[n], cauchyTail(1), 4 * Math.sqrt(0.25 / 200), `cauchy n=${n}`);
});

test('standardized sums have mean 0 and variance 1, and come sorted', () => {
  for (const k of CLT_LAWS) for (const n of [1, 10]) {
    const Z = standardizedSums(k, n, { reps: 20000, seed: 3 }), m = Z.reduce((s, z) => s + z, 0) / Z.length, v = Z.reduce((s, z) => s + (z - m) ** 2, 0) / Z.length;
    close(m, 0, 0.04, `${k} ${n} mean`); close(v, 1, 0.06, `${k} ${n} var`);
    for (let i = 1; i < Z.length; i++) assert.ok(Z[i - 1] <= Z[i]);
  }
  assert.throws(() => standardizedSums('cauchy', 5), RangeError); assert.throws(() => standardizedSums('pareto', 5), RangeError);
});

test('empirical CDF is left-continuous: strict inequality', () => {
  const Z = Float64Array.from([1, 1, 2]);
  assert.equal(countLess(Z, 1), 0); assert.equal(ecdf(Z, 1), 0); close(ecdf(Z, 1 + 1e-9), 2 / 3, 1e-15); close(ecdf(Z, 2), 2 / 3, 1e-15); assert.equal(ecdf(Z, 2.1), 1);
});

test('Kolmogorov distance matches a dense-grid supremum taken from both sides of every jump', () => {
  const one = kolmogorov(Float64Array.from([0])); close(one.D, 0.5, 1e-7); assert.equal(one.at, 0);
  for (const [k, n] of [['exponential', 2], ['bernoulli', 10], ['uniform', 5]]) {
    const Z = standardizedSums(k, n, { reps: 500, seed: 11 }), { D } = kolmogorov(Z);
    let best = 0; for (const z of Z) for (const x of [z, z + 1e-9]) best = Math.max(best, Math.abs(ecdf(Z, x) - Phi(x)));
    close(D, best, 1e-6, `${k} ${n}`);
  }
  // the lattice Bernoulli law stays far from Φ at small n; the uniform law is close already at n = 5
  assert.ok(kolmogorov(standardizedSums('bernoulli', 5, { reps: 4000, seed: 2 })).D > 0.1);
  assert.ok(kolmogorov(standardizedSums('uniform', 5, { reps: 4000, seed: 2 })).D < 0.04);
});

test('exact P(Z_n < x): Gamma and binomial closed forms, left-continuous at atoms', () => {
  for (const x of [-0.7, 0, 1.3]) { const t = 1 + x; close(exactLess('exponential', 1, x), 1 - Math.exp(-t), 1e-12); }
  for (const x of [-0.5, 0.4, 2]) { const t = 2 + x * Math.SQRT2; close(exactLess('exponential', 2, x), 1 - Math.exp(-t) * (1 + t), 1e-12); }
  assert.equal(exactLess('exponential', 4, -3), 0);
  // Bernoulli(0.2), n = 1: Z_1 = (X − 0.2)/0.4 takes the values −0.5 and 2
  close(exactLess('bernoulli', 1, -0.5), 0, 1e-15); close(exactLess('bernoulli', 1, 0), 0.8, 1e-12); close(exactLess('bernoulli', 1, 2), 0.8, 1e-12); close(exactLess('bernoulli', 1, 2.01), 1, 1e-12);
  // n = 30 against the pmf ratio recurrence
  for (const x of [-1.2, 0.5, 1.7]) {
    const t = 6 + x * 0.4 * Math.sqrt(30); let pk = 0.8 ** 30, c = 0; for (let k = 0; k < t; k++) { c += pk; pk *= (30 - k) / (k + 1) * 0.25; }
    close(exactLess('bernoulli', 30, x), c, 1e-12, `x=${x}`);
  }
  for (const k of ['exponential', 'bernoulli']) close(exactLess(k, 300, 0.3), Phi(0.3), 0.03, k);
  assert.ok(Number.isNaN(exactLess('uniform', 10, 0)));
});

test('spread of the sample mean: slope −1/2 with finite variance, about −1/3 for Pareto, flat for Cauchy', () => {
  close(quantile(Float64Array.from([1, 2, 3, 4, 5]), 0.25), 2, 1e-15); close(quantile(Float64Array.from([1, 2, 3, 4]), 0.75), 3.25, 1e-15);
  close(Z75, 0.6744897501960817, 1e-15); close(Phi(Z75), 0.75, 1e-12);
  const slope = k => fitSlope(spreadCurve(simulatePaths(k, { paths: 400, steps: 2000, seed: 9000 + Object.keys(LAWS).indexOf(k) })));
  for (const k of CLT_LAWS) close(slope(k), -0.5, 0.08, k);
  close(slope('pareto'), -1 / 3, 0.12, 'pareto'); close(slope('cauchy'), 0, 0.12, 'cauchy');
  const pts = spreadCurve(simulatePaths('cauchy', { paths: 400, steps: 2000, seed: 77 }));
  for (const p of pts) close(p.iqr, referenceIqr('cauchy', p.n), 0.6, `cauchy n=${p.n}`);
  const pe = spreadCurve(simulatePaths('exponential', { paths: 400, steps: 2000, seed: 77 }));
  for (const p of pe.filter(p => p.n >= 20)) close(p.iqr / referenceIqr('exponential', p.n), 1, 0.2, `exp n=${p.n}`);
  close(fitSlope([{ n: 10, iqr: 1 }, { n: 100, iqr: 0.1 }, { n: 1000, iqr: 0.01 }]), -1, 1e-12);
  assert.ok(Number.isNaN(referenceIqr('pareto', 10)));
});

test('practice answers are checked independently', () => {
  for (let s = 1; s <= 300; s++) {
    const P = practiceProblem(s), v = P.law.variance, sd = Math.sqrt(v);
    assert.ok(P.eps > 0 && [25, 40, 64, 100, 150, 250, 400].includes(P.n) && [0.1, 0.05, 0.02, 0.01].includes(P.delta));
    close(P.answers.cheb, Math.min(1, v / (P.n * P.eps ** 2)), 1e-12);
    close(P.answers.normal, 2 * (1 - Phi(P.eps * Math.sqrt(P.n) / sd)), 1e-6);
    const m = P.answers.nmin; assert.ok(Number.isInteger(m) && v / (m * P.eps ** 2) <= P.delta * (1 + 1e-9) && (m === 1 || v / ((m - 1) * P.eps ** 2) > P.delta), `seed ${s}`);
    assert.deepEqual(grade(P.answers, answerKey(P)), [true, true, true]);
    assert.deepEqual(grade(P.answers, [P.answers.cheb + 0.002, '', String(m + 1)]), [false, false, false]);
    assert.deepEqual(grade(P.answers, [String(P.answers.cheb + 0.0009), P.answers.normal.toFixed(4).replace('-', '−'), `${m}.5`]), [true, true, false]);
    assert.match(problemText(P), /Chebyshev's bound/); assert.equal(solutionText(P).length, 4); assert.ok(solutionText(P)[3].endsWith(`${m}.`));
  }
  assert.equal(chebyshevN(1, 0.1, 0.01), 10000); assert.equal(chebyshevN(4, 0.5, 0.1), 160);
  assert.deepEqual(PRACTICE_FIELDS.map(f => f.id), ['ans-cheb', 'ans-norm', 'ans-n']);
});
