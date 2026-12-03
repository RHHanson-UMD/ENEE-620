// Shared erf / normal CDF (issue #40). The three engine copies it replaces are frozen below VERBATIM
// (from main at 8e60197) so the refactor can be checked bit for bit, independent of the new module.
import test from 'node:test';
import assert from 'node:assert/strict';
import { erfA, normalCdf, ERF_MAX_ERROR, NORMAL_CDF_MAX_ERROR } from '../site/visualizations/numerics.js';
import * as cov from '../site/visualizations/covariance-engine.js';
import * as dep from '../site/visualizations/dependence-engine.js';
import * as tr from '../site/visualizations/transform-engine.js';
import { createUniform } from '../site/visualizations/prng.js';

// ---- Frozen originals ----
function finite(...values){return values.every(v=>typeof v==='number'&&Number.isFinite(v));}
function covErf(x) { // covariance-engine.js
  if(!finite(x)) throw new RangeError('erf needs a finite number.');
  const s=x<0?-1:1, ax=Math.abs(x), t=1/(1+0.3275911*ax);
  const y=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-0.284496736)*t+0.254829592)*t*Math.exp(-ax*ax);
  return s*y;
}
function depErf(x) { // dependence-engine.js (transform-engine.js is character-for-character the same)
  const s = x < 0 ? -1 : 1, ax = Math.abs(x), t = 1 / (1 + 0.3275911 * ax);
  return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax));
}
const depNormalCdf = x => (x === Infinity ? 1 : x === -Infinity ? 0 : 0.5 * (1 + depErf(x / Math.SQRT2)));

// ---- Inputs: grid, random, boundary and special values ----
const rand = createUniform(40);
const inputs = [0, -0, Number.MIN_VALUE, -Number.MIN_VALUE, 2.2250738585072014e-308, 1e-300, -1e-300, 1e-17, 1e-8,
  0.5, 1, Math.SQRT2, 2, 3, 5.9, 6, 8.3, 26, 27.3, 38, 1e3, 1e154, 1e308, Number.MAX_VALUE];
for (const v of [...inputs]) inputs.push(-v);
for (let i = -24000; i <= 24000; i++) inputs.push(i / 1000);       // every 0.001 on [−24, 24]
for (let i = 0; i < 20000; i++) inputs.push((rand() - 0.5) * 2 * 10 ** (rand() * 8 - 4)); // log-spread magnitudes
const same = (a, b) => Object.is(a, b);

test('erfA is bit-for-bit identical to all three original copies on finite inputs', () => {
  for (const x of inputs) {
    const v = erfA(x);
    assert.ok(same(v, depErf(x)), `dependence/transform copy differs at ${x}`);
    assert.ok(same(v, covErf(x)), `covariance copy differs at ${x}`);
  }
});

test('engine exports keep their behaviour, including non-finite handling', () => {
  for (const x of inputs) {
    assert.ok(same(cov.erf(x), covErf(x)), `covariance erf ${x}`);
    assert.ok(same(dep.erf(x), depErf(x)), `dependence erf ${x}`);
    assert.ok(same(dep.normalCdf(x), depNormalCdf(x)), `dependence normalCdf ${x}`);
    assert.ok(same(normalCdf(x), depNormalCdf(x)), `shared normalCdf ${x}`);
  }
  for (const x of [Infinity, -Infinity, NaN]) {
    assert.throws(() => cov.erf(x), RangeError, 'covariance erf still rejects non-finite input');
    assert.ok(same(dep.erf(x), depErf(x)) && same(erfA(x), depErf(x)), `unchecked erf at ${x}`);
    assert.ok(same(dep.normalCdf(x), depNormalCdf(x)) && same(normalCdf(x), depNormalCdf(x)), `normalCdf at ${x}`);
  }
  assert.equal(normalCdf(Infinity), 1); assert.equal(normalCdf(-Infinity), 0);
});

test('error-bound constants are unchanged and still re-exported by each engine', () => {
  assert.equal(ERF_MAX_ERROR, 1.5e-7); assert.equal(NORMAL_CDF_MAX_ERROR, 0.75e-7);
  assert.equal(cov.ERF_MAX_ERROR, ERF_MAX_ERROR);
  assert.equal(dep.NORMAL_CDF_MAX_ERROR, NORMAL_CDF_MAX_ERROR);
  assert.equal(tr.NORMAL_CDF_MAX_ERROR, NORMAL_CDF_MAX_ERROR);
  assert.equal(NORMAL_CDF_MAX_ERROR, ERF_MAX_ERROR / 2, 'Φ = (1 + erf)/2 halves the bound');
});

test('accuracy against an independent series / continued-fraction erf stays within the stated bound', () => {
  // Independent reference: Maclaurin series for |x| ≤ 3, Laplace continued fraction for erfc beyond.
  const ref = x => {
    const ax = Math.abs(x), s = x < 0 ? -1 : 1;
    if (ax <= 3) { let term = ax, sum = ax; for (let n = 1; n < 200; n++) { term *= -ax * ax / n; const add = term / (2 * n + 1); sum += add; if (Math.abs(add) < 1e-18 * Math.abs(sum)) break; } return s * 2 / Math.sqrt(Math.PI) * sum; }
    let f = 0; for (let n = 60; n >= 1; n--) f = (n / 2) / (ax + f);
    return s * (1 - Math.exp(-ax * ax) / Math.sqrt(Math.PI) / (ax + f));
  };
  assert.ok(Math.abs(ref(1) - 0.8427007929497149) < 1e-15 && Math.abs(ref(3.5) - 0.9999992569016276) < 1e-15, 'reference itself');
  let worst = 0;
  for (let i = -6000; i <= 6000; i++) { const x = i / 1000; worst = Math.max(worst, Math.abs(erfA(x) - ref(x))); }
  assert.ok(worst <= ERF_MAX_ERROR, `worst erf error ${worst}`);
  assert.ok(worst > 1e-8, 'the approximation error is real, not zero: keep calling it a numerical evaluation');
});
