import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cmul, cabs, LAWS, LAW_KEYS, law, lognormal, derivativeMoments, affineCf, draws, empiricalCf, PAIRS, pair, sliceCf, sliceMoments,
  invertDensity, histogram, productCf, sumCheck, practiceProblem,
} from '../site/visualizations/cf-engine.js';
import { createUniform } from '../site/visualizations/prng.js';

const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);
const SETTINGS = [['exponential', { lambda: 0.4 }], ['exponential', { lambda: 3 }], ['laplace', { beta: 0.3 }], ['laplace', { beta: 2 }], ['uniform', {}],
  ['binomial', { n: 1, p: 0.5 }], ['binomial', { n: 12, p: 0.8 }], ['cauchy', { gamma: 0.5 }], ['cauchy', { gamma: 2 }]];
/** Simpson's rule on [lo, hi]. */
const simpson = (f, lo, hi, n = 20000) => { const h = (hi - lo) / n; let s = f(lo) + f(hi); for (let j = 1; j < n; j++) s += (j % 2 ? 4 : 2) * f(lo + j * h); return (s * h) / 3; };
/** E[e^{iuX}] computed directly from the density or pmf, independent of the closed forms. */
function directCf(L, u) {
  if (L.discrete) return L.pmf.reduce(([re, im], q, k) => [re + q * Math.cos(u * k), im + q * Math.sin(u * k)], [0, 0]);
  if (L.key === 'cauchy') { const g = L.params.gamma; return [simpson(t => Math.cos(u * g * Math.tan(t)) / Math.PI, -Math.PI / 2 + 1e-9, Math.PI / 2 - 1e-9, 200000), 0]; }
  const [lo, hi] = L.key === 'uniform' ? [-1, 1] : L.key === 'exponential' ? [0, 60 / L.params.lambda] : [-60 * L.params.beta, 60 * L.params.beta];
  return [simpson(x => Math.cos(u * x) * L.pdf(x), lo, hi, 200000), simpson(x => Math.sin(u * x) * L.pdf(x), lo, hi, 200000)];
}

test('every closed-form CF matches E[e^{iuX}] computed directly from the law', () => {
  for (const [k, p] of SETTINGS) {
    const L = law(k, p);
    for (const u of [-2.3, -0.7, 0.4, 1.1, 3]) {
      const a = L.cf(u), d = directCf(L, u);
      close(a[0], d[0], 2e-4, `${k} re u=${u}`); close(a[1], d[1], 2e-4, `${k} im u=${u}`);
    }
  }
});

test('|φ(u)| ≤ 1 and φ(0) = 1 on a grid, for every law', () => {
  for (const [k, p] of SETTINGS) {
    const L = law(k, p); close(L.cf(0)[0], 1, 1e-15, k); close(L.cf(0)[1], 0, 1e-15, k);
    for (let i = -400; i <= 400; i++) assert.ok(cabs(L.cf(i / 20)) <= 1 + 1e-12, `${k} at ${i / 20}`);
  }
});

test('central differences of φ at 0 match the exact first and second moments', () => {
  for (const [k, p] of SETTINGS.filter(([k]) => k !== 'cauchy')) {
    const L = law(k, p), D = derivativeMoments(L.cf, 1e-3), scale = Math.max(1, L.moment(2));
    close(D.mean, L.moment(1), 1e-5 * scale, `${k} mean`); close(D.second, L.moment(2), 1e-4 * scale, `${k} second`);
  }
  // the exact moments themselves, against integration of the density
  for (const [k, p] of [['exponential', { lambda: 0.8 }], ['laplace', { beta: 1.3 }], ['uniform', {}]]) {
    const L = law(k, p), [lo, hi] = k === 'uniform' ? [-1, 1] : k === 'exponential' ? [0, 80] : [-60, 60];
    for (const m of [1, 2, 3, 4]) close(simpson(x => x ** m * L.pdf(x), lo, hi, 200000), L.moment(m), 1e-6 * Math.max(1, L.moment(m)), `${k} E X^${m}`);
  }
});

