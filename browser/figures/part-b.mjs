// Per-figure checks, part B. Expected values come from the independent oracles below, not from site code.
// Each oracle restates the model from the page's own description text (labels, captions, fine print) and
// computes the displayed quantity from first principles or a hand-derived closed form.

// ---------------------------------------------------------------- display helpers (formats only, no numbers)

const U = s => String(s).replace(/-/g, '−');                                   // unicode minus
/** Fixed digits with tiny values shown as 0; `uni` selects the unicode minus used by most pages. */
const fx = (v, d = 4, uni = true) => { const s = (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d); return uni ? U(s) : s; };
/** Short scientific form used for gaps: plain fixed 4 digits from 1e-3 upwards. */
const sci = v => (v === 0 ? '0' : Math.abs(v) < 1e-3 ? U(v.toExponential(1)) : fx(v, 4));
/** Tail-bounds probability format: 4 significant digits, trailing zeros trimmed. */
const prob = v => (v >= 1e-3 ? U(v.toPrecision(4)).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '') : U(v.toExponential(2)).replace('e', ' × 10^'));
const nums = t => (String(t).replace(/−/g, '-').match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g) ?? []).map(Number);
/** Function matcher: the readout's numbers equal `want` within `tol` each (after unicode-minus normalisation). */
const near = (want, tol) => t => { const got = nums(t), w = [].concat(want); return got.length === w.length && got.every((g, i) => Math.abs(g - w[i]) <= tol); };
const max = a => Math.max(...a), sum = a => a.reduce((s, v) => s + v, 0);

// ---------------------------------------------------------------- independent-random-vectors

// Triple from the fine print: p(x,y,z) = pX pY pZ + ε a(x) b(y) c(z).
const IV = { pX: [0.3, 0.4, 0.3], pY: [0.25, 0.35, 0.4], pZ: [0.4, 0.3, 0.3], a: [1, 0, -1], b: [1, -1, 0], c: [0, 1, -1] };
function ivTriple(eps) {
  const R = [0, 1, 2], p = R.map(x => R.map(y => R.map(z => IV.pX[x] * IV.pY[y] * IV.pZ[z] + eps * IV.a[x] * IV.b[y] * IV.c[z])));
  const cells = R.flatMap(x => R.flatMap(y => R.map(z => [x, y, z])));
  const marg = w => R.map(k => sum(cells.filter(c => c[w] === k).map(([x, y, z]) => p[x][y][z])));
  const M = [0, 1, 2].map(marg);
  return { mutual: max(cells.map(([x, y, z]) => Math.abs(p[x][y][z] - M[0][x] * M[1][y] * M[2][z]))), min: Math.min(...cells.map(([x, y, z]) => p[x][y][z])) };
}
const IV_EPS = -0.01, IV_T = ivTriple(IV_EPS); // mutual gap = |ε|·max|abc| = 0.01
// Four independent ternary coordinates (fine print); g1 = u1 + 2u2 on (W1, W2), g2 = v1² − v2 on (W2, W3) (shared).
const FAMW = [[0.3, 0.45, 0.25], [0.5, 0.2, 0.3], [0.2, 0.3, 0.5], [0.35, 0.35, 0.3]];
function ivShared() {
  const J = new Map(), m1 = new Map(), m2 = new Map(), add = (M, k, v) => M.set(k, (M.get(k) ?? 0) + v);
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) for (let c = 0; c < 3; c++) for (let d = 0; d < 3; d++) {
    const p = FAMW[0][a] * FAMW[1][b] * FAMW[2][c] * FAMW[3][d], s = a + 2 * b, t = b * b - c;
    add(J, `${s},${t}`, p); add(m1, s, p); add(m2, t, p);
  }
  let gap = 0; for (const [s, ps] of m1) for (const [t, pt] of m2) gap = Math.max(gap, Math.abs((J.get(`${s},${t}`) ?? 0) - ps * pt));
  const list = M => [...M.keys()].sort((x, y) => x - y).map(v => U(String(v))).join(', ');
  return { gap, values: `${list(m1)} / ${list(m2)}` };
}
const IV_G = ivShared();

// ---------------------------------------------------------------- jensen-inequality

// Chord for g = exp at x = −1.2, x′ = 1.8, α = 0.5.
const JC = (() => { const a = 0.5, x = -1.2, xp = 1.8, m = a * x + (1 - a) * xp, lhs = Math.exp(m), rhs = a * Math.exp(x) + (1 - a) * Math.exp(xp); return { m, lhs, rhs }; })();
// Two-point law: −0.6 w.p. 0.65, 1.4 w.p. 0.35; g = exp.
const JT = (() => { const xs = [-0.6, 1.4], ps = [0.65, 0.35], EX = sum(xs.map((x, i) => ps[i] * x)), Eg = sum(xs.map((x, i) => ps[i] * Math.exp(x))); return { EX, gEX: Math.exp(EX), Eg, gap: Eg - Math.exp(EX) }; })();

// ---------------------------------------------------------------- limit-theorems

