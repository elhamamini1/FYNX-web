'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {rankings,series,valid,openPnl,notional,distance,balanceType,pct,amount} = require('../assets/js/terminal/perp-traders.js');

const address = id => '0x'+id.toString(16).padStart(40,'0');
const row = (id,pnl,roi,vlm) => ({
  ethAddress:address(id), accountValue:String(id),
  windowPerformances:[['day',{pnl,roi,vlm}],['week',{pnl:id,roi,vlm:1e7}]]
});

test('leaderboard uses the requested period and strictly more than 100K in volume',() => {
  const result = rankings([row(1,'500','0.002','100000'),row(2,100,-0.4,110000),row(3,-20,0.6,100001),
    row(4,-100,0.1,500000),row(5,null,null,200000),{ethAddress:'invalid'}]);
  const ids = rows => rows.map(r => r.value);
  assert.deepEqual(ids(result.day.pnl),[2]);
  assert.deepEqual(ids(result.day.loss),[4,3]);
  assert.deepEqual(ids(result.day.roi),[3,4,2]);
  assert.deepEqual(ids(result.day.vlm),[4,5,2,3]);
  assert.deepEqual(ids(result.week.pnl),[5,4,3,2,1]);
  assert.equal(result.month.pnl.length,0);
  assert.equal(rankings(Array.from({length:150},(_,i)=>row(i+1,i+1,i,1e6))).day.pnl.length,100);
  assert.throws(() => rankings([]));
});

test('public account addresses, account mode and missing data are kept distinct',() => {
  assert.equal(valid(address(1)),true);
  for (const x of [null,0,'0x00',address(1)+'00','0x'+'f'.repeat(64),'0x'+'x'.repeat(40)]) assert.equal(valid(x),false);
  assert.equal(balanceType('unifiedAccount'),'Unified account');
  assert.equal(balanceType('portfolioMargin'),'Portfolio margin');
  assert.equal(balanceType(undefined),'Unknown');
  assert.equal(openPnl({assetPositions:[{position:{unrealizedPnl:'1.25'}},{position:{unrealizedPnl:-5}}]}),-3.75);
  assert.equal(openPnl({assetPositions:[]}),0);
  assert.equal(openPnl({assetPositions:[{position:{}}]}),null);
  assert.equal(openPnl(null),null);
  assert.equal(amount(null),'—');
  assert.equal(pct(null),'—');
  assert.equal(pct(-.025),'-2.50%');
});

test('order distance, fill notional and time series ignore invalid inputs',() => {
  assert.equal(notional({px:'4.5',sz:2}),9);
  assert.equal(notional({px:0,sz:2}),null);
  assert.equal(distance({limitPx:'20'},{price:16}),.25);
  assert.equal(distance({limitPx:0},{price:16}),null);
  assert.equal(distance({limitPx:20},{}),null);
  assert.deepEqual(series([[2,3],[3,null],[4,'0'],[4,'1'],[2,4],null,[5,'-1'],[6,'-']]),[[2,3],[4,1],[5,-1]]);
});

const {JSDOM} = require('jsdom');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname,'../assets/js/terminal/perp-traders.js'),'utf8');
const next = () => new Promise(resolve => setImmediate(resolve));
function fixture(t,options) {
  const browser = new JSDOM('<main class="pp-body"></main>',{url:'https://fixture.invalid/terminal',runScripts:'outside-only'});
  const {window} = browser, {document} = window;
  t.after(() => browser.window.close());
  window.eval(source);
  const host = document.querySelector('main');
  const el = (tag,cls,text) => {
    const n = document.createElement(tag); n.className = cls || ''; n.textContent = text ?? ''; return n;
  };
  const btn = (text,cls,fn) => {
    const b = el('button',cls,text); b.onclick = fn; return b;
  };
  const svg = (tag,attrs) => {
    const s = document.createElementNS('http://www.w3.org/2000/svg',tag);
    for (const [k,v] of Object.entries(attrs)) s.setAttribute(k,v);
    return s;
  };
  const state = {};
  const stop = window.FynxPerpTraders({host,state,T:{el,btn,svg},markets:()=>[],resolve:()=>null,
    trader:()=>assert.fail('Unexpected lookup'),...options});
  const button = text => [...host.querySelectorAll('button')].find(b => b.textContent === text);
  return {button,host,state,stop,window};
}

test('address entry rejects secrets, sends nothing before confirmation and stays out of storage', t => {
  const hits = [];
  const {host,button,window,state} = fixture(t,{code:'PORT',trader:(user,code)=>hits.push([user,code])});
  const input = host.querySelector('input');
  input.value = '0x'+'f'.repeat(64);
  button('Go').click();
  assert.equal(hits.length,0);
  input.value = address(12);
  input.dispatchEvent(new window.Event('input'));
  button('Go').click();
  assert.deepEqual(hits,[[address(12),'PORT']]);
  assert.ok(!JSON.stringify(state).includes(address(12)));
  assert.equal(window.localStorage.length + window.sessionStorage.length,0);
  assert.equal(window.location.href,'https://fixture.invalid/terminal');
});

test('unified balances use token units and a stale address request cannot repaint a closed panel', async t => {
  const replies = {
    clearinghouseState:{assetPositions:[],marginSummary:{accountValue:'1000'}},
    spotClearinghouseState:{balances:[{coin:'USDC',total:'20',hold:'4'}]},userAbstraction:'unifiedAccount'
  };
  const {host,button} = fixture(t,{code:'PORT',address:address(3),info:async req => replies[req.type]});
  await next();
  assert.match(host.textContent,/Unified account/);
  assert.doesNotMatch(host.textContent,/Perp equity/);
  button('Shared balances').click();
  assert.equal(host.querySelector('tbody').textContent,'USDC204');

  let complete;
  const late = fixture(t,{code:'SUBS',address:address(5),info:() => new Promise(resolve => { complete = resolve; })});
  late.stop();
  complete([{subAccountUser:address(6),name:'old-subaccount'}]);
  await next();
  assert.doesNotMatch(late.host.textContent,/old-subaccount/);
});

test('public performance supports period changes, keyboard samples and no-data states', async t => {
  const record = {pnlHistory:[[1000,'-4'],[2000,'2']],accountValueHistory:[[1000,'200'],[2000,'210']],vlm:'1000'};
  const {host,button,window} = fixture(t,{code:'PERF',address:address(3),info:async()=>[['month',record]]});
  await next();
  const slider = host.querySelector('[role=slider]');
  slider.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Home'}));
  assert.match(slider.getAttribute('aria-valuetext'),/P&L \$-4/);
  button('Value').click();
  assert.match(host.querySelector('.ppt-readout').textContent,/Value \$210/);
  button('1W').click();
  assert.match(host.textContent,/Too few observations/);
});
