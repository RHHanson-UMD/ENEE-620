// Owner decision: lessons are listed oldest first, so lecture 1 comes first when scrolling.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CHAPTERS,LESSONS} from '../site/visualizations/review-registry.js';

const read=f=>readFileSync(new URL('../site/'+f,import.meta.url),'utf8');
const index=read('index.html');
const groups=[...index.matchAll(/<details class="chapter-group" id="([\w-]+)">([\s\S]*?)<\/details>/g)].map(([,id,body])=>({id,slugs:[...body.matchAll(/demo-btn" href="\.\/visualizations\/([a-z-]+)\.html"/g)].map(m=>m[1])}));
const lectureGroups=groups.filter(g=>g.id.startsWith('lectures-'));
const range=id=>id.match(/lectures-(\d+)-(\d+)/).slice(1).map(Number);

test('index: lecture groups run oldest first, from Lecture 1, with the roadmap last',()=>{
 assert.equal(lectureGroups[0].id,'lectures-1-4');
 for(let i=1;i<lectureGroups.length;i++)assert.ok(range(lectureGroups[i-1].id)[1]<range(lectureGroups[i].id)[0],lectureGroups[i-1].id+' before '+lectureGroups[i].id);
 assert.ok(index.indexOf('id="future-roadmap"')>index.lastIndexOf('id="lectures-'),'roadmap after the lecture groups');
});

test('index: within a group, lessons run by the earliest lecture they cite in that group',()=>{
 for(const g of lectureGroups){const [a,b]=range(g.id);
  const key=s=>{const L=[...read(`visualizations/${s}.html`).matchAll(/Lecture (\d+)/g)].map(m=>+m[1]),inr=L.filter(x=>x>=a&&x<=b);return [inr.length?Math.min(...inr):Math.min(...L),Math.max(...L)];};
  const ks=g.slugs.map(key);
  for(let i=1;i<ks.length;i++)assert.ok(ks[i-1][0]<ks[i][0]||(ks[i-1][0]===ks[i][0]&&ks[i-1][1]<=ks[i][1]),`${g.id}: ${g.slugs[i-1]} before ${g.slugs[i]}`);
 }
});

test('review registry and reference sheet follow the index order',()=>{
 assert.deepEqual(CHAPTERS.map(c=>c.id),lectureGroups.map(g=>g.id));
 const listed=lectureGroups.flatMap(g=>g.slugs);
 const reg=LESSONS.map(L=>L.slug);assert.deepEqual(reg.filter(s=>listed.includes(s)),listed.filter(s=>reg.includes(s)));
 const ref=read('reference.html');
 assert.deepEqual([...ref.matchAll(/<li><a href="#ref-([\w-]+)">/g)].map(m=>m[1]),lectureGroups.map(g=>g.id),'contents bar');
 const seen=[...ref.matchAll(/data-lesson="([a-z-]+)"/g)].map(m=>m[1]).filter((s,i,a)=>a.indexOf(s)===i);
 assert.deepEqual(seen,listed.filter(s=>seen.includes(s)),'entries in lesson order');
});
