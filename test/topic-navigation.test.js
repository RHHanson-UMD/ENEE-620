import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const html = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../site/assets/styles.css', import.meta.url), 'utf8');
const section = html.split('<section class="course-section" id="topics">')[1]?.split('<section class="course-section alt">')[0];

test('lecture chapters expand into lesson cards, as in the ENEE 641 catalog', () => {
  assert.ok(section, 'topic section exists');
  const groups = section.match(/<details class="chapter-group(?: roadmap-group)?"[\s\S]*?<\/details>/g) ?? [];
  assert.equal(groups.length, 9, 'eight course chapters plus the coming-next group');
  for (const group of groups) {
    assert.match(group, /<summary>[\s\S]*?<\/summary>/);
    assert.match(group, /<div class="chapter-lessons">/);
    assert.equal((group.match(/class="lesson-card"/g) ?? []).length, 3);
    assert.match(group, /class="chapter-count"/);
  }
  assert.equal((section.match(/class="lesson-card"/g) ?? []).length, 27);
  assert.equal((section.match(/<\/details>/g) ?? []).length, 9);
});

test('only implemented lessons have launch links', () => {
  const links = [...section.matchAll(/<a class="demo-btn" href="([^"]+)"/g)];
  assert.deepEqual(links.map(l => l[1]), ['./visualizations/convergence-modes.html', './visualizations/jensen-inequality.html', './visualizations/real-sequences-cauchy.html', './visualizations/joint-gaussian.html', './visualizations/gaussian-conditioning.html', './visualizations/covariance-eigenbasis.html', './visualizations/conditional-expectation-operator.html', './visualizations/tower-smoothing.html', './visualizations/mmse-orthogonality.html', './visualizations/conditioning-limits.html', './visualizations/conditional-expectation-identities.html', './visualizations/conditional-independence.html', './visualizations/characteristic-functions.html', './visualizations/independent-random-vectors.html', './visualizations/uncorrelated-dependent.html', './visualizations/joint-distributions.html', './visualizations/change-of-variables.html', './visualizations/tail-bounds.html', './visualizations/distribution-functions.html', './visualizations/discrete-continuous-laws.html', './visualizations/expectation-simple-functions.html', './visualizations/probability-spaces.html', './visualizations/sigma-fields-event-limits.html', './visualizations/conditional-probability-bayes.html', './visualizations/process-models.html']);
  for (const [, href] of links) assert.ok(existsSync(new URL(`../site/${href.slice(2)}`, import.meta.url)), href);
  assert.match(section, /Lesson coming/);
  assert.match(section, /COMING NEXT/);
  assert.match(section, /lecture ranges/i);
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
test('chapter section never links to restricted course storage; external links are vetted open sources', () => {
  assert.doesNotMatch(section, /drive\.google\.com|docs\.google\.com|elms\.umd\.edu|github_pat_/i);
  for (const [, dest] of section.matchAll(/href="([^"]+)"/g)) {
    assert.ok(dest.startsWith('./visualizations/') || /^\.\/review\.html\?chapter=lectures-[0-9-]+$/.test(dest) || dest.startsWith('https://github.com/RHHanson-UMD/ENEE-620/') || OPEN_SOURCES.some(o => dest.startsWith(o)), dest);
  }
});

test('course branding cannot accidentally embed ENEE 630 cover', () => {
  assert.match(html, /COURSE WORKSPACE \/ ENEE 620/);
  assert.doesNotMatch(html, /ENEE 630 Cover|Advanced Digital Signal Processing/i);
});


test('uploaded ENEE 620 cover is bundled with the homepage and accessible', () => {
  assert.ok(existsSync(new URL('../site/assets/ENEE%20620%20Cover.png', import.meta.url)), 'cover must be present in deployed site assets');
  assert.match(html, /<figure class="course-cover">/);
  assert.match(html, /<img src="\.\/assets\/ENEE%20620%20Cover\.png" alt="ENEE 620[^"]+" width="1248" height="1248"/);
  assert.match(html, /ENEE 620 · Independent Learning Lab/);
  assert.match(css, /\.course-cover img\{display:block;width:100%;height:auto/);
  assert.match(css, /\.course-cover\{[^}]*max-width:340px/);
  assert.match(css, /@media\(max-width:800px\)\{\.course-cover\{max-width:300px\}\}/);
  assert.match(css, /@media\(max-width:480px\)\{\.course-cover\{max-width:260px\}\}/);
  assert.doesNotMatch(html, /ENEE 630 Cover|Advanced Digital Signal Processing/i);
});
