// Public pages describe the course neutrally (issue #54): course material is cited by lecture
// number, date and notes page only, and every chapter group links at least one open source.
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

test('lesson citations give the lecture date and notes pages', () => {
  for (const file of pages.filter(f => f.includes('visualizations'))) {
    const html = readFileSync(file, 'utf8');
    for (const [cite] of html.matchAll(/<li><strong>Lecture \d+[^<]*<\/strong>/g)) {
      assert.match(cite, /^<li><strong>Lecture \d+ \([A-Z][a-z]+ \d+, 2026\), notes pp?\. /, `${file.slice(site.length)}: ${cite}`);
    }
  }
});

test('every chapter group on the index links an open source', () => {
  const html = readFileSync(join(site, 'index.html'), 'utf8');
  const groups = html.match(/<details class="chapter-group[\s\S]*?<\/details>/g) ?? [];
  assert.equal(groups.length, 9);
  for (const g of groups) {
    const id = g.match(/id="([^"]+)"/)[1];
    assert.match(g, /<p class="chapter-guidance">Open source: <a class="topic-source-link" href="https:\/\/[^"]+" rel="noopener noreferrer">/, id);
  }
});
