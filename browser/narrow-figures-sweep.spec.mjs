// Narrow screens, for every page with SVG figures that content/page-basis.json does not list (those pages are checked by
// narrow-figures.spec.mjs). The page list comes from the file system at test time, so a new page with figures is covered
// without editing this file. At 375 px, in the default state, for every option of every <select> in <main> (the other
// controls at their defaults) and after each preset button: each visible SVG text label renders at 10 px or more (font
// size times the SVG's on-screen scale, and its box height), no two labels in the same figure overlap, and the page
// does not overflow horizontally. A figure may keep a minimum width inside a keyboard-focusable horizontal scroll region.
import {test,expect} from '@playwright/test';
import {readFileSync,readdirSync} from 'node:fs';
import {join,relative,dirname,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const SITE=fileURLToPath(new URL('../site/',import.meta.url));
const BASIS=new Set(JSON.parse(readFileSync(new URL('../content/page-basis.json',import.meta.url),'utf8')).pages.map(p=>p.page));
const MIN=10,TOL=0.5;

const walk=d=>readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(d,e.name)):e.name.endsWith('.html')?[join(d,e.name)]:[]);
/** The page's own scripts: those it loads directly, outside the shared site/assets folder. */
const ownScripts=(file,html)=>[...html.matchAll(/<script[^>]*\bsrc="([^"]+\.js)"/g)].map(m=>resolve(dirname(file),m[1]))
 .filter(p=>p.startsWith(SITE)&&!p.startsWith(join(SITE,'assets')+sep)).flatMap(p=>{try{return [readFileSync(p,'utf8')];}catch{return [];}});
const hasFigures=file=>{const html=readFileSync(file,'utf8');return /<svg[\s>]/i.test(html)||ownScripts(file,html).some(s=>/createElementNS|<svg|\bsvg\b/i.test(s));};
const PAGES=walk(SITE).map(f=>relative(SITE,f).split(sep).join('/')).sort().filter(p=>!BASIS.has(p)&&hasFigures(join(SITE,p)));

/** Buttons that load a preset or a worked example into a figure. */
const PRESETS='main [data-preset], main .preset-row button, main .presets button, main .preset button, main button.preset, main button[data-load]';

const settle=async page=>{await page.waitForLoadState('networkidle');await page.waitForTimeout(200);};

/** Every figure in <main>: small labels, overlapping pairs and the SVG's geometry. */
const measure=page=>page.evaluate(({MIN,TOL})=>{
 const shown=e=>{for(let n=e;n&&n.nodeType===1;n=n.parentElement){const s=getComputedStyle(n);if(s.display==='none'||s.visibility==='hidden'||parseFloat(s.opacity)===0)return false;}return e.getClientRects().length>0;};
 const name=svg=>svg.id?`#${svg.id}`:`svg[${[...document.querySelectorAll('svg')].indexOf(svg)}]`;
 const figs=[...document.querySelectorAll('main svg')].filter(shown).map(svg=>{
  const labels=[...svg.querySelectorAll('text')].filter(t=>t.textContent.trim()&&shown(t)).map(t=>{
   const m=t.getScreenCTM(),scale=m?Math.hypot(m.a,m.b):1,r=t.getBoundingClientRect();
   return {text:t.textContent.trim().slice(0,24),size:parseFloat(getComputedStyle(t).fontSize)*scale,h:r.height,r:{l:r.left,t:r.top,rt:r.right,b:r.bottom}};
  });
  const small=labels.filter(l=>l.size<MIN-0.05||l.h<MIN-0.05).map(l=>`"${l.text}" ${Math.min(l.size,l.h).toFixed(1)} px`);
  const overlaps=[];
  for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++){const a=labels[i].r,b=labels[j].r;
   if(a.l<b.rt-TOL&&b.l<a.rt-TOL&&a.t<b.b-TOL&&b.t<a.b-TOL)overlaps.push(`"${labels[i].text}" × "${labels[j].text}"`);}
  const min=labels.length?Math.min(...labels.map(l=>Math.min(l.size,l.h))):Infinity;
  const vb=svg.viewBox&&svg.viewBox.baseVal?svg.viewBox.baseVal.width:0;
  return {fig:name(svg),count:labels.length,small,overlaps,min,geom:`${name(svg)} vb ${Math.round(vb)} at ${Math.round(svg.getBoundingClientRect().width)}`};
 });
 return {figs,overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth};
},{MIN,TOL});

