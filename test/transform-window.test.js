// Regression tests for the review of the window truncation (normal laws on μ ± 12σ,
// exponential on [0, 40/λ]) and of the "exact" wording in the change-of-variables lesson.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {model1, cdfY, densityY, atoms, densityIntegral, omittedProbability, NORMAL_CDF_MAX_ERROR} from '../site/visualizations/transform-engine.js';

const html = readFileSync(new URL('../site/visualizations/change-of-variables.html', import.meta.url), 'utf8');
const phi = t => Math.exp(-t * t / 2) / Math.sqrt(2 * Math.PI);

test('omitted probability: independent Mills-ratio bracket for 2Φ(−12) and e^(−40) for the exponential', () => {
  // t/(t²+1) φ(t) < 1 − Φ(t) < φ(t)/t for t > 0
  const lo = 2 * phi(12) * 12 / 145, hi = 2 * phi(12) / 12;
  const n = omittedProbability(model1({kind: 'normal', mu: 0.3, sigma: 2}, {kind: 'square'}).law);
  assert.ok(n >= lo && n <= hi * (1 + 1e-12), `${lo} <= ${n} <= ${hi}`);
  assert.ok(n < 3.6e-33);
  const e = omittedProbability(model1({kind: 'exponential', rate: 3}, {kind: 'square'}).law);
  assert.ok(Math.abs(e - 4.248354255291589e-18) < 1e-30 && e < 4.3e-18);
  assert.equal(omittedProbability(model1({kind: 'uniform', a: -1, b: 2}, {kind: 'square'}).law), 0);
  assert.ok(n < NORMAL_CDF_MAX_ERROR * 1e-20, 'truncation is negligible next to the erf error');
});

test('sin of a wide normal: the pieces tile exactly the ±12σ window, and only the documented mass is missing', () => {
  for (const sigma of [1, 4]) {
    const m = model1({kind: 'normal', mu: 0, sigma}, {kind: 'sine'});
    const los = m.pieces.map(p => p.lo), his = m.pieces.map(p => p.hi);
    assert.equal(Math.min(...los), -12 * sigma);
    assert.equal(Math.max(...his), 12 * sigma);
    const sorted = [...m.pieces].sort((a, b) => a.lo - b.lo);
    for (let i = 0; i + 1 < sorted.length; i++) assert.ok(Math.abs(sorted[i].hi - sorted[i + 1].lo) < 1e-12, 'pieces are contiguous');
    assert.ok(sorted.length >= Math.floor(24 * sigma / Math.PI), `${sorted.length} monotone branches for σ = ${sigma}`);
    // P(Y ≤ 1) = P(X in window) = 1 − omitted, up to the normal-CDF error of the two window endpoints
    assert.ok(Math.abs(cdfY(m, 1) - (1 - m.omitted)) <= 2 * NORMAL_CDF_MAX_ERROR + 1e-12);
    assert.equal(cdfY(m, -1 - 1e-9), 0);
    // conservation: density integral plus point masses
    const total = densityIntegral(m) + atoms(m).reduce((s, a) => s + a.p, 0);
    assert.ok(Math.abs(total - 1) < 1e-6, `σ=${sigma}: total ${total}`);
    // every branch inside the window contributes to the density at a probe
    assert.ok(densityY(m, 0.6) > 0);
  }
});

test('the page qualifies "exact" and states the truncation bounds', () => {
  assert.match(html, /normal CDF is computed numerically \(error below 10⁻⁷\)/);
  assert.match(html, /below 3\.6×10⁻³³ and 4\.3×10⁻¹⁸/);
  assert.doesNotMatch(html, /all but about 10⁻¹⁷/);
});
