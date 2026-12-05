import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MODES, DIRECT, COUNTEREXAMPLE, WITNESS, implies, relations,
  spikeValue, spikeTail, spikeMoment, spikeExponentSign, spikeMeanLimit, spikeLastNonzero, checkSpike,
  bcProb, bcSummable, bcPartialSum, bcTailSum, bcWindowProbability, nestedCount, simulateBC,
  SYMMETRIC_LAWS, reflectGap, simulateReflect, jumpValues, shiftCdf,
  modesOf, practiceProblem,
} from '../site/visualizations/convergence-engine.js';
import { createUniform } from '../site/visualizations/prng.js';

// ---------------------------------------------------------------- the map

test('the implications are exactly the theorem set and its compositions, with no extra arrow', () => {
  // Independent closure: Warshall's algorithm on a boolean matrix built from the three theorems.
  const idx = Object.fromEntries(MODES.map((m, i) => [m, i])), R = MODES.map((_, i) => MODES.map((_, j) => i === j));
  for (const [a, b] of [['as', 'prob'], ['mean', 'prob'], ['prob', 'dist']]) R[idx[a]][idx[b]] = true;
  for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) R[i][j] ||= R[i][k] && R[k][j];
  for (const f of MODES) for (const t of MODES) assert.equal(implies(f, t), R[idx[f]][idx[t]], `${f}>${t}`);
  const holds = relations().filter(r => r.kind !== 'fails').map(r => r.key).sort();
  assert.deepEqual(holds, ['as>dist', 'as>prob', 'mean>dist', 'mean>prob', 'prob>dist']);
  assert.deepEqual(relations().filter(r => r.kind === 'direct').map(r => r.key).sort(), DIRECT.map(([a, b]) => `${a}>${b}`).sort());
  assert.equal(relations().length, 12);
});

test('every failing implication has a counterexample that converges in the first mode and not the second', () => {
  const fails = relations().filter(r => r.kind === 'fails');
  assert.equal(fails.length, 7);
  for (const r of fails) {
    const w = WITNESS[COUNTEREXAMPLE[r.key]];
    assert.ok(w, r.key);
    assert.equal(w[r.from], true, `${r.key}: converges in ${r.from}`);
    assert.equal(w[r.to], false, `${r.key}: fails in ${r.to}`);
  }
  // Each witness pattern must be consistent with the theorems (closed under implication).
  for (const [name, w] of Object.entries(WITNESS)) for (const f of MODES) for (const t of MODES) if (w[f] && implies(f, t)) assert.ok(w[t], `${name}: ${f} ⇒ ${t}`);
});

test('the witnesses really behave as claimed', () => {
  // spike with aν > b: a.s. (finite last index for every u > 0) but moment → ∞
  assert.equal(spikeMeanLimit(1.5, 0.5, 1), Infinity);
  for (const u of [1e-9, 0.01, 0.3, 0.99]) assert.ok(Number.isFinite(spikeLastNonzero(0.5, u)));
  // independent BC with α ≤ 1: not summable, mean → 0
  assert.equal(bcSummable(0.6, 0.8), false); assert.ok(bcProb(0.6, 0.8, 1e6) < 1e-4);
  // reflection: positive gap for every law
  for (const name of Object.keys(SYMMETRIC_LAWS)) assert.ok(reflectGap(name, 0.5) > 0.3, name);
});

// ---------------------------------------------------------------- spike

test('E|X_n|^ν matches the closed form n^(aν − b), checked by a midpoint sum over U', () => {
  const G = 1 << 20;
  for (const [a, b, nu] of [[0.5, 1.5, 2], [0.75, 1.5, 2], [1.5, 0.5, 1], [2.5, 3, 0.5]]) for (const n of [1, 3, 17, 100]) {
    let k = 0; for (let i = 0; i < G; i++) if (spikeValue(a, b, n, (i + 0.5) / G) !== 0) k++;
    const riemann = k / G * n ** (a * nu), exact = spikeMoment(a, b, nu, n);
    // the indicator is exact on every grid cell except the one containing n^(−b): error ≤ n^(aν)/G
    assert.ok(Math.abs(riemann - exact) <= n ** (a * nu) / G + 1e-12 * exact, `${a},${b},${nu},${n}`);
    assert.ok(Math.abs(k / G - spikeTail(b, n)) <= 1 / G, 'P(X_n ≠ 0)');
  }
});

