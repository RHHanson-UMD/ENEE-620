import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {courseNavigation} from '../site/visualizations/course-map.js';
import {COURSE} from './lib/course-map.mjs';
const ROOT=fileURLToPath(new URL('../',import.meta.url));
export const e=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export const plain=s=>s.replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'').replace(/<[^>]*>/g,' ').replace(/&(?:amp|lt|gt|quot|nbsp);/g,c=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&nbsp;':' '}[c])).replace(/\s+/g,' ').trim();
const original='Topics, their order and conventions follow the course. All explanations, worked examples, figures and interactive demonstrations are original work written for this site, based on the textbook(s) listed and the open sources below. Example data is original unless it is a standard demonstration taken from a listed open source. Figures modelled on a textbook figure cite that figure and use different data.';
const books=['G. Grimmett and D. Stirzaker, <em>Probability and Random Processes</em>, 3rd ed., Oxford University Press, 2001.','B. Hajek, <em>Random Processes for Engineers</em>, Cambridge University Press, 2015.','J. A. Gubner, <em>Probability and Random Processes for Electrical and Computer Engineers</em>, Cambridge University Press, 2006.','A. Kumar, <em>Discrete Event Stochastic Processes: Lecture Notes for an Engineering Curriculum</em>, Indian Institute of Science, 2012.','P. Billingsley, <em>Probability and Measure</em>, 3rd ed., Wiley, 1995.','S. S. Venkatesh, <em>The Theory of Probability: Explorations and Applications</em>, Cambridge University Press, 2013.'];
const footer='<footer><div class="container footer-row"><div>Independent student-created learning resource; not an official UMD course website.</div><div class="footer-links"><a href="https://rhhanson-umd.github.io/">All courses ↗</a><a href="https://github.com/RHHanson-UMD/ENEE-620/issues/23">Project status</a><a href="https://github.com/RHHanson-UMD/RHHanson-UMD.github.io/blob/main/docs/RIGHTS.md" rel="noopener noreferrer">Rights &amp; takedown</a></div></div></footer>';
function newPage(title,body,script='') {return `<!doctype html>\n<html lang="en" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(title)} | ENEE 620 Learning Lab</title><meta name="description" content="${e(title)} for ENEE 620."><link rel="icon" href="./assets/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="./assets/styles.css"><link rel="stylesheet" href="./visualizations/gaussian-conditioning.css"><link rel="stylesheet" href="./visualizations/lesson-common.css"><link rel="stylesheet" href="./visualizations/reference.css"><script src="./assets/course.js" defer></script>${script}</head><body><a class="skip-link" href="#main">Skip to content</a><header class="site-header"></header><main id="main" class="container lesson"><h1>${e(title)}</h1>${body}</main>${footer}</body></html>\n`;}
export function navigationBlock(file){
 const rel=href=>{const [p,...fragment]=href.split('#');let out=path.posix.relative(path.posix.dirname(file),p);if(!out.startsWith('.'))out='./'+out;return out+(fragment.length?'#'+fragment.join('#'):'');};
 const item=({label,href})=>`<a href="${e(rel(href))}"${href.split('#')[0]===file?' aria-current="page"':''}>${e(label)}</a>`;
 return `<!-- site-nav --><header class="site-header"><div class="container nav-row"><div class="brand"><a class="brand-mark" href="https://rhhanson-umd.github.io/" aria-label="RHH. Learning Lab home: all courses">RHH<span>.</span></a><a class="brand-label" href="${rel('index.html')}"><strong>${e(courseNavigation.brand.split(' / ')[0])}</strong><small>Learning Lab · RHHanson / UMD</small></a></div><nav class="site-nav" aria-label="Primary">${courseNavigation.primary.map(item).join('')}<a href="https://rhhanson-umd.github.io/">All courses</a></nav><div class="nav-actions"><button class="theme-button" id="theme-toggle" type="button" aria-label="Toggle theme">☾</button><a class="nav-github" href="https://github.com/RHHanson-UMD/ENEE-620" target="_blank" rel="noopener noreferrer">Source ↗</a></div></div></header><nav class="study-tools container" aria-label="Study tools">${courseNavigation.tools.map(item).join('')}</nav><!-- /site-nav -->`;
}
export function sourceLinks(html){
 // Owned portal links and repository/navigation links are not third-party sources.
 const content=html;
 return [...content.matchAll(/<a\b[^>]*href="(https?:\/\/[^\"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map(([,url,title])=>({url:url.replaceAll('&amp;','&'),title:plain(title)})).filter(s=>!/^https:\/\/(?:rhhanson-umd\.github\.io|github\.com\/RHHanson-UMD)(?:\/|$)/.test(s.url));
}
/** Shared header, study guide, mastery and Resources for every page in `input` (site path → text), in the order of
 *  the course map built from content/course-plan.json; `root` is the repository holding content/. */
export function buildNavigation(input,map=COURSE,root=ROOT){
 const {AREAS,PATH}=map,content=f=>readFileSync(path.join(root,'content',f),'utf8');
 const files=new Map(input),mastery=JSON.parse(content('mastery.json')).items;
 const reference=input.get('reference.html');
 // Area and subtopic titles in the map are already HTML. An outline topic links its outline page and reference entry.
 const guide=AREAS.map(a=>`<section class="study-area" id="guide-${a.id}"><h2>${a.title}</h2>${a.subtopics.map(s=>{const ref=reference.includes(`id="ref-${s.id}"`)?`reference.html#ref-${s.id}`:'reference.html#conventions';if(s.status==='outline')return `<article class="study-topic" data-topic="${s.id}"><h3>${s.title}</h3><p><a href="./${s.href}">Outline</a> · <a href="./${ref}">Reference</a></p></article>`;return `<article class="study-topic" data-topic="${s.id}"><h3>${s.title}</h3><p><a href="./${s.href}">Lesson</a> · <a href="./review.html?chapter=${s.id}">Practice</a> · <a href="./${ref}">Reference</a> · <a href="./mastery.html#${s.id}">Mastery</a></p></article>`;}).join('')}</section>`).join('\n');
 files.set('study-guide.html',newPage('Study guide','<p>Every topic, in order, with its lesson, practice, reference entry and mastery checks.</p>'+guide));
 const checks=AREAS.filter(a=>a.subtopics.some(s=>s.status==='lesson')).map(a=>`<section class="mastery-area" id="mastery-${a.id}"><h2>${a.title}</h2>${a.subtopics.filter(s=>s.status==='lesson').map(s=>`<section class="mastery-topic" id="${s.id}"><h3>${s.title}</h3>${s.lessons.flatMap(l=>mastery.filter(m=>m.lesson===l)).map(m=>`<label class="ref-can" for="can-${m.id}"><input type="checkbox" id="can-${m.id}" data-mastery="${m.id}"> ${e(m.text)}</label>`).join('')||'<p>No checklist items published for this topic yet.</p>'}</section>`).join('')}</section>`).join('\n');
 files.set('mastery.html',newPage('Mastery checks','<p>Your ticks are saved only in this browser on this device, under the key <code>enee620-mastery-v1</code>; nothing is sent anywhere.</p><section class="ref-mastery" id="mastery"><h2>Checklist controls</h2><div class="ref-mastery-row"><span id="mastery-count" role="status" aria-live="polite">0 of 0 ticked</span><button id="mastery-clear" type="button" class="lesson-button secondary">Clear</button><button id="ref-print" type="button" class="lesson-button secondary">Print this sheet</button></div></section>'+checks,'<script type="module" src="./visualizations/mastery.js"></script>'));
 const registry=JSON.parse(content('open-sources.json')).sources,byURL=new Map(registry.map(s=>[s.url,s]));
 if(byURL.size!==registry.length||registry.some(s=>!s.title||!s.license||!/^https:\/\//.test(s.url)))throw new Error('Invalid source registry');
 const order=[...PATH.map(x=>x.href),...Array.from(files.keys()).filter(f=>!f.startsWith('visualizations/')&&f!=='resources.html')];
 const groups=[];
 for(const file of [...new Set(order)]){
  const html=files.get(file);if(!html)continue;const sources=[...new Map(sourceLinks(html).map(s=>[s.url,s])).values()];if(!sources.length)continue;
  for(const s of sources)if(!byURL.has(s.url))throw new Error(`${file}: missing open-sources.json entry for ${s.url}`);
  groups.push(`<section><h3><a href="./${file}">${e(plain((html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1]||file).replace(/<span class="period">[\s\S]*?<\/span>/g,'')))}</a></h3><ul>${sources.map(s=>{const r=byURL.get(s.url);return `<li><a href="${e(r.url)}">${e(r.title)}</a><p class="source-url">${e(r.url)}</p><p>Licence: ${e(r.license)}</p></li>`;}).join('')}</ul></section>`);
 }
 files.set('resources.html',newPage('Resources',`<section id="textbooks"><h2>Textbooks</h2><ul>${books.map(b=>`<li>${b}</li>`).join('')}</ul></section><section id="open-sources"><h2>Open sources used</h2><!-- open-sources -->${groups.join('\n')}<!-- /open-sources --></section><section id="original-work"><h2>How this site was made</h2><p>${original}</p></section><section id="cover-art"><h2>Cover art</h2><p>Cover artwork created by the site owner.</p></section>`));
 for(const [file,source]of files){
  let html=source;
  const old=html.match(/<nav class="site-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1]||'';
  const anchorLinks=[...old.matchAll(/<a\b[^>]*href="(#[^\"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map(([,href,label])=>({href,label})).filter(l=>l.href!=='#path'&&plain(l.label)!=='Learning path');
  const block=navigationBlock(file);
  if(html.includes('<!-- site-nav -->'))html=html.replace(/<!-- site-nav -->[\s\S]*?<!-- \/site-nav -->/,block);
  else html=html.replace(/<header\b[^>]*>[\s\S]*?<\/header>/,block);
  if(file!=='index.html'&&!html.includes('<!-- on-this-page -->')&&anchorLinks.length){anchorLinks.sort((a,b)=>html.indexOf(`id="${a.href.slice(1)}"`)-html.indexOf(`id="${b.href.slice(1)}"`));html=html.replace(/(<main\b[^>]*>)/,`$1<!-- on-this-page --><nav class="on-this-page" aria-label="On this page">${anchorLinks.map(l=>`<a href="${l.href}">${l.label}</a>`).join('')}</nav><!-- /on-this-page -->`);}
  if(!html.includes('<!-- on-this-page -->')&&file!=='index.html'){
   const sections=[...html.matchAll(/<section\b[^>]*id="([^"]+)"[^>]*>[\s\S]*?<h2[^>]*>(.*?)<\/h2>/g)];html=html.replace(/(<main\b[^>]*>)/,`$1<!-- on-this-page --><nav class="on-this-page" aria-label="On this page">${sections.map(([,id,label])=>`<a href="#${id}">${label}</a>`).join('')}</nav><!-- /on-this-page -->`);
  }
  const local=file.includes('/')?'../resources.html':'./resources.html';html=html.replaceAll('https://rhhanson-umd.github.io/resources.html',local).replaceAll('https://rhhanson-umd.github.io/#resources',local);
  if(!html.match(/<footer[\s\S]*?href="https:\/\/rhhanson-umd.github.io\/"/))html=html.replace(/(<div class="footer-links">)/,'$1<a href="https://rhhanson-umd.github.io/">All courses ↗</a>');
  if(file==='index.html'&&!html.includes('>Project status</a>'))html=html.replace(/(<div class="footer-links">)/,'$1<a href="https://github.com/RHHanson-UMD/ENEE-620/issues/23">Project status</a>');
  files.set(file,html);
 }
 return files;
}
