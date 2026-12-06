import test from 'node:test';
import assert from 'node:assert/strict';
import { Phi, phi, matR, det, quad, eig, factor, PRESETS, PROJ_GAUSS, sampleGaussian, sampleStats, offSubspace, density, densityIntegral, factorGap, cf, cfL1, scalarCdf, sampleFlip, innerSecond, flipCorr, C_STAR, flipProjection, gaussProjection, normalDistance, project, ks, flipDependence, affine, applyAffine, mulMM, transpose, practiceProblem } from '../site/visualizations/gaussvec-engine.js';

const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);
const R = k => matR(...PRESETS[k].R);

test('factor: R = P diag(I_r, 0) Pᵀ with P invertible, the rank, and PSD rejection', () => {
  for (const k of Object.keys(PRESETS)) {
    const M = R(k), F = factor(M), D = [[F.rank >= 1 ? 1 : 0, 0], [0, F.rank === 2 ? 1 : 0]], back = mulMM(mulMM(F.P, D), transpose(F.P));
    for (const i of [0, 1]) for (const j of [0, 1]) close(back[i][j], M[i][j], 1e-12, `${k} ${i}${j}`);
    assert.ok(Math.abs(det(F.P)) > 1e-6, `${k}: P invertible`);
    assert.equal(F.rank, { tilted: 2, line: 1, flat: 1, diagonal: 2, point: 0 }[k], k);
  }
  assert.throws(() => factor(matR(1, 1.2, 1)), /positive semidefinite/);
  assert.throws(() => factor(matR(-0.5, 0, 1)), /positive semidefinite/);
  const E = eig(R('tilted')); close(E.values[0] + E.values[1], 3.7, 1e-12); close(E.values[0] * E.values[1], det(R('tilted')), 1e-12);
});

test('X = μ + PZ: the sample covariance matches R (n = 40 000, seed 620, entries within 0.05)', () => {
  for (const k of ['tilted', 'line', 'diagonal']) {
    const P = PRESETS[k], S = sampleStats(sampleGaussian(P.mu, R(k), 40000, 620));
    for (const i of [0, 1]) { close(S.mean[i], P.mu[i], 0.03, `${k} mean`); for (const j of [0, 1]) close(S.cov[i][j], R(k)[i][j], 0.05, `${k} cov ${i}${j}`); }
  }
});

test('singular presets: det R = 0, and every sample lies on μ + range(R) to 1e−9', () => {
  for (const k of ['line', 'flat', 'point']) {
    const P = PRESETS[k], F = factor(R(k)); assert.equal(F.det, 0, k); close(det(R(k)), 0, 1e-12, k);
    assert.ok(offSubspace(sampleGaussian(P.mu, R(k), 5000, 7), P.mu, R(k)) < 1e-9, k);
    assert.ok(Number.isNaN(density([0, 0], P.mu, R(k))), `${k}: no density`);
  }
  const xs = sampleGaussian(PRESETS.line.mu, R('line'), 500, 3); for (const x of xs) close(x[1] - 1, -1.5 * (x[0] - 0.5), 1e-9);
});

test('the density integrates to 1 and factorizes exactly when R is diagonal', () => {
  for (const k of ['tilted', 'diagonal']) close(densityIntegral(PRESETS[k].mu, R(k)), 1, 1e-6, k);
  close(densityIntegral([0, 0], matR(0.3, 0.25, 0.4)), 1, 1e-6);
  const D = det(R('tilted')); close(density(PRESETS.tilted.mu, PRESETS.tilted.mu, R('tilted')), 1 / (2 * Math.PI * Math.sqrt(D)), 1e-15);
  assert.ok(factorGap(PRESETS.diagonal.mu, R('diagonal')) < 1e-15);
  assert.ok(factorGap(PRESETS.tilted.mu, R('tilted')) > 0.01);
});

test('every projection of a Gaussian vector is normal: exact law, and a KS check on samples', () => {
  const xs = sampleGaussian(PROJ_GAUSS.mu, PROJ_GAUSS.R, 20000, 11);
  for (const deg of [0, 20, 45, 90, 117, 160]) {
    const L = gaussProjection(deg, PROJ_GAUSS.mu, PROJ_GAUSS.R); assert.equal(normalDistance(L), 0);
    const d = ks(project(xs, deg), L.cdf); assert.ok(d < 1.36 / Math.sqrt(20000) * 1.5, `${deg}: KS ${d}`);
  }
  for (const k of ['line', 'flat']) for (const deg of [0, 33, 90, 145]) { const L = gaussProjection(deg, PRESETS[k].mu, R(k)); const d = ks(project(sampleGaussian(PRESETS[k].mu, R(k), 4000, 5), deg).filter(() => L.variance > 0), L.cdf); if (L.variance > 1e-9) assert.ok(d < 0.035, `${k} ${deg}: ${d}`); }
});

