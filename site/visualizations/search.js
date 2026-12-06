// Controller for search.html: loads search-index.json and wires the form, filters, URL state and results.
import { prepare, search, resultHtml, countText, readState, writeState, KIND_LABELS, escapeHtml } from './search-engine.js';

export const LIMIT = 50;
const $ = id => document.getElementById(id);

export async function start(fetchIndex = () => fetch('./search-index.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })) {
  const q = $('sr-q'), kind = $('sr-type'), chapter = $('sr-chapter'), list = $('sr-results'), count = $('sr-count'), empty = $('sr-empty');
  let data;
  try { data = await fetchIndex(); } catch { count.textContent = 'The search index could not be loaded. Use the topic list on the course home instead.'; return; }
  kind.innerHTML = `<option value="">Everything</option>${Object.entries(KIND_LABELS).map(([k, l]) => `<option value="${k}">${escapeHtml(l)}</option>`).join('')}`;
  chapter.innerHTML = `<option value="">All chapters</option>${data.chapters.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.title)}</option>`).join('')}`;
  const prepared = prepare(data.records);
  const state = readState(location.search);
  q.value = state.q; if (KIND_LABELS[state.kind]) kind.value = state.kind; if (data.chapters.some(c => c.id === state.chapter)) chapter.value = state.chapter;
  const render = () => {
    const s = { q: q.value, kind: kind.value, chapter: chapter.value }, results = search(prepared, s.q, s), shown = results.slice(0, LIMIT);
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
