import test from 'node:test';
import assert from 'node:assert/strict';
import {
  logGamma, erfc, normalTail, LIMITS, mean, variance, secondMoment, absMean, tail, centralAbsMoment, logMgf, mgfDomain, chernoffAt,
  chernoffClosed, chernoffSearch, bounds, generalizedMarkov, bestShift, indicatorPicture, klBernoulli, sampleMeanBounds, PRESETS,
  presetKind, practiceProblem,
} from '../site/visualizations/tail-engine.js';

const rel = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol * Math.max(Math.abs(a), Math.abs(b), 1e-300), `${a} vs ${b}`);
const LAWS = Object.entries(PRESETS).map(([k, P]) => [presetKind(k), P]).concat([['binom', { n: 9, p: 0.6 }], ['poisson', { lambda: 0.4 }], ['gamma', { k: 7, theta: 0.3 }], ['gauss', { sigma: 3 }], ['lognormal', { sigma: 1.6 }]]);
const grid = (kind, P) => { const m = mean(kind, P), s = Math.sqrt(variance(kind, P)); return Array.from({ length: 41 }, (_, i) => m - s + (i * 7 * s) / 40).concat(isFinite(m) ? [Math.floor(m) + 1, Math.ceil(m + 2 * s)] : []); };

test('special functions against reference values', () => {
  rel(erfc(1), 0.157299207050285130658779, 1e-14);
  rel(erfc(3), 2.209049699858544137277613e-5, 1e-13);
  rel(erfc(6), 2.151973671249891311659335e-17, 1e-12);
  rel(erfc(-0.5), 1.520499877813046537682746, 1e-14);
  rel(normalTail(1.96), 0.0249978951482204, 1e-12);
  rel(Math.exp(logGamma(6)), 120, 1e-13); rel(Math.exp(logGamma(0.5)), Math.sqrt(Math.PI), 1e-13);
});

test('exact tails against independent computations, with the ≥ and > conventions for discrete laws', () => {
  // binomial and Poisson: brute-force sums from the bottom
  const P = { n: 20, p: 0.35 };
  const pmf = j => { let c = 1; for (let i = 0; i < j; i++) c = (c * (P.n - i)) / (i + 1); return c * P.p ** j * (1 - P.p) ** (P.n - j); };
  for (const t of [-1, 0, 3, 3.5, 7, 7.2, 12, 20, 20.5]) {
    let ge = 0, gt = 0; for (let j = 0; j <= P.n; j++) { if (j >= t) ge += pmf(j); if (j > t) gt += pmf(j); }
    const T = tail('binom', P, t); rel(T.ge, ge, 1e-12); rel(T.gt, gt || 0, 1e-11);
    if (Number.isInteger(t) && t >= 0 && t <= P.n) rel(T.ge - T.gt, pmf(t), 1e-10); else rel(T.ge, T.gt, 1e-12);
  }
  const L = 3.5; let cdfLess = 0, term = Math.exp(-L);
  for (let j = 0; j < 9; j++) { cdfLess += term; term *= L / (j + 1); }
  rel(tail('poisson', { lambda: L }, 9).ge, 1 - cdfLess, 1e-12);
  // Erlang tail against numerical integration of the density
  const k = 3, th = 1.5, t = 6, f = x => x ** (k - 1) * Math.exp(-x / th) / (2 * th ** k);
  let s = 0; const h = 0.001; for (let x = t; x < 80; x += h) s += (f(x) + 4 * f(x + h / 2) + f(x + h)) * h / 6;
  rel(tail('gamma', { k, theta: th }, t).ge, s, 1e-9);
  rel(tail('gauss', { sigma: 2 }, 3).ge, normalTail(1.5), 1e-15);
  rel(tail('lognormal', { sigma: 0.7 }, Math.exp(0.7)).ge, normalTail(1), 1e-14);
});

