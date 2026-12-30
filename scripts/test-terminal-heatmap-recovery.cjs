'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {JSDOM} = require('jsdom');
const {ASSET_VERSIONS, rewriteReferences} = require('./build-release-assets.cjs');

const source = readFileSync(path.join(__dirname, '..', 'assets/js/terminal/heatmaps.js'), 'utf8');

function harness({saved = {}, headlines = [], desks = {}, failScanner = false, fxQuote = null, futuresQuote = null} = {}) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', {
    url: 'https://www.fynxfinanceworld.com/terminal.html'
  });
  const {document} = dom.window;
  const roots = new Map(), pages = {}, reported = [], selectedTabs = [];
  let panelRetries = 0, pageRetries = 0;
  const observers = [];

  function el(tag, className = '', value = '') {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (value !== undefined && value !== null) element.textContent = String(value);
    return element;
  }
  function btn(label, className = '', click = () => {}, accessibleLabel) {
    const element = el('button', className, label);
    element.type = 'button';
    if (accessibleLabel) element.setAttribute('aria-label', accessibleLabel);
    element.addEventListener('click', click);
    return element;
  }
  const T = {
    S: {briefing: headlines, desks, deskKey: 'stocks'},
    el, btn,
    svg: (tag, attributes = {}) => {
      const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
      Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, String(value)));
      return element;
    },
    signed: value => String(value), big: value => String(value), finite: Number.isFinite,
    quoteFor: id => id === 'ES=F' ? futuresQuote : fxQuote,
    universe: groups => fxQuote && groups.includes('FX majors') ? ['EURUSD=X']
      : futuresQuote && groups.includes('Equity futures') ? ['ES=F'] : [],
    shortOf: value => value, nameOf: value => value,
    focusOn() {}, panel: id => {
      if (!roots.has(id)) {
        const root = el('section'); document.body.append(root); roots.set(id, root);
      }
      return roots.get(id);
    },
    setText() {}, inspect() {}, kv() {}, ago: () => 'recent',
    loadNews: async () => {},
    headlineRow: h => el('p', '', h.title),
    loadScanner: async () => {
      if (failScanner) throw new Error('Scanner unavailable');
      return null;
    },
    store: {get: key => saved[key] ?? null, set: (key, value) => {saved[key] = value;}},
    report: (key, err) => reported.push({key, message: err.message}),
    R: () => {panelRetries++;},
    PANELS: {}, PANEL_DESC: {}, LINK_LABEL: {}, RENDER: {}, EXTRA_GROUPS: [],
    PAGE_NAMES: [], DESK_DEFS: {}
  };
  const PG = {
    add: (key, _label, render) => {pages[key] = render;},
    setHead() {},
    pageTabs: (_tabs, selected) => {selectedTabs.push(selected); return el('nav');},
    rerender: () => {pageRetries++;}
  };
  const context = {
    window: dom.window, document, innerWidth: 375,
    setTimeout: fn => fn(),
    ResizeObserver: class {constructor(cb) {observers.push(cb);} observe() {} disconnect() {}},
    setInterval() {return 0;}
  };
  vm.runInNewContext(source, context, {timeout: 1000});
  assert.equal(dom.window.FynxTerminalPlugins.length, 1);
  dom.window.FynxTerminalPlugins[0](T, PG);
  function host() {
    const root = el('main'); document.body.append(root); return root;
  }
  return {T, PG, pages, host, roots, reported, selectedTabs, resize() {observers.forEach(cb => cb());},
    get panelRetries() {return panelRetries;},
    get pageRetries() {return pageRetries;}
  };
}

test('invalid saved Heat maps tab safely falls back to AI without overwriting saved preferences', async () => {
  const saved = {'hm-page': 'removed-legacy-map'};
  const h = harness({saved});
  const root = h.host();
  await h.pages.heatmaps(root);
  assert.equal(h.selectedTabs.at(-1), 'aimap');
  assert.match(root.textContent, /scanner universe is being published/);
  assert.equal(saved['hm-page'], 'removed-legacy-map');
  assert.equal(h.reported.length, 0);
});

test('valid saved tab remains selected when opening Heat maps', async () => {
  const h = harness({saved: {'hm-page': 'newsmap'}});
  const root = h.host();
  await h.pages.heatmaps(root);
  assert.equal(h.selectedTabs.at(-1), 'newsmap');
  assert.match(root.textContent, /verified publication times in the last 24 hours/);
});

