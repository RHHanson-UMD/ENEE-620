// Search engine for search.html (issue #12): normalisation, matching, ranking, filtering and result markup.
// Pure functions, no DOM. The records come from search-index.json, built by scripts/build-search-index.js.

const GREEK = { α: 'alpha', β: 'beta', γ: 'gamma', δ: 'delta', ε: 'epsilon', ϵ: 'epsilon', ζ: 'zeta', η: 'eta', θ: 'theta', κ: 'kappa', λ: 'lambda', μ: 'mu', ν: 'nu', ξ: 'xi', π: 'pi', ρ: 'rho', σ: 'sigma', ς: 'sigma', τ: 'tau', φ: 'phi', ϕ: 'phi', χ: 'chi', ψ: 'psi', ω: 'omega' };
const SYMBOLS = { '≤': 'le', '≥': 'ge', '⇒': 'implies', '⟹': 'implies', '⇔': 'iff', '∩': 'intersection', '∪': 'union', '∈': 'in', '∞': 'infinity', '⊆': 'subset', '⊂': 'subset', '√': 'sqrt', '∫': 'integral', '∑': 'sum', '≠': 'ne', '≈': 'approx' };

/** Lower-cases, spells out Greek letters and common symbols, folds accents and sub/superscripts (Xₙ → xn), turns
 *  dashes and punctuation into spaces. */
export function normalize(s) {
  let t = String(s).toLowerCase().replace(/[α-ωϵϕς]/g, c => ` ${GREEK[c] ?? c} `).replace(/[≤≥⇒⟹⇔∩∪∈∞⊆⊂√∫∑≠≈]/g, c => ` ${SYMBOLS[c]} `);
  t = t.normalize('NFKD').replace(/[̀-ͯ]/g, '');
  t = t.replace(/[^a-z0-9]+/g, ' ');
  return t.trim();
}
export const tokens = s => (normalize(s) || '').split(' ').filter(Boolean);

/** Query tokens, each as a list of alternatives (currently just the token itself). */
export function queryTokens(q) {
  return [...new Set(tokens(q))].map(t => [t]);
}

/** Searchable fields of a record, strongest first. */
export function prepare(records) {
  return records.map((r, order) => ({ r, order, fields: [tokens(r.title), tokens(r.context ?? ''), tokens(`${r.text ?? ''} ${r.cite ?? ''}`)] }));
}
const WEIGHTS = [4, 2, 1];
const hit = (alts, toks) => toks.some(w => alts.some(a => (a.length < 2 ? w === a : w.startsWith(a))));

/** Every query token must match some field (as a word prefix; one-character tokens match whole words). A token
 *  scores the weight of the strongest field it matches, plus 1 when the query names every word of the title; ties
 *  keep index order. Returns [] for an empty query. */
export function search(prepared, q, { kind = '', chapter = '' } = {}) {
  const qt = queryTokens(q);
  if (!qt.length) return [];
  const allow = Array.isArray(chapter) ? chapter : chapter ? [chapter] : null; // one subtopic id, or a list of them
  const out = [];
  for (const p of prepared) {
    if (kind && p.r.kind !== kind) continue;
    if (allow && !allow.includes(p.r.chapter)) continue;
    let score = 0;
    for (const alts of qt) { const i = p.fields.findIndex(f => hit(alts, f)); if (i < 0) { score = -1; break; } score += WEIGHTS[i]; }
    if (score > 0 && p.fields[0].length && p.fields[0].every(w => qt.some(alts => alts.includes(w)))) score += 1; // the query names the whole title
    if (score > 0) out.push({ score, order: p.order, record: p.r });
  }
  return out.sort((a, b) => b.score - a.score || a.order - b.order).map(x => x.record);
}

