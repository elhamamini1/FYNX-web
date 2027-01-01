'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const {JSDOM}=require('jsdom');
const {book,slugs,charts,PHOTOS,plate}=require('../../lib/wiki/books.cjs');
const {TOPICS}=require('../../lib/wiki/topics.cjs');
const {volumes}=require('../../lib/wiki/volumes.cjs');
const {SOURCES,CHECKED}=require('../../content/wiki-books/sources.cjs');
const root=path.join(__dirname,'../..');

test('every book on the shelf and every subject volume has a long text',()=>{
  for (const t of TOPICS) { const b=book(t.slug); assert(b,t.slug); assert(b.words>=1350,t.slug+' '+b.words); assert(b.sections.length>=10,t.slug); assert(b.facts.includes('<dt>')); assert(b.body.includes('wb-question')); assert(plate(t.slug).includes(t.art)); }
  for (const v of volumes()) assert(book('volume-'+v.slug)?.words>=600,v.slug);
  const known=new Set([...TOPICS.map(t=>t.slug),...volumes().map(v=>'volume-'+v.slug)]);
  for (const s of slugs()) assert(known.has(s),'No page opens '+s);
});

test('book markup is sound: unique targets, working citations, full tables and described pictures',()=>{
  for (const s of slugs()) {
    const b=book(s), doc=JSDOM.fragment(b.facts+b.contents([])+b.body+b.sources);
    const ids=[...doc.querySelectorAll('[id]')].map(e=>e.id);
    assert.equal(new Set(ids).size,ids.length,s);
    for (const a of doc.querySelectorAll('a[href^="#"]')) assert(ids.includes(a.getAttribute('href').slice(1)),s+' '+a.getAttribute('href'));
    assert(!/\[\[|\]\]|\[\^|\*\*|undefined|NaN/.test(doc.textContent),s);
    for (const img of doc.querySelectorAll('img')) { assert(img.alt.length>10,s); assert(fs.existsSync(path.join(root,img.getAttribute('src'))),s); }
    for (const c of doc.querySelectorAll('.wb-chart')) { assert(c.querySelector('[role=img]').getAttribute('aria-label').length>20,s); assert(c.querySelector('table tbody tr'),s); }
    assert(!/fact.checked|reviewed by|guaranteed return/i.test(b.sources),s);
    if (b.cited.length) assert.match(b.sources,/not been through the Wiki’s signed expert review/);
  }
});

test('sources are public https pages, and nothing in the content folder is unused',()=>{
  const cited=new Set(slugs().flatMap(s=>book(s).cited)), text=slugs().map(s=>fs.readFileSync(path.join(root,'content/wiki-books',s+'.txt'),'utf8')).join('\n');
  for (const [k,[who,title,url]] of Object.entries(SOURCES)) { assert(who&&title,k); assert.equal(new URL(url).protocol,'https:',k); assert(cited.has(k),'Unused source '+k); }
  for (const k of Object.keys(charts)) assert(text.includes('@chart '+k+'\n'),'Unused chart '+k);
  for (const k of Object.keys(PHOTOS)) assert(text.includes('@photo '+k+'\n'),'Unused photo '+k);
  assert.match(CHECKED,/^\d{4}-\d\d-\d\d$/);
});

test('chart points agree with the worked examples in the text',()=>{
  const near=(a,b,e=1)=>assert(Math.abs(a-b)<e,a+' '+b), last=(k,i)=>charts[k].series[i][1].at(-1);
  near(last('compound',0),452593); near(last('compound',1),149745); near(last('simple-compound',0),76123);
  near(charts.amortization.series[0][1][0],21655); near(charts.amortization.series[1][1][29],23621);
  near(charts['bond-price'].series[1][1][4],925.61,.01); near(last('reinvest',0),100627); near(charts['losing-streak'].series[2][1].at(-1),34.87,.01);
  near(charts['bitcoin-supply'].rows[3][1],19.6875,1e-9); near(charts['loan-rate'].rows[3][1],1798.65,.01);
  near(charts.spending.rows.reduce((n,r)=>n+r[1],0),100,1e-9); near(charts.fico.rows.reduce((n,r)=>n+r[1],0),100,1e-9); near(charts['gold-stock'].rows.reduce((n,r)=>n+r[1],0),224200,1);
});
