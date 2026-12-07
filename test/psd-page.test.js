import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, SYMBOLS, spectrumView, arView, bandView, problemText, solutionText, grade, fmt } from '../site/visualizations/power-spectral-density.js';
import { FAMILIES, BAND_PRESETS, practiceProblem, model, ar1 } from '../site/visualizations/psd-engine.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('visualizations/power-spectral-density.html');
const js = read('visualizations/power-spectral-density.js');

test('every element id used by the controller exists exactly once', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-z0-9-]+)'\)/g)].map(m => m[1]));
  for (const id of [...Object.keys(DEFAULTS), 'ans-power', 'ans-s', 'ans-band']) ids.add(id);
  for (const id of ['pP', 'pa', 'pf0', 'pT', 'pB', 'ara', 'ars', 'ark', 'arseed', 'bf1', 'bf2']) ids.add(`${id}-value`);
  assert.ok(ids.size > 40, `found ${ids.size}`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
  for (const svg of ['rplot', 'splot', 'arplot', 'bandplot']) assert.match(html, new RegExp(`<svg id="${svg}"[^>]*role="img"[^>]*><title id="${svg}-t">`), svg);
});

test('controls are labelled, and defaults and options match the engine', () => {
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
  for (const [k, v] of Object.entries(DEFAULTS)) {
    if (typeof v === 'string') assert.match(html, new RegExp(`<select id="${k}">[\\s\\S]*?<option value="${v}" selected>`), k);
    else { assert.match(html, new RegExp(`id="${k}" type="range"[^>]*value="${v}"`), k); assert.match(html, new RegExp(`<output id="${k}-value" for="${k}">${v}</output>`), k); }
  }
  for (const [sel, table] of [['fam', FAMILIES], ['bfam', BAND_PRESETS]]) {
    const opts = [...html.match(new RegExp(`<select id="${sel}">[\\s\\S]*?</select>`))[0].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)];
    assert.deepEqual(opts.map(o => o[1]), Object.keys(table), sel);
    for (const [, v, label] of opts) assert.equal(label, table[v].label, `${sel} ${v}`);
  }
  assert.equal((html.match(/data-reset/g) ?? []).length, 3);
  for (const block of html.match(/<div class="controls">[\s\S]*?<\/div>/g)) assert.doesNotMatch(block, /<button/, 'no buttons inside a controls grid');
});

test('readouts: power equals the area, integrability, lines, AR(1) values and band shares', () => {
  const e = spectrumView('exp', { P: 2, a: 3, f0: 2, T: 1, B: 2 });
  assert.equal(fmt(e.M.power), '2.0000'); assert.equal(fmt(e.num), '2.0000'); assert.equal(e.s0, fmt(4 / 3)); assert.equal(e.l1, 'yes');
  const b = spectrumView('band', { P: 2, a: 3, f0: 2, T: 1, B: 2 }); assert.equal(b.l1, 'no'); assert.match(b.status, /sufficient, not necessary/); assert.match(b.status, /0\.5000 per Hz/);
  const s = spectrumView('sine', { P: 2, a: 3, f0: 2, T: 1, B: 2 }); assert.equal(s.intLabel, 'Sum of line weights'); assert.match(s.status, /no PSD function/); assert.match(s.status, /a\.s\./); assert.match(s.s0, /lines only/);
  assert.match(spectrumView('sine', { P: 2, a: 3, f0: 0, T: 1, B: 2 }).s0, /^line of weight 2\.0000/);
  assert.match(spectrumView('tri', { P: 2, a: 3, f0: 2, T: 1, B: 2 }).status, /never goes below/);
  const A = arView(0.8, 0.6, 64, 16, 9); assert.equal(fmt(A.A.R0), fmt(0.6 / 0.36)); assert.equal(fmt(A.S0), fmt(0.6 / 0.04)); assert.match(A.status, /K = 16/);
  assert.match(arView(0.8, 0.6, 64, 1, 9).status, /K = 1/);
  const w = bandView('band', 1, 3); assert.equal(fmt(w.exact), '1.0000'); assert.match(w.status, /50\.0%/);
  assert.match(bandView('sine', 1, 3).status, /all of the power/); assert.match(bandView('sine', 3, 9).status, /no power at all/);
  assert.match(bandView('exp', 3, 1).status, /f₁ > f₂/); assert.match(bandView('exp', 2, 2).status, /empty band/);
  assert.equal(SYMBOLS.S, 'S_X');
});

