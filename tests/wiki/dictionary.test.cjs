'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const {JSDOM} = require('jsdom');
const {registry,categories} = require('../../lib/wiki/articles.cjs');
const {essentials} = require('../../lib/wiki/essentials.cjs');
const {inventory} = require('../../lib/wiki/catalog.cjs');
const {dictionary,pairs,further} = require('../../lib/wiki/dictionary.cjs');
const {TOPICS,stage,topicShelf} = require('../../lib/wiki/topics.cjs');
const {searchRows} = require('../../lib/wiki/discovery.cjs');
const {library} = require('../../lib/wiki/library.cjs');
const formulas = require('../../assets/js/wiki-formulas.js');
const practice = require('../../assets/js/wiki-practice.js');
const {createIndex} = require('../../assets/js/wiki-search.js');
const data = registry(), {records} = data;
const rows = searchRows(data,library());
const pages = new Map(dictionary(records,[['personal',[]]]).map(p=>[p.route,p]));

test('short Wiki entries are complete, distinct and never pose as reviewed articles',()=>{
  const taken=new Set(inventory().concepts.map(c=>c.slug)), names=new Map();
  for (const t of essentials().values()) {
    assert(!taken.has(t.slug),t.slug); assert(categories[t.category],t.slug);
    for (const n of [t.title,...t.aliases]) { const k=n.toLowerCase(); assert(!names.has(k)||names.get(k)===t.slug,n); names.set(k,t.slug); }
    assert(t.related.length>=3 && t.related.every(s=>records.has(s) && s!==t.slug),t.slug);
    for (const k of ['definition','how','why','example','watch']) assert.match(t[k],/^[A-Z$0-9].{25,}[.]$/,t.slug+' '+k);
    const page=pages.get(t.href), doc=JSDOM.fragment(page.content);
    assert(!page.article && !/Reviewed by|Fact.checked/i.test(page.content));
    assert.match(doc.querySelector('.edition').textContent,/not a reviewed long article/);
    for (const a of doc.querySelectorAll('aside a')) assert(doc.querySelector(a.getAttribute('href')),t.slug);
  }
});

test('common questions now lead to the right entry',()=>{
  const find=createIndex(rows);
  for (const [q,slug] of Object.entries({inflation:'inflation','P/E':'price-to-earnings-ratio',EPS:'earnings-per-share','401k':'401k','Roth IRA':'roth-ira',HELOC:'home-equity-line-of-credit',
    'bear market':'bear-market',recession:'recession','balance sheet':'balance-sheet','junk bond':'high-yield-bond','rule of 72':'rule-of-72',ROI:'return-on-investment'})) assert.equal(find(q)[0]?.slug,slug,q);
  assert.equal(find('APR vs APY')[0]?.href,'/wiki/compare/apr-vs-apy');
});

test('each comparison has a full table, two real entries and one page',()=>{
  const list=pairs(records);
  assert(list.length>=45);
  for (const c of list) {
    assert(c.rows.length>=4 && c.rows.every(r=>r.length===3 && r.every(Boolean)),c.key);
    const doc=JSDOM.fragment(pages.get(c.route).content);
    assert.deepEqual([...doc.querySelectorAll('.comparison a')].map(a=>a.getAttribute('href')),[c.a.href,c.b.href]);
  }
  assert.match(further('etf',records),/etf-vs-mutual-funds/);
  assert.equal(further('takaful',records),'');
});

test('formulas agree with the worked examples in the entries, and refuse impossible inputs',()=>{
  const {formulas:list,show,defaults,find}=formulas;
  assert.equal(new Set(list.map(f=>f.slug)).size,list.length);
  for (const f of list) { assert(records.has(f.slug),f.slug); assert(Number.isFinite(f.run(defaults(f))),f.slug); }
  const says={'compound-interest':'$1,628.89','simple-interest':'$360','present-value':'$1,000','annualized-return':'10%',apy:'5.12%',mortgage:'$1,199.10','price-to-earnings-ratio':'15x',
    'peg-ratio':'1.5','earnings-per-share':'$2.50','break-even-point':'500','debt-to-income-ratio':'35%','interest-coverage-ratio':'5x','enterprise-value':'$650',wacc:'7.5%',refinancing:'25','dividend-yield':'4%',inflation:'3%'};
  for (const [slug,text] of Object.entries(says)) assert.equal(show(find(slug).run(defaults(find(slug))),find(slug).unit),text,slug);
  // An entry's own example must contain its formula's answer.
  const loose={'compound-interest':'1,629','future-value':'7,401','rule-of-72':'12 years','price-elasticity':'2','ebitda':'85','free-cash-flow':'55','enterprise-value':'650'};
  for (const f of list) { const t=essentials().get(f.slug); if (!t) continue; const v=show(f.run(defaults(f)),f.unit).replace(/[$%x]| years/g,''); assert(t.example.includes(loose[f.slug]||v)||t.example.includes(v.replace(/\.50$/,'.5')),f.slug+' '+v); }
  assert.equal(show(find('current-ratio').run({a:1,l:0}),'x'),'—');
  assert.equal(show(find('break-even-point').run({f:1,p:5,c:5}),''),'—');
  assert.equal(show(find('price-to-earnings-ratio').run({p:10,e:-1}),'x'),'—');
  assert.equal(show(find('mortgage').run({a:1200,r:0,t:1}),'$'),'$100');
});

test('quiz rounds repeat for a day, hide the answer and offer four different choices',()=>{
  assert.deepEqual(practice.make(rows,20818,5),practice.make(rows,20818,5));
  assert.notDeepEqual(practice.make(rows,20818,5),practice.make(rows,20819,5));
  for (let day=20800;day<21200;day++) for (const q of practice.make(rows,day,5)) {
    assert.equal(new Set(q.choices).size,4,q.slug); assert(q.choices.includes(q.answer));
    assert(!new RegExp('(?<![\\w-])'+q.answer.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\w-])','i').test(q.text),q.slug+': '+q.text);
    const row=records.get(q.slug); for (const c of q.choices) if (c!==q.answer) assert(!row.related.some(s=>practice.plain(records.get(s).title)===c),q.slug);
  }
});

test('the topic shelf works as plain links and every cover exists',()=>{
  const doc=JSDOM.fragment(topicShelf(records)+stage(records));
  const links=[...doc.querySelectorAll('.stacks li a')];
  assert.equal(links.length,TOPICS.length);
  assert.equal(new Set(links.map(a=>a.getAttribute('href'))).size,TOPICS.length);
  for (const [i,t] of TOPICS.entries()) { assert.equal(links[i].getAttribute('href'),records.get(t.slug).href); assert(fs.statSync(path.join(__dirname,'../..',t.art)).size<70*1024,t.slug); assert(links[i].querySelector('.sr').textContent); }
  assert(!/most read|trending|popular/i.test(doc.textContent));
});

test('the Wiki covers the finance industry only: every news desk it links to is a finance desk',()=>{
  const finance='earnings-news banking business personal-finance private-equity venture-capital investing financial-advisors economics stocks markets commodities forex crypto-news fintech insurance real-estate retirement taxes bank-regulation central-banks federal-reserve small-business history'.split(' ');
  const desks=rows.filter(r=>r.kind==='news').map(r=>r.href.replace('/news/',''));
  assert.deepEqual(desks.filter(d=>!finance.includes(d)),[]);
});
