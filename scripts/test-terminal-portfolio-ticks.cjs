'use strict';
// Issue #1042: a live price batch (fynx:ticks) can change which holdings the portfolio analysis covers. Labels,
// coverage note, risk figures and amounts must stay one consistent snapshot on the dashboard panel and the PORT page.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = fs.readFileSync(process.argv[2] || path.join(__dirname, '../assets/js/terminal/portfolio.js'), 'utf8');
const tick = () => new Promise(r => setImmediate(r));
const settle = async () => { for (let i = 0; i < 8; i++) await tick(); };

function element(_tag, className = '', text = '') {
  const node = {
    tagName: _tag.toUpperCase(), className, style: {}, children: [], dataset: {}, clientWidth: 390, textContent: text, isConnected: true, parent: null,
    classList: {set: new Set(), add(c) { this.set.add(c); }, remove(...c) { c.forEach(x => this.set.delete(x)); }},
    append(...kids) { for (const k of kids) if (k) { k.parent = node; node.children.push(k); } },
    replaceChildren(...kids) { node.children = []; node.append(...kids); },
    addEventListener() {}, setAttribute() {}, removeAttribute() {},
    contains(x) { for (let n = x; n; n = n.parent) if (n === node) return true; return false; },
    closest(sel) { for (let n = node; n; n = n.parent) if (sel === '#fx-page' && n.id === 'fx-page') return n; return null; },
    querySelectorAll(sel) { const m = /^\[data-tick="(.+)"\]$/.exec(sel); return all(node).filter(n => n !== node && m && n.dataset.tick === m[1]); }
  };
  return node;
}
const all = n => [n, ...n.children.flatMap(all)];
const texts = n => all(n).map(x => x.textContent).filter(Boolean);
const rows = n => Array.from({length: n}, (_, i) => ({date: `2026-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`, close: 100 + i + (i % 3)}));

function setup(holdings, {page = false} = {}) {
  const histories = {SPY: 60}, currencies = {}, gates = [], quotes = {}, liveQuotes = {};
  let gated = false;
  const panelHost = element('section'); panelHost.id = 'b-port';
  const pageRoot = element('div'); pageRoot.id = 'fx-page';
  const views = () => [panelHost, ...all(pageRoot)].filter(n => n.dataset.portCoverage !== undefined);
  const listeners = {};
  const document = {activeElement: null, body: {},
    querySelector: selectors => selectors.split(',').flatMap(sel => document.querySelectorAll(sel))[0] || null,
    querySelectorAll: sel => sel === '[data-port-coverage]' ? views() : [panelHost, pageRoot].flatMap(n => n.querySelectorAll(sel))};
  const window = {FynxTerminalPlugins: [], addEventListener: (t, fn) => { listeners[t] = fn; }};
  window.FynxTick = {
    mark: (b, key, value) => { b.dataset.tick = key; if (value != null) b.dataset.tickV = String(value); return b; },
    observe() {}, ingest: (_, n, options) => Number.isFinite(n) && !options?.silent ? 'up' : '', flashes: 0, flash() { this.flashes++; }
  };
  vm.runInNewContext(script, {window, document, innerWidth: 390, matchMedia: () => ({matches: false}), console, crypto: globalThis.crypto}, {timeout: 2000});
  const counts = {panel: 0, pageRefresh: 0};
  const T = {
    S: {focus: 'AAPL', quotes: liveQuotes}, EDGE_TO_FX:{EURUSD:'EURUSD=X'}, el: element,
    btn: (label, cls, onClick) => { const b = element('button', cls, label); b.click = onClick; return b; },
    svg: () => element('svg'), store: {get: k => (k === 'portfolio' ? JSON.stringify(holdings) : null), set() {}},
    finite: Number.isFinite, signed: n => Number.isFinite(n) ? String(Math.round(n)) : '—', fmt: n => String(n), day: d => d, tone: () => '',
    shortOf: String, nameOf: String, digitsOf: () => 2, quoteFor: s => Object.hasOwn(quotes, s) ? quotes[s] : {price: 200, previousClose: 198, symbol: s, changePercent: 1.01},
    symHistory: async s => {
      counts.history = (counts.history || 0) + 1;
      const n = histories[s] ?? 0, result = n ? {rows: Array.isArray(n) ? n : rows(n), currency: Object.hasOwn(currencies, s) ? currencies[s] : 'USD'} : null;
      if (!gated) return result;
      return new Promise(r => gates.push(() => r(result)));
    },
    compareChart: traces => { counts.curveLength = traces[0].rows.length; return element('figure'); }, kv: (parent, list) => parent.append(...list.map(a => element('p', '', a.join(': ')))), setSymbol() {}, openPage() {}, openFinder() {}, say() {}, report() {},
    panel: () => { panelHost.replaceChildren(); return panelHost; },
    PANEL_DESC: {}, PANELS: {}, RENDER: {}, EXTRA_GROUPS: [], PAGE_NAMES: []
  };
  const pages = {}, view = {};
  const PG = {
    pageState: () => view, add: (k, _l, fn) => { pages[k] = fn; }, setHead() {}, section: () => element('section'), grid: () => element('div'),
    sourceNote: t => element('p', 'note', t), chips: () => element('div'), go: () => element('a'), pageTabs: () => element('div'),
    cards: list => { const c = element('div', 'cards'); for (const [k, v, , , t] of list) { const d = element('div'); d.append(element('span', '', k), t ? window.FynxTick.mark(element('b', '', v), t.key, t.value) : element('b', '', v)); c.append(d); } return c; },
    refresh: name => { if (name === 'port') { counts.pageRefresh++; return openPage(); } }, rerender() {}
  };
  window.FynxTerminalPlugins[0](T, PG);
  const render = T.RENDER.port;
  T.RENDER.port = (...a) => { counts.panel++; return render(...a); };
  const pageHost = element('main'); pageRoot.append(pageHost);
  const openPage = async () => { pageHost.replaceChildren(); return pages.port(pageHost, null, () => true); };
  return {
    histories, currencies, quotes, liveQuotes, counts, panelHost, pageHost, document, TK: window.FynxTick,
    gate(on) { gated = on; }, release: () => { const g = gates.splice(0); g.forEach(f => f()); },
    releaseFirst: n => { const g = gates.splice(0, n); g.forEach(f => f()); },
    renderPanel: () => T.RENDER.port(), openPage: page ? openPage : null,
    ticks: () => listeners['fynx:ticks']()
  };
}
const holdings = [{symbol: 'AAPL', qty: 1}, {symbol: 'MSFT', qty: 2}];

