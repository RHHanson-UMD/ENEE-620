import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, problemText, solutionText, grade, fmt, cfmt, momentReadout } from '../site/visualizations/characteristic-functions.js';
import { LAWS, PAIRS, law, practiceProblem } from '../site/visualizations/cf-engine.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('visualizations/characteristic-functions.html');
const js = read('visualizations/characteristic-functions.js');

test('every element id used by the controller exists exactly once', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-z0-9-]+)'\)/g)].map(m => m[1]));
  for (const id of ['plam-value', 'pbeta-value', 'pn-value', 'pp-value', 'pgam-value', 'u-value', 'sang-value', 'slen-value', 'sb-value', 'ans-mean', 'ans-var', 'ans-mod']) ids.add(id);
  assert.ok(ids.size > 45, `found ${ids.size}`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
});

test('controls are labelled, and the defaults and options match the engine', () => {
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
  for (const [k, v] of Object.entries(DEFAULTS)) {
    if (typeof v === 'string') assert.match(html, new RegExp(`<select id="${k}">[\\s\\S]*?<option value="${v}" selected>`), k);
    else assert.match(html, new RegExp(`id="${k}" type="(?:range|number)"[^>]*value="${v}"`), k);
  }
  for (const sel of ['law', 'sumx', 'sumy']) for (const [, v] of html.match(new RegExp(`<select id="${sel}">[\\s\\S]*?</select>`))[0].matchAll(/value="([^"]+)"/g)) assert.ok(LAWS[v], `${sel}: ${v}`);
  for (const [, v] of html.match(/<select id="pair">[\s\S]*?<\/select>/)[0].matchAll(/value="([^"]+)"/g)) assert.ok(PAIRS[v], v);
  // the section-01 slider defaults are the engine's default parameters
  assert.equal(DEFAULTS.plam, LAWS.exponential.params.lambda); assert.equal(DEFAULTS.pbeta, LAWS.laplace.params.beta);
  assert.equal(DEFAULTS.pn, LAWS.binomial.params.n); assert.equal(DEFAULTS.pp, LAWS.binomial.params.p); assert.equal(DEFAULTS.pgam, LAWS.cauchy.params.gamma);
});

test('number formatting and the Cauchy kink readout', () => {
  assert.equal(fmt(-0.25, 2), '−0.25'); assert.equal(fmt(Infinity), '∞'); assert.equal(fmt(NaN), '—');
  assert.equal(cfmt([0.5, -0.25], 2), '0.50 − 0.25i'); assert.equal(cfmt([1, 0]), '1.000');
  assert.equal(momentReadout(law('cauchy'), 1e-3).kink, true);
  for (const k of ['exponential', 'laplace', 'uniform', 'binomial']) assert.equal(momentReadout(law(k), 1e-3).kink, false, k);
});

test('conventions, sources and scope are stated neutrally', () => {
  assert.match(html, /φ_X\(u\) = E\[e\^\{iuX\}\], with the plus sign in the exponent/);
  assert.match(html, /f_X\(x\) = \(2π\)\^\{−n\} ∫ e\^\{−iuᵀx\} φ_X\(u\) du/);
  assert.match(html, /<li><strong>Lecture 12 \(October 19, 2026\), notes pp\. 5–9:<\/strong>/);
  assert.match(html, /<li><strong>Lecture 13 \(October 21, 2026\), notes pp\. 1–4:<\/strong>/);
  assert.match(html, /href="https:\/\/ocw\.mit\.edu\/courses\/6-436j-fundamentals-of-probability-fall-2018\/" rel="noopener noreferrer"/);
  for (const page of ['covariance-eigenbasis', 'gaussian-conditioning', 'uncorrelated-dependent']) assert.match(html, new RegExp(`href="\\./${page}\\.html"`), page);
  assert.doesNotMatch(html, /transcript|board photo|audit|recording|verified|confirmed|handwritten|inspected|homework|\bHW ?\d|recitation|discussion|\bexams?\b/i);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
});

test('practice text, solutions and grading agree with the answers', () => {
  for (let s = 1; s < 150; s++) {
    const P = practiceProblem(s), t = problemText(P), sol = solutionText(P);
    assert.ok(t.includes(`v₀ = ${P.v0}`), t); assert.equal(sol.length, 3);
    assert.ok(sol[2].endsWith(`${fmt(P.answers.modulus, 4)}.`), sol[2]);
    assert.deepEqual(grade(P.answers, [P.answers.mean, P.answers.variance, P.answers.modulus].map(String)), [true, true, true]);
    assert.deepEqual(grade(P.answers, ['', 'x', String(P.answers.modulus * 1.02 + 0.01)]), [false, false, false]);
  }
});

test('the lesson is linked from the course index', () => {
  assert.match(read('index.html'), /<a class="demo-btn" href="\.\/visualizations\/characteristic-functions\.html">/);
});
