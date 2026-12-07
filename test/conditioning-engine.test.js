// Independent checks for conditioning-engine.js (issue #44).
// Every reference value below is derived by hand in the comments or computed by code written here,
// never by calling the engine's own quadrature for the quantity under test.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  makeModel, admissible, conditionalCdf, conditionalPdf, cell, stripCdf, stripComparison, rateTable,
  sample, stripSample, ksDistance, ksThreshold, KS_CRITICAL, conditionalMass, reassembleDensity, reassembleCdf,
  posterior, makeSumModel, convolutionDensity, conditioningDensity, sampleSum, sumComparison,
  practiceProblem, problemText, solutionText, grade, answerKey, PRACTICE_FIELDS, SIGNAL_SETS, UNIFORM_WIDTHS,
  simpson, integrate, NORMAL_CDF_MAX_ERROR, RHO_MAX,
} from '../site/visualizations/conditioning-engine.js';

// ---- reference special functions written for these tests (not numerics.js) ----
const phi = t => Math.exp(-t * t / 2) / Math.sqrt(2 * Math.PI);
/** erf by its Maclaurin series for |z| ≤ 2.5 (largest term < 600, so rounding error < 1e-12),
 *  and erfc by Lentz's continued fraction beyond. */
function erfRef(z) {
  const az = Math.abs(z);
  if (az <= 2.5) {
    let term = z, sum = z;
    for (let n = 1; n < 200; n++) { term *= -z * z / n; const add = term / (2 * n + 1); sum += add; if (Math.abs(add) < 1e-17) break; }
    return 2 / Math.sqrt(Math.PI) * sum;
  }
  // erfc(z) = exp(−z²)/√π · 1/(z + (1/2)/(z + 1/(z + (3/2)/(z + 2/(z + …)))))
  let f = az, C = az, D = 0;
  for (let k = 1; k < 300; k++) {
    const a = k / 2; D = az + a * D; D = 1 / D; C = az + a / C; const delta = C * D; f *= delta; if (Math.abs(delta - 1) < 1e-16) break;
  }
  const erfc = Math.exp(-az * az) / Math.sqrt(Math.PI) / f;
  return Math.sign(z) * (1 - erfc);
}
const PhiRef = x => 0.5 * (1 + erfRef(x / Math.SQRT2));
const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} |${a} − ${b}| = ${Math.abs(a - b)} > ${tol}`);

test('reference Φ agrees with tabulated values', () => {
  // Φ(1) = 0.8413447460685429, Φ(2) = 0.9772498680518208, Φ(4) = 0.9999683287581669 (standard tables, 16 digits)
  close(PhiRef(1), 0.8413447460685429, 1e-13); close(PhiRef(2), 0.9772498680518208, 1e-13);
  close(PhiRef(4), 0.9999683287581669, 1e-13); close(PhiRef(-4), 1 - 0.9999683287581669, 1e-13);
});

test('quadrature helper is exact on cubics and splits at breakpoints', () => {
  close(simpson(t => t ** 3 - 2 * t, 0, 2, 2), 0, 1e-14);                        // ∫_0^2 t³ − 2t dt = 4 − 4
  close(integrate(t => (t < 0.3 ? 0 : 1), 0, 1, { breaks: [0.3] }).value, 0.7, 1e-14);
});

// ---- validation ----
test('invalid parameters and undetermined conditional laws raise RangeError', () => {
  assert.throws(() => makeModel({ kind: 'nope' }), RangeError);
  assert.throws(() => makeModel({ kind: 'gauss', rho: RHO_MAX + 0.01 }), RangeError);
  assert.throws(() => makeModel({ kind: 'gauss', rho: NaN }), RangeError);
  const tri = makeModel({ kind: 'triangle' });
  assert.throws(() => conditionalCdf(tri, 0.1, 0), RangeError, 'f_Y(0) = 0 at the triangle vertex');
  assert.throws(() => conditionalCdf(tri, 0.1, 1.2), RangeError, 'outside the support');
  assert.throws(() => conditionalPdf(tri, 0.1, -0.1), RangeError);
  assert.throws(() => stripCdf(tri, 0.5, 2, 0.1), RangeError, 'cell has probability 0');
  assert.throws(() => cell(tri, 0.5, 0), RangeError);
  const atom = makeModel({ kind: 'atom' });
  assert.throws(() => conditionalCdf(atom, 0.3, 0.5), RangeError, 'not an atom, no density');
  assert.equal(admissible(atom, 1).how, 'atom');
  assert.throws(() => sample(tri, 0, 1), RangeError);
  assert.throws(() => sample(tri, 10, -1), RangeError, 'seed must be uint32');
  assert.throws(() => posterior(tri, 1.5), RangeError, 'f_X(1.5) = 0');
  assert.throws(() => makeSumModel({ kind: 'exp', lambda: 0 }), RangeError);
});

// ---- conservation ----
test('∫ f_X|Y(x | y) dx = 1 for every admissible y', () => {
  // Triangle, x + y and two-point models: the integrand is piecewise linear in x and split at its kinks,
  // so Simpson is exact up to rounding (tolerance 1e-12).
  for (const kind of ['triangle', 'sum']) for (const y of [0.05, 0.3, 0.5, 0.99, 1]) close(conditionalMass(makeModel({ kind }), y).value, 1, 1e-12, `${kind} y=${y}`);
  for (const y of [0, 1]) close(conditionalMass(makeModel({ kind: 'atom' }), y).value, 1, 1e-12, `atom ${y}`);
  // Gaussian: smooth integrand on a ±12 s window (omitted mass < 4e-33). The step-halving estimate is
  // checked to be tiny first, and the tolerance 1e-9 is far above it.
  for (const rho of [-0.95, 0, 0.6]) for (const y of [-3, 0, 2.5]) {
    const r = conditionalMass(makeModel({ kind: 'gauss', rho }), y);
    assert.ok(r.estimate < 1e-10, `estimate ${r.estimate}`);
    close(r.value, 1, 1e-9, `gauss ρ=${rho} y=${y}`);
  }
});

// ---- strip → limit ----
test('triangle: strip-to-limit distance is exactly ε/(4y) inside, ε(2 − ε)/4 for the one-sided cell at y = 1', () => {
  // Hand derivation. With a = y − ε, b = y + ε inside [0, 1]: P(Y ∈ C) = b² − a² = 4yε and
  // P(X ≤ x, Y ∈ C) = x² − a² + 2x(b − x) for a < x < b. For a ≤ x ≤ y the strip CDF minus x/y equals
  // −(x − a)²/(4yε); for y ≤ x ≤ b it minus 1 equals −(x − b)²/(4yε). Both peak at x = y: ε/(4y).
  // Outside [a, b] the two CDFs agree exactly.
  // At y = 1 the cell is [1 − ε, 1]. The gap (−x² + 2x − a²)/(1 − a²) − x peaks at x* = 1 − ε + ε²/2 with
  // value ε(2 − ε)/4, which exceeds the value a(1 − a)/(1 + a) at x = a by ε³/(4(2 − ε)).
  const m = makeModel({ kind: 'triangle' });
  for (const y of [0.3, 0.5, 0.8]) for (const eps of [0.2, 0.1, 0.05, 0.01]) {
    if (eps > Math.min(y, 1 - y)) continue;
    const r = stripComparison(m, y, eps);
    close(r.sup, eps / (4 * y), 1e-12, `y=${y} ε=${eps}`);
    close(r.argmax, y, 1e-6);
  }
  for (const eps of [0.2, 0.1, 0.05]) {
    const r = stripComparison(m, 1, eps);
    assert.ok(r.cell.oneSided);
    close(r.sup, eps * (2 - eps) / 4, 1e-12, `one-sided ε=${eps}`);
  }
  // Pointwise check of the strip CDF at three x values against the hand formula.
  const y = 0.6, eps = 0.1, a = 0.5, b = 0.7;
  for (const x of [0.2, 0.55, 0.65, 0.9]) {
    const num = x <= a ? 2 * x * (b - a) : x >= b ? b * b - a * a : x * x - a * a + 2 * x * (b - x);
    close(stripCdf(m, x, y, eps), num / (b * b - a * a), 1e-14, `x=${x}`);
  }
});

test('x + y: symmetric cells reproduce the limit exactly; the one-sided cell at y = 1 is first order', () => {
  // f is linear in y, so both ∫_C f(u, t) dt and ∫_C f_Y(t) dt equal 2ε times the value at the midpoint y:
  // the strip law equals the limit for every interior symmetric cell.
  const m = makeModel({ kind: 'sum' });
  for (const [y, eps] of [[0.5, 0.3], [0.2, 0.15], [0.7, 0.05]]) assert.ok(stripComparison(m, y, eps).sup < 1e-14);
  const rt = rateTable(m, 0.4, [0.5, 0.2, 0.05, 0.01]);
  assert.equal(rt.exact, true, 'zero at small ε'); assert.equal(rt.order, null);
  assert.ok(rt.rows[0].sup > 1e-3, 'the ε = 0.5 cell is one-sided and does not cancel');
  // One-sided cell [1 − ε, 1]: by the same argument the strip law is F(· | 1 − ε/2), with
  // F(x | y) = (x²/2 + xy)/(y + ½). Reference sup over a 20001-point grid of that closed form.
  const F = (x, y) => (x * x / 2 + x * y) / (y + 0.5);
  for (const eps of [0.2, 0.1, 0.05]) {
    let ref = 0;
    for (let i = 0; i <= 20000; i++) { const x = i / 20000; ref = Math.max(ref, Math.abs(F(x, 1 - eps / 2) - F(x, 1))); }
    close(stripComparison(m, 1, eps).sup, ref, 1e-9, `ε=${eps}`);
    // First order: d(ε)/ε → sup_x |∂F/∂y(x, 1)|/2 = (1/8)/2.25/2 at x = ½.
    close(ref / eps, 1 / 36, 0.1 * eps / 36 + 2e-3, `rate ε=${eps}`);
  }
});

test('Gaussian: second-order convergence with the Taylor constant, and exactness when ρ = 0', () => {
  // ρ = 0: X ⫫ Y, so every strip law equals Φ (the engine's strip is a weighted average of one Φ value).
  const g0 = makeModel({ kind: 'gauss', rho: 0 });
  for (const eps of [0.5, 0.05]) assert.ok(stripComparison(g0, 1.2, eps).sup < 1e-12);
  // ρ ≠ 0, symmetric cell: with G(t) = φ(t)Φ((x − ρt)/s), expanding numerator and denominator,
  // strip − limit = ε²/6 · (G''(y) − F(x|y)φ''(y))/φ(y) + O(ε⁴). K = sup_x of the bracket/6, computed
  // here with the reference Φ and central differences (h = 1e-3, error O(h²)).
  const rho = 0.6, s = Math.sqrt(1 - rho * rho), y = 0.8, h = 1e-3;
  const G = (x, t) => phi(t) * PhiRef((x - rho * t) / s);
  const d2 = (f, t) => (f(t + h) - 2 * f(t) + f(t - h)) / (h * h);
  let K = 0;
  for (let i = 0; i <= 4000; i++) {
    const x = -4 + 8 * i / 4000, Fx = G(x, y) / phi(y);
    K = Math.max(K, Math.abs(d2(t => G(x, t), y) - Fx * d2(phi, y)) / (6 * phi(y)));
  }
  const m = makeModel({ kind: 'gauss', rho });
  for (const eps of [0.1, 0.05]) {
    const r = stripComparison(m, y, eps);
    // Relative tolerance 2%: the O(ε⁴) term is a few ε² relative to the leading term; 2·0.75e-7 covers the erf approximation.
    close(r.sup / (eps * eps), K, 0.02 * K + 2 * NORMAL_CDF_MAX_ERROR / (eps * eps), `ε=${eps}`);
  }
  const rt = rateTable(m, y, [0.4, 0.2, 0.1, 0.05]);
  close(rt.order, 2, 0.05);
});

test('two-point Y: inside a cell holding one atom the strip law is the elementary conditional law', () => {
  const m = makeModel({ kind: 'atom' });
  // Given Y = 1, X is uniform on (½, 1]: F(x | 1) = 2x − 1 there.
  for (const eps of [0.9, 0.3, 0.01]) {
    assert.ok(stripComparison(m, 1, eps).sup < 1e-15);
    close(stripCdf(m, 0.75, 1, eps), 0.5, 1e-15);
  }
  // A cell holding both atoms gives the unconditional law F_X(x) = x.
  close(stripCdf(m, 0.3, 0.5, 0.6), 0.3, 1e-15);
  // A cell holding no atom: undefined.
  assert.equal(stripComparison(m, 0.5, 0.2).defined, false);
  // Off an atom the limit is undetermined even when the cell holds an atom.
  const r = stripComparison(m, 0.3, 0.4);
  assert.equal(r.defined, true); assert.equal(r.limitDefined, false);
});

// ---- simulation, seeded ----
// KS thresholds: Kolmogorov's limit law gives P(√m·D_m > 1.949) → 0.001 for a continuous CDF.
// The threshold 1.949/√m is fixed a priori (α = 0.001), and the seeds are fixed, so the tests are deterministic.
test('seeded draws match the strip laws (KS on the m^(−1/2) scale)', () => {
  assert.equal(KS_CRITICAL['0.001'], 1.949);
  const tri = makeModel({ kind: 'triangle' });
  const pts = sample(tri, 200000, 620);
  assert.deepEqual(pts.slice(0, 3), sample(tri, 3, 620), 'reproducible from the seed');
  // Marginal of Y: F_Y(y) = y².
  const ys = pts.map(p => p[1]).sort((a, b) => a - b);
  assert.ok(ksDistance(ys, y => y * y) <= 1.949 / Math.sqrt(ys.length));
  // Strip around y = 0.6, ε = 0.1 against the hand formula above.
  const C = cell(tri, 0.6, 0.1), xs = stripSample(pts, C), a = 0.5, b = 0.7;
  const Fstrip = x => (x <= a ? 2 * x * (b - a) : x >= b ? b * b - a * a : x * x - a * a + 2 * x * (b - x)) / (b * b - a * a);
  assert.ok(xs.length > 1000);
  assert.ok(ksDistance(xs, Fstrip) <= ksThreshold(xs.length, '0.001'));
  // Gaussian strip CDF (engine quadrature) against simulation: independent of the quadrature.
  const g = makeModel({ kind: 'gauss', rho: 0.6 }), gp = sample(g, 200000, 17), gC = cell(g, 0.8, 0.25), gx = stripSample(gp, gC);
  assert.ok(ksDistance(gx, x => stripCdf(g, x, 0.8, 0.25)) <= ksThreshold(gx.length, '0.001'));
  // The x + y sampler: marginal F_X(x) = (x² + x)/2.
  const sp = sample(makeModel({ kind: 'sum' }), 50000, 3).map(p => p[0]).sort((p, q) => p - q);
  assert.ok(ksDistance(sp, x => (x * x + x) / 2) <= 1.949 / Math.sqrt(sp.length));
  assert.equal(ksThreshold(10), null, 'asymptotic values are not used for tiny m');
});

// ---- total probability and Bayes ----
test('law of total probability reassembles the analytic marginals (density and CDF forms)', () => {
  // Analytic marginals: triangle f_X = 2(1 − x), F_X = 1 − (1 − x)²; x + y: f_X = x + ½, F_X = (x² + x)/2;
  // Gaussian: φ and Φ; two-point: uniform on [0, 1].
  const tri = makeModel({ kind: 'triangle' }), sum = makeModel({ kind: 'sum' }), atom = makeModel({ kind: 'atom' });
  for (const x of [0, 0.1, 0.37, 0.5, 0.9, 1]) {
    close(reassembleDensity(tri, x).value, 2 * (1 - x), 1e-12, `tri f ${x}`);
    close(reassembleCdf(tri, x).value, 1 - (1 - x) ** 2, 1e-12, `tri F ${x}`);
    close(reassembleDensity(sum, x).value, x + 0.5, 1e-12, `sum f ${x}`);
    close(reassembleCdf(sum, x).value, (x * x + x) / 2, 1e-12, `sum F ${x}`);
    close(reassembleCdf(atom, x).value, x, 1e-15, `atom F ${x}`);
  }
  for (const x of [0.2, 0.7]) close(reassembleDensity(atom, x).value, 1, 1e-15);
  for (const rho of [-0.9, 0.6]) {
    const g = makeModel({ kind: 'gauss', rho });
    for (const x of [-2.5, 0, 0.7, 3]) {
      close(reassembleDensity(g, x).value, phi(x), 1e-10, `gauss f ρ=${rho} x=${x}`);
      // The CDF form uses Φ inside the integrand: its error budget is the erf bound plus quadrature.
      close(reassembleCdf(g, x).value, PhiRef(x), NORMAL_CDF_MAX_ERROR + 1e-9, `gauss F ρ=${rho} x=${x}`);
    }
  }
});

test("Bayes' formula gives the analytic posteriors and integrates to 1", () => {
  // Triangle: f_Y|X(y | x) = 1/(1 − x) on [x, 1]. x + y: (x + y)/(x + ½). Gaussian: N(ρx, 1 − ρ²).
  const tri = posterior(makeModel({ kind: 'triangle' }), 0.4, [0.2, 0.5, 0.9]);
  assert.deepEqual(tri.curve.map(p => +p.value.toFixed(12)), [0, +(1 / 0.6).toFixed(12), +(1 / 0.6).toFixed(12)]);
  close(tri.integral.value, 1, 1e-12);
  const sp = posterior(makeModel({ kind: 'sum' }), 0.3, [0, 0.5, 1]);
  sp.curve.forEach(p => close(p.value, (0.3 + p.y) / 0.8, 1e-12));
  const rho = -0.7, s = Math.sqrt(1 - rho * rho), gp = posterior(makeModel({ kind: 'gauss', rho }), 1.1, [-1, 0, 0.5]);
  gp.curve.forEach(p => close(p.value, phi((p.y - rho * 1.1) / s) / s, 1e-9));
  close(gp.integral.value, 1, 1e-9);
  const ap = posterior(makeModel({ kind: 'atom' }), 0.2);
  assert.deepEqual(ap.pmf, [{ y: 0, p: 1 }, { y: 1, p: 0 }]);
});

// ---- convolution ----
test('Exp–Exp convolution is Gamma(2, λ); simulation agrees', () => {
  for (const lambda of [0.5, 1, 3]) {
    const sm = makeSumModel({ kind: 'exp', lambda });
    for (const z of [0, 0.3, 1, 4]) {
      const ref = lambda * lambda * z * Math.exp(-lambda * z);   // ∫_0^z λe^{−λ(z−t)} λe^{−λt} dt
      close(convolutionDensity(sm, z).value, ref, 1e-13);
      close(conditioningDensity(sm, z).value, ref, 1e-13);
    }
  }
  const sm = makeSumModel({ kind: 'exp', lambda: 1.5 }), zs = sampleSum(sm, 20000, 44).sort((a, b) => a - b);
  assert.ok(ksDistance(zs, z => 1 - Math.exp(-1.5 * z) * (1 + 1.5 * z)) <= 1.949 / Math.sqrt(zs.length));
});

test('dependent Gaussians: the convolution formula fails, conditioning on Y does not', () => {
  // ρ = 0.5: Z = X + Y ~ N(0, 3). f_X * f_Y is the N(0, 2) density whatever ρ is.
  const sm = makeSumModel({ kind: 'gauss', rho: 0.5 });
  const nd = (z, v) => Math.exp(-z * z / (2 * v)) / Math.sqrt(2 * Math.PI * v);
  for (const z of [-2, 0, 1.3]) {
    close(convolutionDensity(sm, z).value, nd(z, 2), 1e-10);
    close(conditioningDensity(sm, z).value, nd(z, 3), 1e-10);
  }
  const cmp = sumComparison(sm);
  close(cmp.gapConv, nd(0, 2) - nd(0, 3), 1e-9, 'largest gap is at z = 0');
  assert.ok(cmp.gapCond < 1e-9);
  // Simulation: consistent with N(0, 3) and clearly inconsistent with N(0, 2).
  const zs = sampleSum(sm, 20000, 7).sort((a, b) => a - b), thr = 1.949 / Math.sqrt(zs.length);
  assert.ok(ksDistance(zs, z => PhiRef(z / Math.sqrt(3))) <= thr);
  assert.ok(ksDistance(zs, z => PhiRef(z / Math.SQRT2)) > 2 * thr);
  // ρ = 0: both formulas agree with N(0, 2).
  const s0 = makeSumModel({ kind: 'gauss', rho: 0 });
  assert.equal(s0.independent, true);
  close(conditioningDensity(s0, 0.4).value, nd(0.4, 2), 1e-10);
});

// ---- practice: a posterior and a convolution ----
// Reference implementations written here: the Gaussian density from its formula, the uniform density from its
// definition, and the density of U + V by a midpoint-rule convolution of the two uniform densities.
const gaussPdf = (t, s) => Math.exp(-0.5 * (t / s) ** 2) / (s * Math.sqrt(2 * Math.PI));
const unifPdf = (t, lo, hi) => (t >= lo && t <= hi ? 1 / (hi - lo) : 0);
const numericConvolution = (a, b, z, n = 20000) => { let s = 0; const h = b / n; for (let i = 0; i < n; i++) { const v = (i + 0.5) * h; s += unifPdf(z - v, 0, a) * unifPdf(v, 0, b) * h; } return s; };

test('practice (a): the posterior matches a direct Bayes computation and sums to 1', () => {
  let gauss = 0, unif = 0, three = 0;
  for (let seed = 1; seed <= 600; seed++) {
    const P = practiceProblem(seed);
    assert.ok(SIGNAL_SETS.some(v => v.join() === P.values.join()));
    const lik = P.values.map(s => (P.noise.kind === 'gauss' ? gaussPdf(P.x - s, P.noise.sigma) : unifPdf(P.x - s, -P.noise.c, P.noise.c)));
    const joint = lik.map((l, i) => l * P.weights[i] / P.W), fx = joint.reduce((p, q) => p + q, 0);
    assert.ok(fx > 0, `seed ${seed}: the observation is possible`);
    const post = joint.map(j => j / fx);
    post.forEach((p, i) => close(P.post[i], p, 1e-12, `seed ${seed} entry ${i}`));
    close(P.post.reduce((p, q) => p + q, 0), 1, 1e-12, `seed ${seed} sums to 1`);
    close(P.answers.p1, post[P.iA], 1e-12); close(P.answers.p2, post[P.iB], 1e-12);
    assert.notEqual(P.iA, P.iB);
    if (P.noise.kind === 'uniform') for (const s of P.values) assert.ok(Math.abs(Math.abs(P.x - s) - P.noise.c) > 1e-6, 'never on a window edge');
    gauss += P.noise.kind === 'gauss'; unif += P.noise.kind === 'uniform'; three += P.values.length === 3;
  }
  assert.ok(gauss > 200 && unif > 200 && three > 150, `mix: ${gauss} Gaussian, ${unif} uniform, ${three} three-valued`);
});

test('practice (b): the trapezoid density matches a numerical convolution in every region', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 600; seed++) {
    const P = practiceProblem(seed);
    assert.notEqual(P.a, P.b); assert.ok(UNIFORM_WIDTHS.includes(P.a) && UNIFORM_WIDTHS.includes(P.b));
    close(P.answers.f, numericConvolution(P.a, P.b, P.z), 1e-3, `seed ${seed}`);
    const m = Math.min(P.a, P.b), M = Math.max(P.a, P.b);
    const region = P.z < m ? 'rise' : P.z <= M ? 'flat' : 'fall';
    assert.ok(P.z > 0 && P.z < P.a + P.b); assert.equal(region, P.region, `seed ${seed}`);
    if (region === 'flat') close(P.answers.f, 1 / M, 1e-12);
    seen.add(region);
  }
  assert.equal(seen.size, 3);
});

test('practice text, solution steps, grading and answer key agree', () => {
  assert.deepEqual(PRACTICE_FIELDS.map(f => f.id), ['ans-p1', 'ans-p2', 'ans-f']);
  for (let seed = 1; seed <= 200; seed++) {
    const P = practiceProblem(seed), t = problemText(P), sol = solutionText(P);
    assert.deepEqual(practiceProblem(seed), P, 'deterministic');
    assert.match(t, /^\(a\) A signal S takes the values/); assert.match(t, /\(b\) U ~ U\[0, \d\] and V ~ U\[0, \d\]/);
    assert.ok(sol[2].includes(`p₁ = ${P.answers.p1.toFixed(4)}`) && sol[2].includes(`p₂ = ${P.answers.p2.toFixed(4)}`), sol[2]);
    assert.ok(sol[3].includes(`= ${P.answers.f.toFixed(4)}.`), sol[3]);
    assert.deepEqual(grade(P.answers, answerKey(P)), [true, true, true]);
    assert.deepEqual(grade(P.answers, [P.answers.p1.toFixed(4), P.answers.p2.toFixed(4), P.answers.f.toFixed(4)]), [true, true, true]);
    assert.deepEqual(grade(P.answers, ['', 'x', String(P.answers.f + 0.01)]), [false, false, false]);
  }
});

test('KS rejection rate at the 5% level is calibrated across seeds', () => {
  // Under a correct sampler each fixed-seed KS test rejects with probability ≈ 0.05, so the count over 200
  // seeds is Binomial(200, 0.05): mean 10, sd ≈ 3.1. Accepting 1..22 (about ±3.9 sd) catches a biased
  // sampler without depending on any single seed.
  const count = f => { let r = 0; for (let s = 1; s <= 200; s++) r += f(s) ? 1 : 0; return r; };
  const sm = makeSumModel({ kind: 'exp', lambda: 1 });
  const a = count(s => { const z = sampleSum(sm, 2000, s).sort((p, q) => p - q); return ksDistance(z, sm.trueCdf) > ksThreshold(z.length); });
  const t = makeModel({ kind: 'triangle' }), C = cell(t, 0.5, 0.1);
  const b = count(s => { const xs = stripSample(sample(t, 4000, s), C); return ksDistance(xs, x => stripCdf(t, x, 0.5, 0.1)) > ksThreshold(xs.length); });
  for (const r of [a, b]) assert.ok(r >= 1 && r <= 22, `rejections ${r}/200`);
});
