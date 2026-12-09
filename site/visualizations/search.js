// Same-origin course search. Static indexes only; failed peer courses are skipped.
import {mergeAndRank,loadCourseIndexes,escapeHtml,countText} from './search-engine.js';
import {AREAS,resolveTopic} from './course-plan.js';
export const LIMIT=50;
export function topicChoice(id,valid){if(!id)return '';if(valid.has(id))return id;const subs=resolveTopic(id);if(subs.length===1&&valid.has(subs[0]))return subs[0];const areas=new Set(subs.map(s=>AREAS.find(a=>a.subtopics.some(t=>t.id===s))?.id));return areas.size===1&&valid.has([...areas][0])?[...areas][0]:'';}
export async function start(fetcher=fetch){
 const $=id=>document.getElementById(id),q=$('sr-q'),scope=$('sr-scope'),list=$('sr-results'),count=$('sr-count'),empty=$('sr-empty'),note=$('sr-note');
 const state=new URLSearchParams(location.search);q.value=state.get('q')||'';scope.value=state.get('scope')==='all'?'all':'course';let ticket=0;
 const render=async()=>{const request=++ticket;let data;try{data=await loadCourseIndexes(fetcher,{scope:scope.value,hostname:location.hostname});}catch{if(request===ticket){count.textContent='The search index could not be loaded. Browse Topics instead.';list.innerHTML='';note.textContent='';}return;}if(request!==ticket)return;
  const results=mergeAndRank(data.indexes,q.value),shown=results.slice(0,LIMIT);
  list.innerHTML=shown.map(r=>`<li class="sr-item"><p class="sr-title"><a class="inline-link" href="${escapeHtml(r.url)}">${escapeHtml(r.title)}</a></p><p class="sr-meta">${escapeHtml(r.course)} · ${escapeHtml(r.area)}</p><p class="sr-text">${escapeHtml(r.text)}</p></li>`).join('');
  count.textContent=countText(q.value,results.length,shown.length);empty.hidden=!(q.value.trim()&&!results.length);note.textContent=data.note;
  const p=new URLSearchParams();if(q.value.trim())p.set('q',q.value.trim());if(scope.value==='all')p.set('scope','all');history.replaceState(null,'',location.pathname+(p.size?'?'+p:''));
 };
 $('sr-form').addEventListener('submit',ev=>{ev.preventDefault();render();});q.addEventListener('input',render);scope.addEventListener('change',render);$('sr-clear').addEventListener('click',()=>{q.value='';scope.value='course';render();q.focus();});await render();
}
if(typeof document!=='undefined'&&document.getElementById('sr-form'))start();
