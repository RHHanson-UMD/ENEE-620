import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, SYMBOLS, shapingView, pathView, estimationView, problemText, solutionText, grade, fmt } from '../site/visualizations/filtering-processes.js';
import { INPUTS, FILTERS, DT_FILTERS, practiceProblem, PRACTICE_FIELDS } from '../site/visualizations/filter-engine.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('visualizations/filtering-processes.html');
const js = read('visualizations/filtering-processes.js');
const SVGS = ['specplot', 'pathplot', 'ryplot', 'perplot', 'varplot'];

test('every element id used by the controller exists exactly once', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-z0-9-]+)'\)/g)].map(m => m[1]));
  for (const id of [...Object.keys(DEFAULTS), ...PRACTICE_FIELDS.map(f => f.id)]) ids.add(id);
  for (const [k, v] of Object.entries(DEFAULTS)) if (typeof v === 'number') ids.add(`${k}-value`);
  for (const id of ['o-in', 'o-out', 'o-num', 'o-bn', 't-r0', 't-r0e', 't-r1', 't-r1e', 'e-n', 'e-res', 'e-rv', 'e-inv', ...SVGS]) ids.add(id);
  assert.ok(ids.size > 50, `found ${ids.size}`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
  for (const svg of SVGS) {
    assert.match(html, new RegExp(`<svg id="${svg}"[^>]*role="img"[^>]*><title id="${svg}-t">`), svg);
    assert.match(html, new RegExp(`<div class="fig-scroll" tabindex="0" role="region" aria-label="[^"]+ scrolls sideways"><svg id="${svg}"`), `${svg} scroll region`);
  }
});

test('controls are labelled, and defaults and options match the engine', () => {
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
  for (const [k, v] of Object.entries(DEFAULTS)) {
    if (typeof v === 'string') assert.match(html, new RegExp(`<select id="${k}">[\\s\\S]*?<option value="${v}" selected>`), k);
    else { assert.match(html, new RegExp(`id="${k}" type="range"[^>]*value="${v}"`), k); assert.match(html, new RegExp(`<output id="${k}-value" for="${k}">${v}</output>`), k); }
  }
  for (const [sel, table] of [['inx', INPUTS], ['flt', FILTERS], ['tflt', DT_FILTERS]]) {
    const opts = [...html.match(new RegExp(`<select id="${sel}">[\\s\\S]*?</select>`))[0].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)];
    assert.deepEqual(opts.map(o => o[1]), Object.keys(table), sel);
    for (const [, v, label] of opts) assert.equal(label.replace('&lt;', '<'), table[v].label, `${sel} ${v}`);
  }
  assert.equal((html.match(/data-reset/g) ?? []).length, 3);
  for (const block of html.match(/<div class="controls">[\s\S]*?<\/div>/g)) assert.doesNotMatch(block, /<button/, 'no buttons inside a controls grid');
});

test('readouts: output power, bandwidth, path statistics and averaging', () => {
  const p = { N0h: 0.4, P: 2, a: 6, B: 4 }, f = { fc: 4, f0: 5, W: 2, L: 0.25 };
  const w = shapingView('white', 'rc', p, f);
  assert.equal(fmt(w.X.power), '+∞'); assert.equal(fmt(w.out), fmt(1.6 * Math.PI)); assert.equal(fmt(w.num), fmt(1.6 * Math.PI)); assert.equal(fmt(w.F.BN), fmt(2 * Math.PI));
  assert.match(w.status, /N₀ B_N/);
  assert.match(shapingView('exp', 'bp', p, f).status, /H\(0\) = 0/);
  assert.match(shapingView('band', 'ma', p, f).status, /% of the input power/);
  const m = pathView('ma', 0.7, 4, 0.5, 2000, 4); assert.equal(fmt(m.S.theory[0]), '0.1250'); assert.equal(fmt(m.S.theory[1]), fmt(0.5 * 3 / 16)); assert.match(m.status, /⊥/);
  assert.match(pathView('ar', -0.5, 4, 0.5, 2000, 4).status, /alternating/);
  const e = estimationView(0.9, 0.3, 4, 5); assert.equal(e.B.N, 512); assert.equal(fmt(e.B.resolution), fmt(2 * Math.PI / 512)); assert.match(e.status, /1\/K = 0\.250/);
  assert.match(estimationView(0.9, 0.3, 1, 5).status, /about 1/);
  assert.equal(SYMBOLS.SY, 'S_Y');
});

