import test from 'node:test';
import assert from 'node:assert/strict';
import { DISC, discTable, A, contPdf, contCdf, factorTests, TRIPLE, triple, G1, G2, functionsCheck, productMoments, charCheck, practiceProblem } from '../site/visualizations/indvec-engine.js';

const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);

test('the mixtures keep their marginals for every λ, and stay valid laws', () => {
  for (const lambda of [0, 0.3, 1]) {
    const p = discTable(lambda); assert.ok(p.flat().every(v => v >= 0));
    DISC.pX.forEach((px, i) => close(p[i].reduce((s, v) => s + v, 0), px, 1e-15)); DISC.pY.forEach((py, j) => close(p.reduce((s, row) => s + row[j], 0), py, 1e-15));
    for (const x of [0.1, 0.5, 0.9]) close(contCdf(lambda, x, 1), x, 1e-15);
    for (const y of [0.2, 0.7]) close(contCdf(lambda, 1, y), y, 1e-15);
  }
  // The block CDF agrees with integrating the pdf (split at A so the jumps sit on panel edges).
  const integrate = (lambda, X, Y) => { let s = 0; for (const [a, b] of [[0, Math.min(A, X)], [Math.min(A, X), X]]) for (const [c, d] of [[0, Math.min(A, Y)], [Math.min(A, Y), Y]]) { if (b <= a || d <= c) continue; const mx = (a + b) / 2, my = (c + d) / 2; s += contPdf(lambda, mx, my) * (b - a) * (d - c); } return s; };
  for (const [x, y] of [[0.2, 0.3], [0.5, 0.8], [0.9, 0.4], [1, 1]]) close(contCdf(1, x, y), integrate(1, x, y), 1e-12, `${x},${y}`);
});

test('factorization checks are right on every preset: product at λ = 0; at λ = 1 the block law fails the support test at once', () => {
  for (const law of ['discrete', 'continuous']) {
    const T0 = factorTests(law, 0); assert.ok(T0.pdfGap < 1e-12 && T0.cdfGap < 1e-12 && T0.productSupport, law);
    const T = factorTests(law, 0.5); assert.ok(T.pdfGap > 1e-3 && T.cdfGap > 1e-3, law);
  }
  assert.equal(factorTests('continuous', 0.5).productSupport, true); assert.equal(factorTests('continuous', 1).productSupport, false);
  assert.equal(factorTests('discrete', 1).productSupport, true);
});

test('the original triple is pairwise independent for every ε and mutually independent only at ε = 0', () => {
  for (const eps of [-0.02, -0.01, 0.005, 0.02]) {
    const T = triple(eps); assert.ok(T.min >= 0); close(T.p.flat(2).reduce((s, v) => s + v, 0), 1, 1e-14);
    for (const g of Object.values(T.pairs)) assert.ok(g < 1e-15); assert.ok(T.mutual > 0.9 * Math.abs(eps) * 0.3, `${eps}`);
    T.margins.forEach((m, w) => m.forEach((v, k) => close(v, [TRIPLE.pX, TRIPLE.pY, TRIPLE.pZ][w][k], 1e-15)));
  }
  assert.ok(triple(0).mutual < 1e-16); assert.throws(() => triple(0.03), RangeError);
});

test('functions of independent vectors pass the factor test; maps that share a coordinate fail', () => {
  for (const g1 of Object.keys(G1)) for (const g2 of Object.keys(G2)) {
    assert.ok(functionsCheck(g1, g2).gap < 1e-15, `${g1} ${g2}`);
    assert.ok(functionsCheck(g1, g2, true).gap > 1e-3, `${g1} ${g2} shared`);
  }
});

test('E[XY] = E[X]E[Y] for the independent presets by exact sums and quadrature; the dependent ones differ; the complex case', () => {
  const D0 = productMoments('discrete', 0); close(D0.EXY, D0.EX * D0.EY, 1e-14);
  const D1 = productMoments('discrete', 1); close(D1.EXY - D1.EX * D1.EY, 2 * DISC.c, 1e-14);
  for (const lambda of [0, 0.6, 1]) {
    // Simpson on each of the four rectangles cut at A: the pdf is constant on each, so the rule is exact for x·y.
    const S1 = (f, a, b, n = 8) => { const h = (b - a) / n; let t = f(a) + f(b); for (let i = 1; i < n; i++) t += (i % 2 ? 4 : 2) * f(a + i * h); return (t * h) / 3; };
    let q = 0; for (const [a, b] of [[0, A], [A, 1]]) for (const [c, d] of [[0, A], [A, 1]]) { const dens = contPdf(lambda, (a + b) / 2, (c + d) / 2); q += dens * S1(x => S1(y => x * y, c, d), a, b); }
    close(productMoments('continuous', lambda).EXY, q, 1e-12, `quadrature λ=${lambda}`);
  }
  close(productMoments('continuous', 0).EXY, 0.25, 1e-15); assert.ok(Math.abs(productMoments('continuous', 1).EXY - 0.25) > 0.05);
  for (const [s, t] of [[0.7, -1.3], [2, 0.4], [-0.5, 2.5]]) { assert.ok(charCheck(0, s, t).gap < 1e-15); assert.ok(charCheck(1, s, t).gap > 1e-3, `${s},${t}`); }
});

test('practice answers are checked against an enumerated table, with F(x, y) = P(X < x, Y < y)', () => {
  for (let s = 1; s < 200; s++) {
    const P = practiceProblem(s); let point = 0, cdf = 0, exy = 0;
    [0, 1, 2].forEach((x, i) => [1, 3].forEach((y, j) => { const p = P.pX[i] * P.pY[j]; if (x === 2 && y === 3) point += p; if (x < 2 && y < 3) cdf += p; exy += p * x * y; }));
    close(P.answers.point, point, 1e-15); close(P.answers.cdf, cdf, 1e-15); close(P.answers.EXY, exy, 1e-14);
  }
});
