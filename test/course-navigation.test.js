import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {COURSE} from '../scripts/lib/course-map.mjs';
import {buildNavigation,sourceLinks} from '../scripts/build-course-navigation.mjs';
import {checkLinks,idsOf} from './lib/static-checks.js';
const {AREAS,SUBTOPICS}=COURSE;
const root=fileURLToPath(new URL('../site/',import.meta.url));
const walk=d=>readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
const pages=new Map(walk(root).filter(f=>f.endsWith('.html')).map(f=>[path.relative(root,f).split(path.sep).join('/'),readFileSync(f,'utf8')]));
const labels=nav=>[...nav.matchAll(/<a\b[^>]*>(.*?)<\/a>/g)].map(m=>m[1]);

test('every page has one uniform generated primary header and study-tools bar',()=>{
 let canonical;
 for(const [file,html]of pages){
  const blocks=[...html.matchAll(/<!-- site-nav -->([\s\S]*?)<!-- \/site-nav -->/g)];assert.equal(blocks.length,1,file);
  const block=blocks[0][1],primary=block.match(/<nav class="site-nav"[^>]*>([\s\S]*?)<\/nav>/)[1],tools=block.match(/<nav class="study-tools[^>]*>([\s\S]*?)<\/nav>/)[1];
  assert.deepEqual(labels(primary),['Topics','Study guide','Resources','Search','All courses'],file);assert.deepEqual(labels(tools),['Mixed review','Reference sheet','Mastery checks'],file);
  for(const [,href]of primary.matchAll(/href="([^"]+)"/g))assert.ok(!href.startsWith('#'),file);
  const normalized=block.replace(/ aria-current="page"/g,'').replace(/href="([^"]+)"/g,(_,href)=>`href="${new URL(href,'https://example.test/ENEE-620/'+file).href}"`);
  canonical??=normalized;assert.equal(normalized,canonical,file);
  assert.doesNotMatch(html,/Learning path|href="#path"|id="path"/i,file);
  assert.doesNotMatch(html,/https:\/\/rhhanson-umd.github.io\/(?:resources.html|#resources)/,file);
  for(const [,href,label]of html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>(Resources|References)<\/a>/g))assert.equal(new URL(href,'https://example.test/ENEE-620/'+file).pathname,'/ENEE-620/resources.html',file+label);
  assert.match(html,/<a[^>]*class="skip-link"|<a[^>]*href="#main"[^>]*class="skip-link"/,file);assert.match(html,/id="theme-toggle"/,file);
 }
});
test('study guide and mastery follow exactly the index topic order; all internal links resolve',()=>{
 const index=pages.get('index.html'),guide=pages.get('study-guide.html'),mastery=pages.get('mastery.html');
 const topics=[...index.matchAll(/<section class="subtopic[^"]*" id="([^"]+)"/g)].map(m=>m[1]);
 const lessonTopics=[...index.matchAll(/<section class="subtopic" id="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(topics,SUBTOPICS.map(s=>s.id));assert.deepEqual(lessonTopics,SUBTOPICS.filter(s=>s.status==='lesson').map(s=>s.id));
 assert.deepEqual([...guide.matchAll(/data-topic="([^"]+)"/g)].map(m=>m[1]),topics);
 // Outline topics carry no mastery checks; every lesson topic keeps its mastery section and anchor.
 assert.deepEqual([...mastery.matchAll(/class="mastery-topic" id="([^"]+)"/g)].map(m=>m[1]),lessonTopics);
 assert.deepEqual([...guide.matchAll(/class="study-area" id="guide-([^"]+)"/g)].map(m=>m[1]),AREAS.map(a=>a.id));
 for(const s of SUBTOPICS){const row=guide.match(new RegExp(`<article class="study-topic" data-topic="${s.id}">([\\s\\S]*?)</article>`))[1];
  if(s.status==='outline'){assert.deepEqual(labels(row),['Outline','Reference'],s.id);assert.ok(row.includes(`href="./topics/${s.id}.html"`)&&row.includes(`href="./reference.html#ref-${s.id}"`),s.id);assert.ok(!idsOf(mastery).includes(s.id),s.id);continue;}
  assert.deepEqual(labels(row),['Lesson','Practice','Reference','Mastery']);assert.ok(row.includes(`review.html?chapter=${s.id}`));assert.ok(idsOf(mastery).includes(s.id));}
 assert.deepEqual(checkLinks(root),[]);
});
test('mastery relocation preserves all eighty-three distinct items and their persistent storage keys',()=>{
 const data=JSON.parse(readFileSync(new URL('../content/mastery.json',import.meta.url),'utf8')).items,mastery=pages.get('mastery.html'),ref=pages.get('reference.html');
 assert.equal(data.length,83);assert.equal(new Set(data.map(m=>m.id)).size,83);assert.equal((mastery.match(/data-mastery=/g)||[]).length,83);assert.doesNotMatch(ref,/data-mastery=/);assert.match(ref,/id="mastery"[\s\S]*?Mastery checks have moved to their own page/);
 for(const item of data){assert.ok(mastery.includes(`data-mastery="${item.id}"`));assert.ok(ref.includes(`id="can-${item.id}"`));const label=mastery.match(new RegExp(`data-mastery="${item.id}">([^<]+)</label>`))[1].trim();const decode=s=>s.replaceAll('&amp;','&').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&quot;','"');assert.equal(decode(label),item.text);}
});
test('Resources includes every cited third-party source with its registry licence; unknown links fail',()=>{
 const resources=pages.get('resources.html'),registry=JSON.parse(readFileSync(new URL('../content/open-sources.json',import.meta.url),'utf8')).sources;
 for(const [file,html]of pages){if(file==='resources.html')continue;for(const source of sourceLinks(html)){const r=registry.find(r=>r.url===source.url);assert.ok(r,file+source.url);assert.ok(resources.includes(`href="${source.url}"`),source.url);assert.ok(resources.includes(r.license));}}
 assert.match(resources,/Cover artwork created by the site owner\./);
 assert.equal((resources.match(/<section id="textbooks">[\s\S]*?<\/section>/)[0].match(/<li>/g)||[]).length,6);
 const broken=new Map(pages);broken.set('visualizations/probability-spaces.html',pages.get('visualizations/probability-spaces.html').replace('</main>','<a href="https://unknown.example/book">New book</a></main>'));assert.throws(()=>buildNavigation(broken),/missing open-sources.json/);
});
test('course generator and the standalone search generator report current output',()=>{
 execFileSync(process.execPath,['scripts/build-sequence.mjs','--check'],{cwd:path.resolve(root,'..')});execFileSync(process.execPath,['scripts/build-search-index.js','--check'],{cwd:path.resolve(root,'..')});
 const generated=buildNavigation(pages);for(const [file,text]of generated)assert.equal(text,pages.get(file),file);
 const again=buildNavigation(generated);for(const [file,text]of again)assert.equal(text,generated.get(file),file);
});
