import test from 'node:test';
import assert from 'node:assert/strict';
import { FAMILIES, model, numericPower, sinc, simpson, BAND_PRESETS, bandPower, bandPowerNumeric, ar1, averagedPeriodogram, practiceProblem, grade, answerKey, parseAnswer } from '../site/visualizations/psd-engine.js';

const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);
// Independent transform: S(f) = ∫ R(τ) cos(2πfτ) dτ for a real even R, by a plain trapezoid rule on [−L, L].
function cosineTransform(R, f, L, n) {
  const h = 2 * L / n; let s = 0;
  for (let i = 0; i <= n; i++) { const t = -L + i * h, w = i === 0 || i === n ? 0.5 : 1; s += w * R(t) * Math.cos(2 * Math.PI * f * t); }
  return s * h;
}

test('the closed-form S_X of each integrable family is the Fourier transform of its R_X', () => {
  const cases = [['exp', { P: 2.5, a: 1.7 }, 30], ['dcos', { P: 1.2, a: 2.2, f0: 1.4 }, 25], ['tri', { P: 3, T: 0.8 }, 0.8]];
  for (const [k, p, L] of cases) {
    const M = model(k, p);
    for (const f of [0, 0.3, 1, 1.4, 2.6, 5]) close(M.S(f), cosineTransform(M.R, f, L, 200000), 2e-5, `${k} f=${f}`);
  }
  // hand values: exponential S(0) = 2P/a; triangle S(0) = PT and zeros at f = m/T
  close(model('exp', { P: 2, a: 4 }).S(0), 1, 1e-15); close(model('tri', { P: 3, T: 0.8 }).S(0), 2.4, 1e-15);
  for (const m of [1, 2, 3]) close(model('tri', { P: 3, T: 0.8 }).S(m / 0.8), 0, 1e-15);
});

test('bandlimited white noise: the inverse transform of the flat band is P sinc(2Bτ)', () => {
  const M = model('band', { P: 1.6, B: 2.5 });
  close(M.N0half, 0.32, 1e-15);
  for (const t of [0, 0.1, 0.2, 0.37, 1.1]) {
    const inv = simpson(f => M.S(f) * Math.cos(2 * Math.PI * f * t), -2.5, 2.5, 4000);
    close(inv, M.R(t), 1e-9, `τ=${t}`);
  }
  for (const k of [1, 2, 5]) close(M.R(k / 5), 0, 1e-12, `zero at k/(2B), k=${k}`);
  close(sinc(0), 1, 0); close(sinc(0.5), 2 / Math.PI, 1e-15);
});

test('random-phase sinusoid: R(τ) = (A²/2)cos(2πf₀τ) by averaging over the phase, lines of weight A²/4', () => {
  const A = 1.8, f0 = 1.3, M = model('sine', { P: A * A / 2, f0 });
  close(M.A, A, 1e-12);
  for (const [t, tau] of [[0.2, 0.15], [1.1, 0.5], [0, 1 / f0]]) {
    const avg = simpson(th => A * Math.cos(2 * Math.PI * f0 * (t + tau) + th) * A * Math.cos(2 * Math.PI * f0 * t + th), 0, 2 * Math.PI, 2000) / (2 * Math.PI);
    close(M.R(tau), avg, 1e-12);
  }
  assert.deepEqual(M.lines.map(l => l.f), [-f0, f0]); for (const l of M.lines) close(l.w, A * A / 4, 1e-12);
  assert.equal(M.density, false); assert.equal(M.integrable, false);
  assert.deepEqual(model('sine', { P: 2, f0: 0 }).lines, [{ f: 0, w: 2 }]);
});

