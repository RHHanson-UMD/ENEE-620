// The ENEE 620 course map, derived from content/course-plan.json (order, parts, topics, lesson pages) and
// content/course-cards.json (display labels for open sources and the earlier ids kept as aliases; no order of its own).
// Parts are the topic areas and topics are their subtopics; a lesson topic lists its lesson pages, an outline topic has
// a generated page under site/topics/. The shapes below are the ones the course generators have always used.
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {coursePlan,loadSources,outlineHref,pageOf} from './plan.mjs';
const ROOT=fileURLToPath(new URL('../../',import.meta.url));
const LESSON=/^visualizations\/([a-z0-9-]+)\.html$/;
/** HTML escape for plan text (plain text in the JSON). */
export const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export const loadCards=(root=ROOT)=>JSON.parse(readFileSync(path.join(root,'content/course-cards.json'),'utf8'));

/** The textbook line for a topic, as plain text (empty without a textbook; no ENEE 620 topic has one). */
export function textbookText(plan,t){
 if(!t.textbook)return '';
 const book=plan.textbooks.find(b=>b.id===t.textbook.id);
 return `Textbook: ${(book.short??book.citation).replace(/\.$/,'')}, ${t.textbook.section}.`;
}

/** Build the course map. Throws when the card file and the plan disagree. */
export function courseMap(plan=coursePlan,cards=loadCards(),sources=loadSources()){
 const fail=m=>{throw new Error('course-cards: '+m);};
 const registry=new Map(sources.sources.map(s=>[s.url,s]));
 const source=url=>{
  const s=registry.get(url);if(!s)fail(`source not registered: ${url}`);
  const c=cards.sources?.[url];
  return {url,title:c?.label??escape(s.title),license:c?.licence??s.license};
 };
 for(const url of Object.keys(cards.sources??{}))if(!registry.has(url))fail(`label for an unregistered source ${url}`);
 const AREAS=plan.parts.map((p,i)=>({id:p.id,number:String(i+1).padStart(2,'0'),title:escape(p.title),subtopics:p.topics.map(t=>{
  const lessons=t.status==='lesson'?t.pages.map(entry=>{const href=pageOf(t,entry).href,m=LESSON.exec(href);if(!m)fail(`${t.id}: lesson pages live in visualizations/: ${href}`);return m[1];}):[];
  return {id:t.id,title:escape(t.title),line:escape(t.summary),status:t.status,href:t.status==='lesson'?`visualizations/${lessons[0]}.html`:outlineHref(t.id),
   textbook:escape(textbookText(plan,t)),source:source(t.sources[0]),sources:t.sources.map(source),lessons};
 })}));
 const SUBTOPICS=AREAS.flatMap(a=>a.subtopics.map(s=>({...s,area:a.id,areaTitle:a.title})));
 const ids=new Set([...AREAS.map(a=>a.id),...SUBTOPICS.map(s=>s.id)]);
 const ALIASES=cards.aliases??{};
 for(const [old,list] of Object.entries(ALIASES)){
  if(ids.has(old))fail(`alias ${old} is also a current id`);
  if(!Array.isArray(list)||!list.length)fail(`alias ${old} names no subtopic`);
  for(const id of list)if(!SUBTOPICS.some(s=>s.id===id&&s.status==='lesson'))fail(`alias ${old} → ${id}, which is not a lesson subtopic`);
 }
 /** Lesson pages (slugs) in plan order. */
 const SEQUENCE=SUBTOPICS.flatMap(s=>s.lessons);
 /** The reading path in plan order: every lesson page and every outline page (site paths). */
 const PATH=SUBTOPICS.flatMap(s=>s.status==='lesson'?s.lessons.map(l=>({href:`visualizations/${l}.html`,subtopic:s.id,area:s.area,status:'lesson'}))
  :[{href:s.href,subtopic:s.id,area:s.area,status:'outline'}]);
 return {plan,AREAS,SUBTOPICS,SEQUENCE,PATH,ALIASES};
}
export const COURSE=courseMap();
