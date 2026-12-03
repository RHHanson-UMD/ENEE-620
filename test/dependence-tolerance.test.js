// Regression tests for the review of the "exact vs numerical erf" claims in the
// uncorrelated-but-dependent lesson. The reference probabilities below are written
// independently of the engine and use an erf accurate to about 1e-8.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeModel, rectangleProbabilities, GAP_TOL, NORMAL_CDF_MAX_ERROR} from '../site/visualizations/dependence-engine.js';

const html = readFileSync(new URL('../site/visualizations/uncorrelated-dependent.html', import.meta.url), 'utf8');
const js = readFileSync(new URL('../site/visualizations/uncorrelated-dependent.js', import.meta.url), 'utf8');
const engine = readFileSync(new URL('../site/visualizations/dependence-engine.js', import.meta.url), 'utf8');

// Maclaurin series; |x| <= 4 keeps cancellation below 1e-9, and erfc(4) < 1.6e-8 beyond.
function erfRef(x) {
  if (Math.abs(x) > 4) return Math.sign(x);
  let term = x, sum = x;
  for (let n = 1; n < 200; n++) { term *= -x * x / n; const add = term / (2 * n + 1); sum += add; if (Math.abs(add) < 1e-17) break; }
  return 2 / Math.sqrt(Math.PI) * sum;
}
const Phi = t => (t === Infinity ? 1 : t === -Infinity ? 0 : 0.5 * (1 + erfRef(t / Math.SQRT2)));
const meas = (lo, hi) => (hi > lo ? Phi(hi) - Phi(lo) : 0);
const cap = ([a, b], [c, d]) => meas(Math.max(a, c), Math.min(b, d));

function reference(kind, A, B) {
  if (kind === 'gauss-square') { // X = T, Y = T^2
    if (B[1] < 0) return {pA: meas(...A), pB: 0, pAB: 0};
    const s1 = Math.sqrt(B[1]);
    if (B[0] <= 0) return {pA: meas(...A), pB: meas(-s1, s1), pAB: cap(A, [-s1, s1])};
    const s0 = Math.sqrt(B[0]);
    return {pA: meas(...A), pB: 2 * meas(s0, s1), pAB: cap(A, [-s1, -s0]) + cap(A, [s0, s1])};
  }
  // random-sign: X = T, Y = +T or -T with probability 1/2 each
  return {pA: meas(...A), pB: meas(...B), pAB: 0.5 * (cap(A, B) + cap(A, [-B[1], -B[0]]))};
}

test('GAP_TOL dominates the documented numerical error of a gap', () => {
  assert.equal(NORMAL_CDF_MAX_ERROR, 0.75e-7);
  assert.ok(12 * NORMAL_CDF_MAX_ERROR < GAP_TOL);
});

for (const kind of ['gauss-square', 'random-sign']) {
  test(`${kind}: engine gaps agree with an independent high-accuracy reference, and zero gaps stay below GAP_TOL`, () => {
    const model = makeModel({kind});
    // A = [-50, 50] holds X almost surely, so those rows factorize exactly: P(A, B) = P(B) = P(A)P(B).
    const xs = [-50, -3, -2.25, -1.5, -0.75, 0, 0.6, 1.2, 2, 3.1, 50];
    const ys = kind === 'gauss-square' ? [-0.5, 0, 0.3, 1, 2.2, 4, 6.5, 9] : xs;
    let zeroCases = 0, depCases = 0;
    for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++)
      for (let k = 0; k < ys.length; k++) for (let l = k + 1; l < ys.length; l++) {
        const A = [xs[i], xs[j]], B = [ys[k], ys[l]];
        const r = rectangleProbabilities(model, A, B), ref = reference(kind, A, B);
        const gapRef = ref.pAB - ref.pA * ref.pB;
        assert.ok(Math.abs(r.gap - gapRef) <= 9e-7 + 5e-8, `${kind} A=${A} B=${B}: ${r.gap} vs ${gapRef}`);
        if (Math.abs(gapRef) < 1e-12) { zeroCases++; assert.ok(Math.abs(r.gap) <= GAP_TOL, `false witness at A=${A} B=${B}`); }
        if (Math.abs(gapRef) > 2 * GAP_TOL) { depCases++; assert.ok(Math.abs(r.gap) > GAP_TOL); }
      }
    assert.ok(depCases > 50, 'grid contains genuine witnesses');
    assert.ok(zeroCases > 0, 'grid contains factorizing rectangles');
  });
}

test('the lesson no longer calls erf-based probabilities exact and uses one tolerance', () => {
  assert.doesNotMatch(html, /All probabilities and moments are exact/);
  assert.match(html, /normal CDF evaluated numerically/);
  assert.doesNotMatch(js + engine, /gap\) [<>]=? 1e-9/);
  assert.match(js, /GAP_TOL/);
});
