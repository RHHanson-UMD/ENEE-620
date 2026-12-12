// Independent increments on the random-sequences lesson: the definition, the starting value and the
// random walk whose increments are independent while its values are correlated.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const html = read('site/visualizations/process-models.html');
const block = html.match(/<h3 id="increments">[\s\S]*?<\/section>/)[0];
const text = block.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/\s+/g, ' ');

// Every step sequence of length n with steps in {−1, 0, 1}, each with probability 3⁻ⁿ (mean 0, var(Z) = 2/3);
// X₀ = 0 and X_k = Z₁ + … + Z_k.
const paths = n => Array.from({ length: 3 ** n }, (_, b) => {
  const x = [0];
  for (let k = 0; k < n; k++, b = Math.floor(b / 3)) x.push(x.at(-1) + (b % 3) - 1);
  return x;
});

test('exact enumeration: the values are dependent, with Cov(X_m, X_n) = min(m, n)·var(Z)', () => {
  const n = 7, all = paths(n), w = 1 / all.length, v = 2 / 3;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= n; j++) {
    const cov = all.reduce((s, x) => s + w * x[i] * x[j], 0);   // the means are 0
    assert.ok(Math.abs(cov - Math.min(i, j) * v) < 1e-12, `${i},${j}`);
    if (i < j) {                                     // and the increment X_j − X_i is uncorrelated with X_i
      const c = all.reduce((s, x) => s + w * x[i] * (x[j] - x[i]), 0);
      assert.ok(Math.abs(c) < 1e-12, `${i},${j}`);
    }
  }
  // X₃ and X₅ are not independent: |X₅ − X₃| ≤ 2, so P(X₃ = 3, X₅ = −3) = 0 while both marginals are positive
  const p = f => all.reduce((s, x) => s + (f(x) ? w : 0), 0);
  assert.equal(p(x => x[3] === 3 && x[5] === -3), 0);
  assert.ok(p(x => x[3] === 3) * p(x => x[5] === -3) > 0);
});

test('seeded Monte Carlo with uniform steps: Cov(X₃, X₅) ≈ 3·var(Z), Cov(X₃, X₅ − X₃) ≈ 0', () => {
  let a = 20261211 >>> 0;                            // mulberry32, written out here
  const rand = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const N = 200000, v = 1.5 ** 2 / 3;                // steps uniform on [−1.5, 1.5]: var(Z) = 0.75
  let s35 = 0, sInc = 0, s3 = 0, s5 = 0, sD = 0;
  for (let r = 0; r < N; r++) {
    let x = 0, x3 = 0;
    for (let k = 1; k <= 5; k++) { x += 3 * rand() - 1.5; if (k === 3) x3 = x; }
    s35 += x3 * x; sInc += x3 * (x - x3); s3 += x3; s5 += x; sD += x - x3;
  }
  const cov35 = s35 / N - (s3 / N) * (s5 / N), covInc = sInc / N - (s3 / N) * (sD / N);
  // standard errors are about √(var(X₃)var(X₅))/√N ≈ 0.007 here
  assert.ok(Math.abs(cov35 - 3 * v) < 0.04, `Cov(X3, X5) = ${cov35}`);
  assert.ok(Math.abs(covInc) < 0.04, `Cov(X3, X5 − X3) = ${covInc}`);
});

test('the page states the definition, the starting value and the example', () => {
  assert.match(text, /for every n ≥ 1 and every choice of times t₀ < t₁ < … < t_n in T, the n increments X_\{t₁\} − X_\{t₀\}, X_\{t₂\} − X_\{t₁\}, …, X_\{t_n\} − X_\{t_\{n−1\}\} are mutually independent/);
  assert.match(text, /When T has a first element t₀[\s\S]*either X_\{t₀\} = 0, or X_\{t₀\} is a random variable independent of all the increments/);
  assert.match(text, /with X₀ = 0, so T = \{0, 1, 2, …\}/);
  assert.match(text, /Cov\(X_m, X_n\) = var\(X_m\) = min\(m, n\)·var\(Z\)/);
  // the quoted numbers: Cov(X₃, X₅) = 3 with var(Z) = 1, correlation √(3/5)
  assert.match(text, /Cov\(X₃, X₅\) = 3 and the correlation is √\(3\/5\) ≈ 0\.775/);
  assert.equal(Math.sqrt(3 / 5).toFixed(3), '0.775');
  assert.match(html, /<a href="#walk">Walk<\/a>/);
  assert.match(html, /<li>define independent increments, state the convention for the starting value/);
  assert.doesNotMatch(block, /disc|\bdie|coin|audit|homework|<input|<select|practice/i);
});

test('the open reference is a registered landing page', () => {
  const url = 'https://en.wikipedia.org/wiki/Independent_increments';
  const src = html.match(/<section class="source-note"[\s\S]*?<\/section>/)[0];
  assert.ok(src.includes(`href="${url}" rel="noopener noreferrer"`));
  const reg = JSON.parse(read('content/open-sources.json')).sources.find(s => s.url === url);
  assert.deepEqual(reg, { url, title: 'Wikipedia, “Independent increments”', license: 'CC BY-SA 4.0' });
  assert.ok(read('site/resources.html').includes(`href="${url}"`));
});
