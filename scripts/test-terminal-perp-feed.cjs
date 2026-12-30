'use strict';
// Synthetic public API envelopes. No network, account, wallet or trading client.
const {test} = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const F = require('../assets/js/terminal/perp-feed.js');
const near = (actual, expected, tolerance=1e-8) => assert.ok(Math.abs(actual-expected) <= tolerance, actual + ' vs ' + expected);
const tiers = [{lowerBound:'0',maxLeverage:20},{lowerBound:'10000',maxLeverage:5}];
const native = {universe:[{name:'BTC',maxLeverage:20,marginTableId:40,szDecimals:4},{name:'OLD',isDelisted:true}],marginTables:[[40,{marginTiers:tiers}]]};
const builder = {universe:[{name:'xyz:SP500',marginMode:'noCross'},{name:'xyz:OAI',onlyIsolated:true},{name:'xyz:EUR'}]};
const categories = new Map([['xyz:SP500','indices'],['xyz:OAI','preipo'],['xyz:EUR','FX']]);
const btc = {markPx:'110',prevDayPx:'100',openInterest:'3.5',dayNtlVlm:'2500000',funding:'-0.0000625',oraclePx:'108',midPx:'111'};
const batches = [['xyz',[{markPx:'5010'},{markPx:'50',funding:'0',openInterest:'0'},{markPx:'1.09'}]],['',[btc,{markPx:'1000'}]]];

test('quotes match by DEX and universe position, preserving true zero vs missing, percent and USD units',() => {
  const q = F.quotes(new Map([['',native],['xyz',builder]]),batches,categories,900);
  assert.equal(q.size,4); assert.equal(q.has('OLD'),false);
  const b = q.get('BTC'); assert.equal(b.price,110); near(b.change,10); assert.equal(b.oi,385);
  near(b.funding,-.00625); assert.equal(b.volume,2500000); assert.equal(b.tiers,tiers); assert.equal(b.at,900);
  assert.equal(b.sector,'CRYPTO'); assert.equal(b.mid,111); assert.equal(b.oracle,108);
  const index = q.get('xyz:SP500'); assert.equal(index.sector,'INDEX'); assert.equal(index.isolated,true);
  for (const key of ['funding','oi','change','volume','oracle','mid']) assert.equal(index[key],null);
  const pre = q.get('xyz:OAI'); assert.equal(pre.oi,0); assert.equal(pre.funding,0); assert.equal(pre.sector,'PRE-IPO'); assert.equal(pre.isolated,true);
  assert.equal(q.get('xyz:EUR').sector,'CURNCY');
  assert.equal(F.label('xyz:OAI'),'OPENAI XYZ'); assert.equal(F.base('xyz:SP500'),'S&P500');
});

test('misaligned batches, wrong venue prefixes and invalid mark prices never create quotes',() => {
  const metas = new Map([['',native],['xyz',{universe:[{name:'wrong:SP500'},{name:'xyz:BAD'},{name:'SPOT'}]}]]);
  const invalid = [['',[btc]],['alt',[btc]],['xyz',[btc,{markPx:'NaN'},btc]]];
  assert.equal(F.quotes(metas,invalid,categories,900).size,0);
  assert.equal(F.quotes(metas,[['',[{markPx:'0'},{}]]],categories,900).size,0);
});

test('screen expressions combine sector, signed percentages, strict and inclusive bounds with K/M/B units',() => {
  const q = F.quotes(new Map([['',native],['xyz',builder]]),batches,categories,900);
  const filter = F.screen('crypto chg > 9% vol >= 2.5m oi=385 fund <= -.006% LEV=20 PX < .2K');
  assert.equal(filter(q.get('BTC')),true); assert.equal(filter(q.get('xyz:OAI')),false);
  assert.equal(F.screen('FUND<=0')(q.get('xyz:SP500')),false);
  assert.equal(F.screen('PRE-IPO FUND=0 OI=0')(q.get('xyz:OAI')),true);
  assert.equal(F.screen('VOL>2.5M')(q.get('BTC')),false);
  assert.equal(F.screen('ALL')(q.get('xyz:EUR')),true);
  assert.equal(F.amount(' 1.5b '),1.5e9); assert.equal(F.amount('-2K'),-2000);
  for (const value of ['','Infinity','100Kx','..2','22e2']) assert.equal(F.amount(value),null);
  for (const bad of ['vol>','Unknown','price=0','chg=>4','px<NaN','vol>1M%foo']) assert.throws(() => F.screen(bad));
});

const level = (px,sz) => ({px:String(px),sz:String(sz)});
test('two-sided depth, cumulative base size, midpoint spread and partial-last-level impact in basis points',() => {
  const d = F.book({levels:[[null,level(99,1),level(98,2)],[level(101,1),level(102,2),level(103,0)]],time:200});
  const shuffled = F.book({levels:[[level(98,2),level(99,1)],[level(102,2),level(101,1)]]});
  assert.deepEqual(shuffled.sides,d.sides);
  assert.equal(F.book({levels:[[level(98,1),level(100,1)],[level(102,1),level(99,1)]]}),undefined);
  assert.equal(d.at,200); assert.equal(d.mid,100); assert.equal(d.spread,200);
  assert.deepEqual(d.sides.map(s=>s.map(x=>x.total)),[[1,3],[1,3]]);
  near(F.impact(d,50,true),100); near(F.impact(d,50,false),100);
  near(F.impact(d,152,true),(152/1.5/100-1)*1e4);
  near(F.impact(d,148,false),(1-148/1.5/100)*1e4);
  for (const n of [0,-5,null,10000]) assert.equal(F.impact(d,n,true),null);
  assert.equal(F.impact(undefined,100,false),null);
  for (const levels of [null,[],[[],[]],[[level(100,1)],[level(100,1)]],[[level(101,1)],[level(99,1)]],[[level(99,0)],[level(101,1)]]])
    assert.equal(F.book({levels}),undefined);
});

