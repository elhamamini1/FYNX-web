'use strict';
// Market alert rules for followed markets (assets/js/terminal/alerts.js · FynxAlertsCore) and the engine's
// market-alert handling (assets/js/notifications/engine.js).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ctx = {console, Date, Math, JSON, RegExp, String, Number, Array, Set, Map, Object};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/js/terminal/alerts.js'), 'utf8'), ctx);
const plain = v => JSON.parse(JSON.stringify(v));
const C = ctx.FynxAlertsCore, NOW = Date.parse('2026-11-27T15:00:00Z');

test('big moves only: thresholds by kind of market, or 3× the typical daily move', () => {
  assert.equal(C.moveSignal('AAPL', 'stock', {price: 100, changePercent: 1.2, vol20: 1.5}, NOW), null, 'ordinary day');
  assert.equal(C.moveSignal('AAPL', 'stock', {price: 100, changePercent: 4.2, vol20: 1.5}, NOW).priority, 'medium');
  assert.equal(C.moveSignal('AAPL', 'stock', {price: 100, changePercent: -8.5}, NOW).priority, 'high');
  assert.equal(C.moveSignal('AAPL', 'stock', {price: 100, changePercent: 2.4, vol20: 0.7}, NOW).priority, 'medium', '3.4× typical');
  assert.equal(C.moveSignal('EURUSD=X', 'fx', {price: 1.08, changePercent: 0.4}, NOW), null);
  assert.ok(C.moveSignal('EURUSD=X', 'fx', {price: 1.08, changePercent: -1.1}, NOW));
  assert.equal(C.moveSignal('BTC-USD', 'crypto', {price: 9e4, changePercent: 4}, NOW), null, 'crypto needs a larger move');
  assert.equal(C.moveSignal('AAPL', 'stock', {price: NaN, changePercent: 9}, NOW), null, 'no price, no alert');
  const k = C.moveSignal('AAPL', 'stock', {price: 1, changePercent: 5}, NOW).key; assert.equal(k, 'move:AAPL:2026-11-27:up', 'one per market, day and direction');
});

test('news that names the market (ticker as a whole word or the company name), recent only', () => {
  const h = (title, mins = 30, extra = {}) => ({title, publishedAt: new Date(NOW - mins * 60000).toISOString(), url: 'https://www.reuters.com/' + title.length, ...extra});
  const heads = [h('Nvidia beats estimates as data-center sales surge'), h('NVDA options volume hits record'), h('Envy and greed in the markets'), h('Nvidia old story', 600), h('Apple shares slip', 20, {breaking: true})];
  const n = C.newsSignals('NVDA', 'NVIDIA Corporation', heads, NOW);
  assert.deepEqual(plain(n.map(x => x.headline.title)), ['Nvidia beats estimates as data-center sales surge', 'NVDA options volume hits record']);
  assert.equal(C.newsSignals('AAPL', 'Apple Inc.', heads, NOW)[0].priority, 'high', 'breaking story');
  assert.deepEqual(C.newsSignals('EURUSD=X', 'EUR/USD', [h('EURUSD jumps after ECB')], NOW).length, 1);
  assert.deepEqual(plain(C.marketWords('BAC', 'Bank of America Corporation').map(w => w.w)), ['BAC'], 'generic first words are not matched');
});

