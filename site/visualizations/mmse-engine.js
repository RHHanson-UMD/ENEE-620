/** MMSE estimation and the orthogonality principle (scalar X, scalar Y).
 *
 *  Four original joint models, each given by the law of Y and the conditional
 *  law of X given Y = y (through m(y) = E[X | Y = y] and v(y) = Var(X | Y = y)):
 *
 *    gaussian   (X, Y) zero-mean jointly Gaussian, std sx, sy, correlation rho.
 *    binary     X = ±1 with P(X = 1) = p; Y = X + N, N ~ N(0, sigma²) independent of X.
 *    quadratic  Y ~ N(mu, 1); X = Y² + W, W ~ N(0, tau²) independent of Y.
 *    linear     Y ~ Uniform[−√3, √3]; X = cY + W, W ~ Uniform[−√3 s, √3 s] independent of Y.
 *
 *  Every expectation of the form E[F(X, Y)] that the page shows is reduced, by the
 *  smoothing property, to a one-dimensional integral E[φ(Y)] with φ built from m and v,
 *  and evaluated by composite Simpson quadrature. Second moments, a*, b* and the linear
 *  MMSE are closed forms. The MMSE has a closed form except for the binary model, where
 *  it is a numerical evaluation of 1 − E[tanh²(·)] with a quadrature error estimate.
 */
import { createNormal, createUniform } from './prng.js';
import { normalPdf as phi } from './numerics.js';

const SQ3 = Math.sqrt(3);
const TAIL_SD = 12;          // Gaussian windows: ±12 standard deviations of each component
const NODES = 4800;          // Simpson intervals across the window (a multiple of 8)
export const ORTHO_REL_TOL = 1e-9;

export const MODEL_KINDS = ['gaussian', 'binary', 'quadratic', 'linear'];

const inRange = (v, lo, hi, name) => {
  if (!Number.isFinite(v) || v < lo || v > hi) throw new RangeError(`${name} must be in [${lo}, ${hi}].`);
  return v;
};
/** sech² computed without cancellation; 1 − tanh² loses digits for large |t|. */
const sech2 = t => { const a = Math.abs(t); if (a > 350) return 0; const e = Math.exp(-2 * a); return 4 * e / ((1 + e) * (1 + e)); };

/** Build a model. Parameters outside their stated domains throw RangeError. */
export function makeModel(spec = {}) {
  const kind = spec.kind ?? 'gaussian';
  if (kind === 'gaussian') {
    const sx = inRange(spec.sx ?? 1, 0.5, 2, 'sx'), sy = inRange(spec.sy ?? 1, 0.5, 2, 'sy'), rho = inRange(spec.rho ?? 0.6, -1, 1, 'rho');
    const k = rho * sx / sy, cv = sx * sx * (1 - rho * rho);
    return {
      kind, params: { sx, sy, rho },
      law: `(X, Y) zero-mean jointly Gaussian, σx = ${sx}, σy = ${sy}, ρ = ${rho}`,
      fy: y => phi(y / sy) / sy, support: [-Infinity, Infinity], window: [-TAIL_SD * sy, TAIL_SD * sy],
      m: y => k * y, v: () => cv,
      moments: { EX: 0, EY: 0, VarX: sx * sx, VarY: sy * sy, Cov: rho * sx * sy },
      mmseClosed: cv,
    };
  }
  if (kind === 'binary') {
    const p = inRange(spec.p ?? 0.5, 0.05, 0.95, 'p'), s = inRange(spec.sigma ?? 0.8, 0.15, 3, 'sigma');
    const L = 0.5 * Math.log(p / (1 - p)), s2 = s * s, t = y => y / s2 + L;
    const EX = 2 * p - 1, VarX = 4 * p * (1 - p);
    return {
      kind, params: { p, sigma: s },
      law: `X = ±1 with P(X = 1) = ${p}; Y = X + N, N ~ N(0, ${s}²)`,
      fy: y => (p * phi((y - 1) / s) + (1 - p) * phi((y + 1) / s)) / s,
      support: [-Infinity, Infinity], window: [-1 - TAIL_SD * s, 1 + TAIL_SD * s],
      m: y => Math.tanh(t(y)), v: y => sech2(t(y)),
      moments: { EX, EY: EX, VarX, VarY: VarX + s2, Cov: VarX },
      mmseClosed: null,
    };
  }
  if (kind === 'quadratic') {
    const mu = inRange(spec.mu ?? 0, -1.5, 1.5, 'mu'), tau = inRange(spec.tau ?? 0.5, 0, 2, 'tau');
    return {
      kind, params: { mu, tau },
      law: `Y ~ N(${mu}, 1); X = Y² + W, W ~ N(0, ${tau}²) independent of Y`,
      fy: y => phi(y - mu), support: [-Infinity, Infinity], window: [mu - TAIL_SD, mu + TAIL_SD],
      m: y => y * y, v: () => tau * tau,
      // E[Y²] = 1 + μ², Var(Y²) = 2 + 4μ², Cov(Y², Y) = 2μ.
      moments: { EX: 1 + mu * mu, EY: mu, VarX: 2 + 4 * mu * mu + tau * tau, VarY: 1, Cov: 2 * mu },
      mmseClosed: tau * tau,
    };
  }
  if (kind === 'linear') {
    const c = inRange(spec.c ?? 1, -2, 2, 'c'), s = inRange(spec.s ?? 0.5, 0, 2, 's');
    return {
      kind, params: { c, s },
      law: `Y ~ Uniform[−√3, √3]; X = ${c}·Y + W, W ~ Uniform[−√3·${s}, √3·${s}] independent of Y`,
      fy: y => (Math.abs(y) <= SQ3 ? 1 / (2 * SQ3) : 0), support: [-SQ3, SQ3], window: [-SQ3, SQ3],
      m: y => c * y, v: () => s * s,
      moments: { EX: 0, EY: 0, VarX: c * c + s * s, VarY: 1, Cov: c },
      mmseClosed: s * s,
    };
  }
  throw new RangeError(`Unknown model "${kind}".`);
}