// Φ by composite Simpson on the density from 0 to x (2000 panels), independent of the site's erf approximation.
const PhiS = x => { const m = 2000, h = x / m, f = t => Math.exp(-t * t / 2) / Math.sqrt(2 * Math.PI); let s = f(0) + f(x); for (let i = 1; i < m; i++) s += (i % 2 ? 4 : 2) * f(i * h); return 0.5 + s * h / 3; };
// Exponential mean 1 (μ = σ² = 1), ε = 0.25, n = 400: Chebyshev σ²/(nε²) = 1/25.
const LW = { cheb: 1 / (400 * 0.25 * 0.25) };
// Standard Cauchy: X̄_n is standard Cauchy, so P(|X̄_n| ≥ 0.15) = 1 − (2/π) arctan 0.15 at every n.
const LC = 1 - (2 / Math.PI) * Math.atan(0.15);
// Bernoulli(0.2), n = 30, x₀ = 0.5: Z_n < 0.5 ⇔ S_n < 6 + 0.5·0.4·√30 ≈ 7.095 ⇔ S_n ≤ 7; pmf by the ratio recurrence.
const LB = (() => { const n = 30, p = 0.2, t = n * p + 0.5 * Math.sqrt(n * p * (1 - p)); let pk = (1 - p) ** n, c = 0; for (let k = 0; k < t; k++) { c += pk; pk *= (n - k) / (k + 1) * p / (1 - p); } return { exact: c, phi: PhiS(0.5) }; })();

// ---------------------------------------------------------------- joint-distributions

// Bivariate logistic F = 1/(1 + e^{−a1} + e^{−a2}); sliders map s ∈ [0,1] to the view [−4, 4] (a = −4 + 8s).
const JD = (() => { const a = -4 + 8 * 0.6, t = -4 + 8 * 1, F = 1 / (1 + Math.exp(-a) + Math.exp(-t)), FX = 1 / (1 + Math.exp(-a)); return { a, t, F, FX, gap: FX - F }; })();
// f = (3/2)(x² + y²): P([0,c)²) = c⁴; marginal F_X(c) = (c³ + c)/2, so the product law gives ((c³ + c)/2)².
const JS = (() => { const c = 0.3, p1 = c ** 4, p2 = ((c ** 3 + c) / 2) ** 2; return { c, p1, p2 }; })();

// ---------------------------------------------------------------- joint-gaussian

/** Symmetric 2×2 eigenvalues, descending. */
const eig2 = (a, b, d) => { const m = (a + d) / 2, r = Math.hypot((a - d) / 2, b); return [m + r, m - r]; };
const JG = (() => { const R = [2.5, 0, 1.2], [l1, l2] = eig2(...R), det = R[0] * R[2] - R[1] ** 2; return { l1, l2, det, f0: 1 / (2 * Math.PI * Math.sqrt(det)) }; })();
// Affine Y = Aμ + b with A = [[1, 0.5], [0, 1]], b = 0 (slider defaults) and μ = (−1, 1).
const JA = [1 * -1 + 0.5 * 1, 0 * -1 + 1 * 1];

// ---------------------------------------------------------------- mmse-orthogonality

// Gaussian, zero means, σx = σy = 1, ρ: a* = ρσx/σy, b* = 0, LMMSE = MMSE = σx²(1 − ρ²); g ≡ 0 has MSE E X² = σx².
const MG = (() => { const rho = -0.5; return { varx: 1, lmmse: 1 - rho * rho, a: rho, b: 0, umse: 1 }; })();
// Quadratic: Y ~ N(μ,1), X = Y² + W, W ~ N(0, τ²). EX = 1 + μ², Var X = 2 + 4μ² + τ², Cov = E Y³ − μ(1 + μ²) = 2μ,
// a* = 2μ, b* = 1 − μ², LMMSE = Var X − 4μ² = 2 + τ², MMSE = τ², g ≡ 0 has MSE Var X + (EX)².
const MQ = (() => { const mu = 1, tau = 0.5, EX = 1 + mu * mu, VX = 2 + 4 * mu * mu + tau * tau, cov = 2 * mu; return { varx: VX, lmmse: VX - cov * cov, mmse: tau * tau, a: cov, b: EX - cov * mu, umse: VX + EX * EX }; })();
const fxa = (v, d = 4) => fx(v, d, false); // mmse and uncorrelated pages use the ASCII hyphen

// ---------------------------------------------------------------- probability-spaces

const PS_W = [32, 8, 21, 27, 12], PS_P = PS_W.map(w => w / sum(PS_W)), PS_E = [2, 4, 5];
const PS_PE = sum(PS_E.map(i => PS_P[i - 1]));
// Geometric count, P(N = k) = (1 − q)^{k−1} q: P(4 ≤ N ≤ 8) = (1 − q)³ − (1 − q)⁸, Σ_{k≤K} = 1 − (1 − q)^K.
const PQ = (() => { const q = 0.4, K = 5; return { q, mid: (1 - q) ** 3 - (1 - q) ** 8, sumK: 1 - (1 - q) ** K, short: (1 - q) ** K }; })();

// ---------------------------------------------------------------- filtering-processes

// White noise N₀/2 = 0.4 through H(f) = 1/(1 + jf/f_c): ∫|H|² df = ∫ df/(1 + (f/f_c)²) = πf_c, so with f_c = 4 Hz
// the output power is 0.4·4π and B_N = ∫|H|²/2 = 2π Hz.
const FP_N0H = 0.4, FP_FC = 4, FP_OUT = FP_N0H * Math.PI * FP_FC, FP_BN = Math.PI * FP_FC / 2;
// Moving average h[n] = 1/L, n < L, white input σ² = 0.5: R_Y[k] = σ² Σ_n h[n+k]h[n] = σ²(L − k)/L² for L = 4.
const FP_L = 4, FP_S2 = 0.5, FP_RY = k => FP_S2 * (FP_L - k) / FP_L ** 2;
// Bartlett with a 2048-sample record and K = 4 segments: N = 512, bin spacing 2π/512.
const FP_K = 4, FP_N = 2048 / FP_K;

// ---------------------------------------------------------------- power-spectral-density