test('complete → partial coverage redraws the dashboard labels and coverage note together', async () => {
  const t = setup(holdings); t.histories.AAPL = 60; t.histories.MSFT = 60;
  await t.renderPanel();
  assert.ok(texts(t.panelHost).includes('VALUE')); assert.ok(!texts(t.panelHost).some(x => /Partial coverage/.test(x)));
  t.histories.MSFT = 5;
  await t.ticks(); await settle();
  assert.equal(t.counts.panel, 2, 'stale view is redrawn, not patched');
  assert.ok(texts(t.panelHost).includes('COVERED VALUE'));
  assert.ok(texts(t.panelHost).some(x => /Partial coverage: risk and value use 1 of 2 holdings.*MSFT/.test(x)));
  const value = t.panelHost.querySelectorAll('[data-tick="port:value"]')[0];
  assert.equal(value.textContent, '$200', 'covered value matches the covered holdings only');
});

test('partial → complete coverage drops the partial labels', async () => {
  const t = setup(holdings); t.histories.AAPL = 60; t.histories.MSFT = 5;
  await t.renderPanel();
  assert.ok(texts(t.panelHost).includes('COVERED VALUE'));
  t.histories.MSFT = 60;
  await t.ticks(); await settle();
  assert.ok(texts(t.panelHost).includes('VALUE'));
  assert.ok(!texts(t.panelHost).some(x => /COVERED|Partial coverage/.test(x)));
  assert.equal(t.panelHost.querySelectorAll('[data-tick="port:value"]')[0].textContent, '$600');
});

test('all holdings excluded replaces old amounts instead of leaving them on screen', async () => {
  const t = setup(holdings); t.histories.AAPL = 60; t.histories.MSFT = 60;
  await t.renderPanel();
  t.histories.AAPL = 0; t.histories.MSFT = 0;
  await t.ticks(); await settle();
  assert.equal(t.panelHost.querySelectorAll('[data-tick="port:value"]').length, 0);
  assert.ok(texts(t.panelHost).some(x => /not available/.test(x)));
  // ...and recovers when history comes back.
  t.histories.AAPL = 60; t.histories.MSFT = 60;
  await t.ticks(); await settle();
  assert.ok(texts(t.panelHost).includes('VALUE'));
});

