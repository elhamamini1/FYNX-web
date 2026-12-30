'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');

const code=fs.readFileSync(path.join(__dirname,'..','assets/js/terminal-landing-live.js'),'utf8');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));

const {instruments}=require('../assets/js/terminal-market-data.js');
const ui=fs.readFileSync(path.join(__dirname,'..','assets/js/terminal-market-ui.js'),'utf8');
const now=Date.parse('2026-12-29T17:00Z');
const quote=(symbol,price,age=1,extra={})=>({
  symbol,price,asOf:new Date(now-age*60000).toISOString(),currency:'USD',delayed:true,
  source:'Test exchange',sourceURL:'https://example.org/quote/'+symbol,basis:'Previous session',changePercent:0.12,...extra
});
async function setup(items=[],schemaVersion,clock=now){
  const dom=new JSDOM(`<!doctype html><html><body data-fynx-layout="landing" data-fynx-terminal>
    <div data-terminal-ticker></div>
    <section id="landingLiveNews"></section>
    <p id="landingNewsStatus"></p>
    <section id="landingHeadlineGrid"></section>
    <p id="landingHeadlineStatus"></p>
    <table><tbody id="landingQuoteRows"></tbody></table>
    <p id="landingQuoteStatus">Checking sources…</p>
  </body></html>`,{url:'https://www.fynxfinanceworld.com/',runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window, requests=[];
  const checks=[];
  w.Date.now=()=>clock;
  w.setInterval=(fn,ms)=>{if(ms===60000)checks.push(fn);return 1;};
  w.FynxEdition={get:()=> 'us',editions:[{id:'us',label:'US'}]};
  w.FynxTerminalData={
    instruments,
    loadBriefing:async()=>({items,schemaVersion,message:'Verified stories.'}),
    loadQuotes:()=>new Promise((resolve,reject)=>requests.push({resolve,reject}))
  };
  w.eval(ui);w.eval(code);
  await tick();
  await tick();
  assert.equal(requests.length,1,'Expected the initial quote request');
  const doc=w.document;
  const row=symbol=>doc.querySelector('#landingQuoteRows tr[data-symbol="'+symbol+'"]');
  const ticker=()=>doc.querySelector('[data-terminal-ticker]').textContent;
  return {dom,w,requests,row,ticker,doc,advance:ms=>{clock+=ms;for(const check of checks)check();},refresh:async()=>{
    w.document.dispatchEvent(new w.Event('visibilitychange'));
    await tick();
    assert.ok(requests.length>=1,'Expected a subsequent quote refresh');
  }};
}

test('the homepage ships no fixed quote or price fallback and subscribes to the ticker',()=>{
  const {window:w}=new JSDOM(html);
  try{
    const doc=w.document;
    assert.ok(doc.querySelector('body[data-fynx-layout=landing][data-fynx-terminal]'));
    assert.ok(doc.querySelector('script[src*="terminal-market-ui.js"]'));
    assert.doesNotMatch(doc.querySelector('#landingQuoteRows').textContent,/\d+\.\d+/);
    assert.doesNotMatch(doc.querySelector('#fw-lead').textContent,/Saved ETF|\$\d+/);
  }finally{w.close();}
});

test('closed ETF and weekend FX sessions hide prices even during an outage, while Bitcoin remains a 24-hour market',async t=>{
  const a=await setup([],undefined,Date.parse('2026-12-26T17:00Z'));
  t.after(()=>a.w.close());
  assert.match(a.row('SPY').textContent,/Market closed/);
  assert.match(a.row('BTC-USD').textContent,/Checking/);
  a.requests.shift().reject(Error('Offline'));
  await tick();
  for(const symbol of ['SPY','DIA','QQQ'])assert.match(a.row(symbol).textContent,/Market closed/);
  assert.match(a.row('EURUSD=X').textContent,/FX closed \(typical\)/);
  assert.match(a.row('BTC-USD').textContent,/Unavailable/);
  assert.doesNotMatch(a.row('BTC-USD').textContent,/closed/i);
  assert.equal(a.doc.querySelectorAll('#landingQuoteRows a').length,0);
  assert.equal(a.doc.querySelector('#landingQuoteRows').getAttribute('aria-busy'),'false');
});

test('one coherent snapshot ignores days-old ETFs and crypto even when fetched now, then recovers',async t=>{
  const a=await setup();
  t.after(()=>a.w.close());
  const bad={
    SPY:quote('SPY',740.23,0,{asOf:'2026-12-24T18:00Z'}),
    QQQ:quote('QQQ',680.84,-1),
    DIA:quote('DIA',504.53,1,{stale:true}),
    'BTC-USD':quote('BTC-USD',49224,0,{asOf:'2026-12-26T15:00Z'}),
    'EURUSD=X':quote('EURUSD=X',1.0831,15,{delayMinutes:15})
  };
  a.requests.shift().resolve({quotes:bad,fetchedAt:new Date(now).toISOString()});
  await tick();
  for(const symbol of ['SPY','QQQ','DIA','BTC-USD']){
    assert.match(a.row(symbol).textContent,/Unavailable/);
    assert.doesNotMatch(a.row(symbol).textContent,/closed|%/i);
  }
  assert.doesNotMatch(a.doc.body.textContent,/740\.23|680\.84|504\.53|49,224/);
  assert.match(a.ticker(),/1\.0831/);
  const fx=a.row('EURUSD=X');
  assert.match(fx.textContent,/1\.0831.*USD · Test exchange.*Delayed 15 min/);
  assert.equal(fx.querySelector('a').href,bad['EURUSD=X'].sourceURL);
  assert.equal(fx.querySelector('time').dateTime,bad['EURUSD=X'].asOf);
  assert.equal(fx.lastElementChild.title,'Previous session');
  await a.refresh();
  a.requests.shift().resolve({quotes:{SPY:quote('SPY',745.23),'BTC-USD':quote('BTC-USD',51000,2,{basis:'24 hours',delayed:false})}});
  await tick();
  for(const text of [a.doc.getElementById('landingQuoteRows').textContent,a.ticker()]){
    assert.match(text,/745\.23/);
    assert.match(text,/51,000\.00/);
    assert.doesNotMatch(text,/1\.0831/);
  }
  assert.match(a.row('BTC-USD').textContent,/Indicative.*24h/);
  assert.equal(a.row('BTC-USD').querySelector('time').dateTime,quote('BTC-USD',51000,2).asOf);
  await a.refresh();
  a.requests.shift().resolve({quotes:{},status:'unavailable'});
  await tick();
  assert.doesNotMatch(a.doc.body.textContent,/745\.23|51,000/);
});

test('the quote clock expires both ticker and table without waiting for another network response',async t=>{
  const a=await setup();
  t.after(()=>a.w.close());
  const q=quote('BTC-USD',51000,28);
  a.requests.shift().resolve({quotes:{'BTC-USD':q}});
  await tick();
  const link=a.row('BTC-USD').querySelector('a');
  link.focus();
  a.advance(60000);
  assert.equal(a.doc.activeElement,link);
  assert.match(a.ticker(),/51,000/);
  a.advance(60000);
  assert.doesNotMatch(a.doc.body.textContent,/51,000/);
  assert.match(a.row('BTC-USD').textContent,/Unavailable/);
  assert.equal(a.requests.length,0);
});

test('the homepage Markets menu filters stale batch rows and expires visible quotes while open',async t=>{
  const dom=new JSDOM(`<body data-fynx-layout="landing" data-fynx-terminal data-fynx-bell-mounted="1">
    <header id="header"><a class="logo">FYNX</a></header><nav class="terminal-navigation"></nav>
  </body>`,{url:'https://www.fynxfinanceworld.com/',runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window;
  t.after(()=>w.close());
  await tick();
  let clock=now,recheck;
  w.Date.now=()=>clock;
  w.setInterval=(fn,ms)=>{if(ms===60000)recheck=fn;return 1;};
  w.AbortSignal.timeout=AbortSignal.timeout;
  w.fetch=async()=>({ok:true,json:async()=>({generatedAt:new Date(now).toISOString(),items:[
    {symbol:'BTC-USD',label:'Bitcoin',price:49224,asOf:'2026-12-26T15:00Z'},
    {symbol:'EURUSD=X',label:'Euro',price:1.234,asOf:'2026-12-29T16:56Z'}
  ]})});
  w.FynxTerminalData={instruments,loadQuotes:async()=>({quotes:{}})};
  for(const file of ['newsroom-editions','terminal-header'])w.eval(fs.readFileSync(path.join(__dirname,'../assets/js/'+file+'.js'),'utf8'));
  w.eval(ui);
  await tick();
  const dropdown=w.document.querySelector('.terminal-topic-markets'),prices=dropdown.querySelector('.terminal-topic-prices');
  dropdown.open=true;
  dropdown.dispatchEvent(new w.Event('toggle'));
  await tick();
  assert.match(prices.textContent,/1\.2340/);
  assert.doesNotMatch(prices.textContent,/49,224|Bitcoin/);
  clock+=30*60000;
  recheck();
  assert.equal(prices.querySelector('a'),null);
  assert.match(prices.textContent,/No recent quotes/);
});

test('even an otherwise fresh ETF price disappears at the early close',async t=>{
  const a=await setup([],undefined,Date.parse('2026-12-24T17:59Z'));
  t.after(()=>a.w.close());
  a.requests.shift().resolve({quotes:{SPY:quote('SPY',123,0,{asOf:'2026-12-24T17:58Z'})}});
  await tick();
  assert.match(a.ticker(),/123\.00/);
  a.advance(60000);
  assert.match(a.row('SPY').textContent,/Market closed/);
  assert.doesNotMatch(a.doc.body.textContent,/123\.00/);
});

test('returning from a suspended tab removes expired quotes before the next request resolves',async t=>{
  const a=await setup([],undefined,Date.parse('2026-12-29T14:32Z'));
  t.after(()=>a.w.close());
  a.requests.shift().resolve({quotes:{
    SPY:quote('SPY',123,0,{asOf:'2026-12-29T14:31Z'}),
    QQQ:quote('QQQ',250,0,{asOf:'2026-12-29T14:28Z'})
  }});
  await tick();
  assert.match(a.ticker(),/123\.00/);
  assert.doesNotMatch(a.doc.body.textContent,/250\.00/,'premarket observations must not become regular session quotes');
  a.w.Date.now=()=>Date.parse('2026-12-29T21:32Z');
  await a.refresh();
  assert.doesNotMatch(a.doc.body.textContent,/123\.00/);
  assert.match(a.row('SPY').textContent,/Market closed/);
});

test('invalid, stale, simulated and unsafe observations never supply a price link',async t=>{
  const a=await setup();
  t.after(()=>a.w.close());
  for(const extra of [{price:0},{price:NaN},{asOf:'x'},{symbol:'DIA'},{source:''},{saved:true},{demo:true},{sourceURL:'javascript:alert(1)'}]){
    const detail={quotes:{SPY:quote('SPY',100,5,extra)}};
    a.doc.dispatchEvent(new a.w.CustomEvent('fynx:terminal-quotes',{detail}));
    assert.equal(a.row('SPY').querySelector('a'),null);
  }
  for(const extra of [{stale:true},{status:'cached'},{status:'unavailable'}]){
    const detail={quotes:{SPY:quote('SPY',100)},...extra};
    a.doc.dispatchEvent(new a.w.CustomEvent('fynx:terminal-quotes',{detail}));
    assert.equal(a.row('SPY').querySelector('a'),null);
  }
});

test('the landing page loads the versioned live quote script',()=>{
  const {ASSET_VERSIONS}=require('./build-release-assets.cjs');
  const expected=ASSET_VERSIONS['assets/js/terminal-landing-live.js'];
  assert.ok(typeof expected==='string' && expected.length>0,'Release manifest must specify the live quote script version');
  const dom=new JSDOM(html);
  try{
    const scripts=[...dom.window.document.querySelectorAll('script[src]')].filter(script=>script.getAttribute('src').split('?')[0]==='/assets/js/terminal-landing-live.js');
    assert.equal(scripts.length,1,'Load exactly one live quote script');
    assert.equal(scripts[0].getAttribute('src'),'/assets/js/terminal-landing-live.js?v='+expected);
    for(const name of ['terminal-market-ui','terminal-header']){
      const asset='assets/js/'+name+'.js', script=dom.window.document.querySelector('script[src^="/'+asset+'?"]');
      const url=new URL(script.getAttribute('src'),'https://www.fynxfinanceworld.com');
      assert.equal(url.searchParams.get('v'),ASSET_VERSIONS[asset]);
      assert.equal(url.searchParams.get('landing'),'20261229-1');
    }
  }finally{dom.window.close();}
});

test('landing news orders unsorted source stories and retains the newest duplicate within the chosen edition',async()=>{
  const item=(id,h,edition='us',title=id)=>({url:'https://example.com/'+id,title,source:'Example publisher',publishedAt:new Date(now-h*3600000).toISOString(),edition});
  const items=[item('Older',12),item('duplicate-old',10,'us','Same story'),item('Newest',1),item('duplicate-new',2,'us','Same story'),item('Foreign',0.5,'uk'),item('Yesterday',30)];
  const a=await setup(items);
  try{
    const titles=[...a.w.document.querySelectorAll('#landingHeadlineGrid h3')].map(el=>el.textContent);
    assert.deepEqual(titles,['Newest','Same story','Older','Yesterday','Foreign']);
    assert.deepEqual([...a.w.document.querySelectorAll('#landingLiveNews h4')].map(el=>el.textContent),['Newest']);
    assert.equal(a.w.document.querySelectorAll('#landingHeadlineGrid time')[1].dateTime,items[3].publishedAt);
    assert.equal(items[0].title,'Older','The source array must not be reordered in place');
  }finally{a.dom.window.close();}
});

test('the edition feed keeps one credit per story and names the original publisher',async()=>{
  const item={title:'Fixture story',source:'Example publisher',url:'https://example.com/news',publishedAt:new Date(now).toISOString(),edition:'us'};
  const a=await setup([item,{...item,url:item.url+'?tracking'}, {...item,title:'Alternative title'}],2);
  try {
    const doc=a.w.document;
    assert.equal(doc.querySelectorAll('#landingHeadlineGrid h3').length,1);
    assert.equal(doc.querySelector('.fw-headline-source').textContent,item.source);
    assert.equal(doc.querySelector('.fw-live-source').textContent,item.source);
  } finally {a.dom.window.close();}
});
