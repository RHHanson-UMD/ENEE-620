// The weak law for pairwise uncorrelated terms with unequal variances (limit-theorems.html, section 01).
// Every value is checked against an independent computation: exact enumeration, closed forms, sums taken in a
// different order, or a seeded Monte Carlo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { meanVariance, varianceRatio, VARIANCE_SEQUENCES } from '../site/visualizations/limit-theorems-engine.js';
import { createUniform, createNormal } from '../site/visualizations/prng.js';

const html = readFileSync(new URL('../site/visualizations/limit-theorems.html', import.meta.url), 'utf8');
const text = s => s.replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const weak = text(html.match(/<section class="panel" aria-labelledby="weak-title" id="weak">[\s\S]*?<\/section>/)[0]);
const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);

test('dependent but pairwise uncorrelated example: exact enumeration gives Var X̄₂ = 2/3', () => {
  // Z uniform on {−1, 0, 1}; X₁ = 1 + Z, X₂ = 3Z².
  const out = [-1, 0, 1].map(z => ({ p: 1 / 3, x: [1 + z, 3 * z * z] }));
  const E = f => out.reduce((s, o) => s + o.p * f(o.x), 0);
  const m = [E(x => x[0]), E(x => x[1])];
  close(m[0], 1, 1e-15); close(m[1], 2, 1e-15);
  const cov = E(x => (x[0] - m[0]) * (x[1] - m[1])), v = [E(x => (x[0] - m[0]) ** 2), E(x => (x[1] - m[1]) ** 2)];
  close(cov, 0, 1e-15, 'uncorrelated'); close(v[0], 2 / 3, 1e-15); close(v[1], 2, 1e-15);
  // dependent: P(X₂ = 0 | X₁ = 1) = 1, while P(X₂ = 0) = 1/3
  assert.equal(out.filter(o => o.x[1] === 0).length, 1);
  const direct = E(x => ((x[0] + x[1]) / 2 - (m[0] + m[1]) / 2) ** 2);
  close(direct, 2 / 3, 1e-15, 'Var X̄₂ by enumeration'); close(meanVariance(v), direct, 1e-15, 'formula');
  assert.ok(weak.includes('Var X̄₂ = (2/3 + 2)/4 = 2/3'));
});

test('Var X̄_n with unequal variances agrees with a seeded Monte Carlo', () => {
  // Independent X_k = μ_k + a_k(2U − 1), U uniform on [0, 1): variances a_k²/3, means μ_k all different.
  const mu = [-1, 0.5, 2, 3, -4], a = [0.5, 1, 2, 3, 4], n = mu.length, exact = meanVariance(a.map(x => x * x / 3));
  close(exact, 30.25 / 75, 1e-15);
  const r = createUniform(620), R = 200000; let s = 0, s2 = 0;
  for (let i = 0; i < R; i++) { let m = 0; for (let k = 0; k < n; k++) m += mu[k] + a[k] * (2 * r() - 1); m /= n; s += m; s2 += m * m; }
  const mean = s / R, v = s2 / R - mean * mean;
  close(mean, mu.reduce((x, y) => x + y, 0) / n, 0.006, 'E X̄_n'); // standard error ≈ 0.0014
  close(v, exact, 0.008, 'Var X̄_n');                                // standard error ≈ 0.0012
});

test('σ_k² = k: the ratio is (n + 1)/(2n), which tends to 1/2 and not to 0', () => {
  for (const n of [1, 2, 10, 100, 10000]) {
    close(varianceRatio('linear', n), (n + 1) / (2 * n), 1e-12, `n = ${n}`);
    assert.ok(varianceRatio('linear', n) > 0.5);
  }
  assert.ok(weak.includes('(1/n²) Σ_{k=1}^{n} σ_k² = (n + 1)/(2n), which tends to 1/2, not 0'));
  assert.match(weak, /A non-example, where the condition fails/);
});

test('σ_k² = k with independent Gaussian terms: X̄_n keeps variance near 1/2 (seeded Monte Carlo)', () => {
  const n = 40, R = 20000, g = createNormal(7); let s2 = 0;
  for (let i = 0; i < R; i++) { let m = 0; for (let k = 1; k <= n; k++) m += Math.sqrt(k) * g(); m /= n; s2 += m * m; }
  close(s2 / R, (n + 1) / (2 * n), 0.03); // standard error ≈ 0.005
});

