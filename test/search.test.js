// Search page (issue #12): the index builder, the search engine and the controller.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildIndex, SKIP_SECTION_IDS } from '../scripts/build-search-index.js';
import { normalize, queryTokens, prepare, search, resultHtml, countText, readState, writeState, KIND_LABELS } from '../site/visualizations/search-engine.js';
import { idsOf, checkLinks, checkLabels, checkScriptIds } from './lib/static-checks.js';
import { SUBTOPICS, resolveTopic } from '../site/visualizations/course-map.js';
import { topicChoice } from '../site/visualizations/search.js';
import { CHAPTERS as REVIEW_TOPICS } from '../site/visualizations/review-registry.js';

const site = fileURLToPath(new URL('../site/', import.meta.url));
const read = f => readFileSync(new URL(`../site/${f}`, import.meta.url), 'utf8');
const raw = read('search-index.json'), data = JSON.parse(raw), R = data.records, P = prepare(R);
const ids = q => search(P, q).map(r => r.id);

test('index: committed file equals a fresh build (run node scripts/build-search-index.js after editing pages)', async () => {
  assert.equal(raw, await buildIndex(site));
});

test('index: LF line endings, trailing newline, sorted keys, under 150 KB', () => {
  assert.ok(!raw.includes('\r') && raw.endsWith('}\n') && !raw.endsWith('\n\n'));
  for (const r of R) assert.deepEqual(Object.keys(r), Object.keys(r).sort(), r.id);
  assert.ok(statSync(new URL('../site/search-index.json', import.meta.url)).size < 150 * 1024);
});

test('index: unique ids; every published lesson, statement and checklist line; outlines unlinked', () => {
  assert.equal(new Set(R.map(r => r.id)).size, R.length);
  const idx = read('index.html'), published = [...idx.matchAll(/href="\.\/visualizations\/([\w-]+)\.html"/g)].map(m => m[1]);
  assert.deepEqual(R.filter(r => r.kind === 'lesson').map(r => r.id), published.map(s => `lesson:${s}`), 'lessons in index.html order');
  const outlines = (idx.match(/lesson-unavailable/g) ?? []).length;
  assert.ok(outlines > 0); assert.equal(R.filter(r => r.kind === 'outline').length, outlines);
  for (const r of R.filter(r => r.kind === 'outline')) { assert.equal(r.href, null); assert.deepEqual(Object.keys(r).sort(), ['chapter', 'href', 'id', 'kind', 'text', 'title']); }
  const entries = (read('reference.html').match(/class="ref-entry"/g) ?? []).length;
  assert.equal(R.filter(r => r.kind === 'statement').length, entries); assert.equal(R.filter(r => r.kind === 'mastery').length, entries);
});

