// Desktop screens, for every page with SVG figures (the page list comes from the file system at test time, so a new
// page is covered without editing this file). At 1280 × 900, in the default state, for every option of every <select>
// in <main> (the other controls at their defaults), after each preset button and in each stepper's final state, no two
// visible SVG text labels in the same figure overlap (0.5 px tolerance, the measurement of narrow-figures.spec.mjs).
import {test,expect} from '@playwright/test';
import {readFileSync,readdirSync} from 'node:fs';
import {join,relative,dirname,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const SITE=fileURLToPath(new URL('../site/',import.meta.url));
const TOL=0.5;

const walk=d=>readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(d,e.name)):e.name.endsWith('.html')?[join(d,e.name)]:[]);
/** The page's own scripts: those it loads directly, outside the shared site/assets folder. */
const ownScripts=(file,html)=>[...html.matchAll(/<script[^>]*\bsrc="([^"]+\.js)"/g)].map(m=>resolve(dirname(file),m[1]))
 .filter(p=>p.startsWith(SITE)&&!p.startsWith(join(SITE,'assets')+sep)).flatMap(p=>{try{return [readFileSync(p,'utf8')];}catch{return [];}});
const hasFigures=file=>{const html=readFileSync(file,'utf8');return /<svg[\s>]/i.test(html)||ownScripts(file,html).some(s=>/createElementNS|<svg|\bsvg\b/i.test(s));};
const PAGES=walk(SITE).map(f=>relative(SITE,f).split(sep).join('/')).sort().filter(p=>hasFigures(join(SITE,p)));

/** Buttons that load a preset or a worked example into a figure. */
const PRESETS='main [data-preset], main .preset-row button, main .presets button, main .preset button, main button.preset, main button[data-load]';
/** Steppers: a "next" button is pressed until it is disabled; a "play" button runs its animation to the end. */
const NEXT='main button[id$="next"]',PLAY='main button[id$="play"]';

const settle=async(page,ms=200)=>{await page.waitForLoadState('networkidle');await page.waitForTimeout(ms);};

/** Overlapping label pairs in every visible figure in <main>. */
const overlaps=page=>page.evaluate(TOL=>{
 const shown=e=>{for(let n=e;n&&n.nodeType===1;n=n.parentElement){const s=getComputedStyle(n);if(s.display==='none'||s.visibility==='hidden'||parseFloat(s.opacity)===0)return false;}return e.getClientRects().length>0;};
 const name=svg=>svg.id?`#${svg.id}`:`svg[${[...document.querySelectorAll('svg')].indexOf(svg)}]`;
 const out=[];
 for(const svg of [...document.querySelectorAll('main svg')].filter(shown)){
  const labels=[...svg.querySelectorAll('text')].filter(t=>t.textContent.trim()&&shown(t)).map(t=>{const r=t.getBoundingClientRect();return {text:t.textContent.trim().slice(0,24),r:{l:r.left,t:r.top,rt:r.right,b:r.bottom}};});
  for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++){const a=labels[i].r,b=labels[j].r;
   if(a.l<b.rt-TOL&&b.l<a.rt-TOL&&a.t<b.b-TOL&&b.t<a.b-TOL)out.push(`${name(svg)}: "${labels[i].text}" × "${labels[j].text}"`);}
 }
 return out;
},TOL);

/** Visit the default state, every select option (others at default), every preset and each stepper's final state. */
async function eachState(page,visit){
 await visit('default');
 const selects=await page.evaluate(()=>[...document.querySelectorAll('main select')].map((s,i)=>({i,id:s.id?`#${s.id}`:`select[${i}]`,value:s.value,options:[...s.options].map(o=>o.value)})));
 const choose=(i,v)=>page.evaluate(([i,v])=>{const s=document.querySelectorAll('main select')[i];s.value=v;s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}));},[i,v]);
 for(const s of selects){
  for(const v of s.options){if(v===s.value)continue;await choose(s.i,v);await settle(page);await visit(`select ${s.id} = ${v}`);}
  await choose(s.i,s.value);await settle(page);
 }
 const presets=await page.evaluate(sel=>[...document.querySelectorAll(sel)].map(b=>b.textContent.trim().slice(0,40)),PRESETS);
 for(let i=0;i<presets.length;i++){await page.evaluate(([sel,i])=>document.querySelectorAll(sel)[i].click(),[PRESETS,i]);await settle(page);await visit(`preset "${presets[i]}"`);}
 const nexts=await page.evaluate(sel=>[...document.querySelectorAll(sel)].map(b=>b.id),NEXT);
 for(const id of nexts){
  for(let k=0;k<50&&await page.evaluate(id=>!document.getElementById(id).disabled,id);k++)await page.evaluate(id=>document.getElementById(id).click(),id);
  await settle(page);await visit(`stepper #${id} at its last step`);
 }
 const plays=await page.evaluate(sel=>[...document.querySelectorAll(sel)].map(b=>b.id),PLAY);
 for(const id of plays){await page.evaluate(id=>document.getElementById(id).click(),id);await settle(page,4000);await visit(`#${id} at the end`);}
}

async function sweep(page,file){
 await page.goto(file);await settle(page);
 const problems=[];
 await eachState(page,async state=>{for(const o of await overlaps(page))problems.push(`${file} [${state}] ${o}`);});
 return problems;
}

test('the sweep finds the pages with figures',()=>{
 expect(PAGES.length).toBeGreaterThan(0);
});

for(const file of PAGES){
 test(`${file} at 1280 px in every select option, preset and stepper end: no two SVG labels overlap`,async({page})=>{
  test.setTimeout(240_000);
  await page.setViewportSize({width:1280,height:900});
  const problems=await sweep(page,file);
  expect(problems,`${file}: ${problems.length} overlapping label pair(s) at 1280 px; first: ${problems[0]??''}`).toEqual([]);
 });
}

// TEMPORARY report (removed before review): the distinct overlapping pairs per page, printed as workflow annotations.
test('REPORT desktop overlaps',async({page})=>{
 test.setTimeout(1_200_000);
 await page.setViewportSize({width:1280,height:900});
 const lines=[];
 for(const file of PAGES){
  const seen=new Map();
  for(const p of await sweep(page,file)){const m=p.replace(file+' ','').match(/^\[(.*?)\] (.*)$/);if(!seen.has(m[2]))seen.set(m[2],[]);seen.get(m[2]).push(m[1]);}
  if(!seen.size)continue;
  lines.push(`${file.replace('visualizations/','')} | ${seen.size} distinct`);
  for(const [k,st] of seen)lines.push(`  ${k} {${st.length} st: ${st[0].slice(0,40)}}`);
 }
 const esc=s=>s.replace(/%/g,'%25').replace(/\r/g,'').replace(/\n/g,'%0A');
 const chunks=[];let cur='';for(const l of lines){if((cur+l).length>3400){chunks.push(cur);cur='';}cur+=l.slice(0,300)+'\n';}if(cur)chunks.push(cur);
 chunks.slice(0,20).forEach((c,i)=>console.log(`::${i<10?'warning':'notice'} title=REPORT ${i+1}/${chunks.length}::${esc(c)}`));
});
