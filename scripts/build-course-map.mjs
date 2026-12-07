// Writes the two-level course map in site/visualizations/course-map.js into the pages that carry the course order:
//   - index.html: the subject map (topic areas → subtopics → lesson cards), with anchors for the old ids;
//   - review.html: the practice checkboxes, one per subtopic that has a review lesson, grouped by area;
//   - reference.html: the table of contents and the entries regrouped by area and subtopic, each entry citing
//     its subtopic's open source;
//   - every lesson page: a "Builds on / Next" bar linking its neighbours in course-map order.
// Lesson cards and reference entries are taken from the pages themselves, so the script only reorders them.
// Run: node scripts/build-course-map.mjs   (--check verifies without writing; exit 1 if anything is stale)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { buildNavigation } from './build-course-navigation.mjs';
import { buildIndex } from './build-search-index.js';
import { AREAS, SUBTOPICS, ALIASES } from '../site/visualizations/course-map.js';
import { LESSONS } from '../site/visualizations/review-registry.js';

const site = new URL('../site/', import.meta.url);
const read = f => readFileSync(new URL(f, site), 'utf8');
const reviewTopics = new Set(LESSONS.map(L => L.chapter));
const sourceLink = (s, cls) => `<a class="${cls}" href="${s.url}" rel="noopener noreferrer">${s.title}</a> (${s.license})`;
const firstAreaOf = ids => AREAS.find(a => a.subtopics.some(s => s.id === ids[0]));
const aliasSpans = (area, prefix = '') => Object.entries(ALIASES).filter(([, ids]) => firstAreaOf(ids) === area)
  .map(([old]) => `<span class="anchor-alias" id="${prefix}${old}" aria-hidden="true"></span>`).join('');
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

function one(html, re, what) { const m = html.match(re); if (!m) throw new Error(`${what} not found`); return m; }

export function applyIndex(html) {
  const sec = one(html, /<section class="course-section" id="topics">[\s\S]*?<div class="note-row">[\s\S]*?<\/div><\/div><\/section>/, 'topics section')[0];
  const cards = new Map();
  for (const [card, slug] of sec.matchAll(/<article class="lesson-card">(?:(?!<\/article>)[\s\S])*?href="\.\/visualizations\/([\w-]+)\.html"[\s\S]*?<\/article>/g)) cards.set(slug, card);
  const used = new Set(), out = [];
  for (const a of AREAS) {
    const n = a.subtopics.reduce((k, s) => k + s.lessons.length, 0);
    out.push(aliasSpans(a), `<details class="chapter-group topic-area" id="${a.id}"><summary><span class="chapter-name"><span class="chapter-number">${a.number}</span><strong>${a.title}</strong></span><span class="chapter-count">${plural(n, 'interactive')} <span class="chapter-chevron" aria-hidden="true">&#8964;</span></span></summary><div class="chapter-lessons">`);
    for (const s of a.subtopics) {
      const head = `<section class="subtopic${s.coming ? ' subtopic-coming' : ''}" id="${s.id}" aria-labelledby="${s.id}-title"><h3 class="subtopic-title" id="${s.id}-title">${s.title}</h3><p class="chapter-guidance">${s.line}</p>`;
      if (s.coming) { out.push(`${head}<span class="lesson-unavailable">Coming</span></section>`); continue; }
      const parts = [head, `<p class="chapter-guidance">Open source: ${sourceLink(s.source, 'topic-source-link')}.</p>`];
      if (reviewTopics.has(s.id)) parts.push(`<p class="chapter-guidance"><a class="chapter-review" href="./review.html?chapter=${s.id}">Review this subtopic</a></p>`);
      for (const slug of s.lessons) { if (!cards.has(slug)) throw new Error('no lesson card for ' + slug); parts.push(cards.get(slug)); used.add(slug); }
      out.push(parts.join('\n') + '</section>');
    }
    out.push('</div></details>');
  }
  for (const slug of cards.keys()) if (!used.has(slug)) throw new Error('lesson card not assigned to a subtopic: ' + slug);
  const fresh = `<section class="course-section" id="topics"><div class="container"><div class="section-label">02 / SUBJECT MAP</div><h2>What we'll explore<span class="period">.</span></h2><p class="section-copy">${['Two', 'Three', 'Four', 'Five', 'Six', 'Seven'][AREAS.length - 2] ?? AREAS.length} topic areas, in the order the material builds. Expand an area to see its subtopics; each subtopic links an open source and its interactive lessons, and most link a mixed review.</p><div class="chapter-catalog" aria-label="Course lessons by topic area">\n${out.join('\n')}\n</div><p class="topic-guide">Keyboard: <kbd>Tab</kbd> to a topic area, then <kbd>Enter</kbd> or <kbd>Space</kbd> to expand. No JavaScript required.</p><div class="note-row"><span aria-hidden="true">&#9432;</span> Subtopics marked “Coming” have no lesson yet; lessons are added subtopic by subtopic.</div></div></section>`;
  return html.replace(sec, () => fresh);
}

