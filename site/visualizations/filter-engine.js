/** Filtering wide-sense stationary processes and basic spectral estimation: pure mathematics, no DOM.
 *  Conventions (stated once on the page, the same as the power-spectral-density lesson): R_X(τ) = E[X(t+τ)X(t)*];
 *  continuous time S_X(f) = ∫ R_X(τ) e^{−j2πfτ} dτ with f in Hz; discrete time S_X(e^{jω}) = Σ_k R_X[k] e^{−jωk}
 *  with ω in rad/sample. Spectra are two-sided. For a stable LTI filter h with H(f) = ∫ h(t) e^{−j2πft} dt,
 *  S_Y = |H|² S_X, and the output power is R_Y(0) = ∫ |H(f)|² S_X(f) df. */
import { createUniform, createNormal } from './prng.js';

const TWO_PI = 2 * Math.PI;
/** sinc(x) = sin(πx)/(πx), sinc(0) = 1. */
export const sinc = x => (Math.abs(x) < 1e-12 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x));

/** Composite Simpson rule on [a, b] with n (even) panels. */
export function simpson(g, a, b, n = 2000) {
  if (b === a) return 0;
  if (n % 2) n++;
  const h = (b - a) / n; let s = g(a) + g(b);
  for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * g(a + i * h);
  return s * h / 3;
}
/** Sine integral Si(x) = ∫₀ˣ sin(t)/t dt, by Simpson quadrature with a fine fixed step. */
export function Si(x) {
  if (x === 0) return 0;
  const n = Math.max(400, 2 * Math.ceil(Math.abs(x) * 40));
  return simpson(t => (Math.abs(t) < 1e-12 ? 1 : Math.sin(t) / t), 0, x, n);
}
/** ∫₀ˣ sinc²(u) du = Si(2πx)/π − sin²(πx)/(π²x), from one integration by parts. */
export const sincSqIntegral = x => (x === 0 ? 0 : Si(TWO_PI * x) / Math.PI - Math.sin(Math.PI * x) ** 2 / (Math.PI ** 2 * x));

// ---------------------------------------------------------------- continuous-time inputs and filters

/** Input spectra (continuous time, f in Hz). */
export const INPUTS = {
  white: { label: 'White: S_X(f) = N₀/2', uses: ['N0h'] },
  exp: { label: 'First-order coloured: R_X(τ) = P e^(−a|τ|)', uses: ['P', 'a'] },
  band: { label: 'Lowpass (bandlimited): S_X(f) = P/(2B) for |f| ≤ B', uses: ['P', 'B'] },
};
/** Filters, each with peak gain max |H(f)|² = 1. */
export const FILTERS = {
  rc: { label: 'RC lowpass: |H(f)|² = 1/(1 + (f/f_c)²)', uses: ['fc'] },
  bp: { label: 'Ideal band-pass: |H(f)|² = 1 for ||f| − f₀| ≤ W/2', uses: ['f0', 'W'] },
  ma: { label: 'Moving average: h(t) = 1/L on [0, L]', uses: ['L'] },
};
export const PARAM_RANGES = { N0h: [0.1, 2], P: [0.5, 4], a: [0.5, 20], B: [0.5, 10], fc: [0.5, 10], f0: [1, 10], W: [0.5, 6], L: [0.05, 2] };
const IN_DEFAULTS = { N0h: 0.4, P: 2, a: 6, B: 4 }, FILTER_DEFAULTS = { fc: 2, f0: 5, W: 2, L: 0.25 };

function check(table, key, p) {
  if (!table[key]) throw new RangeError(`unknown key ${key}`);
  for (const k of table[key].uses) {
    const v = p[k], [lo, hi] = PARAM_RANGES[k];
    if (!Number.isFinite(v) || v < lo - 1e-12 || v > hi + 1e-12) throw new RangeError(`${k} = ${v} is outside [${lo}, ${hi}]`);
  }
}

