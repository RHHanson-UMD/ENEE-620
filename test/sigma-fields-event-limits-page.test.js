import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, SELECTS, LIMITS, fieldState, contState, tailBars, problemText, solutionText, grade, fmt } from '../site/visualizations/sigma-fields-event-limits.js';
import { CLASSES, SEQS, practiceProblem } from '../site/visualizations/sigma-engine.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('visualizations/sigma-fields-event-limits.html');
const js = read('visualizations/sigma-fields-event-limits.js');
const options = id => [...html.match(new RegExp(`<select id="${id}">[\\s\\S]*?</select>`))[0].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)];

test('every element id used by the controller exists exactly once, and controls are labelled', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-zA-Z0-9-]+)'\)/g)].map(m => m[1]));
  assert.ok(ids.size > 35, `found ${ids.size}`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
});

test('defaults, selects and options match the controller and engine', () => {
  for (const [k, v] of Object.entries(DEFAULTS)) assert.match(html, new RegExp(`id="${k}" type="range"[^>]*value="${v}"`), k);
  for (const [k, v] of Object.entries(SELECTS)) assert.match(html, new RegExp(`<select id="${k}">[\\s\\S]*?<option value="${v}" selected>`), k);
  for (const [, k, label] of options('fclass')) assert.equal(label, CLASSES[k].label, k);
  for (const [, k, label] of options('lseq')) assert.equal(label, SEQS[k].label, k);
  assert.deepEqual(Object.keys(LIMITS).sort(), Object.keys(SEQS).sort());
  assert.match(html, new RegExp(`id="ftext" autocomplete="off" value="${CLASSES[SELECTS.fclass].text}"`));
});

test('page states: the default class is a σ-field, the strip-chart bars nest, and the envelopes sandwich P(Aₙ)', () => {
  const F = fieldState(CLASSES[SELECTS.fclass].text); assert.ok(F.complement && F.union);
  for (const seq of Object.keys(SEQS)) for (const m of tailBars(seq)) if (m.liminf) assert.ok(m.limsup, seq);
  for (const seq of ['shrink', 'grow', 'wobble']) for (const n of [1, 5, 60]) { const S = contState(seq, n); assert.ok(S.env.PC <= S.P + 1e-15 && S.P <= S.env.PB + 1e-15, `${seq} ${n}`); }
});

test('definitions, sources and scope are stated neutrally', () => {
  assert.match(html, /lim inf Aₙ = ∪ₙ ∩_\{k≥n\} A_k and lim sup Aₙ = ∩ₙ ∪_\{k≥n\} A_k/);
  assert.match(html, /Lecture 2 \(September 2, 2026\), notes pp\. 1–5:/); assert.match(html, /Lecture 3 \(September 9, 2026\), notes pp\. 1–2:/);
  assert.match(html, /<a class="inline-link" href="https:\/\/ocw\.mit\.edu\/courses\/6-436j-[^"]+" rel="noopener noreferrer">/);
  for (const page of ['real-sequences-cauchy', 'convergence-modes']) assert.match(html, new RegExp(`href="\\./${page}\\.html"`), page);
  assert.doesNotMatch(html, /Property \d|transcript|board photo|audit|recording|verified|confirmed|handwritten|inspected|homework|HW ?\d|recitation|\bexams?\b|\(−1\)/i);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
});

test('practice text, solutions and grading agree with the answers', () => {
  for (let s = 1; s < 120; s++) {
    const P = practiceProblem(s), sol = solutionText(P), t = problemText(P);
    assert.ok(!/-\d/.test(t + sol.join('')), t); assert.equal(sol.length, 3);
    assert.ok(sol[0].endsWith(`${fmt(P.answers.P4, 4)}.`) && sol[1].endsWith(`${fmt(P.answers.Plim, 4)}.`) && sol[2].endsWith(`${fmt(P.answers.Punion, 4)}.`));
    assert.deepEqual(grade(P.answers, [P.answers.P4, P.answers.Plim, P.answers.Punion].map(String)), [true, true, true]);
    assert.deepEqual(grade(P.answers, ['', 'x', String(P.answers.Punion + 0.01)]), [false, false, false]);
  }
});
