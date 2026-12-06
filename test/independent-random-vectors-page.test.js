import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, SELECTS, factorState, pairState, problemText, solutionText, grade, fmt } from '../site/visualizations/independent-random-vectors.js';
import { G1, G2, practiceProblem } from '../site/visualizations/indvec-engine.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('visualizations/independent-random-vectors.html');
const js = read('visualizations/independent-random-vectors.js');
const options = id => [...html.match(new RegExp(`<select id="${id}">[\\s\\S]*?</select>`))[0].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)];

test('every element id used by the controller exists exactly once, and controls are labelled', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-zA-Z0-9-]+)'\)/g)].map(m => m[1]));
  for (const id of ['vg1', 'vg2', 'vshare', 'vs', 'vt']) ids.add(id);
  assert.ok(ids.size > 30, `found ${ids.size}`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
});

test('defaults, selects and options match the controller and engine', () => {
  for (const [k, v] of Object.entries(DEFAULTS)) assert.match(html, new RegExp(`id="${k}" type="range"[^>]*value="${v}"`), k);
  for (const [k, v] of Object.entries(SELECTS)) assert.match(html, new RegExp(`<select id="${k}">[\\s\\S]*?<option value="${v}" selected>`), k);
  for (const [id, table] of [['vg1', G1], ['vg2', G2]]) { const o = options(id); assert.deepEqual(o.map(x => x[1]), Object.keys(table)); for (const [, k, label] of o) assert.equal(label.replace('&gt;', '>'), table[k].label, `${id} ${k}`); }
});

test('page states: the default mixture is dependent with a product support; λ = 0 passes; the default ε is pairwise only', () => {
  const D = factorState(SELECTS.vlaw, DEFAULTS.vlam); assert.ok(D.pdfGap > 1e-3 && D.productSupport);
  assert.ok(factorState('discrete', 0).pdfGap < 1e-15); assert.equal(factorState('continuous', 1).productSupport, false);
  const P = pairState(DEFAULTS.veps); assert.ok(Object.values(P.pairs).every(g => g < 1e-15) && P.mutual > 0.01);
});

test('conventions, sources and scope are stated neutrally', () => {
  assert.doesNotMatch(html, /\bthe course\b|instructor|\bin class\b|lecture|\bslides\b|syllabus|course convention/i);
  { const notes = html.match(/<p class="convention-note">[\s\S]*?<\/p>/g) ?? []; assert.equal(notes.length, 1, 'one CDF convention note');
    assert.match(notes[0], /this page uses/i); assert.match(notes[0], /F\(x, y\) = P\(X &lt; x, Y &lt; y\)/); assert.match(notes[0], /left-continuous/); }
  assert.match(html, /a CDF is F\(x\) = P\(X &lt; x\), which is left-continuous, and a joint CDF is F\(x, y\) = P\(X &lt; x, Y &lt; y\)/);
  assert.match(html, /only asks it of each pair\. The original construction here uses three ternary variables/);
  assert.match(html, /<a class="inline-link" href="https:\/\/ocw\.mit\.edu\/courses\/6-436j-[^"]+" rel="noopener noreferrer">/);
  for (const page of ['uncorrelated-dependent', 'characteristic-functions', 'conditional-independence']) assert.match(html, new RegExp(`href="\\./${page}\\.html"`), page);
  assert.doesNotMatch(html, /mod 3|XOR|⊕|Property \d|transcript|board photo|audit|recording|verified|confirmed|handwritten|inspected|homework|HW ?\d|recitation|\bexams?\b/i);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
});

test('practice text, solutions and grading agree with the answers', () => {
  for (let s = 1; s < 200; s++) {
    const P = practiceProblem(s), sol = solutionText(P), t = problemText(P);
    assert.ok(!/-\d/.test(t + sol.join('')), t); assert.equal(sol.length, 3);
    assert.ok(sol[0].endsWith(`${fmt(P.answers.point, 4)}.`) && sol[1].endsWith(`${fmt(P.answers.cdf, 4)}.`) && sol[2].endsWith(`${fmt(P.answers.EXY, 4)}.`));
    assert.deepEqual(grade(P.answers, [P.answers.point, P.answers.cdf, P.answers.EXY].map(String)), [true, true, true]);
    assert.deepEqual(grade(P.answers, ['', 'x', String(P.answers.EXY + 0.01)]), [false, false, false]);
  }
});
