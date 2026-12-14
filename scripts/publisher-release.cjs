'use strict';
// The Pages and Vercel builds use the same clean package and the same decisions.
const fs = require('node:fs');
const path = require('node:path');
const Editorial = require('./intelligence/editorial.cjs');
const {panel} = require('./intelligence/observation.cjs');
const {esc} = require('./intelligence/render.cjs');
const {SITE} = require('./intelligence/publication.cjs');
const {desks} = require('../assets/js/public-sections.js');
const read = file => fs.readFileSync(file,'utf8');
const write = (file,html) => fs.writeFileSync(file,html);
function prepare(dir) {
  const base=path.join(dir,'intelligence');
  const decisions=Editorial.inventory(Editorial.records(path.join(base,'data')));
  const withheld=new Set();
  for(const [slug,decision] of decisions) {
    if(decision.index) continue;
    const file=path.join(base,slug,'index.html');
    const html=read(file).replace(/<meta name="robots" content="[^"]+">/,'<meta name="robots" content="noindex,follow">');
    if(!html.includes('content="noindex,follow"')) throw Error('Missing robots metadata for '+slug);
    write(file,html);
    withheld.add(SITE+'/intelligence/'+slug+'/');
  }
  for(const name of ['sitemap.xml','news-sitemap.xml']) {
    const file=path.join(base,name);
    write(file,read(file).replace(/<url><loc>([^<]+)<\/loc>[\s\S]*?<\/url>\s*/g,(entry,url)=>withheld.has(url)?'':entry));
  }
  fs.rmSync(path.join(base,'data/review.json'),{force:true});
  console.log('Intelligence search exclusions: '+withheld.size+' of '+decisions.size+'. All bookmarks retained.');
}
function archivedLeads(dir,slug,code,now) {
  const {reports}=JSON.parse(read(path.join(dir,'assets/world/news/news-'+slug+'.json')));
  const seen=new Set(), items=[];
  for (const [at,title,source,language,id] of reports) {
    const age=now-Date.parse(at);
    if (!Number.isFinite(age) || age<0 || age>366*86400000 || !title?.trim() ||
        language!==code || !/^[a-f0-9]{64}$/.test(id) || !/^https:\/\//i.test(source)) continue;
    const url=new URL(source);
    if (url.username || url.password || url.port || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(url.hostname)) continue;
    const key=title.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
    if (seen.has(key)) continue;
    seen.add(key);
    const params=new URLSearchParams({id,edition:'global',category:'all',desk:slug,lang:code});
    items.push(`<article class="newsroom-story newsroom-story-secondary"><p class="newsroom-story-source">${esc(url.hostname.replace(/^www\./,''))} · <time datetime="${esc(at)}">${esc(at.slice(0,10))}</time></p><h3><a href="/news/article?${esc(params)}">${esc(title)}</a></h3></article>`);
    if (items.length===3) break;
  }
  return items.join('');
}
// Add only supplemental English interactions after the translation pipeline
// has validated the core article. Never publish partial English charts in other languages.
function finish(dir,now=Date.now()) {
  const base=path.join(dir,'intelligence');
  const articles=Editorial.records(path.join(base,'data')), decisions=Editorial.inventory(articles,now);
  for(const r of articles) {
    const file=path.join(base,r.slug,'index.html');
    let html=read(file);
    if (html.includes('id="observations"')) continue;
    const target='<section class="fx-panel" id="overview"';
    if (!html.includes(target)) throw Error('Unrecognized article template '+r.slug);
    const decision=decisions.get(r.slug);
    html=html.replace('</head>','<link rel="stylesheet" href="/assets/css/observation-range.css?v=1"><script defer src="/assets/js/observation-range.js?v=1"></script></head>')
      .replace('href="#analysis">each market','href="#observations">each market')
      .replaceAll('Verified data','Calculated data').replaceAll('Verified market data','Market observations')
      .replace('Year to date</th>','Since first observation this year</th>')
      .replace('From 12-mo high</th>','From recorded high</th>')
      .replace('What to watch next','Calendar at publication')
      .replace(target,()=>panel(r,decision)+'\n'+target);
    write(file,html);
  }
  const manifest=JSON.parse(read(path.join(dir,'assets/i18n/build.json')));
  let count=0;
  for (const entry of Object.values(desks)) {
    if (!entry.build) continue;
    for (const code of ['en',...manifest.metrics.filter(m=>m.route===entry.path && ['es','fr'].includes(m.code)).map(m=>m.code)]) {
      const file=path.join(dir,code==='en'?'':code,entry.path+'.html');
      const rows=archivedLeads(dir,entry.slug,code,now);
      if (!rows) continue;
      const label={en:'From the reporting archive',es:'Del archivo de noticias',fr:'Archives de presse'}[code];
      const html=read(file).replace(/<div data-newsroom-lead(?:="")?><\/div>/,()=>`<div data-newsroom-lead><div data-saved-leads><h2>${label}</h2>${rows}</div></div>`)
        .replace(/(data-newsroom-stories(?:="")? )aria-busy="true"/,'$1aria-busy="false"');
      if (!html.includes('data-saved-leads')) throw Error('No static news mount in '+file);
      write(file,html);
      count++;
    }
  }
  console.log('Packaged '+articles.length+' research panels and '+count+' dated section fallbacks.');
}
module.exports={prepare,finish,archivedLeads};
