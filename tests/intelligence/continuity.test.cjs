'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const B=require('../../scripts/build-intelligence.cjs');
const E=require('../../scripts/intelligence/entities.cjs');
const events=require('../../scripts/intelligence/events.cjs');
const quotes=Object.fromEntries(['EURUSD=X','AUDUSD=X','JPY=X','^GSPC','^IXIC','^KS11','KRW=X','GC=F','SI=F','NQ=F','EURJPY=X','NVDA','C','AAPL','TSLA','V'].map(t=>[t,{}]));
test('a temporary outage of the raw data host has a bounded same-repository fallback',async()=>{
 const urls=[],snapshot={generatedAt:'2026-12-24T18:00Z',quotes:{SPY:{price:12}}};
 const res=await B.snapshotFile('terminal-data/markets.json',async (url,options)=>{
   urls.push(url);assert.ok(options.signal);
   return urls.length===1 ? new Response('unavailable',{status:503}) : Response.json(snapshot);
 },async()=>{});
 assert.deepEqual(res,snapshot);
 assert.deepEqual(urls,['https://raw.githubusercontent.com/elhamamini1/FYNX-web/terminal-data/markets.json',
 'https://api.github.com/repos/elhamamini1/FYNX-web/contents/markets.json?ref=terminal-data']);
 let attempts=0;
 await assert.rejects(B.snapshotFile('terminal-data/markets.json',async()=>{attempts++;return new Response(null,{status:503})},async()=>{}),/503/);
 assert.equal(attempts,3);
 await assert.rejects(B.snapshotFile('terminal-data/markets.json',async()=>Response.json({quotes:{}}),async()=>{}),/empty/i);
});
test('explicit FX crosses keep their own basis, with no USD proxies',()=>{
 for(const [title,expected] of [
  ['Strategist sees EUR/JPY rise ahead of Japan rates',['EURJPY=X']],
  ['AUD/USD and USD/JPY retreat after data',['AUDUSD=X','JPY=X']],
  ['Swiss bank forecasts a reversal in EUR/CHF',[]],
  ['Korean won weakens against US dollar',['KRW=X']],
  ['Silver medal winner celebrates as gold medal race ends',[]],
  ['Nasdaq: NVDA reports quarterly results without exchange evidence',[]],
 ])assert.deepEqual(E.linkStory(title,{quotes}).markets.map(x=>x.symbol).sort(),expected.sort(),title);
});
test('one common counterparty does not combine different transactions',()=>{
 const now=Date.parse('2026-12-27T12:00Z');
 const titles=['BP signs LNG supply agreement with SOCAR in Texas','BP signs LNG supply agreement with SHELL in Texas'];
 const groups=B.cluster(titles.map((title,i)=>({title,source:'Outlet '+i,link:'https://example.org/deal-'+i,pubDate:new Date(now).toISOString()})),now);
 assert.equal(groups.length,2);
 const rows=['West','East','East'].map((publisher,i)=>({title:i<2?'Wire report':'Another cut',url:'https://example.org/'+i,publisher,publishedAt:'2026-12-26T12:00Z'}));
 assert.equal(events.reports(rows),1,'the copied wire and its syndicator cannot corroborate one another');
 assert.equal(events.reports([...rows].reverse()),1,'input order does not affect report count');
});