test('the numerical area under S_X equals R_X(0) for every family, across the parameter ranges', () => {
  const grid = [{}, { P: 4, a: 0.5, f0: 5, T: 0.2, B: 0.5 }, { P: 0.5, a: 10, f0: 0, T: 3, B: 5 }, { P: 1.3, a: 1.1, f0: 2.7, T: 1.7, B: 3.3 }];
  for (const k of Object.keys(FAMILIES)) for (const p of grid) { const M = model(k, p); close(numericPower(M), M.R(0), 1e-6, `${k} ${JSON.stringify(p)}`); close(M.power, M.R(0), 1e-15); }
});

test('the autocorrelation properties hold for the families: symmetry, peak at 0, nonnegative-definite matrices', () => {
  for (const k of Object.keys(FAMILIES)) {
    const M = model(k, { P: 1.7, a: 1.3, f0: 1.1, T: 0.9, B: 1.2 }), ts = [0, 0.13, 0.4, 0.77, 1.3, 2.1];
    for (const t of ts) { close(M.R(-t), M.R(t), 1e-15, k); assert.ok(Math.abs(M.R(t)) <= M.R(0) + 1e-12, k); }
    // Gram matrix [R(tᵢ − tₖ)]: all leading principal minors ≥ 0 (Cholesky without failure, up to round-off)
    const n = ts.length, G = ts.map(a => ts.map(b => M.R(a - b))), L = G.map(r => r.map(() => 0));
    for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
      let s = G[i][j]; for (let m = 0; m < j; m++) s -= L[i][m] * L[j][m];
      if (i === j) { assert.ok(s >= -1e-9, `${k} pivot ${i}: ${s}`); L[i][i] = Math.sqrt(Math.max(s, 0)); } else L[i][j] = L[j][j] > 1e-12 ? s / L[j][j] : 0;
    }
  }
  // the rectangle on [−1, 1] is even and peaks at 0 but its transform 2 sinc(2f) is negative at f = 0.7
  assert.ok(cosineTransform(t => (Math.abs(t) <= 1 ? 1 : 0), 0.7, 1, 20000) < -0.4);
});

test('band power: closed form, quadrature and the limits agree', () => {
  for (const k of Object.keys(BAND_PRESETS)) {
    const pre = BAND_PRESETS[k], M = model(pre.family, pre.params);
    for (const [a, b] of [[0, 1], [1, 3], [2.4, 2.6], [3.5, 9], [0, 10], [4, 4]]) close(bandPower(M, a, b), bandPowerNumeric(M, a, b), 1e-9, `${k} [${a}, ${b}]`);
    close(bandPower(M, 0, 1e9), M.power, 1e-8, `${k} whole axis`);
  }
  // hand values: bandlimited white N₀/2 = 0.25, B = 4: [1, 3] → 2·0.25·2 = 1; exponential P = 2, a = 4: [0, a/(2π)] → (2P/π)(π/4) = P/2
  close(bandPower(model('band', { P: 2, B: 4 }), 1, 3), 1, 1e-15);
  close(bandPower(model('exp', { P: 2, a: 4 }), 0, 4 / (2 * Math.PI)), 1, 1e-12);
  assert.equal(bandPower(model('sine', { P: 2, f0: 2.5 }), 2.5, 2.5), 2); assert.equal(bandPower(model('sine', { P: 2, f0: 2.5 }), 2.6, 9), 0);
  assert.throws(() => bandPower(model('exp', {}), 3, 1), RangeError); assert.throws(() => bandPower(model('tri', {}), 0, 1), RangeError);
});

test('AR(1): R_X from the recursion, S_X as the DTFT of R_X, and power as the average of S_X', () => {
  for (const [a, s2] of [[0.8, 0.6], [-0.65, 1.3], [0.2, 0.25]]) {
    const A = ar1(a, s2);
    close(A.R0, a * a * A.R0 + s2, 1e-12); for (let k = 1; k < 6; k++) close(A.R(k), a * A.R(k - 1), 1e-12);
    for (const w of [0, 0.4, 1.3, Math.PI]) { let s = A.R(0); for (let k = 1; k < 600; k++) s += 2 * A.R(k) * Math.cos(w * k); close(A.S(w), s, 1e-9, `a=${a} ω=${w}`); }
    close(simpson(A.S, -Math.PI, Math.PI, 20000) / (2 * Math.PI), A.R0, 1e-9);
  }
  assert.throws(() => ar1(1, 1), RangeError); assert.throws(() => ar1(0.5, 0), RangeError);
});

