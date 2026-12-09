import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { COURSE } from '../scripts/lib/course-map.mjs';

const { AREAS, SUBTOPICS } = COURSE;

const html = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../site/assets/styles.css', import.meta.url), 'utf8');
const section = html.split('<section class="course-section" id="topics">')[1]?.split('<section class="course-section alt">')[0];

test('topic areas expand into subtopics with their lesson cards', () => {
  assert.ok(section, 'topic section exists');
  assert.match(section, /<div class="section-label">02 \/ SUBJECT MAP<\/div><h2>What we'll explore/);
  const groups = section.match(/<details class="chapter-group topic-area" id="[\s\S]*?<\/details>/g) ?? [];
  assert.equal(groups.length, AREAS.length);
  groups.forEach((group, i) => {
    assert.match(group, new RegExp(`<summary><span class="chapter-name"><span class="chapter-number">${AREAS[i].number}</span><strong>`));
    assert.match(group, /<div class="chapter-lessons">/);
    assert.equal((group.match(/<section class="subtopic[^"]*" id=/g) ?? []).length, AREAS[i].subtopics.length, AREAS[i].id);
    const n = AREAS[i].subtopics.reduce((k, s) => k + s.lessons.length, 0);
    assert.match(group, new RegExp(`class="chapter-count">${n} interactives? <`), AREAS[i].id);
  });
  assert.equal((section.match(/class="lesson-card"/g) ?? []).length, SUBTOPICS.reduce((k, s) => k + s.lessons.length, 0));
  assert.equal((section.match(/<\/details>/g) ?? []).length, AREAS.length);
  assert.doesNotMatch(section.replace(/<[^>]+>/g, ' '), /LECTURES?|lecture ranges|COMING NEXT/i, 'visible text');
});

test('only implemented lessons have launch links; outline subtopics say Outline and link only their outline page and sources', () => {
  const links = [...section.matchAll(/<a class="demo-btn" href="([^"]+)"/g)];
  assert.deepEqual(links.map(l => l[1]), SUBTOPICS.flatMap(s => s.lessons).map(slug => `./visualizations/${slug}.html`));
  for (const [, href] of links) assert.ok(existsSync(new URL(`../site/${href.slice(2)}`, import.meta.url)), href);
  const outlines = SUBTOPICS.filter(s => s.status === 'outline');
  assert.deepEqual([...section.matchAll(/<a class="demo-btn outline-btn" href="([^"]+)"/g)].map(m => m[1]), outlines.map(s => `./topics/${s.id}.html`));
  for (const s of outlines) {
    const block = section.match(new RegExp(`<section class="subtopic subtopic-outline" id="${s.id}"[\\s\\S]*?</section>`))?.[0];
    assert.ok(block, s.id); assert.match(block, /<span class="lesson-kicker">Outline<\/span>/); assert.doesNotMatch(block, /Coming|lesson-unavailable|review\.html/);
    assert.ok(existsSync(new URL(`../site/topics/${s.id}.html`, import.meta.url)), s.id);
    assert.deepEqual([...block.matchAll(/href="([^"]+)"/g)].map(m => m[1]), [...s.sources.map(x => x.url), `./topics/${s.id}.html`], s.id);
  }
  assert.doesNotMatch(section, /\bComing\b|lesson-unavailable/);
});

test('chapter navigation is keyboard accessible, responsive, and theme-neutral', () => {
  assert.match(section, /Keyboard: <kbd>Tab<\/kbd>/);
  assert.match(css, /\.chapter-group>summary:focus-visible/);
  assert.match(css, /\.chapter-catalog\{display:grid/);
  assert.match(css, /@media\(max-width:700px\)/);
  assert.match(css, /background:var\(--surface\)/);
  assert.match(css, /color:var\(--muted\)/);
});

const OPEN_SOURCES = ['https://ocw.mit.edu/courses/', 'https://www.probabilitycourse.com/'];
const OUTLINE_PAGES = new Set(SUBTOPICS.filter(s => s.status === 'outline').map(s => `./topics/${s.id}.html`));
test('chapter section never links to restricted course storage; external links are vetted open sources', () => {
  assert.doesNotMatch(section, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
  for (const [, dest] of section.matchAll(/href="([^"]+)"/g)) {
    assert.ok(dest.startsWith('./visualizations/') || OUTLINE_PAGES.has(dest) || /^\.\/review\.html\?chapter=[a-z-]+$/.test(dest) || dest.startsWith('https://github.com/RHHanson-UMD/ENEE-620/') || OPEN_SOURCES.some(o => dest.startsWith(o)), dest);
  }
});

test('course branding cannot accidentally embed ENEE 630 cover', () => {
  assert.match(html, /COURSE WORKSPACE \/ ENEE 620/);
  assert.doesNotMatch(html, /ENEE 630 Cover|Advanced Digital Signal Processing/i);
});


test('uploaded ENEE 620 cover is bundled with the homepage and accessible', () => {
  assert.ok(existsSync(new URL('../site/assets/enee-620-cover.png', import.meta.url)), 'cover must be present in deployed site assets');
  assert.match(html, /<figure class="course-cover">/);
  assert.match(html, /<img src="\.\/assets\/enee-620-cover\.png" alt="ENEE 620[^"]+" width="1248" height="1248"/);
  assert.match(html, /ENEE 620 · Independent Learning Lab/);
  assert.match(css, /\.course-cover img\{display:block;width:100%;height:auto/);
  assert.match(css, /\.course-cover\{[^}]*max-width:340px/);
  assert.match(css, /@media\(max-width:800px\)\{\.course-cover\{max-width:300px\}\}/);
  assert.match(css, /@media\(max-width:480px\)\{\.course-cover\{max-width:260px\}\}/);
  assert.doesNotMatch(html, /ENEE 630 Cover|Advanced Digital Signal Processing/i);
});
