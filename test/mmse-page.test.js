import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeModel, analyze } from '../site/visualizations/mmse-engine.js';

const read = p => readFileSync(new URL(`../site/visualizations/${p}`, import.meta.url), 'utf8');
const html = read('mmse-orthogonality.html');
const js = read('mmse-orthogonality.js');

test('every element id used by the controller exists exactly once in the page', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-z0-9-]+)'\)/g)].map(m => m[1]));
  for (const k of ['sx', 'sy', 'rho', 'p', 'sigma', 'mu', 'tau', 'c', 's']) { ids.add(k); ids.add(`${k}-value`); }
  for (const k of ['ind-mmse', 'ind-lin', 'ind-user']) ids.add(`${k}-text`);
  assert.ok(ids.size > 40, `found ${ids.size} ids`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
});

test('every preset and load button maps to a defined preset, and every preset builds a valid model', () => {
  for (const [, key] of html.matchAll(/data-(?:preset|load)="([^"]+)"/g)) assert.match(js, new RegExp(String.raw`\b${key}: \{`), key);
  const presets = [...js.matchAll(/^\s+[a-z0-9]+: (\{ model: [^\n]+\}),$/gm)];
  assert.equal(presets.length, 8, 'six presets and two worked examples');
  for (const [, body] of presets) {
    const v = Function(`return ${body}`)();
    assert.doesNotThrow(() => makeModel({ kind: v.model, ...v }), body);
  }
});

test('slider ranges match the engine domains and can display every a*, b* the presets produce', () => {
  const range = id => { const tag = html.match(new RegExp(`<input id="${id}"[^>]*>`))[0]; return [+tag.match(/min="([^"]+)"/)[1], +tag.match(/max="([^"]+)"/)[1]]; };
  for (const [id, lo, hi] of [['sx', 0.5, 2], ['sy', 0.5, 2], ['rho', -1, 1], ['p', 0.05, 0.95], ['sigma', 0.15, 3], ['mu', -1.5, 1.5], ['tau', 0, 2], ['c', -2, 2], ['s', 0, 2]]) assert.deepEqual(range(id), [lo, hi], id);
  const [amin, amax] = range('ua'), [bmin, bmax] = range('ub');
  const extremes = [{ kind: 'gaussian', sx: 2, sy: 0.5, rho: 1 }, { kind: 'gaussian', sx: 2, sy: 0.5, rho: -1 }, { kind: 'quadratic', mu: 1.5 }, { kind: 'quadratic', mu: -1.5 },
    { kind: 'binary', p: 0.95, sigma: 0.15 }, { kind: 'binary', p: 0.05, sigma: 0.15 }, { kind: 'linear', c: 2 }, { kind: 'linear', c: -2 }];
  for (const spec of extremes) { const { lin } = analyze(makeModel(spec)); assert.ok(lin.a >= amin && lin.a <= amax && lin.b >= bmin && lin.b <= bmax, JSON.stringify(spec)); }
});

test('controls are labelled, the page links home, cites sources neutrally and never points at private storage', () => {
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.match(html, /href="https:\/\/rhhanson-umd\.github\.io\/"/);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_|My Drive/i);
  assert.match(html, /original illustration/i);
  assert.match(html, /Lecture 16 \(November 2, 2026\), notes pp\. 3–11/); assert.match(html, /Lecture 17 \(November 4, 2026\), notes pp\. 1–10/); assert.match(html, /Lecture 18 \(November 9, 2026\), notes pp\. 1–8/);
  assert.match(html, /sufficient, not necessary/);
});

test('numbers printed in the worked examples match the engine', () => {
  const b = analyze(makeModel({ kind: 'binary', p: 0.5, sigma: 1 }));
  assert.match(html, /a\* = ½, b\* = 0 and the linear MMSE is 1 − 1²\/2 = ½/); assert.equal(b.lin.a, 0.5); assert.equal(b.lmmse, 0.5);
  assert.match(html, /≈ 0\.4496/); assert.ok(Math.abs(b.mmse - 0.4496) < 5e-5);
  assert.match(html, /≈ 0\.0504/); assert.ok(Math.abs(b.gap - 0.0504) < 5e-5);
  assert.match(html, /Cov\(e², Y²\) ≈ −0\.633/); assert.ok(Math.abs(b.est.mmse.covE2Y2 + 0.633) < 5e-4);
  const q = analyze(makeModel({ kind: 'quadratic', mu: 0, tau: 0.5 }));
  assert.equal(q.lin.a, 0); assert.equal(q.lin.b, 1); assert.equal(q.lmmse, 2.25); assert.equal(q.mmse, 0.25);
  assert.match(html, /linear MMSE equals Var X = Var\(Y²\) \+ ¼ = 2\.25/); assert.match(html, /MMSE E\[W²\] = 0\.25, nine times smaller/);
});

test('general binary formulas retain the prior and numerical estimates are qualified', () => {
  for (const term of ['Var(e | Y = y)', 'Gaussian noise the linear estimator', 'Soft decisions in digital receivers']) {
    const line = html.split('\n').find(line => line.includes(term));
    assert.match(line, /½ ln\(p\/\(1−p\)\)/, term);
  }
  assert.match(js, /step-halving estimate/);
  assert.match(html, /certified error bound would also need to account for truncation and floating-point roundoff/);
});
