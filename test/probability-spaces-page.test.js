import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, SELECTS, WIDS, TEXTS, finiteState, vennState, problemText, solutionText, grade, fmt } from '../site/visualizations/probability-spaces.js';
import { SPIN, COUNT_EVENTS, SQUARE_EVENTS, normalize, practiceProblem } from '../site/visualizations/space-engine.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('visualizations/probability-spaces.html');
const js = read('visualizations/probability-spaces.js');
const options = id => [...html.match(new RegExp(`<select id="${id}">[\\s\\S]*?</select>`))[0].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)];
const unescape = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>');

test('every element id used by the controller exists exactly once, and controls are labelled', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-zA-Z0-9-]+)'\)/g)].map(m => m[1]).concat(WIDS));
  assert.ok(ids.size > 40, `found ${ids.size}`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
});

test('defaults, selects, weights and options match the controller and engine', () => {
  for (const [k, v] of Object.entries(DEFAULTS)) assert.match(html, new RegExp(`id="${k}" type="range"[^>]*value="${v}"`), k);
  for (const [k, v] of Object.entries(SELECTS)) assert.match(html, new RegExp(`<select id="${k}">[\\s\\S]*?<option value="${v}" selected>`), k);
  for (const [k, v] of Object.entries(TEXTS)) assert.match(html, new RegExp(`id="${k}" autocomplete="off" value="${v}"`), k);
  const w = WIDS.map(id => Number(html.match(new RegExp(`id="${id}"[^>]*value="([^"]+)"`))[1]));
  normalize(w).forEach((p, i) => assert.ok(Math.abs(p - SPIN[i]) < 1e-12, `w-${i + 1}`));
  for (const [, k, label] of options('cev')) assert.equal(unescape(label), COUNT_EVENTS[k].label, k);
  for (const [, k, label] of options('uev')) assert.equal(unescape(label), SQUARE_EVENTS[k].label, k);
});

test('default states satisfy the axioms and every identity', () => {
  const F = finiteState(SPIN, TEXTS.sev); assert.ok(F.ax.P1 && Math.abs(F.ax.P2 - 1) < 1e-15 && F.ax.addGap < 1e-15); assert.ok(Math.abs(F.PE - 0.53) < 1e-12);
  const V = vennState(SPIN, TEXTS.va, TEXTS.vb, TEXTS.vc).Q;
  for (const k of ['complement', 'ie2', 'ie3']) assert.ok(Math.abs(V[k].lhs - V[k].rhs) < 1e-15, k);
  assert.ok(V.unionBound.lhs <= V.unionBound.rhs); assert.ok(vennState(SPIN, 'x', '1', '2').bad);
});

test('definitions, sources and scope are stated neutrally', () => {
  assert.match(html, /\(P1\) P\(E\) ≥ 0 for every event E\. \(P2\) P\(Ω\) = 1\. \(P3\)/);
  assert.match(html, /<a class="inline-link" href="https:\/\/ocw\.mit\.edu\/courses\/6-436j-[^"]+" rel="noopener noreferrer">/);
  assert.match(html, /href="\.\/sigma-fields-event-limits\.html"/); assert.match(html, /href="https:\/\/rhhanson-umd\.github\.io\/math\/conditional-probability\/"/);
  assert.doesNotMatch(html, /Property \d|transcript|board photo|audit|recording|verified|confirmed|handwritten|inspected|homework|HW ?\d|recitation|\bexams?\b|\bdie\b|dice|coin|heads|tails|dart|disk|disc/i);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
});

test('practice text, solutions and grading agree with the answers', () => {
  for (let s = 1; s < 120; s++) {
    const P = practiceProblem(s), sol = solutionText(P), t = problemText(P);
    assert.ok(!/-\d/.test(t + sol.join('')), t); assert.equal(sol.length, 3);
    assert.ok(sol[0].endsWith(`${fmt(P.answers.union, 4)}.`) && sol[1].endsWith(`${fmt(P.answers.AcB, 4)}.`) && sol[2].endsWith(`${fmt(P.answers.inter, 4)}.`));
    assert.deepEqual(grade(P.answers, [P.answers.union, P.answers.AcB, P.answers.inter].map(String)), [true, true, true]);
    assert.deepEqual(grade(P.answers, ['', 'x', String(P.answers.inter + 0.01)]), [false, false, false]);
  }
});

test('a mixture law: countably many atoms that do not exhaust P', () => {
  // ¼·δ₀ + ¾·Uniform(0, 1), written out directly
  const atoms = new Map([[0, 0.25]]), continuousWeight = 0.75;
  const P = (a, b, openLeft) => {            // P of the interval from a to b (b exclusive), left end open if openLeft
    let s = 0;
    for (const [x, m] of atoms) if ((openLeft ? x > a : x >= a) && x < b) s += m;
    const lo = Math.max(a, 0), hi = Math.min(b, 1);
    return s + continuousWeight * Math.max(0, hi - lo);
  };
  const atomSum = [...atoms.values()].reduce((u, v) => u + v, 0);
  assert.equal(atomSum, 0.25); assert.ok(atomSum < 1);
  assert.equal(P(0, 1, true), 0.75);          // P((0, 1)) = ¾
  assert.equal(P(0, 1, false), 1);            // P([0, 1)) = 1
  // the fully discrete example: masses c/k² with c = 6/π² sum to 1
  let s = 0; for (let k = 1; k <= 2e6; k++) s += 6 / (Math.PI ** 2 * k * k);
  assert.ok(Math.abs(s - 1) < 1e-6);
  const text = html.replace(/<[^>]+>/g, '');
  assert.match(text, /P = ¼·δ₀ \+ ¾·Uniform\(0, 1\)/);
  assert.match(text, /P\(\{0\}\) = ¼/); assert.match(text, /P\(\(0, 1\)\) = ¾/);
  assert.match(text, /exactly when the positive masses add up to 1/);
});
