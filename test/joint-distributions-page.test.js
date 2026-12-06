import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, SELECTS, cdfState, rectState, sameState, DRAWS, problemText, solutionText, grade, fmt } from '../site/visualizations/joint-distributions.js';
import { LAWS, PAIRS, g, practiceProblem } from '../site/visualizations/joint-engine.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('visualizations/joint-distributions.html');
const js = read('visualizations/joint-distributions.js');
const options = id => [...html.match(new RegExp(`<select id="${id}">[\\s\\S]*?</select>`))[0].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)];

test('every element id used by the controller exists exactly once, and controls are labelled', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-zA-Z0-9-]+)'\)/g)].map(m => m[1]));
  for (const id of ['ra1', 'rb1', 'ra2', 'rb2', 'ra1-value', 'rb1-value', 'ra2-value', 'rb2-value']) ids.add(id);
  assert.ok(ids.size > 45, `found ${ids.size}`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
});

test('defaults, selects and options match the controller and engine', () => {
  for (const [k, v] of Object.entries(DEFAULTS)) assert.match(html, new RegExp(`id="${k}" type="range"[^>]*value="${v}"`), k);
  for (const [k, v] of Object.entries(SELECTS)) assert.match(html, new RegExp(`<select id="${k}">[\\s\\S]*?<option value="${v}" selected>`), k);
  for (const [, k, label] of options('jlaw')) { assert.ok(LAWS[k], k); assert.equal(label, LAWS[k].label, k); }
  assert.deepEqual(options('spair').map(o => o[1]), Object.keys(PAIRS));
  for (const [, k] of options('glaw')) assert.ok(LAWS[k]?.kind === 'pdf', k);
});

test('page states: the default point is below its marginal, the default rectangle is positive, the pairs differ', () => {
  const C = cdfState(SELECTS.jlaw, DEFAULTS.ja, DEFAULTS.jt); assert.ok(C.gap > 0.1);
  assert.ok(cdfState(SELECTS.jlaw, DEFAULTS.ja, 2).gap < 1e-5);
  const R = rectState(SELECTS.jlaw, [DEFAULTS.ra1, DEFAULTS.rb1, DEFAULTS.ra2, DEFAULTS.rb2]); assert.ok(R.prob > 0.1 && R.prob < 1);
  for (const pair of Object.keys(PAIRS)) { const S = sameState(pair, DEFAULTS.sc); assert.ok(S.marg < 1e-12 && Math.abs(S.p1 - S.p2) > 0.01, pair); }
  for (const [x, y] of DRAWS) assert.equal(y, g(x));
});

test('conventions, sources and scope are stated neutrally', () => {
  assert.match(html, /F\(a₁, a₂\) = P\(X₁ &lt; a₁, X₂ &lt; a₂\), with strict inequalities, so F is left-continuous in each argument/);
  assert.match(html, /Lecture 8 \(September 28, 2026\), notes pp\. 2–4:/); assert.match(html, /Lecture 9 \(September 30, 2026\), notes pp\. 1–2:/);
  assert.match(html, /<a class="inline-link" href="https:\/\/ocw\.mit\.edu\/courses\/6-436j-[^"]+" rel="noopener noreferrer">/);
  for (const page of ['change-of-variables', 'uncorrelated-dependent']) assert.match(html, new RegExp(`href="\\./${page}\\.html"`), page);
  assert.doesNotMatch(html, /Property \d|transcript|board photo|audit|recording|verified|confirmed|handwritten|inspected|homework|HW ?\d|recitation|\bexams?\b/i);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
});

test('practice text, solutions and grading agree with the answers', () => {
  for (let s = 1; s < 120; s++) {
    const P = practiceProblem(s), sol = solutionText(P), t = problemText(P);
    assert.ok(!/-\d/.test(t + sol.join('')), t); assert.equal(sol.length, 3);
    assert.ok(sol[0].endsWith(`${fmt(P.answers.rect, 4)}.`) && sol[1].endsWith(`${fmt(P.answers.marginal, 4)}.`) && sol[2].endsWith(`${fmt(P.answers.strip, 4)}.`));
    assert.deepEqual(grade(P.answers, [P.answers.rect, P.answers.marginal, P.answers.strip].map(String)), [true, true, true]);
    assert.deepEqual(grade(P.answers, ['', 'x', String(P.answers.strip + 0.01)]), [false, false, false]);
  }
});