/** E[X | Y = y] is determined only up to a P_Y-null set; off the support it is not determined. */
export function conditionalMean(model, y) {
  return y < model.support[0] || y > model.support[1] ? null : model.m(y);
}

/** Linear (affine) MMSE coefficients from second moments, Ê[X | Y = y] = a*·y + b*.
 *  Var Y > 0: unique, a* = Cov/Var Y. Var Y = 0: Y is a.s. constant, every slope gives
 *  the same estimate, a* is not unique and Ê = E X. */
export function linearMmse({ EX, EY, VarX, VarY, Cov }) {
  if (![EX, EY, VarX, VarY, Cov].every(Number.isFinite) || VarX < 0 || VarY < 0) throw new RangeError('Invalid second moments.');
  if (Cov * Cov > VarX * VarY * (1 + 1e-12) + 1e-300) throw new RangeError('Cov² exceeds Var X · Var Y.');
  if (VarY === 0) return { a: 0, b: EX, unique: false, lmmse: VarX };
  const a = Cov / VarY;
  return { a, b: EX - a * EY, unique: true, lmmse: Math.max(0, VarX - Cov * Cov / VarY) };
}

/** Simpson nodes over the window, split at 0 when 0 lies inside (sgn has a jump there).
 *  Each segment gets a multiple-of-4 number of intervals, so the half-resolution rule
 *  (every other node) is also a Simpson rule; their difference / 15 estimates the error. */
