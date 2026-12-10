// The site carries no calendar dates and no lecture or lesson numbers: pages follow the course map instead.
// by material progression instead. Citation years such as "(2015)" are fine.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {join,relative,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {prohibitedWording} from './lib/outline-wording.js';

const site=fileURLToPath(new URL('../site/',import.meta.url));
const SCANNED=new Set(['.html','.js','.mjs','.json','.css','.md','.svg','.xml','.webmanifest']);
// Generated build information may carry a date; list any such file here explicitly.
const EXCLUDED=new Set([]);
const MONTH='(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
export const PATTERNS=[
 ['month and day',new RegExp(`\\b${MONTH}\\.? \\d{1,2}\\b|\\b\\d{1,2} ${MONTH}\\b`)],
 ['numeric date',/\b20\d\d-\d\d-\d\d\b|\b\d{1,2}\/\d{1,2}\/20\d\d\b/],
 ['lecture number',/\blectures? ?\d/i],
 ['lesson number',/\blessons? ?\d/i],
 ['class number',/\bclass ?\d/i],
 ['lecture of',/\blecture of\b/i],
 ['updated stamp',/\b(?:last )?updated:? (?:on )?\d/i],
];
const walk=d=>readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(d,e.name)):[join(d,e.name)]);

test('patterns flag dates and lecture numbers but allow citation years and counts',()=>{
 const hit=s=>PATTERNS.some(([,re])=>re.test(s));
 for(const bad of ['October 15','Sept. 3','3 Dec','Lecture 23','lesson 4','Class1','the lecture of the day','2026-11-24','Last updated 12/06/2026'])assert.ok(hit(bad),bad);
 for(const good of ['Qadeer et al. (2015)','CLRS Chapter 24','2 lessons','Mayer 2','Decision tree','Section 35.5','a class of graphs'])assert.ok(!hit(good),good);
});

test('no page, script or data file carries a date or a lecture or lesson number',()=>{
 const offenders=[];
 for(const path of walk(site)){
  const rel=relative(site,path);
  if(!SCANNED.has(extname(path).toLowerCase())||EXCLUDED.has(rel))continue;
  readFileSync(path,'utf8').split('\n').forEach((line,i)=>{
   for(const [name,re] of PATTERNS){const m=line.match(re);if(m)offenders.push(`${rel}:${i+1}: ${name}: ${m[0]}`);}
  });
 }
 assert.deepEqual(offenders,[]);
});

test('section labels on the homepage carry no "NN / " numbering',()=>{
 const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
 const labels=[...html.matchAll(/class="section-label"[^>]*>([^<]*)</g)].map(m=>m[1].trim());
 assert.ok(labels.length>0,'index.html has no section labels');
 for(const label of labels)assert.doesNotMatch(label,/^\d+\s*\/\s/,label);
});

test('a numbered section label right after "Lesson" reads as a lesson number',()=>{
 assert.ok(prohibitedWording('<p>Lesson</p><div>03 / EXTRA RESOURCES</div>').length);
 assert.deepEqual(prohibitedWording('<p>Lesson</p><div>EXTRA RESOURCES</div>'),[]);
});