export function applyReview(html) {
  const fs = one(html, /(<fieldset class="chapter-checks"><legend>Draw problems from<\/legend>)[\s\S]*?(<\/fieldset>)/, 'review fieldset');
  const rows = AREAS.filter(a => a.subtopics.some(s => reviewTopics.has(s.id))).map(a =>
    `          <p class="chapter-area">${a.number} ${a.title}</p>\n` + a.subtopics.filter(s => reviewTopics.has(s.id)).map(s =>
      `          <label class="chapter-check" for="ch-${s.id}"><input type="checkbox" id="ch-${s.id}" checked> ${s.title}</label>`).join('\n')).join('\n');
  return html.replace(fs[0], () => `${fs[1]}\n${rows}\n      ${fs[2]}`);
}

export function applyReference(html) {
  const start = html.indexOf('<nav class="ref-toc"'), end = html.lastIndexOf('</main>');
  if (start < 0 || end < start) throw new Error('reference body not found');
  const body = html.slice(start, end), entries = new Map();
  for (const [art, lesson] of body.matchAll(/<article class="ref-entry" id="ref-[\w-]+" data-lesson="([\w-]+)">[\s\S]*?<\/article>/g)) {
    if (!entries.has(lesson)) entries.set(lesson, []); entries.get(lesson).push(art);
  }
  const placed = new Set(), toc = [], out = [];
  for (const a of AREAS) {
    const subs = a.subtopics.filter(s => s.lessons.some(l => entries.has(l))); if (!subs.length) continue;
    toc.push(`<li><a href="#ref-area-${a.id}">${a.number} ${a.title}</a><ul>${subs.map(s => `<li><a href="#ref-${s.id}">${s.title}</a></li>`).join('')}</ul></li>`);
    out.push(`    ${aliasSpans(a, 'ref-')}<h2 class="ref-area" id="ref-area-${a.id}">${a.number} ${a.title}</h2>`);
    for (const s of subs) {
      out.push(`    <section class="ref-chapter" id="ref-${s.id}" aria-labelledby="ref-${s.id}-title">\n      <h3 id="ref-${s.id}-title">${s.title}</h3>`);
      for (const l of s.lessons) for (const art of entries.get(l) ?? []) {
        placed.add(l);
        const meta = one(art, /<p class="ref-meta">([\s\S]*?)<\/p>/, 'ref-meta')[1];
        const links = meta.replace(/^(?:<span class="ref-cite">[\s\S]*?<\/span>(?:; )?)+ · /, '').split(' · ').filter(x => !x.startsWith('<a class="ref-source"'));
        const lesson = links.filter(x => x.startsWith('<a class="ref-lesson"')), rest = links.filter(x => !x.startsWith('<a class="ref-lesson"'));
        if (lesson.length !== 1) throw new Error('entry without a single lesson link: ' + art.slice(0, 80));
        const fresh = [lesson[0], `<a class="ref-source" href="${s.source.url}" rel="noopener noreferrer">${s.source.title.replace(/<\/?em>/g, '')}</a>`, ...rest].join(' · ');
        out.push('        ' + art.replace(meta, () => fresh));
      }
      out.push('    </section>');
    }
  }
  for (const l of entries.keys()) if (!placed.has(l)) throw new Error('reference entry not assigned to a subtopic: ' + l);
  const fresh = `<nav class="ref-toc" aria-label="Topics"><ul>${toc.join('')}</ul></nav>\n${out.join('\n')}\n  `;
  return html.slice(0, start) + fresh + html.slice(end);
}