test('the moment limit flips exactly at ν* = b/a', () => {
  assert.equal(spikeMeanLimit(0.5, 1.5, 2), 0);
  assert.equal(spikeMeanLimit(0.75, 1.5, 2), 1);
  assert.equal(spikeExponentSign(0.6, 1.5, 2.5), 0, '0.6·2.5 = 1.5 despite rounding');
  assert.equal(spikeMeanLimit(0.75, 1.5, 2.05), Infinity);
  assert.equal(spikeMoment(0.75, 1.5, 2, 1e4), 1);
});

test('the last nonzero index agrees with a direct scan, and every path is eventually 0', () => {
  const rand = createUniform(9);
  for (let t = 0; t < 300; t++) {
    const u = rand(), b = [0.25, 0.5, 1.5, 3][t % 4], last = spikeLastNonzero(b, u);
    let scan = 0; for (let n = 1; n <= 20000 && u < n ** -b; n++) scan = n;
    if (scan < 20000) assert.equal(last, scan, `u=${u}, b=${b}`); else assert.ok(last >= 20000);
    assert.ok(Number.isFinite(last));
    assert.equal(spikeValue(1, b, last + 1, u), 0);
  }
  assert.equal(spikeLastNonzero(1.5, 0), Infinity);
  // Far beyond 2^53 consecutive integers are not representable: the call must return the estimate, not loop.
  const huge = spikeLastNonzero(0.25, 1e-9);
  assert.ok(Math.abs(huge / 1e36 - 1) < 1e-12);
  assert.ok(Math.abs(nestedCount(0.9, 0.25, 1e-12) / (0.9e12) ** 4 - 1) < 1e-12);
});

// ---------------------------------------------------------------- Borel–Cantelli

test('the window probability equals the product formula and matches seeded simulation on both sides of Σp_n = ∞', () => {
  for (const [c, alpha] of [[0.6, 0.8], [0.4, 0.5], [0.6, 1.5]]) {
    const N = 2000, M = 500, rows = 4000;
    let prod = 1; for (let n = M; n <= N; n++) prod *= 1 - c / n ** alpha;
    const exact = bcWindowProbability(c, alpha, M, N);
    assert.ok(Math.abs(exact - (1 - prod)) < 1e-12);
    const sim = simulateBC({ c, alpha, N, rows, seed: 2026 }).filter(r => r.events.some(n => n >= M)).length / rows;
    // fixed seed; a 4-sigma binomial tolerance, chosen before running (false alarm ≈ 6e-5 per check)
    assert.ok(Math.abs(sim - exact) <= 4 * Math.sqrt(exact * (1 - exact) / rows) + 1 / rows, `${c},${alpha}: ${sim} vs ${exact}`);
  }
  // Divergent case: the late window is hit with probability → 1; summable case: bounded by the tail sum → 0.
  assert.ok(bcWindowProbability(0.6, 0.8, 500, 1e6) > 0.999999);
  assert.ok(bcWindowProbability(0.6, 1.5, 500, 1e6) <= bcTailSum(0.6, 1.5, 500).hi);
  assert.ok(bcTailSum(0.6, 1.5, 1e5).hi < 0.004);
});

test('tail sums bracket a known zeta value and are infinite for α ≤ 1', () => {
  // ζ(2) = π²/6; the bracket width is c·K^(−2) with K = M + 20000.
  const zeta2 = Math.PI ** 2 / 6;
  for (const M of [1, 7, 100]) {
    let head = 0; for (let n = 1; n < M; n++) head += 0.35 / n ** 2;
    const { lo, hi } = bcTailSum(0.35, 2, M), want = 0.35 * zeta2 - head;
    assert.ok(lo <= want + 1e-13 && want <= hi + 1e-13, `M=${M}`);
    assert.ok(hi - lo <= 0.35 / (M + 20000) ** 2 + 1e-15);
  }
  assert.deepEqual(bcTailSum(0.6, 1, 5), { lo: Infinity, hi: Infinity });
  assert.ok(Math.abs(bcPartialSum(0.35, 2, 3) - 0.35 * (1 + 1 / 4 + 1 / 9)) < 1e-15);
});

test('nested events give finitely many occurrences for every simulated ω with U > 0', () => {
  for (const [c, alpha] of [[0.6, 0.8], [0.9, 0.5], [0.3, 1.5]]) {
    const rows = simulateBC({ c, alpha, N: 5000, rows: 500, seed: 31, mode: 'nested' });
    for (const { events, u } of rows) {
      assert.ok(u > 0);
      const K = nestedCount(c, alpha, u);
      let brute = 0; for (let n = 1; n <= 1e6 && c * n ** -alpha > u; n++) brute = n;
      if (brute < 1e6) assert.equal(K, brute); else assert.ok(K >= 1e6);
      assert.ok(Number.isFinite(K));
      // occurrences are exactly the initial segment 1..K, truncated at the horizon
      assert.deepEqual(events, Array.from({ length: Math.min(K, 5000) }, (_, i) => i + 1));
    }
  }
  assert.equal(bcWindowProbability(0.6, 0.8, 500, 2000, 'nested'), 0.6 * 500 ** -0.8);
});

