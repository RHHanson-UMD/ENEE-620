import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, SIZES, weakView, cltView, failView, fmt, problemText, solutionText, grade } from '../site/visualizations/limit-theorems.js';
import { LAWS, CLT_LAWS, PRACTICE_FIELDS, practiceProblem, answerKey } from '../site/visualizations/limit-theorems-engine.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('visualizations/limit-theorems.html');
const js = read('visualizations/limit-theorems.js');
const text = s => s.replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ');

test('every element id used by the controller exists exactly once', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-z0-9-]+)'\)/g)].map(m => m[1]));
  for (const id of ['weps-value', 'wn-value', 'wseed-value', 'cx-value', 'cseed-value', ...PRACTICE_FIELDS.map(f => f.id)]) ids.add(id);
  assert.ok(ids.size > 35, `found ${ids.size}`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
});

test('controls are labelled, and defaults and options match the engine', () => {
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
  for (const [k, v] of Object.entries(DEFAULTS)) {
    if (typeof v === 'string') assert.match(html, new RegExp(`<select id="${k}">[\\s\\S]*?<option value="${v}" selected>`), k);
    else assert.match(html, new RegExp(`id="${k}" type="range"[^>]*value="${v}"`), k);
  }
  for (const [sel, keys] of [['wlaw', Object.keys(LAWS)], ['flaw', Object.keys(LAWS)], ['claw', CLT_LAWS]]) {
    const opts = [...html.match(new RegExp(`<select id="${sel}">[\\s\\S]*?</select>`))[0].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)];
    assert.deepEqual(opts.map(o => o[1]), keys, sel);
    for (const [, v, label] of opts) assert.equal(label, LAWS[v].label, `${sel} ${v}`);
  }
  // sizes stated on the page match the simulation
  const t = text(html);
  for (const s of [`${SIZES.paths} independent paths`, `X̄_${SIZES.steps}`, `${SIZES.shown} of the ${SIZES.paths} paths`, `${SIZES.reps} independent copies`, `across ${SIZES.spreadPaths} paths`]) assert.ok(t.includes(s), s);
  // reset buttons sit in an actions row, never inside a controls grid
  for (const block of html.match(/<div class="controls">[\s\S]*?<\/div><div class="actions">/g)) assert.doesNotMatch(block.replace(/<\/div><div class="actions">$/, ''), /data-reset/);
  assert.equal((html.match(/data-reset/g) ?? []).length, 3);
});

test('readouts: Chebyshev, the Cauchy case, exact CDF values and the hypothesis verdicts', () => {
  const W = weakView('exponential', 0.25, 400, 1);
  assert.equal(fmt(W.cheb), '0.0400'); assert.match(W.status, /^Chebyshev holds/);
  assert.match(weakView('cauchy', 0.15, 100, 1).status, new RegExp(fmt(1 - (2 / Math.PI) * Math.atan(0.15))));
  assert.match(weakView('pareto', 0.15, 100, 1).status, /σ² = ∞, so Chebyshev gives no bound/);
  const C = cltView('bernoulli', 30, 0.5, 1); assert.match(C.status, /lattice/); assert.ok(C.exact > 0.7 && C.exact < 0.8);
  assert.match(cltView('uniform', 10, 0, 1).status, /4000 draws/);
  const F = failView('cauchy'); assert.equal(F.verdicts.weak, 'fails: E|X| = ∞'); assert.equal(F.verdicts.clt, 'fails: no mean, σ² = ∞'); assert.match(F.status, /same standard Cauchy law for every n/);
  const P = failView('pareto'); assert.equal(P.verdicts.strong, 'holds: E|X| < ∞'); assert.equal(P.verdicts.clt, 'fails: σ² = ∞');
  assert.equal(failView('uniform').verdicts.clt, 'holds: σ² < ∞');
});

test('conventions: left-continuous CDF, continuity points, arrow labels and the ≥ form of convergence in probability', () => {
  const note = text(html.match(/<p class="convention-note">[\s\S]*?<\/p>/)[0]);
  assert.match(note, /F\(x\) = P\(X < x\), which is left-continuous/); assert.match(note, /only at the continuity points x of F_X/);
  const conv = text(html.match(/<p class="fineprint"><strong>Conventions[\s\S]*?<\/p>/)[0]);
  assert.match(conv, /Arrows are labelled a\.s\., P, q\.m\. and D/); assert.match(conv, /X_n → X \(q\.m\.\), in quadratic mean, means E\|X_n − X\|² → 0/); assert.match(conv, /P\(\|X_n − X\| ≥ ε\) → 0 for every ε > 0/);
  const t = text(html);
  assert.match(t, /\(S_n − nμ\)\/\(σ√n\) → N\(0, 1\) \(D\)|Z_n → N\(0, 1\) \(D\)/); assert.match(t, /variance 0 < σ² < ∞/);
  assert.match(t, /E\|X₁\| < ∞, then X̄_n → μ \(a\.s\.\)/); assert.match(t, /Lévy's continuity theorem, named here and not proved/);
  assert.match(html, /<main class="container lesson" id="main" data-basis="syllabus-open-sources">/);
});

test('sources, related lessons and scope are stated neutrally', () => {
  for (const page of ['convergence-modes', 'tail-bounds', 'characteristic-functions']) assert.match(html, new RegExp(`href="\\./${page}\\.html"`), page);
  assert.match(html, /href="https:\/\/ocw\.mit\.edu\/courses\/6-436j-fundamentals-of-probability-fall-2018\/" rel="noopener noreferrer"/);
  assert.match(html, /Further reading: <a class="inline-link" href="https:\/\/stats\.libretexts\.org\/Bookshelves\/Probability_Theory\/Introductory_Probability_\(Grinstead_and_Snell\)" rel="noopener noreferrer">C\. M\. Grinstead and J\. L\. Snell/);
  for (const m of ['laws-of-large-numbers-clt', 'convergence-of-random-variables']) assert.match(html, new RegExp(`href="https://rhhanson-umd\\.github\\.io/math/${m}/"`));
  assert.doesNotMatch(html + js, /transcript|board photo|audit|recording|verified|confirmed|handwritten|inspected|homework|\bHW ?\d|recitation|discussion|\bexams?\b|lecture|slides|instructor/i);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
  for (const id of ['wpaths', 'wfrac', 'cplot', 'fplot']) assert.match(html, new RegExp(`<svg id="${id}"[^>]*role="img" aria-labelledby="${id}-t"><title id="${id}-t">`), id);
});

test('practice text, solutions and grading agree with the answers', () => {
  for (let s = 1; s < 150; s++) {
    const P = practiceProblem(s), sol = solutionText(P);
    assert.ok(problemText(P).length > 40); assert.equal(sol.length, 4);
    assert.ok(sol[1].includes(fmt(P.answers.cheb)) && sol[2].includes(fmt(P.answers.normal)) && sol[3].includes(String(P.answers.nmin)));
    assert.deepEqual(grade(P.answers, answerKey(P)), [true, true, true]);
  }
  for (const f of PRACTICE_FIELDS) assert.match(html, new RegExp(`<label for="${f.id}" class="select-label">${f.label}<input id="${f.id}"`));
  assert.match(text(html), /Probabilities within 0\.001 count; n must be exact\./);
});

test('the lesson is linked from the course index', () => {
  assert.match(read('index.html'), /<a class="demo-btn" href="\.\/visualizations\/limit-theorems\.html">/);
});
