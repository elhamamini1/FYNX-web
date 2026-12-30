'use strict';
/* Exercise Terminal plugins together without network access or a signed-in account. */
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const {rewriteReferences,ASSET_VERSIONS} = require('./build-release-assets.cjs');
global.window = {FynxTerminalPlugins: [], FynxMLCore:require('../assets/js/terminal/mllab-core.js')};
global.document = {head:{append(){}}};
const stub = () => ({style:{}, append(){}});
const T = {el:stub,btn:stub,svg:stub,$:()=>null,panel:stub,setText(){},store:{get:()=>null,set(){}},
  empty(){},finite:Number.isFinite,report(){},S:{},ProDesk:{},PANELS:{},PANEL_DESC:{},LINK_LABEL:{},RENDER:{},
  EXTRA_GROUPS:[['AI lab',[]]],PAGE_NAMES:[],DESK_DEFS:{all:{}},DESK_ORDER:[],TABBED:new Set(),premium(){}};
for (const name of ['quantlab','quantlab-research','quantlab-strategy','optlab','crypto-options','crypto-markets','news-filters']) {
  require('../assets/js/terminal/'+name+'.js');
}
const pages = {};
for (const plug of window.FynxTerminalPlugins) plug(T,{add:(id,title,render)=>{pages[id]=render;}});
const {CryptoOptions:O,CryptoMarkets:M,StrategyLab:L,newsMentions:N}=T;
const near=(x,y,eps=1e-9)=>assert(Math.abs(x-y)<eps,x+' differs from '+y);
test('each command registers once and all new assets are pinned at source and for release',()=>{
  for(const id of ['OVME','CRYP','PULSE']){
    assert.equal(T.PAGE_NAMES.filter(n=>n===id).length,1);
    assert.equal(typeof pages[id.toLowerCase()],'function');
  }
  const html=fs.readFileSync(path.join(__dirname,'../terminal.html'),'utf8');
  for(const [asset,version] of Object.entries(require('./release-asset-overrides/terminal-crypto.json'))){
    assert.equal(ASSET_VERSIONS[asset],version);
    for(const text of [html,rewriteReferences(html,'terminal.html',new Set(Object.keys(ASSET_VERSIONS)))]){
      const locator='/'+asset+'?v='+version+'"';
      assert.equal(text.split(locator).length,2,asset);
      assert.ok(text.indexOf(locator)<text.indexOf('/assets/js/terminal/prodesk-menu.js'));
    }
  }
});
test('OVME enforces exchange expiry at 08:00 UTC, matches coin, selects newest quote and rejects malformed data',()=>{
  const now=Date.parse('2026-07-31T07:59:00Z');
  const row={instrument_name:'BTC-31JUL26-100-C',mark_iv:40,underlying_price:100,creation_timestamp:now,open_interest:.2};
  const groups=O.chain([row,{...row,mark_iv:30,creation_timestamp:now-1},
    {...row,instrument_name:'ETH-31JUL26-120-C'}, {...row,instrument_name:'BTC-31SEP26-200-P'},
    {...row,instrument_name:'BTC-31JUL26-110-P',creation_timestamp:now+1e6},
    {...row,instrument_name:'BTC-31JUL26-90-P',mark_iv:null}],'BTC',now);
  assert.equal(groups.length,1);
  assert.equal(groups[0].rows.length,1);
  assert.equal(groups[0].rows[0].C.iv,40);
  assert.deepEqual(O.chain([row],'BTC',now+60000),[]);
  assert.equal(O.coinSize(.2),'0.2');
  assert.equal(O.coinSize(null),'—');
  assert.deepEqual(O.distribution(groups[0].rows),{});
});
test('OVME max pain and put/call open interest require complete paired strikes',()=>{
  const rows=[{strike:80,C:{oi:1},P:{oi:2}},{strike:100,C:{oi:5},P:{oi:4}},{strike:120,C:{oi:0},P:{oi:3}}];
  assert.deepEqual(O.distribution(rows),{ratio:1.5,pain:100});
  rows[1].C.oi=null;
  assert.deepEqual(O.distribution(rows),{});
});
test('OVME zero-rate parity, sensitivity to forward and IV, signed payoff and invalid inputs',()=>{
  const q={forward:103,strike:100,iv:37,days:42,qty:2,type:'C',side:1};
  const call=O.model(q), put=O.model({...q,type:'P'}), sell=O.model({...q,side:-1});
  near(call.premium-put.premium,3);
  near(call.delta-put.delta,2);
  near(call.expiry(call.even),0);
  near(put.expiry(put.even),0);
  near(call.now(103),0);
  near(call.expiry(99),-sell.expiry(99));
  near(sell.vega,-call.vega);
  const cost=fields=>O.model({...q,...fields}).cost;
  near(call.delta,(cost({forward:103.01})-cost({forward:102.99}))/.02,1e-5);
  near(call.vega,(cost({iv:37.01})-cost({iv:36.99}))/.02,1e-5);
  for(const bad of [{days:0},{qty:NaN},{iv:-1},{forward:0},{strike:Infinity},{type:'X'},{side:0}])assert.equal(O.model({...q,...bad}),null);
});
test('CRYP matches shared dates before differencing and uses point changes for yields',()=>{
  const coin=new Map([['2026-03-27',100],['2026-03-28',95],['2026-03-30',110]]);
  const yieldMap=new Map([['2026-03-27',4],['2026-03-30',4.15]]);
  const rows=M.changes(coin,yieldMap,true);
  assert.equal(rows.length,1);near(rows[0][1],.1);near(rows[0][2],.15);
  near(M.changes(coin,yieldMap,false)[0][2],.15/4);
  const points=Array.from({length:61},(_,i)=>[i,i,2-i]);
  near(M.corr(points,60),-1);
  assert.equal(M.corr(points,60,59),null);
  assert.equal(M.corr([['a',1,2],['b',1,3]],2),null);
});
test('PULSE profile preserves all volume at both price boundaries, no VWAP on zero volume',()=>{
  const rows=Array.from({length:40},(_,i)=>({o:i+1,l:i+1,c:i+2,h:i+2,v:i+1,vwap:i?i+2:1}));
  const bins=M.profile(rows,8);
  near(bins.reduce((n,r)=>n+r.volume,0),820);
  assert.equal(M.indicators(rows.slice(0,20)),null);
  const noVolume=M.indicators(rows.map(r=>({...r,v:0})));
  assert.equal(noVolume.vwap,null);assert.equal(noVolume.deviation,null);
  assert.ok(Number.isFinite(M.indicators(rows).hist));
});
test('NEWS counts each item once, rejects future and old mentions and matches the current ticker exactly',()=>{
  const now=Date.parse('2026-07-01T00:00Z');
  const item={id:'1',title:'Ether and ETH follow Bitcoin',publishedAt:new Date(now-1000).toISOString()};
  assert.deepEqual(N.rank([item,item,{...item,id:'2',publishedAt:new Date(now+5000).toISOString()},
    {...item,id:'3',publishedAt:new Date(now-86400000).toISOString()}],now),[['BTC',1],['ETH',1]]);
  assert.equal(N.mentions('Whether Tether is stable','ETH'),false);
  assert.equal(N.mentions('Ether trading','ETH'),true);
  assert.equal(N.mentions('Update on $BRK.B.','BRK.B'),true);
  assert.equal(N.mentions('AMZN quarterly report','A'),false);
});
test('EMA sweep cannot see the later sample even when the original rule used a longer lookback',()=>{
  const bars=require('../assets/data/research/bars/EURUSD-D1.json').bars.slice(-500);
  const B=Object.fromEntries(['open','high','low','close','volume'].map(k=>[k[0],bars.map(b=>b[k])]));
  B.t=bars.map(r=>Date.parse(r.time)/1000);
  const ctx={B,cut:409,settings:{sym:'EURUSD=X',split:.7},
    options:{feeBps:1,slipBps:2,allowShort:true,sizing:'vol',maxLev:1.5,volTarget:.15}};
  const run=()=>L.sweepEMA(ctx,20,50,0,0);
  const first=run();
  assert.equal(first.cut,355);
  const cells=first.rows.flat().filter(Boolean);
  assert.ok(cells.length>=20 && cells.every(c=>Number.isFinite(c.return)));
  for(const c of cells){
    const {start}=L.backtest(B,L.parseRules(c.text),{...ctx.options,ann:252});
    assert.ok(first.cut<=Math.floor(start+(B.c.length-1-start)*ctx.settings.split));
  }
  for(const a of Object.values(B)) a.fill(0,first.cut+1);
  assert.deepEqual(run(),first);
  assert.equal(L.sweepEMA(ctx,50,20,0,0),null);
  assert.equal(L.sweepEMA(ctx,20,50,-1,0),null);
});
