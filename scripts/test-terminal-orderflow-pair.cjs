'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { JSDOM } = require('jsdom');
const source = readFileSync(join(__dirname, '../assets/js/terminal/orderflow.js'), 'utf8');

function boot() {
  const dom = new JSDOM('<main id="page"></main><div id="oflow"></div><div id="dom"></div><span id="n-oflow"></span><span id="n-dom"></span>', { runScripts: 'outside-only', pretendToBeVisual: true });
  const {window: w} = dom, doc = w.document, pages = new Map(), state = new Map(), sockets = [], intervals = new Map();
  const timeouts = new Map();
  let serial = 0, now = 0, hidden = false;
  Object.defineProperty(doc, 'hidden', {get: () => hidden});
  w.setTimeout = (callback, delay) => { const id = ++serial; timeouts.set(id, {at: now + delay, callback}); return id; };
  w.clearTimeout = id => timeouts.delete(id);
  const tick = () => {
    now += 1000;
    intervals.get(1)();
    for (const [id, task] of [...timeouts]) if (task.at <= now && timeouts.delete(id)) task.callback();
  };
  w.Date.now = () => now;
  w.requestAnimationFrame = () => 1;
  w.performance.now = () => 0;
  const sample = () => [...intervals.values()].slice(1).forEach(run => run());
  const visibility = value => { hidden = value; doc.dispatchEvent(new w.Event('visibilitychange')); };
  w.setInterval = callback => { const id = ++serial; intervals.set(id, callback); return id; };
  w.clearInterval = id => intervals.delete(id);
  w.WebSocket = class {
    constructor() { this.readyState = 0; this.sent = []; sockets.push(this); }
    send(value) { this.sent.push(JSON.parse(value)); }
    close() { this.readyState = 3; this.onclose?.(); }
    open() { this.readyState = 1; this.onopen?.(); }
    emit(value) { this.onmessage?.({data: JSON.stringify(value)}); }
  };
  const el = (tag, cls = '', text = '') => { const n = doc.createElement(tag); n.className = cls; n.textContent = text; return n; };
  const panel = id => doc.getElementById(id);
  const T = {el, btn: label => el('button','',label), panel, setText(id, text) { panel(id).textContent = text; },
    store: state, finite: Number.isFinite, PANELS:{}, PANEL_DESC:{}, LINK_LABEL:{}, EXTRA_GROUPS:[], RENDER:{}, PAGE_NAMES:[]};
  w.eval(source);
  w.FynxTerminalPlugins[0](T, {add: (id, _label, fn) => pages.set(id, fn), setHead(){}});
  T.RENDER.oflow(); T.RENDER.dom(); pages.get('orderflow')(panel('page'));
  intervals.get(1)();
  const snapshot = (socket, symbol, bid) => socket.emit({channel:'book',type:'snapshot',data:[{symbol,bids:[{price:bid,qty:2}],asks:[{price:bid+1,qty:1}]}]});
  const pick = (scope, pair) => { const sel = doc.querySelector(scope+' select'); sel.value = pair; sel.dispatchEvent(new w.Event('change')); };
  return {w, doc, T, state, sockets, snapshot, pick, intervals, tick, sample, visibility, timeouts};
}

test('changing pair clears old quotes in both views and keeps all pair labels aligned', () => {
  const {w, doc, sockets, pick, T, state} = boot();
  try {
    sockets[0].open();
    const values = [...doc.querySelectorAll('.of-kpis b,.fx-dom-top b')];
    assert.ok(values.length > 10);
    for (const n of values) { n.textContent = '50001'; n.dataset.tickDir = 'up'; n.classList.add('fx-tk-b'); }
    const visibleRow = doc.querySelector('.fx-dom-body .fx-dom-row');
    visibleRow.classList.add('bb');
    visibleRow.querySelector('.fx-dom-p').textContent = '50,000';
    doc.querySelector('.of-tape').textContent = 'Previous trade';
    doc.querySelector('.fx-of-tip').hidden = false;
    pick('#dom','ETH/USD');
    assert.equal(T.OrderFlow.state.pair,'ETH/USD');
    assert.equal(state.get('oflow-pair'),'ETH/USD');
    assert.deepEqual([...doc.querySelectorAll('select[aria-label="Crypto pair"]')].map(n=>n.value),['ETH/USD','ETH/USD','ETH/USD']);
    for (const id of ['n-oflow','n-dom']) assert.equal(doc.getElementById(id).textContent,'ETH/USD');
    assert.ok(values.every(n=>n.textContent==='—' && !n.dataset.tickDir && !n.classList.contains('fx-tk-b')));
    assert.equal(visibleRow.querySelector('.fx-dom-p').textContent,'');
    assert.ok(!visibleRow.classList.contains('bb'));
    assert.equal(doc.querySelector('.of-tape').textContent,'');
    assert.ok(doc.querySelector('.fx-of-tip').hidden);
    assert.equal(sockets.length,2);
    pick('#oflow','ETH/USD');
    assert.equal(sockets.length,2,'selecting the current pair does not reconnect');
  } finally { w.close(); }
});

