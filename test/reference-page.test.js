import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COURSE } from '../scripts/lib/course-map.mjs';
import { subtopicOf } from '../site/visualizations/course-plan.js';
import { referenceWording, EXAM_PREDICTION, visibleText } from './lib/reference-wording.js';

const { AREAS, SUBTOPICS } = COURSE;

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('reference.html'), css = read('visualizations/reference.css'), index = read('index.html');
const decode = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&');
const text = s => decode(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
const entries = [...html.matchAll(/<article class="ref-entry" id="([^"]+)" data-lesson="([a-z-]+)">([\s\S]*?)<\/article>/g)].map(([, id, slug, body]) => ({ id, slug, body }));
const OPEN_SOURCES = ['https://ocw.mit.edu/courses/', 'https://www.probabilitycourse.com/'];

test('sections follow the course plan, and every entry sits under its lesson’s subtopic', () => {
  const sections = [...html.matchAll(/<section class="ref-chapter" id="ref-([a-z-]+)"[^>]*>([\s\S]*?)<\/section>/g)];
  assert.deepEqual(sections.map(m => m[1]), SUBTOPICS.filter(s => s.lessons.some(l => entries.some(E => E.slug === l))).map(s => s.id));
  // Every subtopic of the plan has a section, in plan order: lesson topics with their entries, outline topics with one generated entry.
  const all = [...html.matchAll(/<section class="ref-chapter( ref-outline)?" id="ref-([a-z-]+)"[^>]*>([\s\S]*?)<\/section>/g)];
  assert.deepEqual(all.map(m => m[2]), SUBTOPICS.filter(s => s.status === 'outline' || s.lessons.some(l => entries.some(E => E.slug === l))).map(s => s.id));
  for (const [, outline, id, body] of all) {
    const s = SUBTOPICS.find(x => x.id === id);
    assert.equal(Boolean(outline), s.status === 'outline', id);
    if (!outline) continue;
    assert.doesNotMatch(body, /data-lesson=/, id);
    assert.equal((body.match(/<article class="ref-entry ref-outline" id="ref-[a-z-]+-outline" data-outline>/g) ?? []).length, 1, id);
    assert.ok(body.includes(`<span class="topic-status">Outline</span> ${s.line}`) && body.includes(`<a class="ref-lesson" href="./topics/${id}.html" data-short="${id}">`), id);
    assert.deepEqual([...body.matchAll(/<a class="ref-source" href="([^"]+)"/g)].map(m => m[1]), s.sources.map(x => x.url), id);
  }
  for (const [, id, body] of sections) for (const [, slug] of body.matchAll(/data-lesson="([a-z-]+)"/g)) assert.equal(subtopicOf(slug), id, `${slug} in ${id}`);
  const areas = [...html.matchAll(/<h2 class="ref-area" id="ref-area-([a-z-]+)">/g)].map(m => m[1]);
  assert.deepEqual(areas, AREAS.filter(a => sections.some(m => a.subtopics.some(s => s.id === m[1]))).map(a => a.id));
  assert.ok(entries.length >= 60, `${entries.length} entries`);
  assert.equal(new Set(entries.map(e => e.id)).size, entries.length);
});

test('each entry links its lesson and at least one open source, and cites no lecture', () => {
  for (const E of entries) {
    const page = read(`visualizations/${E.slug}.html`);
    assert.match(E.body, new RegExp(`<a class="ref-lesson" href="\\./visualizations/${E.slug}\\.html" data-short="${E.slug}">`), E.id);
    assert.equal(decode(E.body.match(/class="ref-lesson"[^>]*>([^<]+)</)[1]), decode(page.match(/<title>([\s\S]*?) \| ENEE 620 Learning Lab<\/title>/)[1]), E.id);
    const src = [...E.body.matchAll(/<a class="ref-source" href="([^"]+)" rel="noopener noreferrer">/g)].map(m => m[1]);
    assert.ok(src.length >= 1 && src.every(u => OPEN_SOURCES.some(o => u.startsWith(o))), E.id);
    assert.equal(src[0], SUBTOPICS.find(s => s.id === subtopicOf(E.slug)).source.url, E.id);
    assert.doesNotMatch(E.body, /ref-cite|Lecture \d|notes pp?\./, E.id);
  }
});

test('Math Concepts links appear only where the lesson already links that page', () => {
  for (const E of entries) for (const [, slug] of E.body.matchAll(/href="https:\/\/rhhanson-umd\.github\.io\/math\/([a-z0-9-]+)\/" data-short="math\/\1"/g)) {
    assert.ok(read(`visualizations/${E.slug}.html`).includes(`https://rhhanson-umd.github.io/math/${slug}/`), `${E.id}: ${slug}`);
  }
});

test('conventions, print styles and links', () => {
  const conv = text(html.match(/<section class="ref-conventions"[\s\S]*?<\/section>/)[0]);
  assert.match(conv, /F\(x\) = P\(X < x\), which is left-continuous/); assert.match(conv, /ν-th mean \(ν > 0\)/); assert.match(conv, /E\[X \| Y\] is a random variable, h\(Y\)/);
  const print = css.match(/@media print\{[\s\S]*\}\s*$/)?.[0] ?? '';
  assert.match(print, /\.site-header[^{]*\.ref-controls[^{]*\{display:none!important\}/); assert.match(print, /\.ref-entry\{break-inside:avoid/);
  assert.match(print, /a\[data-short\]::after\{content:" \[" attr\(data-short\) "\]"\}/); assert.match(print, /@page\{size:letter/);
  assert.match(index, /<a class="text-link" href="\.\/reference\.html">Reference sheet &rarr;<\/a>/);
  assert.deepEqual(referenceWording(html), [], 'reference.html');
  for (const E of entries) assert.deepEqual(referenceWording(E.body), [], E.id);
});

test('mastery checklist: one “I can” line per entry, stored on this device under one key', async () => {
  const { STORAGE_KEY, parseTicks, serializeTicks } = await import('../site/visualizations/reference.js');
  const js = read('visualizations/mastery.js'), mastery=read('mastery.html');
  assert.equal(STORAGE_KEY, 'enee620-mastery-v1');
  for (const E of entries) {
    const id = E.id.replace(/^ref-/, '');
    assert.match(mastery, new RegExp(`<label class="ref-can" for="can-${id}"><input type="checkbox" id="can-${id}" data-mastery="${id}"> I can [^<]+\\.</label>`), E.id);
  }
  assert.equal((mastery.match(/data-mastery="/g) ?? []).length, entries.length);
  assert.match(mastery, /saved only in this browser on this device, under the key <code>enee620-mastery-v1<\/code>; nothing is sent anywhere/);
  assert.match(mastery, /<button id="mastery-clear" type="button"[^>]*>Clear<\/button>/);
  assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|sendBeacon|document\.cookie|sessionStorage/);
  assert.deepEqual([...parseTicks(serializeTicks(new Set(['b-2', 'a-1'])))], ['a-1', 'b-2']);
  for (const bad of [null, '', 'x', '{"a":1}', '[1,2]', '42']) assert.equal(parseTicks(bad).size, 0, String(bad));
  const print = css.match(/@media print\{[\s\S]*\}\s*$/)[0];
  assert.match(print, /\.ref-mastery\{display:none!important\}|,\.ref-mastery\{display:none!important\}/);
  assert.match(print, /\.ref-can input\{appearance:none;-webkit-appearance:none;[^}]*border:1px solid #000/); assert.match(print, /\.ref-can\{display:inline/);
});

test('wording ban: ordinary uses of prediction pass; exam-prediction phrasing and the other banned words fail', () => {
  for (const ok of ['causal prediction', 'linear predictor', '<p>Innovations and <em>causal prediction</em></p>']) assert.deepEqual(referenceWording(ok), [], ok);
  for (const bad of ['likely to be predicted on the exam', 'test prediction', '<p>predicted</p><p>for the <strong>quiz</strong></p>', 'homework', 'the transcript']) assert.ok(referenceWording(bad).length, bad);
  for (const bad of ['likely to be predicted on the exam', 'test prediction', 'predictions for the quizzes']) assert.match(visibleText(bad), EXAM_PREDICTION, bad);
  for (const ok of ['causal prediction', 'linear predictor']) assert.doesNotMatch(ok, EXAM_PREDICTION, ok);
});
