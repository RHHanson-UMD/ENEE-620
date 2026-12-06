import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SELECTS, loadPreset, tableState, eventCount, problemText, solutionText, grade, fmt } from '../site/visualizations/conditional-independence.js';
import { PRESETS, GROUPINGS, events, practiceProblem } from '../site/visualizations/condind-engine.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('visualizations/conditional-independence.html');
const js = read('visualizations/conditional-independence.js');
const options = id => [...html.match(new RegExp(`<select id="${id}">[\\s\\S]*?</select>`))[0].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)];

test('every element id used by the controller exists exactly once, and controls are labelled', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-zA-Z0-9-]+)'\)/g)].map(m => m[1]));
  assert.ok(ids.size > 25, `found ${ids.size}`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
  assert.match(js, /setAttribute\('aria-label', `Weight for x = \$\{x\}, y = \$\{y\}, z = \$\{z\}`\)/);
});

test('selects and options match the controller and engine', () => {
  for (const [k, v] of Object.entries(SELECTS)) assert.match(html, new RegExp(`<select id="${k}">[\\s\\S]*?<option value="${v}" selected>`), k);
  const pre = options('kpreset'); assert.deepEqual(pre.map(o => o[1]), Object.keys(PRESETS)); for (const [, k, label] of pre) assert.equal(label, PRESETS[k].label);
  const grp = options('kgroup'); assert.deepEqual(grp.map(o => o[1]), Object.keys(GROUPINGS)); for (const [, k, label] of grp) assert.equal(label, GROUPINGS[k].label);
});

test('page states: each structure shows its status, the default event fails for the common effect, and the Y = 1 slice factors there', () => {
  for (const [k, P] of Object.entries(PRESETS)) assert.deepEqual(tableState(loadPreset(k)).S, P.expect, k);
  const w = loadPreset('collider'), E0 = events(w, +SELECTS.ea, +SELECTS.eb, +SELECTS.ec), E1 = events(w, 0, 2, 1);
  assert.ok(Math.abs(E0.pabc - E0.prodC) > 1e-3); assert.ok(Math.abs(E1.pabc - E1.prodC) < 1e-15);
  assert.equal(eventCount(w), 9); assert.equal(eventCount(loadPreset('chain')), 27);
  assert.throws(() => tableState([[[-1]]]), RangeError);
});

test('definitions, sources and scope are stated neutrally', () => {
  assert.match(html, /a CDF is F\(x\) = P\(X &lt; x\) \(left-continuous\)/);
  assert.match(html, /conditionally independent given C, where P\(C\) &gt; 0, when P\(A ∩ B \| C\) = P\(A \| C\)P\(B \| C\)/);
  assert.match(html, /Lecture 4 \(September 14, 2026\), notes pp\. 5–6:/); assert.match(html, /Lecture 16 \(November 2, 2026\), notes pp\. 1–2:/);
  assert.match(html, /the lecture's own examples are not used here/);
  assert.match(html, /<a class="inline-link" href="https:\/\/ocw\.mit\.edu\/courses\/6-436j-[^"]+" rel="noopener noreferrer">/);
  for (const page of ['conditioning-limits', 'uncorrelated-dependent']) assert.match(html, new RegExp(`href="\\./${page}\\.html"`));
  assert.doesNotMatch(html, /Property \d|transcript|board photo|audit|recording|verified|confirmed|handwritten|inspected|homework|HW ?\d|recitation|\bexams?\b|exercise/i);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
});

test('practice text, solutions and grading agree with the answers', () => {
  for (let s = 1; s < 200; s++) {
    const P = practiceProblem(s), sol = solutionText(P), t = problemText(P);
    assert.ok(!/-\d/.test(t + sol.join('')), t); assert.equal(sol.length, 3);
    assert.ok(sol[0].endsWith(`${fmt(P.answers.joint, 4)}.`) && sol[1].includes(fmt(P.answers.product, 4)) && sol[2].endsWith(`${fmt(P.answers.given, 4)}.`));
    assert.deepEqual(grade(P.answers, [P.answers.joint, P.answers.product, P.answers.given].map(String)), [true, true, true]);
    assert.deepEqual(grade(P.answers, ['', 'x', String(P.answers.given + 0.01)]), [false, false, false]);
  }
});