test('index: every link resolves; checklist lines land on their own entry; sections skip objectives, practice and sources', () => {
  const ref = new Set(idsOf(read('reference.html')));
  for (const r of R.filter(r => r.href && r.href.startsWith('./'))) {
    const [path, anchor] = r.href.replace(/\?.*$/, '').split('#'), file = new URL(`../site/${path.slice(2)}`, import.meta.url);
    assert.ok(existsSync(file), r.href);
    if (anchor) assert.ok(idsOf(readFileSync(file, 'utf8')).includes(anchor), r.href);
  }
  for (const r of R.filter(r => r.kind === 'mastery')) { const a = r.href.split('#')[1]; assert.match(a, /^ref-[\w-]+-\d+$/); assert.ok(ref.has(a), a); assert.equal(a, `ref-${r.id.slice(8)}`); }
  for (const r of R.filter(r => r.kind === 'section')) { assert.ok(!SKIP_SECTION_IDS.has(r.href.split('#')[1]), r.id); assert.match(r.title, / › /); }
  for (const r of R.filter(r => r.review)) assert.ok(REVIEW_TOPICS.some(c => r.review === `./review.html?chapter=${c.id}`), r.review);
  for (const r of R.filter(r => r.kind === 'refresher')) { assert.match(r.href, /^https:\/\/rhhanson-umd\.github\.io\/math\/[a-z0-9-]+\/$/); assert.ok(r.lessons.length > 0); }
  assert.ok(R.filter(r => r.href && !r.href.startsWith('./')).every(r => r.kind === 'refresher'));
  assert.ok(!R.some(r => /&[a-z#0-9]+;|<\/?[a-z][a-z0-9]*(?:\s[^<>]*)?>/i.test(JSON.stringify(r))), 'no markup or entities in records');
});

test('normalize: case, Greek, symbols, sub/superscripts and dashes', () => {
  assert.equal(normalize('σ-Field'), 'sigma field');
  assert.equal(normalize('Borel–Cantelli'), 'borel cantelli');
  assert.equal(normalize('Xₙ ⇒ X'), 'xn implies x');
  assert.equal(normalize('E|X|² ≤ ∞'), 'e x 2 le infinity');
  assert.equal(normalize('Modes 9–12'), 'modes 9 12');
  assert.equal(normalize('  ¿? '), '');
  assert.deepEqual(queryTokens('jensen Jensen gap'), [['jensen'], ['gap']]);
});

test('search: Greek typed or spelled out, punctuation, prefixes, and every word required', () => {
  assert.ok(ids('σ-field').includes('lesson:sigma-fields-event-limits'));
  assert.deepEqual(ids('σ-field'), ids('sigma field'));
  assert.deepEqual(ids('Borel–Cantelli'), ids('borel cantelli'));
  assert.ok(ids('borel cant').includes('refresher:borel-cantelli'));
  assert.ok(ids('borel jensen').length < ids('borel').length);
  assert.deepEqual(ids('zzzqqq'), []);
});

test('search: empty and whitespace queries return nothing and say so', () => {
  for (const q of ['', '   ', '–·?']) { assert.deepEqual(search(P, q), []); assert.equal(countText(q, 0, 0), 'Type a word or phrase to search.'); }
  assert.equal(countText('x', 0, 0), 'No matches.'); assert.equal(countText('x', 1, 1), '1 match.'); assert.equal(countText('x', 80, 50), '80 matches; showing the first 50.');
});

test('search: topic filters (one subtopic or a list) and kind filters combine', () => {
  const both = search(P, 'independence', { kind: 'statement', chapter: 'independence' });
  assert.ok(both.length > 0 && both.every(r => r.kind === 'statement' && r.chapter === 'independence'));
  assert.ok(both.length < search(P, 'independence', { kind: 'statement' }).length);
  assert.ok(search(P, 'independence', { chapter: 'independence' }).every(r => r.chapter === 'independence'));
  const area = search(P, 'independence', { chapter: resolveTopic('random-vectors-estimation') });
  assert.ok(area.length > both.length && area.every(r => resolveTopic('random-vectors-estimation').includes(r.chapter)));
  assert.deepEqual(search(P, 'independence', { chapter: resolveTopic('lectures-13-14') }).map(r => r.id), search(P, 'independence', { chapter: ['transforms', 'independence'] }).map(r => r.id), 'old ids alias');
  for (const r of R.filter(r => r.chapter)) assert.ok(SUBTOPICS.some(s => s.id === r.chapter), r.id);
  for (const c of data.chapters) assert.equal(SUBTOPICS.find(s => s.id === c.id)?.area, c.area, c.id);
});

test('search page: old ?chapter= ids select the subtopic or area they now name', () => {
  const valid = new Set(['probability-foundations', 'probability-spaces', 'conditioning-events', 'conditioning-estimation', 'conditioning', 'independence']);
  assert.equal(topicChoice('', valid), ''); assert.equal(topicChoice('independence', valid), 'independence');
  assert.equal(topicChoice('lectures-15-16', valid), 'conditioning-estimation', 'two subtopics of one area: the area');
  assert.equal(topicChoice('expectation-inequalities', valid), '', 'a retired subtopic spanning two areas: all topics');
  assert.equal(topicChoice('lectures-1-4', valid), 'probability-foundations');
  assert.equal(topicChoice('lectures-17-18', valid), '', 'spans two areas: all topics');
  assert.equal(topicChoice('nope', valid), '');
});

test('search: title matches rank first; ties keep index order; duplicate titles both appear', () => {
  const recs = [
    { id: 'a', kind: 'lesson', title: 'Other', text: 'Jensen appears in text', href: './a.html', chapter: null },
    { id: 'b', kind: 'lesson', title: 'Jensen', href: './b.html', chapter: null },
    { id: 'c', kind: 'section', title: 'Jensen', href: './c.html', chapter: null },
    { id: 'd', kind: 'mastery', title: 'Unrelated', context: 'Jensen', href: './d.html', chapter: null },
  ];
  assert.deepEqual(search(prepare(recs), 'jensen').map(r => r.id), ['b', 'c', 'd', 'a']);
  const whole = [{ id: 'x', kind: 'section', title: 'Some lesson › Conditional independence by hand' }, { id: 'y', kind: 'lesson', title: 'Conditional independence' }];
  assert.deepEqual(search(prepare(whole), 'conditional independence').map(r => r.id), ['y', 'x'], 'a title the query names in full ranks first');
  assert.equal(ids('conditional independence')[0], 'lesson:conditional-independence');
  const titles = R.map(r => r.title), dup = titles.find((t, i) => titles.indexOf(t) !== i);
  if (dup) assert.ok(search(P, dup).filter(r => r.title === dup).length >= 2);
});

test('resultHtml: escapes text, links only linked records, offers practice', () => {
  const html = resultHtml({ kind: 'statement', title: 'A < B & "C"', text: 'x', cite: 'MIT OCW 6.436J', href: './reference.html#ref-x-1', chapter: null });
  assert.match(html, /href="\.\/reference\.html#ref-x-1">A &lt; B &amp; &quot;C&quot;<\/a>/); assert.match(html, /Reference statement · MIT OCW 6\.436J/);
  const outline = resultHtml(R.find(r => r.kind === 'outline'));
  assert.doesNotMatch(outline, /<a /); assert.match(outline, new RegExp(KIND_LABELS.outline));
  assert.match(resultHtml(R.find(r => r.review)), /href="\.\/review\.html\?chapter=[a-z-]+">Practise this/);
});

test('URL state round-trips', () => {
  const s = { q: 'σ-field  ', kind: 'section', chapter: 'probability-spaces' };
  assert.deepEqual(readState(writeState(s)), { ...s, q: 'σ-field' });
  assert.equal(writeState({ q: ' ', kind: '', chapter: '' }), '');
  assert.deepEqual(readState(''), { q: '', kind: '', chapter: '' });
});

test('search.html: labels, links and script ids pass the static checks; linked from the nav and the index hero', () => {
  for (const check of [checkLinks, checkLabels, checkScriptIds]) assert.deepEqual(check(site).filter(p => p.startsWith('search.html')), []);
  const html = read('search.html');
  assert.match(html, /role="search"/); assert.match(html, /id="sr-count"[^>]*role="status"[^>]*aria-live="polite"/); assert.match(html, /<noscript>/);
  const idx = read('index.html');
  assert.match(idx, /<nav class="site-nav"[^>]*>.*<a href="\.\/search\.html">Search<\/a>/); assert.match(idx, /class="hero-actions">.*href="\.\/search\.html">Search &rarr;/);
  for (const f of ['review.html', 'reference.html']) assert.match(read(f), /<nav class="site-nav"[^>]*>.*<a href="\.\/search\.html">Search<\/a>/, f);
});

test('controller: renders results, filters and URL state on a fake DOM', async () => {
  const el = id => ({ id, value: '', innerHTML: '', textContent: '', hidden: false, listeners: {}, addEventListener(t, f) { this.listeners[t] = f; }, focus() {} });
  const E = Object.fromEntries(['sr-q', 'sr-type', 'sr-chapter', 'sr-results', 'sr-count', 'sr-empty', 'sr-form', 'sr-clear'].map(i => [i, el(i)]));
  const urls = [];
  Object.assign(globalThis, { document: { getElementById: id => E[id] ?? null }, location: { search: '?q=borel&type=refresher', pathname: '/ENEE-620/search.html' }, history: { replaceState: (a, b, u) => urls.push(u) } });
  try {
    const { start } = await import('../site/visualizations/search.js');
    await start(async () => data);
    assert.equal(E['sr-q'].value, 'borel'); assert.equal(E['sr-type'].value, 'refresher');
    assert.match(E['sr-results'].innerHTML, /href="https:\/\/rhhanson-umd\.github\.io\/math\/borel-cantelli\/"/);
    assert.match(E['sr-count'].textContent, /^1 match\.$/); assert.equal(E['sr-empty'].hidden, true);
    assert.equal(urls.at(-1), '/ENEE-620/search.html?q=borel&type=refresher');
    E['sr-q'].value = 'zzzqqq'; E['sr-q'].listeners.input();
    assert.equal(E['sr-results'].innerHTML, ''); assert.equal(E['sr-count'].textContent, 'No matches.'); assert.equal(E['sr-empty'].hidden, false);
    E['sr-q'].value = 'jensen'; E['sr-clear'].listeners.click();
    assert.equal(E['sr-type'].value, ''); assert.equal(urls.at(-1), '/ENEE-620/search.html?q=jensen');
    const E2 = { ...E, 'sr-count': el('sr-count') }; Object.assign(globalThis.document, { getElementById: id => E2[id] ?? null });
    await start(async () => { throw new Error('offline'); });
    assert.match(E2['sr-count'].textContent, /could not be loaded/);
  } finally { for (const k of ['document', 'location', 'history']) delete globalThis[k]; }
});