test('Cauchy: the one-sided difference quotients at 0 tend to −γ and +γ, so φ has a kink and X has no mean', () => {
  for (const g of [0.5, 1, 2]) {
    const L = law('cauchy', { gamma: g });
    for (const h of [1e-2, 1e-4]) { const D = derivativeMoments(L.cf, h); close(D.right[0], -g, 2 * g * g * h, 'right'); close(D.left[0], g, 2 * g * g * h, 'left'); close(D.mean, 0, 1e-12); }
    assert.ok(Number.isNaN(L.moment(1)));
  }
});

test('the affine rule φ_{aX+b}(v) = e^{ibv}φ_X(av) matches the empirical CF of transformed draws', () => {
  for (const [k, p] of [['exponential', { lambda: 1.5 }], ['laplace', { beta: 0.8 }], ['binomial', { n: 6, p: 0.35 }]]) {
    const L = law(k, p), a = -1.7, b = 0.9, ys = draws(L.sample, 20000, 5).map(x => a * x + b), f = affineCf(L.cf, a, b);
    for (const v of [-1.5, -0.4, 0.3, 1, 2.2]) { const e = empiricalCf(ys, v), t = f(v); close(cabs([e[0] - t[0], e[1] - t[1]]), 0, 0.03, `${k} v=${v}`); }
  }
});

test('the product rule matches the empirical CF of simulated independent sums (fixed seed)', () => {
  for (const [ka, kb] of [['exponential', 'laplace'], ['uniform', 'binomial'], ['binomial', 'laplace'], ['laplace', 'laplace']]) {
    const res = sumCheck(law(ka), law(kb), { n: 20000, seed: 21 });
    assert.ok(res.maxGap < 0.03, `${ka}+${kb}: ${res.maxGap}`);
  }
  // and the product itself is the CF of the sum computed exactly for two discrete laws (a convolution)
  const A = law('binomial', { n: 3, p: 0.4 }), B = law('binomial', { n: 5, p: 0.4 }), S = law('binomial', { n: 8, p: 0.4 }), P = productCf(A.cf, B.cf);
  for (const u of [0.3, 1.7, 2.9]) { close(P(u)[0], S.cf(u)[0], 1e-12); close(P(u)[1], S.cf(u)[1], 1e-12); }
});

test('the slice identity φ_Y(v) = e^{ibv}φ_X(v·a) holds for Y = aᵀX + b', () => {
  for (const key of Object.keys(PAIRS)) {
    const pr = pair(key), a = [0.8, -1.3], b = 0.5, r = createUniform(9), ys = Array.from({ length: 20000 }, () => { const x = pr.sample(r); return a[0] * x[0] + a[1] * x[1] + b; });
    const f = sliceCf(pr, a, b);
    for (const v of [-1.2, -0.3, 0.6, 1.5]) { const e = empiricalCf(ys, v), t = f(v); close(cabs([e[0] - t[0], e[1] - t[1]]), 0, 0.03, `${key} v=${v}`); }
    const M = sliceMoments(pr, a, b), mean = ys.reduce((s, y) => s + y, 0) / ys.length, v2 = ys.reduce((s, y) => s + (y - mean) ** 2, 0) / ys.length;
    close(mean, M.mean, 0.04, `${key} mean`); close(v2 / M.variance, 1, 0.05, `${key} variance`);
  }
  // Gaussian: the slice is exactly the N(b, aᵀΣa) characteristic function
  const g = pair('gauss'), a = [1.1, 0.4], b = -0.7, M = sliceMoments(g, a, b), f = sliceCf(g, a, b);
  for (const v of [-2, -0.5, 0.9, 3]) { const t = [Math.cos(b * v) * Math.exp(-0.5 * M.variance * v * v), Math.sin(b * v) * Math.exp(-0.5 * M.variance * v * v)]; close(f(v)[0], t[0], 1e-14); close(f(v)[1], t[1], 1e-14); }
});