test('failed scanner request shows an actionable panel error instead of a permanent spinner', async () => {
  const h = harness({failScanner: true});
  await h.T.RENDER.aimap();
  const root = h.roots.get('aimap');
  assert.match(root.textContent, /Heat map unavailable right now/);
  assert.equal(root.querySelector('[role="alert"]')?.tagName, 'P');
  assert.equal(h.reported.length, 1);
  root.querySelector('button').click();
  assert.equal(h.panelRetries, 1);
});

test('failed scanner request shows an actionable Heat maps page error', async () => {
  const h = harness({failScanner: true});
  const root = h.host();
  await h.pages.heatmaps(root, 'aimap');
  assert.match(root.textContent, /Heat map unavailable right now/);
  assert.ok(root.querySelector('[role="alert"]'));
  root.querySelector('button').click();
  assert.equal(h.pageRetries, 1);
  assert.equal(h.reported.length, 1);
});

test('news heat map excludes missing, stale and future timestamps rather than claiming 24-hour coverage', async () => {
  const now = Date.now();
  const h = harness({headlines: [
    {title: 'Fed announces policy', publishedAt: null},
    {title: 'Inflation report released', publishedAt: new Date(now - 25 * 3600000).toISOString()},
    {title: 'Oil price swings', publishedAt: new Date(now + 3600000).toISOString()}
  ]});
  await h.T.RENDER.newsmap();
  const root = h.roots.get('newsmap');
  assert.match(root.textContent, /No headlines with verified publication times in the last 24 hours/);
  assert.equal(root.querySelector('.hm-stage'), null);
  assert.equal(h.reported.length, 0);
});

test('null and incomplete headline records do not crash a temporarily incomplete news feed', async () => {
  const h = harness({headlines: [null, undefined, {}, {title: ''}]});
  await h.T.RENDER.newsmap();
  assert.match(h.roots.get('newsmap').textContent, /verified publication times/);
  assert.equal(h.reported.length, 0);
});

test('a valid recently published headline still produces a news heat map', async () => {
  const h = harness({headlines: [
    {title: 'Fed keeps interest rates unchanged', publishedAt: new Date(Date.now() - 60000).toISOString()}
  ]});
  await h.T.RENDER.newsmap();
  const root = h.roots.get('newsmap');
  assert.ok(root.querySelector('.hm-stage'));
  assert.match(root.textContent, /1 headlines/);
  assert.equal(h.reported.length, 0);
});

test('only the iPhone grid paints its heat maps before the first resize notification', async () => {
  for (const iphone of [false, true]) {
    const h = harness({headlines: [
      {title: 'Fed keeps interest rates unchanged', publishedAt: new Date().toISOString()}
    ]});
    const root = h.T.panel('newsmap'), doc = root.ownerDocument;
    doc.documentElement.classList.toggle('fi-ready', iphone);
    doc.defaultView.SVGElement.prototype.getComputedTextLength = () => 30;
    await h.T.RENDER.newsmap();
    assert.equal(root.querySelectorAll('.hm-stage > svg').length, iphone ? 1 : 0);
    assert.equal(h.reported.length, 0);
  }
});


test('resize restores focus to the same news tile without taking focus from outside', async () => {
  const h = harness({headlines: [
    {title: 'Fed keeps interest rates unchanged', publishedAt: new Date().toISOString()}
  ]});
  const host = h.host(), doc = host.ownerDocument;
  doc.defaultView.SVGElement.prototype.getComputedTextLength = () => 10;
  await h.pages.heatmaps(host, 'newsmap');
  const box = host.querySelector('.hm-stage');
  let width = 450;
  Object.defineProperty(box, 'clientWidth', {get: () => width});
  h.resize();
  const tile = () => box.querySelector('.hm-tile[tabindex]');
  const first = tile();
  assert.ok(first);
  host.hidden = true;
  width = 0;
  h.resize();
  host.hidden = false;
  width = 450;
  h.resize();
  assert.equal(tile(), first, 'unchanged desk survives a full-page detour');
  first.focus();
  assert.equal(doc.activeElement, first);
  width = 300;
  h.resize();
  assert.equal(first.isConnected, false);
  assert.equal(doc.activeElement, tile());
  assert.equal(tile().getAttribute('aria-label'), first.getAttribute('aria-label'));
  const button = doc.createElement('button');
  doc.body.append(button); button.focus();
  width = 380;
  h.resize();
  assert.equal(doc.activeElement, button);
});

