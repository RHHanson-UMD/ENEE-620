// Martingales lesson (martingales.html): the engine's identities checked against independent computations
// (enumeration of every history, exact rational arithmetic, convolution of the step law, seeded simulation),
// and the page wiring, wording, practice and registration.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VALUES, LAWS, lawOf, stepMean, stepVariance, conditionalMean, classify, walks, nextValues, FACTORS, S3_VALUES, practiceProblem, problemText, solutionText, grade, answerKey, PRACTICE_FIELDS } from '../site/visualizations/martingale-engine.js';
import { DEFAULTS, SIZES, walkState, fmt } from '../site/visualizations/martingales.js';
import { LESSONS } from '../site/visualizations/review-registry.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('visualizations/martingales.html'), js = read('visualizations/martingales.js');
const text = s => s.replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const page = text(html);
const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);
/** Every history (ξ₁, …, ξ_k) of step values, without probabilities: the conditional mean given ℱ_k is a function of it. */
const histories = k => (k === 0 ? [[]] : histories(k - 1).flatMap(h => VALUES.map(v => [...h, v])));
/** Law of a sum of n independent steps, by repeated convolution of the step pmf: Map value → probability. */
function sumLaw(p, n) { let L = new Map([[0, 1]]); for (let i = 0; i < n; i++) { const M = new Map(); for (const [s, q] of L) VALUES.forEach((v, j) => M.set(s + v, (M.get(s + v) ?? 0) + q * p[j])); L = M; } return L; }
const meanOf = L => [...L].reduce((a, [v, q]) => a + v * q, 0);

test('the centred step law: mean 0 exactly in rationals, variance 3/2', () => {
  // P(−1) = 2/4, P(0) = 1/4, P(2) = 1/4: mean = (−2 + 0 + 2)/4 = 0, E ξ² = (2 + 0 + 4)/4 = 3/2 (integer numerators over 4).
  const num = [2, 1, 1], den = 4;
  assert.equal(num.reduce((s, q, i) => s + q * VALUES[i], 0), 0);
  assert.equal(num.reduce((s, q, i) => s + q * VALUES[i] ** 2, 0) / den, 1.5);
  assert.equal(stepMean(lawOf('fair')), 0); assert.equal(stepVariance(lawOf('fair')), 1.5);
  close(stepMean(lawOf('up')), 0.2, 1e-15); close(stepMean(lawOf('down')), -0.2, 1e-15);
  for (const L of Object.values(LAWS)) close(L.p.reduce((a, b) => a + b, 0), 1, 1e-15);
  assert.ok(page.includes('E ξ = (−1)(1/2) + 0(1/4) + 2(1/4) = 0, Var ξ = E ξ² = 1/2 + 4/4 = 3/2'));
});

test('E[S_{k+1} | ℱ_k] = S_k + E ξ on every history, exactly for the centred law', () => {
  for (const key of Object.keys(LAWS)) {
    const p = lawOf(key), mu = VALUES.reduce((s, v, i) => s + v * p[i], 0);
    for (let k = 0; k <= 6; k++) for (const h of histories(k)) {
      const s = h.reduce((a, b) => a + b, 0), next = VALUES.reduce((a, v, i) => a + p[i] * (s + v), 0);
      close(next, s + mu, 1e-12, `${key} history ${h}`); close(conditionalMean(p, s, k, k + 1), next, 1e-12);
      close(nextValues(p, s).mean, next, 1e-12);
      if (key === 'fair') assert.equal(next, s, `martingale on ${h}`);
    }
  }
});

test('E[S_m | ℱ_k] = S_k + (m − k)E ξ, by convolving the future steps', () => {
  for (const key of Object.keys(LAWS)) {
    const p = lawOf(key);
    for (const [k, m] of [[0, 1], [3, 5], [3, 8], [2, 10]]) for (const s of [-2, 0, 4]) {
      const want = s + meanOf(sumLaw(p, m - k));
      close(conditionalMean(p, s, k, m), want, 1e-12, `${key} k=${k} m=${m}`);
      if (key === 'fair') close(want, s, 1e-12);
    }
  }
});

test('drift: the type follows the sign of E ξ, and S_k − kμ is a martingale', () => {
  assert.equal(classify(lawOf('fair')), 'martingale'); assert.equal(classify(lawOf('up')), 'submartingale'); assert.equal(classify(lawOf('down')), 'supermartingale');
  for (const key of ['up', 'down']) {
    const p = lawOf(key), mu = stepMean(p);
    for (const h of histories(4)) {
      const s = h.reduce((a, b) => a + b, 0), next = VALUES.reduce((a, v, i) => a + p[i] * (s + v), 0);
      assert.ok(key === 'up' ? next > s : next < s, `${key} ${h}`);
      close(next - 5 * mu, s - 4 * mu, 1e-12, 'compensated by kμ');
    }
  }
});

