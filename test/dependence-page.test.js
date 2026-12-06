import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { angleFromSlider, makeModel, rectangleProbabilities, supportBox } from '../site/visualizations/dependence-engine.js';

const read = p => readFileSync(new URL(`../site/visualizations/${p}`, import.meta.url), 'utf8');
const html = read('uncorrelated-dependent.html');
const js = read('uncorrelated-dependent.js');

test('every element id used by the controller exists exactly once in the page', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-z0-9-]+)'\)/g)].map(m => m[1]));
  assert.ok(ids.size > 30, `found ${ids.size} ids`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
});

test('every preset and load button maps to a defined preset', () => {
  for (const [, key] of html.matchAll(/data-(?:preset|load)="([^"]+)"/g)) assert.match(js, new RegExp(String.raw`\b${key}: \{`), key);
});

test('controls are labelled, page links home, and nothing points at private storage', () => {
  assert.doesNotMatch(html, /\bthe course\b|instructor|\bin class\b|lecture|\bslides\b|syllabus|course convention/i);
  { const notes = html.match(/<p class="convention-note">[\s\S]*?<\/p>/g) ?? []; assert.equal(notes.length, 1, 'one CDF convention note');
    assert.match(notes[0], /this page uses/i); assert.match(notes[0], /F\(x\) = P\(X &lt; x\)/); assert.match(notes[0], /left-continuous/); }
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.match(html, /href="https:\/\/rhhanson-umd\.github\.io\/"/);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
  assert.match(html, /original illustration/i);
});

test('worked-example presets land exactly on the rectangles printed on the page (slider step 0.005)', () => {
  const frac = (range, v) => (v - range[0]) / (range[1] - range[0]);
  const onStep = f => Math.abs(f * 200 - Math.round(f * 200)) < 1e-9;
  const sq = makeModel({ kind: 'square', m: 0, w: 1 }), sb = supportBox(sq);
  for (const f of [frac(sb.x, -0.5), frac(sb.x, 0.5), frac(sb.y, 0.5), frac(sb.y, 1)]) assert.ok(onStep(f), f);
  assert.match(js, /ex1: \{ model: 'square', m: 0, w: 1, a1: 0\.25, a2: 0\.75, b1: 0\.5, b2: 1 \}/);
  const rs = makeModel({ kind: 'random-sign' }), rb = supportBox(rs);
  assert.equal(frac(rb.x, -1), 0.375); assert.equal(frac(rb.x, 1), 0.625);
  assert.match(js, /ex2: \{ model: 'random-sign', a1: 0\.375, a2: 0\.625, b1: 0\.375, b2: 0\.625 \}/);
  const lec = makeModel({ kind: 'angle', c: Math.PI / 2 }), lb = supportBox(lec);
  assert.ok(Math.abs(frac(lb.x, 0) - 0.5) < 1e-12 && Math.abs(frac(lb.x, 0.5) - 0.75) < 1e-12);
  assert.ok(Math.abs(frac(lb.y, 0.5) - 0.5) < 1e-12);
  // Printed numbers
  const r1 = rectangleProbabilities(sq, [-0.5, 0.5], [0.5, 1]);
  assert.match(html, /1 − 1\/√2 ≈ 0\.293/); assert.ok(Math.abs(r1.pB - 0.293) < 5e-4);
  assert.match(html, /product is ≈ 0\.146/); assert.ok(Math.abs(r1.product - 0.146) < 5e-4);
  const r2 = rectangleProbabilities(rs, [-1, 1], [-1, 1]);
  assert.match(html, /≈ 0\.683 ≠ 0\.683² ≈ 0\.466/); assert.ok(Math.abs(r2.pAB - 0.683) < 5e-4 && Math.abs(r2.product - 0.466) < 5e-4);
});

test('regression: the c slider at its maximum (3.1416 > π) and every preset give a valid angle model', () => {
  const tag = html.match(/<input id="c"[^>]*>/)[0];
  const attr = name => Number(tag.match(new RegExp(`${name}="([^"]+)"`))[1]);
  const max = attr('max'), min = attr('min'), stepSize = attr('step');
  assert.ok(max > Math.PI, 'the slider maximum is the rounded decimal that previously crashed the page');
  assert.throws(() => makeModel({ kind: 'angle', c: max }), RangeError, 'engine stays strict');
  const snapped = min + Math.round((Math.PI - min) / stepSize) * stepSize; // what the browser reports for value = π
  for (const v of [max, snapped, min, Math.PI, String(max)]) {
    const c = angleFromSlider(v);
    assert.ok(c > 0 && c <= Math.PI, `${v} -> ${c}`);
    assert.doesNotThrow(() => makeModel({ kind: 'angle', c }));
  }
  assert.match(js, /c: angleFromSlider\(sliders\.c\.value\)/, 'controller routes the slider through the clamp');
  const anglePresets = [...js.matchAll(/\b[a-z0-9]+: \{ model: 'angle', c: ([^,]+),/g)];
  assert.ok(anglePresets.length >= 2, 'both angle presets (π/2 and π) are checked');
  for (const [, body] of anglePresets) {
    const c = Function(`return ${body}`)();
    assert.doesNotThrow(() => makeModel({ kind: 'angle', c: angleFromSlider(c) }), body);
  }
});