test('Terminal boot page requests the fixed heatmap JavaScript rather than a cached version', () => {
  const html = readFileSync(path.join(__dirname, '..', 'terminal.html'), 'utf8');
  const asset = 'assets/js/terminal/heatmaps.js', expected = '20261230-terminal-markets-1';
  assert.equal(ASSET_VERSIONS[asset], expected);
  const legacy = html.replace(asset + '?v=' + expected, asset + '?v=20261224-smooth-1');
  assert.notEqual(legacy, html);
  const rewritten = rewriteReferences(legacy, 'terminal.html', new Set([asset]));
  assert.equal(rewritten, html);
  assert.equal(rewriteReferences(rewritten, 'terminal.html', new Set([asset])), rewritten);
  assert.deepEqual([...rewritten.matchAll(/src="\/assets\/js\/terminal\/heatmaps\.js\?v=([^"]+)"/g)]
    .map(match => match[1]), [expected], 'exactly one boot reference matches the release manifest');
});

const cryptoFixture = {
  crypto: {fields:['symbol', 'name', 'price', 'marketCap', 'change24h', 'change7d', 'volume', 'categories'],
    rows:[['BTC', 'Bitcoin fixture', 100, 1e9, 1.2, 2.4, 1e8, []]]},
  sources: {crypto:'Synthetic test feed'}
};

function currencyHeatmap() {
  return harness({fxQuote:{changePercent:0.3, vol20:0.2}});
}

test('a late Crypto response must not replace the active Currency view', async () => {
  const h = currencyHeatmap(), host = h.host();
  let settle;
  h.T.loadScanner = () => new Promise(resolve => {settle = resolve;});
  const pending = h.pages.heatmaps(host, 'cfx');
  assert.match(host.textContent, /Loading crypto/);
  [...host.querySelectorAll('button')].find(b => b.textContent === 'Currencies').click();
  const legend = host.querySelector('.hm-legend');
  assert.match(legend?.textContent, /Spot FX/);
  settle(cryptoFixture); await pending;
  assert.ok(legend.isConnected, 'the existing FX legend is not removed');
  assert.equal(host.querySelectorAll('.hm-stage').length, 0, 'no Crypto treemap leaks into Currencies');
  assert.match(host.querySelector('.hm-legend').textContent, /Spot FX/);
});

test('switching back to Crypto while the shared load is pending renders only the latest Crypto view', async () => {
  const h = currencyHeatmap(), host = h.host();
  let settle;
  const shared = new Promise(resolve => {settle = resolve;});
  h.T.loadScanner = () => shared;
  const pending = h.pages.heatmaps(host, 'cfx');
  const tab = name => [...host.querySelectorAll('button')].find(b => b.textContent === name);
  tab('Currencies').click();
  tab('Crypto').click();
  settle(cryptoFixture); await pending; await new Promise(setImmediate);
  assert.equal(host.querySelectorAll('.hm-stage').length, 1);
  assert.equal(host.querySelectorAll('.hm-legend').length, 1);
  assert.match(host.querySelector('.hm-legend').textContent, /Synthetic test feed/);
});

test('a late rejection does not erase Currencies or show a retry for inactive Crypto', async () => {
  const h = currencyHeatmap(), host = h.host();
  let reject;
  h.T.loadScanner = () => new Promise((resolve, bad) => {reject = bad;});
  const pending = h.pages.heatmaps(host, 'cfx');
  [...host.querySelectorAll('button')].find(b => b.textContent === 'Currencies').click();
  reject(Error('Synthetic scanner outage'));
  await pending;
  assert.match(host.querySelector('.hm-legend').textContent, /Spot FX/);
  assert.ok(!host.querySelector('[role="alert"]'));
  assert.equal(h.reported.length, 0);
});