// ---------------------------------------------------------------- reflection

test('reflection keeps the law and the gap P(|X| > ε/2) matches simulation', () => {
  for (const [name, L] of Object.entries(SYMMETRIC_LAWS)) {
    for (let x = -4; x <= 4; x += 0.125) assert.ok(Math.abs(L.cdf(x) - (1 - L.cdf(-x))) <= 2 * L.cdfError + 1e-15, `${name} symmetric at ${x}`);
    for (const eps of [0.2, 1, 1.9]) {
      const p = reflectGap(name, eps), n = 40000, sim = simulateReflect(name, eps, n, 77);
      assert.ok(Math.abs(sim - p) <= 4 * Math.sqrt(p * (1 - p) / n) + 1 / n, `${name} ε=${eps}`);
    }
  }
  assert.equal(reflectGap('uniform', 1), 0.5);
  assert.equal(reflectGap('uniform', 2), 0);
  assert.ok(Math.abs(reflectGap('laplace', 2) - Math.exp(-1)) < 1e-16);
  assert.ok(Math.abs(reflectGap('gauss', 2) - 0.3173105078629141) < 2e-7);
});

// ---------------------------------------------------------------- continuity points

test('one-sided CDF values at the jump: both conventions, both directions', () => {
  // F(x) = P(X < x): from above it converges at c, from below it does not; P(X ≤ x) the reverse.
  assert.deepEqual(jumpValues(1, 5), { less: 0, lessEq: 0, limitLess: 0, limitLessEq: 1 });
  assert.deepEqual(jumpValues(-1, 5), { less: 1, lessEq: 1, limitLess: 0, limitLessEq: 1 });
  // at every x ≠ c the CDFs agree with the limit once 1/n < |x − c|
  for (const dir of [1, -1]) for (const x of [0.1, 0.35, 0.45, 0.9]) assert.equal(shiftCdf(0.4, dir, 1000, x), x > 0.4 ? 1 : 0);
  assert.throws(() => jumpValues(0, 1), RangeError);
});

// ---------------------------------------------------------------- practice and validation

test('practice answers follow from the model and respect every implication', () => {
  const seen = new Set();
  for (let s = 0; s < 400; s++) {
    const p = practiceProblem(s); seen.add(p.kind);
    for (const f of MODES) for (const t of MODES) if (p.answers[f] && implies(f, t)) assert.ok(p.answers[t], `${s}: ${f} ⇒ ${t}`);
    if (p.kind === 'spike') { assert.equal(p.answers.mean, spikeMeanLimit(p.a, p.b, p.nu) === 0); checkSpike(p.a, p.b, p.nu); }
    if (p.kind === 'bc') { assert.equal(p.answers.as, bcSummable(p.c, p.alpha)); assert.notEqual(p.alpha, 1); }
    if (p.kind === 'reflect') assert.deepEqual(p.answers, { as: false, mean: false, prob: false, dist: true });
  }
  assert.deepEqual([...seen].sort(), ['bc', 'nested', 'reflect', 'spike']);
  assert.deepEqual(practiceProblem(5), practiceProblem(5));
  assert.throws(() => modesOf({ kind: 'other' }), RangeError);
});

test('invalid parameters are rejected', () => {
  assert.throws(() => spikeMoment(0, 1, 1, 2), RangeError);
  assert.throws(() => spikeMoment(1, 1, 1, 0), RangeError);
  assert.throws(() => spikeLastNonzero(1, 1), RangeError);
  assert.throws(() => bcProb(1.2, 1, 1), RangeError);
  assert.throws(() => bcProb(0.5, 0, 1), RangeError);
  assert.throws(() => bcWindowProbability(0.5, 1, 10, 5), RangeError);
  assert.throws(() => simulateBC({ c: 0.5, alpha: 1, N: 10, rows: 2, seed: 1, mode: 'other' }), RangeError);
  assert.throws(() => reflectGap('cauchy', 1), RangeError);
  assert.throws(() => reflectGap('uniform', 0), RangeError);
  assert.throws(() => implies('as', 'other'), RangeError);
});