test('means, variances and central absolute moments', () => {
  for (const [kind, P] of LAWS) {
    rel(centralAbsMoment(kind, P, 2).value, variance(kind, P), 1e-6);
    rel(secondMoment(kind, P), variance(kind, P) + mean(kind, P) ** 2, 1e-14);
  }
  rel(centralAbsMoment('gauss', { sigma: 1.2 }, 1).value, 1.2 * Math.sqrt(2 / Math.PI), 1e-13);
  rel(centralAbsMoment('gauss', { sigma: 1 }, 4).value, 3, 1e-13);
  rel(absMean('gauss', { sigma: 2 }), 2 * Math.sqrt(2 / Math.PI), 1e-14);
  // Poisson fourth central moment λ + 3λ²
  rel(centralAbsMoment('poisson', { lambda: 3.5 }, 4).value, 3.5 + 3 * 3.5 ** 2, 1e-10);
  // exponential: E|X − θ|³ = θ³(12/e − 2)
  rel(centralAbsMoment('gamma', { k: 1, theta: 2 }, 3).value, 8 * (12 / Math.E - 2), 1e-6);
  assert.throws(() => centralAbsMoment('gauss', { sigma: 1 }, 0), RangeError);
});

test('every bound is at least the exact tail, over a grid of t, for every law', () => {
  for (const [kind, P] of LAWS) {
    const D = mgfDomain(kind, P), m = mean(kind, P), v = variance(kind, P);
    for (const t of grid(kind, P)) {
      const ex = tail(kind, P, t).ge, slack = 1e-12;
      for (const q of [0.5, 1, 2, 3.5, 6]) {
        const B = bounds(kind, P, t, { q });
        for (const name of ['markov', 'secondUncentered', 'chebyshev']) if (B[name] != null) assert.ok(B[name] >= ex - slack, `${kind} ${name} t=${t}`);
        if (B.moment != null) assert.ok(B.moment + B.momentErr >= ex - slack, `${kind} q=${q} t=${t}`);
      }
      if (t > m) for (const c of [0, 0.3, v / (t - m), 5]) assert.ok(generalizedMarkov(kind, P, t, c) >= ex - slack, `${kind} gM c=${c}`);
      if (D.finiteNearZero) {
        const C = chernoffClosed(kind, P, t); assert.ok(C.bound >= ex - slack, `${kind} Chernoff t=${t}`);
        const top = Number.isFinite(D.sMax) ? D.sMax * 0.999 : 6;
        for (let i = 0; i <= 30; i++) { const s = (top * i) / 30, b = chernoffAt(kind, P, t, s); if (Number.isFinite(b)) assert.ok(b >= ex - slack, `${kind} s=${s}`); }
      }
    }
  }
});

test('Gaussian Chernoff: s* = t/σ² and the bound is exp(−t²/2σ²)', () => {
  for (const sigma of [0.5, 1, 1.2, 3]) for (const t of [0.4, 1, 2.5, 6]) {
    const C = chernoffClosed('gauss', { sigma }, t);
    rel(C.s, t / sigma ** 2, 1e-15); rel(C.bound, Math.exp(-(t * t) / (2 * sigma * sigma)), 1e-13);
  }
  assert.deepEqual(chernoffClosed('gauss', { sigma: 1 }, -1), { s: 0, bound: 1, available: true });
});

test('brute-force minimisation over s matches the closed form for every light-tailed law', () => {
  for (const [kind, P] of LAWS) {
    const D = mgfDomain(kind, P); if (!D.finiteNearZero) continue;
    const m = mean(kind, P), s0 = Math.sqrt(variance(kind, P));
    for (const t of [m + 0.5 * s0, m + 2 * s0, m + 4 * s0]) {
      if (kind === 'binom' && t >= P.n) continue;
      const C = chernoffClosed(kind, P, t), top = Number.isFinite(D.sMax) ? D.sMax * 0.9999 : 4 * C.s + 1;
      let best = Infinity; for (let i = 0; i <= 20000; i++) best = Math.min(best, chernoffAt(kind, P, t, (top * i) / 20000));
      assert.ok(best >= C.bound * (1 - 1e-12), `${kind} t=${t}: grid beat the closed form`);
      rel(best, C.bound, 1e-4);
      rel(chernoffSearch(kind, P, t).bound, C.bound, 1e-9);
    }
  }
});