/** An input model: its density S(f), autocorrelation R(τ) where it is a function, and its power (+∞ for white noise). */
export function inputModel(key, params) {
  const p = { ...IN_DEFAULTS, ...params }; check(INPUTS, key, p);
  const { N0h, P, a, B } = p;
  switch (key) {
    case 'white': return { key, p, power: Infinity, S: () => N0h, R: null };
    case 'exp': return { key, p, power: P, S: f => 2 * a * P / (a * a + (TWO_PI * f) ** 2), R: t => P * Math.exp(-a * Math.abs(t)) };
    case 'band': return { key, p, power: P, S: f => (Math.abs(f) <= B * (1 + 1e-12) ? P / (2 * B) : 0), R: t => P * sinc(2 * B * t) };
    default: throw new RangeError(key);
  }
}

/** A filter model: |H(f)|², H(0), ∫|H|² df, the noise-equivalent bandwidth and, for the band-pass, its edges on f ≥ 0. */
export function filterModel(key, params) {
  const p = { ...FILTER_DEFAULTS, ...params }; check(FILTERS, key, p);
  const { fc, f0, W, L } = p;
  let F;
  switch (key) {
    case 'rc': F = { H2: f => 1 / (1 + (f / fc) ** 2), H0: 1, energy: Math.PI * fc }; break;
    case 'bp': {
      // ||f| − f₀| ≤ W/2 on f ≥ 0 is [max(0, f₀ − W/2), f₀ + W/2]
      const f1 = Math.max(0, f0 - W / 2), f2 = f0 + W / 2;
      F = { H2: f => (Math.abs(f) >= f1 && Math.abs(f) <= f2 ? 1 : 0), H0: f1 === 0 ? 1 : 0, energy: 2 * (f2 - f1), f1, f2, clipped: f0 < W / 2 }; break;
    }
    case 'ma': F = { H2: f => sinc(f * L) ** 2, H0: 1, energy: 1 / L }; break;
    default: throw new RangeError(key);
  }
  const peak = 1;
  return { key, p, peak, ...F, BN: F.energy / (2 * peak) };
}

/** Output power R_Y(0) = ∫ |H|² S_X df in closed form (Si evaluated by quadrature for the lowpass input through the
 *  moving average). White noise gives (N₀/2)∫|H|² df. */
export function outputPower(X, F) {
  const { N0h, P, a, B } = X.p, { fc, L } = F.p;
  if (X.key === 'white') return N0h * F.energy;
  if (X.key === 'exp') {
    if (F.key === 'rc') { const b = TWO_PI * fc; return P * b / (a + b); }
    if (F.key === 'bp') return (2 * P / Math.PI) * (Math.atan(TWO_PI * F.f2 / a) - Math.atan(TWO_PI * F.f1 / a));
    const x = a * L; return (2 * P / (x * x)) * (x - 1 + Math.exp(-x));
  }
  if (F.key === 'rc') return P * (fc / B) * Math.atan(B / fc);
  if (F.key === 'bp') return (P / B) * (Math.min(F.f2, B) - Math.min(F.f1, B));
  return (P / (B * L)) * sincSqIntegral(B * L);
}

/** The same power by quadrature of |H|² S_X, independent of the closed forms above. */
export function outputPowerNumeric(X, F) {
  const g = f => F.H2(f) * X.S(f);
  if (F.key === 'bp') { const hi = X.key === 'band' ? Math.min(F.f2, X.p.B) : F.f2; return hi > F.f1 ? 2 * simpson(g, F.f1, hi, 4000) : 0; }
  if (F.key === 'rc') {
    // f = f_c tan u: |H|² df = f_c du, so ∫₀^∞ |H|² S df = f_c ∫₀^{π/2} S(f_c tan u) du.
    const fc = F.p.fc, h = u => (u >= Math.PI / 2 - 1e-15 ? X.S(Infinity) || 0 : X.S(fc * Math.tan(u)));
    if (X.key === 'band') return 2 * simpson(g, 0, X.p.B, 4000);
    return 2 * fc * simpson(h, 0, Math.PI / 2, 20000);
  }
  // moving average: x = fL, ∫₀^∞ sinc²(fL) S(f) df = (1/L) ∫₀^∞ sinc²(x) S(x/L) dx
  const L = F.p.L, K = 400;
  if (X.key === 'band') { const top = X.p.B * L; return (2 / L) * simpson(x => sinc(x) ** 2 * X.S(x / L), 0, top, 4000); }
  const body = simpson(x => sinc(x) ** 2 * X.S(x / L), 0, K, 40 * K);
  const tail = X.key === 'white' ? X.p.N0h / (2 * Math.PI ** 2 * K) : 0; // ∫_K^∞ sinc² ≈ 1/(2π²K); the coloured tail is below 1e-8
  return (2 / L) * (body + tail);
}