test('the compensated square S_k² − kσ² is a martingale for the centred walk', () => {
  const p = lawOf('fair'), s2 = stepVariance(p);
  for (let k = 0; k <= 5; k++) for (const h of histories(k)) {
    const s = h.reduce((a, b) => a + b, 0), next = VALUES.reduce((a, v, i) => a + p[i] * ((s + v) ** 2 - (k + 1) * s2), 0);
    close(next, s * s - k * s2, 1e-12, `history ${h}`);
  }
});

test('the product of mean-1 factors keeps E M_k = 1 while E log Y < 0', () => {
  close(FACTORS.values.reduce((a, y, i) => a + y * FACTORS.p[i], 0), 1, 1e-15);
  let L = new Map([[1, 1]]);
  for (let k = 1; k <= 8; k++) {
    const M = new Map(); for (const [x, q] of L) FACTORS.values.forEach((y, i) => M.set(x * y, (M.get(x * y) ?? 0) + q * FACTORS.p[i])); L = M;
    close(meanOf(L), 1, 1e-12, `E M_${k}`);
  }
  const elog = FACTORS.values.reduce((a, y, i) => a + Math.log(y) * FACTORS.p[i], 0);
  close(elog, 0.5 * Math.log(3 / 4), 1e-15); assert.ok(elog < 0);
  assert.ok(page.includes('E log Y = (1/2) log(3/4) < 0'));
});

test('seeded walks: start at 0, take steps in {−1, 0, 2}, and their averages match E S_k = kμ', () => {
  for (const key of Object.keys(LAWS)) {
    const p = lawOf(key), W = walks(p, 20000, 30, 9), mu = stepMean(p), sd = Math.sqrt(stepVariance(p));
    for (const w of W.slice(0, 50)) { assert.equal(w[0], 0); for (let k = 1; k <= 30; k++) assert.ok(VALUES.includes(w[k] - w[k - 1])); }
    for (const k of [1, 10, 30]) close(W.reduce((a, w) => a + w[k], 0) / W.length, k * mu, 5 * sd * Math.sqrt(k / W.length), `${key} k=${k}`);
    // the empirical step frequencies match the law
    const steps = W.flatMap(w => w.slice(1).map((v, i) => v - w[i])), n = steps.length;
    VALUES.forEach((v, i) => close(steps.filter(x => x === v).length / n, p[i], 0.005, `${key} P(ξ = ${v})`));
  }
  assert.deepEqual(walks(lawOf('fair'), 3, 5, 4), walks(lawOf('fair'), 3, 5, 4));
});

test('readouts at index k', () => {
  for (const key of Object.keys(LAWS)) for (const k of [0, 10, 29, 30]) {
    const S = walkState(key, k), mu = stepMean(lawOf(key));
    assert.equal(S.s, S.shown[0][k]); close(S.next.mean, S.s + mu, 1e-12); close(S.es, k * mu, 1e-12);
    close(S.avg, k * mu, 5 * Math.sqrt(stepVariance(lawOf(key)) * k / SIZES.many) + 1e-12, `${key} k=${k}`);
    assert.match(S.typeText, new RegExp(`^${classify(lawOf(key))} `));
  }
});

test('invalid inputs are rejected', () => {
  assert.throws(() => stepMean([0.5, 0.5]), RangeError); assert.throws(() => stepMean([0.6, 0.6, -0.2]), RangeError); assert.throws(() => stepMean([0.5, 0.2, 0.2]), RangeError);
  assert.throws(() => conditionalMean(lawOf('fair'), 0, 4, 3), RangeError); assert.throws(() => lawOf('sideways'), RangeError);
});

test('practice: answers by independent computation, text, solutions and grading', () => {
  const seen = new Set();
  for (let s = 1; s < 300; s++) {
    const P = practiceProblem(s), mu = P.p.reduce((a, q, i) => a + q * VALUES[i], 0);
    close(P.p.reduce((a, b) => a + b, 0), 1, 1e-12); assert.ok(S3_VALUES.includes(P.s)); assert.ok(P.m > 3);
    close(P.answers.mean, mu, 1e-9); close(P.answers.cond, P.s + meanOf(sumLaw(P.p, P.m - 3)), 1e-9);
    assert.equal(P.answers.type, Math.abs(mu) < 1e-9 ? 'martingale' : mu > 0 ? 'submartingale' : 'supermartingale');
    seen.add(P.answers.type);
    assert.ok(problemText(P).includes(`E[S_${P.m} | ℱ₃]`));
    const sol = solutionText(P); assert.equal(sol.length, 3);
    assert.ok(sol[0].includes(fmt(P.answers.mean)) && sol[1].includes(fmt(P.answers.cond)), `seed ${s}`);
    assert.deepEqual(grade(P.answers, answerKey(P)), [true, true, true]);
    assert.deepEqual(grade(P.answers, ['', 'x', '']), [false, false, false]);
    assert.deepEqual(grade(P.answers, [String(P.answers.mean + 0.01), String(P.answers.cond - 0.01), P.answers.type === 'martingale' ? 'submartingale' : 'martingale']), [false, false, false]);
  }
  assert.deepEqual([...seen].sort(), ['martingale', 'submartingale', 'supermartingale']);
  // S₃ values: every sum of three steps from {−1, 0, 2}
  assert.deepEqual([...new Set(histories(3).map(h => h.reduce((a, b) => a + b, 0)))].sort((a, b) => a - b), S3_VALUES);
});

