import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, SELECTS, MIX_VIEW, formsState, mixState, cantorState, problemText, solutionText, grade, fmt } from '../site/visualizations/discrete-continuous-laws.js';
import { PMFS, PDFS, practiceProblem } from '../site/visualizations/laws-engine.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('visualizations/discrete-continuous-laws.html');
const js = read('visualizations/discrete-continuous-laws.js');
const options = id => [...html.match(new RegExp(`<select id="${id}">[\\s\\S]*?</select>`))[0].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)];
const unescape = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>');

test('every element id used by the controller exists exactly once, and controls are labelled', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-zA-Z0-9-]+)'\)/g)].map(m => m[1]));
  assert.ok(ids.size > 40, `found ${ids.size}`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
});

test('defaults, selects and options match the controller and engine', () => {
  for (const [k, v] of Object.entries(DEFAULTS)) assert.match(html, new RegExp(`id="${k}" type="range"[^>]*value="${v}"`), k);
  for (const [k, v] of Object.entries(SELECTS)) assert.match(html, new RegExp(`<select id="${k}">[\\s\\S]*?<option value="${v}" selected>`), k);
  for (const [, k, label] of options('fpmf')) assert.equal(label, PMFS[k].label, k);
  for (const id of ['fpdf', 'mpdf']) { assert.deepEqual(options(id).map(o => o[1]), Object.keys(PDFS)); for (const [, k, label] of options(id)) assert.equal(unescape(label), PDFS[k].label, `${id} ${k}`); }
});

test('page states: the probe matches f = F′, the default mixture is recovered, and the Cantor iterate is within 2^{−n}', () => {
  const S = formsState(SELECTS.fpmf, DEFAULTS.flam, SELECTS.fpdf, DEFAULTS.fx); assert.ok(Math.abs(S.slope - S.f) < 1e-8 && S.jump > 0 && Math.abs(S.jump - S.p) < 1e-15);
  const M = mixState(DEFAULTS.malpha, SELECTS.mpdf); assert.ok(Math.abs(M.D.alpha - DEFAULTS.malpha) < 1e-9 && M.err < 1e-9 && M.D.jumps.length === 4);
  assert.ok(MIX_VIEW[0] < -1 && MIX_VIEW[1] > 3.5);
  const C = cantorState(DEFAULTS.cn); assert.ok(C.sup <= 2 ** -DEFAULTS.cn);
});

test('conventions, sources, the Beyond-the-lecture label and scope are stated neutrally', () => {
  assert.match(html, /As in the lectures, F\(x\) = P\(X &lt; x\), left-continuous, with right limit F\(x\+\) = P\(X ≤ x\)/);
  assert.match(html, /<span class="section-label">04 \/ BEYOND THE LECTURE<\/span>/);
  assert.match(html, /Lecture 5 \(September 16, 2026\), notes pp\. 7–10:/); assert.match(html, /Lecture 8 \(September 28, 2026\), notes pp\. 5–6:/);
  assert.match(html, /<a class="inline-link" href="https:\/\/ocw\.mit\.edu\/courses\/6-436j-[^"]+" rel="noopener noreferrer">/);
  for (const page of ['distribution-functions', 'expectation-simple-functions', 'joint-distributions']) assert.match(html, new RegExp(`href="\\./${page}\\.html"`), page);
  assert.doesNotMatch(html, /Property \d|transcript|board photo|audit|recording|verified|confirmed|handwritten|inspected|homework|HW ?\d|recitation|\bexams?\b/i);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
});

test('practice text, solutions and grading agree with the answers', () => {
  for (let s = 1; s < 120; s++) {
    const P = practiceProblem(s), sol = solutionText(P), t = problemText(P);
    assert.ok(!/-\d/.test(t + sol.join('')), t); assert.equal(sol.length, 3);
    assert.ok(sol[0].endsWith(`${fmt(P.answers.F1, 4)}.`) && sol[1].includes(fmt(P.answers.atom, 4)) && sol[2].endsWith(`${fmt(P.answers.closed, 4)}.`));
    assert.deepEqual(grade(P.answers, [P.answers.F1, P.answers.atom, P.answers.closed].map(String)), [true, true, true]);
    assert.deepEqual(grade(P.answers, ['', 'x', String(P.answers.closed + 0.01)]), [false, false, false]);
  }
});