test('late callbacks from the previous socket cannot replace the new pair or restart sampling', () => {
  const {w, sockets, pick, T, snapshot, intervals} = boot();
  try {
    const old = sockets[0];
    old.open(); snapshot(old,'BTC/USD',50000);
    assert.equal(T.OrderFlow.state.bids.get(50000),2);
    pick('#oflow','ETH/USD');
    const current = sockets[1];
    assert.equal(intervals.size,1,'previous sampler stopped');
    old.onerror();
    old.onopen();
    old.emit({method:'subscribe',success:false,error:'old socket'});
    snapshot(old,'ETH/USD',999);
    assert.equal(T.OrderFlow.state.status,'connecting');
    assert.equal(T.OrderFlow.state.bids.size,0);
    assert.equal(intervals.size,1);
    assert.equal(old.sent.length,2,'old socket did not resubscribe');
    current.open(); snapshot(current,'ETH/USD',3000);
    assert.equal(current.sent[0].params.symbol[0],'ETH/USD');
    assert.equal(T.OrderFlow.state.bids.get(3000),2);
    assert.equal(intervals.size,2,'one current sampler');
  } finally { w.close(); }
});

test('leaving both order-book views closes the feed after a single grace period and can reopen it', () => {
  const {w, doc, sockets, T, tick, intervals, timeouts} = boot();
  try {
    sockets[0].open();
    doc.getElementById('page').replaceChildren();
    doc.getElementById('oflow').replaceChildren();
    tick();
    assert.equal(sockets[0].readyState, 1, 'depth ladder still needs the shared feed');
    doc.getElementById('dom').replaceChildren();
    for (let i=0;i<3;i++) tick();
    assert.equal(sockets[0].readyState, 1);
    tick();
    assert.equal(sockets[0].readyState, 3);
    assert.equal(T.OrderFlow.state.status, 'idle');
    assert.equal(intervals.size, 1, 'only the visibility watcher remains');
    assert.equal(timeouts.size, 0);
    T.RENDER.dom();
    tick();
    assert.equal(sockets.length, 2, 'return starts exactly one fresh connection');
    sockets[1].open();
    assert.equal(intervals.size, 2);
  } finally { w.close(); }
});

test('returning before the foreground deadline cancels the disconnect', () => {
  const {w, doc, sockets, T, tick, timeouts} = boot();
  try {
    sockets[0].open();
    for (const id of ['page','oflow','dom']) doc.getElementById(id).replaceChildren();
    tick(); tick();
    T.RENDER.oflow();
    tick();
    assert.equal(timeouts.size, 0);
    for (let i=0;i<8;i++) tick();
    assert.equal(sockets[0].readyState, 1);
    assert.equal(sockets.length, 1);
  } finally { w.close(); }
});

test('background tabs use a single sixty-second deadline and early return keeps the current socket', () => {
  const {w, sockets, tick, visibility, intervals, timeouts} = boot();
  try {
    sockets[0].open();
    visibility(true);
    for (let i=0;i<59;i++) tick();
    assert.equal(sockets[0].readyState, 1);
    visibility(false);
    tick();
    assert.equal(timeouts.size, 0);
    assert.equal(sockets.length, 1);
    visibility(true);
    for (let i=0;i<60;i++) tick();
    assert.equal(sockets[0].readyState, 3);
    assert.equal(intervals.size, 1);
    visibility(false);
    tick();
    assert.equal(sockets.length, 2);
  } finally { w.close(); }
});