test('unchanged coverage patches amounts in place without a redraw', async () => {
  const t = setup(holdings); t.histories.AAPL = 60; t.histories.MSFT = 60;
  await t.renderPanel();
  const before = t.panelHost.children.slice();
  await t.ticks(); await settle();
  assert.equal(t.counts.panel, 1);
  assert.deepEqual(t.panelHost.children, before);
  assert.ok(t.TK.flashes > 0);
});

test('an older, delayed tick analysis never overwrites a newer one', async () => {
  const t = setup(holdings); t.histories.AAPL = 60; t.histories.MSFT = 60;
  await t.renderPanel();
  t.gate(true);
  const first = t.ticks(); await tick();             // analysis #1 waits on 3 histories (AAPL, MSFT, SPY)
  t.histories.MSFT = 5;
  const second = t.ticks(); await tick();            // analysis #2 sees MSFT excluded
  t.gate(false);
  // Resolve the newer analysis first, then the older one.
  const pending = t.release; pending(); await second; await first; await settle();
  assert.ok(texts(t.panelHost).includes('COVERED VALUE'), 'newest coverage wins');
  assert.ok(!texts(t.panelHost).includes('VALUE'));
});

test('out-of-order dashboard renders keep the newest result', async () => {
  const t = setup(holdings); t.histories.AAPL = 60; t.histories.MSFT = 60;
  t.gate(true);
  const slow = t.renderPanel(); await tick();
  t.gate(false); t.histories.MSFT = 5;
  await t.renderPanel();
  t.release(); await slow; await settle();
  assert.ok(texts(t.panelHost).includes('COVERED VALUE'));
});

test('full PORT page redraws on a coverage change, but keeps a focused editor and marks figures out of date', async () => {
  const t = setup(holdings, {page: true}); t.histories.AAPL = 60; t.histories.MSFT = 60;
  await t.openPage();
  t.histories.MSFT = 5;
  await t.ticks(); await settle();
  assert.equal(t.counts.pageRefresh, 1);
  assert.ok(texts(t.pageHost).includes('COVERED VALUE'));

  // Someone is typing in a quantity input on the page: do not redraw under them.
  const qty = all(t.pageHost).find(n => n.className === 'pg-qty') || t.pageHost.children[0];
  t.document.activeElement = qty;
  t.histories.MSFT = 60;
  await t.ticks(); await settle();
  assert.equal(t.counts.pageRefresh, 1, 'no redraw while editing');
  assert.ok(texts(t.pageHost).some(x => /out of date/.test(x)));
  assert.ok(!texts(t.pageHost).includes('COVERED VALUE'), 'stale partial labels are removed');
  assert.ok(all(t.pageHost).includes(qty), 'focused holdings editor stays in place');
});

const history = (start,n,flat=false) => Array.from({length:n}, (_,i) => ({date:new Date(Date.parse(start)+i*86400000).toISOString().slice(0,10),close:flat ? 100 : 100+i+(i%3)}));
const verify = async (older, newer = history('2025-12-01',300)) => {
  const t = setup(holdings,{page:true}); t.histories.AAPL = newer; t.histories.MSFT = older;
  await t.renderPanel(); await t.openPage(); await t.ticks(); await settle();
  return {t, panel: texts(t.panelHost).join(' | '), page: texts(t.pageHost).join(' | ')};
};
test('aligned histories retain chart, current value and finite risk', async () => {
  const r = await verify(history('2025-12-01',300));
  assert.equal(r.t.counts.curveLength,253);
  assert.match(r.panel,/VALUE \| \$600/);
  assert.doesNotMatch(r.panel+r.page,/Not enough shared|NaN|Infinity/);
});
for (const [label, older] of [
  ['disjoint',history('2024-01-01',50)],
  ['one common date',history('2026-09-26',1).concat(history('2024-01-01',30)).sort((a,b)=>a.date.localeCompare(b.date))],
  ['partial overlap below threshold',history('2025-11-01',50)],
]) test(label+' histories leave current value visible without fake risk or chart', async () => {
  const r=await verify(older);
  assert.equal(r.t.counts.curveLength,undefined);
  assert.match(r.panel,/VALUE \| \$600/);
  assert.match(r.page,/VALUE \| \$600/);
  for (const actual of [r.panel,r.page]) {
    assert.match(actual,/Not enough shared price history/);
    assert.match(actual,/VOLATILITY \| Unavailable/);
    assert.doesNotMatch(actual,/NaN|Infinity|Portfolio vs S&P/);
  }
});
test('valid flat history retains real zero risk measures, but no ratios', async () => {
  const r=await verify(history('2025-12-01',300,true),history('2025-12-01',300,true));
  assert.match(r.panel,/VOLATILITY \| 0.0%/);
  assert.match(r.page,/1-DAY VaR 95% \| \$0 \(0.00%\)/);
  assert.match(r.page,/DIVERSIFICATION \| Unavailable/);
  assert.doesNotMatch(r.panel+r.page,/Not enough shared|NaN|Infinity/);
});
test('chart history stops when a holding stops reporting', async () => {
  const r=await verify(history('2025-12-01',55));
  assert.equal(r.t.counts.curveLength,55);
  assert.match(r.page,/54 daily returns/);
  assert.doesNotMatch(r.panel+r.page,/NaN|Infinity/);
});
test('live tick re-renders when history becomes sufficient', async () => {
  const r=await verify(history('2024-01-01',50));
  r.t.histories.MSFT=history('2025-12-01',300);
  await r.t.ticks(); await settle();
  assert.doesNotMatch(texts(r.t.panelHost).join(' '),/Not enough shared price history/);
  assert.doesNotMatch(texts(r.t.pageHost).join(' '),/Not enough shared price history/);
  assert.equal(r.t.counts.curveLength,253);
});