test('Futures mode switch keeps keyboard focus in both the panel and full Heat maps page', async () => {
  for (const fullPage of [false, true]) {
    const saved = {};
    const h = harness({saved, futuresQuote:{changePercent:0.6, vol20:0.2}});
    const root = fullPage ? h.host() : h.T.panel('futmap');
    if (fullPage) await h.pages.heatmaps(root, 'futmap');
    else await h.T.RENDER.futmap();
    const doc = root.ownerDocument;
    const find = text => [...root.querySelectorAll('.hm-tabs button')].find(b => b.textContent === text);
    const sigma = find('Vs normal (σ)');
    sigma.focus();
    sigma.click();
    assert.equal(sigma.isConnected, false);
    assert.equal(doc.activeElement, find('Vs normal (σ)'));
    assert.equal(doc.activeElement.getAttribute('aria-pressed'), 'true');
    assert.equal(saved['hm-fut-mode'], 'sigma');
    assert.ok(root.querySelector('.hm-ftile'), 'the futures tile stays available');

    const unrelated = doc.createElement('button');
    doc.body.append(unrelated);
    unrelated.focus();
    find('Move %').click();
    assert.equal(doc.activeElement, unrelated, 'do not take focus when it was outside the mode bar');
    assert.equal(find('Move %').getAttribute('aria-pressed'), 'true');
  }
});

test('Crypto/Currencies mode keeps focus before and after a pending data response', async () => {
  const h = currencyHeatmap(), root = h.host(), doc = root.ownerDocument;
  let settle;
  const shared = new Promise(resolve => {settle = resolve;});
  h.T.loadScanner = () => shared;
  const pending = h.pages.heatmaps(root, 'cfx');
  const find = text => [...root.querySelectorAll('.hm-tabs button')].find(b => b.textContent === text);
  for (const label of ['Currencies','Crypto']) {
    const button = find(label);
    button.focus();
    button.click();
    assert.equal(button.isConnected, false);
    assert.equal(doc.activeElement, find(label));
    assert.equal(doc.activeElement.getAttribute('aria-pressed'), 'true');
  }
  assert.match(root.textContent, /Loading crypto/);
  settle(cryptoFixture);
  await pending;
  await new Promise(setImmediate);
  assert.equal(doc.activeElement, find('Crypto'));
  assert.equal(root.querySelectorAll('.hm-stage').length, 1);
});

test('crypto link selects coins even after FX, preserves the saved mode and groups each coin once', async () => {
  const saved={'hm-cfx-mode':'fx'};
  const h=harness({saved,fxQuote:{changePercent:.3,vol20:.2}}), host=h.host();
  host.ownerDocument.defaultView.SVGElement.prototype.getComputedTextLength=()=>20;
  h.T.loadScanner=async()=>({
    ...cryptoFixture,
    crypto:{fields:[...cryptoFixture.crypto.fields,'change1h'],rows:[
      ['BTC','Bitcoin fixture',100,1e9,1.2,2.4,1e8,['l1'],.8],
      ['ETH','Ether fixture',80,5e8,1.2,-3,1e7,['l1','defi'],null],
      ['UNI','DeFi fixture',30,1e8,-2,1,2e7,['defi'],0]
    ]}
  });
  await h.pages.heatmaps(host,'crypto');
  const select=(field,value)=>{
    const el=host.querySelector('select[data-map="'+field+'"]');
    el.value=value;el.dispatchEvent(new el.ownerDocument.defaultView.Event('change'));
  };
  assert.equal(saved['hm-cfx-mode'],'fx');
  assert.equal(host.querySelector('select[data-map="size"]').value,'turn');
  select('scope','categories');
  h.resize();
  assert.equal(host.querySelectorAll('.cm-map-grid svg').length,2);
  assert.equal(host.querySelectorAll('.hm-tile').length,3);
  select('period','chg1');
  h.resize();
  assert.equal(host.querySelectorAll('.hm-tile').length,2,'missing move stays out and a flat move remains');
  select('scope','mixed');h.resize();
  assert.match(host.textContent,/US equities/);
  assert.match(host.textContent,/Commodities/);
  select('scope','traditional');
  assert.equal(host.querySelector('select[data-map=period]').parentNode.hidden,true);
  select('scope','coins');select('sector','defi');h.resize();
  assert.equal(host.querySelectorAll('.hm-tile').length,1);
  assert.deepEqual(h.reported,[]);
});
