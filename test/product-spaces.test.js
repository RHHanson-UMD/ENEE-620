// Product-spaces lesson (product-spaces.html): cylinder-event probabilities checked against independent computations
// (enumeration of every prefix with its path probability, exact integer arithmetic, seeded frequencies), and the
// page wiring, wording, practice and registration.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { S, MODELS, EVENTS, modelOf, eventOf, constraints, inCylinder, productOfMarginals, cylinderProb, sample, cylinderText, practiceProblem, problemText, solutionText, grade, answerKey, PRACTICE_FIELDS } from '../site/visualizations/product-space-engine.js';
import { DEFAULTS, SIZES, cylinderState, fmt } from '../site/visualizations/product-spaces.js';
import { LESSONS } from '../site/visualizations/review-registry.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('visualizations/product-spaces.html'), js = read('visualizations/product-spaces.js');
const text = s => s.replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const page = text(html);
const close = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);

/** Every prefix (ω₁, …, ω_n) over S. */
const prefixes = n => (n === 0 ? [[]] : prefixes(n - 1).flatMap(w => S.map(x => [...w, x])));
/** Path probability of a prefix, written out from the model's description: ω₁ ~ q, and each later coordinate repeats
 *  the previous one with probability stay or is a fresh draw from q. */
function pathProb(model, w) {
  const q = x => model.q[S.indexOf(x)];
  let p = q(w[0]);
  for (let i = 1; i < w.length; i++) p *= (w[i] === w[i - 1] ? model.stay : 0) + (1 - model.stay) * q(w[i]);
  return p;
}
/** P(event) by summing path probabilities of the prefixes of length n where it holds. */
const enumProb = (model, n, holds) => prefixes(n).filter(holds).reduce((s, w) => s + pathProb(model, w), 0);
const lastCoord = cyl => Math.max(...Object.keys(cyl).map(Number));
const allows = (cyl, w) => Object.entries(cyl).every(([i, B]) => B.includes(w[Number(i) - 1]));

test('path probabilities sum to 1 and every coordinate has the model law', () => {
  for (const M of Object.values(MODELS)) for (let n = 1; n <= 6; n++) {
    close(prefixes(n).reduce((s, w) => s + pathProb(M, w), 0), 1, 1e-12);
    S.forEach((x, k) => close(enumProb(M, n, w => w[n - 1] === x), M.q[k], 1e-12, `P(ω${n} = ${x})`));
  }
});

test('P(C) for every figure event and model equals the sum over prefixes', () => {
  for (const [mk, M] of Object.entries(MODELS)) for (const [ek, E] of Object.entries(EVENTS)) {
    const want = enumProb(M, lastCoord(E.cyl), w => allows(E.cyl, w));
    close(cylinderProb(M, E.cyl), want, 1e-12, `${mk} ${ek}`);
    if (M.stay === 0) close(productOfMarginals(M.q, E.cyl), want, 1e-12, `${mk} ${ek} product`);
  }
});

test('worked example: 2/9 under independent trials, 7/36 under the dependent model, in integers', () => {
  // independent: (1/3)(2/3) = 2/9; dependent: (1/3)(1 − 1/8)(2/3) = (1·7·2)/(3·8·3) = 14/72 = 7/36
  assert.equal(1 * 2 * 9, 3 * 3 * 2); assert.equal(1 * 7 * 2 * 36, 3 * 8 * 3 * 7);
  const C = EVENTS.example.cyl;
  close(cylinderProb(modelOf('uniform'), C), 2 / 9, 1e-12); close(productOfMarginals(modelOf('sticky').q, C), 2 / 9, 1e-12);
  close(cylinderProb(modelOf('sticky'), C), 7 / 36, 1e-12);
  close(enumProb(modelOf('sticky'), 5, w => w[1] === 'a' && w[4] !== 'a'), 7 / 36, 1e-12);
  // P(A₅ | A₂) = 5/12 under the dependent model
  close(enumProb(modelOf('sticky'), 5, w => w[1] === 'a' && w[4] === 'a') / (1 / 3), 5 / 12, 1e-12);
  close(productOfMarginals(modelOf('skewed').q, C), 0.5 * 0.5, 1e-15);
  for (const s of ['P(A₂ ∩ A₅ᶜ) = P(A₂) P(A₅ᶜ) = (1/3)(2/3) = 2/9 ≈ 0.2222', 'P(A₅ | A₂) = 1/8 + (7/8)(1/3) = 5/12', 'P(A₂ ∩ A₅ᶜ) = (1/3)(1 − 5/12) = 7/36 ≈ 0.1944 ≠ 2/9'])
    assert.ok(page.includes(s), s);
});

