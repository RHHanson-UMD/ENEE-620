// Writes the ENEE 620 course order from content/course-plan.json (the single source of order, read through
// scripts/lib/course-map.mjs) into the pages that carry it:
//   - index.html: the subject map (topic areas → subtopics → lesson cards or an outline card), with anchors for old ids;
//   - review.html: the practice checkboxes, one per subtopic that has a review lesson, grouped by area;
//   - reference.html: the table of contents and the entries regrouped by area and subtopic, each entry citing its
//     subtopic's open source; outline topics get a generated entry, and content that is not an entry fails the build;
//   - every lesson and outline page: a "Builds on / Next" bar linking its neighbours on the reading path;
//   - site/topics/: one generated page per outline topic (scripts/build-outlines.mjs);
//   - site/visualizations/course-plan.js: the course map the review and search pages read in the browser;
// then refreshes the shared navigation, study guide, mastery, Resources (scripts/build-course-navigation.mjs) and search.
// Lesson cards and reference entries are taken from the pages themselves, so the script only reorders them.
// Run: node scripts/build-sequence.mjs   (--check verifies without writing; exit 1 if anything is stale)
import {existsSync,mkdirSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {loadPlan,loadSources,validatePlan} from './lib/plan.mjs';
import {COURSE,courseMap,loadCards} from './lib/course-map.mjs';
import {buildNavigation} from './build-course-navigation.mjs';
import {buildIndex} from './build-search-index.js';
import {outlineOutput} from './build-outlines.mjs';
import {LESSONS} from '../site/visualizations/review-registry.js';

const ROOT=fileURLToPath(new URL('../',import.meta.url));
const reviewTopics=new Set(LESSONS.map(L=>L.chapter));
const sourceLink=(s,cls)=>`<a class="${cls}" href="${s.url}" rel="noopener noreferrer">${s.title}</a> (${s.license})`;
const plain=s=>s.replace(/<\/?em>/g,'');
const firstAreaOf=(map,ids)=>map.AREAS.find(a=>a.subtopics.some(s=>s.id===ids[0]));
const aliasSpans=(map,area,prefix='')=>Object.entries(map.ALIASES).filter(([,ids])=>firstAreaOf(map,ids)===area)
 .map(([old])=>`<span class="anchor-alias" id="${prefix}${old}" aria-hidden="true"></span>`).join('');
const plural=(n,w)=>`${n} ${w}${n===1?'':'s'}`;

function one(html,re,what){const m=html.match(re);if(!m)throw new Error(`${what} not found`);return m;}

export function applyIndex(html,map=COURSE){
 const sec=one(html,/<section class="course-section" id="topics">[\s\S]*?<div class="note-row">[\s\S]*?<\/div><\/div><\/section>/,'topics section')[0];
 const cards=new Map();
 for(const [card,slug] of sec.matchAll(/<article class="lesson-card">(?:(?!<\/article>)[\s\S])*?href="\.\/visualizations\/([\w-]+)\.html"[\s\S]*?<\/article>/g))cards.set(slug,card);
 const used=new Set(),out=[];
 for(const a of map.AREAS){
  const n=a.subtopics.reduce((k,s)=>k+s.lessons.length,0);
  out.push(aliasSpans(map,a),`<details class="chapter-group topic-area" id="${a.id}"><summary><span class="chapter-name"><span class="chapter-number">${a.number}</span><strong>${a.title}</strong></span><span class="chapter-count">${plural(n,'interactive')} <span class="chapter-chevron" aria-hidden="true">&#8964;</span></span></summary><div class="chapter-lessons">`);
  for(const s of a.subtopics){
   const outline=s.status==='outline';
   const head=`<section class="subtopic${outline?' subtopic-outline':''}" id="${s.id}" aria-labelledby="${s.id}-title"><h3 class="subtopic-title" id="${s.id}-title">${s.title}</h3><p class="chapter-guidance">${s.line}</p>`;
   const parts=[head,`<p class="chapter-guidance">Open source: ${s.sources.map(x=>sourceLink(x,'topic-source-link')).join('; ')}.</p>`];
   if(outline){
    parts.push(`<article class="lesson-card lesson-card-outline"><div class="lesson-copy"><span class="lesson-kicker">Outline</span><h3>${s.title}</h3><p>Summary and open sources.</p></div><a class="demo-btn outline-btn" href="./${s.href}">Open outline &rarr;</a></article>`);
    out.push(parts.join('\n')+'</section>');continue;
   }
   if(reviewTopics.has(s.id))parts.push(`<p class="chapter-guidance"><a class="chapter-review" href="./review.html?chapter=${s.id}">Review this subtopic</a></p>`);
   for(const slug of s.lessons){if(!cards.has(slug))throw new Error('no lesson card for '+slug);parts.push(cards.get(slug));used.add(slug);}
   out.push(parts.join('\n')+'</section>');
  }
  out.push('</div></details>');
 }
 for(const slug of cards.keys())if(!used.has(slug))throw new Error('lesson card not assigned to a subtopic: '+slug);
 const fresh=`<section class="course-section" id="topics"><div class="container"><div class="section-label">02 / SUBJECT MAP</div><h2>What we'll explore<span class="period">.</span></h2><p class="section-copy">${['Two','Three','Four','Five','Six','Seven'][map.AREAS.length-2]??map.AREAS.length} topic areas, in the order the material builds. Expand an area to see its subtopics; each subtopic links an open source and its interactive lessons or its outline, and most link a mixed review.</p><div class="chapter-catalog" aria-label="Course lessons by topic area">\n${out.join('\n')}\n</div><p class="topic-guide">Keyboard: <kbd>Tab</kbd> to a topic area, then <kbd>Enter</kbd> or <kbd>Space</kbd> to expand. No JavaScript required.</p><div class="note-row"><span aria-hidden="true">&#9432;</span> Subtopics marked “Outline” have a short page with a summary and open sources.</div></div></section>`;
 return html.replace(sec,()=>fresh);
}

export function applyReview(html,map=COURSE){
 const fs=one(html,/(<fieldset class="chapter-checks"><legend>Draw problems from<\/legend>)[\s\S]*?(<\/fieldset>)/,'review fieldset');
 const rows=map.AREAS.filter(a=>a.subtopics.some(s=>reviewTopics.has(s.id))).map(a=>
  `          <p class="chapter-area">${a.number} ${a.title}</p>\n`+a.subtopics.filter(s=>reviewTopics.has(s.id)).map(s=>
   `          <label class="chapter-check" for="ch-${s.id}"><input type="checkbox" id="ch-${s.id}" checked> ${s.title}</label>`).join('\n')).join('\n');
 return html.replace(fs[0],()=>`${fs[1]}\n${rows}\n      ${fs[2]}`);
}

const OUTLINE_ENTRY=/<article class="ref-entry ref-outline"[^>]*>[\s\S]*?<\/article>/g;
const LESSON_ENTRY=/<article class="ref-entry" id="ref-[\w-]+" data-lesson="([\w-]+)">[\s\S]*?<\/article>/g;
/** Reference sheet: every hand-written entry is placed under the subtopic of its lesson (data-lesson), in plan order;
 *  an outline topic gets a generated entry. Anything between the table of contents and the end of main that is not an
 *  entry or the generated headings makes the build fail rather than disappear. */
export function applyReference(html,map=COURSE){
 const start=html.indexOf('<nav class="ref-toc"'),end=html.lastIndexOf('</main>');
 if(start<0||end<start)throw new Error('reference body not found');
 const outlineIds=new Set(map.SUBTOPICS.filter(s=>s.status==='outline').map(s=>s.id));
 const body=html.slice(start,end).replace(OUTLINE_ENTRY,''),entries=new Map();
 for(const [art,lesson] of body.matchAll(LESSON_ENTRY)){
  if(outlineIds.has(lesson))throw new Error(`reference.html: ${lesson} is an outline topic but has a hand-written entry; mark it as a lesson or move the entry`);
  if(!entries.has(lesson))entries.set(lesson,[]);entries.get(lesson).push(art);
 }
 const rest=body.replace(LESSON_ENTRY,'').replace(/^<nav class="ref-toc"[^>]*>[\s\S]*?<\/nav>/,'')
  .replace(/<span class="anchor-alias" id="ref-[\w-]+" aria-hidden="true"><\/span>/g,'').replace(/<h2 class="ref-area" id="ref-area-[\w-]+">[^<]*<\/h2>/g,'')
  .replace(/<section class="ref-chapter(?: ref-outline)?" id="ref-[\w-]+" aria-labelledby="ref-[\w-]+-title">\s*<h3 id="ref-[\w-]+-title">[^<]*<\/h3>/g,'').replace(/<\/section>/g,'');
 if(rest.trim())throw new Error('reference.html: content outside a plan topic entry would be lost: '+rest.trim().slice(0,120));
 const placed=new Set(),toc=[],out=[];
 for(const a of map.AREAS){
  const subs=a.subtopics.filter(s=>s.status==='outline'||s.lessons.some(l=>entries.has(l)));if(!subs.length)continue;
  toc.push(`<li><a href="#ref-area-${a.id}">${a.number} ${a.title}</a><ul>${subs.map(s=>`<li><a href="#ref-${s.id}">${s.title}</a></li>`).join('')}</ul></li>`);
  out.push(`    ${aliasSpans(map,a,'ref-')}<h2 class="ref-area" id="ref-area-${a.id}">${a.number} ${a.title}</h2>`);
  for(const s of subs){
   const outline=s.status==='outline';
   out.push(`    <section class="ref-chapter${outline?' ref-outline':''}" id="ref-${s.id}" aria-labelledby="ref-${s.id}-title">\n      <h3 id="ref-${s.id}-title">${s.title}</h3>`);
   if(outline){
    out.push(`        <article class="ref-entry ref-outline" id="ref-${s.id}-outline" data-outline>\n          <p class="ref-statement"><span class="topic-status">Outline</span> ${s.line}</p>\n          <p class="ref-meta">${[`<a class="ref-lesson" href="./${s.href}" data-short="${s.id}">${s.title}</a>`,...s.sources.map(x=>`<a class="ref-source" href="${x.url}" rel="noopener noreferrer">${plain(x.title)}</a>`)].join(' · ')}</p>\n        </article>`);
   }
   else for(const l of s.lessons)for(const art of entries.get(l)??[]){
    placed.add(l);
    const meta=one(art,/<p class="ref-meta">([\s\S]*?)<\/p>/,'ref-meta')[1];
    const links=meta.replace(/^(?:<span class="ref-cite">[\s\S]*?<\/span>(?:; )?)+ · /,'').split(' · ').filter(x=>!x.startsWith('<a class="ref-source"'));
    const lesson=links.filter(x=>x.startsWith('<a class="ref-lesson"')),other=links.filter(x=>!x.startsWith('<a class="ref-lesson"'));
    if(lesson.length!==1)throw new Error('entry without a single lesson link: '+art.slice(0,80));
    const fresh=[lesson[0],`<a class="ref-source" href="${s.source.url}" rel="noopener noreferrer">${plain(s.source.title)}</a>`,...other].join(' · ');
    out.push('        '+art.replace(meta,()=>fresh));
   }
   out.push('    </section>');
  }
 }
 for(const l of entries.keys())if(!placed.has(l))throw new Error('reference entry not assigned to a lesson topic: '+l);
 const fresh=`<nav class="ref-toc" aria-label="Topics"><ul>${toc.join('')}</ul></nav>\n${out.join('\n')}\n  `;
 return html.slice(0,start)+fresh+html.slice(end);
}

/** "Builds on / Next" bar for a lesson or outline page, from its neighbours on the reading path. */
export const NAV_OPEN='<!-- lesson-sequence -->',NAV_CLOSE='<!-- /lesson-sequence -->';
const rel=(from,to)=>{const r=path.posix.relative(path.posix.dirname(from),to);return r.startsWith('.')?r:'./'+r;};
/** The title a page shows in neighbours' bars: a lesson's h1 (without the period), or the outline topic's title. */
export function pageTitle(files,entry,map=COURSE){
 if(entry.status==='outline')return map.SUBTOPICS.find(s=>s.id===entry.subtopic).title;
 const m=files.get(entry.href)?.match(/<h1>([\s\S]*?)<span class="period">/);if(!m)throw new Error('no h1 in '+entry.href);return m[1].trim();
}
export function renderNav(href,files,map=COURSE){
 const P=map.PATH,i=P.findIndex(x=>x.href===href);if(i<0)throw new Error(`${href} is not on the reading path`);
 const parts=[];
 if(i>0)parts.push(`<span>Builds on: <a href="${rel(href,P[i-1].href)}" rel="prev">${pageTitle(files,P[i-1],map)}</a></span>`);
 if(i<P.length-1)parts.push(`<span>Next: <a href="${rel(href,P[i+1].href)}" rel="next">${pageTitle(files,P[i+1],map)}</a></span>`);
 return `${NAV_OPEN}<nav class="lesson-sequence" aria-label="Lesson sequence">${parts.join('')}</nav>${NAV_CLOSE}`;
}
export function applyNav(html,href,files,map=COURSE){
 const block=renderNav(href,files,map),a=html.indexOf(NAV_OPEN);
 if(a>=0){const b=html.indexOf(NAV_CLOSE,a);if(b<0)throw new Error('unclosed sequence block in '+href);return html.slice(0,a)+block+html.slice(b+NAV_CLOSE.length);}
 const m=html.indexOf('</main>');if(m<0||html.indexOf('</main>',m+1)>=0)throw new Error('need exactly one </main> in '+href);
 return html.slice(0,m)+'  '+block+'\n  '+html.slice(m);
}

/** site/visualizations/course-plan.js: the course map the review and search pages read in the browser. */
export const MODULE='visualizations/course-plan.js';
export function planModule(map=COURSE){
 const t=map.plan.parts.map((p,i)=>({id:p.id,number:String(i+1).padStart(2,'0'),title:p.title,subtopics:p.topics.map(x=>({id:x.id,title:x.title,status:x.status,lessons:map.SUBTOPICS.find(s=>s.id===x.id).lessons}))}));
 return `// generated-file: edit content/course-plan.json and run npm run build:sequence\n`
  +`// The ENEE 620 course map for the review and search pages: topic areas, their subtopics and lesson slugs, in plan order.\n`
  +`export const AREAS = ${JSON.stringify(t)};\n`
  +`/** Every subtopic in order, with its area id and title. */\nexport const SUBTOPICS = AREAS.flatMap(a => a.subtopics.map(s => ({ ...s, area: a.id, areaTitle: a.title })));\n`
  +`/** Old identifiers (earlier chapter, area and subtopic ids) and the subtopics they now cover. */\nexport const ALIASES = ${JSON.stringify(map.ALIASES)};\n`
  +`/** A ?chapter= value → the subtopic ids it selects: a subtopic, every subtopic of an area, or an old alias. */\n`
  +`export function resolveTopic(id) {\n  if (SUBTOPICS.some(s => s.id === id)) return [id];\n  const area = AREAS.find(a => a.id === id); if (area) return area.subtopics.map(s => s.id);\n  return ALIASES[id] ? [...ALIASES[id]] : [];\n}\n`
  +`export const subtopicOf = slug => SUBTOPICS.find(s => s.lessons.includes(slug))?.id ?? null;\n`;
}

/** Every .html file under site/, by site path. */
export function readSite(dir){
 const walk=d=>readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
 return new Map(walk(dir).filter(f=>f.endsWith('.html')).map(f=>[path.relative(dir,f).split(path.sep).join('/'),readFileSync(f,'utf8')]));
}
/** The pages this file's own blocks are written into, with the function that writes them (given the site files). */
export const filesFor=map=>[['index.html',(h)=>applyIndex(h,map)],['review.html',h=>applyReview(h,map)],['reference.html',h=>applyReference(h,map)],
 ...map.PATH.map(x=>[x.href,(h,files)=>applyNav(h,x.href,files,map)])];

/** Every generated output for the site under root: site path → text, or null to remove. */
export function sequenceOutputs(root=ROOT){
 const files=readSite(path.join(root,'site')),plan=loadPlan(root),sources=loadSources(root);
 validatePlan(plan,{files,sources});
 const map=courseMap(plan,loadCards(root),sources),outputs=new Map();
 const apply=updates=>{for(const [name,text] of updates){if(text===null)files.delete(name);else files.set(name,text);outputs.set(name,text);}};
 apply(outlineOutput(files,plan,sources));
 apply(new Map(filesFor(map).map(([f,fn])=>{const text=files.get(f);if(text===undefined)throw new Error('missing '+f);return [f,fn(text,files)];})));
 apply(buildNavigation(files,map,root));
 apply(new Map([['search-index.json',buildIndex(null,files,map)],[MODULE,planModule(map)]]));
 return outputs;
}
/** Writes (or with check, lists) every stale generated file; returns the stale site paths. */
export function buildSequence(root=ROOT,{check=false}={}){
 const stale=[];
 for(const [name,text] of sequenceOutputs(root)){
  const file=path.join(root,'site',name),exists=existsSync(file);
  if(text===null?!exists:exists&&readFileSync(file,'utf8')===text)continue;
  stale.push(name);if(check)continue;
  if(text===null)rmSync(file);else{mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,text);}
 }
 if(check&&stale.length)throw new Error('Generated files need rebuilding: '+stale.join(', ')+' (run node scripts/build-sequence.mjs)');
 return stale;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 const check=process.argv.includes('--check');let stale;
 try{stale=buildSequence(ROOT,{check});}catch(err){console.error(err.message);process.exit(1);}
 console.log(check?'course pages current':`course pages current; ${stale.length} file(s) updated`);
}
