import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = p => readFileSync(new URL(`../site/${p}`, import.meta.url), 'utf8');
const html = read('reference.html'), css = read('visualizations/reference.css'), index = read('index.html');
const decode = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&');
const text = s => decode(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
const entries = [...html.matchAll(/<article class="ref-entry" id="([^"]+)" data-lesson="([a-z-]+)">([\s\S]*?)<\/article>/g)].map(([, id, slug, body]) => ({ id, slug, body }));
/** The lesson's Sources text from the citation of a lecture up to the next lecture citation. */
function sourceSegment(page, lecture) {
  const src = text(page.slice(page.indexOf('id="source-title"') >= 0 ? page.indexOf('id="source-title"') : page.search(/Lecture \d+ \([A-Z]/)));
  const at = src.indexOf(lecture); if (at < 0) return null;
  const rest = src.slice(at + lecture.length), next = rest.search(/Lecture \d+ \([A-Z][a-z]+ \d+, 2026\)/);
  return next < 0 ? rest : rest.slice(0, next);
}

test('chapters follow the index, and every entry links a published lesson in that chapter', () => {
  const chapters = [...index.matchAll(/<details class="chapter-group" id="(lectures-[0-9-]+)">([\s\S]*?)<\/details>/g)];
  assert.deepEqual([...html.matchAll(/<section class="ref-chapter" id="ref-([^"]+)"/g)].map(m => m[1]), chapters.map(m => m[1]));
  for (const [, id, body] of chapters) {
    const section = html.match(new RegExp(`<section class="ref-chapter" id="ref-${id}"[\\s\\S]*?</section>`))[0];
    const slugs = [...body.matchAll(/demo-btn" href="\.\/visualizations\/([a-z-]+)\.html"/g)].map(m => m[1]);
    for (const [, slug] of section.matchAll(/data-lesson="([a-z-]+)"/g)) assert.ok(slugs.includes(slug), `${slug} in ${id}`);
    for (const slug of slugs) assert.ok(section.includes(`data-lesson="${slug}"`), `${id} has no entry for ${slug}`);
  }
  assert.ok(entries.length >= 60, `${entries.length} entries`);
  assert.equal(new Set(entries.map(e => e.id)).size, entries.length);
});

test('each citation is the lesson’s own: its lecture and pages appear in that lesson’s Sources', () => {
  for (const E of entries) {
    const page = read(`visualizations/${E.slug}.html`);
    assert.match(E.body, new RegExp(`<a class="ref-lesson" href="\\./visualizations/${E.slug}\\.html" data-short="${E.slug}">`), E.id);
    assert.equal(decode(E.body.match(/class="ref-lesson"[^>]*>([^<]+)</)[1]), decode(page.match(/<title>([\s\S]*?) \| ENEE 620 Learning Lab<\/title>/)[1]), E.id);
    const cites = [...E.body.matchAll(/<span class="ref-cite">([^<]+)<\/span>/g)].map(m => decode(m[1]));
    assert.ok(cites.length >= 1, E.id);
    for (const c of cites) {
      const m = c.match(/^(Lecture \d+ \([A-Z][a-z]+ \d+, 2026\)), notes ((?:pp?\. \d+(?:–\d+)?)(?: and pp?\. \d+(?:–\d+)?)*)$/); assert.ok(m, `${E.id}: ${c}`);
      const seg = sourceSegment(page, m[1]); assert.ok(seg != null, `${E.id}: ${m[1]} is not cited by ${E.slug}`);
      for (const pages of m[2].split(' and ')) assert.ok(new RegExp(`(^|[^0-9–])${pages.replace('.', '\\.')}(?![0-9])`).test(seg), `${E.id}: ${pages} not in ${E.slug}'s ${m[1]} citation`);
    }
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
  assert.doesNotMatch(html, /\bexams?\b|likely|predict|homework|recitation|transcript|\bnotes say\b|\bbut the notes\b/i);
});

test('mastery checklist: one “I can” line per entry, stored on this device under one key', async () => {
  const { STORAGE_KEY, parseTicks, serializeTicks } = await import('../site/visualizations/reference.js');
  const js = read('visualizations/reference.js');
  assert.equal(STORAGE_KEY, 'enee620-mastery-v1');
  for (const E of entries) {
    const id = E.id.replace(/^ref-/, '');
    assert.match(E.body, new RegExp(`<label class="ref-can" for="can-${id}"><input type="checkbox" id="can-${id}" data-mastery="${id}"> I can [^<]+\\.</label>`), E.id);
  }
  assert.equal((html.match(/data-mastery="/g) ?? []).length, entries.length);
  assert.match(html, /saved only in this browser on this device, under the key <code>enee620-mastery-v1<\/code>; nothing is sent anywhere/);
  assert.match(html, /<button id="mastery-clear" type="button"[^>]*>Clear<\/button>/);
  assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|sendBeacon|document\.cookie|sessionStorage/);
  assert.deepEqual([...parseTicks(serializeTicks(new Set(['b-2', 'a-1'])))], ['a-1', 'b-2']);
  for (const bad of [null, '', 'x', '{"a":1}', '[1,2]', '42']) assert.equal(parseTicks(bad).size, 0, String(bad));
  const print = css.match(/@media print\{[\s\S]*\}\s*$/)[0];
  assert.match(print, /\.ref-mastery\{display:none!important\}|,\.ref-mastery\{display:none!important\}/);
  assert.match(print, /\.ref-can input\{appearance:none;-webkit-appearance:none;[^}]*border:1px solid #000/); assert.match(print, /\.ref-can\{display:inline/);
});
