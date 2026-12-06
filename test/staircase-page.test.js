import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, problemText, solutionText, grade, fmt, stairState, signedState } from '../site/visualizations/expectation-simple-functions.js';
import { PRESETS, SIGNED, practiceProblem } from '../site/visualizations/staircase-engine.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('visualizations/expectation-simple-functions.html');
const js = read('visualizations/expectation-simple-functions.js');

test('every element id used by the controller exists exactly once', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-z0-9-]+)'\)/g)].map(m => m[1]));
  for (const id of ['n-value', 'sn-value', 'ans-e1', 'ans-e2', 'ans-mean']) ids.add(id);
  assert.ok(ids.size > 30, `found ${ids.size}`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
});

test('controls are labelled, and defaults and options match the engine', () => {
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
  for (const [k, v] of Object.entries(DEFAULTS)) {
    if (typeof v === 'string') assert.match(html, new RegExp(`<select id="${k}">[\\s\\S]*?<option value="${v}" selected>`), k);
    else assert.match(html, new RegExp(`id="${k}" type="range"[^>]*value="${v}"`), k);
  }
  for (const [sel, table] of [['law', PRESETS], ['slaw', SIGNED]]) {
    const opts = [...html.match(new RegExp(`<select id="${sel}">[\\s\\S]*?</select>`))[0].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)];
    assert.deepEqual(opts.map(o => o[1]).sort(), Object.keys(table).sort(), sel);
    for (const [, v, label] of opts) assert.equal(label, table[v].label, `${sel} ${v}`);
  }
});

test('the panels report finite, infinite and undefined means correctly', () => {
  assert.equal(fmt(Infinity), '+∞'); assert.equal(fmt(-Infinity), '−∞'); assert.equal(fmt(-0.25, 2), '−0.25');
  assert.equal(stairState('heavy', 3).L.mean, Infinity);
  assert.ok(Math.abs(stairState('uniform', 8).gap) < 0.01);
  assert.equal(signedState('undefined', 2).E.defined, false);
  assert.equal(signedState('minusInfinite', 2).E.value, -Infinity);
  assert.ok(Math.abs(signedState('finite', 2).E.value - 0.5) < 1e-12);
});

test('conventions, sources and scope are stated neutrally', () => {
  assert.match(html, /a CDF is F\(x\) = P\(X &lt; x\)/);
  assert.match(html, /E\[X_n\] = Σ_k \(k\/2ⁿ\)\[F\(\(k\+1\)\/2ⁿ\) − F\(k\/2ⁿ\)\] \+ 2ⁿ\[1 − F\(2ⁿ\)\]/);
  assert.match(html, /<li><strong>Lecture 6 \(September 21, 2026\), notes pp\. 5–8:<\/strong>/);
  assert.match(html, /<li><strong>Lecture 7 \(September 23, 2026\), notes pp\. 1–4:<\/strong>/);
  assert.match(html, /href="https:\/\/ocw\.mit\.edu\/courses\/6-436j-fundamentals-of-probability-fall-2018\/" rel="noopener noreferrer"/);
  assert.match(html, /href="\.\/change-of-variables\.html"/);
  assert.doesNotMatch(html, /transcript|board photo|audit|recording|verified|confirmed|handwritten|inspected|homework|\bHW ?\d|recitation|discussion|\bexams?\b/i);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
});

test('practice text, solutions and grading agree with the answers', () => {
  for (let s = 1; s < 150; s++) {
    const P = practiceProblem(s), sol = solutionText(P);
    assert.ok(problemText(P).includes(String(P.atoms[0].x))); assert.equal(sol.length, 3);
    assert.ok(sol[0].includes(fmt(P.answers.e1)) && sol[1].includes(fmt(P.answers.e2)) && sol[2].includes(fmt(P.answers.mean)));
    assert.deepEqual(grade(P.answers, [P.answers.e1, P.answers.e2, P.answers.mean].map(String)), [true, true, true]);
    assert.deepEqual(grade(P.answers, ['', 'x', String(P.answers.mean + 0.01)]), [false, false, false]);
  }
});

test('the lesson is linked from the course index', () => {
  assert.match(read('index.html'), /<a class="demo-btn" href="\.\/visualizations\/expectation-simple-functions\.html">/);
});