// R(τ) = P e^(−a|τ|) ↔ S(f) = 2aP/(a² + (2πf)²): S(0) = 2P/a; the area under S is P = R(0).
const PSD_P = 2, PSD_A = 5, PSD_S0 = 2 * PSD_P / PSD_A;
// AR(1) X[n] = aX[n−1] + W[n]: R[0] = σ²/(1 − a²) from R[0] = a²R[0] + σ²; S at ω = 0 is σ²/|1 − a|².
const AR_A = 0.6, AR_S2 = 0.6, AR_R0 = AR_S2 / (1 - AR_A * AR_A), AR_S0 = AR_S2 / (1 - AR_A) ** 2;
// Bandlimited white, N₀/2 = 0.25 per Hz on |f| ≤ 4: the band 1 ≤ |f| ≤ 3 has power 2 · 0.25 · 2 = 1 of the total 2.
const BW_LEVEL = 0.25, BW_B = 4, BW_BAND = 2 * BW_LEVEL * (3 - 1), BW_TOTAL = 2 * BW_LEVEL * BW_B;

// ---------------------------------------------------------------- martingales

// Step law from the option label: P(ξ = −1) = 0.6, P(ξ = 0) = 0.2, P(ξ = 2) = 0.2. E ξ = −0.6 + 0.4 = −0.2 < 0, so the walk
// is a supermartingale, and E S_k = k·E ξ.
const MG_P = [0.6, 0.2, 0.2], MG_MU = sum([-1, 0, 2].map((v, i) => v * MG_P[i])), MG_K = 12;

// ---------------------------------------------------------------- process-models

// iid uniform on [−1, 2]: P(X ≥ 0) = 2/3, so P(X₁..X_N ≥ 0) = (2/3)^N; F(a) = (a + 1)/3 on [−1, 2].
const PM_N = 3, PM_ALL = (2 / 3) ** PM_N;
const Fu = a => Math.min(1, Math.max(0, (a + 1) / 3)), PM_FK = Fu(1) * Fu(0.2), PM_FK1 = PM_FK * Fu(6);
// X(t) = 1{t ≥ U}, U uniform on [0, 1]: X(t + h) ≠ X(t) iff U lies between t and t + h, so E|X(t + h) − X(t)|² = P(0.15 < U ≤ 0.4).
const PM_T = 0.4, PM_H = -0.25, PM_MS = Math.min(1, Math.max(PM_T, PM_T + PM_H)) - Math.max(0, Math.min(PM_T, PM_T + PM_H));

// ---------------------------------------------------------------- real-sequences-cauchy

// x_n = 3 − 4/(n + 1) → 3; smallest N with 4/(n + 1) < ε for all n ≥ N, ε = 10^−0.5.
const RS = (() => { const eps = 10 ** -0.5; let N = 1; while (!(4 / (N + 1) < eps)) N++; return { eps, N }; })();
// x_n = 0.5 + (−1)^n (1 + 2/n): sup over k ≥ 7 is at k = 8, inf at k = 7 (terms move monotonically toward ±).
const RE = (() => { const x = n => 0.5 + (n % 2 ? -1 : 1) * (1 + 2 / n), n = 7, ks = Array.from({ length: 2000 }, (_, i) => n + i); return { sup: max(ks.map(x)), inf: Math.min(...ks.map(x)) }; })();

// ---------------------------------------------------------------- sigma-fields-event-limits

/** σ-field generated by a class on Ω = {1..5}: atoms are the classes of points no generator separates. */
function sigma(cls) {
  const masks = cls.map(s => s.reduce((m, k) => m | (1 << (k - 1)), 0)), set = new Set(masks), FULL = 31;
  const comp = masks.every(m => set.has(FULL ^ m)), union = masks.every(a => masks.every(b => set.has(a | b)));
  const sig = k => masks.map(m => (m >> k) & 1).join(''), atoms = new Set([0, 1, 2, 3, 4].map(sig));
  return { comp: comp ? 'yes' : 'no', union: union ? 'yes' : 'no', size: String(2 ** atoms.size) };
}
const SG1 = sigma([[1], [2]]), SG2 = sigma([[], [1], [1, 2], [1, 2, 3], [1, 2, 3, 4, 5]]);

// ---------------------------------------------------------------- tail-bounds

const fact = n => (n <= 1 ? 1 : n * fact(n - 1));
// Poisson(λ = 2), t = m + 2σ = 2 + 2√2: P(X ≥ t) = 1 − Σ_{k ≤ 4} e^{−2} 2^k / k!; Markov m/t; Chebyshev σ²/(t − m)² = 1/4;
// Chernoff at s* = ln(t/λ): e^{−λ}(eλ/t)^t.
const TP = (() => { const lam = 2, m = lam, sd = Math.sqrt(lam), t = m + 2 * sd, tail = 1 - sum([0, 1, 2, 3, 4].map(k => Math.exp(-lam) * lam ** k / fact(k)));
  return { t, m, sd, tail, markov: m / t, cheb: sd * sd / (t - m) ** 2, chern: Math.exp(-lam) * (Math.E * lam / t) ** t }; })();
// Exponential with mean θ = 2: m = σ = 2, t = 6, P(X ≥ 6) = e^{−3}; Chernoff: min_s e^{−st}/(1 − θs) at s* = 1/θ − 1/t
// gives (t/θ)e^{1 − t/θ} = 3e^{−2}.
const TE = (() => { const th = 2, m = th, sd = th, t = m + 2 * sd; return { t, m, sd, tail: Math.exp(-t / th), markov: m / t, cheb: sd * sd / (t - m) ** 2, chern: (t / th) * Math.exp(1 - t / th) }; })();
// Each row is a th (the bound) then td cells Uses, Value, Ratio: the value is the third child.
const ROW = i => `#bound-rows tr:nth-child(${i}) td:nth-child(3)`;
const probNear = v => t => { const g = nums(t.replace(' × 10^', 'e'))[0]; return Math.abs(g - v) <= 5e-4 * Math.abs(v); };

