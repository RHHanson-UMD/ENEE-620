import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, SELECTS, T_RANGE, recipeState, hAt, condProbState, versionState, vectorState, problemText, solutionText, grade, fmt } from '../site/visualizations/conditional-expectation-operator.js';
import { MODELS, VERSIONS, practiceProblem } from '../site/visualizations/condexp-engine.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('visualizations/conditional-expectation-operator.html');
const js = read('visualizations/conditional-expectation-operator.js');

test('every element id used by the controller exists exactly once, and controls are labelled', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-zA-Z0-9-]+)'\)/g)].map(m => m[1]));
  assert.ok(ids.size > 30, `found ${ids.size}`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
});

test('defaults, selects and options match the controller and engine', () => {
  for (const [k, v] of Object.entries(DEFAULTS)) assert.match(html, new RegExp(`id="${k}" type="range"[^>]*value="${v}"`), k);
  for (const [k, v] of Object.entries(SELECTS)) assert.match(html, new RegExp(`<select id="${k}">[\\s\\S]*?<option value="${v}" selected>`), k);
  const models = [...html.match(/<select id="cmodel">[\s\S]*?<\/select>/)[0].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)];
  assert.deepEqual(models.map(o => o[1]), Object.keys(MODELS)); for (const [, k, label] of models) assert.equal(label, MODELS[k].label, k);
  const vers = [...html.match(/<select id="vver">[\s\S]*?<\/select>/)[0].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)];
  assert.deepEqual(vers.map(o => o[1]), Object.keys(VERSIONS)); for (const [, k, label] of vers) assert.equal(label.replace('&gt;', '>'), VERSIONS[k], k);
});

test('the section-02 threshold range resets per joint law and keeps the curve informative', () => {
  assert.deepEqual(Object.keys(T_RANGE), Object.keys(MODELS));
  const T = T_RANGE.table; assert.match(html, new RegExp(`id="pt" type="range" min="${T.min}" max="${T.max}" step="${T.step}" value="${T.start}"`));
  for (const key of Object.keys(MODELS)) { const P = condProbState(key, T_RANGE[key].start, recipeState(key, 620).xs); assert.ok(P.hi - P.lo > 0.1 && P.avg > 0.05 && P.avg < 0.95, key); }
});

test('page states: the recipe, conditional probability, versions and the vector case agree with the engine', () => {
  for (const key of Object.keys(MODELS)) {
    const S = recipeState(key, 620); assert.ok(Math.abs(S.mh - MODELS[key].EX) < 0.03 && S.worst < 0.1, key);
    const P = condProbState(key, 0.5, S.xs); assert.ok(Math.abs(P.avg - P.emp) < 0.03, key);
    assert.equal(versionState(key, 'null', S.xs).hits, 0); assert.ok(versionState(key, 'positive', S.xs).hits > 0);
  }
  assert.equal(hAt('table', 0.5), null); assert.equal(hAt('table', 1), 1.5); assert.equal(hAt('wave', 1.5), null);
  const V = vectorState(0.4); for (const m of [...V.mA, ...V.mB]) assert.ok(Math.abs(m - 0.4) < 0.1);
});

test('conventions, sources and scope are stated neutrally', () => {
  assert.match(html, /a CDF is F\(x\) = P\(X &lt; x\), which is left-continuous/);
  assert.equal((html.match(/<p class="convention-note">/g) ?? []).length, 1);
  assert.match(html, /E\[g\(Y\)·E\[X \| Y\]\] = E\[g\(Y\)·X\] for every Borel g/);
  
  assert.match(html, /<a class="inline-link" href="https:\/\/ocw\.mit\.edu\/courses\/6-436j-[^"]+" rel="noopener noreferrer">/);
  for (const slug of ['conditional-probability', 'expectation']) assert.match(html, new RegExp(`href="https://rhhanson-umd\\.github\\.io/math/${slug}/"`));
  for (const page of ['conditioning-limits', 'mmse-orthogonality', 'gaussian-conditioning']) assert.match(html, new RegExp(`href="\\./${page}\\.html"`));
  assert.doesNotMatch(html, /transcript|board photo|audit|recording|verified|confirmed|handwritten|inspected|homework|HW ?\d|recitation|\bexams?\b/i);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
});

test('practice text, solutions and grading agree with the answers', () => {
  for (let s = 1; s < 200; s++) {
    const P = practiceProblem(s), sol = solutionText(P), t = problemText(P);
    assert.ok(!/-\d/.test(t + sol.join('')), t); assert.equal(sol.length, 3);
    assert.ok(sol[0].includes(fmt(P.answers.h0, 4)) && sol[1].includes(fmt(P.answers.h1, 4)) && sol[2].includes(fmt(P.answers.p, 4)));
    assert.deepEqual(grade(P.answers, [P.answers.h0, P.answers.h1, P.answers.p].map(String)), [true, true, true]);
    assert.deepEqual(grade(P.answers, ['', 'x', String(P.answers.p + 0.01)]), [false, false, false]);
  }
});