function card(root, id) {
  const node = all(root).find(n => n.dataset.tick === id);
  assert.ok(node);
  return node.textContent;
}
test('one missing prior close withholds TODAY', async () => {
  const t = setup(holdings,{page:true});
  t.histories.AAPL=history('2025-12-01',300); t.histories.MSFT=t.histories.AAPL;
  t.quotes.AAPL={price:200,previousClose:198}; t.quotes.MSFT={price:200};
  await t.renderPanel();await t.openPage();
  for(const h of [t.panelHost,t.pageHost]){
    assert.equal(card(h,'port:value'),'$600'); assert.ok(texts(h).includes('Unavailable')); assert.equal(card(h,'port:day'),'Unavailable');
    assert.ok(texts(h).includes('TODAY'));
    assert.ok(!texts(h).some(s=>/Partial coverage/.test(s)));
  }
});
test('a tick losing both closes replaces prior numeric TODAY with Unavailable', async () => {
  const t = setup(holdings,{page:true});
  t.histories.AAPL=history('2025-12-01',300); t.histories.MSFT=t.histories.AAPL;
  await t.renderPanel();await t.openPage();
  assert.equal(card(t.pageHost,'port:day'),'6');
  t.quotes.AAPL={price:200}; t.quotes.MSFT={price:200};
  await t.ticks();await settle();
  for(const h of [t.panelHost,t.pageHost]){
    assert.equal(card(h,'port:value'),'$600'); assert.ok(texts(h).includes('Unavailable')); assert.equal(card(h,'port:day'),'Unavailable');
    assert.ok(texts(h).includes('TODAY'));
  }
});
test('two known prices matching previous closes are a real zero control', async () => {
  const t = setup(holdings,{page:true});
  t.histories.AAPL=history('2025-12-01',300); t.histories.MSFT=t.histories.AAPL;
  t.quotes.AAPL={price:200,previousClose:200}; t.quotes.MSFT={price:200,previousClose:200};
  await t.renderPanel();await t.openPage();
  assert.equal(card(t.pageHost,'port:day'),'0');assert.equal(card(t.pageHost,'port:value'),'$600');
});

test('previous-close data recovers in place from missing to real zero, then moves on the next tick', async () => {
  const t = setup(holdings, {page: true});
  t.histories.AAPL = 60; t.histories.MSFT = 60;
  t.quotes.MSFT = {price: 200};
  await t.renderPanel(); await t.openPage();
  const qty = all(t.pageHost).find(n => n.className === 'pg-qty');
  t.document.activeElement = qty;
  assert.equal(card(t.pageHost, 'port:day'), 'Unavailable');
  t.quotes.AAPL = {price: 200, previousClose: 200};
  t.quotes.MSFT = {price: 200, previousClose: 200};
  await t.ticks(); await settle();
  assert.equal(card(t.panelHost, 'port:day'), '0');
  assert.equal(card(t.pageHost, 'port:day'), '0');
  assert.equal(t.TK.flashes, 2, 'only the two existing value fixture cells flash, not newly available day change');
  t.quotes.MSFT = {price: 203, previousClose: 200};
  await t.ticks(); await settle();
  assert.equal(card(t.pageHost, 'port:day'), '6');
  assert.equal(t.document.activeElement, qty);
  assert.ok(all(t.pageHost).includes(qty));
  assert.equal(t.counts.panel, 1); assert.equal(t.counts.pageRefresh, 0);
});

