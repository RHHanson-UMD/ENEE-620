import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, ROWS, prob, problemText, solutionText } from '../site/visualizations/tail-bounds.js';
import { PRESETS, practiceProblem } from '../site/visualizations/tail-engine.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('visualizations/tail-bounds.html');
const js = read('visualizations/tail-bounds.js');

test('every element id used by the controller exists exactly once', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-z0-9-]+)'\)/g)].map(m => m[1]));
  for (const id of ['pn', 'pp', 'plam', 'pk', 'pth', 'psig', 'td', 'q', 'c', 's', 'ik', 'ie', 'mp', 'ma', 'mn']) { ids.add(id); ids.add(`${id}-value`); }
  for (const id of ['ans-markov', 'ans-cheb', 'ans-chern']) ids.add(id);
  assert.ok(ids.size > 45, `found ${ids.size}`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
});

test('controls are labelled; slider defaults match the presets', () => {
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
  assert.match(html, new RegExp(`<option value="${DEFAULTS.law}" selected>`));
  const val = id => Number(html.match(new RegExp(`id="${id}" type="range"[^>]*value="([^"]+)"`))[1]);
  assert.equal(val('pn'), PRESETS.binom.n); assert.equal(val('pp'), PRESETS.binom.p); assert.equal(val('plam'), PRESETS.poisson.lambda);
  assert.equal(val('pk'), PRESETS.gamma.k); assert.equal(val('pth'), PRESETS.gamma.theta); assert.equal(val('psig'), PRESETS.gauss.sigma);
  for (const [, law] of html.matchAll(/data-law="([^"]+)"/g)) for (const k of law.split(' ')) assert.ok(PRESETS[k], k);
  assert.equal(ROWS.length, 7);
});

test('probabilities format across many decades', () => {
  assert.equal(prob(0.5), '0.5'); assert.equal(prob(0.012345), '0.01235'); assert.equal(prob(3.2e-9), '3.20 × 10^−9'); assert.equal(prob(0), '0'); assert.equal(prob(null), '—');
});

test('conventions, sources and scope are stated neutrally', () => {
  assert.doesNotMatch(html, /\bthe course\b|instructor|\bin class\b|lecture|\bslides\b|syllabus|course convention/i);
  { const notes = html.match(/<p class="convention-note">[\s\S]*?<\/p>/g) ?? []; assert.equal(notes.length, 1, 'one CDF convention note');
    assert.match(notes[0], /this page uses/i); assert.match(notes[0], /F\(x\) = P\(X &lt; x\)/); assert.match(notes[0], /left-continuous/); }
  assert.match(html, /a CDF is F\(x\) = P\(X &lt; x\), so P\(X ≥ t\) = 1 − F\(t\)/);
  
  assert.match(html, /href="https:\/\/ocw\.mit\.edu\/courses\/6-041sc-probabilistic-systems-analysis-and-applied-probability-fall-2013\/" rel="noopener noreferrer"/);
  assert.match(html, /ψ_X\(s\) = ∞ for every s &gt; 0/);
  assert.doesNotMatch(html, /transcript|board photo|audit|recording|verified|confirmed|handwritten|inspected|homework|\bHW\s*\d|recitation|discussion|\bexams?\b/i);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
});

test('practice problems and solutions render and agree with the answers', () => {
  for (let s = 1; s < 120; s++) {
    const p = practiceProblem(s), text = problemText(p), sol = solutionText(p);
    assert.match(text, /^X ~ .+, and t = [\d.]+\.$/);
    assert.equal(sol.length, 4);
    assert.ok(sol[1].endsWith(`= ${prob(p.answers.markov)}.`)); assert.ok(sol[2].endsWith(`= ${prob(p.answers.chebyshev)}.`));
    assert.ok(sol[3].includes(`= ${prob(p.answers.chernoff)}.`));
  }
});

test('the lesson is linked from the course index', () => {
  assert.match(read('index.html'), /href="\.\/visualizations\/tail-bounds\.html"/);
});