// ---------------------------------------------------------------- discrete time: AR(1) and moving average

export const DT_FILTERS = {
  ar: { label: 'AR(1): H(z) = 1/(1 − a z⁻¹)', uses: ['a'] },
  ma: { label: 'Moving average: h[n] = 1/L for 0 ≤ n < L', uses: ['L'] },
};
/** A discrete-time filter: h[n], |H(e^{jω})|², and the theoretical output autocorrelation for white input of variance σ². */
export function dtFilter(key, { a = 0.7, L = 5 } = {}) {
  if (key === 'ar') {
    if (!(Math.abs(a) < 1)) throw new RangeError('|a| < 1 is needed for a stable filter');
    return { key, a, h: n => (n >= 0 ? a ** n : 0), H2: w => 1 / (1 - 2 * a * Math.cos(w) + a * a), RY: (k, s2) => s2 * a ** Math.abs(k) / (1 - a * a), H0: 1 / (1 - a) };
  }
  if (key === 'ma') {
    if (!Number.isInteger(L) || L < 1) throw new RangeError('L must be a positive integer');
    return { key, L, h: n => (n >= 0 && n < L ? 1 / L : 0), H2: w => (Math.abs(Math.sin(w / 2)) < 1e-12 ? 1 : (Math.sin(L * w / 2) / (L * Math.sin(w / 2))) ** 2), RY: (k, s2) => (Math.abs(k) < L ? s2 * (L - Math.abs(k)) / (L * L) : 0), H0: 1 };
  }
  throw new RangeError(`unknown filter ${key}`);
}

/** One seeded path: white Gaussian input W[n] of variance σ², output Y = h ∗ W in steady state, and the biased
 *  empirical autocorrelation (1/N) Σ_n y[n+k] y[n] for k = 0 … maxLag. */
export function simulatePath(key, params, s2, N, seed, maxLag = 20) {
  if (!(s2 > 0)) throw new RangeError('σ² must be positive');
  if (!Number.isInteger(N) || N < 2 * maxLag) throw new RangeError('N is too short');
  const D = dtFilter(key, params), z = createNormal(seed >>> 0), sd = Math.sqrt(s2), burn = 400;
  const w = new Float64Array(N + burn); for (let n = 0; n < w.length; n++) w[n] = sd * z();
  const yAll = new Float64Array(N + burn);
  if (key === 'ar') { for (let n = 0; n < yAll.length; n++) yAll[n] = (n ? D.a * yAll[n - 1] : 0) + w[n]; }
  else { for (let n = 0; n < yAll.length; n++) { let s = 0; for (let m = 0; m < D.L && m <= n; m++) s += w[n - m]; yAll[n] = s / D.L; } }
  const x = w.slice(burn), y = yAll.slice(burn);
  const emp = Array.from({ length: maxLag + 1 }, (_, k) => { let s = 0; for (let n = 0; n + k < N; n++) s += y[n + k] * y[n]; return s / N; });
  const cross = k => { let s = 0; for (let n = 0; n + k < N; n++) s += y[n + k] * x[n]; return s / N; };
  return { D, x, y, emp, theory: emp.map((_, k) => D.RY(k, s2)), crossEmp1: cross(1), cross1: s2 * D.h(1) };
}