test('conventions are stated once, with the transform pair, the neutral line and the two-sided rule', () => {
  const conv = html.match(/<p class="fineprint" id="conventions">[\s\S]*?<\/p>/)[0];
  assert.match(conv, /S_X\(f\) = ∫ R_X\(τ\) e\^\{−j2πfτ\} dτ/); assert.match(conv, /R_X\(0\) = ∫ S_X\(f\) df/);
  assert.match(conv, /\(1\/2π\) ∫_\{−π\}\^\{π\} S_X\(e\^\{jω\}\) e\^\{jωk\} dω/);
  assert.match(conv, /Some references use ω in rad\/s with a 1\/2π in the inverse transform; this page uses f in Hz\./);
  assert.match(conv, /white noise is N₀\/2 here and N₀ there/); assert.match(conv, /U ⊥ V/); assert.match(conv, /a\.s\. \(almost surely\) means with probability 1/);
  assert.equal((html.match(/class="fineprint"/g) ?? []).length, 1);
  assert.match(html, /<strong>Wiener–Khinchin theorem\.<\/strong> Let X be WSS with R_X continuous[\s\S]*?∫ \|R_X\(τ\)\| dτ &lt; ∞/);
  assert.match(html, /spectral measure/); assert.match(html, /<a class="inline-link" href="\.\/filtering-processes\.html">the later lesson on filtering<\/a>/);
  assert.match(html, /<main class="container lesson" id="main" data-basis="syllabus-open-sources">/);
});

test('sources and refreshers are linked, and the wording is neutral', () => {
  for (const u of ['https://ocw.mit.edu/courses/6-262-discrete-stochastic-processes-spring-2011/', 'https://ocw.mit.edu/courses/6-432-stochastic-processes-detection-and-estimation-spring-2004/'])
    assert.match(html, new RegExp(`<a class="inline-link" href="${u.replace(/[./]/g, '\\$&')}" rel="noopener noreferrer">`));
  for (const id of ['power-spectral-density', 'autocorrelation', 'stationarity-ergodicity', 'fourier-transform']) assert.match(html, new RegExp(`href="https://rhhanson-umd\\.github\\.io/math/${id}/"`), id);
  assert.match(html, /href="\.\/process-models\.html"/);
  assert.doesNotMatch(html, /transcript|board photo|audit|recording|verified|confirmed|handwritten|inspected|homework|\bHW ?\d|recitation|discussion|\bexams?\b|lecture|slides|\bin class\b|the instructor/i);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
});

test('practice text, solutions and grading agree with the answers', () => {
  for (let s = 1; s < 150; s++) {
    const P = practiceProblem(s), sol = solutionText(P);
    assert.ok(problemText(P).length > 40); assert.equal(sol.length, 3);
    assert.ok(sol[1].includes(fmt(P.answers.sAt)) && sol[2].includes(fmt(P.answers.band)), `seed ${s}`);
    assert.deepEqual(grade(P.answers, [P.answers.power, P.answers.sAt, P.answers.band].map(String)), [true, true, true]);
  }
  // an independent hand check: R(τ) = 3e^(−5|τ|) has S(0) = 2·5·3/25 = 1.2
  assert.equal(fmt(model('exp', { P: 3, a: 5 }).S(0)), '1.2000'); assert.equal(fmt(ar1(0.6, 1).S(Math.PI)), fmt(1 / 2.56));
});

test('the lesson is linked from the course index', () => {
  assert.match(read('index.html'), /<a class="demo-btn" href="\.\/visualizations\/power-spectral-density\.html">/);
});
