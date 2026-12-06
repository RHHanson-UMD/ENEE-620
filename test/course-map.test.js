// The course runs in material-progression order, in two levels: topic areas and their subtopics.
// site/visualizations/course-map.js is the single source of that order; scripts/build-course-map.mjs writes it
// into the index, the review page, the reference sheet and the lesson pages' "Builds on / Next" bars.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { AREAS, SUBTOPICS, ALIASES, resolveTopic, subtopicOf } from '../site/visualizations/course-map.js';
import { applyIndex, applyReview, applyReference, applyNav, SEQUENCE } from '../scripts/build-course-map.mjs';

const read = f => readFileSync(new URL(`../site/${f}`, import.meta.url), 'utf8');
const index = read('index.html'), topics = index.slice(index.indexOf('id="topics"'));

test('map: areas are numbered in order, subtopic ids are unique, and planned subtopics carry no lessons', () => {
  assert.deepEqual(AREAS.map(a => a.number), AREAS.map((_, i) => String(i + 1).padStart(2, '0')));
  const ids = [...AREAS.map(a => a.id), ...SUBTOPICS.map(s => s.id)];
  assert.equal(new Set(ids).size, ids.length);
  for (const s of SUBTOPICS) {
    assert.ok(s.title && s.line, s.id);
    if (s.coming) assert.deepEqual(s.lessons, [], s.id); else { assert.ok(s.lessons.length > 0, s.id); assert.match(s.source.url, /^https:\/\//, s.id); }
  }
});

test('map: every lesson page belongs to exactly one subtopic', () => {
  const pages = readdirSync(new URL('../site/visualizations/', import.meta.url)).filter(f => f.endsWith('.html')).map(f => f.slice(0, -5)).sort();
  const assigned = SUBTOPICS.flatMap(s => s.lessons);
  assert.equal(new Set(assigned).size, assigned.length, 'no lesson in two subtopics');
  assert.deepEqual([...assigned].sort(), pages, 'every lesson page is assigned, and nothing else');
  for (const slug of pages) assert.ok(subtopicOf(slug), slug);
});

test('old ids alias to existing subtopics, and resolveTopic handles subtopics, areas and aliases', () => {
  for (const [old, ids] of Object.entries(ALIASES)) { assert.ok(ids.length > 0, old); for (const id of ids) assert.ok(SUBTOPICS.some(s => s.id === id), `${old} → ${id}`); }
  assert.deepEqual(resolveTopic('joint-laws'), ['joint-laws']);
  assert.deepEqual(resolveTopic('limits-convergence'), ['real-sequences', 'convergence-modes', 'limit-theorems']);
  assert.deepEqual(resolveTopic('lectures-15-16'), ['conditioning', 'conditional-expectation']);
  assert.deepEqual(resolveTopic('random-vectors-estimation').length, 8, 'a retired area id still selects its lessons');
  assert.deepEqual(resolveTopic('nope'), []);
  for (const old of Object.keys(ALIASES)) assert.ok(index.includes(`<span class="anchor-alias" id="${old}" aria-hidden="true"></span>`), `#${old} still resolves on the index`);
});

test('index: areas, subtopics and lesson cards appear in course-map order', () => {
  const found = [...topics.matchAll(/<details class="chapter-group topic-area" id="([a-z-]+)">|<section class="subtopic[^"]*" id="([a-z-]+)"|<a class="demo-btn" href="\.\/visualizations\/([a-z-]+)\.html"/g)]
    .map(m => m[1] ? 'area:' + m[1] : m[2] ? 'sub:' + m[2] : 'lesson:' + m[3]);
  const want = AREAS.flatMap(a => ['area:' + a.id, ...a.subtopics.flatMap(s => ['sub:' + s.id, ...s.lessons.map(l => 'lesson:' + l)])]);
  assert.deepEqual(found, want);
});

test('lesson pages: "Builds on" and "Next" link the neighbours in course-map order', () => {
  assert.deepEqual(SEQUENCE, SUBTOPICS.flatMap(s => s.lessons));
  SEQUENCE.forEach((slug, i) => {
    const html = read(`visualizations/${slug}.html`);
    const nav = html.match(/<nav class="lesson-sequence" aria-label="Lesson sequence">([\s\S]*?)<\/nav>/);
    assert.ok(nav, slug); assert.equal(html.split('class="lesson-sequence"').length, 2, slug);
    const prev = nav[1].match(/Builds on: <a href="\.\/([a-z-]+)\.html" rel="prev">/)?.[1] ?? null;
    const next = nav[1].match(/Next: <a href="\.\/([a-z-]+)\.html" rel="next">/)?.[1] ?? null;
    assert.equal(prev, SEQUENCE[i - 1] ?? null, slug); assert.equal(next, SEQUENCE[i + 1] ?? null, slug);
    assert.ok(html.indexOf('lesson-sequence') < html.indexOf('</main>'), slug);
  });
});

test('generated pages are current (run node scripts/build-course-map.mjs)', () => {
  assert.equal(applyIndex(index), index, 'index.html');
  assert.equal(applyReview(read('review.html')), read('review.html'), 'review.html');
  assert.equal(applyReference(read('reference.html')), read('reference.html'), 'reference.html');
  for (const slug of SEQUENCE) assert.equal(applyNav(read(`visualizations/${slug}.html`), slug), read(`visualizations/${slug}.html`), slug);
});