test('earnings today or tomorrow, high-impact events within 45 minutes, research price rules', () => {
  const ev = [{symbol: 'AAPL', date: '2026-11-27', time: 'After close', epsForecast: 1.6}, {symbol: 'MSFT', date: '2026-11-28'}, {symbol: 'NVDA', date: '2026-12-03'}];
  assert.equal(C.earningsSignal('AAPL', ev, NOW).when, 'today'); assert.equal(C.earningsSignal('MSFT', ev, NOW).when, 'tomorrow'); assert.equal(C.earningsSignal('NVDA', ev, NOW), null);
  const cal = [{currency: 'EUR', title: 'CPI', impact: 'High', time: '2026-11-27T15:30:00Z'}, {currency: 'EUR', title: 'PMI', impact: 'Medium', time: '2026-11-27T15:20:00Z'}, {currency: 'USD', title: 'GDP', impact: 'high', time: '2026-11-27T17:00:00Z'}, {currency: 'GBP', title: 'BoE', impact: 'high', time: '2026-11-27T15:10:00Z'}];
  assert.deepEqual(plain(C.calendarSignals(['EUR', 'USD'], cal, NOW).map(x => x.event.title)), ['CPI']);
  const r = (kind, threshold, enabled = true) => ({id: 'r1', kind, threshold, enabled, symbol: 'AAPL'});
  assert.ok(C.ruleSignal(r('priceAbove', 200), {price: 210, changePercent: 1}, NOW)); assert.equal(C.ruleSignal(r('priceAbove', 220), {price: 210}, NOW), null);
  assert.ok(C.ruleSignal(r('changeBelow', -3), {price: 1, changePercent: -3.5}, NOW)); assert.equal(C.ruleSignal(r('priceBelow', 300, false), {price: 1}, NOW), null, 'disabled rule');
  assert.equal(C.ruleSignal(r('priceAbove', 1), null, NOW), null, 'no quote, no alert');
});

test('followed markets come from every watchlist record, deleted ones excluded', () => {
  assert.deepEqual(plain(C.followedFrom([{data: {symbols: ['aapl', 'NVDA']}}, {data: {symbols: ['NVDA', 'EURUSD=X']}}, {deleted: true, data: {symbols: ['TSLA']}}, {data: {}}])), ['AAPL', 'NVDA', 'EURUSD=X']);
});

