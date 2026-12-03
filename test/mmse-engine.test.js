import test from 'node:test';
import assert from 'node:assert/strict';
import {
  makeModel, analyze, linearMmse, conditionalMean, quadratureGrid, expectY, sample, sampleMoment, TEST_FUNCTIONS,
  derivationSteps, practiceProblem, checkNumeric,
} from '../site/visualizations/mmse-engine.js';

// ---- Independent references (not the engine's algorithm) ----
const SQ3 = Math.sqrt(3);
const phi = z => Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
/** E[F(Z)], Z ~ N(0,1): trapezoid rule on [−10, 10] split at the given jump points, segment ends
 *  evaluated as one-sided limits, then one Richardson step (T(h/2)·4 − T(h))/3. */
function normalExpect(F, breaks = []) {
  const pts = [-10, ...breaks.filter(b => b > -10 && b < 10).sort((a, b) => a - b), 10];
  const trap = n => {
    let s = 0;
    for (let k = 0; k + 1 < pts.length; k++) {
      const a = pts[k], b = pts[k + 1], h = (b - a) / n;
      for (let i = 0; i <= n; i++) {
        const z = i === 0 ? a + 1e-7 * h : i === n ? b - 1e-7 * h : a + i * h;
        s += (i === 0 || i === n ? 0.5 : 1) * h * F(z) * phi(z);
      }
    }
    return s;
  };
  return (4 * trap(40000) - trap(20000)) / 3;
}
const sgn = y => (y > 0 ? 1 : y < 0 ? -1 : 0);
const G = Object.fromEntries(TEST_FUNCTIONS.map(t => [t.id, t.fn]));
const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b} (tol ${tol})`);

test('parameter domains are enforced', () => {
  assert.throws(() => makeModel({ kind: 'gaussian', rho: 1.01 }), RangeError);
  assert.throws(() => makeModel({ kind: 'gaussian', sx: 0.4 }), RangeError);
  assert.throws(() => makeModel({ kind: 'binary', p: 0 }), RangeError);
  assert.throws(() => makeModel({ kind: 'binary', sigma: 0.1 }), RangeError);
  assert.throws(() => makeModel({ kind: 'quadratic', tau: -0.1 }), RangeError);
  assert.throws(() => makeModel({ kind: 'linear', c: NaN }), RangeError);
  assert.throws(() => makeModel({ kind: 'poisson' }), RangeError);
  assert.throws(() => linearMmse({ EX: 0, EY: 0, VarX: 1, VarY: 1, Cov: 1.5 }), RangeError, 'Cov² > VarX·VarY');
  assert.throws(() => sample(makeModel(), 0, 1), RangeError);
});

test('Gaussian model: orthogonality values match Isserlis closed forms for an arbitrary affine h', () => {
  for (const [sx, sy, rho] of [[1, 1, 0.6], [2, 0.5, -0.9], [0.5, 2, 0], [1.5, 1.2, 1]]) {
    const m = makeModel({ kind: 'gaussian', sx, sy, rho }), a = 0.37, b = -0.21, A = analyze(m, { a, b });
    const ref = { one: -b, y: rho * sx * sy - a * sy * sy, y2: -b * sy * sy, y3: 3 * rho * sx * sy ** 3 - 3 * a * sy ** 4, sgn: (rho * sx - a * sy) * Math.sqrt(2 / Math.PI) };
    for (const o of A.est.user.ortho) close(o.value, ref[o.id], 1e-9, `${o.id} ρ=${rho}`);
    close(A.mmse, sx * sx * (1 - rho * rho), 1e-12);
    close(A.est.mmse.mse, sx * sx * (1 - rho * rho), 1e-9, 'quadrature agrees with the closed form');
    close(A.lin.a, rho * sx / sy, 1e-12); assert.equal(A.lin.b, 0);
    assert.ok(A.gap < 1e-12 && A.equalLinear);
  }
});

test('binary model: E[X | Y] passes the orthogonality principle against the forward model (Y = X + N)', () => {
  for (const [p, s] of [[0.5, 1], [0.3, 0.4], [0.8, 2.5], [0.5, 0.15]]) {
    const m = makeModel({ kind: 'binary', p, sigma: s });
    for (const t of TEST_FUNCTIONS) {
      // E[(X − m(Y)) g(Y)] = p E[(1 − m(1+σZ)) g(1+σZ)] + (1−p) E[(−1 − m(−1+σZ)) g(−1+σZ)], g may jump at Y = 0.
      const v = p * normalExpect(z => (1 - m.m(1 + s * z)) * t.fn(1 + s * z), [-1 / s])
        + (1 - p) * normalExpect(z => (-1 - m.m(-1 + s * z)) * t.fn(-1 + s * z), [1 / s]);
      close(v, 0, 1e-7, `${t.id} p=${p} σ=${s}`);
    }
  }
});

test('binary model: MMSE agrees with an independent Bayes-posterior evaluation, and lies below the linear MMSE', () => {
  for (const [p, s] of [[0.5, 1], [0.3, 0.4], [0.8, 2.5], [0.5, 0.15]]) {
    const m = makeModel({ kind: 'binary', p, sigma: s }), A = analyze(m);
    const post = y => { const u = p * phi((y - 1) / s), w = (1 - p) * phi((y + 1) / s); return u / (u + w); }; // P(X = 1 | Y = y)
    const mse = y => 4 * post(y) * (1 - post(y));                                                          // Var(X | Y = y)
    const ref = p * normalExpect(z => mse(1 + s * z)) + (1 - p) * normalExpect(z => mse(-1 + s * z));
    close(A.mmse, ref, 1e-8, `p=${p} σ=${s}`);
    assert.equal(A.mmseExact, false, 'reported as numerical, not closed form');
    assert.ok(A.quadErr < 1e-8, `error estimate ${A.quadErr}`);
    const VarX = 4 * p * (1 - p);
    close(A.lmmse, VarX * s * s / (VarX + s * s), 1e-12);
    assert.ok(A.mmse < A.lmmse && A.lmmse < VarX);
    close(A.gap, A.lmmse - A.mmse, 1e-8, 'price of linearity = LMMSE − MMSE');
  }
  close(analyze(makeModel({ kind: 'binary', p: 0.5, sigma: 1 })).mmse, 0.4496, 5e-5, 'value printed in Example 1');
});

test('quadratic model: orthogonality values match N(μ, 1) moment closed forms', () => {
  for (const [mu, tau] of [[0, 0.5], [0.5, 0.5], [-1.5, 2], [1, 0]]) {
    const mom = [1, mu, 1 + mu * mu, mu ** 3 + 3 * mu, mu ** 4 + 6 * mu * mu + 3, mu ** 5 + 10 * mu ** 3 + 15 * mu];
    const m = makeModel({ kind: 'quadratic', mu, tau }), a = -0.4, b = 0.9, A = analyze(m, { a, b });
    const ref = k => mom[k + 2] - a * mom[k + 1] - b * mom[k];
    const sgnRef = normalExpect(z => ((mu + z) ** 2 - a * (mu + z) - b) * sgn(mu + z), [-mu]);
    const want = { one: ref(0), y: ref(1), y2: ref(2), y3: ref(3), sgn: sgnRef };
    for (const o of A.est.user.ortho) close(o.value, want[o.id], 1e-8 * Math.max(1, Math.abs(want[o.id])), `${o.id} μ=${mu}`);
    close(A.lin.a, 2 * mu, 1e-12); close(A.lin.b, 1 - mu * mu, 1e-12);
    close(A.lmmse, 2 + tau * tau, 1e-12); close(A.mmse, tau * tau, 0);
    close(A.gap, 2, 1e-8, 'E[(Y² − a*Y − b*)²] = Var(Y²) − Cov²/Var Y = 2');
  }
  const A = analyze(makeModel({ kind: 'quadratic', mu: 0.5, tau: 0.5 }));
  const lin = Object.fromEntries(A.est.linear.ortho.map(o => [o.id, o]));
  assert.ok(lin.one.zero && lin.y.zero, 'Ê is orthogonal to 1 and Y');
  close(lin.y2.value, 2, 1e-9, 'but not to Y²'); assert.equal(lin.y2.zero, false);
});

test('linear non-Gaussian model: closed forms, and E[X | Y] = Ê although nothing is Gaussian', () => {
  const EabsY = SQ3 / 2, EY4 = 9 / 5;
  for (const [c, s] of [[1, 0.5], [-2, 2], [0.3, 0]]) {
    const m = makeModel({ kind: 'linear', c, s }), a = 0.8, b = 0.1, A = analyze(m, { a, b });
    const EYg = { one: 0, y: 1, y2: 0, y3: EY4, sgn: EabsY }, Eg = { one: 1, y: 0, y2: 1, y3: 0, sgn: 0 };
    for (const o of A.est.user.ortho) close(o.value, (c - a) * EYg[o.id] - b * Eg[o.id], 1e-9, `${o.id} c=${c}`);
    close(A.mmse, s * s, 0); close(A.lmmse, s * s, 1e-12); assert.ok(A.gap < 1e-14 && A.equalLinear);
    assert.equal(A.independence.mmse.status, 'independent'); assert.equal(A.independence.linear.status, 'independent');
  }
  const m = makeModel({ kind: 'linear', c: 1, s: 0.5 });
  assert.equal(conditionalMean(m, 2), null, 'off the support of Y the conditional mean is not determined');
  assert.equal(conditionalMean(m, 1), 1);
});

test('Pythagoras: MSE(g) = MMSE + E[(E[X|Y] − Ê)²] + E[(Ê − g)²] for every affine g', () => {
  for (const spec of [{ kind: 'gaussian', rho: -0.4, sx: 1.5 }, { kind: 'binary', p: 0.3, sigma: 0.7 }, { kind: 'quadratic', mu: 0.8, tau: 1 }, { kind: 'linear', c: -1, s: 0.3 }]) {
    const m = makeModel(spec);
    for (const a of [-3, -0.5, 0, 1.2, 4]) for (const b of [-2, 0, 1.5]) {
      const A = analyze(m, { a, b }), scale = Math.max(1, A.userMseClosed);
      close(A.est.user.mse, A.userMseClosed, 1e-9 * scale, `numerical vs closed MSE ${spec.kind} a=${a} b=${b}`);
      close(A.mmse + A.gap + A.excess, A.userMseClosed, 1e-8 * scale, `three orthogonal pieces ${spec.kind}`);
      assert.ok(A.userMseClosed >= A.lmmse - 1e-12 && A.lmmse >= A.mmse - 1e-12);
    }
  }
});

test('residual independence: theorems where they apply, explicit witnesses otherwise', () => {
  const bin = analyze(makeModel({ kind: 'binary', p: 0.5, sigma: 1 }));
  assert.equal(bin.independence.mmse.status, 'dependent');
  assert.equal(bin.independence.mmse.witness, 'cov', 'orthogonal (E[e | Y] = 0) but the spread depends on Y');
  close(bin.est.mmse.varCondMean, 0, 1e-12);
  close(bin.est.mmse.covE2Y2, -0.633, 5e-4, 'value printed in Example 1');
  for (const o of bin.est.mmse.ortho) assert.ok(o.zero, o.id);
  const quad = analyze(makeModel({ kind: 'quadratic', mu: 0.7, tau: 0.5 }));
  assert.equal(quad.independence.mmse.status, 'independent');
  assert.equal(quad.independence.linear.status, 'dependent');
  assert.equal(quad.independence.linear.witness, 'mean');
  close(quad.est.linear.varCondMean, 2, 1e-8, 'Var(Y² − a*Y − b*) = 2 for any μ');
  const gau = analyze(makeModel({ kind: 'gaussian', rho: 0.6 }), { a: 0.1, b: 0 });
  assert.equal(gau.independence.mmse.status, 'independent');
  assert.equal(gau.independence.user.status, 'dependent', 'a ≠ a* leaves a correlated residual');
  const shift = analyze(makeModel({ kind: 'gaussian', rho: 0.6 }), { a: 0.6, b: 0.4 });
  assert.equal(shift.independence.user.status, 'independent', 'a constant shift of an independent residual stays independent');
});

test('degenerate cases: Var Y = 0, ρ = ±1, τ = 0', () => {
  assert.deepEqual(linearMmse({ EX: 2, EY: 5, VarX: 3, VarY: 0, Cov: 0 }), { a: 0, b: 2, unique: false, lmmse: 3 });
  const r = analyze(makeModel({ kind: 'gaussian', rho: -1, sx: 2, sy: 0.5 }));
  assert.equal(r.mmse, 0); close(r.lmmse, 0, 1e-12); close(r.lin.a, -4, 1e-12);
  assert.match(r.independence.mmse.text, /trivially/);
  const q = analyze(makeModel({ kind: 'quadratic', mu: 0, tau: 0 }));
  assert.equal(q.mmse, 0); close(q.lmmse, 2, 1e-12); assert.equal(q.independence.mmse.status, 'independent');
});

test('quadrature: tails beyond ±12 sd and step halving change nothing visible', () => {
  for (const spec of [{ kind: 'binary', p: 0.3, sigma: 3 }, { kind: 'quadratic', mu: 1.5, tau: 2 }, { kind: 'gaussian', sy: 2, rho: 0.9 }]) {
    const m = makeModel(spec), wide = { ...m, window: [m.window[0] - 4 * (m.window[1] - m.window[0]) / 24, m.window[1] + 4 * (m.window[1] - m.window[0]) / 24] };
    const F = (y, mm, v) => (v + (mm - 0.3 * y) ** 2) * y * y;
    const base = expectY(m, F), w = expectY(wide, F, quadratureGrid(wide, 9600)), fine = expectY(m, F, quadratureGrid(m, 19200));
    close(base.value, w.value, 1e-10 * Math.abs(base.value), `window ${spec.kind}`);
    close(base.value, fine.value, 1e-10 * Math.abs(base.value), `step ${spec.kind}`);
    // Beyond the truncation estimate only floating-point rounding (~1e-14 relative) remains.
    assert.ok(Math.abs(base.value - fine.value) <= Math.max(20 * base.err, 1e-13 * Math.abs(base.value)), 'error estimate is not optimistic');
  }
});

test('Monte Carlo: seeded samples agree with the model within 5 standard errors', () => {
  for (const spec of [{ kind: 'gaussian', rho: 0.6 }, { kind: 'binary', p: 0.3, sigma: 0.7 }, { kind: 'quadratic', mu: 0.5, tau: 0.5 }, { kind: 'linear', c: 1, s: 0.5 }]) {
    const m = makeModel(spec), pts = sample(m, 40000, 11), n = pts.length, mo = m.moments;
    const mean = f => pts.reduce((s, p) => s + f(p), 0) / n;
    const check = (f, target, what) => { const mu = mean(f), sd = Math.sqrt(mean(p => (f(p) - mu) ** 2)); close(mu, target, 5 * sd / Math.sqrt(n) + 1e-12, `${spec.kind} ${what}`); };
    check(p => p[1], mo.EX, 'E X'); check(p => p[0], mo.EY, 'E Y');
    check(p => (p[1] - mo.EX) ** 2, mo.VarX, 'Var X'); check(p => (p[1] - mo.EX) * (p[0] - mo.EY), mo.Cov, 'Cov');
    for (const t of TEST_FUNCTIONS) {
      const s = sampleMoment(pts, y => m.m(y), t.fn);
      assert.ok(Math.abs(s.mean) <= 5 * s.se + 1e-12, `${spec.kind} sample orthogonality ${t.id}: ${s.mean} ± ${s.se}`);
    }
  }
  assert.deepEqual(sample(makeModel(), 5, 42), sample(makeModel(), 5, 42), 'same seed, same draws');
});

test('derivation steps carry live numbers and the sufficiency statement', () => {
  const steps = derivationSteps(analyze(makeModel({ kind: 'quadratic', mu: 0.5, tau: 0.5 }), { a: 0.2, b: 0.1 }));
  assert.equal(steps.length, 6);
  assert.match(steps[3].formula, /a\* = Cov\(X,Y\)\/Var Y = 1\.0000/);
  assert.match(steps[3].detail, /Var Y = 0 the slope is not unique/);
  assert.match(steps[5].detail, /sufficient condition/);
  assert.match(steps[5].detail, /not a necessary one/);
});

test('practice problems are consistent and checked to 0.005', () => {
  for (let seed = 0; seed < 60; seed++) {
    const p = practiceProblem(seed), lin = linearMmse(p);
    close(lin.a, p.answers.a, 1e-12); close(lin.b, p.answers.b, 1e-12); close(lin.lmmse, p.answers.lmmse, 1e-12);
    assert.ok(p.Cov ** 2 <= p.VarX * p.VarY);
    assert.equal(p.answers.equalFollows, 'no');
  }
  assert.ok(checkNumeric(0.25, '1/4')); assert.ok(!checkNumeric(0.25, '0.26')); assert.ok(!checkNumeric(1, ''));
});

test('sign quadrature uses the correct one-sided endpoint on asymmetric segments', () => {
  const model = makeModel({ kind: 'quadratic', mu: 0.25 });
  const signMoment = b => analyze(model, { a: 0, b }).est.user.ortho.find(row => row.id === 'sgn');
  // The difference equals E[sign(Y)] = 2Φ(0.25) − 1.
  close(signMoment(0).value - signMoment(1).value, 0.19741265136584743, 1e-10);
});

test('a small slope mismatch causes dependence even with a large intercept shift', () => {
  const model = makeModel({ kind: 'linear', c: 1, s: 1 });
  assert.equal(analyze(model, { a: 1 + 1e-7, b: 1 }).independence.user.status, 'dependent');
  assert.equal(analyze(model, { a: 1, b: 1 }).independence.user.status, 'independent');
});