// ---------------------------------------------------------------- tower-smoothing

// Plane x₃ = 0, line direction u = (cosτ cosφ, cosτ sinφ, sinτ); φ = 0°, τ = 30°, x = (1.2, 0.8, 1.5).
const TW = (() => { const d = Math.PI / 180, u = [Math.cos(30 * d), 0, Math.sin(30 * d)], x = [1.2, 0.8, 1.5], dot = (p, q) => sum(p.map((v, i) => v * q[i]));
  const plane = [x[0], x[1], 0], two = u.map(c => c * dot(plane, u)), direct = u.map(c => c * dot(x, u)), rev = [direct[0], direct[1], 0];
  return { two, direct, rev, err: Math.hypot(...two.map((v, i) => v - direct[i])) }; })();
const vec3 = v => `(${v.map(t => fx(t, 3)).join(', ')})`;

// ---------------------------------------------------------------- uncorrelated-dependent

// Square model: X ~ U[m − w, m + w], Y = X². Uniform moments E X^k = (b^{k+1} − a^{k+1}) / ((k + 1)(b − a)).
const UD = (() => { const m = 0.5, w = 1, a = m - w, b = m + w, E = k => (b ** (k + 1) - a ** (k + 1)) / ((k + 1) * (b - a));
  const cov = E(3) - E(1) * E(2), vx = E(2) - E(1) ** 2, vy = E(4) - E(2) ** 2; return { cov, corr: cov / Math.sqrt(vx * vy), sqcov: E(6) - E(2) * E(4) }; })();
// Angle model with c = 1: X = sin t, Y = cos t, t ~ U[−c, c]. Cov = 0 by symmetry; Cov(X², Y²) = −Var(sin² t), with
// E sin²t = 1/2 − sin 2c/(4c) and E sin⁴t = 3/8 − sin 2c/(4c) + sin 4c/(32c).
const UA = (() => { const c = 1, s2 = 0.5 - Math.sin(2 * c) / (4 * c), s4 = 3 / 8 - Math.sin(2 * c) / (4 * c) + Math.sin(4 * c) / (32 * c); return { sqcov: -(s4 - s2 * s2) }; })();

// ---------------------------------------------------------------- checks

// ---------------------------------------------------------------- markov-chains

// Chains copied from the page's preset labels and default matrix. π_n by plain loops over π_{n+1}(j) = Σ_i π_n(i) p_ij;
// the three-state stationary law by the Markov chain tree theorem; the split chain's long-run law from state 1 by the
// hand-derived absorption probability h = 0.3/(1 − 0.4) = ½ into {2, 3}, whose own stationary law is (5/9, 4/9).
const MK3 = [[0.5, 0.3, 0.2], [0.2, 0.6, 0.2], [0.1, 0.3, 0.6]], MKA = [[0, 0.5, 0, 0.5], [0.7, 0, 0.3, 0], [0, 0.4, 0, 0.6], [0.2, 0, 0.8, 0]];
const mkStep = (law, P) => P[0].map((_, j) => sum(law.map((x, i) => x * P[i][j])));
const mkLaw = (P, n) => { let l = P.map((_, i) => (i ? 0 : 1)); for (let k = 0; k < n; k++) l = mkStep(l, P); return l; };
const mkTree = P => { const w = [0, 1, 2].map(i => { const [j, k] = [0, 1, 2].filter(s => s !== i); return P[j][i] * P[k][i] + P[j][k] * P[k][i] + P[k][j] * P[j][i]; }); return w.map(x => x / sum(w)); };
const tup = v => `(${v.map(x => fx(x)).join(', ')})`;
const MK = (() => { const n = 3, pin = mkLaw(MK3, n), pi = mkTree(MK3); return { n, pin, pi, tv: sum(pin.map((x, i) => Math.abs(x - pi[i]))) / 2 }; })();
const MK_SPLIT = { lim: [0, 5 / 18, 4 / 18, 1 / 2], laws: [[0, 5 / 9, 4 / 9, 0], [0, 0, 0, 1]] };