test('numeric inversion recovers the density to within 3e−3', () => {
  const ys = [-2.5, -1, -0.2, 0.3, 1.4, 3];
  const check = (cf, pdf, name) => invertDensity(cf, ys).forEach((f, i) => close(f, pdf(ys[i]), 3e-3, `${name} y=${ys[i]}`));
  check(law('laplace', { beta: 0.8 }).cf, law('laplace', { beta: 0.8 }).pdf, 'Laplace');
  check(law('cauchy', { gamma: 0.7 }).cf, law('cauchy', { gamma: 0.7 }).pdf, 'Cauchy');
  const g = pair('gauss'), a = [0.6, 1], M = sliceMoments(g, a, 0.4);
  check(sliceCf(g, a, 0.4), y => Math.exp(-((y - M.mean) ** 2) / (2 * M.variance)) / Math.sqrt(2 * Math.PI * M.variance), 'Gaussian slice');
  // X1 + X2 for independent exponentials with rates 1 and 2.5: density λ1λ2/(λ2 − λ1)·(e^{−λ1 y} − e^{−λ2 y}) for y ≥ 0
  const e = pair('exponential', { l1: 1, l2: 2.5 });
  check(sliceCf(e, [1, 1], 0), y => (y < 0 ? 0 : (2.5 / 1.5) * (Math.exp(-y) - Math.exp(-2.5 * y))), 'exponential sum');
});

test('a histogram of draws approximates the inverted density', () => {
  const pr = pair('laplace'), a = [1, 0.5], r = createUniform(3), ys = Array.from({ length: 40000 }, () => { const x = pr.sample(r); return a[0] * x[0] + a[1] * x[1]; });
  const H = histogram(ys, -4, 4, 32), inv = invertDensity(sliceCf(pr, a, 0), H.map(h => h.x));
  close(H.reduce((s, h) => s + h.density * 0.25, 0), 1, 0.03);
  H.forEach((h, i) => close(h.density, inv[i], 0.04, `bin ${h.x}`));
});

test('MGF finiteness: the exponential ψ is finite only below λ; a lognormal has every moment but ψ(s) = ∞ for s > 0', () => {
  const E = law('exponential', { lambda: 2 });
  close(simpson(x => Math.exp(1.2 * x) * E.pdf(x), 0, 80), 2 / (2 - 1.2), 1e-6);
  assert.deepEqual([E.mgf.hi, E.mgf.hiClosed], [2, false]);
  assert.deepEqual([law('cauchy').mgf.lo, law('cauchy').mgf.hi], [0, 0]);
  const LN = lognormal(0, 0.7), pdf = x => Math.exp(-(Math.log(x) ** 2) / (2 * 0.49)) / (x * 0.7 * Math.sqrt(2 * Math.PI));
  for (const k of [1, 2, 4]) close(simpson(x => x ** k * pdf(x), 1e-9, 400, 400000), LN.moment(k), 1e-4 * LN.moment(k), `E X^${k}`);
  // partial integrals of e^{sx} f(x) keep growing without bound for s = 0.2
  const partial = T => simpson(x => Math.exp(0.2 * x + Math.log(pdf(x))), 1e-9, T, 400000);
  assert.ok(partial(400) > 1e6 * partial(60), `${partial(60)} ${partial(400)}`);
  assert.equal(LN.mgf.hi, 0);
});

test('practice answers are checked independently', () => {
  const ref = { exponential: ({ lambda }) => [1 / lambda, 1 / lambda ** 2, u => 1 / Math.sqrt(1 + (u / lambda) ** 2)],
    laplace: ({ beta }) => [0, 2 * beta ** 2, u => 1 / (1 + beta * beta * u * u)],
    uniform: () => [0, 1 / 3, u => Math.abs(Math.sin(u) / u)],
    binomial: ({ n, p }) => [n * p, n * p * (1 - p), u => Math.sqrt(1 - 2 * p * (1 - p) * (1 - Math.cos(u))) ** n] };
  for (let s = 1; s < 200; s++) {
    const P = practiceProblem(s), [m, v, mod] = ref[P.kind](P.params);
    close(P.answers.mean, P.a * m + P.b, 1e-12); close(P.answers.variance, P.a * P.a * v, 1e-9); close(P.answers.modulus, mod(P.a * P.v0), 1e-12);
  }
});

test('parameter validation and helpers', () => {
  assert.throws(() => law('exponential', { lambda: 0 }), RangeError); assert.throws(() => law('binomial', { n: 0.5 }), RangeError);
  assert.throws(() => law('nope'), RangeError); assert.throws(() => pair('gauss', { rho: 1 }), RangeError);
  assert.deepEqual(cmul([1, 2], [3, -1]), [5, 5]);
  assert.equal(LAW_KEYS.length, Object.keys(LAWS).length);
});