test('position scenarios include both fee legs, direction, isolated first-tier liquidation and 24h oracle funding',() => {
  const q = {leverage:20,tiers,oracle:90,funding:0.01}, args={entry:100,exit:120,value:1000,leverage:5,fee:.1};
  for (const side of [1,-1]) {
    const result = F.position(q,{...args,side});
    const strings = F.position(q,{...Object.fromEntries(Object.entries(args).map(([k,v])=>[k,String(v)])),side});
    assert.deepEqual(strings,result);
    assert.equal(result.units,10); assert.equal(result.margin,200); near(result.fees,2.2);
    near(result.pnl,side*200-2.2); near(result.roi,100*result.pnl/200);
    near(result.funding,-side*10*90*.0001*24);
    near(result.liquidation,100*(1-side/5)/(1-side/40));
    near(F.position(q,{...args,side,exit:result.breakeven}).pnl,0);
  }
  const empty = F.position({}, {...args,side:1});
  assert.equal(empty.funding,null); assert.equal(empty.liquidation,null);
  assert.equal(F.position(q,{...args,side:-1,value:10000}).liquidation,null);
  for (const bad of [{side:0},{entry:0},{exit:NaN},{value:-1},{leverage:0},{leverage:21},{fee:100},{fee:-1},{value:10000,leverage:6}])
    assert.equal(F.position(q,{...args,side:1,...bad}),undefined);
});

// Exercise the actual multiplexer without touching process globals or sending requests.
test('one socket per feed, early contexts, shared subscriptions, candle routing, deduplicated requests and cleanup',async () => {
  const sockets = [], requests = [], errors = [];
  class Socket {
    constructor(url){this.url=url;this.sent=[];this.readyState=0;sockets.push(this);}
    open(){this.readyState=1;this.onopen();}
    send(data){this.sent.push(JSON.parse(data));}
    push(channel,data){this.onmessage({data:JSON.stringify({channel,data})});}
    close(){this.readyState=3;this.onclose();}
  }
  const fetch = async (url, options) => {
    assert.equal(url,'https://api.hyperliquid.xyz/info'); assert.equal(options.credentials,'omit');
    const data = JSON.parse(options.body); requests.push(data);
    const reply = {allPerpMetas:[native,builder],perpCategories:[...categories],candleSnapshot:[]};
    assert.ok(Object.hasOwn(reply,data.type));
    return {ok:true,json:async()=>reply[data.type]};
  };
  const context = {window:{},WebSocket:Socket,fetch,AbortController,setInterval,clearInterval,setTimeout,clearTimeout};
  vm.runInNewContext(fs.readFileSync(require.resolve('../assets/js/terminal/perp-feed.js'),'utf8'),context);
  const feed = context.window.FynxPerpFeed.connect({report:(_,error)=>errors.push(error)});
  try {
    assert.equal(sockets.length,1); const ws = sockets[0];
    assert.equal(ws.url,'wss://api.hyperliquid.xyz/ws'); assert.equal(feed.status(),'Connecting');
    const seen = [], sub = (interval,id) => feed.stream('candle','BTC',() => seen.push(id),{interval});
    const a = sub('15m','a'), b = sub('15m','b'); ws.open(); const c = sub('1h','c');
    ws.push('allDexsAssetCtxs',{ctxs:batches});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(feed.status(),'Streaming'); assert.equal(feed.get('BTC').price,110); assert.equal(feed.markets()[0].coin,'BTC');
    assert.equal(feed.resolve(' SP500 '),'xyz:SP500'); assert.equal(feed.resolve('openai xyz'),'xyz:OAI'); assert.equal(feed.resolve('notListed'),null);
    const sent = () => ws.sent.filter(m=>m.subscription.type==='candle').map(m=>[m.method,m.subscription.interval]);
    assert.deepEqual(sent(),[['subscribe','15m'],['subscribe','1h']]);
    ws.push('candle',{s:'ETH',i:'15m'}); ws.push('candle',{s:'BTC',i:'15m'}); ws.push('candle',[{s:'BTC',i:'1h'}]);
    assert.deepEqual(seen,['a','b','c']);
    a(); a(); assert.equal(sent().length,2);
    ws.push('candle',{s:'BTC',i:'15m'}); assert.deepEqual(seen,['a','b','c','b']);
    b(); c(); assert.deepEqual(sent().slice(2),[['unsubscribe','15m'],['unsubscribe','1h']]);
    await Promise.all([feed.info({type:'candleSnapshot'}),feed.info({type:'candleSnapshot'})]);
    assert.equal(requests.filter(r=>r.type==='candleSnapshot').length,1);
    assert.deepEqual(errors,[]);
  } finally { feed.close(); }
  assert.equal(sockets[0].readyState,3);
});