/** Visit the default state, every option of every select (others at default) and every preset; call visit(state). */
async function eachState(page,visit){
 await visit('default');
 const selects=await page.evaluate(()=>[...document.querySelectorAll('main select')].map((s,i)=>({i,id:s.id?`#${s.id}`:`select[${i}]`,value:s.value,options:[...s.options].map(o=>o.value)})));
 const choose=(i,v)=>page.evaluate(([i,v])=>{const s=document.querySelectorAll('main select')[i];s.value=v;s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}));},[i,v]);
 for(const s of selects){
  for(const v of s.options){if(v===s.value)continue;await choose(s.i,v);await settle(page);await visit(`select ${s.id} = ${v}`);}
  await choose(s.i,s.value);await settle(page);
 }
 const presets=await page.evaluate(sel=>[...document.querySelectorAll(sel)].map(b=>b.textContent.trim().slice(0,40)),PRESETS);
 for(let i=0;i<presets.length;i++){
  await page.evaluate(([sel,i])=>document.querySelectorAll(sel)[i].click(),[PRESETS,i]);await settle(page);await visit(`preset "${presets[i]}"`);
 }
}

/** All problems on one page at the current viewport, and the smallest label seen in any state. */
async function sweep(page,file){
 await page.goto(file);await settle(page);
 const problems=[];let min=Infinity,overlaps=0,overflow=0,states=0;const geom=[];
 await eachState(page,async state=>{
  states++;const {figs,overflow:px}=await measure(page);
  if(state==='default')geom.push(...figs.map(f=>f.geom));
  for(const f of figs){
   min=Math.min(min,f.min);overlaps+=f.overlaps.length;
   for(const s of f.small)problems.push(`${file} [${state}] ${f.fig}: label ${s} (below ${MIN} px)`);
   for(const o of f.overlaps)problems.push(`${file} [${state}] ${f.fig}: labels overlap ${o}`);
  }
  overflow=Math.max(overflow,px);
  if(px>0)problems.push(`${file} [${state}]: page overflows by ${px} px`);
 });
 return {problems,min,overlaps,overflow,states,geom};
}

test('the sweep finds the pages with figures',()=>{
 expect(PAGES.length).toBeGreaterThan(0);
});

for(const file of PAGES){
 test(`${file} at 375 px in every select option and preset: SVG labels are at least ${MIN} px, do not overlap, and the page does not overflow`,async({page})=>{
  test.setTimeout(180_000);
  await page.setViewportSize({width:375,height:800});
  const {problems}=await sweep(page,file);
  expect(problems,`${file}: ${problems.length} narrow-figure problem(s); first: ${problems[0]??''}`).toEqual([]);
 });
}

// TEMPORARY report (removed before review): per page, the smallest label at 375 and 1280 px across all states, the
// figures' geometry and the distinct problems, printed as workflow annotations.
test('REPORT narrow-figure minimums',async({page})=>{
 test.setTimeout(1_200_000);
 const lines=[];
 const squeeze=(problems,file)=>{const seen=new Map();for(const p of problems){const m=p.replace(file+' ','').match(/^\[(.*?)\] (.*)$/);const k=m?m[2]:p;if(!seen.has(k))seen.set(k,m?m[1]:'');}
  return [...seen].map(([k,st])=>st==='default'?k:`${k} {${st.slice(0,30)}}`);};
 for(const file of PAGES){
  await page.setViewportSize({width:1280,height:800});
  const d=await sweep(page,file);
  await page.setViewportSize({width:375,height:800});
  const n=await sweep(page,file);
  lines.push(`${file.replace('visualizations/','')} | 375 min ${n.min.toFixed(1)} ov ${n.overlaps} of ${n.overflow} st ${n.states} | 1280 min ${d.min.toFixed(1)} ov ${d.overlaps} | ${n.geom.join('; ')}`);
  const sq=squeeze(n.problems,file);
  for(const p of sq.slice(0,25))lines.push('  '+p);
  if(sq.length>25)lines.push(`  … ${sq.length-25} more`);
  for(const p of squeeze(d.problems,file).filter(p=>/overlap/.test(p)).slice(0,6))lines.push('  1280 '+p);
 }
 const esc=s=>s.replace(/%/g,'%25').replace(/\r/g,'').replace(/\n/g,'%0A');
 const chunks=[];let cur='';for(const l of lines){if((cur+l).length>3400){chunks.push(cur);cur='';}cur+=l.slice(0,300)+'\n';}if(cur)chunks.push(cur);
 chunks.slice(0,20).forEach((c,i)=>console.log(`::${i<10?'warning':'notice'} title=REPORT ${i+1}/${chunks.length}::${esc(c)}`));
});