export function quadratureGrid(model, nodes = NODES) {
  const [lo, hi] = model.window, cuts = lo < 0 && hi > 0 ? [lo, 0, hi] : [lo, hi];
  const ys = [], signs = [], w = [], wc = [];
  for (let s = 0; s + 1 < cuts.length; s++) {
    const a = cuts[s], b = cuts[s + 1];
    const n = Math.max(400, 4 * Math.round(nodes * (b - a) / (hi - lo) / 4)), h = (b - a) / n;
    for (let i = 0; i <= n; i++) {
      ys.push(i === n ? b : a + i * h);
      // At a breakpoint, use the sign from this segment's interior.
      signs.push(b <= 0 ? -1 : 1);
      w.push((i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * h / 3);
      wc.push(i % 2 ? 0 : (i === 0 || i === n ? 1 : (i / 2) % 2 ? 4 : 2) * 2 * h / 3);
    }
  }
  const f = ys.map(model.fy), m = ys.map(model.m), v = ys.map(model.v);
  return { ys, signs, w, wc, f, m, v };
}

/** E[φ(Y)] for φ given on the grid nodes, with a Richardson error estimate. */
function integrate(G, phiVals) {
  let s = 0, sc = 0;
  for (let i = 0; i < G.ys.length; i++) { const t = phiVals[i] * G.f[i]; s += G.w[i] * t; sc += G.wc[i] * t; }
  return { value: s, err: Math.abs(s - sc) / 15 };
}
export function expectY(model, fn, G = quadratureGrid(model)) {
  return integrate(G, G.ys.map((y, i) => fn(y, G.m[i], G.v[i])));
}

export const TEST_FUNCTIONS = [
  { id: 'one', label: '1', fn: () => 1 },
  { id: 'y', label: 'Y', fn: y => y },
  { id: 'y2', label: 'Y²', fn: y => y * y },
  { id: 'y3', label: 'Y³', fn: y => y * y * y },
  { id: 'sgn', label: 'sign(Y)', fn: y => (y > 0 ? 1 : y < 0 ? -1 : 0) },
];

/** Everything the page shows for one model and one user affine estimator g(y) = a·y + b. */
export function analyze(model, user = {}) {
  const G = quadratureGrid(model), mo = model.moments, lin = linearMmse(mo);
  const ua = Number.isFinite(user.a) ? user.a : lin.a, ub = Number.isFinite(user.b) ? user.b : lin.b;
  const est = {
    mmse: { id: 'mmse', label: 'E[X | Y]', h: (y, m) => m },
    linear: { id: 'linear', label: 'Ê[X | Y]', h: y => lin.a * y + lin.b },
    user: { id: 'user', label: 'your g', h: y => ua * y + ub },
  };
  const EY2 = integrate(G, G.ys.map(y => y * y)).value;
  const out = {};
  let errMax = 0;
  for (const [key, e] of Object.entries(est)) {
    const d = G.ys.map((y, i) => G.m[i] - e.h(y, G.m[i])); // E[e | Y = y] = m(y) − h(y)
    const mse = integrate(G, d.map((di, i) => G.v[i] + di * di));
    const meanE = integrate(G, d), meanD2 = integrate(G, d.map(di => di * di));
    const e2y2 = integrate(G, d.map((di, i) => (G.v[i] + di * di) * G.ys[i] * G.ys[i]));
    const ortho = TEST_FUNCTIONS.map(t => {
      const gv = t.id === 'sgn' ? G.signs : G.ys.map(t.fn), r = integrate(G, d.map((di, i) => di * gv[i]));
      const g2 = integrate(G, gv.map(x => x * x)).value;
      const scale = Math.sqrt(Math.max(mse.value, 0) * g2); // Cauchy–Schwarz bound on |E[e g]|
      const tol = Math.max(ORTHO_REL_TOL * scale, 20 * r.err, 1e-13);
      errMax = Math.max(errMax, r.err);
      return { id: t.id, label: t.label, value: r.value, err: r.err, tol, zero: Math.abs(r.value) <= tol };
    });
    const varCondMean = Math.max(0, meanD2.value - meanE.value * meanE.value); // Var(E[e | Y])
    const covE2Y2 = e2y2.value - mse.value * EY2;
    errMax = Math.max(errMax, mse.err, meanD2.err, e2y2.err);
    out[key] = { label: e.label, mse: mse.value, mseErr: mse.err, ortho, varCondMean, covE2Y2 };
  }
  // Pythagorean pieces, closed form where the model allows it.
  const da = lin.a - ua, db = lin.b - ub;
  const excess = da * da * mo.VarY + (da * mo.EY + db) ** 2;     // E[(Ê − g)²]
  const mmse = model.mmseClosed ?? out.mmse.mse;
  const gap = integrate(G, G.m.map((mi, i) => (mi - (lin.a * G.ys[i] + lin.b)) ** 2)).value; // E[(E[X|Y] − Ê)²]
  const equalLinear = model.kind === 'gaussian' || model.kind === 'linear';
  const independence = residualIndependence(model, equalLinear, ua === lin.a, out);
  return {
    model, moments: mo, lin, user: { a: ua, b: ub }, est: out, EY2,
    mmse, mmseExact: model.mmseClosed != null, lmmse: lin.lmmse, varX: mo.VarX,
    gap, excess, userMseClosed: lin.lmmse + excess,
    equalLinear,
    quadErr: errMax, independence,
  };
}

/** Independence requires the entire conditional residual law to be constant in y. */
function residualIndependence(model, equalLinear, matchesSlope, out) {
  const k = model.kind, P = model.params;
  const trivial = (k === 'quadratic' && P.tau === 0) || (k === 'linear' && P.s === 0) || (k === 'gaussian' && Math.abs(P.rho) === 1);
  const mmse = k === 'binary'
    ? { status: 'dependent', witness: 'cov', value: out.mmse.covE2Y2, text: 'Var(e | Y = y) is the binary posterior variance. It changes with y, which proves dependence.' }
    : { status: 'independent', text: trivial ? 'e = 0 almost surely, a constant, so e ⫫ Y trivially.'
      : k === 'gaussian' ? 'The residual and Y are jointly Gaussian and uncorrelated, so they are independent.'
        : 'e = W, which is independent of Y by construction.' };
  const nonAffine = k === 'binary' ? 'The binary posterior mean is a bounded, nonconstant tanh.' : 'The conditional mean is quadratic in y.';
  const dependentMean = (r, reason) => ({
    status: 'dependent', witness: 'mean', value: r.varCondMean,
    text: reason + ' The conditional residual mean varies with y, which proves dependence.',
  });
  const linear = equalLinear ? { status: 'independent', text: 'Here Ê = E[X | Y], so X − Ê is the same residual.' }
    : dependentMean(out.linear, nonAffine);
  const user = equalLinear && matchesSlope
    ? { status: 'independent', text: 'Your slope matches the conditional mean. Changing the intercept shifts the independent residual by a constant.' }
    : dependentMean(out.user, equalLinear ? 'Your slope differs from the conditional-mean slope.' : nonAffine);
  return { mmse, linear, user };
}

/** Seeded draws (y, x) from the model. */
export function sample(model, n, seed) {
  if (!Number.isInteger(n) || n < 1 || n > 100000) throw new RangeError('n must be an integer in [1, 100000].');
  const u = createUniform(seed), z = createNormal((seed ^ 0x9e3779b9) >>> 0), P = model.params, pts = [];
  for (let i = 0; i < n; i++) {
    let y, x;
    if (model.kind === 'gaussian') { y = P.sy * z(); x = P.rho * P.sx / P.sy * y + P.sx * Math.sqrt(Math.max(0, 1 - P.rho * P.rho)) * z(); }
    else if (model.kind === 'binary') { x = u() < P.p ? 1 : -1; y = x + P.sigma * z(); }
    else if (model.kind === 'quadratic') { y = P.mu + z(); x = y * y + P.tau * z(); }
    else { y = SQ3 * (2 * u() - 1); x = P.c * y + P.s * SQ3 * (2 * u() - 1); }
    pts.push([y, x]);
  }
  return pts;
}

/** Sample mean of (x − h(y))·g(y) with its standard error s/√n. */
export function sampleMoment(points, h, g) {
  const n = points.length, vals = points.map(([y, x]) => (x - h(y)) * g(y));
  const mean = vals.reduce((s, t) => s + t, 0) / n;
  const sd = n > 1 ? Math.sqrt(vals.reduce((s, t) => s + (t - mean) ** 2, 0) / (n - 1)) : NaN;
  return { mean, se: sd / Math.sqrt(n) };
}

const f4 = x => (Math.abs(x) < 5e-5 ? '0' : x.toFixed(4));

export function derivationSteps(A) {
  const { lin, moments: mo, user } = A, m = A.model;
  return [
    { title: 'The estimation problem', formula: 'minimize  E[(X − g(Y))²]  over g in a class 𝒢',
      detail: `X is not observed; Y is. An estimator is a Borel map g, the estimate is g(Y), and its quality is the mean-squared error. The answer depends on the class: 𝒢₂ (all g with E[g(Y)²] < ∞) or 𝒢ₗ (affine g(y) = a·y + b). Model: ${m.law}.` },
    { title: 'Over 𝒢₂ the answer is E[X | Y]', formula: `MMSE = E[(X − E[X | Y])²] = E[Var(X | Y)] = ${f4(A.mmse)}${A.mmseExact ? '' : ' (numerical)'}`,
      detail: `E[X | Y] is the function of Y whose error is orthogonal to every g(Y) ∈ 𝒢₂. For any other g ∈ 𝒢₂, E[(X − g)²] = MMSE + E[(E[X|Y] − g)²], because the cross term vanishes by the orthogonality principle. So E[X | Y] wins, uniquely up to a set of probability zero.` },
    { title: 'Orthogonality characterizes the optimum', formula: 'E[(X − h(Y))·g(Y)] = 0 for all g ∈ 𝒢   ⇔   h is optimal in 𝒢',
      detail: `If some g had E[(X − h)g] = c ≠ 0, moving h by εg would change the MSE by −2εc + ε²E[g²], which is negative for a small ε of the right sign. The table above checks the condition for five test functions; for E[X | Y] it holds for every g, for Ê only for affine g.` },
    { title: 'Over 𝒢ₗ, two test functions are enough', formula: `g ≡ 1: E[e] = 0;  g = Y: E[eY] = 0  ⇒  a* = Cov(X,Y)/Var Y = ${f4(lin.a)},  b* = E X − a*·E Y = ${f4(lin.b)}`,
      detail: `Every affine g is a combination of 1 and Y, so orthogonality to those two is orthogonality to all of 𝒢ₗ. Solving the two equations needs Var Y > 0 (here ${f4(mo.VarY)}); if Var Y = 0 the slope is not unique and Ê = E X. Linear MMSE = Var X − Cov²/Var Y = ${f4(A.lmmse)}. This derivation is written for this lesson.` },
    { title: 'Nested projections', formula: `MSE(g) = ${f4(A.mmse)} + ${f4(A.gap)} + ${f4(A.excess)} = ${f4(A.mmse + A.gap + A.excess)}`,
      detail: `For your affine g (a = ${f4(user.a)}, b = ${f4(user.b)}): MSE(g) = MMSE + E[(E[X|Y] − Ê)²] + E[(Ê − g)²]. Both cross terms vanish: E[X|Y] − Ê is orthogonal to 𝒢ₗ because both X − E[X|Y] and X − Ê are. The middle term is the price of linearity; ${A.equalLinear ? 'here it is zero.' : 'here it is positive.'}` },
    { title: 'Orthogonal is not independent', formula: `X − E[X | Y]: ${A.independence.mmse.status};   X − Ê: ${A.independence.linear.status}`,
      detail: `${A.independence.mmse.text} ${A.independence.linear.text} Joint Gaussianity is a sufficient condition for the residual to be independent of Y and for E[X | Y] = Ê, not a necessary one: the linear-uniform model has neither Gaussian marginal and still has both.` },
  ];
}

/** Practice: second moments → a*, b*, linear MMSE; and whether E[X | Y] = Ê follows. */
export function practiceProblem(seed) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) throw new RangeError('Seed must be a uint32.');
  const u = createUniform(seed), pick = arr => arr[Math.floor(u() * arr.length)];
  const EX = pick([-1, 0, 1, 2]), EY = pick([-1, 0, 1, 2]), VarY = pick([1, 2, 4]), a = pick([-1, -0.5, 0.5, 1, 1.5]), r = pick([0.5, 1, 2]);
  const Cov = a * VarY, VarX = Cov * Cov / VarY + r;
  return { EX, EY, VarX, VarY, Cov, answers: { a, b: EX - a * EY, lmmse: r, equalFollows: 'no' } };
}

