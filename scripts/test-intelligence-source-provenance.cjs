'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {presentationRecord}=require('./intelligence/source-provenance.cjs');
const C=require('./i18n/core.cjs');
const copy=require('../i18n/source-edition-copy.json');
const stem='snb-sees-elevated-inflation-ahead-moderate-global-growth';
const title='SNB sees elevated inflation ahead, moderate global growth';
const time='2026-12-10T09:07:08.000Z';
const when=()=>'Dec 10, 2026, 9:07 AM UTC';
const original={publisher:'Investing.com',title,url:`https://www.investing.com/news/economic-indicators/${stem}-93CH-5078470`,publishedAt:time};
const regional={publisher:'Investing.com Nigeria',title:title+' By Investing.com',url:`https://ng.investing.com/news/stock-market-news/${stem}-93CH-2853671`,publishedAt:'2026-12-10T09:07:04.000Z'};
const derived='Market context as of Dec 10, 2026, 8:33 AM UTC: USD/CHF was at 0.8569, +0.13% on the session.';
const fact=s=>`${s.publisher} (${when(s.publishedAt)}): ${s.title}`;
function record(sources=[original,regional],extra={}){
 const others=sources.slice(1).map(s=>s.publisher).join(', ');
 return {method:'data',sources,slug:'snb-sees-elevated-inflation-ahead-moderate-global-4c9a1f',
  publishedAt:'2026-12-10T10:00:00Z',summary:`${sources[0].publisher} reported this story on ${when(time)}, and ${sources.length-1} other outlet${sources.length>2?'s':''} (${others}) covered the same development. ${derived}`,facts:sources.map(fact),...extra};
}
test('presents one original and one labelled edition without altering stored evidence, dates or market context',()=>{
 const input=record(),clone=structuredClone(input),p=presentationRecord(input,when);
 assert.deepEqual(p.sources,[original]);assert.deepEqual(p.editions,[{source:regional,originalURL:original.url}]);
 assert.deepEqual(p.facts,[fact(original)]);
 assert.equal(p.summary,`Investing.com reported this story on ${when(time)}. ${derived}`);
 assert.equal(p.slug,input.slug);assert.equal(p.publishedAt,input.publishedAt);
 assert.deepEqual(input,clone);
});
test('a distinct publisher still counts independently even with the same episode headline',()=>{
 const another={...original,publisher:'Verified Independent Newsroom',url:'https://example.com/news/'+stem};
 const p=presentationRecord(record([original,regional,another]),when);
 assert.deepEqual(p.sources,[original,another]);assert.deepEqual(p.facts,[fact(original),fact(another)]);
 assert.match(p.summary,/1 other outlet \(Verified Independent Newsroom\)/);
});
test('does not infer from a coincidental headline, wrong origin, late copy or unsupported record',()=>{
 for(const bad of [
  {...regional,title:title+' update'},
  {...regional,publishedAt:'2026-12-10T09:30:00Z'},
  {...regional,url:regional.url.replace('ng.investing.com','lookalike.investing.com')},
  {...regional,url:regional.url.replace('ng.investing.com','ng.investing.com.example.com')},
  {...regional,url:regional.url.replace('-93CH-','-wire-')},
  {...regional,publisher:'Independent Newsroom'}
 ]){const input=record([original,bad]);assert.equal(presentationRecord(input,when),input);}
 for(const input of [record([regional,original]),record(undefined,{excerpt:{publisher:regional.publisher}}),record(undefined,{method:'ai',narrative:{overview:'Published wording'}}),record(undefined,{summary:'Editorial override'}),record(undefined,{slug:'unreviewed-story'})])
   assert.equal(presentationRecord(input,when),input);
});
test('the exact correction copy passes all existing locale validation in 13 languages',()=>{
 assert.equal(Object.keys(copy.translations).length,13);
 for(const [code,x] of Object.entries(copy.translations)){
  assert.equal(x.length,copy.english.length);
  x.forEach((t,i)=>t!==null&&assert.deepEqual(C.validate(copy.english[i],t,code),[],`${code}, segment ${i}`));
 }
});