test('mixed currencies block portfolio values, day change, weights and aggregate risk without hiding holdings', async () => {
  const t = setup(holdings, {page: true});
  t.histories.AAPL = 60; t.histories.MSFT = 60;
  t.currencies.MSFT = 'JPY';
  t.quotes.MSFT = {price: 10000, previousClose: 9900, currency: 'JPY', changePercent: 1.01};
  await t.renderPanel(); await t.openPage();
  for (const host of [t.panelHost, t.pageHost]) {
    assert.equal(card(host, 'port:value'), 'Unavailable');
    assert.equal(card(host, 'port:day'), 'Unavailable');
    assert.ok(texts(host).some(x => /different quote currencies.*USD.*JPY/i.test(x)));
    assert.ok(!texts(host).some(x => /\$20,100|\$20,200|NaN%/.test(x)));
    assert.ok(!texts(host).some(x => /\d+(?:\.\d+)?% (wt|risk)$/.test(x)));
  }
  assert.ok(texts(t.pageHost).includes('JPY 20,000'));
  assert.equal(t.counts.curveLength, undefined);
  t.quotes.MSFT.price = 11000;
  await t.ticks();
  assert.equal(card(t.panelHost, 'port:value'), 'Unavailable');
  assert.equal(card(t.pageHost, 'port:day'), 'Unavailable');
});

test('same non-USD units are labelled consistently on both views and tick updates', async () => {
  const t = setup(holdings, {page: true});
  t.histories.AAPL = 60; t.histories.MSFT = 60;
  t.currencies.AAPL = t.currencies.MSFT = 'JPY';
  t.quotes.AAPL = {price: 100, previousClose: 96, currency: 'JPY'};
  t.quotes.MSFT = {price: 10000, previousClose: 10000, currency: 'JPY'};
  await t.renderPanel(); await t.openPage();
  for (const host of [t.panelHost, t.pageHost]) {
    assert.equal(card(host, 'port:value'), 'JPY 20,100');
    assert.equal(card(host, 'port:day'), '4 JPY');
  }
  assert.equal(t.counts.curveLength, undefined, 'USD SPY comparison is not a same-currency benchmark');
  t.quotes.MSFT.price = 10003;
  await t.ticks();
  for (const host of [t.panelHost, t.pageHost]) {
    assert.equal(card(host, 'port:value'), 'JPY 20,106');
    assert.equal(card(host, 'port:day'), '10 JPY');
  }
  assert.equal(t.counts.panel, 1);
});

test('unknown or conflicting quote units never silently turn into dollars', async () => {
  const t = setup([holdings[0]], {page: true});
  t.histories.AAPL = 60;
  t.currencies.AAPL = undefined;
  t.quotes.AAPL = {price: 150, previousClose: 149};
  await t.renderPanel(); await t.openPage();
  assert.equal(card(t.panelHost, 'port:value'), 'Unavailable');
  assert.equal(card(t.pageHost, 'port:day'), 'Unavailable');
  assert.ok(texts(t.pageHost).some(x => /currency is unverified/i.test(x)));
  t.currencies.AAPL = 'GBP';
  t.quotes.AAPL.currency = 'GBp';
  await t.ticks(); await settle();
  assert.equal(card(t.panelHost, 'port:value'), 'Unavailable');
  assert.ok(texts(t.pageHost).some(x => /quote and history currencies differ/i.test(x)));
  assert.ok(texts(t.pageHost).includes('GBp 150'));
  t.currencies.AAPL = 'GBp';
  await t.ticks(); await settle();
  assert.equal(card(t.panelHost, 'port:value'), 'GBp 150');
  assert.equal(card(t.pageHost, 'port:value'), 'GBp 150');
});