/** Lesson pages in course-map order: every published lesson of every subtopic, area by area. */
export const SEQUENCE = SUBTOPICS.flatMap(s => s.lessons);
export const NAV_OPEN = '<!-- lesson-sequence -->', NAV_CLOSE = '<!-- /lesson-sequence -->';
const lessonTitle = slug => { const m = read(`visualizations/${slug}.html`).match(/<h1>([\s\S]*?)<span class="period">/); if (!m) throw new Error('no h1 in ' + slug); return m[1].trim(); };
export function renderNav(slug) {
  const i = SEQUENCE.indexOf(slug); if (i < 0) throw new Error('not in the course map: ' + slug);
  const parts = [];
  if (i > 0) parts.push(`<span>Builds on: <a href="./${SEQUENCE[i - 1]}.html" rel="prev">${lessonTitle(SEQUENCE[i - 1])}</a></span>`);
  if (i < SEQUENCE.length - 1) parts.push(`<span>Next: <a href="./${SEQUENCE[i + 1]}.html" rel="next">${lessonTitle(SEQUENCE[i + 1])}</a></span>`);
  return `${NAV_OPEN}<nav class="lesson-sequence" aria-label="Lesson sequence">${parts.join('')}</nav>${NAV_CLOSE}`;
}
export function applyNav(html, slug) {
  const block = renderNav(slug), a = html.indexOf(NAV_OPEN);
  if (a >= 0) { const b = html.indexOf(NAV_CLOSE, a); if (b < 0) throw new Error('unclosed sequence block in ' + slug); return html.slice(0, a) + block + html.slice(b + NAV_CLOSE.length); }
  const m = html.indexOf('</main>'); if (m < 0 || html.indexOf('</main>', m + 1) >= 0) throw new Error('need exactly one </main> in ' + slug);
  return html.slice(0, m) + '  ' + block + '\n  ' + html.slice(m);
}

export async function buildCourse(check=false) {
  const root=fileURLToPath(site), walk=d=>readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
  const before=new Map(walk(root).filter(f=>f.endsWith('.html')).map(f=>[path.relative(root,f).split(path.sep).join('/'),readFileSync(f,'utf8')]));
  const files=new Map(before);
  for (const [f, fn] of [['index.html', applyIndex], ['review.html', applyReview], ['reference.html', applyReference], ...SEQUENCE.map(slug => [`visualizations/${slug}.html`, h => applyNav(h, slug)])]) files.set(f,fn(files.get(f)));
  const generated=buildNavigation(files); generated.set('search-index.json',await buildIndex(root,generated));
  const stale=[];
  for(const [f,html]of generated){const previous=before.get(f)??(f==='search-index.json'?readFileSync(new URL(f,site),'utf8'):undefined);if(previous!==html){stale.push(f);if(!check)writeFileSync(new URL(f,site),html);}}
  if(check&&stale.length)throw new Error('stale: '+stale.join(', '));
  return stale;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  buildCourse(process.argv.includes('--check')).then(stale=>console.log(`course pages current; ${stale.length} file(s) updated`)).catch(e=>{console.error(e.message);process.exitCode=1;});
}
