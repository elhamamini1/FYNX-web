'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {currentEdition,MIN_EDITION}=require('../../scripts/build-intelligence.cjs');
const DAY=86400000, now=Date.parse('2027-01-05T12:00:00Z');
const rows=(count,age)=>Array.from({length:count},(_,i)=>({slug:'brief-'+age+'-'+i,publishedAt:new Date(now-age*DAY-i*60000).toISOString()}));
test('a long publishing gap keeps the last verified edition instead of an empty page',()=>{
  const all=rows(375,22), list=currentEdition(all,now);
  assert.deepEqual(list.map(r=>r.slug),all.map(r=>r.slug));
  assert.ok(list.every((r,i)=>r.publishedAt===all[i].publishedAt),'original dates are untouched');
  assert.equal(currentEdition(all,now+365*DAY).length,375,'the page never empties, however long the gap');
});
test('the first new briefs after a gap lead the page and older ones fill it, without duplicates',()=>{
  const all=[...rows(4,0.1),...rows(375,22)], list=currentEdition(all,now);
  assert.equal(list.length,MIN_EDITION);
  assert.deepEqual(list.slice(0,4).map(r=>r.slug),all.slice(0,4).map(r=>r.slug));
  assert.equal(new Set(list.map(r=>r.slug)).size,list.length);
});
test('normal publishing still uses only the 21 day window and the record cap',()=>{
  assert.equal(currentEdition([...rows(80,1),...rows(300,30)],now).length,80);
  assert.equal(currentEdition(rows(700,1),now).length,600);
  assert.deepEqual(currentEdition([],now),[]);
});
