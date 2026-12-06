import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeModel, makeSumModel, RHO_MAX, TABLE_PRESETS, cellIndex } from '../site/visualizations/conditioning-engine.js';

const read = p => readFileSync(new URL(`../site/visualizations/${p}`, import.meta.url), 'utf8');
const html = read('conditioning-limits.html');
const js = read('conditioning-limits.js');

test('every element id used by the controller exists exactly once in the page', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-z0-9-]+)'\)/g)].map(m => m[1]));
  for (const k of ['y', 'eps', 'rho', 'x0']) { ids.add(k); ids.add(`${k}-value`); }
  for (const k of ['ind', 'ci']) { ids.add(`${k}-verdict`); ids.add(`${k}-detail`); }
  for (let i = 0; i < 8; i++) ids.add(`w${i >> 2}${(i >> 1) & 1}${i & 1}`);
  assert.ok(ids.size > 50, `found ${ids.size} ids`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
});

test('every preset button maps to a preset that builds a valid model inside the slider ranges', () => {
  const block = name => Function(`return ${js.match(new RegExp(`const ${name} = (\\{(?:[^\\n]*|[\\s\\S]*?\\n)\\});`))[1]}`)();
  const PRESETS = block('PRESETS'), SUMS = block('SUM_PRESETS');
  const Y = Function(`return ${js.match(/export const Y_RANGES = (\{[^\n]+\});/)[1]}`)(), X0 = Function(`return ${js.match(/export const X0_RANGES = (\{[^\n]+\});/)[1]}`)();
  for (const [, key] of html.matchAll(/data-preset="([^"]+)"/g)) assert.ok(PRESETS[key], key);
  for (const [, key] of html.matchAll(/data-sum="([^"]+)"/g)) assert.ok(SUMS[key], key);
  for (const [, key] of html.matchAll(/data-table="([^"]+)"/g)) assert.ok(TABLE_PRESETS[key], key);
  for (const [key, p] of Object.entries(PRESETS)) {
    if (!p.model) continue;
    assert.doesNotThrow(() => makeModel({ kind: p.model, rho: p.rho ?? 0.6 }), key);
    const [lo, hi] = Y[p.model], [xl, xh] = X0[p.model];
    assert.ok(p.y >= lo && p.y <= hi, `${key} y`); assert.ok(p.x0 >= xl && p.x0 <= xh, `${key} x0`);
  }
  for (const p of Object.values(SUMS)) assert.doesNotThrow(() => makeSumModel({ kind: p.skind, lambda: p.lambda ?? 1, rho: p.crho ?? 0 }));
  for (const kind of ['triangle', 'sum', 'gauss', 'atom']) { assert.ok(Y[kind]); assert.ok(X0[kind]); assert.match(html, new RegExp(`<option value="${kind}"`)); }
});

test('slider ranges match the engine domains', () => {
  const range = id => { const tag = html.match(new RegExp(`<input id="${id}"[^>]*>`))[0]; return [+tag.match(/min="([^"]+)"/)[1], +tag.match(/max="([^"]+)"/)[1]]; };
  assert.deepEqual(range('rho'), [-RHO_MAX, RHO_MAX]); assert.deepEqual(range('crho'), [-RHO_MAX, RHO_MAX]);
  const [e0] = range('eps'); assert.ok(e0 > 0, 'ε > 0');
  const [l0, l1] = range('lambda'); assert.ok(l0 > 0 && l1 <= 10);
  for (let i = 0; i < 8; i++) assert.deepEqual(range(`w${i >> 2}${(i >> 1) & 1}${i & 1}`), [0, 999]);
});

test('controls are labelled, the page links home and to the related lessons, and never points at private storage', () => {
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.match(html, /href="https:\/\/rhhanson-umd\.github\.io\/"/);
  assert.match(html, /href="\.\/mmse-orthogonality\.html"/);
  assert.match(html, /href="\.\/gaussian-conditioning\.html"/);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_|My Drive/i);
  assert.match(html, /original illustration/i);
});

test('sources are cited neutrally by lecture and page, with no homework or discussion material', () => {
  // Page numbers were checked against the source notes at PM review.
  
  assert.doesNotMatch(html, /pp?\. TODO/);
  assert.doesNotMatch(html, /homework|HW ?\d|discussion \d|problem set|solution manual/i);
  assert.doesNotMatch(html, /Borel–Kolmogorov|Borel-Kolmogorov/, 'optional panel excluded from this lesson');
});

test('numbers printed in the text match the engine', () => {
  // XOR: given Y = 0 the cells (0,0,0) and (1,1,0) carry all the weight, so P(X1 = 1, X2 = 1 | Y = 0) = ½.
  const w = TABLE_PRESETS.xor, nY0 = [0, 1].reduce((s, a) => s + w[cellIndex(a, 0, 0)] + w[cellIndex(a, 1, 0)], 0);
  assert.equal(w[cellIndex(1, 1, 0)] / nY0, 0.5);
  assert.match(html, /P\(X₁ = 1, X₂ = 1 \| Y = 0\) = ½, not ¼/);
  // Copy model: P(X1 = 0, X2 = 0) = ½ ≠ ¼.
  assert.equal(TABLE_PRESETS.copy[cellIndex(0, 0, 0)] / TABLE_PRESETS.copy.reduce((a, b) => a + b, 0), 0.5);
  assert.match(html, /P\(X₁ = 0, X₂ = 0\) = ½ ≠ ¼/);
  // Dependent Gaussian sum: N(0, 2(1 + ρ)) = N(0, 3) at ρ = 0.5, convolution N(0, 2).
  assert.match(makeSumModel({ kind: 'gauss', rho: 0.5 }).trueLaw, /N\(0, 3\)/);
  assert.match(html, /gives the N\(0, 2\) density, but X \+ Y ~ N\(0, 3\)/);
});

test('the conditional-law characterization is stated with every Borel set B, not only B = ℝ', () => {
  assert.match(html, /P\(A ∩ \{Y ∈ B\}\) = ∫_B P\(A \| Y = y\) f_Y\(y\) dy for every event A built from X and every Borel set B/);
  assert.doesNotMatch(html, /requirement P\(A\) = ∫ P\(A \| Y = y\)/);
});

test('the strict-inequality CDF convention is stated once, near the first CDF', () => {
  assert.equal((html.match(/<p class="convention-note">/g) ?? []).length, 1);
  assert.match(html, /this page uses F\(x\) = P\(X &lt; x\), which is left-continuous/);
  assert.doesNotMatch(html, /P\(X ≤ x \|/);
});
