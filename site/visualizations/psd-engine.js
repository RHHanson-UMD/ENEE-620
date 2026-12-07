/** Power spectral density of wide-sense stationary processes: pure mathematics, no DOM.
 *  Conventions (stated once on the page): R_X(τ) = E[X(t+τ)X(t)*]; continuous time
 *  S_X(f) = ∫ R_X(τ) e^{−j2πfτ} dτ with f in Hz, R_X(τ) = ∫ S_X(f) e^{j2πfτ} df; discrete time
 *  S_X(e^{jω}) = Σ_k R_X[k] e^{−jωk} with ω in rad/sample, R_X[k] = (1/2π) ∫_{−π}^{π} S_X(e^{jω}) e^{jωk} dω.
 *  S_X is two-sided: for a real process the power in the band f₁ ≤ |f| ≤ f₂ is 2∫_{f₁}^{f₂} S_X(f) df. */
import { createUniform, createNormal } from './prng.js';

const TWO_PI = 2 * Math.PI;
/** sinc(x) = sin(πx)/(πx), sinc(0) = 1. */
export const sinc = x => (Math.abs(x) < 1e-12 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x));

/** Composite Simpson rule on [a, b] with n (even) panels. */
export function simpson(g, a, b, n = 2000) {
  if (n % 2) n++;
  const h = (b - a) / n; let s = g(a) + g(b);
  for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * g(a + i * h);
  return s * h / 3;
}

// ---------------------------------------------------------------- continuous-time families

/** Autocorrelation families. Every family is parametrised by its power P = R_X(0). */
export const FAMILIES = {
  exp: { label: 'Exponential: R_X(τ) = P e^(−a|τ|)', uses: ['P', 'a'] },
  dcos: { label: 'Damped cosine: R_X(τ) = P e^(−a|τ|) cos(2πf₀τ)', uses: ['P', 'a', 'f0'] },
  tri: { label: 'Triangular: R_X(τ) = P (1 − |τ|/T)₊', uses: ['P', 'T'] },
  band: { label: 'Bandlimited white: S_X(f) = P/(2B) for |f| ≤ B', uses: ['P', 'B'] },
  sine: { label: 'Random-phase sinusoid: X(t) = A cos(2πf₀t + Θ)', uses: ['P', 'f0'] },
};
export const PARAM_RANGES = { P: [0.5, 4], a: [0.5, 10], f0: [0, 5], T: [0.2, 3], B: [0.5, 5] };

function check(key, p) {
  if (!FAMILIES[key]) throw new RangeError(`unknown family ${key}`);
  for (const k of FAMILIES[key].uses) {
    const v = p[k], [lo, hi] = PARAM_RANGES[k];
    if (!Number.isFinite(v) || v < lo - 1e-12 || v > hi + 1e-12) throw new RangeError(`${k} = ${v} is outside [${lo}, ${hi}]`);
  }
}

/** The model of one family: R(τ), the density part S(f) (0 where there is none), spectral lines, and flags. */
export function model(key, params) {
  const p = { P: 2, a: 3, f0: 2, T: 1, B: 2, ...params }; check(key, p);
  const { P, a, f0, T, B } = p, lor = (u) => 2 * a / (a * a + (TWO_PI * u) ** 2);
  switch (key) {
    case 'exp': return { key, p, power: P, R: t => P * Math.exp(-a * Math.abs(t)), S: f => P * lor(f), lines: [], density: true, integrable: true };
    case 'dcos': return { key, p, power: P, R: t => P * Math.exp(-a * Math.abs(t)) * Math.cos(TWO_PI * f0 * t), S: f => (P / 2) * (lor(f - f0) + lor(f + f0)), lines: [], density: true, integrable: true };
    case 'tri': return { key, p, power: P, R: t => P * Math.max(0, 1 - Math.abs(t) / T), S: f => P * T * sinc(f * T) ** 2, lines: [], density: true, integrable: true };
    case 'band': return { key, p, power: P, N0half: P / (2 * B), R: t => P * sinc(2 * B * t), S: f => (Math.abs(f) <= B ? P / (2 * B) : 0), lines: [], density: true, integrable: false };
    case 'sine': return { key, p, power: P, A: Math.sqrt(2 * P), R: t => P * Math.cos(TWO_PI * f0 * t), S: () => 0, lines: f0 === 0 ? [{ f: 0, w: P }] : [{ f: -f0, w: P / 2 }, { f: f0, w: P / 2 }], density: false, integrable: false };
    default: throw new RangeError(key);
  }
}

