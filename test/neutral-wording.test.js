// Public pages describe the course neutrally (issue #54): lessons cite open sources, never lectures,
// and every subtopic on the index links at least one open source.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const site = fileURLToPath(new URL('../site/', import.meta.url));
const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const pages = walk(site).filter(f => f.endsWith('.html'));
const BANNED = ['transcript', 'board photo', 'audit', 'pending verification', 'verification pending', 'not yet verified',
  'coverage unverified', 'confirmed in', 'remain private', 'source pdfs', 'handwritten', 'inspected visually'];
// The index describes its own organization; it no longer qualifies anything as verified or unverified.
const INDEX_BANNED = ['verified'];

test('no page describes how course material was checked or what is kept private', () => {
  assert.ok(pages.length >= 8, `found ${pages.length} pages`);
  for (const file of pages) {
    const text = readFileSync(file, 'utf8').toLowerCase();
    for (const phrase of BANNED) assert.ok(!text.includes(phrase), `"${phrase}" in ${file.slice(site.length)}`);
  }
});

test('the index uses no verification wording at all', () => {
  const text = readFileSync(join(site, 'index.html'), 'utf8').toLowerCase();
  for (const phrase of INDEX_BANNED) assert.ok(!text.includes(phrase), `"${phrase}" in index.html`);
});

test('every lesson cites an open source in its Sources section and no lecture notes', () => {
  for (const file of pages.filter(f => f.includes('visualizations'))) {
    const html = readFileSync(file, 'utf8'), src = html.match(/<section class="source-note"[\s\S]*?<\/section>/)?.[0];
    assert.ok(src, `${file.slice(site.length)} has a Sources section`);
    assert.match(src, /<strong>Free references?:<\/strong>[\s\S]*?<a class="inline-link" href="https:\/\//, file.slice(site.length));
    assert.doesNotMatch(html, /Course grounding:<\/strong> ENEE 620|notes pp?\. \d/, file.slice(site.length));
  }
});

test('every subtopic with lessons on the index links an open source', () => {
  const html = readFileSync(join(site, 'index.html'), 'utf8');
  const subs = html.match(/<section class="subtopic" id="[\s\S]*?<\/section>/g) ?? [];
  assert.ok(subs.length >= 10, `${subs.length} subtopics`);
  for (const g of subs) {
    const id = g.match(/id="([^"]+)"/)[1];
    assert.match(g, /<p class="chapter-guidance">Open source: <a class="topic-source-link" href="https:\/\/[^"]+" rel="noopener noreferrer">/, id);
  }
});

// Visible text only: markup, scripts, styles and comments are removed first.
const visible = html => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, ' ')
  .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').toLowerCase();
const ATTRIBUTION = ['the course', 'the instructor', 'in class', 'in lecture'];
// The single Resources statement about topic order is the one allowed mention.
const RESOURCES_LINE = 'topics, their order and conventions follow the course.';

test('pages never attribute content or conventions to the course or an instructor', () => {
  for (const file of pages) {
    let text = visible(readFileSync(file, 'utf8'));
    if (file.endsWith('resources.html')) text = text.replace(RESOURCES_LINE, ' ');
    for (const phrase of ATTRIBUTION) assert.ok(!text.includes(phrase), `"${phrase}" in ${file.slice(site.length)}`);
  }
});
