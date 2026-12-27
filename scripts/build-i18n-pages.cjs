#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const C=require('./i18n/core.cjs');
const {routeFile,sources,registry}=require('./i18n/catalog.cjs');
const {inventory,assess}=require('./i18n/quality.cjs');
const {withSpanishStoryDates}=require('./i18n/story-dates.cjs');
const {withSpanishStoryTitles}=require('./i18n/story-titles.cjs');
const sourceEditionCopy=require('../i18n/source-edition-copy.json');
function editorialSourceCopy(code) {
  const dict=C.usableSegments(code), rows=sourceEditionCopy.translations[code];
  if (!rows) return dict;
  for (const [i,en] of sourceEditionCopy.english.entries()) {
    const key=C.key(en), t=rows[i];
    if (!dict[key] && typeof t==='string' && !C.validate(en,t,code).length)
      dict[key]={en,t,src:'editorial'};
  }
  // Shared UI translations remain explicitly machine-sourced and never
  // override existing copy or bypass the normal financial validation.
  for (const [en,locales] of Object.entries(sourceEditionCopy.machineAssisted)) {
    const key=C.key(en), t=locales[code];
    if (!dict[key] && typeof t==='string' && !C.validate(en,t,code).length)
      dict[key]={en,t,src:'machine'};
  }
  return dict;
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const headLinks=/<link\b(?=[^>]*\bhreflang=)[^>]*>[ \t]*(?:\r?\n)?/gi;
const chooser=/<noscript data-fynx-languages="">[\s\S]*?<\/noscript>/gi;
function languageLinks(route,codes) {
  const links=[['en','English',route],...codes.map(c=>{const l=C.lang(c);return [l.hreflang,l.name,new URL(C.localUrl(l,route)).pathname];})];
  return '<noscript data-fynx-languages=""><nav aria-label="Language">'+links.map(([lang,name,url])=>`<a lang="${lang}" hreflang="${lang}" href="${esc(url)}">${esc(name)}</a>`).join(' · ')+'</nav></noscript>';
}
// A language can have a complete calendar or article before its home page
// is ready. Keep typed locale roots useful without indexing partial editions.
function languageDirectory(dist,l,routes,files) {
  if (!routes.size || routes.has('/')) return;
  const root=path.join(dist,l.path), target=routeFile(root,'/');
  if (fs.existsSync(target)) return;
  const links=[...routes].map(route=>{
    const html=fs.readFileSync(routeFile(root,route),'utf8');
    const label=html.match(/<title>([^<>]+)<\/title>/i)?.[1];
    if (!label) throw Error('Missing translated title '+l.code+' '+route);
    return '<li><a href="'+esc(new URL(C.localUrl(l,route)).pathname)+'">'+label+'</a></li>';
  });
  fs.writeFileSync(target,[
    '<!doctype html><html lang="'+esc(l.hreflang)+'" dir="'+l.dir+'"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,follow">',
    '<title>FYNX Finance World · '+esc(l.name)+'</title>',
    '<style>body{background:#0b0b0c;color:#fafafa;font:1rem/1.5 system-ui;margin:auto;padding:5vw;max-width:66rem}header{font-weight:850;letter-spacing:.1em}ul{list-style:none;padding:0;columns:24rem;column-gap:2rem}li{break-inside:avoid;border-top:1px solid #444}a{display:block;padding:.85rem 0;color:inherit;text-underline-offset:.26em;overflow-wrap:anywhere}li a{text-decoration:none}a:hover,a:focus{text-decoration:underline}</style></head>',
    '<body><header><a href="/" lang="en">FYNX FINANCE WORLD</a></header><main><h1>'+esc(l.name)+'</h1><ul>',
    ...links,'</ul></main></body></html>'
  ].join('\n'));
  files.push({code:l.code,route:'/'});
}
function sitemap(name,rows,namespace,maximum,dist) {
  const write=(file,s)=>fs.writeFileSync(path.join(dist,file),'<?xml version="1.0" encoding="UTF-8"?>\n'+s+'\n');
  const xml=chunk=>`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" ${namespace}>\n${chunk.join('\n')}\n</urlset>`;
  if(rows.length<=maximum) return write(name,xml(rows));
  const children=[];
  for(let i=0;i<rows.length;i+=maximum){
    const file=name.replace('.xml','-'+(children.length+1)+'.xml');
    write(file,xml(rows.slice(i,i+maximum)));children.push(`<sitemap><loc>${C.CONFIG.site}/${file}</loc></sitemap>`);
  }
  write(name,'<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+children.join('\n')+'</sitemapindex>');
}
function build(dist=path.join(C.ROOT,'dist'),{log=console.log,now=Date.now()}={}) {
  const locales=registry(), langs=C.CONFIG.languages, dicts=new Map(langs.map(l=>[l.code,editorialSourceCopy(l.code)]));
  const pages=sources(dist), published=new Map(), metrics=[], previews=[], summary={}, indexes=new Map();
  const output=path.join(dist,'assets','i18n');fs.mkdirSync(output,{recursive:true});
  const manifest=path.join(output,'build.json');
  // The normal release uses a clean dist. Rebuilding in place also withdraws obsolete translations.
  if (fs.existsSync(manifest)) {
    const prior=JSON.parse(fs.readFileSync(manifest,'utf8'));
    for (const {code,route} of prior.files) if (C.lang(code) && /^\/[a-z0-9/_-]*$/.test(route)) fs.rmSync(routeFile(path.join(dist,C.lang(code).path),route),{force:true});
  }
  const files=[], urls=[], news=[], routes={};
  for(const l of langs){routes[l.code]=new Set();indexes.set(l.code,[]);}
  for(const p of pages) {
    p.html=fs.readFileSync(p.file,'utf8').replace(headLinks,'').replace(chooser,'');
    const withheld=/<meta[^>]+name=["']robots["'][^>]+noindex/i.test(p.html);
    if (withheld && p.kind!=='story') continue;
    const layout=inventory(p.html,C);
    const candidates=langs.filter(l=>[...(layout.groups.metadata||[])].some(k=>dicts.get(l.code)[k]));
    for (const l of candidates) {
      const base=dicts.get(l.code);
      const dict=l.code==='es' ? withSpanishStoryTitles(p,C,withSpanishStoryDates(p,C,base)) : base;
      if(dict!==base) p.spanishStoryDict=dict;
      const result=assess(layout,dict,p.kind);
      if (!result.complete) {
        // Keep existing non-indexed previews usable at their established URLs while excluding them from discovery.
        if (C.CONFIG.priorityLanguages.includes(l.code) && ['/news/search','/calendar','/market-memory'].includes(p.route)) previews.push({p,l});
        continue;
      }
      // Keep complete historical translations available at their saved URLs
      // even when the English story is withdrawn from search.
      if (withheld) {previews.push({p,l}); continue;}
      if(!published.has(p.route)) published.set(p.route,[]);
      published.get(p.route).push(l.code);routes[l.code].add(p.route);
      const requiredKeys=['metadata','heading','main','interface'].flatMap(group=>[...(layout.groups[group]||[])]);
      const dates=requiredKeys.map(k=>Date.parse(dict[k]?.at)).filter(Number.isFinite);
      const translatedAt=dates.length?new Date(Math.max(...dates)).toISOString():null;
      metrics.push({code:l.code,route:p.route,kind:p.kind,coverage:result.coverage,sourceUpdatedAt:p.meta?.updatedAt||null,publishedAt:p.meta?.publishedAt||null,translatedAt});
    }
  }
  const render=(p,l,preview)=>{
    const available=published.get(p.route)||[], dict=l.code==='es' && p.spanishStoryDict ? p.spanishStoryDict : dicts.get(l.code);
    let {html}=C.localize(p.html,{code:l.code,route:p.route,available,routes:routes[l.code],dict});
    if(preview) html=html.replace(headLinks,'').replace(/<meta\b(?=[^>]*name=["']robots["'])[^>]*>/gi,'').replace('</head>','<meta name="robots" content="noindex,follow"></head>');
    const nav=languageLinks(p.route,available);
    html=html.replace('</body>',nav+'</body>');
    const out=routeFile(path.join(dist,l.path),p.route);
    fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,html);files.push({code:l.code,route:p.route});
  };
  for (const p of pages) {
    const codes=published.get(p.route);
    let en=p.html;
    if(codes) {
      en=en.replace('</head>',C.hreflangLinks(p.route,codes)+'\n</head>').replace('</body>',languageLinks(p.route,codes)+'</body>');
      const locs=[['en',C.enUrl(p.route)],...codes.map(code=>[C.lang(code).hreflang,C.localUrl(C.lang(code),p.route)])];
      const alts=[...locs,['x-default',C.enUrl(p.route)]].map(([lang,href])=>`<xhtml:link rel="alternate" hreflang="${lang}" href="${esc(href)}"/>`).join('');
      for(const [,href] of locs) urls.push(`<url><loc>${esc(href)}</loc>${alts}</url>`);
      for(const code of codes) {
        const l=C.lang(code);render(p,l,false);
        const totals=summary[code]||={pages:0,stories:0};totals[p.kind==='story'?'stories':'pages']++;
        if(!p.meta) continue;
        const d=dicts.get(code), title=d[C.key(p.meta.headline)]?.t;
        if (!title) continue;
        const link=new URL(C.localUrl(l,p.route)).pathname;
        indexes.get(code).push({url:link,original:p.route,title,originalTitle:p.meta.headline,symbols:[...new Set([...p.html.matchAll(/href="\/terminal\?sym=([^"&]+)/g)].map(m=>decodeURIComponent(m[1])))],description:d[C.key(p.meta.description||'')]?.t||'',publishedAt:p.meta.publishedAt});
        const age=now-Date.parse(p.meta.publishedAt);
        if(age>=0 && age<2*86400000) news.push(`<url><loc>${esc(C.CONFIG.site+link)}</loc><news:news><news:publication><news:name>FYNX Finance World</news:name><news:language>${l.news}</news:language></news:publication><news:publication_date>${esc(p.meta.publishedAt)}</news:publication_date><news:title>${esc(title)}</news:title></news:news></url>`);
      }
    }
    if(en!==fs.readFileSync(p.file,'utf8')) fs.writeFileSync(p.file,en);
  }
  for(const {p,l} of previews) render(p,l,true);
  for(const l of langs){
    languageDirectory(dist,l,routes[l.code],files);
    const dict=dicts.get(l.code);
    const labels=Object.fromEntries(require('../i18n/ui.json').filter(en=>dict[C.key(en)]).map(en=>[en,dict[C.key(en)].t]));
    fs.writeFileSync(path.join(output,l.code+'.json'),JSON.stringify({labels,routes:[...routes[l.code]],stories:indexes.get(l.code)}));
  }
  fs.writeFileSync(path.join(output,'languages.json'),JSON.stringify(locales));
  require('./i18n/media.cjs').writeMedia(dist,C,dicts);
  C.writeJson(manifest,{generatedAt:new Date(now).toISOString(),files,metrics});
  sitemap('sitemap-languages.xml',urls,'xmlns:xhtml="http://www.w3.org/1999/xhtml"',50000,dist);
  sitemap('news-sitemap-languages.xml',news,'xmlns:news="http://www.google.com/schemas/sitemap-news/0.9"',1000,dist);
  const robots=path.join(dist,'robots.txt');
  if(fs.existsSync(robots)){
    let s=fs.readFileSync(robots,'utf8');
    for(const f of ['sitemap-languages.xml','news-sitemap-languages.xml']) if(!s.includes(f)) s=s.trimEnd()+'\nSitemap: '+C.CONFIG.site+'/'+f+'\n';
    fs.writeFileSync(robots,s);
  }
  log(`Language editions: ${metrics.length} indexable translations, ${previews.length} non-indexed previews, ${news.length} news entries.`);
  return {published,summary,metrics,previews:previews.length};
}
module.exports={build,routeFile,sitemap};
if (require.main===module) {
  const dir=path.resolve(process.argv[2]||path.join(C.ROOT,'dist'));
  build(dir);
  if (fs.existsSync(path.join(dir,'intelligence/data/articles.json'))) require('./publisher-release.cjs').finish(dir);
}