export function checkNumeric(expected, given) {
  const s = typeof given === 'string' ? given.trim() : '';
  if (!s) return false;
  let g = Number(s);
  if (/^-?\d+(\.\d+)?\s*\/\s*\d+(\.\d+)?$/.test(s)) { const [p, q] = s.split('/').map(Number); g = q === 0 ? NaN : p / q; }
  return Number.isFinite(g) && Math.abs(g - expected) <= 0.005;
}

// ---- practice text, solution and grading (moved from the page controller) ----

/** Answer controls of the practice form, in grading order. */
export const PRACTICE_FIELDS = [
  { id: 'ans-a', label: 'Slope a*' },
  { id: 'ans-b', label: 'Intercept b*' },
  { id: 'ans-l', label: 'Linear MMSE' },
  { id: 'ans-eq', label: 'Does E[X | Y] = Ê follow?', options: [['', 'Choose…'], ['yes', 'Yes'], ['no', 'No']] },
];

/** Plain-text prompt for practiceProblem(seed). */
export function problemText(p) {
  return `Only these moments are known: E X = ${p.EX}, E Y = ${p.EY}, Var X = ${p.VarX}, Var Y = ${p.VarY}, Cov(X, Y) = ${p.Cov}. Find Ê[X | Y = y] = a*·y + b* and its mean-squared error, and decide whether E[X | Y] = Ê follows.`;
}

/** Worked solution, one plain-text step per entry. */
export function solutionText(p) {
  const A = p.answers;
  return [`a* = Cov/Var Y = ${p.Cov}/${p.VarY} = ${A.a}.`, `b* = E X − a*·E Y = ${p.EX} − (${A.a})(${p.EY}) = ${A.b}.`,
    `Linear MMSE = Var X − Cov²/Var Y = ${p.VarX} − ${p.Cov * p.Cov / p.VarY} = ${A.lmmse}.`,
    'E[X | Y] = Ê does not follow: it holds if, for example, (X, Y) is jointly Gaussian, or more generally whenever E[X | Y] is affine, but second moments alone cannot tell.'];
}

/** One boolean per PRACTICE_FIELDS entry: three numbers through checkNumeric (0.005 absolute), then the yes/no select. */
export function grade(answers, raw) {
  return [checkNumeric(answers.a, raw[0]), checkNumeric(answers.b, raw[1]), checkNumeric(answers.lmmse, raw[2]), raw[3] === answers.equalFollows];
}

/** Fully correct raw entries, in PRACTICE_FIELDS order. */
export function answerKey(p) {
  const A = p.answers;
  return [String(A.a), String(A.b), String(A.lmmse), A.equalFollows];
}