test('σ_k² = √k: the ratio decreases to 0, within the integral bounds (2/3)n^{3/2} ≤ Σ√k ≤ (2/3)(n + 1)^{3/2}', () => {
  const backward = n => { let s = 0; for (let k = n; k >= 1; k--) s += Math.sqrt(k); return s / (n * n); };
  const ns = [10, 100, 10000], r = ns.map(n => varianceRatio('sqrt', n));
  ns.forEach((n, i) => {
    close(r[i], backward(n), 1e-12, `n = ${n}`);
    assert.ok((2 / 3) * n ** 1.5 / n ** 2 <= r[i] && r[i] <= (2 / 3) * (n + 1) ** 1.5 / n ** 2, `bounds at n = ${n}`);
  });
  assert.ok(r[0] > r[1] && r[1] > r[2] && r[2] < 0.007, r.join(', '));
});

test('the table on the page matches independent closed forms and sums', () => {
  const sqrtSum = n => { let s = 0; for (let k = n; k >= 1; k--) s += Math.sqrt(k); return s; };
  const want = { equal: n => 1 / n, sqrt: n => sqrtSum(n) / (n * n), linear: n => (n + 1) / (2 * n) };
  const table = html.match(/<table class="lt-table" id="wvar-table">[\s\S]*?<\/table>/)[0];
  assert.match(table, /n = 10<\/th><th scope="col">n = 100<\/th><th scope="col">n = 10⁴/);
  const rows = [...table.matchAll(/<tr data-profile="(\w+)"><th scope="row">([^<]+)<\/th>((?:<td>[^<]*<\/td>)+)<\/tr>/g)];
  assert.deepEqual(rows.map(r => r[1]), Object.keys(VARIANCE_SEQUENCES));
  for (const [, key, label, cells] of rows) {
    assert.equal(label, VARIANCE_SEQUENCES[key].label);
    const vals = [...cells.matchAll(/<td>([^<]*)<\/td>/g)].map(m => m[1]).slice(0, 3).map(Number);
    [10, 100, 10000].forEach((n, i) => { close(vals[i], want[key](n), 5e-6, `${key} n = ${n}`); close(vals[i], varianceRatio(key, n), 5e-6); });
  }
});

test('the page derives the variance, states the o(n²) condition, the q.m. and P conclusions, the corollary and the special case, in that order', () => {
  const steps = ['every cross term j ≠ k is zero', 'Var X̄_n = (1/n²) Σ_{j=1}^{n} Σ_{k=1}^{n} Cov(X_j, X_k) = (1/n²) Σ_{k=1}^{n} σ_k²',
    'If Σ_{k=1}^{n} σ_k² = o(n²)', 'X̄_n − E X̄_n → 0 (q.m.)', 'P(|X̄_n − E X̄_n| ≥ ε) ≤ (1/(n²ε²)) Σ_{k=1}^{n} σ_k² → 0', 'X̄_n − E X̄_n → 0 (P)',
    'Corollary: a common mean', 'X̄_n → μ (P)', 'Special case: equal variances', 'Var X̄_n = nσ²/n² = σ²/n', 'P(|X̄_n − μ| ≥ ε) ≤ σ²/(nε²)'];
  let at = -1;
  for (const s of steps) { const i = weak.indexOf(s, at + 1); assert.ok(i > at, s); at = i; }
  assert.match(weak, /pairwise uncorrelated, Cov\(X_j, X_k\) = 0 for j ≠ k/);
  assert.match(weak, /Uncorrelated is weaker than independent/);
  assert.match(html, /href="\.\/uncorrelated-dependent\.html"/);
});

test('invalid inputs are rejected', () => {
  assert.throws(() => meanVariance([]), RangeError); assert.throws(() => meanVariance([1, -1]), RangeError); assert.throws(() => meanVariance([Infinity]), RangeError);
  assert.throws(() => varianceRatio('cube', 3), RangeError); assert.throws(() => varianceRatio('sqrt', 0), RangeError);
});
