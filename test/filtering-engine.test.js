import test from 'node:test';
import assert from 'node:assert/strict';
import { INPUTS, FILTERS, inputModel, filterModel, outputPower, outputPowerNumeric, Si, sincSqIntegral, dtFilter, simulatePath, fft, resonance, resonanceRecord, bartlett, periodogramMean, K_CHOICES, practiceProblem, grade, answerKey, parseAnswer, PRACTICE_FIELDS } from '../site/visualizations/filter-engine.js';

const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);
// Independent trapezoid rule on [a, b].
const trap = (g, a, b, n) => { const h = (b - a) / n; let s = 0.5 * (g(a) + g(b)); for (let i = 1; i < n; i++) s += g(a + i * h); return s * h; };

test('output power: closed forms agree with quadrature for every input and filter, across the ranges', () => {
  const grid = [{}, { N0h: 2, P: 4, a: 0.5, B: 10, fc: 10, f0: 1, W: 6, L: 2 }, { N0h: 0.1, P: 0.5, a: 20, B: 0.5, fc: 0.5, f0: 10, W: 0.5, L: 0.05 }, { N0h: 0.7, P: 1.3, a: 3.5, B: 2.5, fc: 1.5, f0: 2.5, W: 4, L: 0.6 }];
  for (const x of Object.keys(INPUTS)) for (const f of Object.keys(FILTERS)) for (const p of grid) {
    const X = inputModel(x, p), F = filterModel(f, p), c = outputPower(X, F), n = outputPowerNumeric(X, F);
    close(c, n, 2e-6 * Math.max(1, c), `${x}/${f} ${JSON.stringify(p)}`);
  }
});

test('output power: hand values', () => {
  // white through RC: (N₀/2)πf_c; N₀/2 = 0.4, f_c = 4 → 1.6π
  close(outputPower(inputModel('white', { N0h: 0.4 }), filterModel('rc', { fc: 4 })), 1.6 * Math.PI, 1e-12);
  // white through the moving average: (N₀/2)/L
  close(outputPower(inputModel('white', { N0h: 0.5 }), filterModel('ma', { L: 0.25 })), 2, 1e-12);
  // exponential through RC: P b/(a + b) with b = 2πf_c; a = 2π, f_c = 1 → P/2
  close(outputPower(inputModel('exp', { P: 3, a: 2 * Math.PI }), filterModel('rc', { fc: 1 })), 1.5, 1e-12);
  // a bandlimited input inside a wider band-pass keeps (P/B)(B − f₁) of its power
  close(outputPower(inputModel('band', { P: 2, B: 4 }), filterModel('bp', { f0: 5, W: 6 })), 2 * (4 - 2) / 4, 1e-12);
  // a band-pass that reaches f = 0 has H(0) = 1
  assert.equal(filterModel('bp', { f0: 1, W: 4 }).H0, 1); assert.equal(filterModel('bp', { f0: 5, W: 2 }).H0, 0);
});

test('noise-equivalent bandwidths, and the RC output autocorrelation from h ∗ h̃', () => {
  close(filterModel('rc', { fc: 3 }).BN, 1.5 * Math.PI, 1e-12); close(filterModel('ma', { L: 0.4 }).BN, 1.25, 1e-12); close(filterModel('bp', { f0: 6, W: 2.5 }).BN, 2.5, 1e-12);
  // ∫|H|² df by plain trapezoid, independent of the engine's closed forms
  close(2 * trap(f => 1 / (1 + (f / 2) ** 2), 0, 2e4, 2e6) + 2 * 4 / 2e4, Math.PI * 2, 1e-4);
  // RC: h(t) = (1/RC)e^{−t/RC}; (h ∗ h̃)(τ) = ∫ h(t+τ)h(t) dt = e^{−|τ|/RC}/(2RC). With N₀/2 = 0.4, f_c = 4: R_Y(0) = 0.4/(2RC)
  const RC = 1 / (2 * Math.PI * 4), h = t => (t >= 0 ? Math.exp(-t / RC) / RC : 0);
  for (const tau of [0, 0.01, 0.05]) close(trap(t => h(t + tau) * h(t), 0, 2, 400000), Math.exp(-tau / RC) / (2 * RC), 1e-3 * Math.exp(-tau / RC) / (2 * RC), `τ=${tau}`);
  close(0.4 / (2 * RC), outputPower(inputModel('white', { N0h: 0.4 }), filterModel('rc', { fc: 4 })), 1e-12);
});

test('Si and the integral of sinc² match known values', () => {
  close(Si(Math.PI), 1.851937051982466, 1e-10); close(Si(1e3), Math.PI / 2 - Math.cos(1e3) / 1e3 - Math.sin(1e3) / 1e6, 1e-6);
  close(sincSqIntegral(200), 0.5 - 1 / (2 * Math.PI ** 2 * 200), 1e-5);
});

