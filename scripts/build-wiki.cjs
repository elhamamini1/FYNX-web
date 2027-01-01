'use strict';
// Generate only in a clean public artifact. Source drafts and decision logs stay outside it.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {registry} = require('../lib/wiki/articles.cjs');
const {directory} = require('../lib/wiki/directory.cjs');
const {reference,policies} = require('../lib/wiki/reference.cjs');
const {library:makeLibrary} = require('../lib/wiki/library.cjs');
const {countries} = require('../lib/wiki/atlas-data.cjs');
const {comparisonIndex} = require('../lib/wiki/atlas.cjs');
const {searchRows} = require('../lib/wiki/discovery.cjs');
const {further} = require('../lib/wiki/dictionary.cjs');
const {page} = require('../lib/wiki/layout.cjs');
const {SITE} = require('./intelligence/publication.cjs');
const digest = data => createHash('sha256').update(data).digest('hex').slice(0,16);
const wikiRoute = s => /^\/wiki(?:\/|$)/.test(s);

// The source link audit runs before packaging. Give it the same set of
// published pages without ever writing Wiki output to the source tree.
function publication(preview=false) {
  const data=registry(preview);
  const books=makeLibrary();
  const pages=[...directory(data,preview,books),...reference(data),...policies()];
  return {data,books,pages};
}

function build(out,{preview=false}={}) {
  if (preview && path.resolve(out)!==path.resolve(__dirname,'../output/wiki-preview')) throw Error('Use the isolated preview directory');
  const read=file=>fs.readFileSync(path.join(out,file),'utf8');
  function write(file,data) {
    const target = path.join(out,file);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.writeFileSync(target,data);
  }
  const {data,books,pages}=publication(preview);
  const rows=searchRows(data,books);
  if (new Set(rows.map(r=>r.slug)).size!==rows.length) throw Error('Duplicate Wiki search slug');
  const index=JSON.stringify(rows);
  const comparisons=JSON.stringify(comparisonIndex(countries()));
  const atlasFile='assets/data/wiki-atlas-'+digest(comparisons)+'.json';
  const indexFile='assets/data/wiki-'+digest(index)+'.json';
  for (const file of fs.readdirSync(path.join(out,'assets/data'))) {
    if (/^wiki-(?:atlas-)?[a-f0-9]{16}\.json$/.test(file)) fs.unlinkSync(path.join(out,'assets/data',file));
  }
  write(indexFile,index);
  write(atlasFile,comparisons);
  const asset=file=>'/'+file+'?v='+digest(read(file));
  const assets={assistant:asset('assets/js/fynx-assistant.js'),discovery:asset('assets/js/discovery.js'),atlas:'/'+atlasFile,theme:asset('assets/js/site-theme-init.js'),css:asset('assets/css/wiki.css'),shelf:asset('assets/css/wiki-shelf.css'),books:asset('assets/css/wiki-books.css'),home:asset('assets/js/wiki-home.js'),formulas:asset('assets/js/wiki-formulas.js'),practice:asset('assets/js/wiki-practice.js'),ui:asset('assets/js/wiki.js'),search:asset('assets/js/wiki-search.js'),index:'/'+indexFile};
  const routeFile='assets/config/url-routes.json', libraryFile='assets/resource-index.json';
  const routes=JSON.parse(read(routeFile));
  const library=JSON.parse(read(libraryFile)).filter(r=>!wikiRoute(r.url));
  // Publish only names and stable identifiers to the shared library. A
  // bookmark must be resolvable in Home without fetching the full Wiki.
  const wikiTerms=[];
  if (!preview) for (const row of rows) {
    if (row.source!=='Finance Map' || row.href!=='/finance-map/'+row.slug || !/^[a-z0-9-]+$/.test(row.slug)) continue;
    const file=row.href.slice(1)+'.html';
    const html=read(file);
    if (!html.includes('<p class="ft-go">')) throw Error('Missing term controls '+row.slug);
    wikiTerms.push([row.slug,row.title]);
    let next=html;
    if (!next.includes('data-wiki-term-controls')) {
      const script=html.includes('/assets/js/discovery.js')?'':'<script defer src="'+assets.discovery+'"></script>';
      next=next.replace('</head>',script+'</head>').replace(/(<p class="ft-go">.*?)<\/p>/,'$1<span data-wiki-term-controls></span></p>');
    }
    if (!next.includes('data-wiki-further')) {
      const more=further(row.slug,data.records);
      if (more && !next.includes('<p class="ft-note">')) throw Error('Missing term note '+row.slug);
      next=next.replace('<p class="ft-note">',()=>more+'<p class="ft-note">');
    }
    if (next!==html) write(file,next);
  }
  const locs=[];
  const generated=new Set();
  for (const p of pages) {
    const {route,title,description,article}=p;
    if (!/^\/wiki(?:\/[a-z0-9-]+)*$/.test(route) || generated.has(route)) throw Error('Invalid Wiki route '+route);
    generated.add(route);
    routes[route+'.html']=route;
    write(route.slice(1)+'.html',page(p,assets,preview));
    if (!preview && !p.noindex) locs.push(`  <url><loc>${SITE}${route}</loc>${article?'<lastmod>'+article.updatedAt+'</lastmod>':''}</url>`);
    if (route==='/wiki' || article || p.book || p.resource) library.push({url:route,...(route==='/wiki'&&!preview?{wikiIndex:assets.index,wikiTerms}:{}),title:article||p.book||p.resource?title:'FYNX Wiki',description,category:'FYNX Wiki',topic:'Learning',keywords:article?article.aliases.join(' '):p.keywords||'Financial encyclopedia definitions glossary'});
    for (const {href} of article?.links || []) {
      if (!href.startsWith('/finance-map/')) continue;
      const file=href.slice(1)+'.html';
      const anchor='<p class="ft-go">';
      const html=read(file);
      if (!html.includes(anchor)) throw Error('Missing Map actions '+href);
      if (!html.includes('href="'+route+'"')) write(file,html.replace(anchor,anchor+`<a class="ft-button" href="${route}">Read in FYNX Wiki</a>`));
    }
  }
  for (const file of ['learn.html','finance-map.html','trading-glossary.html']) {
    const html=read(file);
    if (!html.includes('href="/wiki"')) {
      const next=html.replace('<a href="/explore">Find a resource</a><button type="button" data-save-resource>', '<a href="/wiki">FYNX Wiki</a>$&');
      if (next===html) throw Error('Missing resource navigation '+file);
      write(file,next);
    }
  }
  const financials='tools/company-financials.html';
  const guide=read(financials);
  if (!guide.includes('id="net-margin-example"')) {
    const example='<p>For a company reporting revenue of 100 and net income of 8';
    if (!guide.includes(example)) throw Error('Missing net margin example');
    write(financials,guide.replace(example,example.replace('<p>', '<p id="net-margin-example">')));
  }
  write(routeFile,JSON.stringify(routes,null,2)+'\n');
  write(libraryFile,JSON.stringify(library,null,2)+'\n');
  const sitemap=read('sitemap.xml').replace(/^ *<url><loc>[^<]*\/wiki(?:\/[^<]*)?<\/loc>.*<\/url>\n/gm,'');
  write('sitemap.xml',sitemap.replace('</urlset>',locs.join('\n')+'\n</urlset>'));
  const report={preview,counts:data.counts,concepts:data.records.size,searchEntries:rows.length,pages:pages.length,indexable:locs.length};
  console.log('FYNX Wiki',report);
  return report;
}
module.exports={build,publication};
