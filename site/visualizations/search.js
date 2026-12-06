// Controller for search.html: loads search-index.json and wires the form, filters, URL state and results.
import { prepare, search, resultHtml, countText, readState, writeState, KIND_LABELS, escapeHtml } from './search-engine.js';
import { AREAS, resolveTopic } from './course-map.js';

export const LIMIT = 50;
/** The filter to select for a ?chapter= value: itself when offered, else (for an old id) the one subtopic or area it
 *  now names, else all topics. */
export function topicChoice(id, valid) {
  if (!id) return '';
  if (valid.has(id)) return id;
  const subs = resolveTopic(id); if (subs.length === 1 && valid.has(subs[0])) return subs[0];
  const areas = new Set(subs.map(s => AREAS.find(a => a.subtopics.some(t => t.id === s))?.id));
  return areas.size === 1 && valid.has([...areas][0]) ? [...areas][0] : '';
}
const $ = id => document.getElementById(id);

export async function start(fetchIndex = () => fetch('./search-index.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })) {
  const q = $('sr-q'), kind = $('sr-type'), chapter = $('sr-chapter'), list = $('sr-results'), count = $('sr-count'), empty = $('sr-empty');
  let data;
  try { data = await fetchIndex(); } catch { count.textContent = 'The search index could not be loaded. Use the topic list on the course home instead.'; return; }
  kind.innerHTML = `<option value="">Everything</option>${Object.entries(KIND_LABELS).map(([k, l]) => `<option value="${k}">${escapeHtml(l)}</option>`).join('')}`;
  const known = new Set(data.chapters.map(c => c.id));
  chapter.innerHTML = `<option value="">All topics</option>${AREAS.filter(a => a.subtopics.some(s => known.has(s.id))).map(a => `<optgroup label="${escapeHtml(`${a.number} ${a.title}`)}"><option value="${escapeHtml(a.id)}">All of ${escapeHtml(a.title)}</option>${a.subtopics.filter(s => known.has(s.id)).map(s => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.title)}</option>`).join('')}</optgroup>`).join('')}`;
  const valid = new Set(AREAS.flatMap(a => a.subtopics.some(s => known.has(s.id)) ? [a.id, ...a.subtopics.filter(s => known.has(s.id)).map(s => s.id)] : []));
  const prepared = prepare(data.records);
  const state = readState(location.search);
  q.value = state.q; if (KIND_LABELS[state.kind]) kind.value = state.kind; chapter.value = topicChoice(state.chapter, valid);
  const render = () => {
    const s = { q: q.value, kind: kind.value, chapter: chapter.value }, results = search(prepared, s.q, { ...s, chapter: s.chapter ? resolveTopic(s.chapter) : '' }), shown = results.slice(0, LIMIT);
    list.innerHTML = shown.map(resultHtml).join('');
    count.textContent = countText(s.q, results.length, shown.length);
    empty.hidden = !(s.q.trim() && !results.length);
    history.replaceState(null, '', `${location.pathname}${writeState(s)}`);
  };
  $('sr-form').addEventListener('submit', ev => { ev.preventDefault(); render(); });
  q.addEventListener('input', render); kind.addEventListener('change', render); chapter.addEventListener('change', render);
  $('sr-clear').addEventListener('click', () => { kind.value = ''; chapter.value = ''; render(); q.focus(); });
  render();
}

if (typeof document !== 'undefined' && document.getElementById('sr-form')) start();
