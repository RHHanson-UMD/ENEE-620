import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, SELECTS, XIDS, measState, intervalState, problemText, solutionText, grade, fmt } from '../site/visualizations/distribution-functions.js';
import { FIELDS, MAPS, LAWS, INTERVALS, practiceProblem } from '../site/visualizations/cdf-engine.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('visualizations/distribution-functions.html');
const js = read('visualizations/distribution-functions.js');
const options = id => [...html.match(new RegExp(`<select id="${id}">[\\s\\S]*?</select>`))[0].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)];
const unescape = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>');

test('every element id used by the controller exists exactly once, and controls are labelled', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-zA-Z0-9-]+)'\)/g)].map(m => m[1]));
  for (const id of XIDS) ids.add(id);
  assert.ok(ids.size > 40, `found ${ids.size}`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
});

test('defaults, selects and options match the controller and engine; the value inputs hold the default map', () => {
  for (const [k, v] of Object.entries(DEFAULTS)) assert.match(html, new RegExp(`id="${k}" type="range"[^>]*value="${v}"`), k);
  for (const [k, v] of Object.entries(SELECTS)) assert.match(html, new RegExp(`<select id="${k}">[\\s\\S]*?<option value="${v}" selected>`), k);
  for (const [id, table] of [['mfield', FIELDS], ['mmap', MAPS], ['claw', LAWS]]) { const o = options(id); assert.deepEqual(o.map(x => x[1]), Object.keys(table), id); for (const [, k, label] of o) assert.equal(unescape(label), table[k].label, `${id} ${k}`); }
  assert.deepEqual(options('itype').map(o => o[1]), Object.keys(INTERVALS)); for (const [, k, label] of options('itype')) assert.equal(label, INTERVALS[k].label);
  XIDS.forEach((id, i) => assert.match(html, new RegExp(`id="${id}"[^>]*value="${MAPS[SELECTS.mmap].values[i]}"`), id));
});

test('page states: the default map is measurable; the indicator fails on the two-block field; the default interval matches', () => {
  assert.equal(measState(SELECTS.mfield, MAPS[SELECTS.mmap].values).measurable, true);
  assert.equal(measState('two', MAPS.indicator.values).measurable, false); assert.equal(measState('four', [1, 2, 3, 4, 5, 6, NaN]).invalid, true);
  const S = intervalState(SELECTS.claw, SELECTS.itype, DEFAULTS.ia, DEFAULTS.ib); assert.ok(Math.abs(S.calc - S.exact) < 1e-8 && S.exact > 0.5);
});

test('conventions, sources and scope are stated neutrally', () => {
  assert.match(html, /As in the lectures, F\(a\) = P\(X &lt; a\)\. This F is nondecreasing, tends to 0 and 1, and is <strong>left-continuous<\/strong>/);
  assert.match(html, /Lecture 5 \(September 16, 2026\), notes p\. 1:/); assert.match(html, /Lecture 8 \(September 28, 2026\), notes pp\. 9–11:/);
  assert.match(html, /<a class="inline-link" href="https:\/\/ocw\.mit\.edu\/courses\/6-436j-[^"]+" rel="noopener noreferrer">/);
  for (const page of ['change-of-variables', 'expectation-simple-functions']) assert.match(html, new RegExp(`href="\\./${page}\\.html"`), page);
  assert.doesNotMatch(html, /Property \d|transcript|board photo|audit|recording|verified|confirmed|handwritten|inspected|homework|HW ?\d|recitation|\bexams?\b/i);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
});

test('practice text, solutions and grading agree with the answers', () => {
  for (let s = 1; s < 120; s++) {
    const P = practiceProblem(s), sol = solutionText(P), t = problemText(P);
    assert.ok(!/-\d/.test(t + sol.join('')), t); assert.equal(sol.length, 3);
    assert.ok(sol[0].endsWith(`${fmt(P.answers.Fu, 4)}.`) && sol[1].endsWith(`${fmt(P.answers.le, 4)}.`) && sol[2].endsWith(`${fmt(P.answers.between, 4)}.`));
    assert.deepEqual(grade(P.answers, [P.answers.Fu, P.answers.le, P.answers.between].map(String)), [true, true, true]);
    assert.deepEqual(grade(P.answers, ['', 'x', String(P.answers.between + 0.01)]), [false, false, false]);
  }
});
