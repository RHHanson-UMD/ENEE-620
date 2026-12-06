import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, SELECTS, projState, buildState, problemText, solutionText, grade, fmt } from '../site/visualizations/joint-gaussian.js';
import { PRESETS, PROJ_GAUSS, C_STAR, flipCorr, practiceProblem } from '../site/visualizations/gaussvec-engine.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('visualizations/joint-gaussian.html');
const js = read('visualizations/joint-gaussian.js');

test('every element id used by the controller exists exactly once, and controls are labelled', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-zA-Z0-9-]+)'\)/g)].map(m => m[1]));
  for (const k of Object.keys(DEFAULTS)) ids.add(`${k}-value`);
  assert.ok(ids.size > 60, `found ${ids.size}`);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
});

test('defaults, selects and preset options match the controller and engine', () => {
  for (const [k, v] of Object.entries(DEFAULTS)) assert.match(html, new RegExp(`id="${k}" type="range"[^>]*value="${v}"`), k);
  for (const [k, v] of Object.entries(SELECTS)) assert.match(html, new RegExp(`<select id="${k}">[\\s\\S]*?<option value="${v}" selected>`), k);
  const opts = [...html.match(/<select id="bpreset">[\s\S]*?<\/select>/)[0].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)];
  assert.deepEqual(opts.map(o => o[1]), Object.keys(PRESETS));
  for (const [, k, label] of opts) assert.equal(label, PRESETS[k].label, k);
  const t = PRESETS.tilted; assert.deepEqual([DEFAULTS.r11, DEFAULTS.r12, DEFAULTS.r22], t.R); assert.deepEqual([DEFAULTS.bmu1, DEFAULTS.bmu2], t.mu);
  assert.ok(html.includes(`μ = (${PROJ_GAUSS.mu.join(', ')}), r11 = ${PROJ_GAUSS.R[0][0]}, r12 = −${-PROJ_GAUSS.R[0][1]}, r22 = ${PROJ_GAUSS.R[1][1]}`));
});

test('the projection demo: Gaussian directions are exact; the flipped pair fails at 45° with an atom', () => {
  for (const deg of [0, 30, 90, 150]) assert.equal(projState('gauss', deg, 1.2, 500, 620).dist, 0);
  const S = projState('flip', 45, 1.2, 2000, 620); assert.ok(S.law.atom > 0.2 && S.dist > 0.1);
  assert.ok(projState('flip', 0, 1.2, 2000, 620).dist < 1e-12);
  assert.ok(Math.abs(flipCorr(+C_STAR.toFixed(3))) < 1e-3);
});

test('X = PZ readouts: sample covariance near R, singular presets on the subspace', () => {
  const T = buildState(2.5, -0.9, 1.2, [0.5, 1]); assert.ok(Math.abs(T.stats.cov[0][1] + 0.9) < 0.08);
  for (const k of ['line', 'flat', 'point']) { const P = PRESETS[k], S = buildState(...P.R, P.mu); assert.ok(S.off < 1e-9, k); assert.ok(S.F.rank < 2, k); }
  assert.throws(() => buildState(1, 2, 1, [0, 0]), RangeError);
});

test('conventions, sources and scope are stated neutrally', () => {
  assert.match(html, /a CDF is F\(x\) = P\(X &lt; x\), which is left-continuous/);
  const notes = html.match(/<p class="convention-note">[\s\S]*?<\/p>/g) ?? [];
  assert.equal(notes.length, 1, 'exactly one CDF convention note');
  assert.match(notes[0], /Some references write F\(x\) = P\(X ≤ x\)[\s\S]*this page uses[\s\S]*F\(x\) = P\(X &lt; x\), which is left-continuous/);
  
  assert.match(html, /<a class="inline-link" href="https:\/\/ocw\.mit\.edu\/courses\/6-436j-[^"]+" rel="noopener noreferrer">/);
  for (const slug of ['covariance', 'determinants-inverses']) assert.match(html, new RegExp(`href="https://rhhanson-umd\\.github\\.io/math/${slug}/"`));
  for (const page of ['characteristic-functions', 'covariance-eigenbasis', 'gaussian-conditioning']) assert.match(html, new RegExp(`href="\\./${page}\\.html"`));
  assert.doesNotMatch(html, /transcript|board photo|audit|recording|verified|confirmed|handwritten|inspected|homework|HW ?\d|recitation|\bexams?\b/i);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
});

test('practice text, solutions and grading agree with the answers', () => {
  for (let s = 1; s < 200; s++) {
    const P = practiceProblem(s), sol = solutionText(P), t = problemText(P);
    assert.ok(!/-\d/.test(t + sol.join('')), t);
    assert.equal(sol.length, 3);
    assert.ok(sol[0].includes(fmt(P.answers.mean, 4)) && sol[1].includes(fmt(P.answers.variance, 4)) && sol[2].includes(fmt(P.answers.cov, 4)));
    assert.deepEqual(grade(P.answers, [P.answers.mean, P.answers.variance, P.answers.cov].map(String)), [true, true, true]);
    assert.deepEqual(grade(P.answers, ['', 'x', String(P.answers.cov + 0.01)]), [false, false, false]);
  }
});