test('dependent trials: P(C) differs from the product exactly when C constrains two or more coordinates', () => {
  const M = modelOf('sticky');
  for (const [ek, E] of Object.entries(EVENTS)) {
    const gap = Math.abs(cylinderProb(M, E.cyl) - productOfMarginals(M.q, E.cyl));
    if (constraints(E.cyl).length === 1) assert.ok(gap < 1e-12, ek); else assert.ok(gap > 1e-4, `${ek} ${gap}`);
  }
});

test('fixing the first eight coordinates: probability (1/3)⁸ under uniform independent trials, still a cylinder event', () => {
  const C = EVENTS.prefix.cyl;
  assert.equal(constraints(C).length, 8); close(cylinderProb(modelOf('uniform'), C), 1 / 6561, 1e-15);
  // the event allows every continuation: a longer prefix enumeration keeps probability (1/3)⁸
  close(enumProb(modelOf('uniform'), 10, w => allows(C, w)), 1 / 6561, 1e-14);
  // the cylinder event fixing the first n coordinates of one outcome has probability (1/3)ⁿ, which bounds P({ω*})
  const star = ['a', 'c', 'b', 'b', 'a', 'c', 'a', 'b'];
  for (let n = 1; n <= 8; n++) close(cylinderProb(modelOf('uniform'), Object.fromEntries(star.slice(0, n).map((x, i) => [i + 1, x]))), 3 ** -n, 1e-15, `n = ${n}`);
});

/** Trials with outcomes in {0, 1}: path probability of a 0/1 prefix when each trial repeats the previous outcome with
 *  probability stay and is otherwise fresh with success probability s (the first trial is fresh). */
function binPath(s, stay, w) {
  const q = x => (x === 1 ? s : 1 - s);
  let p = q(w[0]);
  for (let i = 1; i < w.length; i++) p *= (w[i] === w[i - 1] ? stay : 0) + (1 - stay) * q(w[i]);
  return p;
}
const binPrefixes = n => (n === 0 ? [[]] : binPrefixes(n - 1).flatMap(w => [[...w, 0], [...w, 1]]));
const binProb = (s, stay, n, holds) => binPrefixes(n).filter(holds).reduce((a, w) => a + binPath(s, stay, w), 0);

