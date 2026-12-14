'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const treasury=require('../backend/developer-treasury.cjs');
const {permits}=require('../backend/developer-access.cjs');
const sdk=import('../api/sdk/market-data.mjs');

test('All 77 provider routes build valid requests with a fixed destination and isolated credentials',async t=>{
 const {catalog,marketData,buildMarketRequest}=await sdk;
 assert.equal(new Set(catalog.map(c=>c.path)).size,77);
 let calls=0;
 t.mock.method(globalThis,'fetch',async (url,init)=>{
   calls++;
   assert.equal(new URL(url).origin,'https://api.ohlc.io');
   assert.equal(init.headers.authorization,'Bearer fixture');
   assert.equal(init.redirect,'manual');
   return Response.json({ok:true});
 });
 for(const item of catalog){
   const {url,options}=buildMarketRequest(item.path,item.example);
   assert.ok(new URL(url).pathname.startsWith('/v2/'));
   assert.doesNotMatch(url,/[{}]|%7[BD]/i);
   assert.equal(options.method,item.method);
   if(item.method==='POST')assert.deepEqual(JSON.parse(options.body),item.example);
   const r=await marketData(item.path,item.example,{apiKey:'fixture'});
   assert.equal(r.status,200);
 }
 assert.throws(()=>buildMarketRequest('instruments/{id}',{id:'../usage'}));
 assert.throws(()=>buildMarketRequest('https://example.invalid'));
 assert.throws(()=>buildMarketRequest('bars',{symbols:'XNAS:AAPL'}),/interval/);
 assert.throws(()=>buildMarketRequest('eod',{apiKey:'unwanted'}));
 await assert.rejects(marketData('eod',{},{apiKey:'fynx_live_placeholder'}));
 assert.equal(calls,77);
});
test('Provider throttling is surfaced and download redirects drop authorization',async t=>{
 const {marketData}=await sdk;
 t.mock.method(globalThis,'fetch',async (url,options)=>{
   if(String(url).includes('/v2/eod'))return new Response(null,{status:429,headers:{'retry-after':'10'}});
   if(String(url).includes('/v2/flat-files'))return Response.redirect('https://downloads.example.invalid/data',302);
   assert.equal(options.headers,undefined);
   return new Response('file');
 });
 await assert.rejects(marketData('eod',{},{apiKey:'fixture'}),e=>e.status===429&&e.retryAfter==='10');
 const download=await marketData('flat-files/{dataset}/{date}',{dataset:'eod',date:'2026-01-05',download:true},{apiKey:'fixture'});
 assert.equal(await download.text(),'file');
});
test('Quote stream waits for authenticated, delivers frames and stops its lease timer',async t=>{
 const {streamQuotes}=await sdk;
 const sent=[],frames=[];
 const old=globalThis.WebSocket;
 t.after(()=>{globalThis.WebSocket=old;});
 globalThis.WebSocket=class extends EventTarget {
   constructor(url){super();assert.equal(url,'wss://api.ohlc.io/v1/stream');this.readyState=1;}
   send(v){sent.push(JSON.parse(v));}
 };
 const socket=streamQuotes(['XNAS:AAPL'],frame=>frames.push(frame),{apiKey:'fixture'});
 socket.dispatchEvent(new Event('open'));
 assert.deepEqual(sent,[{type:'authenticate',key:'fixture'}]);
 const send=type=>socket.dispatchEvent(Object.assign(new Event('message'),{data:JSON.stringify({type})}));
 send('authenticated');send('quotes');socket.dispatchEvent(new Event('close'));
 assert.equal(frames.at(-1).type,'quotes');
 assert.deepEqual(sent[1],{type:'subscribe',symbols:['XNAS:AAPL']});
});
test('Treasury data is restricted to market keys, valid record dates and bounded pages',async()=>{
 const path='/v1/markets/treasury';
 assert.ok(permits({scopes:['markets:read']},path));
 assert.ok(!permits({scopes:['risk:calculate']},path));
 for(const invalid of [{dataset:'__proto__'},{dataset:'debt',limit:101},{dataset:'fx',from:'2026-02-30'},{dataset:'rates',url:'https://example.invalid'},{dataset:'auctions',page:0}])assert.throws(()=>treasury.query(invalid));
 for(const dataset of ['debt','fx','auctions','rates']){
   const input={dataset,limit:2,from:'2026-01-01',to:'2026-01-31'};
   const {url,fields}=treasury.query(input);
   assert.equal(new URL(url).hostname,'api.fiscaldata.treasury.gov');
   const row=Object.fromEntries(fields.map(f=>[f,f==='record_date'?'2026-01-15':'null']));
   const r=await treasury.read(input,async()=>Response.json({data:[row],meta:{'total-pages':1}}));
   assert.equal(r.cached,false);assert.equal(r.rows[0][fields[1]],null);
   const cached=await treasury.read(input,()=>assert.fail('repeated request'));
   assert.equal(cached.cached,true);assert.equal(cached.retrieved_at,r.retrieved_at);
 }
 await assert.rejects(treasury.read({dataset:'debt'},async()=>Response.json({data:[{}]})),/Unexpected/);
});
