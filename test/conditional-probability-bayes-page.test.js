import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, SELECTS, WIDS, condState, compState, bayesState, problemText, solutionText, grade, fmt } from '../site/visualizations/conditional-probability-bayes.js';
import { EVENTS, WEIGHTS, SCENARIOS, practiceProblem } from '../site/visualizations/bayes-engine.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('visualizations/conditional-probability-bayes.html');
const js = read('visualizations/conditional-probability-bayes.js');
const options = id => [...html.match(new RegExp(`<select id="${id}">[\\s\\S]*?</select>`))[0].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)];

test('every element id used by the controller exists exactly once, and controls are labelled', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-zA-Z0-9-]+)'\)/g)].map(m => m[1]));
  for (const id of [...WIDS, 'bl1', 'bl2', 'bl3', 'bl1-value', 'bl2-value', 'bl3-value', 'bl1-name', 'bl2-name', 'bl3-name']) ids.add(id);
  assert.ok(ids.size > 45, `found ${ids.size}`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
});

test('defaults, selects, options and weights match the controller and engine', () => {
  for (const [k, v] of Object.entries(DEFAULTS)) assert.match(html, new RegExp(`id="${k}" type="range"[^>]*value="${v}"`), k);
  for (const [k, v] of Object.entries(SELECTS)) assert.match(html, new RegExp(`<select id="${k}">[\\s\\S]*?<option value="${v}" selected>`), k);
  for (const [, k, label] of options('aev')) assert.equal(label, EVENTS[k].label, k);
  for (const [, k, label] of options('bscen')) assert.equal(label, SCENARIOS[k].label, k);
  WIDS.forEach((id, i) => assert.match(html, new RegExp(`id="${id}"[^>]*value="${WEIGHTS[i]}"`), id));
  SCENARIOS[SELECTS.bscen].like.forEach((l, i) => assert.equal(DEFAULTS[`bl${i + 1}`], l));
});

test('page states: conditioning is a probability, the default pair is independent with its complements, and the posteriors sum to 1', () => {
  const C = condState(WEIGHTS, SELECTS.aev); assert.ok(Math.abs(C.ax.total - 1) < 1e-14 && C.ax.addGap < 1e-14);
  const I = compState(DEFAULTS.ipe, DEFAULTS.ipf, DEFAULTS.idelta); assert.ok(Object.values(I.gaps).every(g => Math.abs(g) < 1e-15)); assert.equal(compState(0.5, 0.5, 0.3), null);
  for (const k of Object.keys(SCENARIOS)) { const B = bayesState(k, SCENARIOS[k].like); assert.ok(Math.abs(B.B.post.reduce((s, p) => s + p, 0) - 1) < 1e-15); }
  const sensor = bayesState('sensor', SCENARIOS.sensor.like).B.post; assert.equal(sensor.indexOf(Math.max(...sensor)), 1, 'the rare cause wins in the sensor scenario');
});

test('definitions, sources and scope are stated neutrally', () => {
  assert.match(html, /For P\(A\) &gt; 0, P\(B \| A\) = P\(A ∩ B\)\/P\(A\)/);
  assert.match(html, /Lecture 4 \(September 14, 2026\), notes pp\. 1–2:/);
  assert.match(html, /<a class="inline-link" href="https:\/\/ocw\.mit\.edu\/courses\/6-436j-[^"]+" rel="noopener noreferrer">/);
  for (const page of ['conditional-independence', 'conditioning-limits', 'independent-random-vectors']) assert.match(html, new RegExp(`href="\\./${page}\\.html(#[a-z-]+)?"`), page);
  assert.doesNotMatch(html, /Property \d|transcript|board photo|audit|recording|verified|confirmed|handwritten|inspected|homework|HW ?\d|recitation|\bexams?\b|lecture's example/i);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
});

test('practice text, solutions and grading agree with the answers', () => {
  for (let s = 1; s < 120; s++) {
    const P = practiceProblem(s), sol = solutionText(P), t = problemText(P);
    assert.ok(!/-\d/.test(t + sol.join('')), t); assert.equal(sol.length, 3);
    assert.ok(sol[0].endsWith(`${fmt(P.answers.total, 4)}.`) && sol[1].endsWith(`${fmt(P.answers.post1, 4)}.`) && sol[2].endsWith(`${fmt(P.answers.postNo3, 4)}.`));
    assert.deepEqual(grade(P.answers, [P.answers.total, P.answers.post1, P.answers.postNo3].map(String)), [true, true, true]);
    assert.deepEqual(grade(P.answers, ['', 'x', String(P.answers.postNo3 + 0.01)]), [false, false, false]);
  }
});
