import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, SELECTS, LAW_TEXT, rulesState, mmseState, opText, problemText, solutionText, grade, fmt } from '../site/visualizations/conditional-expectation-identities.js';
import { LAWS, TESTS, TAKE_OUT, practiceProblem } from '../site/visualizations/identities-engine.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('visualizations/conditional-expectation-identities.html');
const js = read('visualizations/conditional-expectation-identities.js');
const options = id => [...html.match(new RegExp(`<select id="${id}">[\\s\\S]*?</select>`))[0].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)];

test('every element id used by the controller exists exactly once, and controls are labelled', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-zA-Z0-9-]+)'\)/g)].map(m => m[1]));
  for (const id of ['ca', 'cb', 'cc']) { ids.add(id); }
  assert.ok(ids.size > 40, `found ${ids.size}`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
});

test('defaults, selects and options match the controller and engine', () => {
  for (const [k, v] of Object.entries(DEFAULTS)) assert.match(html, new RegExp(`id="${k}" type="range"[^>]*value="${v}"`), k);
  for (const [k, v] of Object.entries(SELECTS)) assert.match(html, new RegExp(`<select id="${k}">[\\s\\S]*?<option value="${v}" selected>`), k);
  const law = options('claw'); assert.deepEqual(law.map(o => o[1]), Object.keys(LAWS)); for (const [, k, label] of law) assert.equal(label, LAWS[k].label);
  const take = options('ctake'); assert.deepEqual(take.map(o => o[1]), Object.keys(TAKE_OUT)); for (const [, k, label] of take) assert.equal(label, TAKE_OUT[k].label);
  assert.deepEqual(options('cg').map(o => o[1]).sort(), TESTS.map(t => t.id).sort());
  assert.deepEqual(Object.keys(LAW_TEXT), Object.keys(LAWS));
});

test('page states: every rule card passes, the contrasts fail, and the MMSE readouts are consistent', () => {
  for (const law of Object.keys(LAWS)) {
    const tol = LAWS[law].tol, I = rulesState(law, { ...{ a: DEFAULTS.ca, b: DEFAULTS.cb, c: DEFAULTS.cc }, take: SELECTS.ctake });
    for (const op of [I.lin.op, I.unb.op, I.ind.op, I.con.op, I.con.opKnown, I.tko.op]) assert.match(opText(op, tol), /^Passes/);
    assert.match(opText(I.tko.wrong, tol), /^Fails/);
    const S = mmseState(law, 'cos', 0.5); assert.ok(Math.abs(S.pert - S.check) < 1e-8 && S.best >= S.M.base - 1e-9, law);
  }
});

test('conventions, sources, the beyond-the-lecture label and scope are stated neutrally', () => {
  assert.match(html, /a CDF is F\(x\) = P\(X &lt; x\) \(left-continuous\)/);
  assert.match(html, /<h3 id="tv-h">Beyond the lecture: the law of total variance<\/h3>/);
  assert.match(html, /<h3 id="tpl-h">The proof template, in words<\/h3>/);
  assert.match(html, /Lecture 17 \(November 4, 2026\), notes pp\. 1–3:/);
  assert.match(html, /<a class="inline-link" href="https:\/\/ocw\.mit\.edu\/courses\/6-436j-[^"]+" rel="noopener noreferrer">/);
  for (const page of ['mmse-orthogonality', 'tower-smoothing', 'gaussian-conditioning', 'conditional-expectation-operator']) assert.match(html, new RegExp(`href="\\./${page}\\.html"`), page);
  assert.doesNotMatch(html, /Property \d|transcript|board photo|audit|recording|verified|confirmed|handwritten|inspected|homework|HW ?\d|recitation|\bexams?\b/i);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
});

test('practice text, solutions and grading agree with the answers', () => {
  for (let s = 1; s < 200; s++) {
    const P = practiceProblem(s), sol = solutionText(P), t = problemText(P);
    assert.ok(!/-\d/.test(t + sol.join('')), t); assert.equal(sol.length, 3);
    assert.ok(sol[0].endsWith(`${fmt(P.answers.lin, 4)}.`) && sol[1].endsWith(`${fmt(P.answers.take, 4)}.`) && sol[2].endsWith(`${fmt(P.answers.mean, 4)}.`));
    assert.deepEqual(grade(P.answers, [P.answers.lin, P.answers.take, P.answers.mean].map(String)), [true, true, true]);
    assert.deepEqual(grade(P.answers, ['', 'x', String(P.answers.mean + 0.01)]), [false, false, false]);
  }
});