/** ∫ S_X(f) df over all f, by quadrature (plus the line weights). Independent of the closed-form power P. */
export function numericPower(M) {
  const lines = M.lines.reduce((s, l) => s + l.w, 0);
  if (!M.density) return lines;
  const { P, B } = M.p;
  if (M.key === 'band') return lines + simpson(M.S, -B, B, 200);
  if (M.key === 'tri') {
    // x = fT; ∫ S df = P ∫ sinc²(x) dx. Quadrature on |x| ≤ K (K an integer, so sin(πK) = 0), plus the tail
    // 2P ∫_K^∞ sinc²(x) dx = P/(π²K) + O(K⁻³) from one integration by parts.
    const K = 400;
    return lines + 2 * P * simpson(x => sinc(x) ** 2, 0, K, 40 * K) + P / (Math.PI ** 2 * K);
  }
  // Lorentzian shapes: f = tan u maps ℝ onto (−π/2, π/2) and leaves a smooth bounded integrand.
  const g = u => { const c = Math.cos(u); if (Math.abs(c) < 1e-15) return limitAtInfinity(M); const f = Math.tan(u); return M.S(f) / (c * c); };
  return lines + simpson(g, -Math.PI / 2, Math.PI / 2, 40000);
}
/** lim_{|f|→∞} S(f)(1 + f²) for the Lorentzian shapes: 2aP/(2π)². */
function limitAtInfinity(M) { return 2 * M.p.a * M.p.P / (TWO_PI * TWO_PI); }

// ---------------------------------------------------------------- band power

/** Fixed presets for the band-power figure (original numbers). */
export const BAND_PRESETS = {
  exp: { label: 'Exponential, P = 2, a = 4 s⁻¹', family: 'exp', params: { P: 2, a: 4 } },
  dcos: { label: 'Damped cosine, P = 1.5, a = 1.5 s⁻¹, f₀ = 3 Hz', family: 'dcos', params: { P: 1.5, a: 1.5, f0: 3 } },
  band: { label: 'Bandlimited white, N₀/2 = 0.25 per Hz, B = 4 Hz', family: 'band', params: { P: 2, B: 4 } },
  sine: { label: 'Random-phase sinusoid, A = 2, f₀ = 2.5 Hz', family: 'sine', params: { P: 2, f0: 2.5 } },
};

/** Power of a real WSS process in f₁ ≤ |f| ≤ f₂ (0 ≤ f₁ ≤ f₂), in closed form: 2∫_{f₁}^{f₂} S_X(f) df plus lines. */
export function bandPower(M, f1, f2) {
  if (!(f1 >= 0 && f2 >= f1)) throw new RangeError('need 0 ≤ f₁ ≤ f₂');
  const { P, a, f0, B } = M.p, at = (u) => Math.atan(TWO_PI * u / a);
  switch (M.key) {
    case 'exp': return (2 * P / Math.PI) * (at(f2) - at(f1));
    case 'dcos': { const F = f => (P / Math.PI) * (at(f - f0) + at(f + f0)); return F(f2) - F(f1); }
    case 'band': return (P / B) * (Math.min(f2, B) - Math.min(f1, B));
    case 'sine': return f0 >= f1 && f0 <= f2 ? P : 0;
    default: throw new RangeError(`no closed-form band power for ${M.key}`);
  }
}
/** The same band power by Simpson quadrature of the density, plus the lines inside the band. */
export function bandPowerNumeric(M, f1, f2) {
  const lines = M.lines.filter(l => Math.abs(l.f) >= f1 && Math.abs(l.f) <= f2).reduce((s, l) => s + l.w, 0);
  if (!M.density || f2 === f1) return lines;
  if (M.key === 'band') { const hi = Math.min(f2, M.p.B), lo = Math.min(f1, M.p.B); return lines + (hi > lo ? 2 * simpson(M.S, lo, hi, 200) : 0); }
  return lines + 2 * simpson(M.S, f1, f2, 4000);
}

// ---------------------------------------------------------------- discrete-time AR(1)

/** X[n] = aX[n−1] + W[n], |a| < 1, W white with variance σ², W[n] ⊥ X[m] for m < n, started in steady state. */
export function ar1(a, s2) {
  if (!(Math.abs(a) < 1)) throw new RangeError('|a| < 1 is needed for a stationary solution');
  if (!(s2 > 0)) throw new RangeError('σ² must be positive');
  const R0 = s2 / (1 - a * a);
  return { a, s2, R0, R: k => R0 * a ** Math.abs(k), S: w => s2 / (1 - 2 * a * Math.cos(w) + a * a) };
}

