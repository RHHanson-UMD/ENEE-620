import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, sliceState, fddState, walkState, problemText, solutionText, grade, fmt } from '../site/visualizations/process-models.js';
import { PROCESSES, STEPS, ALWAYS, family, practiceProblem } from '../site/visualizations/process-engine.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('visualizations/process-models.html');
const js = read('visualizations/process-models.js');

test('every element id used by the controller exists exactly once', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-zA-Z0-9-]+)'\)/g)].map(m => m[1]));
  for (const id of ['pw-value', 'pt-value', 'fk-value', 'fa1-value', 'fa2-value', 'fa3-value', 'wn-value', 'aN-value']) ids.add(id);
  assert.ok(ids.size > 40, `found ${ids.size}`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
});

test('controls are labelled, and defaults and options match the engine', () => {
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
  for (const [k, v] of Object.entries(DEFAULTS)) {
    if (typeof v === 'string') assert.match(html, new RegExp(`<select id="${k}">[\\s\\S]*?<option value="${v}" selected>`), k);
    else assert.match(html, new RegExp(`id="${k}" type="(?:range|number)"[^>]*value="${v}"`), k);
  }
  for (const [sel, table] of [['proc', PROCESSES], ['wstep', STEPS], ['aset', ALWAYS]]) {
    const opts = [...html.match(new RegExp(`<select id="${sel}">[\\s\\S]*?</select>`))[0].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)];
    assert.deepEqual(opts.map(o => o[1]), Object.keys(table), sel);
    for (const [, v, label] of opts) assert.equal(label, table[v].label, `${sel} ${v}`);
  }
});

test('readouts: slices, consistency, walk covariance', () => {
  const S = sliceState('ar1', 1, 3, 20); assert.equal(S.value, family('ar1', 1, 3)[2][19]); assert.ok(Math.abs(S.frac - 0.5) < 0.06);
  const D = fddState('ar1', [0.5, 0.2], family('ar1', 77, 20000, 3)); assert.ok(Math.abs(D.Fk - D.Fk1) < 1e-5 && Math.abs(D.Fk - D.mc) < 0.015, JSON.stringify(D)); // 20 000 paths: standard error ≈ 0.0035
  const W = walkState('coin', 5); assert.ok(W.err < 0.15, W.err); assert.equal(W.exact[2][4], 3);
});

test('conventions, sources and scope are stated neutrally', () => {
  assert.match(html, /a CDF is F\(x\) = P\(X &lt; x\), which is left-continuous/);
  const notes = html.match(/<p class="convention-note">[\s\S]*?<\/p>/g) ?? [];
  assert.equal(notes.length, 1, 'exactly one CDF convention note');
  assert.match(notes[0], /Some references write F\(x\) = P\(X ≤ x\)[\s\S]*this page uses[\s\S]*F\(x\) = P\(X &lt; x\), which is left-continuous/);
  assert.match(html, /F⁽ᵏ⁾\(a₁, …, a_k\) = lim_\{b→∞\} F⁽ᵏ⁺¹⁾\(a₁, …, a_k, b\)/);
  assert.match(html, /href="https:\/\/ocw\.mit\.edu\/courses\/6-262-discrete-stochastic-processes-spring-2011\/" rel="noopener noreferrer"/);
  for (const page of ['convergence-modes', 'covariance-eigenbasis']) assert.match(html, new RegExp(`href="\\./${page}\\.html"`));
  assert.doesNotMatch(html, /transcript|board photo|audit|recording|verified|confirmed|handwritten|inspected|homework|\bHW ?\d|recitation|discussion|\bexams?\b/i);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
});

test('practice text, solutions and grading agree with the answers', () => {
  for (let s = 1; s < 150; s++) {
    const P = practiceProblem(s), sol = solutionText(P);
    assert.ok(problemText(P).includes(`X_${P.i}`)); assert.equal(sol.length, 3);
    assert.ok(sol[0].includes(fmt(P.answers.cov)) && sol[1].includes(fmt(P.answers.varn)) && sol[2].includes(fmt(P.answers.allpos)));
    assert.deepEqual(grade(P.answers, [P.answers.cov, P.answers.varn, P.answers.allpos].map(String)), [true, true, true]);
    assert.deepEqual(grade(P.answers, ['', 'x', String(P.answers.allpos + 0.01)]), [false, false, false]);
  }
});

test('the lesson is linked from the course index', () => {
  assert.match(read('index.html'), /<a class="demo-btn" href="\.\/visualizations\/process-models\.html">/);
});