export const FIGURES_B = {
  'visualizations/independent-random-vectors.html': [
    {
      name: 'interaction ε = −0.01: pairs factor, mutual gap |ε|, smallest probability',
      readouts: ['#veps-value', '#p-mutual', '#p-min', '#p-verdict'],
      input: [{ range: '#veps', value: IV_EPS }],
      expect: { '#veps-value': fx(IV_EPS, 3), '#p-mutual': sci(IV_T.mutual), '#p-min': fx(IV_T.min, 4), '#p-verdict': 'Every pair is independent, but the three are not mutually independent.' },
      reset: [{ click: 'section:has(#veps) [data-reset]' }],
    },
    {
      name: 'g₁ = u₁ + 2u₂ with g₂ reading W₂: value sets and the factorisation gap',
      readouts: ['#g-gap', '#g-values', '#g-verdict'],
      input: [{ select: '#vg1', value: 'lin' }, { select: '#vshare', value: 'shared' }],
      expect: { '#g-values': IV_G.values, '#g-gap': near(IV_G.gap, 1e-4), '#g-verdict': 'Not independent: both maps read W₂.' },
      reset: [{ click: 'section:has(#vg1) [data-reset]' }],
    },
  ],
  'visualizations/jensen-inequality.html': [
    {
      name: 'chord of eˣ at α = 0.5 between −1.2 and 1.8',
      readouts: ['#ca-value', '#c-m', '#c-lhs', '#c-rhs', '#c-status'],
      input: [{ range: '#ca', value: 0.5 }],
      expect: { '#ca-value': '0.5', '#c-m': fx(JC.m, 3), '#c-lhs': fx(JC.lhs), '#c-rhs': fx(JC.rhs), '#c-status': `Holds: the graph is ${fx(JC.rhs - JC.lhs)} below the chord at this point.` },
      reset: [{ click: 'section:has(#ca) [data-reset]' }],
    },
    {
      name: 'two-point law under eˣ: EX, g(EX), E g(X) and the gap',
      readouts: ['#j-ex', '#j-gex', '#j-eg', '#j-gap'],
      input: [{ select: '#jlaw', value: 'twopoint' }],
      expect: { '#j-ex': fx(JT.EX), '#j-gex': fx(JT.gEX), '#j-eg': fx(JT.Eg), '#j-gap': fx(JT.gap), '#j-status': `Convex: E g(X) ≥ g(EX), with gap ${fx(JT.gap)} ≥ 0.` },
      reset: [{ click: 'section:has(#jlaw) [data-reset]' }],
    },
  ],
  'visualizations/joint-distributions.html': [
    {
      name: 'logistic CDF at (0.8, 4) against the marginal F_X(0.8)',
      readouts: ['#c-point', '#c-F', '#c-FX', '#c-gap'],
      input: [{ range: '#jt', value: 1 }],
      expect: { '#c-point': `(${fx(JD.a, 2)}, ${fx(JD.t, 2)})`, '#c-F': fx(JD.F), '#c-FX': fx(JD.FX), '#c-gap': near(JD.gap, 2e-6), '#c-status': `F(a₁, a₂) is still ${fx(JD.gap, 4)} below F_X(a₁); raise a₂.` },
      reset: [{ click: 'section:has(#jt) [data-reset]' }],
    },
    {
      name: 'same marginals, different square probability at c = 0.3',
      readouts: ['#sc-value', '#s-p1', '#s-p2', '#s-status'],
      input: [{ range: '#sc', value: JS.c }],
      expect: { '#sc-value': fx(JS.c, 2), '#s-p1': fx(JS.p1), '#s-p2': fx(JS.p2), '#s-status': `Same marginals, yet P([0, c)²) differs by ${fx(Math.abs(JS.p1 - JS.p2), 4)}.` },
      reset: [{ click: 'section:has(#sc) [data-reset]' }],
    },
  ],
  'visualizations/joint-gaussian.html': [
    {
      name: 'r12 = 0: eigenvalues, determinant, density at μ; the Tilted preset restores',
      readouts: ['#b-eig', '#b-rank', '#b-dens', '#i-diag'],
      input: [{ range: '#r12', value: 0 }],
      expect: { '#b-eig': `${fx(JG.l1, 3)}, ${fx(JG.l2, 3)}`, '#b-rank': `r = 2, det R = ${fx(JG.det, 4)}`, '#b-dens': `f(μ) = 1/(2π√det R) = ${fx(JG.f0, 4)}`, '#i-diag': 'yes: r12 = 0' },
      reset: [{ select: '#bpreset', value: 'line' }, { select: '#bpreset', value: 'tilted' }],
    },
    {
      name: 'μ₁ = −1 moves Aμ + b; the Tilted preset restores',
      readouts: ['#a-mu', '#a-R', '#b-dens'],
      input: [{ range: '#bmu1', value: -1 }],
      expect: { '#a-mu': `(${fx(JA[0], 3)}, ${fx(JA[1], 3)})` },
      reset: [{ select: '#bpreset', value: 'line' }, { select: '#bpreset', value: 'tilted' }],
    },
  ],
  'visualizations/limit-theorems.html': [
    {
      name: 'exponential mean 1, ε = 0.25, n = 400: μ, σ² and Chebyshev bound 1/25',
      readouts: ['#weps-value', '#wn-value', '#w-mu', '#w-var', '#w-at', '#w-cheb', '#w-after'],
      input: [{ range: '#weps', value: 0.25 }, { range: '#wn', value: 400 }],
      expect: { '#weps-value': '0.25', '#wn-value': '400', '#w-mu': '1.0000', '#w-var': '1.0000', '#w-cheb': fx(LW.cheb), '#w-at': t => nums(t).length === 1 && nums(t)[0] >= 0 && nums(t)[0] <= 1 },
      reset: [{ click: 'section:has(#weps) [data-reset]' }],
    },
    {
      name: 'standard Cauchy: no mean, no Chebyshev bound, exact tail 1 − (2/π) arctan ε at every n',
      readouts: ['#w-mu', '#w-var', '#w-cheb', '#w-status'],
      input: [{ select: '#wlaw', value: 'cauchy' }],
      expect: { '#w-mu': 'none', '#w-var': '+∞', '#w-cheb': 'none', '#w-status': t => t.includes(fx(LC)) },
      reset: [{ click: 'section:has(#wlaw) [data-reset]' }],
    },
    {
      name: 'Bernoulli 0.2, n = 30, x₀ = 0.5: Φ(0.5) and the exact binomial P(Z_n < 0.5)',
      readouts: ['#cx-value', '#c-phi', '#c-emp', '#c-exact', '#c-ks'],
      input: [{ select: '#claw', value: 'bernoulli' }, { select: '#cn', value: '30' }],
      expect: { '#cx-value': '0.50', '#c-phi': fx(LB.phi), '#c-exact': fx(LB.exact), '#c-ks': t => nums(t).length === 1 && nums(t)[0] > 0 && nums(t)[0] < 1 },
      reset: [{ click: 'section:has(#claw) [data-reset]' }],
    },
    {
      name: 'uniform on [0, 2]: E|X| = 1, Var X = 1/3, every hypothesis holds, exponent −1/2',
      readouts: ['#f-abs', '#f-var', '#f-weak', '#f-strong', '#f-clt', '#f-beta'],
      input: [{ select: '#flaw', value: 'uniform' }],
      expect: { '#f-abs': '1.0000', '#f-var': fx(1 / 3), '#f-weak': 'holds: E|X| < ∞', '#f-strong': 'holds: E|X| < ∞', '#f-clt': 'holds: σ² < ∞', '#f-beta': fx(-0.5, 2) },
      reset: [{ click: 'section:has(#flaw) [data-reset]' }],
    },
  ],
  'visualizations/mmse-orthogonality.html': [
    {
      name: 'Gaussian ρ = −0.5: Var X, linear MMSE, a*, b*, your-g MSE; Reset restores',
      readouts: ['#rho-value', '#varx', '#lmmse', '#mmse', '#astar', '#bstar', '#umse'],
      input: [{ range: '#rho', value: MG.a }],
      expect: { '#rho-value': '-0.50', '#varx': fxa(MG.varx), '#lmmse': fxa(MG.lmmse), '#mmse': new RegExp(`^${fxa(MG.lmmse).replace('.', '\\.')}`), '#astar': fxa(MG.a), '#bstar': fxa(MG.b), '#umse': fxa(MG.umse) },
      reset: [{ click: '#reset' }],
    },
    {
      name: 'quadratic model, μ = 1: moments, price of linearity; Reset restores the Gaussian default',
      readouts: ['#varx', '#lmmse', '#mmse', '#gap', '#astar', '#bstar', '#umse'],
      input: [{ select: '#model', value: 'quadratic' }, { range: '#mu', value: 1 }],
      expect: { '#varx': fxa(MQ.varx), '#lmmse': fxa(MQ.lmmse), '#mmse': new RegExp(`^${fxa(MQ.mmse).replace('.', '\\.')}`), '#gap': near(MQ.lmmse - MQ.mmse, 2e-4), '#astar': fxa(MQ.a), '#bstar': fxa(MQ.b), '#umse': fxa(MQ.umse) },
      reset: [{ click: '#reset' }],
    },
  ],
  'visualizations/probability-spaces.html': [
    {
      name: 'event {2, 4, 5} under weights 32, 8, 21, 27, 12',
      readouts: ['#s-PE', '#s-status'],
      input: [{ fill: '#sev', value: PS_E.join(',') }],
      expect: { '#s-PE': fx(PS_PE), '#s-status': `P({${PS_E.join(', ')}}) = ${PS_E.map(i => fx(PS_P[i - 1], 3)).join(' + ')} = ${fx(PS_PE)}. The axioms hold.` },
      reset: [{ click: 'section:has(#sev) [data-reset]' }],
    },
    {
      name: 'geometric count q = 0.4: P(4 ≤ N ≤ 8), largest mass, partial sum and shortfall at K = 5',
      readouts: ['#cq-value', '#c-P', '#c-max', '#g-sum', '#g-short'],
      input: [{ range: '#cq', value: PQ.q }, { select: '#cev', value: 'middle' }, { range: '#sk', value: 5 }],
      expect: { '#cq-value': fx(PQ.q, 2), '#c-P': fx(PQ.mid), '#c-max': fx(PQ.q), '#g-sum': fx(PQ.sumK, 6), '#g-short': sci(PQ.short) },
      reset: [{ click: 'section:has(#cq) [data-reset]' }, { click: 'section:has(#sk) [data-reset]' }],
    },
  ],
  'visualizations/filtering-processes.html': [
    {
      name: 'white noise through an RC lowpass with f_c = 4 Hz: output power (N₀/2)πf_c and B_N = πf_c/2',
      readouts: ['#fc-value', '#o-in', '#o-out', '#o-num', '#o-bn'],
      input: [{ select: '#inx', value: 'white' }, { select: '#flt', value: 'rc' }, { range: '#fc', value: FP_FC }],
      expect: { '#fc-value': String(FP_FC), '#o-in': '+∞', '#o-out': fx(FP_OUT), '#o-num': near(FP_OUT, 1e-4), '#o-bn': fx(FP_BN) },
      reset: [{ click: 'section:has(#inx) [data-reset]' }],
    },
    {
      name: 'moving average of length 4 on white noise of variance 0.5: R_Y[0] and R_Y[1]',
      readouts: ['#tL-value', '#t-r0', '#t-r1'],
      input: [{ select: '#tflt', value: 'ma' }, { range: '#tL', value: FP_L }],
      expect: { '#tL-value': String(FP_L), '#t-r0': fx(FP_RY(0)), '#t-r1': fx(FP_RY(1)) },
      reset: [{ click: 'section:has(#tflt) [data-reset]' }],
    },
    {
      name: 'Bartlett with K = 4: segment length 512, bin spacing 2π/512 and 1/K',
      readouts: ['#e-n', '#e-res', '#e-inv'],
      input: [{ select: '#ek', value: FP_K }],
      expect: { '#e-n': String(FP_N), '#e-res': fx(2 * Math.PI / FP_N), '#e-inv': fx(1 / FP_K) },
      reset: [{ click: 'section:has(#ek) [data-reset]' }],
    },
  ],
  'visualizations/power-spectral-density.html': [
    {
      name: 'exponential family with a = 5: power, numerical area and S_X(0) = 2P/a',
      readouts: ['#pa-value', '#s-power', '#s-int', '#s-zero', '#s-l1'],
      input: [{ select: '#fam', value: 'exp' }, { range: '#pa', value: PSD_A }],
      expect: { '#pa-value': String(PSD_A), '#s-power': fx(PSD_P), '#s-int': near(PSD_P, 1e-4), '#s-zero': fx(PSD_S0), '#s-l1': 'yes' },
      reset: [{ click: 'section:has(#fam) [data-reset]' }],
    },
    {
      name: 'AR(1) with a = 0.6, σ² = 0.6: R_X[0] and S_X at ω = 0 in closed form',
      readouts: ['#ara-value', '#a-r0', '#a-s0'],
      input: [{ range: '#ara', value: AR_A }],
      expect: { '#ara-value': String(AR_A), '#a-r0': fx(AR_R0), '#a-s0': fx(AR_S0) },
      reset: [{ click: 'section:has(#ara) [data-reset]' }],
    },
    {
      name: 'bandlimited white noise: power in 1 ≤ |f| ≤ 3 Hz and its share',
      readouts: ['#b-exact', '#b-num', '#b-total', '#b-share'],
      input: [{ select: '#bfam', value: 'band' }],
      expect: { '#b-exact': fx(BW_BAND), '#b-num': fx(BW_BAND), '#b-total': fx(BW_TOTAL), '#b-share': `${fx(100 * BW_BAND / BW_TOTAL, 1)}%` },
      reset: [{ click: 'section:has(#bfam) [data-reset]' }],
    },
  ],
  'visualizations/martingales.html': [
    {
      name: 'walk with mean step −0.2: E ξ, E S₁₂ = 12·E ξ and the supermartingale verdict',
      readouts: ['#mk-value', '#m-mean', '#m-es', '#m-type'],
      input: [{ select: '#mlaw', value: 'down' }, { range: '#mk', value: MG_K }],
      expect: { '#mk-value': String(MG_K), '#m-mean': fx(MG_MU), '#m-es': fx(MG_K * MG_MU), '#m-type': 'supermartingale (E ξ < 0)' },
      reset: [{ click: 'section:has(#mlaw) [data-reset]' }],
    },
  ],
  'visualizations/process-models.html': [
    {
      name: 'iid uniform on [−1, 2]: P(X₁, X₂, X₃ ≥ 0) = (2/3)³ and the limit 0',
      readouts: ['#aN-value', '#a-pN', '#a-lim'],
      input: [{ select: '#aset', value: 'iid' }, { range: '#aN', value: PM_N }],
      expect: { '#aN-value': String(PM_N), '#a-pN': fx(PM_ALL, 5), '#a-lim': fx(0, 5) },
      reset: [{ click: 'section:has(#aset) [data-reset]' }],
    },
    {
      name: 'iid finite-dimensional law F⁽²⁾(1, 0.2) and its extension at b = 6',
      readouts: ['#fa1-value', '#f-k', '#f-k1'],
      input: [{ select: '#proc', value: 'iid' }, { range: '#fa1', value: 1 }],
      expect: { '#fa1-value': '1', '#f-k': fx(PM_FK), '#f-k1': fx(PM_FK1) },
      reset: [{ click: 'section:has(#proc) [data-reset]' }, { click: 'section:has(#fa1) [data-reset]' }],
    },
    {
      name: 'jump at a uniform time: E|X(t + h) − X(t)|² at t = 0.4, h = −0.25 is the probability of (0.15, 0.4]',
      readouts: ['#ct-value', '#ch-value', '#c-exact'],
      input: [{ range: '#ct', value: PM_T }, { range: '#ch', value: PM_H }],
      expect: { '#ct-value': fx(PM_T, 2), '#ch-value': fx(PM_H, 2), '#c-exact': fx(PM_MS) },
      reset: [{ click: 'section:has(#ct) [data-reset]' }],
    },
  ],
  'visualizations/real-sequences-cauchy.html': [
    {
      name: 'xₙ = 3 − 4/(n + 1) with ε = 10^−0.5: limit, ε and N(ε)',
      readouts: ['#eL-value', '#e-lim', '#e-eps', '#e-N', '#e-check'],
      input: [{ select: '#eseq', value: 'rise' }, { range: '#eL', value: -0.5 }],
      expect: { '#eL-value': '−0.5', '#e-lim': fx(3), '#e-eps': fx(RS.eps), '#e-N': String(RS.N), '#e-check': 'every term within ε' },
      reset: [{ click: 'section:has(#eseq) [data-reset]' }],
    },
    {
      name: 'two-cluster sequence: tail sup, inf and gap from n = 7',
      readouts: ['#vn-value', '#v-sup', '#v-inf', '#v-gap'],
      input: [{ range: '#vn', value: 7 }],
      expect: { '#vn-value': '7', '#v-sup': fx(RE.sup), '#v-inf': fx(RE.inf), '#v-gap': fx(RE.sup - RE.inf) },
      reset: [{ click: 'section:has(#vn) [data-reset]' }],
    },
  ],
  'visualizations/sigma-fields-event-limits.html': [
    {
      name: 'class {{1}, {2}}: not closed, generates 8 sets; loading the default class restores',
      readouts: ['#f-comp', '#f-union', '#f-size', '#f-verdict', '#f-missing'],
      input: [{ fill: '#ftext', value: '1; 2' }],
      expect: { '#f-comp': SG1.comp, '#f-union': SG1.union, '#f-size': SG1.size, '#f-verdict': 'Not a field: some complement or union is missing.' },
      reset: [{ select: '#fclass', value: 'chain' }, { select: '#fclass', value: 'blocks' }],
    },
    {
      name: 'chain class: unions close, complements do not, 16 generated sets; loading the default class restores',
      readouts: ['#f-comp', '#f-union', '#f-size', '#f-verdict', '#f-missing'],
      input: [{ select: '#fclass', value: 'chain' }],
      expect: { '#f-comp': SG2.comp, '#f-union': SG2.union, '#f-size': SG2.size, '#f-verdict': 'Not a field: some complement or union is missing.' },
      reset: [{ select: '#fclass', value: 'blocks' }],
    },
  ],
  'visualizations/tail-bounds.html': [
    {
      name: 'Poisson λ = 2 at t = m + 2σ: exact tail, Markov, Chebyshev, optimized Chernoff; the law preset restores',
      readouts: ['#t-val', '#ex-ge', '#ex-gt', '#msig', ROW(1), ROW(3), ROW(7)],
      input: [{ range: '#plam', value: 2 }],
      expect: { '#t-val': fx(TP.t, 3), '#ex-ge': prob(TP.tail), '#ex-gt': prob(TP.tail), '#msig': `${fx(TP.m, 3)}, ${fx(TP.sd, 3)}`, [ROW(1)]: prob(TP.markov), [ROW(3)]: prob(TP.cheb), [ROW(7)]: probNear(TP.chern) },
      reset: [{ select: '#law', value: 'binom' }, { select: '#law', value: 'poisson' }],
    },
    {
      name: 'exponential mean 2 at t = 6: e^{−3} tail and Chernoff 3e^{−2}; the Poisson preset restores',
      readouts: ['#t-val', '#ex-ge', '#msig', ROW(1), ROW(3), ROW(7)],
      input: [{ select: '#law', value: 'exponential' }, { range: '#pth', value: 2 }],
      expect: { '#t-val': fx(TE.t, 3), '#ex-ge': prob(TE.tail), '#msig': `${fx(TE.m, 3)}, ${fx(TE.sd, 3)}`, [ROW(1)]: prob(TE.markov), [ROW(3)]: prob(TE.cheb), [ROW(7)]: probNear(TE.chern) },
      reset: [{ select: '#law', value: 'poisson' }],
    },
  ],
  'visualizations/tower-smoothing.html': [
    {
      name: 'line tilted 30° out of the plane: two-step and direct projections differ',
      readouts: ['#ptau-value', '#p-two', '#p-direct', '#p-rev', '#p-err'],
      input: [{ range: '#pphi', value: 0 }, { range: '#ptau', value: 30 }],
      expect: { '#ptau-value': '30', '#p-two': vec3(TW.two), '#p-direct': vec3(TW.direct), '#p-rev': vec3(TW.rev), '#p-err': sci(TW.err) },
      reset: [{ click: 'section:has(#pphi) [data-reset]' }],
    },
  ],
  'visualizations/uncorrelated-dependent.html': [
    {
      name: 'shifted square model (m = 0.5): exact covariance, correlation, Cov(X², Y²); Reset restores',
      readouts: ['#cov', '#corr', '#sqcov', '#pa', '#pb', '#pab', '#prod'],
      input: [{ select: '#model', value: 'square' }, { range: '#m', value: 0.5 }],
      expect: { '#m-value': '0.50', '#cov': fxa(UD.cov), '#corr': fxa(UD.corr), '#sqcov': near(UD.sqcov, 2e-4) },
      reset: [{ click: '#reset' }],
    },
    {
      name: 'angle model with c = 1: uncorrelated, Cov(X², Y²) = −Var(sin² t); Reset restores',
      readouts: ['#c-value', '#cov', '#corr', '#sqcov'],
      input: [{ range: '#c', value: 1 }],
      expect: { '#c-value': '1.000', '#cov': fxa(0), '#corr': fxa(0), '#sqcov': near(UA.sqcov, 2e-4) },
      reset: [{ click: '#reset' }],
    },
  ],
  'visualizations/markov-chains.html': [
    {
      name: 'three-state chain from state 1 at n = 3: π₃, the stationary law and their distance',
      readouts: ['#cn-value', '#c-pin', '#c-pi', '#c-tv', '#k-summary'],
      input: [{ range: '#cn', value: MK.n }],
      expect: { '#cn-value': String(MK.n), '#c-pin': tup(MK.pin), '#c-pi': tup(MK.pi), '#c-tv': fx(MK.tv), '#k-summary': 'irreducible, aperiodic' },
      reset: [{ click: 'section:has(#preset) [data-reset]' }],
    },
    {
      name: 'alternating chain: period 2 and π₇ from state 1',
      readouts: ['#cn-value', '#c-pin', '#k-count', '#k-summary'],
      input: [{ select: '#preset', value: 'periodic4' }, { range: '#cn', value: 7 }],
      expect: { '#cn-value': '7', '#c-pin': tup(mkLaw(MKA, 7)), '#k-count': '1', '#k-summary': 'irreducible, period 2' },
      reset: [{ click: 'section:has(#preset) [data-reset]' }],
    },
    {
      name: 'split chain: two stationary laws and the long-run law from state 1',
      readouts: ['#c-pi', '#c-lim', '#k-summary'],
      input: [{ select: '#preset', value: 'split4' }],
      expect: { '#c-pi': `${MK_SPLIT.laws.map(tup).join(' or ')}, and their mixtures`, '#c-lim': tup(MK_SPLIT.lim), '#k-summary': 'reducible, 2 closed classes' },
      reset: [{ click: 'section:has(#preset) [data-reset]' }],
    },
    {
      name: 'an edited row that sums to 1.1 is flagged and blanks the readouts',
      readouts: ['#rs1', '#c-pin'],
      input: [{ fill: '#p12', value: 0.4 }],
      expect: { '#rs1': '1.1', '#c-pin': '—', '#c-status': /Row 1 sums to 1\.1, not 1\./ },
      reset: [{ click: 'section:has(#preset) [data-reset]' }],
    },
    {
      name: 'a path of 5000 steps on the three-state chain: the stationary law it is compared with',
      readouts: ['#sN-value', '#s-target'],
      input: [{ range: '#sN', value: 5000 }],
      expect: { '#sN-value': '5000', '#s-target': tup(MK.pi) },
      reset: [{ click: 'section:has(#sN) [data-reset]' }],
    },
  ],
};