/** One path of K·N samples, cut into K segments of length N; the periodogram of each segment at ω_m = 2πm/N,
 *  averaged over segments. Bins are returned in increasing ω on (−π, π]. Seeded and reproducible. */
export function averagedPeriodogram(a, s2, N, K, seed) {
  if (!Number.isInteger(N) || N < 4 || !Number.isInteger(K) || K < 1) throw new RangeError('N ≥ 4 and K ≥ 1 must be integers');
  const z = createNormal(seed >>> 0), sd = Math.sqrt(s2), x = new Float64Array(N * K);
  x[0] = Math.sqrt(s2 / (1 - a * a)) * z();
  for (let n = 1; n < x.length; n++) x[n] = a * x[n - 1] + sd * z();
  const avg = new Float64Array(N), c = new Float64Array(N), s = new Float64Array(N);
  for (let n = 0; n < N; n++) { c[n] = Math.cos(TWO_PI * n / N); s[n] = Math.sin(TWO_PI * n / N); }
  for (let k = 0; k < K; k++) {
    const off = k * N;
    for (let m = 0; m < N; m++) {
      let re = 0, im = 0;
      for (let n = 0; n < N; n++) { const v = x[off + n], i = (m * n) % N; re += v * c[i]; im -= v * s[i]; }
      avg[m] += (re * re + im * im) / N / K;
    }
  }
  const bins = [];
  for (let m = 0; m < N; m++) { const w = TWO_PI * m / N; bins.push({ w: w > Math.PI + 1e-12 ? w - TWO_PI : w, S: avg[m] }); }
  bins.sort((p, q) => p.w - q.w);
  const meanSquare = x.reduce((t, v) => t + v * v, 0) / x.length;
  return { bins, meanSquare, at0: avg[0], N, K };
}

// ---------------------------------------------------------------- practice

const pick = (r, xs) => xs[Math.floor(r() * xs.length)];
const PI_LABEL = { 0: '0', [Math.PI / 4]: 'π/4', [Math.PI / 2]: 'π/2', [3 * Math.PI / 4]: '3π/4', [Math.PI]: 'π' };
/** (2/(1−a²)) arctan(((1+a)/(1−a)) tan(ω/2)), an antiderivative of 1/(1 − 2a cos ω + a²) on [0, π]. */
const arAnti = (a, w) => (w >= Math.PI - 1e-12 ? Math.PI / (1 - a * a) : (2 / (1 - a * a)) * Math.atan(((1 + a) / (1 - a)) * Math.tan(w / 2)));

/** A practice problem: the power R_X(0), the PSD at one frequency and the power in a band. */
export function practiceProblem(seed) {
  const r = createUniform(seed >>> 0), type = pick(r, ['exp', 'band', 'ar1']);
  if (type === 'exp') {
    const c = pick(r, [1.5, 2.5, 3, 4, 5]), a = pick(r, [2, 3, 5, 6]), fq = pick(r, [0, 0.5, 1]), [f1, f2] = pick(r, [[0, 1], [0.5, 2], [1, 3]]);
    const at = u => Math.atan(TWO_PI * u / a);
    return { type, c, a, fq, f1, f2, answers: { power: c, sAt: 2 * a * c / (a * a + (TWO_PI * fq) ** 2), band: (2 * c / Math.PI) * (at(f2) - at(f1)) } };
  }
  if (type === 'band') {
    const h = pick(r, [0.1, 0.25, 0.5, 0.75]), B = pick(r, [2, 5, 8, 10]), fq = pick(r, [0, 1, 3, 6, 9]), [f1, f2] = pick(r, [[0, 1], [1, 4], [3, 12], [6, 9]]);
    return { type, h, B, fq, f1, f2, answers: { power: 2 * h * B, sAt: Math.abs(fq) <= B ? h : 0, band: 2 * h * (Math.min(f2, B) - Math.min(f1, B)) } };
  }
  const a = pick(r, [0.3, 0.4, -0.5, 0.6, -0.7, 0.9]), s2 = pick(r, [0.5, 1, 2]), wq = pick(r, [0, Math.PI / 2, Math.PI]), [w1, w2] = pick(r, [[0, Math.PI / 2], [Math.PI / 2, Math.PI], [0, Math.PI / 4]]);
  return { type, a, s2, wq, w1, w2, answers: { power: s2 / (1 - a * a), sAt: s2 / (1 - 2 * a * Math.cos(wq) + a * a), band: (s2 / Math.PI) * (arAnti(a, w2) - arAnti(a, w1)) } };
}

