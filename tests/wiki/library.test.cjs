'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {JSDOM} = require('jsdom');
const {library} = require('../../lib/wiki/library.cjs');
const {comparisonIndex} = require('../../lib/wiki/atlas.cjs');
const {countries} = require('../../lib/wiki/atlas-data.cjs');
const {createIndex} = require('../../assets/js/wiki-search.js');

const books = library();
const pages = new Map(books.pages.map(p=>[p.route,p]));

test('seven spines, covers and search destinations agree without JavaScript',()=>{
  const shelf = JSDOM.fragment(books.shelf);
  const links = selector=>[...shelf.querySelectorAll(selector)].map(a=>a.getAttribute('href'));
  const spines = links('.spine');
  assert.equal(new Set(spines).size,7);
  assert.deepEqual(spines,links('.selection'));
  assert.deepEqual(spines,books.rows.filter(r=>r.source==='Finance library').map(r=>r.href));
  assert.deepEqual(spines,books.pages.filter(p=>!p.noindex).map(p=>p.route));
  assert.equal(books.rows.filter(r=>!pages.has(r.href)).length,0);
  assert.equal(shelf.querySelectorAll('.spine .fw').length,7);
});

test('chapter pagination visits every chapter once before reaching the atlas',()=>{
  let route='/wiki/book/personal-finance';
  const visited=new Set();
  while (route!=='/wiki/book/countries') {
    assert(!visited.has(route),route);
    visited.add(route);
    const doc=JSDOM.fragment(pages.get(route).content);
    assert.equal(doc.querySelector('.contents a[aria-current]').getAttribute('href'),route);
    assert.equal(doc.querySelectorAll('.concept').length,doc.querySelectorAll('.marginalia a').length);
    route=doc.querySelector('.page-turn a:last-child').getAttribute('href');
  }
  assert.equal(visited.size,66);
});

test('book numerals, place codes, indicators and alternate spellings are searchable',()=>{
  const find=createIndex(books.rows);
  for (const [query,href] of Object.entries({
    'Book VII':'book/countries','Book IV':'book/investment-and-trading',
    'U.S. inflation':'country/us','UK finance':'country/gb','India growth':'country/in',
    'Türkiye':'country/tr','Turkey':'country/tr','UAE':'country/ae'
  })) assert.equal(find(query)[0]?.href,'/wiki/'+href,query);
});

test('comparison data carries the year, unit and sign, omitting unavailable observations',()=>{
  const rows=comparisonIndex(countries());
  assert.equal(rows.length,217);
  assert(!rows.some(r=>r.code==='TW'||r.code==='VA'));
  const us=rows.find(r=>r.code==='US');
  assert.deepEqual(us.values.currentAccount,[2025,'-3.825%']);
  assert.deepEqual(us.values.inflation,[2024,'2.95%']);
  const ca=rows.find(r=>r.code==='CA');
  assert.notEqual(ca.values.inflation[0],us.values.inflation[0]);
  const zero=comparisonIndex([{indicators:{growth:{year:2025,value:0}}}])[0];
  assert.deepEqual(zero.values.growth,[2025,'0%']);
});
