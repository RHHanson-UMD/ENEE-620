import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, SELECTS, blocksState, problemText, solutionText, grade, fmt } from '../site/visualizations/tower-smoothing.js';
import { SPACES, MAPS, LFUNS, practiceProblem } from '../site/visualizations/tower-engine.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('visualizations/tower-smoothing.html');
const js = read('visualizations/tower-smoothing.js');
const options = id => [...html.match(new RegExp(`<select id="${id}">[\\s\\S]*?</select>`))[0].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)];

test('every element id used by the controller exists exactly once, and controls are labelled', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-zA-Z0-9-]+)'\)/g)].map(m => m[1]));
  for (const id of ['px', 'py', 'pz', 'pphi', 'ptau']) { ids.add(id); ids.add(`${id}-value`); }
  for (const id of ['tspace', 'tseed', 'tsecond', 'torder']) ids.add(id);
  assert.ok(ids.size > 35, `found ${ids.size}`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
});

test('defaults, selects and options match the controller and engine', () => {
  for (const [k, v] of Object.entries(DEFAULTS)) assert.match(html, new RegExp(`id="${k}" type="range"[^>]*value="${v}"`), k);
  for (const [k, v] of Object.entries(SELECTS)) assert.match(html, new RegExp(`<select id="${k}">[\\s\\S]*?<option value="${v}" selected>`), k);
  for (const [id, table, field] of [['tspace', SPACES, null], ['tmap', MAPS, 'label'], ['tl', LFUNS, 'label']]) {
    const o = options(id); assert.deepEqual(o.map(x => x[1]), Object.keys(table), id);
    for (const [, k, label] of o) assert.equal(label, field ? table[k][field] : table[k], `${id} ${k}`);
  }
});

test('page states: stage values, display order and verdict inputs', () => {
  for (const key of Object.keys(SPACES)) {
    const A = blocksState(key, 3, 'coarse', 'yz', 2), B = blocksState(key, 3, 'coarse', 'zy', 2), C = blocksState(key, 3, 'coarse', 'zy', 1);
    A.vals.forEach((v, k) => { assert.ok(Math.abs(v - C.vals[k]) < 1e-12); assert.ok(Math.abs(v - B.vals[k]) < 1e-12); });
    assert.deepEqual(blocksState(key, 3, 'coarse', 'yz', 0).vals, A.S.X);
    const Z = A.T.Z; assert.deepEqual([...A.idx].sort((a, b) => a - b), A.S.X.map((_, k) => k)); for (let i = 1; i < A.idx.length; i++) assert.ok(Z[A.idx[i - 1]] <= Z[A.idx[i]]);
    assert.equal(A.label, 'E[E[X | Y] | l(Y)]'); assert.equal(blocksState(key, 3, 'other', 'zy', 1).label, 'E[X | W]');
  }
});

test('conventions, sources and scope are stated neutrally', () => {
  assert.match(html, /it is F\(x\) = P\(X &lt; x\) \(left-continuous\)/);
  assert.match(html, /<strong>analogy<\/strong>/);
  assert.match(html, /need not be equal/); assert.match(html, /E\[X \| Y = y\] = E\[X \| V = k\(y\)\]/);
  assert.match(html, /E\[l̃\(Z\)X \| Y\] = E\[l̃\(Z\)·E\[X \| Y, Z\] \| Y\]/);
  assert.match(html, /Lecture 17 \(November 4, 2026\), notes p\. 10:/); assert.match(html, /Lecture 18 \(November 9, 2026\), notes pp\. 2–3:/);
  assert.match(html, /<a class="inline-link" href="https:\/\/ocw\.mit\.edu\/courses\/6-436j-[^"]+" rel="noopener noreferrer">/);
  for (const page of ['conditional-expectation-operator', 'mmse-orthogonality']) assert.match(html, new RegExp(`href="\\./${page}\\.html"`));
  assert.doesNotMatch(html, /Property \d|transcript|board photo|audit|recording|verified|confirmed|handwritten|inspected|homework|HW ?\d|recitation|\bexams?\b/i);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
});

test('practice text, solutions and grading agree with the answers', () => {
  for (let s = 1; s < 200; s++) {
    const P = practiceProblem(s), sol = solutionText(P), t = problemText(P);
    assert.ok(!/-\d/.test(t + sol.join('')), t); assert.equal(sol.length, 3);
    assert.ok(sol[0].includes(fmt(P.answers.a1, 4)) && sol[0].includes(fmt(P.answers.a2, 4)) && sol[1].includes(fmt(P.answers.c, 4)) && sol[2].endsWith(`${fmt(P.answers.c, 4)}, the same value.`));
    assert.deepEqual(grade(P.answers, [P.answers.a1, P.answers.a2, P.answers.c].map(String)), [true, true, true]);
    assert.deepEqual(grade(P.answers, ['', 'x', String(P.answers.c + 0.01)]), [false, false, false]);
  }
});
