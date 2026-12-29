'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {JSDOM}=require('jsdom');
const script=fs.readFileSync(path.resolve(__dirname,'../../assets/js/terminal/quantlab.js'),'utf8');
const dates=Array.from({length:91},(_,i)=>new Date(Date.UTC(2026,0,1+i)).toISOString().slice(0,10));
const prices=start=>dates.map((_,i)=>start+i%5);
const pause=()=>new Promise(resolve=>setImmediate(resolve));

async function open(t,holdings,payload) {
  const {window:w}=new JSDOM('<main></main>',{runScripts:'outside-only'});
  t.after(()=>w.close());
  const host=w.document.querySelector('main'),pages={},saved=[],requests=[];
  const el=(tag,cls,text)=>{
    const n=w.document.createElement(tag); if(cls)n.className=cls;
    n.textContent=text||'';return n;
  };
  const T={
    el,finite:Number.isFinite,store:{get:()=>null,set:(k,v)=>saved.push(JSON.parse(v))},
    PANELS:{},PANEL_DESC:{},LINK_LABEL:{},RENDER:{},TABBED:new Set(),EXTRA_GROUPS:[],PAGE_NAMES:[],
    portfolioHoldings:()=>holdings,fnMarket:async query=>{requests.push(query);return payload;},
    btn:(label,cls,fn)=>{const b=el('button',cls,label);b.onclick=fn;return b;}
  };
  w.requestAnimationFrame=()=>{};
  w.eval(script);
  const render=()=>{host.replaceChildren();return pages.mcvar(host,null,()=>true);};
  w.FynxTerminalPlugins[0](T,{add:(name,label,fn)=>{pages[name]=fn;},setHead(){},rerender:render});
  await render();
  return {host,requests,saved,w,run:()=>host.querySelector('.pri').click()};
}

test('unit scenarios sum repeated lots, honor edits and never overwrite saved quantities',async t=>{
  const holdings=[{symbol:'AAA',qty:1},{symbol:'aaa',qty:2},{symbol:'BBB',qty:1}];
  const {host,requests,saved,w,run}=await open(t,holdings,{dates,series:{AAA:prices(10),BBB:prices(20)},currencies:{AAA:'USD',BBB:'USD'}});
  assert.deepEqual(requests.map(q=>q.symbols),['AAA,BBB']);
  assert.match(host.textContent,/My portfolio · \$50 · 2 distinct assets/);
  const input=host.querySelector('[aria-label="Units"]');
  input.value='4'; input.dispatchEvent(new w.Event('input'));
  assert.equal(host.querySelector('.fx-ql-kpis'),null);
  run(); await pause();
  assert.match(host.textContent,/Edited units · \$80 · 2 distinct assets/);
  const model=host.querySelectorAll('select')[1];
  model.value='boot';model.dispatchEvent(new w.Event('change'));await pause();
  assert.match(host.textContent,/Edited units · \$80/);
  assert.equal(holdings[0].qty,1);
  assert.equal(saved.at(-1).rows,null);
  assert.equal(requests.length,1);
});

test('incomplete price history blocks the run and retries recover real coverage',async t=>{
  const holdings=[{symbol:'AAA',qty:1},{symbol:'BBB',qty:1}];
  const payload={dates,series:{AAA:prices(10)},currencies:{AAA:'USD',BBB:'USD'}};
  const {host,run,requests}=await open(t,holdings,payload);
  assert.equal(host.querySelector('.fx-ql-kpis'),null);
  assert.match(host.textContent,/Missing history for BBB/);
  payload.series.BBB=prices(25);run();await pause();
  assert.equal(requests.length,2);
  assert.match(host.textContent,/My portfolio · \$35/);
});

test('mixed quote currencies do not generate dollar risk for unit holdings',async t=>{
  const {host}=await open(t,[{symbol:'AAA',qty:1},{symbol:'BBB',qty:1}],{dates,series:{AAA:prices(10),BBB:prices(20)},currencies:{AAA:'USD',BBB:'GBp'}});
  assert.match(host.textContent,/verified USD prices. Check BBB/);
  assert.equal(host.querySelector('.fx-ql-kpis'),null);
});

test('empty holdings explicitly label the selected model basket',async t=>{
  const {host}=await open(t,[],{dates,series:{SPY:prices(100),TLT:prices(50)}});
  assert.match(host.textContent,/No holdings loaded/);
  assert.match(host.textContent,/60\/40 example · \$100,000/);
  assert.equal(host.querySelector('button.on').textContent,'60/40 stocks & bonds');
});

test('the market proxy preserves each quote currency and never guesses missing ones',async t=>{
  const market=require('../../fn/market.js');
  t.mock.method(global,'fetch',async url=>({ok:true,json:async()=>({chart:{result:[{
    meta:{regularMarketPrice:15,currency:url.includes('/AAA?')?'GBp':undefined},
    timestamp:[1756981800],indicators:{quote:[{close:[15]}]}
  }]}})}));
  const response={setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;}};
  await market({method:'GET',query:{op:'closes',symbols:'AAA,BBB'}},response);
  assert.equal(response.code,200);
  assert.deepEqual(response.body.currencies,{AAA:'GBp',BBB:null});
});