test('averaged periodogram: reproducible, Parseval, and centred on the smoothed spectrum', () => {
  const a = 0.8, s2 = 0.6, N = 64, K = 16, A = ar1(a, s2);
  assert.deepEqual(averagedPeriodogram(a, s2, N, K, 9), averagedPeriodogram(a, s2, N, K, 9));
  const one = averagedPeriodogram(a, s2, N, K, 9);
  assert.equal(one.bins.length, N); assert.ok(one.bins.every((b, i) => i === 0 || b.w > one.bins[i - 1].w)); close(one.bins.at(-1).w, Math.PI, 1e-12);
  close(one.bins.reduce((t, b) => t + b.S, 0) / N, one.meanSquare, 1e-9, 'Parseval');
  // E[periodogram at 0] = Σ_{|k|<N} (1 − |k|/N) R[k]; over 300 seeds the sample mean is within 4 standard errors
  let smooth = A.R0; for (let k = 1; k < N; k++) smooth += 2 * (1 - k / N) * A.R(k);
  const runs = Array.from({ length: 300 }, (_, i) => averagedPeriodogram(a, s2, N, K, i + 1));
  const m0 = runs.reduce((t, r) => t + r.at0, 0) / runs.length, sd0 = Math.sqrt(runs.reduce((t, r) => t + (r.at0 - m0) ** 2, 0) / (runs.length - 1));
  assert.ok(Math.abs(m0 - smooth) < 4 * sd0 / Math.sqrt(runs.length), `${m0} vs ${smooth}`);
  const ms = runs.reduce((t, r) => t + r.meanSquare, 0) / runs.length; close(ms, A.R0, 0.05);
  assert.throws(() => averagedPeriodogram(a, s2, 2, 1, 1), RangeError);
});

test('practice answers agree with independent quadrature, and grading accepts the key only', () => {
  const seen = new Set();
  for (let s = 1; s <= 300; s++) {
    const P = practiceProblem(s), A = P.answers; seen.add(P.type);
    let band;
    if (P.type === 'exp') { band = 2 * simpson(f => 2 * P.a * P.c / (P.a ** 2 + (2 * Math.PI * f) ** 2), P.f1, P.f2, 4000); close(A.power, P.c, 0); }
    else if (P.type === 'band') { band = 2 * simpson(f => (f <= P.B ? P.h : 0), P.f1, Math.min(P.f2, P.B), 2000) * (P.f1 < P.B ? 1 : 0); close(A.power, 2 * P.h * P.B, 1e-12); }
    else { band = simpson(w => P.s2 / (1 - 2 * P.a * Math.cos(w) + P.a ** 2), P.w1, P.w2, 20000) / Math.PI; close(A.power, P.s2 / (1 - P.a ** 2), 1e-12); }
    close(A.band, band, 1e-8, `seed ${s} ${P.type}`);
    assert.deepEqual(grade(A, answerKey(P)), [true, true, true]);
    assert.deepEqual(grade(A, ['', 'abc', String(A.band + 0.01 + 0.002 * Math.abs(A.band))]), [false, false, false]);
  }
  assert.deepEqual([...seen].sort(), ['ar1', 'band', 'exp']);
  close(parseAnswer('3/4'), 0.75, 0); close(parseAnswer('−0.5'), -0.5, 0); assert.ok(Number.isNaN(parseAnswer('')));
});

test('invalid parameters are rejected', () => {
  assert.throws(() => model('nope', {}), RangeError); assert.throws(() => model('exp', { a: 0 }), RangeError); assert.throws(() => model('band', { B: 9 }), RangeError);
});
