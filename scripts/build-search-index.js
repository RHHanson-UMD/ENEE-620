// Shared same-origin course-search index. Pure over the generated page map; no network.
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join,relative,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {COURSE} from './lib/course-map.mjs';
export const SKIP_SECTION_IDS=new Set(['goals-title','practice-title','source-title']);
const ENTITIES={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',rarr:'→',larr:'←',nearr:'↗',ndash:'–',mdash:'—',hellip:'…',minus:'−',times:'×',le:'≤',ge:'≥',rsquo:'’',lsquo:'‘',ldquo:'“',rdquo:'”'};
export const decode=s=>s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(m,e)=>e[0]==='#'?String.fromCodePoint(e[1].toLowerCase()==='x'?parseInt(e.slice(2),16):parseInt(e.slice(1),10)):ENTITIES[e]??m);
export const text=s=>decode(s.replace(/<span class="period">\.<\/span>/g,'').replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ').trim();
/** The search index (JSON text) over the lesson and outline pages in plan order, then the study tools. Synchronous;
 *  callers may still await it. */
export function buildIndex(siteDir,pages,map=COURSE){
 if(!pages){const walk=d=>readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(d,e.name)):[join(d,e.name)]);pages=new Map(walk(siteDir).filter(f=>f.endsWith('.html')).map(f=>[relative(siteDir,f).split('\\').join('/'),readFileSync(f,'utf8')]));}
 const order=[...map.PATH.map(x=>x.href),'study-guide.html','review.html','reference.html','mastery.html','resources.html'];
 const entries=[];
 for(const url of order){const html=pages.get(url);if(!html)throw new Error(`Missing searchable page ${url}`);if(/http-equiv="refresh"/i.test(html))continue;
  const body=(html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1]||'').replace(/<(nav|script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'').replace(/<span\b[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/span>/gi,'');
  const title=text(body.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1]||url);
  const headings=[...body.matchAll(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/g)].map(m=>text(m[1]));
  const paragraph=text(body.match(/<p\b[^>]*>([\s\S]*?)<\/p>/)?.[1]||'');
  const topic=map.PATH.find(x=>x.href===url),area=topic&&map.AREAS.find(a=>a.id===topic.area);
  entries.push({title,url,area:area?text(area.title):'Study tools',text:[...headings,paragraph].join(' ').slice(0,400)});
 }
 return JSON.stringify({course:'ENEE 620',base:'/ENEE-620/',entries},null,2)+'\n';
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const root=fileURLToPath(new URL('../site/',import.meta.url));const output=buildIndex(root);
 if(process.argv.includes('--check')){if(readFileSync(join(root,'search-index.json'),'utf8')!==output){console.error('stale: search-index.json');process.exitCode=1;}}else writeFileSync(join(root,'search-index.json'),output);
}
