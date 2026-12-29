'use strict';
// Inspect the actual release, including non-indexed and localized pages, after access protection.
const fs=require('node:fs');
const path=require('node:path');
const {parse}=require('parse5');
const {canonicalPath}=require('./url-routing.cjs');
const {publisher,seller}=require('./build-adsense-verification.cjs');
const {SITE}=require('./intelligence/publication.cjs');
const adCode=/adsbygoogle|data-ad-(?:slot|client)|pagead2\.googlesyndication|googleads\.g\.doubleclick\.net|googletag\.display\s*\(/i;
function audit(dir) {
  require('./public-file-policy.cjs').checkTree(dir);
  const read=file=>fs.readFileSync(path.join(dir,file),'utf8');
  const files=new Set(fs.readdirSync(dir,{recursive:true}).filter(file=>fs.statSync(path.join(dir,file)).isFile()));
  const pages=new Map([...files].filter(f=>f.endsWith('.html')).map(f=>[canonicalPath(f),f]));
  const errors=[],warnings=[],rows=[],listed=new Set(), titles=new Map();
  if (read('ads.txt').trim()!==seller) errors.push('Seller record mismatch');
  for (const name of ['review.json','archive.json']) if (files.has('intelligence/data/'+name)) errors.push('Internal file packaged: '+name);
  for (const f of files) if (/\.(m?js|html)$/.test(f) && adCode.test(read(f))) errors.push('Advertising code in '+f);
  const robots=read('robots.txt');
  const maps=new Set();
  function collect(f) {
    if(maps.has(f)) return;
    maps.add(f);
    const xml=read(f), index=xml.includes('<sitemapindex');
    for(const [,value] of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
      const url=new URL(value);
      if (url.origin!==SITE || url.search || url.hash) errors.push('Invalid sitemap URL '+value);
      if (index) collect(url.pathname.slice(1));
      else if (!pages.has(url.pathname)) errors.push('Missing sitemap target '+value);
      else listed.add(url.pathname);
    }
  }
  for (const [,map] of robots.matchAll(/^Sitemap:\s+(\S+)/gm)) collect(new URL(map).pathname.slice(1));
  if (!listed.has('/') || !maps.has('sitemap-languages.xml')) errors.push('Missing sitemap discovery');
  let links=0,images=0,stories=0;
  for (const [route,file] of pages) {
    const html=read(file), base=SITE+route;
    let title='', canonical='', noindex=false, heads=0, main=0, text='', article=false, verification=0;
    function visit(n,body=false) {
      const tag=n.tagName;
      if (tag==='script'||tag==='style'||tag==='template') return;
      if (tag==='body') body=true;
      if (body && n.nodeName==='#text') text+=' '+n.value;
      if (tag==='title' && !body) title=n.childNodes[0]?.value?.trim() || '';
      if (tag==='main') main++;
      if (tag==='h1') heads++;
      const a=Object.fromEntries((n.attrs||[]).map(x=>[x.name,x.value]));
      if (a.name==='robots' && /noindex/i.test(a.content)) noindex=true;
      if (a.rel==='canonical') canonical=a.href;
      if (a.name==='google-adsense-account') {
        verification++;
        if (a.content!==publisher || body) errors.push('Invalid ownership metadata '+route);
      }
      if (a['data-intel-id']) article=true;
      if (tag==='img') {
        images++;
        if (!a.src && !a['data-src']) warnings.push('Image needs dynamic source '+route);
        if (a.alt===undefined) warnings.push('Missing alternative text '+route);
      }
      const link=a.href || a.src || a.action || (a.property==='og:image' && a.content);
      if (link && !link.startsWith('#')) {
        let u;
        try {u=new URL(link,base);} catch {errors.push('Invalid link '+route);return;}
        if (u.origin===SITE) {
          links++;
          const dest=decodeURIComponent(u.pathname);
          if (!pages.has(dest) && !files.has(dest.slice(1)) && !dest.startsWith('/api/')) errors.push(route+' → '+dest);
        }
      }
      for(const child of n.childNodes||[]) visit(child,body);
    }
    visit(parse(html));
    if (route==='/' && verification!==1 || verification>1) errors.push('Ownership metadata count '+route);
    if (listed.has(route) && (noindex || canonical!==base || !title)) errors.push('Search metadata mismatch '+route);
    const titleKey=(html.match(/<html[^>]* lang="([^"]+)"/i)?.[1]||'en')+'|'+title;
    if (listed.has(route) && titles.has(titleKey)) warnings.push('Repeated title '+route+' and '+titles.get(titleKey));
    if (listed.has(route)) titles.set(titleKey,route);
    if (article) {
      stories++;
      if (!html.includes('member-story') || !html.includes('fx-sources') || !html.includes('isBasedOn') ||
          html.includes('id="analysis"') || !html.includes('dateModified') || !html.includes('datePublished')) errors.push('Missing sources, dates or access protection '+route);
      if (route.startsWith('/intelligence/') && !html.includes('data-range-price')) errors.push('No original observation '+route);
    }
    const length=text.replace(/\s+/g,' ').trim().length;
    if (listed.has(route) && (!heads || !main || length<350)) warnings.push('Inspect dynamic or short content '+route);
    if (listed.has(route) && !length) errors.push('Empty indexed page '+route);
    rows.push({route,listed:listed.has(route),noindex,title,canonical,heads,main,length,article,verification});
  }
  for (const m of JSON.parse(read('assets/i18n/build.json')).metrics) {
    for(const key of ['heading','main','interface','metadata']) if ((m.coverage[key]??1)!==1) errors.push('Incomplete translation '+m.code+' '+m.route);
  }
  const totals={pages:pages.size,listed:listed.size,stories,links,images,sitemaps:maps.size,warnings:warnings.length,errors:errors.length};
  return {totals,errors,warnings,rows};
}
module.exports={audit,adCode};
if (require.main===module) {
  const report=audit(path.resolve(process.argv[2]||'dist'));
  if (process.argv[3]) fs.writeFileSync(process.argv[3],JSON.stringify(report,null,2));
  console.log('Publication audit',report.totals);
  if (report.warnings.length) console.warn([...new Set(report.warnings)].slice(0,12));
  if (report.errors.length) {console.error([...new Set(report.errors)].slice(0,20));process.exitCode=1;}
}
