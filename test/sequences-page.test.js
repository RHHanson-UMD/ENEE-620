import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, SELECTS, epsState, cauchyState, qmState, problemText, solutionText, grade, fmt } from '../site/visualizations/real-sequences-cauchy.js';
import { SEQUENCES, EPS_KEYS, ENVELOPE_KEYS, CAUCHY, inLimsup, inLiminf, setFraction, practiceProblem } from '../site/visualizations/sequences-engine.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('visualizations/real-sequences-cauchy.html');
const js = read('visualizations/real-sequences-cauchy.js');

test('every element id used by the controller exists exactly once', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-zA-Z0-9-]+)'\)/g)].map(m => m[1]));
  for (const id of Object.keys(DEFAULTS)) ids.add(`${id}-value`);
  assert.ok(ids.size > 45, `found ${ids.size}`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
});

test('controls are labelled; defaults and options match the controller and engine', () => {
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
  for (const [k, v] of Object.entries(DEFAULTS)) assert.match(html, new RegExp(`id="${k}" type="range"[^>]*value="${v}"`), k);
  for (const [k, v] of Object.entries(SELECTS)) assert.match(html, new RegExp(`<select id="${k}">[\\s\\S]*?<option value="${v}" selected>`), k);
  const opts = sel => [...html.match(new RegExp(`<select id="${sel}">[\\s\\S]*?</select>`))[0].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)].map(m => [m[1], m[2]]);
  assert.deepEqual(opts('eseq'), EPS_KEYS.map(k => [k, SEQUENCES[k].label]));
  assert.deepEqual(opts('vseq'), ENVELOPE_KEYS.map(k => [k, SEQUENCES[k].label]));
  assert.deepEqual(opts('cseq'), Object.entries(CAUCHY).map(([k, c]) => [k, c.label]));
});

test('readouts and the statements printed on the page match the engine', () => {
  const E = epsState('decay', 0.1); assert.equal(E.N, 901); assert.equal(E.ok, true); assert.equal(epsState('log', 0.1).N, null);
  assert.equal(cauchyState('alt', 0.1, 10).N, 10); assert.equal(cauchyState('harm', 0.1, 10).sup, Infinity);
  assert.equal(qmState(0.75, 20).cauchy, true); assert.equal(qmState(0.5, 20).sup, Infinity);
  // "every even term exceeds 1.5, yet lim sup = 1.5"
  for (let n = 2; n < 2000; n += 2) assert.ok(SEQUENCES.clusters.x(n) > 1.5); assert.equal(SEQUENCES.clusters.limsup, 1.5);
  // "ω = 0.79 is in A_n for about 8% of n … in lim sup, not in lim inf"
  const f = setFraction(0.79); assert.ok(f > 0.075 && f < 0.085, f); assert.ok(inLimsup(0.79) && !inLiminf(0.79)); assert.ok(Math.abs((0.79 - 0.5) / 0.3 - 0.9667) < 1e-3);
  assert.match(html, /lim sup Aₙ = \[0, 0\.8\) and lim inf Aₙ = \[0, 0\.2\]/);
  assert.doesNotMatch(html, /<th scope="row">In distribution<\/th>/);
  assert.match(html, /limited practical use when X is unknown, because the continuity points of F_X are then unknown/);
  assert.match(html, /Even pointwise convergence of Fₙ everywhere can fail to produce a limit law/);
});

test('conventions, sources and scope are stated neutrally', () => {
  assert.match(html, /a CDF is F\(x\) = P\(X &lt; x\), which is left-continuous/);
  const notes = html.match(/<p class="convention-note">[\s\S]*?<\/p>/g) ?? [];
  assert.equal(notes.length, 1, 'exactly one CDF convention note');
  assert.match(notes[0], /Some references write F\(x\) = P\(X ≤ x\)[\s\S]*this page uses[\s\S]*F\(x\) = P\(X &lt; x\), which is left-continuous/);
  
  assert.match(html, /href="https:\/\/ocw\.mit\.edu\/courses\/6-436j-fundamentals-of-probability-fall-2018\/" rel="noopener noreferrer"/);
  for (const page of ['convergence-modes', 'tail-bounds']) assert.match(html, new RegExp(`href="\\./${page}\\.html"`));
  assert.doesNotMatch(html, /transcript|board photo|audit|recording|verified|confirmed|handwritten|inspected|homework|\bHW ?\d|recitation|discussion|\bexams?\b/i);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
});

test('practice text, solutions and grading agree with the answers', () => {
  for (let s = 1; s < 150; s++) {
    const P = practiceProblem(s), sol = solutionText(P);
    assert.ok(problemText(P).includes(`ε = ${P.epsText}`)); assert.equal(sol.length, 3);
    assert.ok(sol[0].endsWith(`N = ${P.answers.N}.`) && sol[1].includes(fmt(P.answers.limsup, 2)) && sol[2].includes(fmt(P.answers.gap, 4)));
    assert.deepEqual(grade(P.answers, [P.answers.N, P.answers.limsup, P.answers.liminf, P.answers.gap].map(String)), [true, true, true, true]);
    assert.deepEqual(grade(P.answers, ['', String(P.answers.liminf), String(P.answers.limsup), 'x']), [false, false, false, false]);
  }
});

test('the lesson is linked from the course index', () => {
  assert.match(read('index.html'), /<a class="demo-btn" href="\.\/visualizations\/real-sequences-cauchy\.html">/);
});
