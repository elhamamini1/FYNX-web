'use strict';
const assert = require('node:assert/strict'), test = require('node:test');
const T = require('../assets/js/trade-core.js');
const P = require('../assets/js/desk/paper-core.js');
const fs = require('node:fs');
test('trade targets use fixed demo and chart origins and explicit contract types',() => {
  assert.equal(T.destination('NVDA'),'https://www.fynxfunded.com/trade/demo?m=HL%3Axyz%3ANVDA');
  assert.equal(T.destination('BTC','charts'),'https://www.fynxfunded.com/trade/charts?m=HL%3ABTC');
  assert.equal(T.destination('EURUSD'),'https://www.fynxfunded.com/trade/demo?m=FX%3AEURUSD');
  assert.equal(T.destination('NVDA','account'),null);
  assert.equal(T.destination('BTC&next=x'),null);
  for (const item of T.markets) for (const suffix of ['howto','quizzes']) assert.ok(fs.existsSync('learn/'+item.lesson+'-'+suffix+'.html'));
});
test('challenge links contain decisions, never a client-supplied score or account id',()=>{
  for(const key of Object.keys(T.series)){
    const file=require('../assets/data/research/bars/'+key+'-D1.json');
    const first=T.sample(file,key,null,()=>.25);
    const day=first[T.lookback-1].time.slice(0,10);
    const moves='SSLSLCCLCS';
    const match=T.challenge('#games/'+key+'/'+day+'/'+moves);
    assert.deepEqual(T.sample(file,match.symbol,match.day),first);
    assert.equal(T.score(first,'C'.repeat(10)).equity,100000);
    const long=T.score(first,'L'.repeat(10));
    assert.ok(Math.abs(long.equity-long.hold)<.00001);
    assert.equal(T.score(first,'S').equity+T.score(first,'L').equity,200000);
    assert.throws(()=>T.sample(file,key,'2100-01-01'));
    assert.throws(()=>T.score(first,'L'.repeat(11)));
  }
  for (const s of ['#games/../../x/2020-01-01/LLLLLLLLLL','#games/BTCUSD/2020-01-01/LLLLLLLLLL?cash=123','#games/BTCUSD/2020-01-01/1']) assert.equal(T.challenge(s),null);
});
test('demo summaries omit trade details and reject damaged data',()=>{
  const save={v:1,state:{balance:100000,positions:[{symbol:'A'}],orders:[]},plan:{size:100000},updatedAt:33};
  assert.deepEqual(T.demoSummary(JSON.stringify(save)),{balance:100000,positions:1,orders:0,size:100000,updated:33});
  for (const raw of [null, 'bad', '{}',JSON.stringify({...save,state:{}})]) assert.equal(T.demoSummary(raw),null);
});
test('sub-cent or sub-unit crypto orders cannot create unpriced holdings',()=>{
  const a=P.create(3),o={key:'crypto:bitcoin',kind:'crypto',side:'buy',type:'market',qty:1e-9};
  assert.ok(P.place(a,o,50000,4).error);
  assert.ok(P.place(a,{...o,qty:1e-8},50000,5).error);
  assert.ok(P.place(a,{...o,qty:.01},50000,6).filled);
});
test('trade entry points are unique and present in published indexes',()=>{
  const entries = require('../assets/js/public-sections.js').groups.flatMap(g=>g.entries);
  const library = require('../assets/resource-index.json'), routes=require('../assets/config/url-routes.json');
  const products = require('../content/company-products.cjs').flatMap(g=>g.items);
  for(const page of ['/trade','/compare','/briefings','/advisor']){
    assert.equal(entries.filter(e=>e.path===page).length,1);
    assert.equal(library.filter(e=>e.url===page).length,1);
    assert.equal(products.filter(e=>e.href===(page==='/trade'?'https://www.fynxfunded.com/trade/demo':page)).length,1);
    assert.equal(routes[page+'.html'],page);
    assert.ok(fs.existsSync('.'+page+'.html'));
  }
});
test('league ties, rank gaps and malformed room invitations',()=>{
  const bars=Array.from({length:42},(_,i)=>({close:100+i,time:'2026-06-01'}));
  const rows=T.standings(bars,['C'.repeat(10),'L'.repeat(10),'L'.repeat(10),'S'.repeat(10)]);
  assert.deepEqual(rows.map(r=>r.rank),[1,1,3,4]);
  assert.deepEqual(rows.map(r=>r.player),[2,3,1,4]);
  assert.throws(()=>T.standings(bars,['L']));
  assert.throws(()=>T.standings(bars,Array(33).fill('L'.repeat(10))));
  assert.equal(T.roomId('#league/abcd1234abcd1234abcd'),'abcd1234abcd1234abcd');
  assert.equal(T.roomId('#league/abcd1234abcd1234abcd/x'),null);
});