for (const mode of ['heartbeat', 'other pair', 'one side only', 'crossed']) {
  test(mode + ' is not a usable first book and retries with bounded backoff', () => {
    const {w, sockets, T, tick, sample, snapshot} = boot();
    try {
      for (const [index, backoff] of [[0, 1], [1, 2]]) {
        const ws = sockets[index]; ws.open();
        assert.equal(T.OrderFlow.state.status, 'connecting');
        for (let second = 1; second <= 20; second++) {
          tick();
          if (mode === 'other pair') snapshot(ws, 'ETH/USD', 50);
          else if (mode === 'heartbeat') ws.emit({channel:'heartbeat'});
          else ws.emit({channel:'book',type:'snapshot',data:[{symbol:'BTC/USD',
            bids:[{price:50,qty:1}],asks:mode==='crossed'?[{price:49,qty:1}]:[]}]});
          sample();
          if (second < 20) assert.equal(ws.readyState, 1);
        }
        assert.equal(ws.readyState, 3);
        assert.equal(T.OrderFlow.state.samples.t.length, 0);
        for (let second=1;second<backoff;second++) { tick(); assert.equal(sockets.length, index+1); }
        tick(); assert.equal(sockets.length, index+2);
      }
    } finally { w.close(); }
  });
}

test('a recovered matching book becomes Live, samples and resets the retry delay', () => {
  const {w, sockets, T, tick, sample, snapshot} = boot();
  try {
    sockets[0].open();
    for (let i=0;i<20;i++) { tick(); sample(); }
    tick();
    sockets[1].open();
    snapshot(sockets[1], 'BTC/USD', 50);
    sample();
    assert.equal(T.OrderFlow.state.status, 'live');
    assert.deepEqual(Array.from(T.OrderFlow.state.samples.mid), [50.5]);
    sockets[1].close();
    tick(); assert.equal(sockets.length, 3);
  } finally { w.close(); }
});

test('heartbeats and trades after the first book do not mint quote samples or keep old prices Live', () => {
  const {w, doc, sockets, T, tick, sample, snapshot} = boot();
  try {
    const ws = sockets[0]; ws.open(); snapshot(ws, 'BTC/USD', 50); sample();
    for (let i = 1; i <= 25; i++) {
      tick();
      ws.emit({channel:'heartbeat'});
      ws.emit({channel:'book',type:'update',data:[{symbol:'ETH/USD',bids:[{price:9,qty:1}]}]});
      ws.emit({channel:'book',type:'update',data:[{symbol:'BTC/USD',bids:[{price:50,qty:'bad'}]}]});
      ws.emit({channel:'trade',data:[{symbol:'BTC/USD',price:51,qty:1,side:'buy'}]});
      sample();
      if (i < 20) assert.equal(T.OrderFlow.state.status, 'live');
    }
    assert.equal(T.OrderFlow.state.samples.t.length, 1);
    assert.equal(T.OrderFlow.state.cols.length, 1);
    assert.equal(T.OrderFlow.state.status, 'connecting');
    assert.ok([...doc.querySelectorAll('.of-status')].every(n => /last prices are historical/.test(n.textContent)));
    assert.equal(ws.readyState, 1, 'quiet but connected should not churn sockets');
    assert.equal(sockets.length, 1);
    ws.emit({channel:'book',type:'update',data:[{symbol:'BTC/USD',bids:[{price:50,qty:3}]}]});
    sample(); sample();
    assert.equal(T.OrderFlow.state.status, 'live');
    assert.equal(T.OrderFlow.state.samples.t.length, 2);
    assert.equal(T.OrderFlow.state.samples.cvd.at(-1), 25);
  } finally { w.close(); }
});

test('a matching empty or crossed book loses Live immediately and a valid replacement restores it', () => {
  const {w, sockets, T, sample, snapshot} = boot();
  try {
    const ws = sockets[0]; ws.open(); snapshot(ws,'BTC/USD',50); sample();
    for (const sides of [{bids:[],asks:[]},{bids:[{price:51,qty:1}],asks:[{price:50,qty:1}]}]) {
      ws.emit({channel:'book',type:'snapshot',data:[{symbol:'BTC/USD',...sides}]});
      const length = T.OrderFlow.state.samples.t.length;
      sample();
      assert.equal(T.OrderFlow.state.status, 'connecting');
      assert.match(T.OrderFlow.state.statusText, /two-sided/);
      assert.equal(T.OrderFlow.state.samples.t.length, length);
      snapshot(ws,'BTC/USD',51); sample();
      assert.equal(T.OrderFlow.state.status, 'live');
      assert.equal(T.OrderFlow.state.samples.t.length, length + 1);
    }
  } finally { w.close(); }
});