test('discrete time: AR(1) R_Y is σ² Σ h[n+k]h[n], the moving average is a triangle, |H|² matches the spectrum', () => {
  const s2 = 0.8, D = dtFilter('ar', { a: -0.6 });
  for (const k of [0, 1, 2, 5]) { let s = 0; for (let n = 0; n < 400; n++) s += D.h(n + k) * D.h(n); close(D.RY(k, s2), s2 * s, 1e-12, `k=${k}`); }
  close(D.H2(0), 1 / 1.6 ** 2, 1e-12); close(D.H2(Math.PI), 1 / 0.4 ** 2, 1e-12);
  // R_Y[k] = (1/2π)∫ σ²|H|² e^{jωk} dω
  for (const k of [0, 3]) close(trap(w => s2 * D.H2(w) * Math.cos(w * k), -Math.PI, Math.PI, 20000) / (2 * Math.PI), D.RY(k, s2), 1e-9);
  const M = dtFilter('ma', { L: 6 });
  assert.deepEqual([0, 1, 5, 6, 9].map(k => M.RY(k, 1.2)), [1.2 * 6 / 36, 1.2 * 5 / 36, 1.2 / 36, 0, 0]);
  close(trap(w => M.H2(w), -Math.PI, Math.PI, 20000) / (2 * Math.PI), 1 / 6, 1e-9);
  assert.throws(() => dtFilter('ar', { a: 1 }), RangeError); assert.throws(() => dtFilter('ma', { L: 2.5 }), RangeError);
});

test('simulation: seeded, and the empirical R_Y approaches the theory for a long path', () => {
  const a = simulatePath('ar', { a: 0.6 }, 1.5, 8000, 11), b = simulatePath('ar', { a: 0.6 }, 1.5, 8000, 11);
  assert.deepEqual(a.emp, b.emp);
  for (const k of [0, 1, 2]) close(a.emp[k], a.theory[k], 0.12 * a.theory[0], `k=${k}`);
  const m = simulatePath('ma', { L: 4 }, 0.5, 8000, 3);
  close(m.emp[0], 0.125, 0.015); close(m.emp[6], 0, 0.015); close(m.cross1, 0.125, 1e-12);
});

test('FFT equals the direct DFT', () => {
  const x = [0.3, -1.2, 2.5, 0.7, -0.4, 1.1, 0, -2.2], re = Float64Array.from(x), im = new Float64Array(8); fft(re, im);
  for (let m = 0; m < 8; m++) { let r = 0, i = 0; x.forEach((v, n) => { r += v * Math.cos(2 * Math.PI * m * n / 8); i -= v * Math.sin(2 * Math.PI * m * n / 8); }); close(re[m], r, 1e-12); close(im[m], i, 1e-12); }
});

test('resonance: R from Yule–Walker equals the inverse transform of S; the periodogram mean is the Fejér-smoothed R', () => {
  const A = resonance(0.85, 0.4 * Math.PI, 1);
  for (const k of [0, 1, 2, 7]) close(A.R(k), trap(w => A.S(w) * Math.cos(w * k), -Math.PI, Math.PI, 40000) / (2 * Math.PI), 1e-8, `k=${k}`);
  close(periodogramMean(A, 4096, 0.4 * Math.PI), A.S(0.4 * Math.PI), 0.02 * A.S(0.4 * Math.PI));
});

test('Bartlett: the relative variance is near 1 for one periodogram and falls like 1/K', () => {
  const A = resonance(0.8, 0.3 * Math.PI), seeds = [1, 2, 3, 4, 5, 6, 7, 8];
  const mean = K => seeds.reduce((s, sd) => s + bartlett(A, resonanceRecord(A, sd), K).relVar, 0) / seeds.length;
  close(mean(1), 1, 0.15); close(mean(8) * 8, 1, 0.25); close(mean(32) * 32, 1, 0.4);
  const B = bartlett(A, resonanceRecord(A, 1), 4); assert.equal(B.N, 512); assert.equal(B.bins.length, 257); close(B.resolution, 2 * Math.PI / 512, 1e-15);
  assert.deepEqual(K_CHOICES, [1, 2, 4, 8, 16, 32, 64]);
  assert.throws(() => bartlett(A, resonanceRecord(A, 1), 3), RangeError);
});

test('practice: answers, grading and the answer key', () => {
  const types = new Set();
  for (let s = 1; s < 200; s++) {
    const P = practiceProblem(s); types.add(P.type);
    assert.deepEqual(grade(P.answers, answerKey(P)), [true, true, true, true]);
    assert.deepEqual(grade(P.answers, ['', 'x', String(P.answers.noise + 1), String(P.answers.ry0 * 1.01)]), [false, false, false, false]);
    close(P.answers.ry0, (P.mu * P.H0) ** 2 + P.answers.noise, 1e-12);
  }
  assert.equal(types.size, 4);
  assert.equal(parseAnswer('3/4'), 0.75); assert.equal(parseAnswer('−0.5'), -0.5);
  assert.deepEqual(PRACTICE_FIELDS.map(f => f.id), ['ans-h2', 'ans-bn', 'ans-noise', 'ans-ry0']);
});
