'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const {registry}=require('../../lib/wiki/articles.cjs');
const {library}=require('../../lib/wiki/library.cjs');
const {fields,subjectPaths}=require('../../lib/wiki/subjects.cjs');
const {distribution,study}=require('../../lib/wiki/study.cjs');
const {searchRows}=require('../../lib/wiki/discovery.cjs');
const {history}=require('../../lib/wiki/history.cjs');
const {relatedCoverage}=require('../../lib/wiki/coverage.cjs');
const {createIndex}=require('../../assets/js/wiki-search.js');
const data=registry(),books=library(),rows=searchRows(data,books),find=createIndex(rows);
const routes=new Set(Object.values(require('../../assets/config/url-routes.json')));
const bySlug=new Map(rows.map(r=>[r.slug,r]));
test('47 ordered fields resolve real readings and product destinations, including the WACC chain',()=>{
  assert.equal(fields.length,47);
  assert.equal(new Set(fields.map(f=>f.slug)).size,47);
  for (const field of subjectPaths(data.records)) {
    assert(field.steps.length>=3);
    assert(routes.has('/news/'+field.desk));
    for(const url of field.tools.keys())assert(routes.has(url.split(/[?#]/)[0]),url);
    for(let i=1;i<field.keys.length;i++)assert(bySlug.get(field.keys[i-1]).related.includes(field.keys[i]));
  }
  assert.equal(bySlug.size,rows.length);
  const path=fields.find(r=>r.slug==='corporate-finance');
  assert.deepEqual(path.keys,['corporate-finance','capital-structure','cost-of-capital','wacc','discounted-cash-flow','business-valuation']);
});
test('question framing preserves acronyms, calculator intent and categories',()=>{
  for (const [q,href] of [
    ['How does WACC work?','/finance-map/wacc'],['What is portfolio diversification?','/finance-map/diversification'],
    ['What is the IMF?','/finance-map/imf'],['WACC calculator',rows.some(r=>r.href==='/corporate-finance/cost-of-capital#wacc')?'/corporate-finance/cost-of-capital#wacc':'/corporate-finance/cost-of-capital'],
    ['Compound interest calculator','/tools/compound'],['options payoff calculator','/tools/options'],
    ['dividend yield calculator','/markets/dividends#income-form']
  ])assert.equal(find(q)[0]?.href,href,q);
  assert.equal(find('wealth management',{kind:'subject'})[0].href,'/wiki/subjects#wealth-management');
  assert.equal(find('valuation',{kind:'video'})[0].href,'/learn/paths#valuation');
  assert.equal(find('Federal Reserve',{kind:'institution'})[0].slug,'federal-reserve');
  assert.equal(find('WACC',{language:'de'}).length,0);
  assert.equal(find('forex',{kind:'news'})[0].href,'/news/forex');
});
test('the printed WACC and present values reproduce independently',()=>{
  const article=require('../../content/wiki/wacc.json');
  const wacc=(60*0.11+40*0.06*(1-0.25))/100;
  assert.equal((wacc*100).toFixed(2),'8.40');
  assert.equal((109/(1+wacc)-100).toFixed(2),'0.55');
  assert.equal((109/1.10-100).toFixed(2),'-0.91');
  assert.equal(article.sections[1].table.rows.at(-1)[3],'8.40 pp');
  if(!data.articles.some(a=>a.slug==='wacc'))assert(!JSON.stringify(rows).includes(article.summary));
});
test('historical growth snapshot retains source, year, exclusions, zeros and negative observations',()=>{
  const sample=require('../../assets/docs/wiki-growth-2025.json');
  const observations=sample.rows.filter(r=>r[3]===2025).map(r=>r[4]).sort((a,b)=>a-b);
  assert.equal(observations.length,198);
  assert.equal(sample.rows.length-observations.length,21);
  assert.equal((observations[98]+observations[99])/2,3.524);
  assert.match(study().content,/3\.52%/);
  const rows=[[-2,2025],[0,2025],[null,2025],[99,2024]].map(([value,year])=>({indicators:{x:{value,year}}}));
  assert.equal(distribution(rows,'x',2025).median,-1);
  assert.equal(distribution(rows,'x',2020).median,null);
});
test('history anchor list and exact, dated news links preserve source and do not leak markup',()=>{
  const page=JSDOM.fragment(history(data.records).content);
  assert.equal(page.querySelectorAll('[data-era]').length,8);
  for(const a of page.querySelectorAll('a[href^="#"]'))assert(page.querySelector(a.hash));
  const item={slug:'price-report',headline:'Inflation <img> slows',sources:[{publisher:'A & B'}],publishedAt:'2026-01-01T12:00:00Z'};
  const html=relatedCoverage('inflation',[item]);
  assert.match(html,/A &amp; B/);
  assert(!html.includes('<img>'));
  assert.equal(relatedCoverage('inflation',[{...item,slug:'../report'}]),'');
  assert.equal(relatedCoverage('inflation',[{...item,publishedAt:'2999-01-01'}]),'');
  assert.equal(relatedCoverage('venture-capital',[item]),'');
});
