// Builds site/search-index.json for the search page (issue #12). It reads only published files in site/:
//   - index.html: the topic cards, in page order (published lessons and topic outlines);
//   - each published lesson page: its section headings and its Math Concepts refresher links;
//   - reference.html: subtopics, statements, open-source citations and "I can" checklist lines;
//   - visualizations/review-registry.js: which chapter each review lesson practises.
// No network. The output is deterministic (sorted keys, stable record order, LF line endings and a trailing
// newline); test/search.test.js rebuilds it and fails on any difference. Run: node scripts/build-search-index.js
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SUBTOPICS } from '../site/visualizations/course-map.js';

/** Section headings that are not searched: objectives, practice and source/scope. */
export const SKIP_SECTION_IDS = new Set(['goals-title', 'practice-title', 'source-title']);
const MATH_PREFIX = 'https://rhhanson-umd.github.io/math/';

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rarr: '→', larr: '←', nearr: '↗', ndash: '–', mdash: '—', hellip: '…', minus: '−', times: '×', le: '≤', ge: '≥', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”' };
export const decode = s => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENTITIES[e] ?? m));
/** Visible text of an HTML fragment: tags dropped (the decorative trailing period too), entities decoded, spaces collapsed. */
export const text = html => decode(html.replace(/<span class="period">\.<\/span>/g, '').replace(/<sub>/g, '_').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const sortKeys = o => Object.fromEntries(Object.keys(o).sort().map(k => [k, o[k]]));

/** Lesson cards and planned ("Coming") subtopics on the index, in page order. */
function cards(indexHtml) {
  return [...indexHtml.matchAll(/<article class="lesson-card">([\s\S]*?)<\/article>|<section class="subtopic subtopic-coming" id="([\w-]+)"[^>]*><h3[^>]*>([\s\S]*?)<\/h3><p class="chapter-guidance">([\s\S]*?)<\/p>/g)].map(([, card, coming, ctitle, cline]) => {
    if (coming) return { title: text(ctitle), blurb: text(cline), slug: null, chapter: coming };
    const title = text(card.match(/<h3>([\s\S]*?)<\/h3>/)[1]), blurb = text((card.match(/<p>([\s\S]*?)<\/p>/) || [, ''])[1]);
    const slug = (card.match(/href="\.\/visualizations\/([\w-]+)\.html"/) || [])[1] ?? null;
    return { title, blurb, slug };
  });
}

function reference(refHtml) {
  const chapters = [], entries = [];
  for (const [, id, body] of refHtml.matchAll(/<section class="ref-chapter" id="ref-([\w-]+)"[^>]*>([\s\S]*?)<\/section>/g)) {
    const sub = SUBTOPICS.find(s => s.id === id); if (!sub) throw new Error('reference section is not a course-map subtopic: ' + id);
    chapters.push({ area: sub.area, id, title: text(body.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)[1]) });
    for (const [, art] of body.matchAll(/(<article class="ref-entry"[\s\S]*?<\/article>)/g)) {
      const [, anchor, lesson] = art.match(/id="(ref-[\w-]+)" data-lesson="([\w-]+)"/);
      const st = art.match(/<p class="ref-statement"><strong>([\s\S]*?)<\/strong>([\s\S]*?)<\/p>/);
      entries.push({ anchor, lesson, chapter: id, lead: text(st[1]).replace(/\.$/, ''), statement: text(st[2]), can: text(art.match(/<label class="ref-can"[^>]*>([\s\S]*?)<\/label>/)[1]), cite: text(art.match(/<a class="ref-source"[^>]*>([\s\S]*?)<\/a>/)[1]) });
    }
  }
  return { chapters, entries };
}

/** Returns the index as the exact text written to site/search-index.json. */
export async function buildIndex(siteDir) {
  const read = f => readFileSync(join(siteDir, f), 'utf8');
  const { chapters, entries } = reference(read('reference.html'));
  const { LESSONS: REVIEW_LESSONS } = await import(pathToFileURL(resolve(siteDir, 'visualizations/review-registry.js')).href);
  const reviewChapter = new Map(REVIEW_LESSONS.map(l => [l.slug, l.chapter]));
  const refChapter = new Map(entries.map(e => [e.lesson, e.chapter]));
  const records = [], refreshers = new Map();
  let outline = 0;
  const list = cards(read('index.html'));
  const lessonTitle = new Map(list.filter(c => c.slug).map(c => [c.slug, c.title]));
  for (const c of list) {
    if (!c.slug) { records.push({ id: `outline:${++outline}`, kind: 'outline', title: c.title, text: c.blurb, href: null, chapter: c.chapter ?? null }); continue; }
    const chapter = SUBTOPICS.find(s => s.lessons.includes(c.slug))?.id ?? null, page = `./visualizations/${c.slug}.html`;
    const rec = { id: `lesson:${c.slug}`, kind: 'lesson', title: c.title, text: c.blurb, href: page, chapter };
    if (reviewChapter.has(c.slug)) rec.review = `./review.html?chapter=${reviewChapter.get(c.slug)}`;
    records.push(rec);
    const html = read(`visualizations/${c.slug}.html`);
    for (const [, id, h] of html.matchAll(/<h2 id="([^"]+)"[^>]*>([\s\S]*?)<\/h2>/g)) {
      if (SKIP_SECTION_IDS.has(id)) continue;
      records.push({ id: `section:${c.slug}#${id}`, kind: 'section', title: `${c.title} › ${text(h)}`, text: '', href: `${page}#${id}`, chapter });
    }
    for (const [, slug, t] of html.matchAll(/<a\b[^>]*href="https:\/\/rhhanson-umd\.github\.io\/math\/([\w-]+)\/"[^>]*>([\s\S]*?)<\/a>/g)) {
      if (!refreshers.has(slug)) refreshers.set(slug, { title: text(t), lessons: [] });
      const r = refreshers.get(slug); if (!r.lessons.includes(c.slug)) r.lessons.push(c.slug);
    }
    for (const e of entries.filter(e => e.lesson === c.slug)) {
      records.push({ id: `statement:${e.anchor.slice(4)}`, kind: 'statement', title: `${c.title} › ${e.lead}`, text: e.statement, cite: e.cite, href: `./reference.html#${e.anchor}`, chapter: e.chapter });
      records.push({ id: `mastery:${e.anchor.slice(4)}`, kind: 'mastery', title: e.can, text: '', context: c.title, href: `./reference.html#${e.anchor}`, chapter: e.chapter });
    }
  }
  for (const [slug, r] of refreshers) {
    const title = r.title.charAt(0).toUpperCase() + r.title.slice(1);
    records.push({ id: `refresher:${slug}`, kind: 'refresher', title, text: `Linked from: ${r.lessons.map(s => lessonTitle.get(s)).join('; ')}.`, href: `${MATH_PREFIX}${slug}/`, chapter: null, lessons: r.lessons });
  }
  for (const r of records) if (r.text === '') delete r.text; // headings and checklist lines carry no body text
  const lines = records.map(r => JSON.stringify(sortKeys(r)));
  return `{"chapters": ${JSON.stringify(chapters.map(sortKeys))},\n"records": [\n${lines.join(',\n')}\n],\n"version": 1}\n`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const site = fileURLToPath(new URL('../site/', import.meta.url));
  writeFileSync(join(site, 'search-index.json'), await buildIndex(site));
  console.log('wrote site/search-index.json');
}