// ---------------------------------------------------------------- spectral estimation

/** In-place radix-2 FFT of (re, im), length a power of two: X[m] = Σ_n x[n] e^{−j2πmn/N}. */
export function fft(re, im) {
  const n = re.length; if (n & (n - 1)) throw new RangeError('length must be a power of two');
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -TWO_PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k], a = i + k + len / 2, vr = re[a] * cr - im[a] * ci, vi = re[a] * ci + im[a] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi; re[a] = ur - vr; im[a] = ui - vi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

/** A resonant AR(2) process, white noise of variance σ² through 1/(1 − 2r cos θ z⁻¹ + r² z⁻²), 0 < r < 1:
 *  S(e^{jω}) = σ²/|1 − 2r cos θ e^{−jω} + r² e^{−j2ω}|², and R[k] from the Yule–Walker recursion. */
export function resonance(r, theta, s2 = 1) {
  if (!(r > 0 && r < 1)) throw new RangeError('0 < r < 1 is needed for stability');
  const p1 = 2 * r * Math.cos(theta), p2 = -r * r;
  const R0 = s2 * (1 - p2) / ((1 + p2) * ((1 - p2) ** 2 - p1 * p1)), R1 = p1 * R0 / (1 - p2);
  const Rcache = [R0, R1];
  const R = k => { k = Math.abs(k); while (Rcache.length <= k) { const n = Rcache.length; Rcache.push(p1 * Rcache[n - 1] + p2 * Rcache[n - 2]); } return Rcache[k]; };
  const S = w => { const re = 1 - p1 * Math.cos(w) - p2 * Math.cos(2 * w), im = p1 * Math.sin(w) + p2 * Math.sin(2 * w); return s2 / (re * re + im * im); };
  return { r, theta, s2, p1, p2, R, S };
}
/** Mean of the length-N periodogram: Σ_{|k|<N} (1 − |k|/N) R[k] e^{−jωk}, the spectrum smoothed by the Fejér kernel. */
export function periodogramMean(A, N, w) { let s = A.R(0); for (let k = 1; k < N; k++) s += 2 * (1 - k / N) * A.R(k) * Math.cos(w * k); return s; }

export const RECORD = 2048;
export const K_CHOICES = [1, 2, 4, 8, 16, 32, 64];
/** One seeded record of RECORD samples of the resonance process (after a burn-in). */
export function resonanceRecord(A, seed, M = RECORD) {
  const z = createNormal(seed >>> 0), sd = Math.sqrt(A.s2), burn = 600, x = new Float64Array(M + burn);
  for (let n = 0; n < x.length; n++) x[n] = (n > 0 ? A.p1 * x[n - 1] : 0) + (n > 1 ? A.p2 * x[n - 2] : 0) + sd * z();
  return x.slice(burn);
}
/** Bartlett's method: K non-overlapping segments of length N = M/K, the periodogram of each at ω_m = 2πm/N for
 *  0 ≤ m ≤ N/2, averaged. relVar is the mean over 0 < m < N/2 of (P̄_m / E P̂_N(ω_m) − 1)², about 1/K. */
export function bartlett(A, x, K) {
  const M = x.length, N = M / K; if (!Number.isInteger(N) || N < 8) throw new RangeError('K must divide the record into segments of at least 8');
  const avg = new Float64Array(N / 2 + 1);
  for (let k = 0; k < K; k++) {
    const re = Float64Array.from(x.subarray(k * N, (k + 1) * N)), im = new Float64Array(N); fft(re, im);
    for (let m = 0; m <= N / 2; m++) avg[m] += (re[m] * re[m] + im[m] * im[m]) / N / K;
  }
  const bins = [], mean = []; let rv = 0;
  for (let m = 0; m <= N / 2; m++) { const w = TWO_PI * m / N, e = periodogramMean(A, N, w); bins.push({ w, P: avg[m] }); mean.push(e); if (m > 0 && m < N / 2) rv += (avg[m] / e - 1) ** 2; }
  return { K, N, bins, mean, relVar: rv / (N / 2 - 1), resolution: TWO_PI / N };
}