test('conventions match the power-spectral-density page and are stated once', () => {
  const conv = html.match(/<p class="fineprint" id="conventions">[\s\S]*?<\/p>/)[0];
  const psd = read('visualizations/power-spectral-density.html').match(/<p class="fineprint" id="conventions">[\s\S]*?<\/p>/)[0];
  for (const s of ['S_X(f) = ∫ R_X(τ) e^{−j2πfτ} dτ', 'S_X(e^{jω}) = Σₖ R_X[k] e^{−jωk}', 'Some references use ω in rad/s with a 1/2π in the inverse transform; this page uses f in Hz.', 'white noise is N₀/2 here and N₀ there', 'U ⊥ V means U and V are uncorrelated', 'sinc(x) = sin(πx)/(πx)']) {
    assert.ok(conv.includes(s), s); assert.ok(psd.includes(s), `PSD page: ${s}`);
  }
  assert.match(conv, /h̃\(t\) = h\(−t\)\*/); assert.match(conv, /R_YX\(τ\) = E\[Y\(t\+τ\)X\(t\)\*\]/);
  assert.equal((html.match(/class="fineprint"/g) ?? []).length, 1);
  assert.match(html, /R_Y = h ∗ h̃ ∗ R_X/); assert.match(html, /S_Y\(f\) = H\(f\) H\(f\)\* S_X\(f\) = \|H\(f\)\|² S_X\(f\)/);
  assert.match(html, /B_N = ∫ \|H\(f\)\|² df \/ \(2 max_f \|H\(f\)\|²\)/);
  assert.match(html, /<main class="container lesson" id="main" data-basis="syllabus-open-sources">/);
});

test('sources, refreshers and the previous lesson are linked, and the wording is neutral', () => {
  for (const u of ['https://ocw.mit.edu/courses/6-262-discrete-stochastic-processes-spring-2011/', 'https://ocw.mit.edu/courses/6-432-stochastic-processes-detection-and-estimation-spring-2004/'])
    assert.match(html, new RegExp(`<a class="inline-link" href="${u.replace(/[./]/g, '\\$&')}" rel="noopener noreferrer">`));
  for (const id of ['lti-filtering-random-processes', 'discrete-convolution', 'power-spectral-density']) assert.match(html, new RegExp(`href="https://rhhanson-umd\\.github\\.io/math/${id}/"`), id);
  assert.match(html, /href="\.\/power-spectral-density\.html#ar1"/); assert.match(html, /href="\.\/process-models\.html"/);
  assert.match(html, /B\. Hajek, <em>Random Processes for Engineers<\/em>/);
  assert.doesNotMatch(html, /\.pdf/i);
  assert.doesNotMatch(html, /transcript|board photo|audit|recording|verified|confirmed|handwritten|inspected|homework|\bHW ?\d|recitation|discussion|\bexams?\b|lecture|slides|\bin class\b|the instructor/i);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
});

test('practice text, solutions and grading agree with the answers', () => {
  for (let s = 1; s < 150; s++) {
    const P = practiceProblem(s), sol = solutionText(P), A = P.answers;
    assert.ok(problemText(P).length > 60); assert.equal(sol.length, 4);
    assert.ok(sol[1].includes(fmt(A.bn)) && sol[2].includes(fmt(A.noise)) && sol[3].includes(fmt(A.ry0)), `seed ${s}`);
    assert.deepEqual(grade(A, [A.h2, A.bn, A.noise, A.ry0].map(String)), [true, true, true, true]);
  }
});

test('the lesson is linked from the course index and from the power-spectral-density page', () => {
  assert.match(read('index.html'), /<a class="demo-btn" href="\.\/visualizations\/filtering-processes\.html">/);
  assert.match(read('visualizations/power-spectral-density.html'), /<a class="inline-link" href="\.\/filtering-processes\.html">the later lesson on filtering<\/a>/);
});
