import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, chordView, tangentView, cardTexts, problemText, solutionText, grade, fmt } from '../site/visualizations/jensen-inequality.js';
import { G_PRESETS, LAWS, practiceProblem } from '../site/visualizations/jensen-engine.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('visualizations/jensen-inequality.html');
const js = read('visualizations/jensen-inequality.js');

test('every element id used by the controller exists exactly once', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-z0-9-]+)'\)/g)].map(m => m[1]));
  for (const id of ['cx-value', 'cxp-value', 'ca-value', 'cp-value']) ids.add(id);
  assert.ok(ids.size > 35, `found ${ids.size}`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
});

test('controls are labelled, and defaults and options match the engine', () => {
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
  for (const [k, v] of Object.entries(DEFAULTS)) {
    if (typeof v === 'string') assert.match(html, new RegExp(`<select id="${k}">[\\s\\S]*?<option value="${v}" selected>`), k);
    else assert.match(html, new RegExp(`id="${k}" type="range"[^>]*value="${v}"`), k);
  }
  for (const [sel, table] of [['cg', G_PRESETS], ['jg', G_PRESETS], ['jlaw', LAWS]]) {
    const opts = [...html.match(new RegExp(`<select id="${sel}">[\\s\\S]*?</select>`))[0].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)];
    assert.deepEqual(opts.map(o => o[1]), Object.keys(table), sel);
    for (const [, v, label] of opts) assert.equal(label, table[v].label, `${sel} ${v}`);
  }
});

test('the readouts report holds, equality, flips, domain exits and the failed hypothesis', () => {
  assert.match(chordView('exp', -1.2, 1.8, 0.35).status, /^Holds/);
  assert.match(chordView('neglog', -1, 1, 0.5).status, /\+∞/);
  assert.match(tangentView('exp', 'discrete', true, false).status, /affine/);
  assert.match(tangentView('quartic', 'point', false, false).status, /constant/);
  assert.match(tangentView('neglog', 'uniform', false, true).status, /^Concave/);
  assert.match(tangentView('neglog', 'twopoint', false, false).status, /leaves the domain/);
  assert.match(tangentView('abs', 'heavy', false, false).status, /E\|X\| = \+∞/);
  assert.equal(tangentView('abs', 'heavy', false, false).J.line, null);
  assert.match(cardTexts('twopoint', 2)[2], /does not apply/); assert.match(cardTexts('gamma', 3)[2], /^exp\(E log X\)/);
  assert.match(tangentView('abs', 'gamma', false, false).status, /coincides with the supporting line/);
  assert.equal(fmt(-Infinity), '−∞');
});

test('conventions, sources and scope are stated neutrally', () => {
  assert.match(html, /g\(αx \+ \(1−α\)x′\) ≤ αg\(x\) \+ \(1−α\)g\(x′\)/);
  assert.match(html, /Jensen's inequality assumes E\|X\| &lt; ∞/);
  assert.match(html, /<li><strong>Lecture 23 \(December 2, 2026\), notes pp\. 13–15:<\/strong>/);
  assert.match(html, /href="https:\/\/ocw\.mit\.edu\/courses\/6-436j-fundamentals-of-probability-fall-2018\/" rel="noopener noreferrer"/);
  assert.match(html, /href="https:\/\/web\.stanford\.edu\/~boyd\/cvxbook\/" rel="noopener noreferrer"[^>]*>S\. Boyd and L\. Vandenberghe/);
  for (const page of ['tail-bounds', 'convergence-modes']) assert.match(html, new RegExp(`href="\\./${page}\\.html"`));
  assert.match(html, /href="https:\/\/rhhanson-umd\.github\.io\/math\/convexity\/"/);
  assert.doesNotMatch(html, /transcript|board photo|audit|recording|verified|confirmed|handwritten|inspected|homework|\bHW ?\d|recitation|discussion|\bexams?\b/i);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
});

test('practice text, solutions and grading agree with the answers', () => {
  for (let s = 1; s < 150; s++) {
    const P = practiceProblem(s), sol = solutionText(P);
    assert.ok(problemText(P).length > 20); assert.equal(sol.length, 3);
    assert.ok(sol[0].includes(fmt(P.answers.gEX)) && sol[1].includes(fmt(P.answers.Eg)) && sol[2].includes(fmt(P.answers.gap)));
    assert.deepEqual(grade(P.answers, [P.answers.gEX, P.answers.Eg, P.answers.gap].map(String)), [true, true, true]);
    assert.deepEqual(grade(P.answers, ['', 'x', String(P.answers.gap + 0.01)]), [false, false, false]);
  }
});

test('the lesson is linked from the course index', () => {
  assert.match(read('index.html'), /<a class="demo-btn" href="\.\/visualizations\/jensen-inequality\.html">/);
});