// ---------------------------------------------------------------- practice

const pick = (r, xs) => xs[Math.floor(r() * xs.length)];
/** A practice problem: a constant mean μ plus a zero-mean input through a filter. Answers: |H|² at one frequency,
 *  the noise-equivalent bandwidth, the output noise power ∫|H|² S df, and R_Y(0) = |μ H(0)|² + that power. */
export function practiceProblem(seed) {
  const r = createUniform(seed >>> 0), type = pick(r, ['rc-white', 'rc-exp', 'ma-white', 'bp-white']);
  let P;
  if (type === 'rc-white') {
    const h = pick(r, [0.3, 0.6, 1.2]), fc = pick(r, [1.5, 3, 8]), fq = pick(r, [1, 2.5, 4]), mu = pick(r, [0.5, 1, -2]);
    P = { type, h, fc, fq, mu, H0: 1, h2: 1 / (1 + (fq / fc) ** 2), bn: Math.PI * fc / 2, noise: h * Math.PI * fc };
  } else if (type === 'rc-exp') {
    const c = pick(r, [1.5, 2.5, 3]), a = pick(r, [4, 7, 10]), fc = pick(r, [0.5, 1, 2]), fq = pick(r, [0, 1, 3]), mu = pick(r, [0, 1.5, -1]), b = TWO_PI * fc;
    P = { type, c, a, fc, fq, mu, H0: 1, h2: 1 / (1 + (fq / fc) ** 2), bn: Math.PI * fc / 2, noise: c * b / (a + b) };
  } else if (type === 'ma-white') {
    const h = pick(r, [0.2, 0.45, 0.8]), L = pick(r, [0.1, 0.25, 0.4]), fq = pick(r, [1, 2, 3]), mu = pick(r, [1, -0.5, 3]);
    P = { type, h, L, fq, mu, H0: 1, h2: sinc(fq * L) ** 2, bn: 1 / (2 * L), noise: h / L };
  } else {
    const h = pick(r, [0.15, 0.5, 0.9]), f0 = pick(r, [20, 50, 60]), W = pick(r, [4, 10]), fq = f0 + pick(r, [0, W, -W / 4]), mu = pick(r, [2, -1]);
    P = { type, h, f0, W, fq, mu, H0: 0, h2: Math.abs(Math.abs(fq) - f0) <= W / 2 ? 1 : 0, bn: W, noise: h * 2 * W };
  }
  P.answers = { h2: P.h2, bn: P.bn, noise: P.noise, ry0: (P.mu * P.H0) ** 2 + P.noise };
  return P;
}