const minus = s => String(s).replace(/-/g, '−');
const fmt = (v, d = 4) => minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d));
const piLabel = w => PI_LABEL[w] ?? fmt(w);
export function problemText(P) {
  if (P.type === 'exp') return `A real WSS process has R_X(τ) = ${P.c} e^(−${P.a}|τ|), τ in seconds. Find R_X(0), S_X(f) at f = ${P.fq} Hz, and the power in ${P.f1} ≤ |f| ≤ ${P.f2} Hz.`;
  if (P.type === 'band') return `Bandlimited white noise has S_X(f) = ${P.h} per Hz for |f| ≤ ${P.B} Hz and 0 elsewhere. Find R_X(0), S_X(f) at f = ${P.fq} Hz, and the power in ${P.f1} ≤ |f| ≤ ${P.f2} Hz.`;
  return `X[n] = ${minus(P.a)} X[n−1] + W[n], with W white, zero mean and variance ${P.s2}, in steady state. Find R_X[0], S_X(e^(jω)) at ω = ${piLabel(P.wq)}, and the power in ${piLabel(P.w1)} ≤ |ω| ≤ ${piLabel(P.w2)}.`;
}
export function solutionText(P) {
  const A = P.answers;
  if (P.type === 'exp') return [
    `R_X(0) = ${P.c}.`,
    `S_X(f) = 2aR_X(0)/(a² + (2πf)²) with a = ${P.a}, so S_X(${P.fq}) = ${fmt(A.sAt)}.`,
    `Power = 2∫ S_X(f) df over [${P.f1}, ${P.f2}] = (2·${P.c}/π)[arctan(2π·${P.f2}/${P.a}) − arctan(2π·${P.f1}/${P.a})] = ${fmt(A.band)}.`];
  if (P.type === 'band') return [
    `R_X(0) = ∫ S_X(f) df = ${P.h} · 2 · ${P.B} = ${fmt(A.power)}.`,
    `f = ${P.fq} Hz is ${Math.abs(P.fq) <= P.B ? 'inside' : 'outside'} the band |f| ≤ ${P.B}, so S_X(${P.fq}) = ${fmt(A.sAt)}.`,
    `Only the part of [${P.f1}, ${P.f2}] below ${P.B} Hz carries power, on both sides of 0: power = 2 · ${P.h} · ${fmt(Math.max(0, Math.min(P.f2, P.B) - Math.min(P.f1, P.B)), 2)} = ${fmt(A.band)}.`];
  return [
    `R_X[0] = σ²/(1 − a²) = ${P.s2}/(1 − ${fmt(P.a * P.a, 2)}) = ${fmt(A.power)}.`,
    `S_X(e^(jω)) = σ²/(1 − 2a cos ω + a²) = ${fmt(A.sAt)} at ω = ${piLabel(P.wq)}.`,
    `Power = (1/2π) · 2∫ S_X(e^(jω)) dω over [${piLabel(P.w1)}, ${piLabel(P.w2)}]; with the antiderivative (2/(1 − a²)) arctan(((1 + a)/(1 − a)) tan(ω/2)) this is ${fmt(A.band)}.`];
}

/** Parse a decimal or a fraction p/q (unicode minus allowed). */
export function parseAnswer(raw) {
  const s = String(raw).trim().replace(/−/g, '-');
  if (s === '') return NaN;
  const m = s.match(/^(-?\d*\.?\d+)\s*\/\s*(\d*\.?\d+)$/);
  return m ? Number(m[1]) / Number(m[2]) : Number(s);
}
const KEYS = ['power', 'sAt', 'band'];
export function grade(answers, raw) {
  return KEYS.map((k, i) => { const v = parseAnswer(raw[i]); return Number.isFinite(v) && Math.abs(v - answers[k]) <= Math.max(1e-3, 1e-3 * Math.abs(answers[k])); });
}
/** One entry per answer control of the lesson practice form, in the order grade() reads raw. */
export const PRACTICE_FIELDS = [
  { id: 'ans-power', label: 'Power R_X(0)' },
  { id: 'ans-s', label: 'PSD at the given frequency' },
  { id: 'ans-band', label: 'Band power' },
];
/** The raw strings, in PRACTICE_FIELDS order, that grade() accepts as fully correct. */
export function answerKey(P) { return KEYS.map(k => String(P.answers[k])); }
