'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {JSDOM} = require('jsdom');
const {registry,validate,categories} = require('../../lib/wiki/articles.cjs');
const {directory} = require('../../lib/wiki/directory.cjs');
const {policies,reference} = require('../../lib/wiki/reference.cjs');
const {page} = require('../../lib/wiki/layout.cjs');
const {createIndex} = require('../../assets/js/wiki-search.js');
const preview = registry(true);
const release = registry();
const sample = require('../../content/wiki/private-equity.json');
const pages = [...directory(preview,true),...reference(preview),...policies()];
const seen = new Set(pages.map(p=>p.route));
const assets = {theme:'/theme.js',css:'/test.css',ui:'/wiki.js',search:'/search.js',index:'/index.json'};

test('article authoring rejects bad references, HTML, reserved paths, broken tables and untrusted URLs',()=>{
  validate(sample);
  for (const mutate of [
    a=>a.slug='a-z',a=>a.slug='../escape',a=>a.author=' ',a=>a.updatedAt='2988-09-01T00:00:00Z',
    a=>a.sections[0].citations=[999],a=>a.sections[0].paragraphs=['<script>'],
    a=>a.sources[0].url='javascript:alert(1)',a=>a.sources[0].url='https://name@example.com',
    a=>a.sections.find(s=>s.table).table.rows[0].pop(),a=>a.status='published',
    a=>a.related[0].slug=a.slug,a=>a.sections.pop() && a.sections.splice(0,3)
  ]) {
    const a=structuredClone(sample);
    mutate(a);
    assert.throws(()=>validate(a),String(mutate));
  }
});

test('every preview route is unique, has a canonical, semantic landmarks, real citations and valid anchors',()=>{
  assert.equal(seen.size,pages.length);
  const names=new Set();
  for (const p of pages) {
    const dom=new JSDOM(page(p,assets,true));
    const doc=dom.window.document;
    assert(!names.has(doc.title),p.route);
    names.add(doc.title);
    assert.equal(doc.querySelectorAll('main h1').length,1,p.route);
    assert.equal(doc.querySelector('link[rel=canonical]').href,'https://www.fynxfinanceworld.com'+p.route);
    assert.match(doc.querySelector('meta[name=robots]').content,/noindex/);
    const ld=JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent);
    assert.equal(ld['@graph'][0]['@type'],p.article?'Article':'WebPage');
    if (p.article) {
      assert.equal(doc.querySelectorAll('#references li').length,p.article.sources.length);
      assert.equal(doc.querySelectorAll('article section[id^=part] sup').length,p.article.sections.flatMap(s=>s.citations).length);
    }
    for (const a of doc.querySelectorAll('a[href]')) {
      const url=a.getAttribute('href');
      if (url.startsWith('#')) assert(doc.getElementById(url.slice(1)),p.route+' '+url);
      if (url.startsWith('/wiki')) assert(seen.has(url.split(/[?#]/)[0]),url);
    }
    dom.window.close();
  }
});

test('a draft can enrich local search without displacing the existing Map on release',()=>{
  for (const a of preview.articles) {
    if (a.state.status==='published') continue;
    const before=release.records.get(a.slug);
    assert(!before || before.source!=='FYNX Wiki');
    assert(!reference(release).some(p=>p.route==='/wiki/'+a.slug));
    assert(![...release.records.values()].some(r=>r.body?.includes(a.summary)));
  }
  const lookup=createIndex([...preview.records.values()]);
  assert.equal(lookup('prviate eqiuty')[0].href,'/wiki/private-equity');
  assert.deepEqual(lookup('margin',{limit:3}).map(r=>r.slug).sort(),['brokerage-margin','futures-margin','profit-margin']);
  assert.equal(lookup('I.R.R.')[0].slug,'internal-rate-of-return');
  assert.equal(lookup('MOIC')[0].slug,'multiple-on-invested-capital');
  assert.equal(lookup('packaging business')[0].slug,'private-equity');
  assert.equal(lookup('MOIC',{language:'fr'}).length,0);
  for (const cat of Object.keys(categories)) assert(seen.has('/wiki/category/'+cat));
});

test('term names and aliases are escaped, even inside metadata and structured data',()=>{
  const evil='</script><script>alert(1)</script>';
  const html=page({route:'/wiki/test',title:evil,description:evil,content:''},assets,false);
  assert(!html.includes(evil));
  assert(!html.includes('noindex'));
});