const minus = s => String(s).replace(/-/g, '−');
const fmt = (v, d = 4) => minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d));
const meanPart = P => (P.mu === 0 ? 'X(t) = N(t)' : `X(t) = ${minus(P.mu)} + N(t)`);
export function problemText(P) {
  const tail = `Find |H(f)|² at f = ${P.fq} Hz, the noise-equivalent bandwidth B_N, the output noise power ∫ |H(f)|² S_N(f) df, and R_Y(0) = E|Y(t)|².`;
  if (P.type === 'rc-white') return `${meanPart(P)}, where N is zero-mean white noise with S_N(f) = ${P.h} per Hz, drives an RC lowpass filter with H(f) = 1/(1 + jf/f_c), f_c = ${P.fc} Hz. ${tail}`;
  if (P.type === 'rc-exp') return `${meanPart(P)}, where N is zero-mean with R_N(τ) = ${P.c} e^(−${P.a}|τ|), τ in seconds, drives an RC lowpass filter with H(f) = 1/(1 + jf/f_c), f_c = ${P.fc} Hz. ${tail}`;
  if (P.type === 'ma-white') return `${meanPart(P)}, where N is zero-mean white noise with S_N(f) = ${P.h} per Hz, drives the moving average Y(t) = (1/L) ∫_{t−L}^{t} X(s) ds with L = ${P.L} s. ${tail}`;
  return `${meanPart(P)}, where N is zero-mean white noise with S_N(f) = ${P.h} per Hz, drives an ideal band-pass filter with gain 1 on ${P.f0 - P.W / 2} ≤ |f| ≤ ${P.f0 + P.W / 2} Hz and 0 elsewhere. ${tail}`;
}
export function solutionText(P) {
  const A = P.answers, ry = P.H0 ? `R_Y(0) = |μ H(0)|² + noise power = (${minus(P.mu)})² + ${fmt(A.noise)} = ${fmt(A.ry0)}.` : `H(0) = 0 blocks the mean, so R_Y(0) = noise power = ${fmt(A.ry0)}.`;
  if (P.type === 'rc-white' || P.type === 'rc-exp') return [
    `|H(f)|² = 1/(1 + (f/f_c)²) = 1/(1 + (${P.fq}/${P.fc})²) = ${fmt(A.h2)}.`,
    `∫ |H|² df = π f_c, so B_N = π f_c/2 = ${fmt(A.bn)} Hz.`,
    P.type === 'rc-white' ? `Noise power = (N₀/2) · π f_c = ${P.h} · π · ${P.fc} = ${fmt(A.noise)}.`
      : `With b = 2π f_c, ∫ |H|² S_N df = P b/(a + b) = ${P.c} · ${fmt(TWO_PI * P.fc)}/(${P.a} + ${fmt(TWO_PI * P.fc)}) = ${fmt(A.noise)}.`,
    ry];
  if (P.type === 'ma-white') return [
    `H(f) = e^(−jπfL) sinc(fL), so |H(f)|² = sinc²(${P.fq} · ${P.L}) = ${fmt(A.h2)}.`,
    `∫ |H|² df = ∫ |h|² dt = 1/L, so B_N = 1/(2L) = ${fmt(A.bn)} Hz.`,
    `Noise power = (N₀/2)/L = ${P.h}/${P.L} = ${fmt(A.noise)}.`,
    ry];
  return [
    `f = ${P.fq} Hz is ${A.h2 ? 'inside' : 'outside'} the passband, so |H(f)|² = ${A.h2}.`,
    `∫ |H|² df = 2W with W = ${P.W} Hz, so B_N = W = ${fmt(A.bn)} Hz.`,
    `Noise power = (N₀/2) · 2W = ${P.h} · ${2 * P.W} = ${fmt(A.noise)}.`,
    ry];
}

/** Parse a decimal or a fraction p/q (unicode minus allowed). */
export function parseAnswer(raw) {
  const s = String(raw).trim().replace(/−/g, '-');
  if (s === '') return NaN;
  const m = s.match(/^(-?\d*\.?\d+)\s*\/\s*(\d*\.?\d+)$/);
  return m ? Number(m[1]) / Number(m[2]) : Number(s);
}
const KEYS = ['h2', 'bn', 'noise', 'ry0'];
export function grade(answers, raw) {
  return KEYS.map((k, i) => { const v = parseAnswer(raw[i]); return Number.isFinite(v) && Math.abs(v - answers[k]) <= Math.max(1e-3, 1e-3 * Math.abs(answers[k])); });
}
/** One entry per answer control of the lesson practice form, in the order grade() reads raw. */
export const PRACTICE_FIELDS = [
  { id: 'ans-h2', label: '|H|² at the given frequency' },
  { id: 'ans-bn', label: 'Noise-equivalent bandwidth B_N (Hz)' },
  { id: 'ans-noise', label: 'Output noise power' },
  { id: 'ans-ry0', label: 'R_Y(0) = E|Y(t)|²' },
];
/** The raw strings, in PRACTICE_FIELDS order, that grade() accepts as fully correct. */
export function answerKey(P) { return KEYS.map(k => String(P.answers[k])); }