test('a completely silent transport after first book still retries once at the deadline', () => {
  const {w, sockets, tick, sample, snapshot} = boot();
  try {
    const ws = sockets[0]; ws.open(); snapshot(ws,'BTC/USD',50); sample();
    for (let n = 1; n <= 20; n++) { tick(); sample(); }
    assert.equal(ws.readyState, 3);
    tick();
    assert.equal(sockets.length, 2);
  } finally { w.close(); }
});

test('a late quote after a data gap is not counted as an on-time forward return', () => {
  const {w, T} = boot();
  try {
    T.OrderFlow.state.samples = {t:[0,10000,11000], mid:[50,70,71], obi:[.5,.5,.5], cvd:[0,0,0]};
    const measures = T.OrderFlow.signalTest();
    assert.equal(measures.find(x => x.label === '1s').N, 1);
    assert.equal(measures.find(x => x.label === '5s').N, 0);
  } finally { w.close(); }
});

test('an invalid trade entry cannot block later valid trades or refresh an old book', () => {
  const {w, sockets, T, tick, sample, snapshot} = boot();
  try {
    const ws=sockets[0]; ws.open(); snapshot(ws,'BTC/USD',50); sample();
    for(let second=0;second<20;second++){tick();ws.emit({channel:'heartbeat'});sample();}
    const trade=(values={})=>({symbol:'BTC/USD',side:'buy',price:51,qty:2,...values});
    assert.doesNotThrow(()=>ws.emit({channel:'trade',data:[
      trade(),null,5,[],{},trade({symbol:'ETH/USD'}),trade({price:0}),trade({qty:-3}),
      trade({qty:0}),trade({side:'unknown'}),trade({side:'sell',qty:1})
    ]}));
    const state=T.OrderFlow.state;sample();
    assert.deepEqual(Array.from(state.trades, t=>[t.q,t.buy]),[[2,true],[1,false]]);
    assert.equal(state.cvd,1);assert.equal(state.buyVol,2);assert.equal(state.sellVol,1);
    assert.equal(state.samples.t.length,1);
    assert.equal(state.status,'connecting');
    snapshot(ws,'BTC/USD',52);sample();
    assert.equal(state.status,'live');assert.equal(state.samples.cvd.at(-1),1);
  } finally { w.close(); }
});

test('OFLOW downloads the displayed aggregate snapshot and resets availability on pair switch', () => {
  const {w, doc, T, sockets, pick, tick} = boot();
  try {
    sockets[0].open();
    const button = [...doc.querySelectorAll('#page button')].find(n => n.textContent === 'Download visible results CSV');
    assert.ok(button);
    assert.equal(button.disabled, true);
    const urls = [];
    w.URL.createObjectURL = blob => { urls.push(blob); return 'blob:oflow'; };
    const revoked = [];
    w.URL.revokeObjectURL = url => revoked.push(url);
    const filenames = [];
    w.HTMLAnchorElement.prototype.click = function () { filenames.push(this.download); };
    const canvas = doc.querySelector('#page .of-canvas');
    Object.defineProperty(canvas, 'offsetParent', {value:canvas.parentElement});
    canvas.getContext = () => ({setTransform(){}, fillRect(){}, fillText(){}});
    const base = 1000;
    const data = T.OrderFlow.state.samples;
    for (let i = 0; i <= 32; i++) {
      data.t.push(base + i * 1000); data.mid.push(100 + i / 100); data.obi.push(i % 2 ? 0.45 : -0.45);
    }
    tick(); tick();
    canvas.dispatchEvent(new w.Event('pointerleave'));
    assert.equal(button.disabled, false);
    assert.match(doc.querySelector('.of-sig').textContent, /1s32/);
    data.t.push(base + 33000); data.mid.push(100.33); data.obi.push(0.45);
    button.click();
    assert.equal(urls.length, 1);
    assert.equal(urls[0].type, 'text/csv;charset=utf-8');
    assert.match(filenames[0], /^fynx-orderflow-btc-usd-.*\.csv$/);
    tick();
    assert.deepEqual(revoked, ['blob:oflow']);
    pick('#dom','ETH/USD');
    assert.equal(button.disabled, true);
    button.dispatchEvent(new w.Event('click'));
    assert.equal(urls.length, 1);
  } finally { w.close(); }
});
