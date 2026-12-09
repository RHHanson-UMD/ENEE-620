// Shared compact course indexes and same-origin federation; normalization remains independently checked.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {buildIndex} from '../scripts/build-search-index.js';
import {normalize,queryTokens,prepare,search,countText,readState,writeState,mergeAndRank,loadCourseIndexes,validIndex,COURSE_BASES} from '../site/visualizations/search-engine.js';
import {checkLinks,checkLabels,checkScriptIds} from './lib/static-checks.js';
import {COURSE} from '../scripts/lib/course-map.mjs';
const site=fileURLToPath(new URL('../site/',import.meta.url));
const read=f=>readFileSync(new URL(`../site/${f}`,import.meta.url),'utf8');
const raw=read('search-index.json'),data=JSON.parse(raw);

test('shared index is deterministic, compact and covers each lesson plus every study tool',async()=>{
 assert.equal(raw,await buildIndex(site));assert.ok(validIndex(data));assert.deepEqual(Object.keys(data).sort(),['base','course','entries']);assert.equal(data.course,'ENEE 620');assert.equal(data.base,'/ENEE-620/');
 assert.deepEqual(data.entries.map(e=>e.url),[...COURSE.PATH.map(x=>x.href),'study-guide.html','review.html','reference.html','mastery.html','resources.html']);
 for(const x of COURSE.PATH)assert.equal(data.entries.find(e=>e.url===x.href).area,COURSE.AREAS.find(a=>a.id===x.area).title,x.href);
 for(const entry of data.entries){assert.deepEqual(Object.keys(entry).sort(),['area','text','title','url']);assert.ok(entry.title&&entry.area);assert.ok(entry.text.length<=400);assert.ok(existsSync(new URL('../site/'+entry.url,import.meta.url)));assert.doesNotMatch(entry.text,/<[^>]+>|lectures-\d/);}
 assert.ok(raw.endsWith('\n')&&!raw.includes('\r'));
});
test('normalization handles Greek, symbols, accents, punctuation and repeated query words',()=>{
 assert.equal(normalize('σ-Field'),'sigma field');assert.equal(normalize('Borel–Cantelli'),'borel cantelli');assert.equal(normalize('Xₙ ⇒ X'),'xn implies x');assert.equal(normalize('E|X|² ≤ ∞'),'e x 2 le infinity');assert.deepEqual(queryTokens('jensen Jensen gap'),[['jensen'],['gap']]);
 const typed=mergeAndRank([data],'σ-field'),spelled=mergeAndRank([data],'sigma field');assert.deepEqual(typed,spelled);assert.ok(typed.some(e=>e.url.endsWith('sigma-fields-event-limits.html')));
});
test('every word is required; title matches precede body matches; ties keep source order',()=>{
 const indexes=[{course:'A',base:'/A/',entries:[{title:'Other',url:'other.html',area:'Foundations',text:'Jensen gap'},{title:'Jensen',url:'first.html',area:'Foundations',text:'gap'}]},{course:'B',base:'/B/',entries:[{title:'Jensen',url:'second.html',area:'Models',text:'gap'}]}];
 assert.deepEqual(mergeAndRank(indexes,'jensen').map(e=>[e.course,e.url]),[['A','/A/first.html'],['B','/B/second.html'],['A','/A/other.html']]);assert.deepEqual(mergeAndRank(indexes,'jensen nonexistent'),[]);assert.deepEqual(mergeAndRank(indexes,''),[]);
 assert.deepEqual(search(prepare([{id:'a',title:'Other',text:'Jensen'},{id:'b',title:'Jensen'}]),'jensen').map(r=>r.id),['b','a']);
});
test('peer index failures are skipped and local preview never fetches other course bases',async()=>{
 const peer={course:'ENEE 630',base:'/ENEE-630/',entries:[{title:'Projection',url:'lesson.html',area:'Signals',text:'vectors'}]},calls=[];
 const fetcher=async url=>{calls.push(url);if(url==='./search-index.json')return data;if(url==='/ENEE-630/search-index.json')return peer;throw Error('missing');};
 const all=await loadCourseIndexes(fetcher,{scope:'all',hostname:'rhhanson-umd.github.io'});assert.deepEqual(all.indexes,[data,peer]);assert.equal(all.note,'Some courses could not be searched.');assert.deepEqual(calls,['./search-index.json','/ENEE-630/search-index.json','/ENEE-641/search-index.json']);
 calls.length=0;const local=await loadCourseIndexes(fetcher,{scope:'all',hostname:'localhost'});assert.deepEqual(calls,['./search-index.json']);assert.deepEqual(local.indexes,[data]);assert.match(local.note,/only the local index/);assert.deepEqual(COURSE_BASES,['/ENEE-620/','/ENEE-630/','/ENEE-641/']);
 assert.equal(validIndex({...data,entries:[{title:'Unsafe',url:'../outside.html',area:'a',text:'x'}]}),false);
});
test('search UI keeps accessible controls, URL query and explicit scope',()=>{
 for(const check of [checkLinks,checkLabels,checkScriptIds])assert.deepEqual(check(site).filter(p=>p.startsWith('search.html')),[]);
 const html=read('search.html');assert.match(html,/label for="sr-scope"/);assert.match(html,/>This course<\/option>/);assert.match(html,/>All courses<\/option>/);assert.match(html,/id="sr-note"[^>]*role="status"/);assert.match(html,/<noscript>/);
 assert.equal(countText('',0,0),'Type a word or phrase to search.');assert.equal(countText('x',0,0),'No matches.');assert.equal(countText('x',1,1),'1 match.');
 const state={q:'σ-field  ',kind:'section',chapter:'probability-spaces'};assert.deepEqual(readState(writeState(state)),{...state,q:'σ-field'});
});
test('controller searches, switches scope, updates URL and recovers from an unavailable local index',async()=>{
 const el=id=>({id,value:'',innerHTML:'',textContent:'',hidden:false,listeners:{},addEventListener(t,f){this.listeners[t]=f;},focus(){}});
 const E=Object.fromEntries(['sr-q','sr-scope','sr-results','sr-count','sr-empty','sr-note','sr-form','sr-clear'].map(i=>[i,el(i)])),urls=[];
 Object.assign(globalThis,{document:{getElementById:id=>E[id]??null},location:{search:'?q=jensen&scope=all',pathname:'/ENEE-620/search.html',hostname:'localhost'},history:{replaceState:(a,b,u)=>urls.push(u)}});
 try{const {start}=await import('../site/visualizations/search.js');await start(async()=>data);assert.equal(E['sr-q'].value,'jensen');assert.equal(E['sr-scope'].value,'all');assert.match(E['sr-results'].innerHTML,/ENEE 620/);assert.match(E['sr-results'].innerHTML,/\/ENEE-620\/visualizations\/jensen-inequality.html/);assert.match(E['sr-note'].textContent,/local index/);assert.equal(urls.at(-1),'/ENEE-620/search.html?q=jensen&scope=all');await start(async()=>{throw Error('offline');});assert.match(E['sr-count'].textContent,/could not be loaded/);}finally{for(const k of ['document','location','history'])delete globalThis[k];}
});
