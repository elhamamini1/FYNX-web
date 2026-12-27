'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
process.env.TZ='America/Boise';
const {window:w}=new JSDOM('<main/>',{runScripts:'outside-only'});
w.eval(fs.readFileSync('assets/js/terminal-market-ui.js','utf8'));
function at(now,asOf='2026-12-24T18:00Z',symbol='SPY',props={}){
  w.Date.now=()=>Date.parse(now);
  return w.FynxQuoteDisplay.description({symbol,asOf,source:'Fixture',delayed:true,...props},{symbol,group:'ETF'});
}
test('NYSE Arca regular close carries through holiday and weekend only',()=>{
  for(const now of ['2026-12-24T18:00Z','2026-12-25T17:00Z','2026-12-27T19:00Z'])
    assert.match(at(now),/Market closed · Last close Dec 24, 11:00 AM MST/);
  assert.match(at('2026-12-27T19:00Z','2026-12-23T21:00Z'),/Stale/);
  assert.match(at('2026-12-27T19:00Z','2026-12-24T17:59Z'),/Stale/);
  assert.match(at('2026-12-28T14:43Z',undefined,'SPY',{delayMinutes:15}),/Awaiting/);
  assert.match(at('2026-12-28T14:46Z',undefined,'SPY',{delayMinutes:15}),/Stale/);
  assert.match(at('2026-12-27T19:00Z',undefined,'SPY',{stale:true}),/Stale/);
});
test('DST, unknown venue, crypto, FX, missing provider',()=>{
  assert.match(at('2027-03-14T19:00Z','2027-03-12T21:00Z'),/Last close/);
  assert.match(at('2027-03-15T20:03Z','2027-03-15T20:00Z'),/Last close/);
  assert.doesNotMatch(at('2026-12-27T19:00Z',undefined,'UNKNOWN'),/Last close/);
  assert.match(at('2026-12-27T19:00Z',undefined,'BTC-USD'),/Stale.*24\/7/);
  assert.match(at('2026-12-27T22:03Z','2026-12-27T22:00Z','EURUSD=X'),/FX open/);
  assert.match(at('2026-12-27T19:00Z',undefined,'SPY',{source:''}),/unavailable/i);
});
test('mixed market map exposes per-instrument age, basis, and independent refresh status',()=>{
  const {window}=new JSDOM('<main id="hdMarketMap"></main>',{runScripts:'outside-only',url:'https://example.org'});
  try {
    window.Date.now=()=>Date.parse('2026-12-27T19:00Z');
    window.eval(fs.readFileSync('assets/js/terminal-market-ui.js','utf8'));
    const src=fs.readFileSync('assets/js/home-desk.js','utf8');
    const mark="  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();";
    window.eval(src.replace(mark,'  root.fixture={quotes,drawMap,checkAlerts,state,validQuote};'));
    const {quotes,drawMap,checkAlerts,state,validQuote}=window.fixture;
    quotes.status='fresh';
    const observation={source:'Quote Provider',basis:'Previous close',price:101,changePercent:1,asOf:'2026-12-24T18:00Z',delayed:true,delayMinutes:15};
    for(const symbol of ['SPY','AAPL','MSFT','GOOGL','JPM','NVDA','TSLA','LTC-USD','BTC-USD']){
      quotes.data[symbol]=validQuote({...observation,symbol,saved:symbol==='JPM'},symbol,window.Date.now());
    }
    const price=quotes.data['BTC-USD'];
    price.asOf='2026-12-27T18:59Z';
    drawMap();
    const rows=[...window.document.querySelectorAll('.hd-tile')];
    const description=s=>rows.find(a=>a.querySelector('b').textContent===s).textContent;
    assert.equal(rows.length,9);
    assert.match(description('SPY'),/Market closed · Last close Dec 24, 11:00 AM MST.*Delayed 15 min.*Quote Provider.*Previous close/);
    assert.match(description('JPM'),/Saved.*Stale/);
    assert.match(description('LTC'),/Stale.*24\/7/);
    assert.doesNotMatch(description('BTC'),/Saved|Stale|Live/);
    assert.equal(validQuote({...price,replay:true},'BTC-USD',window.Date.now()),null);
    for(const symbol of ['BTC-USD','LTC-USD','JPM'])state.alerts[symbol]={level:100,direction:'above',hitAt:null};
    checkAlerts();
    assert.equal(state.alerts['BTC-USD'].hitAt,price.asOf);
    assert.equal(state.alerts['LTC-USD'].hitAt,null);
    assert.equal(state.alerts.JPM.hitAt,null);
  } finally {window.close();}
});

test('freshness survives neither a missed close nor an unavailable or simulated feed',()=>{
  const close='2026-12-24T18:00Z';
  assert.match(at('2026-12-24T18:16Z','2026-12-24T17:59Z','SPY',{delayMinutes:15}),/Stale/);
  assert.doesNotMatch(at('2026-12-27T19:00Z',close,'SPY',{source:''}),/Last close/);
  assert.match(at('2026-12-27T19:00Z',close,'SPY',{status:'unavailable'}),/unavailable/i);
  assert.doesNotMatch(at('2026-12-27T19:00Z',close,'SPY',{exchange:'LSE'}),/Last close/);
  assert.match(at('2026-12-27T19:00Z','2026-12-27T19:04Z','BTC-USD'),/unverified/);
  const prior={symbol:'SPY',price:10,asOf:'2026-12-23T21:00Z'};
  for(const flag of ['sample','replay','demo']){
    const data={quotes:{SPY:{symbol:'SPY',price:99,asOf:close,[flag]:true}}};
    assert.equal(w.FynxQuoteDisplay.observation(prior,data),prior);
  }
});
test('real Dec 24, 2026 closing prints stay valid through the holiday weekend',()=>{
  // Observation times and exchange names exactly as the provider returned them.
  for(const [symbol,asOf,exchange] of [['^GSPC','2026-12-24T18:41:06Z','SNP'],['^DJI','2026-12-24T18:50:51Z','DJI'],
    ['^IXIC','2026-12-24T19:15:59Z','Nasdaq GIDS'],['AAPL','2026-12-24T18:00:01Z','NasdaqGS'],['SPY','2026-12-24T18:00:00Z','NYSEArca'],['BAC','2026-12-24T18:00:02Z','NYSE']]){
    assert.match(at('2026-12-27T17:21Z',asOf,symbol,{exchange}),/^Market closed · Last close Dec 24/,symbol);
    assert.match(at('2026-12-28T15:00Z',asOf,symbol,{exchange}),/Stale/,symbol+' after the next open');
  }
  assert.match(at('2026-12-27T17:21Z','2026-12-24T17:55Z','^GSPC',{exchange:'SNP'}),/Stale/,'a print before the bell is not a close');
});
test('the last currency quote of the week is not called stale until the market reopens',()=>{
  const fri='2026-12-18T21:55Z';
  assert.match(at('2026-12-20T17:00Z',fri,'EURUSD=X'),/^FX closed \(typical\) · Last quote/);
  assert.match(at('2026-12-19T12:00Z',fri,'EURUSD=X'),/^FX closed \(typical\) · Last quote/);
  assert.match(at('2026-12-21T02:00Z',fri,'EURUSD=X'),/Stale.*FX open/);
  assert.match(at('2026-12-20T17:00Z','2026-12-17T21:55Z','EURUSD=X'),/Stale/);
  assert.match(at('2026-12-20T17:00Z',fri,'EURUSD=X',{stale:true}),/Stale/);
});
