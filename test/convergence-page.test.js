import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { relations, SPIKE_LIMITS, BC_LIMITS, SYMMETRIC_LAWS } from '../site/visualizations/convergence-engine.js';
import { EXPLAIN, SPIKE_PRESETS, BC_PRESETS, problemText, solutionText } from '../site/visualizations/convergence-modes.js';
import { practiceProblem } from '../site/visualizations/convergence-engine.js';

const read = p => readFileSync(new URL(`../site/visualizations/${p}`, import.meta.url), 'utf8');
const html = read('convergence-modes.html');
const js = read('convergence-modes.js');
const range = id => { const tag = html.match(new RegExp(`<input id="${id}"[^>]*>`))[0]; return [+tag.match(/min="([^"]+)"/)[1], +tag.match(/max="([^"]+)"/)[1], +tag.match(/value="([^"]+)"/)[1]]; };

test('every element id used by the controller exists exactly once in the page', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-z0-9-]+)'\)/g)].map(m => m[1]));
  for (const k of ['as', 'mean', 'prob', 'dist']) ids.add(`ans-${k}`);
  for (const k of ['a', 'b', 'nu', 'alpha', 'c', 'eps', 'cpt', 'nidx']) { ids.add(k); ids.add(`${k}-value`); }
  assert.ok(ids.size > 50, `found ${ids.size} ids`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
});

test('every ordered pair of modes has its explanation, and every counterexample button opens a real section', () => {
  for (const r of relations()) {
    const E = EXPLAIN[r.key];
    assert.ok(E && E.body.length, r.key);
    assert.equal(Boolean(E.go), r.kind === 'fails', `${r.key}: only failing arrows open a counterexample`);
    if (E.go) { assert.match(html, new RegExp(`id="${E.go[0]}"`)); if (E.go[1]) assert.ok((E.go[0] === 'spike' ? SPIKE_PRESETS : BC_PRESETS)[E.go[1]], r.key); }
  }
  assert.equal(Object.keys(EXPLAIN).length, relations().length, 'no explanation for a pair that does not exist');
  // the drawn arrows are a subset of the relations, with the same kinds
  const keys = new Set(relations().map(r => r.key));
  for (const [, key] of js.matchAll(/\['([a-z]+>[a-z]+)', \[/g)) assert.ok(keys.has(key), key);
});

test('presets are original, inside the slider ranges, and avoid the boundary defaults', () => {
  for (const [, key] of html.matchAll(/data-spike="([^"]+)"/g)) assert.ok(SPIKE_PRESETS[key], key);
  for (const [, key] of html.matchAll(/data-bc="([^"]+)"/g)) assert.ok(BC_PRESETS[key], key);
  for (const p of Object.values(SPIKE_PRESETS)) for (const k of ['a', 'b', 'nu']) {
    const [lo, hi] = range(k); assert.ok(p[k] >= lo && p[k] <= hi, k);
    assert.deepEqual([lo, hi], SPIKE_LIMITS[k]);
  }
  for (const p of Object.values(BC_PRESETS)) {
    for (const k of ['alpha', 'c']) { const [lo, hi] = range(k); assert.ok(p[k] >= lo && p[k] <= hi, k); assert.deepEqual([lo, hi], BC_LIMITS[k]); }
    assert.ok(![1, 2].includes(p.alpha), 'no α = 1 or 2 preset'); assert.notEqual(p.c, 1);
  }
  assert.ok(![1, 2].includes(range('alpha')[2]) && range('c')[2] !== 1, 'slider defaults');
  for (const p of Object.values(SPIKE_PRESETS)) assert.ok(!(p.a === 1 && p.b === 1));
  for (const [, v] of html.matchAll(/<option value="([a-z]+)">/g)) if (['uniform', 'gauss', 'laplace'].includes(v)) assert.ok(SYMMETRIC_LAWS[v]);
});

test('controls are labelled; the page links home, to the related lesson, and nowhere private', () => {
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.match(html, /href="https:\/\/rhhanson-umd\.github\.io\/"/);
  assert.match(html, /href="\.\/conditioning-limits\.html"/);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_|My Drive/i);
  assert.match(html, /original illustration/i);
  const sheets = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map(m => m[1]);
  assert.deepEqual(sheets, ['../assets/styles.css', './gaussian-conditioning.css', './lesson-common.css', './convergence-modes.css']);
});

test('the CDF convention, sources and scope are stated', () => {
  assert.match(html, /F\(x\) = P\(X &lt; x\), which is left-continuous/);
  const notes = html.match(/<p class="convention-note">[\s\S]*?<\/p>/g) ?? [];
  assert.equal(notes.length, 1, 'exactly one CDF convention note');
  assert.match(notes[0], /Some references write F\(x\) = P\(X ≤ x\)[\s\S]*this page uses[\s\S]*F\(x\) = P\(X &lt; x\), which is left-continuous/);
  
  assert.match(html, /Hajek/);
  assert.match(html, /<a class="inline-link" href="https:\/\/ocw\.mit\.edu\/courses\/6-436j-fundamentals-of-probability-fall-2018\/" rel="noopener noreferrer">MIT OpenCourseWare 6\.436J/, 'one linked open source');
  assert.match(html, /uniform integrability, which is beyond the scope of this page/);
  assert.match(html, /Beyond the core material/);
  assert.doesNotMatch(html, /homework|HW ?\d|discussion \d|problem set|solution manual|\bexam\b/i);
});

test('numbers printed in the text match the engine', () => {
  // misconception: spike a = 1.5, b = 0.5 has E[X_n] = n^(1.5 − 0.5) = n
  assert.match(html, /a = 1\.5, b = 0\.5 has P\(X_n ≠ 0\) = n\^\(−0\.5\) → 0 and E\[X_n\] = n → ∞/);
  assert.deepEqual(SPIKE_PRESETS.blowup, { a: 1.5, b: 0.5, nu: 1 });
  assert.match(html, /p_n = 0\.6·n\^\(−0\.8\)/);
  assert.deepEqual([BC_PRESETS.div.c, BC_PRESETS.div.alpha], [0.6, 0.8]);
});

test('practice text and solutions render for every problem kind', () => {
  const kinds = new Set();
  for (let s = 0; s < 200; s++) {
    const p = practiceProblem(s); kinds.add(p.kind);
    assert.match(problemText(p), /Limit: (0|X)\. Take ν = /);
    const sol = solutionText(p);
    assert.equal(sol.length, 4);
    ['as', 'mean', 'prob', 'dist'].forEach((k, i) => assert.match(sol[i], new RegExp(`: ${p.answers[k] ? 'Yes' : 'No'}`), `${s} ${k}`));
  }
  assert.equal(kinds.size, 4);
});