test('outcomes in {0, 1}: 2/9 under independent trials, 7/36 and 5/12 under the dependent model, by enumeration', () => {
  for (const stay of [0, 0.5]) for (let n = 1; n <= 6; n++) {
    close(binProb(1 / 3, stay, n, () => true), 1, 1e-12);
    close(binProb(1 / 3, stay, n, w => w[n - 1] === 1), 1 / 3, 1e-12, `P(A${n}), stay ${stay}`);
  }
  const C = w => w[1] === 1 && w[4] === 0; // A₂ ∩ A₅ᶜ
  close(binProb(1 / 3, 0, 5, C), 2 / 9, 1e-12); close(binProb(1 / 3, 0.5, 5, C), 7 / 36, 1e-12);
  close(binProb(1 / 3, 0.5, 5, w => w[1] === 1 && w[4] === 1) / (1 / 3), 5 / 12, 1e-12);
  // every cylinder event of the form A_i ∩ A_jᶜ multiplies under independence, and not under the dependent model
  for (let i = 1; i <= 5; i++) for (let j = 1; j <= 5; j++) if (i !== j) {
    const D = w => w[i - 1] === 1 && w[j - 1] === 0;
    close(binProb(1 / 3, 0, 5, D), (1 / 3) * (2 / 3), 1e-12); assert.ok(binProb(1 / 3, 0.5, 5, D) < 2 / 9 - 1e-6);
  }
  // a single outcome: its first n coordinates have probability at most (2/3)ⁿ under independent trials
  for (let n = 1; n <= 10; n++) close(Math.max(...binPrefixes(n).map(w => binPath(1 / 3, 0, w))), (2 / 3) ** n, 1e-15);
  for (const s of ['P(A₂ ∩ A₅ᶜ) = P(A₂) P(A₅ᶜ) = (1/3)(2/3) = 2/9 ≈ 0.2222', 'P({ω*}) ≤ (2/3)ⁿ for every n', 'P(A₅ | A₂) = 1/8 + (7/8)(1/3) = 5/12'])
    assert.ok(page.includes(s), s);
});

test('seeded outcomes: values in S, deterministic, and frequencies near P(C)', () => {
  for (const [mk, M] of Object.entries(MODELS)) {
    const W = sample(M, 20000, 8, 11);
    for (const w of W.slice(0, 50)) { assert.equal(w.length, 8); for (const x of w) assert.ok(S.includes(x)); }
    for (const [ek, E] of Object.entries(EVENTS)) {
      if (ek === 'prefix') continue;
      const p = cylinderProb(M, E.cyl), f = W.filter(w => allows(E.cyl, w)).length / W.length;
      close(f, p, 5 * Math.sqrt(p * (1 - p) / W.length), `${mk} ${ek}`);
    }
  }
  assert.deepEqual(sample(modelOf('sticky'), 4, 6, 2), sample(modelOf('sticky'), 4, 6, 2));
});

test('readouts for every event and model', () => {
  for (const ek of Object.keys(EVENTS)) for (const mk of Object.keys(MODELS)) {
    const R = cylinderState(ek, mk), E = EVENTS[ek].cyl, M = MODELS[mk];
    assert.equal(R.k, Object.keys(E).length); close(R.prod, productOfMarginals(M.q, E), 1e-15);
    close(R.exact, enumProb(M, lastCoord(E), w => allows(E, w)), 1e-12);
    assert.equal(R.shown.length, SIZES.rows); R.shown.forEach((w, j) => assert.equal(R.inC[j], allows(E, w)));
    assert.equal(R.same, Math.abs(R.exact - R.prod) < 1e-12);
    if (R.exact > 0.01) close(R.freq, R.exact, 5 * Math.sqrt(R.exact * (1 - R.exact) / SIZES.many), `${ek} ${mk}`);
  }
  assert.equal(cylinderText(EVENTS.example.cyl), '{ω : ω₂ = a, ω₅ ≠ a}');
  assert.equal(cylinderText({ 3: 'ab', 10: 'c' }), '{ω : ω₃ ≠ c, ω₁₀ = c}');
  assert.equal(fmt(2 / 9), '0.2222'); assert.equal(fmt(7 / 36), '0.1944');
});

test('invalid inputs are rejected', () => {
  assert.throws(() => cylinderProb(modelOf('uniform'), {}), RangeError); assert.throws(() => cylinderProb(modelOf('uniform'), { 0: 'a' }), RangeError);
  assert.throws(() => cylinderProb(modelOf('uniform'), { 2: 'ad' }), RangeError); assert.throws(() => cylinderProb(modelOf('uniform'), { 2: '' }), RangeError);
  assert.throws(() => productOfMarginals([0.5, 0.6, -0.1], { 1: 'a' }), RangeError); assert.throws(() => productOfMarginals([0.5, 0.2, 0.2], { 1: 'a' }), RangeError);
  assert.throws(() => inCylinder({ 5: 'a' }, ['a', 'b']), RangeError);
  assert.throws(() => modelOf('other'), RangeError); assert.throws(() => eventOf('other'), RangeError);
});