test('TODAY uses the current feed previous-session basis, not a cached close grafted onto it', async () => {
  const t = setup([{symbol:'AAPL',qty:1}],{page:true});
  t.histories.AAPL=60;
  t.quotes.AAPL={price:110,previousClose:85,changePercent:10};
  t.liveQuotes.AAPL={price:110,changePercent:10,basis:'Previous session'};
  await t.renderPanel(); await t.openPage();
  for (const host of [t.panelHost,t.pageHost]) {
    assert.equal(card(host,'port:value'),'$110');
    assert.equal(card(host,'port:day'),'10','110 vs the paired base of 100, not 85');
  }
  t.liveQuotes.AAPL.basis='24 hours';
  await t.ticks();
  assert.equal(card(t.panelHost,'port:day'),'Unavailable');
  assert.equal(card(t.pageHost,'port:day'),'Unavailable');
  assert.equal(card(t.pageHost,'port:value'),'$110');
  t.liveQuotes.AAPL={price:110,changePercent:0,basis:'Previous session'};
  await t.ticks();
  assert.equal(card(t.panelHost,'port:day'),'0');
  assert.equal(card(t.pageHost,'port:day'),'0');
  assert.equal(t.counts.panel,1);
});

test('mismatched price, unknown basis and invalid returns do not borrow a snapshot close', async () => {
  const t=setup([{symbol:'EURUSD',qty:1}]);t.histories.EURUSD=60;
  t.quotes.EURUSD={price:110,previousClose:90};
  for (const live of [
    {price:110,changePercent:-100,basis:'Previous session'}, {price:110,changePercent:NaN,basis:'Previous session'},
    {price:110,changePercent:null,basis:'Previous session'},{price:110,changePercent:10},{price:111,changePercent:10,basis:'Previous session'}
  ]) {
    t.liveQuotes['EURUSD=X']=live;await t.renderPanel();
    assert.equal(card(t.panelHost,'port:day'),'Unavailable');
  }
  t.liveQuotes['EURUSD=X']={price:110,changePercent:-12,basis:'Previous session'};
  await t.ticks();
  assert.equal(card(t.panelHost,'port:day'),'-15');
  delete t.liveQuotes['EURUSD=X'];
  await t.ticks();
  assert.equal(card(t.panelHost,'port:day'),'20','a direct non-merged snapshot keeps its own valid close');
});

test('Portfolio risk table sorts the existing snapshot and keeps the selection on redraw',async()=>{
 const f=setup([{symbol:'MSFT',qty:2},{symbol:'AAPL',qty:1}],{page:true});
 f.histories.AAPL=60;f.histories.MSFT=60;
 await f.openPage();
 const find=tag=>all(f.pageHost).find(n=>n.tagName===tag);
 const symbols=()=>find('TBODY').children.map(row=>row.children[0].children[0].textContent);
 const control=find('SELECT'),requests=f.counts.history;
 assert.equal(control.value,'risk');
 assert.deepEqual(symbols(),['MSFT','AAPL']);
 control.value='symbol';control.onchange();
 assert.deepEqual(symbols(),['AAPL','MSFT']);
 assert.equal(f.counts.history,requests);
 assert.equal(find('SELECT'),control);
 await f.openPage();
 assert.equal(find('SELECT').value,'symbol');
 assert.deepEqual(symbols(),['AAPL','MSFT']);
 find('SELECT').value='weight';find('SELECT').onchange();
 assert.deepEqual(symbols(),['MSFT','AAPL']);
});

test('share of risk uses changing daily weights and sums to portfolio variance', async () => {
  const t = setup(holdings, {page: true});
  t.histories.AAPL = rows(65).map((r,i) => ({...r,close: 100 + i * 5 + 12 * Math.sin(i)}));
  t.histories.MSFT = rows(65).map((r,i) => ({...r,close: 300 - i * 3 + 3 * Math.cos(i)}));
  // Distinct current marks must not rewrite historical attribution.
  t.quotes.AAPL = {price: 10, currency: 'USD'};
  t.quotes.MSFT = {price: 500, currency: 'USD'};
  await t.openPage();
  const contributions = () => Object.fromEntries(all(t.pageHost).find(n => n.tagName === 'TBODY').children.map(row =>
    [row.children[0].children[0].textContent, parseFloat(row.children[3].textContent)]));
  const before = contributions();
  assert.ok(Math.abs(before.AAPL + before.MSFT - 100) < 0.11);
  t.quotes.AAPL.price = 500;
  t.quotes.MSFT.price = 10;
  await t.openPage();
  assert.deepEqual(contributions(), before);
});