test('engine: market alerts have their own category, 36 h de-duplication window, off switch, and read state is written only when it changes', () => {
  const src = fs.readFileSync(path.join(__dirname, '../assets/js/notifications/engine.js'), 'utf8');
  assert.match(src, /MARKET_ALERTS: "market_alerts"/); assert.match(src, /market_alerts: 36 \* 60 \* 60 \* 1000/); assert.match(src, /marketAlerts: true/);
  assert.match(src, /payload\.category === NOTIFICATION_CATEGORY\.MARKET_ALERTS && prefs\.marketAlerts === false/);
  assert.match(src, /if \(Boolean\(accountData\('notificationState',id\)\?\.read\) === Boolean\(read\)\) return;/);
  assert.match(src, /saveManyAccountState\(todo\.slice\(i, i \+ 50\)/, 'mark all read in batches, only unread');
  assert.doesNotMatch(src, /where\("read", "==", false\), where\("archived", "==", false\)/, 'no longer rewrites every old notification');
});

test('open Terminal bell stays aligned on resize without replacing the focused control', () => {
  const {JSDOM} = require('jsdom');
  const dom = new JSDOM('<div><div class="fx-top-actions"></div><button id="fx-edit">Edit</button></div>',
    {url: 'https://www.fynxfinanceworld.com/terminal', runScripts:'outside-only', pretendToBeVisual:true});
  try {
    const w=dom.window, d=w.document;
    let width=1280, bottom=42;
    Object.defineProperty(d.documentElement,'clientWidth',{get:()=>width});
    w.FynxNotifyBridge = {onUser(cb){cb(null);},onNotifications(){},onAccount(){}};
    const el=(tag,cls='',str='')=>Object.assign(d.createElement(tag),{className:cls,textContent:str});
    const btn=(text,cls,fn,label)=>{const n=el('button',cls,text);n.onclick=fn;if(label)n.setAttribute('aria-label',label);return n;};
    w.eval(fs.readFileSync(path.join(__dirname,'../assets/js/terminal/alerts.js'),'utf8'));
    w.FynxTerminalPlugins[0]({S:{},el,btn,store:new Map(),DESK_DEFS:{}});
    const bell=d.querySelector('.fx-bell'),drop=d.getElementById('fx-belldrop');
    bell.getBoundingClientRect=()=>({right:width-24,bottom});
    bell.click();
    const signIn=drop.querySelector('a');
    assert.equal(d.activeElement,signIn);
    assert.equal(drop.style.left,'856px');
    width=390;bottom=64;w.dispatchEvent(new w.Event('resize'));
    assert.equal(drop.style.left,'8px'); assert.equal(drop.style.top,'70px');
    assert.equal(drop.querySelector('a'),signIn);
    assert.equal(d.activeElement,signIn);
    assert.equal(bell.getAttribute('aria-expanded'),'true');
    d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape'}));
    assert.equal(d.activeElement,bell); assert.equal(drop.hidden,true);
    width=1000;w.dispatchEvent(new w.Event('resize')); assert.equal(drop.style.left,'8px');
    bell.click(); assert.equal(drop.style.left,'576px');
  } finally { dom.window.close(); }
});

function scanFixture(testContext){
 const {JSDOM}=require('jsdom');
 const dom=new JSDOM('<main></main>',{url:'https://www.fynxfinanceworld.com/terminal',runScripts:'outside-only'});
 testContext.after(()=>dom.window.close());
 const w=dom.window,d=w.document,store=new Map(),requests=[],errors=[];
 w.Date.now=()=>NOW;
 let current, onUser, onAccount, next=async()=>({created:true});
 w.FynxNotifyBridge={
  onUser(callback){onUser=callback;callback(null);}, onNotifications(){},
  onAccount(callback){onAccount=callback;},
  async emit(payload){requests.push([current.uid,payload.dedupeKey]);return next(payload);}
 };
 const el=(tag,cls='',text='')=>Object.assign(d.createElement(tag),{className:cls,textContent:text});
 const btn=(text,cls,fn)=>Object.assign(el('button',cls,text),{onclick:fn});
 w.eval(fs.readFileSync(path.join(__dirname,'../assets/js/terminal/alerts.js'),'utf8'));
 w.FynxTerminalPlugins[0]({S:{},el,btn,store,DESK_DEFS:{},quoteFor:()=>({price:2}),shortOf:s=>s,fmt:String,digitsOf:()=>2,report:(key,error)=>errors.push([key,error.message])});
 const tick=()=>w.dispatchEvent(new w.Event('fynx:ticks'));
 const settle=()=>new Promise(resolve=>setImmediate(resolve));
 const signIn=user=>{current=user;onUser(user);};
 const setRules=(...ids)=>onAccount({followed:[],prefs:{marketAlerts:true},rules:ids.map(id=>({id,kind:'priceAbove',enabled:true,symbol:'AAPL',threshold:1}))});
 return {store,requests,errors,tick,settle,signIn,setRules,respond:fn=>{next=fn;}};
}
const alertKey=id=>'rule:'+id+':2026-11-27';

test('already settled signals do not starve later alerts or count toward the 12-attempt cap',async t=>{
 const f=scanFixture(t);f.signIn({uid:'fixture-a'});
 const ids=Array.from({length:25},(_,i)=>String(i));
 f.setRules(...ids);await f.settle();
 assert.deepEqual(f.requests.map(x=>x[1]),ids.slice(0,12).map(alertKey));
 f.tick();await f.settle();
 assert.deepEqual(f.requests.map(x=>x[1]),ids.slice(0,24).map(alertKey));
 f.tick();await f.settle();
 assert.deepEqual(f.requests.map(x=>x[1]),ids.map(alertKey));
});
for(const afterWrite of [false,true])test('rejected alert retries once per pass, including '+(afterWrite?'post-write dedupe':'pre-write recovery'),async t=>{
 const f=scanFixture(t);f.signIn({uid:'fixture-a'});
 let calls=0;
 f.respond(async()=>{if(++calls===1)throw Error('fixture disconnect');return afterWrite?{created:false,reason:'suppressed'}:{created:true};});
 f.setRules('A','A');await f.settle();
 assert.equal(calls,1);
 f.tick();await f.settle();assert.equal(calls,2);
 f.tick();await f.settle();assert.equal(calls,2);
 assert.equal(f.errors.length,1);
});
test('deliberately suppressed results remain settled',async t=>{
 const f=scanFixture(t);f.signIn({uid:'fixture-a'});
 f.respond(async()=>({created:false,reason:'suppressed'}));
 f.setRules('A');await f.settle();f.tick();await f.settle();
 assert.equal(f.requests.length,1);
});
test('old completion cannot write into a later session, even if the same user object returns',async t=>{
 const f=scanFixture(t), user={uid:'fixture-a'};f.signIn(user);
 let complete; f.respond(()=>new Promise(resolve=>{complete=resolve;}));
 f.setRules('A','B');
 f.signIn({uid:'fixture-b'});f.signIn(user);
 f.setRules('A','B');
 complete({created:true});await f.settle();
 assert.equal(f.requests.length,1);
 assert.equal(f.store.has('alerts-sent-fixture-a-2026-11-27'),false);
 assert.equal(f.store.has('alerts-sent-fixture-b-2026-11-27'),false);
 f.respond(async()=>({created:true}));f.tick();await f.settle();
 assert.deepEqual(f.requests.map(x=>x[1]),['A','A','B'].map(alertKey));
});

test('a persistent first batch does not starve later alerts, and retries rotate fairly', async t=>{
 const f=scanFixture(t);f.signIn({uid:'fixture-a'});
 f.respond(async()=>{throw Error('fixture persistent failure');});
 const ids=Array.from({length:30},(_,i)=>String(i));
 f.setRules(...ids,ids[0]);await f.settle();
 for(let i=0;i<3;i++){f.tick();await f.settle();}
 const expected=[...ids,...ids.slice(0,18)].map(alertKey);
 assert.deepEqual(f.requests.map(([,key])=>key),expected);
 assert.equal(f.errors.length,48);
});

test('later successes settle despite persistent older failures',async t=>{
 const f=scanFixture(t);f.signIn({uid:'fixture-a'});
 const ids=Array.from({length:13},(_,i)=>String(i));
 f.respond(async p=>{if(p.dedupeKey!==alertKey('12'))return {created:false};return {created:true};});
 f.setRules(...ids);await f.settle();f.tick();await f.settle();f.tick();await f.settle();
 assert.equal(f.requests[12][1],alertKey('12'));
 assert.equal(f.requests.filter(([,key])=>key===alertKey('12')).length,1);
});

test('Terminal mark all read waits for acknowledgement, permits retry and leaves later alerts unread', async t => {
  const {JSDOM}=require('jsdom');
  const dom=new JSDOM('<div><div class="fx-top-actions"></div><button id="fx-edit">Edit</button></div>',
    {url:'https://www.fynxfinanceworld.com/terminal',runScripts:'outside-only'});
  t.after(()=>dom.window.close());
  const w=dom.window,d=w.document,requests=[],messages=[];
  let publish,signIn;
  w.FynxNotifyBridge={onUser(cb){signIn=cb;},onNotifications(cb){publish=cb;},onAccount(){},
    markAllRead(ids){return new Promise((resolve,reject)=>requests.push({ids:[...ids],resolve,reject}));}};
  const el=(tag,cls='',str='')=>Object.assign(d.createElement(tag),{className:cls,textContent:str});
  const btn=(text,cls,fn)=>Object.assign(el('button',cls,text),{onclick:fn});
  w.eval(fs.readFileSync(path.join(__dirname,'../assets/js/terminal/alerts.js'),'utf8'));
  w.FynxTerminalPlugins[0]({S:{},el,btn,store:new Map(),DESK_DEFS:{},say:text=>messages.push(text),report(){}});
  const alert=id=>({id,title:id,read:false});
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  const bell=d.querySelector('.fx-bell');
  const mark=()=>[...d.querySelectorAll('#fx-belldrop button')].find(b=>b.textContent==='Mark all read');
  signIn({uid:'fixture-a'});publish([alert('older')]);bell.click();mark().click();
  assert.match(bell.getAttribute('aria-label'),/1 unread/);
  assert.equal(mark().getAttribute('aria-busy'),'true');
  mark().click();assert.equal(requests.length,1);
  requests[0].reject(Error('offline'));await flush();
  assert.match(messages.at(-1),/Try again/);
  assert.equal(mark().hasAttribute('aria-busy'),false);
  assert.match(bell.getAttribute('aria-label'),/1 unread/);
  mark().click();publish([alert('later'),alert('older')]);
  requests[1].resolve();await flush();
  assert.deepEqual(requests[1].ids,['older']);
  assert.match(bell.getAttribute('aria-label'),/1 unread/);
  assert.match(d.querySelector('#fx-belldrop .fx-bellitem.unread').textContent,/later/);
  mark().click();signIn({uid:'fixture-b'});publish([alert('later')]);requests[2].resolve();await flush();
  assert.match(bell.getAttribute('aria-label'),/1 unread/);
  assert.equal(mark().hasAttribute('aria-busy'),false);
});
