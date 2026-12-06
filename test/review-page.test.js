import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { CHAPTERS, LESSONS, CODE_BASE, MAX_SEED, encodeCode, decodeCode, buildProblem, drawProblem, mulberry, lessonHref } from '../site/visualizations/review-registry.js';
import { startState } from '../site/visualizations/review.js';
import { SUBTOPICS, subtopicOf } from '../site/visualizations/course-map.js';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const index = read('index.html'), html = read('review.html'), js = read('visualizations/review.js');
const decode = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"');

test('every lesson whose engine exports practiceProblem is registered, under its course-map subtopic', () => {
  const vis = new URL('../site/visualizations/', import.meta.url), files = readdirSync(vis);
  const engines = files.filter(f => f.endsWith('-engine.js') && /export (function|const) practiceProblem\b/.test(read(`visualizations/${f}`)));
  const chapterOf = {};
  for (const [, id, body] of index.matchAll(/<section class="subtopic" id="([a-z-]+)"[^>]*>([\s\S]*?)<\/section>/g)) for (const [, slug] of body.matchAll(/demo-btn" href="\.\/visualizations\/([a-z-]+)\.html"/g)) chapterOf[slug] = id;
  const expected = Object.keys(chapterOf).filter(slug => { const c = read(`visualizations/${slug}.js`); return engines.some(e => c.includes(`'./${e}'`) && /practiceProblem|practiceTable/.test(c)); });
  assert.deepEqual(LESSONS.map(L => L.slug).sort(), expected.sort());
  for (const L of LESSONS) {
    assert.equal(L.chapter, chapterOf[L.slug], L.slug); assert.equal(L.chapter, subtopicOf(L.slug), L.slug);
    assert.equal(L.title, decode(read(`visualizations/${L.slug}.html`).match(/<title>([\s\S]*?) \| ENEE 620 Learning Lab<\/title>/)[1]), L.slug);
  }
  assert.deepEqual(CHAPTERS.map(c => c.id), SUBTOPICS.filter(s => LESSONS.some(L => L.chapter === s.id)).map(s => s.id));
  for (const c of CHAPTERS) { const s = SUBTOPICS.find(x => x.id === c.id); assert.equal(c.label, `${s.areaTitle}: ${s.title}`); }
});

test('problem codes are stable: indices are unique and below the code base, and codes round-trip', () => {
  assert.deepEqual(LESSONS.map(L => L.index), [...new Set(LESSONS.map(L => L.index))]);
  for (const L of LESSONS) { assert.ok(L.index >= 0 && L.index < CODE_BASE); for (const s of [1, 2, 777, MAX_SEED]) assert.deepEqual(decodeCode(encodeCode(L, s)), { lesson: L, seed: s }); }
  for (const bad of ['-1', 'x', '1.5', String(CODE_BASE - 1), String(MAX_SEED * CODE_BASE)]) assert.equal(decodeCode(bad), null, bad);
});

test('for seeds 1–200 every entry renders a prompt, the lesson\'s own instruction line and a solution, and grading its own answers is all-true', () => {
  for (const L of LESSONS) {
    const page = read(`visualizations/${L.slug}.html`);
    const practice = decode(page.slice(page.indexOf('id="practice"'), page.indexOf('<form', page.indexOf('id="practice"'))).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));
    assert.ok(L.note && practice.includes(L.note), `${L.slug} note`);
    if (L.frame) { const [before, after] = L.frame('@@').split('@@'); assert.ok(practice.toLowerCase().includes(before.trim().toLowerCase()) && practice.includes(after.trim()), `${L.slug} frame`); }
    for (const f of L.engine.PRACTICE_FIELDS) {
      assert.match(page, new RegExp(`<label[^>]*for="${f.id}"`), `${L.slug} ${f.id}`);
      if (f.options) for (const [v] of f.options) assert.match(page, new RegExp(`<option value="${v}"`), `${L.slug} ${f.id} ${v}`);
    }
    for (let s = 1; s <= 200; s++) {
      const p = buildProblem(L, s);
      assert.ok(typeof p.prompt === 'string' && p.prompt.trim().length > 0, `${L.slug} ${s}`);
      assert.ok(Array.isArray(p.steps) && p.steps.length >= 1 && p.steps.every(t => typeof t === 'string' && t.trim()), `${L.slug} ${s}`);
      assert.ok(p.fields.length >= 1); const key = p.key(); assert.equal(key.length, p.fields.length);
      assert.deepEqual(p.grade(key), p.fields.map(() => true), `${L.slug} seed ${s}: ${key}`);
      assert.ok(p.grade(p.fields.map(() => '')).every(v => v === false), `${L.slug} blank`);
    }
  }
});

test('the same seed gives the same problem and the same session', () => {
  for (const L of LESSONS) assert.equal(buildProblem(L, 31).prompt, buildProblem(L, 31).prompt);
  const ids = CHAPTERS.map(c => c.id), a = mulberry(4242), b = mulberry(4242);
  for (let k = 0; k < 40; k++) { const x = drawProblem(a, ids), y = drawProblem(b, ids); assert.equal(x.code, y.code); assert.equal(x.prompt, y.prompt); }
  const one = mulberry(9); for (let k = 0; k < 60; k++) assert.equal(drawProblem(one, ['probability-spaces']).lesson.chapter, 'probability-spaces');
  assert.equal(drawProblem(mulberry(1), []), null);
  const code = encodeCode(LESSONS[3], 123), S = startState(`?seed=${code}`);
  assert.equal(S.decoded.lesson, LESSONS[3]); assert.equal(S.decoded.seed, 123); assert.equal(S.sessionSeed, code);
  assert.ok(startState('?seed=abc').badSeed); assert.deepEqual(startState('?chapter=distributions').chapters, ['distributions']);
  assert.deepEqual(startState('?chapter=lectures-5-8').chapters, ['distributions', 'expectation-inequalities'], 'old ids alias to their subtopics');
  assert.deepEqual(startState('?chapter=random-vectors-estimation').chapters, ['joint-laws', 'conditioning', 'conditional-expectation', 'gaussian-vectors'], 'an area selects its subtopics'); assert.equal(startState('?chapter=nope').chapters.length, CHAPTERS.length);
});

test('the page has its controls, keeps the tally in memory, and is linked from the index', () => {
  const ids = new Set([...js.matchAll(/\$\('([a-zA-Z0-9-]+)'\)/g)].map(m => m[1]));
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, id);
  for (const c of CHAPTERS) { const s = SUBTOPICS.find(x => x.id === c.id); assert.ok(html.includes(`<label class="chapter-check" for="ch-${c.id}"><input type="checkbox" id="ch-${c.id}" checked> ${s.title}</label>`), c.id); assert.ok(index.includes(`<a class="chapter-review" href="./review.html?chapter=${c.id}">Review this subtopic</a>`), c.id); }
  assert.match(index, /<a class="text-link" href="\.\/review\.html">Mixed review &rarr;<\/a>/);
  assert.doesNotMatch(js, /localStorage|sessionStorage|fetch\(|XMLHttpRequest|sendBeacon|document\.cookie/);
  assert.match(html, /not saved on your device or sent anywhere/);
  for (const L of LESSONS) assert.ok(lessonHref(L).startsWith('./visualizations/'));
  assert.doesNotMatch(html + js, /\bexams?\b|likely|predict|homework|recitation|transcript/i);
});
