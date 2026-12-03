import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { representation, coverageProbability, erf } from '../site/visualizations/covariance-engine.js';

const read = p => readFileSync(new URL(`../site/visualizations/${p}`, import.meta.url), 'utf8');
const html = read('covariance-eigenbasis.html');
const js = read('covariance-eigenbasis.js');

test('every element id used by the controller exists exactly once in the page', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-z0-9-]+)'\)/g)].map(m => m[1]));
  assert.ok(ids.size > 30, `found ${ids.size} ids`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
});

test('every preset and load button maps to a defined preset', () => {
  for (const [, key] of html.matchAll(/data-(?:preset|load)="([^"]+)"/g)) assert.match(js, new RegExp(`['"]?${key}['"]?: \{`), key);
});

test('controls are labelled, page links home, and nothing points at private storage', () => {
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.match(html, /href="https:\/\/rhhanson-umd\.github\.io\/"/);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
  assert.match(html, /original illustration/i);
});

test('worked-example numbers printed on the page match the engine', () => {
  const a = representation([[1, 0.6], [0.6, 1]]);
  assert.ok(Math.abs(a.lambda[0] - 1.6) < 1e-12 && Math.abs(a.lambda[1] - 0.4) < 1e-12);
  assert.ok(Math.abs(a.detP - 0.8) < 1e-12);
  assert.ok(Math.abs(a.P[0][0] - 0.894) < 5e-4 && Math.abs(a.P[0][1] + 0.447) < 5e-4 && Math.abs(a.P[1][1] - 0.447) < 5e-4);
  assert.match(html, /≈ \[\[0\.894, −0\.447\], \[0\.894, 0\.447\]\]/);
  assert.ok(Math.abs(coverageProbability(2, 2) - 0.865) < 5e-4); assert.match(html, /1 − e⁻² ≈ 0\.865/);
  const b = representation([[4, 2], [2, 1]]);
  assert.equal(b.rank, 1); assert.ok(Math.abs(b.detP - Math.sqrt(5)) < 1e-12);
  assert.ok(Math.abs(b.P[0][0] - 2) < 1e-12 && Math.abs(b.P[1][0] - 1) < 1e-12 && Math.abs(b.P[0][1] + 1 / Math.sqrt(5)) < 1e-12);
  assert.ok(Math.abs(erf(Math.SQRT2) - 0.954) < 5e-4); assert.match(html, /erf\(√2\) ≈ 0\.954/);
});
