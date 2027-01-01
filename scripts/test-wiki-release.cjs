'use strict';
// Exercise the actual package, including the release gate and the shared library.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {registry} = require('../lib/wiki/articles.cjs');
const {createServer} = require('./serve-static-preview.cjs');
const {SITE} = require('./intelligence/publication.cjs');
const dist=path.resolve(__dirname,'../dist');
const read=file=>fs.readFileSync(path.join(dist,file),'utf8');
const routes=JSON.parse(read('assets/config/url-routes.json'));
const library=JSON.parse(read('assets/resource-index.json'));
const sitemap=read('sitemap.xml');
const data=registry();
const wiki=Object.values(routes).filter(s=>s==='/wiki'||s.startsWith('/wiki/'));
const indexFile=read('wiki.html').match(/data-index="\/(assets\/data\/wiki-[0-9a-f]+\.json)"/)[1];
const index=JSON.parse(read(indexFile));
const economies=require('../lib/wiki/atlas-data.cjs').countries();
assert.equal(index.filter(r=>['term','institution','country','book'].includes(r.kind)).length,data.records.size+7+economies.length);
assert.deepEqual(index,JSON.parse(JSON.stringify(require('../lib/wiki/discovery.cjs').searchRows(data,require('../lib/wiki/library.cjs').library()))));
assert.equal(index.filter(r=>r.source==='Finance library').length,7);
assert.equal(index.filter(r=>r.source==='Country finance atlas').length,economies.length);
assert.equal(library.filter(r=>r.url.startsWith('/wiki/book/')).length,7);
assert.deepEqual(index.filter(r=>r.source==='FYNX Wiki').map(r=>r.slug).sort(),data.articles.map(a=>a.slug).sort());
assert(!fs.existsSync(path.join(dist,'content')));
for (const row of index) {
  const path=row.href.split(/[?#]/)[0];
  assert.equal(routes[path+(path.endsWith('/')?'index.html':'.html')],path,row.href);
}
for (const file of ['learn.html','finance-map.html','trading-glossary.html','assets/js/terminal-header.js']) assert(read(file).includes('/wiki'),file);
for (const r of library.filter(r=>r.url.startsWith('/wiki'))) assert(wiki.includes(r.url),r.url);
const publishedWiki=library.find(r=>r.url==='/wiki');
assert.equal(publishedWiki.wikiIndex,'/'+indexFile);
assert.deepEqual(publishedWiki.wikiTerms,index.filter(row=>row.source==='Finance Map').map(row=>[row.slug,row.title]));
for (const [slug] of publishedWiki.wikiTerms) {
  const html=read('finance-map/'+slug+'.html');
  assert.equal(html.match(/data-wiki-term-controls/g)?.length,1,slug);
  assert.equal(html.match(/src="\/assets\/js\/discovery\.js/g)?.length,1,slug);
}
// Comparisons written for the Wiki are indexed. Ones generated from unsigned drafts never are.
const written=new Set(require('../lib/wiki/dictionary.cjs').pairs(data.records).map(c=>c.route));
const missing=['/wiki/unknown-invalid-slug'];
for (const file of fs.readdirSync(path.resolve(__dirname,'../content/wiki')).filter(f=>f.endsWith('.json'))) {
  const a=require('../content/wiki/'+file);
  const route='/wiki/'+a.slug;
  if (data.articles.some(entry=>a.id===entry.id)) {
    assert(wiki.includes(route));
    assert(library.some(r=>r.url===route));
    assert(read(route.slice(1)+'.html').includes('datePublished'));
  } else {
    assert(!wiki.includes(route) && !sitemap.includes('<loc>'+SITE+route+'</loc>'));
    assert(!read(indexFile).includes(JSON.stringify(a.summary).slice(1,-1)));
    missing.push(route);
  }
}

async function run() {
  const server=createServer({root:dist});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  try {
    for (const route of wiki) {
      const res=await fetch(base+route,{redirect:'manual'});
      assert.equal(res.status,200,route);
      const html=await res.text();
      assert(html.includes('<link rel="canonical" href="'+SITE+route+'">'),route);
      const excluded=['/wiki/search','/wiki/suggest'].includes(route)||(route.startsWith('/wiki/compare/')&&!written.has(route))||
        route.startsWith('/wiki/country/')||/^\/wiki\/book\/[^/]+\//.test(route);
      assert.equal(html.includes('content="noindex,follow"'),excluded,route);
      assert.equal(sitemap.includes('<loc>'+SITE+route+'</loc>'),!excluded,route);
      for (const suffix of ['.html','/']) {
        const alias=await fetch(base+route+suffix+'?q=private%20fund',{redirect:'manual'});
        assert.equal(alias.status,308,route);
        assert.equal(alias.headers.get('location'),base+route+'?q=private%20fund');
      }
    }
    for (const route of missing) assert.equal((await fetch(base+route)).status,404,route);
    console.log(`Wiki release passed: ${wiki.length} routes, ${wiki.length*2} redirects, ${missing.length} expected 404s and ${index.length} index entries.`);
  } finally { server.close(); }
}
run().catch(e=>{ console.error(e); process.exitCode=1; });