export const KIND_LABELS = { lesson: 'Lesson', section: 'Lesson section', statement: 'Reference statement', mastery: 'Checklist line', refresher: 'Math Concepts refresher', outline: 'Outline, lesson not yet published' };
export const escapeHtml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clip = (s, n = 240) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** One result as an <li>. Outline records are never linked. */
export function resultHtml(r) {
  const e = escapeHtml, title = r.href ? `<a class="inline-link sr-link" href="${e(r.href)}">${e(r.title)}</a>` : `<span class="sr-unlinked">${e(r.title)}</span>`;
  const meta = [KIND_LABELS[r.kind], r.context, r.cite].filter(Boolean).map(e).join(' · ');
  const extra = r.review ? ` <a class="inline-link" href="${e(r.review)}">Practise this &rarr;</a>` : '';
  return `<li class="sr-item sr-${r.kind}"><p class="sr-title">${title}</p><p class="sr-meta">${meta}${extra}</p>${r.text ? `<p class="sr-text">${e(clip(r.text))}</p>` : ''}</li>`;
}

/** Status line for a result count. */
export function countText(q, n, shown) {
  if (!queryTokens(q).length) return 'Type a word or phrase to search.';
  if (!n) return 'No matches.';
  return `${n} match${n === 1 ? '' : 'es'}${shown < n ? `; showing the first ${shown}` : ''}.`;
}

/** URL state: ?q=…&type=…&chapter=… (empty values omitted). */
export function readState(search) {
  const p = new URLSearchParams(search);
  return { q: p.get('q') ?? '', kind: p.get('type') ?? '', chapter: p.get('chapter') ?? '' };
}
export function writeState({ q, kind, chapter }) {
  const p = new URLSearchParams();
  if (q.trim()) p.set('q', q.trim()); if (kind) p.set('type', kind); if (chapter) p.set('chapter', chapter);
  const s = p.toString(); return s ? `?${s}` : '';
}

/** All course indexes use this compact public schema. Never accept off-site result URLs. */
export const COURSE_BASES=['/ENEE-620/','/ENEE-630/','/ENEE-641/'];
export function validIndex(data){return Boolean(data&&typeof data.course==='string'&&/^\/[A-Za-z0-9-]+\/$/.test(data.base)&&Array.isArray(data.entries)&&data.entries.every(e=>['title','url','area','text'].every(k=>typeof e[k]==='string')&&e.text.length<=400&&/^[a-z0-9./-]+(?:#[a-z0-9-]+)?$/i.test(e.url)&&!e.url.startsWith('/')&&!e.url.split(/[\/#]/).includes('..')));}
export function mergeAndRank(indexes,query){
 const records=[];
 for(const data of indexes){if(!validIndex(data))continue;for(const entry of data.entries)records.push({...entry,course:data.course,url:data.base+entry.url});}
 const qt=queryTokens(query);if(!qt.length)return [];
 return records.map((r,order)=>{const title=tokens(r.title),body=tokens(r.area+' '+r.text);let score=0;for(const alternatives of qt){if(hit(alternatives,title))score+=4;else if(hit(alternatives,body))score+=1;else return null;}return {r,order,score};}).filter(Boolean).sort((a,b)=>b.score-a.score||a.order-b.order).map(x=>x.r);
}
export async function loadCourseIndexes(fetcher,{scope='course',hostname='rhhanson-umd.github.io'}={}){
 const get=async url=>{const result=await fetcher(url);if(result?.ok===false)throw new Error('Unavailable');const data=typeof result?.json==='function'?await result.json():result;if(!validIndex(data))throw new Error('Invalid index');return data;};
 const local=await get('./search-index.json');const indexes=[local];let missing=false;
 if(scope==='all'&&hostname==='rhhanson-umd.github.io')for(const base of COURSE_BASES){if(base===local.base)continue;try{indexes.push(await get(base+'search-index.json'));}catch{missing=true;}}
 return {indexes,note:scope==='all'&&hostname!=='rhhanson-umd.github.io'?'All courses searches only the local index in this preview.':missing?'Some courses could not be searched.':''};
}