test('practice: answers by enumeration, text, solutions and grading', () => {
  for (let s = 1; s < 300; s++) {
    const P = practiceProblem(s), M = { q: P.p, stay: 0 };
    close(P.p.reduce((a, b) => a + b, 0), 1, 1e-12); assert.ok(P.i >= 1 && P.j > P.i);
    close(P.answers.cyl, enumProb(M, P.j, w => w[P.i - 1] === P.u && w[P.j - 1] !== P.v), 1e-9, `seed ${s} C`);
    close(P.answers.same, enumProb(M, P.j, w => w[P.i - 1] === w[P.j - 1]), 1e-9, `seed ${s} D`);
    const t = problemText(P); assert.ok(t.includes(`ω${'₀₁₂₃₄₅₆₇₈₉'[P.i]} = ${P.u}`), t);
    const sol = solutionText(P); assert.equal(sol.length, 2);
    assert.ok(sol[0].includes(fmt(P.answers.cyl)) && sol[1].includes(fmt(P.answers.same)), `seed ${s}`);
    assert.deepEqual(grade(P.answers, answerKey(P)), [true, true]);
    assert.deepEqual(grade(P.answers, ['', 'x']), [false, false]);
    assert.deepEqual(grade(P.answers, [String(P.answers.cyl + 0.01), String(P.answers.same - 0.01)]), [false, false]);
  }
  // fractions are accepted: P(a) = 1/3 each, C = {ω₂ = a, ω₅ ≠ a}
  assert.deepEqual(grade({ cyl: 2 / 9, same: 1 / 3 }, ['2/9', '1/3']), [true, true]);
  assert.deepEqual(grade({ cyl: 2 / 9, same: 1 / 3 }, ['2/8', '1/2']), [false, false]);
});

test('a worked practice value: P(a) = 0.5, P(b) = 0.3, P(c) = 0.2 gives P(ω₁ = a, ω₃ ≠ b) = 0.35 and P(ω₁ = ω₃) = 0.38', () => {
  // in hundredths: 50·70/100 = 35; 25 + 9 + 4 = 38
  assert.equal(50 * 70 / 100, 35); assert.equal(25 + 9 + 4, 38);
  const M = { q: [0.5, 0.3, 0.2], stay: 0 };
  close(enumProb(M, 3, w => w[0] === 'a' && w[2] !== 'b'), 0.35, 1e-12); close(productOfMarginals(M.q, { 1: 'a', 3: 'ac' }), 0.35, 1e-12);
  close(enumProb(M, 3, w => w[0] === w[2]), 0.38, 1e-12);
});

test('page wiring: ids, labels, defaults, options and the practice fields', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-zA-Z0-9-]+)'\)/g)].map(m => m[1]));
  for (const f of PRACTICE_FIELDS) ids.add(f.id);
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
  for (const [, id] of html.matchAll(/<(?:input|select)[^>]*id="([^"]+)"/g)) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), id);
  for (const [sel, reg] of [['pev', EVENTS], ['pmod', MODELS]]) {
    const opts = [...html.match(new RegExp(`<select id="${sel}">[\\s\\S]*?</select>`))[0].matchAll(/<option value="([^"]+)"( selected)?>([^<]+)</g)];
    assert.deepEqual(opts.map(o => o[1]), Object.keys(reg)); for (const [, v, , label] of opts) assert.equal(label, reg[v].label);
    assert.deepEqual(opts.filter(o => o[2]).map(o => o[1]), [DEFAULTS[sel]]);
  }
  for (const f of PRACTICE_FIELDS) assert.match(html, new RegExp(`<label for="${f.id}" class="select-label">${f.label.replace(/[[\]|()]/g, '\\$&')}<`), f.id);
  assert.ok(page.includes(`over ${SIZES.many} seeded outcomes`));
  assert.equal((html.match(/data-reset/g) ?? []).length, 1);
  const L = LESSONS.find(x => x.slug === 'product-spaces');
  assert.ok(html.includes(`<span id="practice-text">—</span> ${L.note}</p>`), L.note);
});

