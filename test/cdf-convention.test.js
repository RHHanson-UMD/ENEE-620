// Every lesson that writes a distribution function states which convention it uses,
// once, in a convention note: F(x) = P(X < x), left-continuous.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const dir = fileURLToPath(new URL('../site/visualizations/', import.meta.url));
const lessons = readdirSync(dir).filter(f => f.endsWith('.html'));
const text = html => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&lt;/g, '<').replace(/&le;/g, '≤').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
// A distribution function written out: F, F_X, F_{XY}, ... then an argument list and "= P(".
const SHOWS_CDF = /\bF(?:_?[A-Za-z0-9{}|,]*)?\s*\([^()]{0,40}\)\s*=\s*P\s*\(/;
const notesOf = f => readFileSync(join(dir, f), 'utf8').match(/<p class="convention-note">[\s\S]*?<\/p>/g) ?? [];

test('lessons that write a distribution function carry one convention note', () => {
  const withCdf = lessons.filter(f => SHOWS_CDF.test(text(readFileSync(join(dir, f), 'utf8'))));
  assert.ok(withCdf.length >= 5, `${withCdf.length} lessons write a distribution function`);
  for (const f of withCdf) {
    const notes = notesOf(f);
    assert.equal(notes.length, 1, `${f}: one convention note`);
    const note = text(notes[0]);
    assert.match(note, /this page uses/i, f);
    assert.match(note, /left-continuous/i, f);
    assert.match(note, /P\s*\([^()]*<[^()]*\)/, `${f}: the note writes the strict inequality`);
  }
});

test('no lesson carries more than one convention note', () => {
  for (const f of lessons) assert.ok(notesOf(f).length <= 1, `${f}: at most one convention note`);
});