test('the sign-flipped pair: normal marginals, correlation formula, c*, and a failing projection with an atom', () => {
  close(innerSecond(1.3), 2 * Phi(1.3) - 1 - 2 * 1.3 * phi(1.3), 0);
  close(C_STAR, 1.538, 0.001); close(flipCorr(C_STAR), 0, 1e-12);
  for (const c of [0.7, C_STAR, 2.2]) {
    for (const deg of [0, 90]) assert.ok(normalDistance(flipProjection(deg, c)) < 1e-12, `marginal ${deg}, c = ${c}`);
    const L = flipProjection(45, c); close(L.atom, 2 * Phi(-c), 1e-15); assert.ok(normalDistance(L) >= L.atom / 2 - 1e-12, `${c}`);
    const L2 = flipProjection(135, c); close(L2.atom, 2 * Phi(c) - 1, 1e-15);
    const xs = sampleFlip(c, 20000, 13), S = sampleStats(xs);
    close(S.cov[0][1], flipCorr(c), 0.03, `corr c = ${c}`);
    for (const deg of [0, 30, 45, 100]) { const F = flipProjection(deg, c), d = ks(project(xs, deg), F.cdf); assert.ok(d < 0.015, `exact law ${deg}: ${d}`); close(S.cov[0][0] * Math.cos(deg * Math.PI / 180) ** 2 + S.cov[1][1] * Math.sin(deg * Math.PI / 180) ** 2 + 2 * S.cov[0][1] * Math.cos(deg * Math.PI / 180) * Math.sin(deg * Math.PI / 180), F.variance, 0.05); }
    assert.ok(xs.every(x => Math.abs(Math.abs(x[0]) - Math.abs(x[1])) < 1e-15));
  }
  const D = flipDependence(); assert.ok(D.joint - D.product > 0.2);
});

test('scalar Gaussians with σ² ≥ 0: CF, its integrability, and the left-continuous CDF', () => {
  const v = cf(0.7, 1.2, 0.5); close(v.re, Math.exp(-0.5 * 0.49 / 2) * Math.cos(0.84), 1e-15); close(v.im, Math.exp(-0.5 * 0.49 / 2) * Math.sin(0.84), 1e-15);
  const p = cf(3, -0.4, 0); close(Math.hypot(p.re, p.im), 1, 1e-15);
  assert.equal(cfL1(0), Infinity); close(cfL1(2), Math.sqrt(Math.PI), 1e-15);
  assert.equal(scalarCdf(1, 1, 0), 0); assert.equal(scalarCdf(1 + 1e-12, 1, 0), 1); close(scalarCdf(1, 1, 0.3), 0.5, 1e-15);
});

test('affine maps: AX + b has mean Aμ + b and covariance ARAᵀ, on samples too', () => {
  const A = [[1, 0.5], [-0.8, 1.3]], b = [0.2, -1], P = PRESETS.tilted, G = affine(A, b, P.mu, R('tilted')), S = sampleStats(applyAffine(A, b, sampleGaussian(P.mu, R('tilted'), 40000, 21)));
  for (const i of [0, 1]) { close(S.mean[i], G.mu[i], 0.04); for (const j of [0, 1]) close(S.cov[i][j], G.R[i][j], 0.08); }
  const U = factor(R('tilted')).U, W = affine(transpose(U), [0, 0], P.mu, R('tilted')); close(W.R[0][1], 0, 1e-12);
  const Pj = affine([[1, 0], [0, 0]], [0, 0], P.mu, R('tilted')); assert.equal(factor(Pj.R).rank, 1);
});

test('practice answers are checked independently', () => {
  for (let s = 1; s < 300; s++) {
    const P = practiceProblem(s), xs = sampleGaussian(P.mu, P.R, 2, 1);
    assert.ok(factor(P.R).rank === 2 && xs.length === 2);
    const lin = (w, M, v) => w[0] * M[0][0] * v[0] + w[0] * M[0][1] * v[1] + w[1] * M[1][0] * v[0] + w[1] * M[1][1] * v[1];
    close(P.answers.mean, P.al[0] * P.mu[0] + P.al[1] * P.mu[1], 0); close(P.answers.variance, lin(P.al, P.R, P.al), 1e-12); close(P.answers.cov, lin(P.al, P.R, P.be), 1e-12);
    close(quad(P.al, P.R), P.answers.variance, 1e-12);
  }
});