test('definitions are stated in one notation', () => {
  const binary = ['Ω = {0, 1} × {0, 1} × ⋯ = {ω = (ω₁, ω₂, ω₃, …) : ωᵢ ∈ {0, 1} for every i}', 'Aᵢ = {ω : ωᵢ = 1}', 'Aᵢᶜ = {ω : ωᵢ = 0}',
    'A₂ ∩ A₅ᶜ = {ω : ω₂ = 1, ω₅ = 0}', '𝒜 = σ(A₁, A₂, A₃, …)', '{ωᵢ = 1 for infinitely many i} = lim sup Aᵢ = ∩ₙ ∪_{i ≥ n} Aᵢ', 'P(C₁ ∩ ⋯ ∩ C_k) = P(C₁) ⋯ P(C_k)'];
  const general = ['Ω = S × S × S × ⋯ = {ω = (ω₁, ω₂, ω₃, …) : ωᵢ ∈ S for every i}', '𝒜 = σ({ω : ωᵢ ∈ B} : i = 1, 2, …, B ⊆ S)', 'P(E₂ ∩ E₅ᶜ) = 2/9'];
  // the {0, 1} construction comes first, the general finite S after it
  const lastBinary = Math.max(...binary.map(s => page.indexOf(s))), firstGeneral = Math.min(...general.map(s => page.indexOf(s)));
  assert.ok(lastBinary < firstGeneral, `${lastBinary} < ${firstGeneral}`);
  for (const s of [...binary, ...general,
    'P(ω_{i₁} ∈ B₁, …, ω_{i_k} ∈ B_k) = P(ω_{i₁} ∈ B₁) ⋯ P(ω_{i_k} ∈ B_k)', 'Fixing finitely many coordinates does not fix an outcome.'])
    assert.ok(page.includes(s), s);
  assert.match(html, /href="\.\/sigma-fields-event-limits\.html"/); assert.match(html, /href="\.\/conditional-probability-bayes\.html"/);
  assert.match(html, /<a class="inline-link" href="https:\/\/en\.wikipedia\.org\/wiki\/Cylinder_set" rel="noopener noreferrer">/);
  assert.match(html, /<main class="container lesson" id="main" data-basis="syllabus-open-sources">/);
  assert.doesNotMatch(html, /transcript|board photo|audit|recording|verified|confirmed|handwritten|inspected|homework|\bHW ?\d|recitation|\bexams?\b/i);
  assert.doesNotMatch(html + js, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
});

test('the lesson is registered: plan, index card, review registry and the outline redirect', () => {
  const plan = JSON.parse(readFileSync(new URL('../content/course-plan.json', import.meta.url), 'utf8'));
  const topic = plan.parts.flatMap(p => p.topics).find(t => t.id === 'product-spaces');
  assert.equal(topic.status, 'lesson'); assert.deepEqual(topic.pages, ['visualizations/product-spaces.html']);
  assert.match(read('index.html'), /<a class="demo-btn" href="\.\/visualizations\/product-spaces\.html">/);
  const L = LESSONS.find(x => x.slug === 'product-spaces'); assert.equal(L.chapter, 'product-spaces'); assert.equal(L.index, 29);
  const stub = read('topics/product-spaces.html'); assert.match(stub, /<meta http-equiv="refresh" content="0; url=\.\.\/visualizations\/product-spaces\.html">/);
});

test("Resources headings carry each page title without the h1 period or a stray space", () => {
  const heads = [...read("resources.html").matchAll(/<h3><a href="[^"]+">([^<]+)<\/a><\/h3>/g)].map(m => m[1]);
  assert.ok(heads.includes("Product spaces: repeated experiments, coordinate events and cylinder events"));
  for (const h of heads) assert.doesNotMatch(h, /\s[.,;:]?$/, h);
});