test('a worked practice value: S₃ = 2 under P(ξ = −1) = 0.4, P(0) = 0.3, P(2) = 0.3 gives E[S₅ | ℱ₃] = 2.4', () => {
  // exact in tenths: E ξ = (−4 + 0 + 6)/10 = 2/10, so 2 + 2·(2/10) = 24/10
  assert.equal((-4 + 6) / 10, 0.2); close(conditionalMean(lawOf('up'), 2, 3, 5), 2.4, 1e-12);
  close(2 + meanOf(sumLaw(lawOf('up'), 2)), 2.4, 1e-12);
});

test('page wiring: ids, labels, defaults, options and the practice fields', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-zA-Z0-9-]+)'\)/g)].map(m => m[1]));
  for (const f of PRACTICE_FIELDS) ids.add(f.id);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
  assert.match(html, new RegExp(`<select id="mlaw">[\\s\\S]*?<option value="${DEFAULTS.mlaw}" selected>`));
  assert.match(html, new RegExp(`id="mk" type="range" min="0" max="${SIZES.K}" step="1" value="${DEFAULTS.mk}"`));
  const opts = [...html.match(/<select id="mlaw">[\s\S]*?<\/select>/)[0].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)];
  assert.deepEqual(opts.map(o => o[1]), Object.keys(LAWS)); for (const [, v, label] of opts) assert.equal(label, LAWS[v].label);
  const typeOpts = [...html.match(/<select id="ans-type">[\s\S]*?<\/select>/)[0].matchAll(/<option value="([^"]*)">([^<]+)</g)].map(m => [m[1], m[2]]);
  assert.deepEqual(typeOpts, PRACTICE_FIELDS[2].options);
  for (const f of PRACTICE_FIELDS) assert.match(html, new RegExp(`<label for="${f.id}" class="select-label">${f.label.replace(/[[\]|()]/g, '\\$&')}<`), f.id);
  assert.ok(page.includes(`${SIZES.many} seeded walks`));
  assert.equal((html.match(/data-reset/g) ?? []).length, 1);
});

test('the definitions, consequences and the walk identity are stated in one notation', () => {
  for (const s of ['martingale: E[X_{k+1} | ℱ_k] = X_k a.s.', 'submartingale: E[X_{k+1} | ℱ_k] ≥ X_k a.s.', 'supermartingale: E[X_{k+1} | ℱ_k] ≤ X_k a.s.',
    'ℱ₀ ⊆ ℱ₁ ⊆ ℱ₂ ⊆ ⋯ ⊆ 𝒜', 'each X_k is ℱ_k-measurable', 'E|X_k| < ∞', 'E X_k = E X₀ for every k', 'E[X_m | ℱ_k] = X_k a.s. for every m > k',
    'E[S_{k+1} | ℱ_k] = S_k + E[ξ_{k+1} | ℱ_k] = S_k + E ξ_{k+1} = S_k', 'S_k² − kσ² is a martingale'])
    assert.ok(page.includes(s), s);
  assert.match(html, /href="\.\/tower-smoothing\.html"/); assert.match(html, /href="\.\/conditional-expectation-identities\.html"/);
  assert.match(html, /<a class="inline-link" href="https:\/\/en\.wikipedia\.org\/wiki\/Martingale_\(probability_theory\)" rel="noopener noreferrer">/);
  assert.match(html, /<main class="container lesson" id="main" data-basis="syllabus-open-sources">/);
  assert.doesNotMatch(html, /transcript|board photo|audit|recording|verified|confirmed|handwritten|inspected|homework|\bHW ?\d|recitation|discussion|\bexams?\b/i);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
});

test('the lesson is registered: course plan, index card, review registry and the outline redirect', () => {
  const plan = JSON.parse(readFileSync(new URL('../content/course-plan.json', import.meta.url), 'utf8'));
  const topic = plan.parts.flatMap(p => p.topics).find(t => t.id === 'martingales');
  assert.equal(topic.status, 'lesson'); assert.deepEqual(topic.pages, ['visualizations/martingales.html']);
  assert.match(read('index.html'), /<a class="demo-btn" href="\.\/visualizations\/martingales\.html">/);
  const L = LESSONS.find(x => x.slug === 'martingales'); assert.equal(L.chapter, 'martingales'); assert.equal(L.index, 28);
  const stub = read('topics/martingales.html'); assert.match(stub, /<meta http-equiv="refresh" content="0; url=\.\.\/visualizations\/martingales\.html">/);
});
