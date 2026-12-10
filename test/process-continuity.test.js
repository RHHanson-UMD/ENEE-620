// Continuity in time (process-models.html, section 06): the jump process X(t) = 1{t ≥ U}, U uniform on [0, 1].
// Each value is checked against an independent computation: the probability of an interval under the uniform law,
// a direct numerical integral over u, and the paths evaluated on a grid.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JUMP, jumpValue, jumpTimes, jumpMeanSquare, jumpMeanSquareMC } from '../site/visualizations/process-engine.js';
import { continuityState, DEFAULTS } from '../site/visualizations/process-models.js';

const html = readFileSync(new URL('../site/visualizations/process-models.html', import.meta.url), 'utf8');
const text = s => s.replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const sec = text(html.match(/<section class="panel" aria-labelledby="continuity-title" id="continuity">[\s\S]*?<\/section>/)[0]);
const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);
// Independent model: X(t) = 1 when U ≤ t, so X(t + h) ≠ X(t) exactly when U lies in (min, max] of the two times.
const X = (u, t) => (u <= t ? 1 : 0);
const uniformInterval = (a, b) => Math.max(0, Math.min(1, b) - Math.max(0, a)); // P(a < U ≤ b) for U uniform on [0, 1]
const CASES = [[0.5, 0.1], [0.4, -0.25], [0.3, 0.3], [0.7, -0.3], [0.62, 0.07], [0.5, 0], [0, 0.4], [1, -0.6]];

test('E|X(t + h) − X(t)|² = |h| exactly: the probability of an interval, and a midpoint integral over u', () => {
  const M = 200000;
  for (const [t, h] of CASES) {
    const lo = Math.min(t, t + h), hi = Math.max(t, t + h);
    close(jumpMeanSquare(t, h), uniformInterval(lo, hi), 1e-15, `interval t = ${t}, h = ${h}`);
    let s = 0; for (let i = 0; i < M; i++) { const u = (i + 0.5) / M; s += (X(u, t + h) - X(u, t)) ** 2; }
    close(jumpMeanSquare(t, h), s / M, 1 / M + 1e-12, `integral t = ${t}, h = ${h}`);
  }
});

test('the seeded Monte Carlo estimate is within sampling error of |h|', () => {
  const big = jumpTimes(200000, 11);
  for (const [t, h] of CASES) {
    close(jumpMeanSquareMC(t, h, jumpTimes()), Math.abs(h), 0.03, `4000 draws, t = ${t}, h = ${h}`);  // standard error ≤ 0.008
    close(jumpMeanSquareMC(t, h, big), Math.abs(h), 0.005, `200 000 draws, t = ${t}, h = ${h}`);      // standard error ≤ 0.0012
  }
  assert.equal(jumpTimes().length, JUMP.draws); assert.deepEqual(jumpTimes(), jumpTimes(), 'seeded');
});

test('every seeded path has exactly one jump in [0, 1], at its U, from 0 up to 1', () => {
  const G = 20000;
  for (const u of jumpTimes(500, JUMP.seed)) {
    assert.ok(u > 0 && u < 1, u);
    const vals = Array.from({ length: G + 1 }, (_, i) => jumpValue(u, i / G));
    const jumps = vals.slice(1).map((v, i) => v - vals[i]).map((d, i) => [d, i]).filter(([d]) => d !== 0);
    assert.equal(jumps.length, 1, `u = ${u}`); assert.equal(jumps[0][0], 1);
    const i = jumps[0][1]; assert.ok(i / G < u && u <= (i + 1) / G, `jump located at u = ${u}`);
    assert.equal(jumpValue(u, u), 1, 'X(U) = 1'); assert.equal(jumpValue(u, u - 1e-9), 0, 'left limit 0');
  }
});

test('readouts: exact value, Monte Carlo and the drawn paths that jump in the band', () => {
  for (const [t, h] of CASES.filter(([t, h]) => t >= 0.3 && t <= 0.7)) {
    const S = continuityState(t, h), us = jumpTimes().slice(0, JUMP.paths);
    assert.equal(S.exact, Math.abs(h));
    assert.deepEqual(S.hits, us.map(u => X(u, t + h) !== X(u, t)));
    assert.deepEqual(S.hits, us.map(u => u > Math.min(t, t + h) && u <= Math.max(t, t + h)));
  }
  assert.equal(DEFAULTS.ct, 0.5); assert.equal(DEFAULTS.ch, 0.1);
  assert.match(html, /<input id="ct" type="range" min="0\.3" max="0\.7"/); assert.match(html, /<input id="ch" type="range" min="-0\.3" max="0\.3"/);
});

test('times outside [0, 1] are rejected', () => {
  assert.throws(() => jumpMeanSquare(0.9, 0.2), RangeError); assert.throws(() => jumpMeanSquare(-0.1, 0.2), RangeError);
  assert.throws(() => jumpMeanSquareMC(0.5, 0.6, [0.1]), RangeError);
});

test('the page states the four notions, the implications, the uncountable-union reason and the example', () => {
  const notions = ['Continuous almost surely at t: P(X(s) → X(t) as s → t) = 1', 'Continuous in probability at t: P(|X(s) − X(t)| ≥ ε) → 0 as s → t, for every ε > 0',
    'Continuous in mean square at t: E|X(s) − X(t)|² → 0 as s → t', 'Sample-path continuous: almost every path is continuous on all of T'];
  let at = -1; for (const s of notions) { const i = sec.indexOf(s, at + 1); assert.ok(i > at, s); at = i; }
  for (const s of ['(d) ⇒ (a) at every t', '(a) ⇒ (b)', '(c) ⇒ (b) by Markov', '(b) gives neither (a) nor (c), and (a) at every t does not give (d)',
    'A countable union of null sets is null', 'uncountable union of null sets need not be an event, and need not be null when it is one',
    'X(t) = 1{t ≥ U}', 'E|X(t + h) − X(t)|² = P(U between t and t + h) = |h|', 'N_t = {U = t} and P(N_t) = 0', 'their uncountable union has probability 1, and (d) fails'])
    assert.ok(sec.includes(s), s);
  assert.match(html, /<a href="#continuity">Continuity<\/a>/);
  assert.match(html, /<svg id="contplot" viewBox="0 0 880 300" role="img" aria-labelledby="contplot-t">/);
});
