// The course runs in material-progression order, in two levels: topic areas and their subtopics.
// content/course-plan.json is the single source of that order (read through scripts/lib/course-map.mjs);
// scripts/build-sequence.mjs writes it into the index, the review page, the reference sheet, the outline pages and the
// "Builds on / Next" bars, and site/visualizations/course-plan.js carries it to the review and search pages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { COURSE } from '../scripts/lib/course-map.mjs';
import { applyIndex, applyReview, applyReference, applyNav, readSite, planModule, MODULE } from '../scripts/build-sequence.mjs';
import * as browserPlan from '../site/visualizations/course-plan.js';

const { AREAS, SUBTOPICS, ALIASES, SEQUENCE, PATH } = COURSE;
const { resolveTopic, subtopicOf } = browserPlan;
const read = f => readFileSync(new URL(`../site/${f}`, import.meta.url), 'utf8');
const index = read('index.html'), topics = index.slice(index.indexOf('id="topics"'));
const files = readSite(new URL('../site/', import.meta.url).pathname);

test('map: areas are numbered in order, subtopic ids are unique, and outline subtopics carry no lessons', () => {
  assert.deepEqual(AREAS.map(a => a.number), AREAS.map((_, i) => String(i + 1).padStart(2, '0')));
  const ids = [...AREAS.map(a => a.id), ...SUBTOPICS.map(s => s.id)];
  assert.equal(new Set(ids).size, ids.length);
  for (const s of SUBTOPICS) {
    assert.ok(s.title && s.line, s.id); assert.match(s.source.url, /^https:\/\//, s.id);
    if (s.status === 'outline') assert.deepEqual(s.lessons, [], s.id); else assert.ok(s.lessons.length > 0, s.id);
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
  assert.deepEqual(browserPlan.ALIASES, ALIASES);
  assert.deepEqual(resolveTopic('joint-laws'), ['joint-laws']);
  assert.deepEqual(resolveTopic('limits-convergence'), ['real-sequences', 'convergence-modes', 'limit-theorems']);
  assert.deepEqual(resolveTopic('random-vectors-estimation').length, 8, 'a retired area id still selects its lessons');
  assert.deepEqual(resolveTopic('nope'), []);
  for (const old of Object.keys(ALIASES)) assert.ok(index.includes(`<span class="anchor-alias" id="${old}" aria-hidden="true"></span>`), `#${old} still resolves on the index`);
});

test('index: areas, subtopics and lesson or outline cards appear in plan order', () => {
  const found = [...topics.matchAll(/<details class="chapter-group topic-area" id="([a-z-]+)">|<section class="subtopic[^"]*" id="([a-z-]+)"|<a class="demo-btn" href="\.\/visualizations\/([a-z-]+)\.html"|<a class="demo-btn outline-btn" href="\.\/topics\/([a-z-]+)\.html"/g)]
    .map(m => m[1] ? 'area:' + m[1] : m[2] ? 'sub:' + m[2] : m[3] ? 'lesson:' + m[3] : 'outline:' + m[4]);
  const want = AREAS.flatMap(a => ['area:' + a.id, ...a.subtopics.flatMap(s => ['sub:' + s.id, ...(s.status === 'outline' ? ['outline:' + s.id] : s.lessons.map(l => 'lesson:' + l))])]);
  assert.deepEqual(found, want);
});

test('lesson and outline pages: "Builds on" and "Next" link the neighbours in plan order', () => {
  assert.deepEqual(SEQUENCE, SUBTOPICS.flatMap(s => s.lessons));
  assert.deepEqual(PATH.map(x => x.href), SUBTOPICS.flatMap(s => s.status === 'outline' ? [`topics/${s.id}.html`] : s.lessons.map(l => `visualizations/${l}.html`)));
  const at = (from, href) => new URL(href, 'https://x.test/' + from).pathname.slice(1);
  PATH.forEach(({ href }, i) => {
    const html = read(href);
    const nav = html.match(/<nav class="lesson-sequence" aria-label="Lesson sequence">([\s\S]*?)<\/nav>/);
    assert.ok(nav, href); assert.equal(html.split('class="lesson-sequence"').length, 2, href);
    const prev = nav[1].match(/Builds on: <a href="([^"]+)" rel="prev">/)?.[1] ?? null;
    const next = nav[1].match(/Next: <a href="([^"]+)" rel="next">/)?.[1] ?? null;
    assert.equal(prev && at(href, prev), PATH[i - 1]?.href ?? null, href); assert.equal(next && at(href, next), PATH[i + 1]?.href ?? null, href);
    assert.ok(html.indexOf('lesson-sequence') < html.indexOf('</main>'), href);
  });
});

test('generated pages are current (run node scripts/build-sequence.mjs)', () => {
  assert.equal(applyIndex(index), index, 'index.html');
  assert.equal(applyReview(read('review.html')), read('review.html'), 'review.html');
  assert.equal(applyReference(read('reference.html')), read('reference.html'), 'reference.html');
  for (const { href } of PATH) assert.equal(applyNav(read(href), href, files), read(href), href);
  assert.equal(planModule(), read(MODULE), MODULE);
});