test('heavy tail: the lognormal MGF is infinite for s > 0, so Chernoff is unavailable while moment bounds work', () => {
  const P = PRESETS.lognormal;
  assert.equal(logMgf('lognormal', P, 0.01), Infinity);
  assert.equal(mgfDomain('lognormal', P).finiteNearZero, false);
  assert.equal(chernoffClosed('lognormal', P, 5).available, false);
  const B = bounds('lognormal', P, 6, { q: 3 });
  assert.ok(B.markov > 0 && B.chebyshev > 0 && B.moment > 0 && B.moment >= B.exact.ge);
});

test('the Bernoulli-mean Chernoff bound is exp(−n·D(a‖p)), and Chebyshev decays only like 1/n', () => {
  for (const [p, a] of [[0.3, 0.45], [0.5, 0.6], [0.1, 0.2]]) for (const n of [10, 40, 160, 640]) {
    const S = sampleMeanBounds(p, a, n), D = klBernoulli(a, p);
    rel(S.chernoff, Math.exp(-n * D), 1e-14);
    rel(chernoffClosed('binom', { n, p }, n * a).bound, S.chernoff, 1e-9);
    assert.ok(S.chernoff >= S.exact - 1e-15 && S.chebyshev >= S.exact - 1e-15);
    rel(S.chebyshev * n, p * (1 - p) / (a - p) ** 2, 1e-14);
  }
  rel(klBernoulli(0.5, 0.5), 0, 1e-15);
  assert.throws(() => sampleMeanBounds(0.5, 0.4, 10), RangeError);
});

test('generalized Markov: the best shift gives σ²/(σ² + (t − m)²), never worse than Chebyshev', () => {
  for (const [kind, P] of LAWS) {
    const m = mean(kind, P), v = variance(kind, P);
    for (const d of [0.5, 1, 3]) {
      const t = m + d * Math.sqrt(v), c = bestShift(kind, P, t), b = generalizedMarkov(kind, P, t, c);
      rel(b, v / (v + (t - m) ** 2), 1e-12);
      assert.ok(b <= v / (t - m) ** 2 + 1e-15);
      for (const c2 of [0, c / 2, 2 * c]) assert.ok(generalizedMarkov(kind, P, t, c2) >= b - 1e-15);
    }
  }
  assert.equal(generalizedMarkov('gauss', { sigma: 1 }, -1, 0), null);
});

test('the indicator picture: |y|^k ≥ ε^k·𝟙(|y| > ε) at every point', () => {
  const ys = Array.from({ length: 401 }, (_, i) => -4 + i / 50);
  for (const k of [0.5, 1, 2, 3.3]) for (const eps of [0.3, 1, 2.5]) for (const p of indicatorPicture(k, eps, ys)) assert.ok(p.power >= p.step);
  assert.throws(() => indicatorPicture(0, 1, [0]), RangeError);
});

test('practice answers are checked independently', () => {
  for (let s = 1; s < 150; s++) {
    const p = practiceProblem(s), m = mean(p.kind, p.P), v = variance(p.kind, p.P);
    rel(p.answers.markov, m / p.t, 1e-14);
    rel(p.answers.chebyshev, v / (p.t - m) ** 2, 1e-14);
    assert.ok(p.answers.chernoff <= 1 && p.answers.chernoff >= tail(p.kind, p.P, p.t).ge * (1 - 1e-12));
    if (p.kind === 'binom') assert.ok(p.t < p.P.n);
    assert.ok(p.t > m);
  }
});

test('parameters are validated', () => {
  assert.throws(() => tail('binom', { n: 2.5, p: 0.3 }, 1), RangeError);
  assert.throws(() => tail('poisson', { lambda: 0 }, 1), RangeError);
  assert.throws(() => tail('cauchy', {}, 1), RangeError);
  assert.ok(LIMITS.gauss.sigma[0] > 0);
});
