import test from 'node:test';
import assert from 'node:assert/strict';
import {
  makeModel, rectangleProbabilities, moments, expectation, conditionalMean, predictorComparison,
  squaresCovariance, findWitness, sample, sampleCorrelation, normalCdf, erf, supportBox, derivationSteps, practiceProblem, checkNumeric,
} from '../site/visualizations/dependence-engine.js';

const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} expected ${b}, got ${a} (tol ${tol})`);
const MODELS = [
  makeModel({kind: 'angle', c: Math.PI / 2}), makeModel({kind: 'angle', c: 1}), makeModel({kind: 'angle', c: Math.PI}),
  makeModel({kind: 'square', m: 0, w: 1}), makeModel({kind: 'square', m: 0.5, w: 1.5}),
  makeModel({kind: 'gauss-square'}), makeModel({kind: 'random-sign'}), makeModel({kind: 'independent'}),
];

test('closed-form moments agree with independent Simpson quadrature over the latent variable', () => {
  for (const m of MODELS) {
    const mo = moments(m), q = g => expectation(m, g);
    const EX = q(x => x), EY = q((_, y) => y);
    close(mo.EX, EX, 1e-8, `${m.kind} EX`); close(mo.EY, EY, 1e-8, `${m.kind} EY`);
    close(mo.varX, q(x => x * x) - EX * EX, 1e-7, `${m.kind} varX`);
    close(mo.varY, q((_, y) => y * y) - EY * EY, 1e-7, `${m.kind} varY`);
    close(mo.cov, q((x, y) => x * y) - EX * EY, 1e-7, `${m.kind} cov`);
  }
});

test('uncorrelated cases have zero covariance; the shifted square is correlated with Cov = 2 m w²/3', () => {
  for (const m of MODELS.filter(m => !(m.kind === 'square' && m.m !== 0))) assert.equal(moments(m).cov, 0, m.kind);
  close(moments(makeModel({kind: 'square', m: 0.5, w: 1.5})).cov, 2 * 0.5 * 1.5 ** 2 / 3, 1e-12);
});

test('angle model with c = π/2: the quarter-unit rectangle is impossible although both marginals are positive', () => {
  const r = rectangleProbabilities(makeModel({kind: 'angle', c: Math.PI / 2}), [0, 0.5], [0, 0.5]);
  // P(sin t in [0, 1/2]) = (π/6)/π; P(cos t in [0, 1/2]) = 2(π/6)/π, by hand.
  close(r.pA, 1 / 6, 1e-12); close(r.pB, 1 / 3, 1e-12);
  assert.equal(r.pAB, 0);
  close(r.gap, -1 / 18, 1e-12);
});

test('independent control: every rectangle factorizes and the witness search finds nothing', () => {
  const m = makeModel({kind: 'independent'});
  for (const [A, B] of [[[-0.3, 0.8], [0.1, 0.2]], [[-2, 2], [0, 5]], [[0.5, 0.5], [-1, 1]]]) {
    const r = rectangleProbabilities(m, A, B);
    close(r.pAB, r.pA * r.pB, 1e-15);
  }
  close(findWitness(m).gap, 0, 1e-12);
});

test('every dependent model has a rectangle witness with a visible gap', () => {
  for (const m of MODELS.filter(m => m.kind !== 'independent')) {
    const w = findWitness(m);
    assert.ok(Math.abs(w.gap) > 0.02, `${m.kind}: gap ${w.gap}`);
    const again = rectangleProbabilities(m, w.A, w.B);
    close(again.gap, w.gap, 1e-12, 'witness reproducible');
  }
});

test('exact rectangle probabilities match a 200 000-sample Monte Carlo estimate', () => {
  const n = 200000;
  const cases = [
    [makeModel({kind: 'angle', c: 2.5}), [-0.4, 0.7], [-0.6, 0.3]],
    [makeModel({kind: 'square', m: 0.5, w: 1.5}), [-0.2, 1.1], [0.3, 1.5]],
    [makeModel({kind: 'gauss-square'}), [-1, 0.5], [0.1, 2]],
    [makeModel({kind: 'random-sign'}), [0, 1.5], [-1, 0.25]],
  ];
  for (const [m, A, B] of cases) {
    const pts = sample(m, n, 77);
    const count = f => pts.filter(f).length / n;
    const inA = ([x]) => x >= A[0] && x <= A[1], inB = ([, y]) => y >= B[0] && y <= B[1];
    const r = rectangleProbabilities(m, A, B);
    for (const [p, emp] of [[r.pA, count(inA)], [r.pB, count(inB)], [r.pAB, count(q => inA(q) && inB(q))]]) {
      close(emp, p, 4 * Math.sqrt(Math.max(p * (1 - p), 1e-6) / n), m.kind); // 4 binomial standard errors
    }
  }
});

test('random-sign model: both marginals are standard normal, yet |Y| = |X| makes them dependent', () => {
  const m = makeModel({kind: 'random-sign'});
  for (const b of [-1.5, -0.2, 0.7, 2]) {
    close(rectangleProbabilities(m, [-40, 40], [-40, b]).pB, normalCdf(b), 1e-12, `P(Y <= ${b})`);
    close(rectangleProbabilities(m, [-40, b], [-40, 40]).pA, normalCdf(b), 1e-12, `P(X <= ${b})`);
  }
  const r = rectangleProbabilities(m, [-1, 1], [-1, 1]);
  close(r.pAB, r.pA, 1e-12, '|X| <= 1 forces |Y| <= 1');
  assert.ok(r.gap > 0.2);
  close(squaresCovariance(m), 2, 1e-6, 'Cov(X², Y²) = Var(X²) = 2');
});

test('nonlinear witness Cov(X², Y²): zero for the independent pair, -1/8 for the c = π/2 angle model', () => {
  close(squaresCovariance(makeModel({kind: 'independent'})), 0, 1e-10);
  // sin² + cos² = 1 gives Cov(sin², cos²) = -Var(sin²) = -(3/8 - 1/4).
  close(squaresCovariance(makeModel({kind: 'angle', c: Math.PI / 2})), -1 / 8, 1e-8);
});

test('conditional mean: one preimage gives √(1−x²); two preimages cancel to 0', () => {
  const half = makeModel({kind: 'angle', c: Math.PI / 2});
  for (const x of [-0.9, 0, 0.4, 1]) close(conditionalMean(half, x), Math.sqrt(1 - x * x), 1e-12);
  const full = makeModel({kind: 'angle', c: Math.PI });
  for (const x of [-0.9, 0.2, 0.7]) close(conditionalMean(full, x), 0, 1e-12);
  const mid = makeModel({kind: 'angle', c: 2 * Math.PI / 3});
  close(conditionalMean(mid, 0.5), Math.cos(Math.PI / 6), 1e-12, 'π - π/6 > 2π/3, single preimage');
  close(conditionalMean(mid, 0.9), 0, 1e-12, 'both preimages inside');
  assert.equal(conditionalMean(half, 1.2), null);
  assert.equal(conditionalMean(makeModel({kind: 'square', m: 0, w: 1}), 2), null);
});

test('best linear predictor is useless for uncorrelated pairs, while the conditional mean can be perfect', () => {
  const a = predictorComparison(makeModel({kind: 'angle', c: Math.PI / 2}));
  assert.equal(a.slope, 0);
  close(a.linearMse, moments(makeModel({kind: 'angle', c: Math.PI / 2})).varY, 1e-12);
  close(a.conditionalMse, 0, 1e-8);
  const s = predictorComparison(makeModel({kind: 'random-sign'}));
  close(s.linearMse, 1, 1e-12); close(s.conditionalMse, 1, 1e-6, 'E[Y|X] = 0 also fails to use the dependence');
});

test('sampling is reproducible and the sample correlation is near zero for uncorrelated models', () => {
  const m = makeModel({kind: 'gauss-square'});
  assert.deepEqual(sample(m, 50, 3), sample(m, 50, 3));
  for (const mm of MODELS.filter(x => moments(x).cov === 0)) {
    // For these models |sample corr| has standard error about 1/sqrt(n) (heavier tails inflate it modestly); allow 5/sqrt(n).
    close(sampleCorrelation(sample(mm, 20000, 5)), 0, 5 / Math.sqrt(20000), mm.kind);
  }
  assert.equal(sampleCorrelation([[1, 2], [1, 3]]), null);
});

test('reference values and invalid inputs', () => {
  close(erf(1), 0.8427007929, 2e-7); close(normalCdf(1.96), 0.9750021049, 2e-7);
  assert.deepEqual(supportBox(makeModel({kind: 'square', m: 2, w: 1})).y, [1, 9]);
  assert.throws(() => makeModel({kind: 'angle', c: 0}), RangeError);
  assert.throws(() => makeModel({kind: 'angle', c: 4}), RangeError);
  assert.throws(() => makeModel({kind: 'square', w: 0}), RangeError);
  assert.throws(() => makeModel({kind: 'other'}), RangeError);
  assert.throws(() => rectangleProbabilities(makeModel({kind: 'random-sign'}), [1, 0], [0, 1]), RangeError);
  assert.throws(() => sample(makeModel({kind: 'random-sign'}), 1, 1), RangeError);
  assert.throws(() => expectation(makeModel({kind: 'random-sign'}), x => x, 11), RangeError);
});

test('worked examples printed on the lesson page', () => {
  const sq = rectangleProbabilities(makeModel({kind: 'square', m: 0, w: 1}), [-0.5, 0.5], [0.5, 1]);
  close(sq.pA, 0.5, 1e-12); close(sq.pB, 1 - Math.SQRT1_2, 1e-12); assert.equal(sq.pAB, 0);
  const rs = rectangleProbabilities(makeModel({kind: 'random-sign'}), [-1, 1], [-1, 1]);
  close(rs.pA, 0.6827, 5e-5); close(rs.pAB, 0.6827, 5e-5); close(rs.product, 0.4661, 5e-5);
});

test('derivation steps carry live numbers', () => {
  const st = derivationSteps(makeModel({kind: 'angle', c: Math.PI / 2}), [0, 0.5], [0, 0.5]);
  assert.equal(st.length, 6);
  assert.match(st[2].formula, /Cov\[X,Y\] = 0\.0000/);
  assert.match(st[3].formula, /P\(A∩B\) = 0\.0000,  P\(A\)·P\(B\) = 0\.1667 × 0\.3333 = 0\.0556/);
  assert.match(st[3].detail, /dependent/);
  assert.match(derivationSteps(makeModel({kind: 'independent'}), [0, 0.5], [0, 0.5])[3].detail, /does not prove independence/);
  assert.match(derivationSteps(makeModel({kind: 'square', m: 1, w: 1}), [0, 1], [0, 1])[2].detail, /correlated/);
});

test('practice answers agree with the exact rectangle engine', () => {
  assert.deepEqual(practiceProblem(9), practiceProblem(9));
  for (let s = 0; s < 60; s++) {
    const p = practiceProblem(s);
    const r = rectangleProbabilities(makeModel({kind: 'square', m: 0, w: p.w}), [-p.a, p.a], [p.b, p.w * p.w]);
    close(r.pA, p.answers.pA, 1e-12); close(r.pB, p.answers.pB, 1e-12); close(r.pAB, p.answers.pAB, 1e-12);
  }
  assert.equal(checkNumeric(0.25, '1/4'), true); assert.equal(checkNumeric(0.25, '0.26'), false); assert.equal(checkNumeric(0, ''), false);
});
