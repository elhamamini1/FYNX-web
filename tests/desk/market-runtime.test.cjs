'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), {JSDOM} = require('jsdom');
const read = file => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));

test('market pages offer price-free instrument coverage and direct links to the intended calculators', () => {
  const {pages} = require('../../scripts/build-market-boards.cjs');
  const {UNIVERSE} = require('../../scripts/refresh-terminal-markets.cjs');
  const {sections} = require('../../assets/js/desk/board-core.js');
  for (const p of pages) {
    const dom = new JSDOM(read(p.file));
    const list = dom.window.document.querySelector('#mb-tables [aria-label="Instruments covered"]');
    assert.ok(list, p.file);
    for (const {rows} of sections(p.board, UNIVERSE.map(([symbol, name, group]) => ({symbol, name, group})))) {
      for (const {symbol} of rows) assert.ok(list.textContent.includes('(' + symbol + ')'), p.key + ': ' + symbol);
    }
    dom.window.close();
  }
  const activity = read('markets/options-activity.html');
  assert.match(activity, /href="\/tools\/options">Options payoff/);
  assert.doesNotMatch(activity, /href="\/tools\/options-payoff"/);
  assert.match(read('tools/options.html'), /<h1[^>]*>Options Payoff/);
});

test('a missing board falls back to full quotes, preserves stale results and never invents a missing yield', async t => {
  const dom = new JSDOM(read('markets/rates-bonds.html'), {runScripts: 'outside-only'});
  const w = dom.window, doc = w.document;
  t.after(() => w.close());
  w.AbortSignal = AbortSignal;
  let response;
  const requests = [];
  w.fetch = async address => {
    const file = address.split('/').pop();
    requests.push(file);
    return {ok: true, json: async () => file === 'boards.json' ? {items: []} : response};
  };
  w.eval(read('assets/js/desk/board-core.js'));
  w.eval(read('assets/js/desk/market-board.js'));
  await settle();
  const search = doc.querySelector('#mb-filter'), refresh = doc.querySelector('#mb-refresh');
  assert.equal(search.disabled, true);
  assert.equal(refresh.disabled, false);
  assert.match(doc.querySelector('#mb-tables').textContent, /Treasury yields/);
  assert.match(doc.querySelector('#mb-status').textContent, /unavailable/i);

  const yieldRow = (symbol, price) => ({symbol, name: symbol, price, group: 'Yields'});
  response = {generatedAt: new Date().toISOString(), quotes: {
    '^FVX': yieldRow('^FVX', 3), '^TNX': yieldRow('^TNX', 4), '^TYX': yieldRow('^TYX', 4.5)
  }};
  refresh.click();
  await settle();
  assert.deepEqual(requests.slice(-2), ['boards.json', 'markets.json']);
  assert.equal(search.disabled, false);
  assert.match(doc.querySelector('.mb-curve').textContent, /spread is unavailable/);
  response.quotes['^IRX'] = yieldRow('^IRX', 4.25);
  refresh.click();
  await settle();
  assert.match(doc.querySelector('.mb-curve').textContent, /25\.0 bp above/);
  response = null;
  refresh.click();
  await settle();
  assert.match(doc.querySelector('#mb-status').textContent, /Showing the last quotes/);
  assert.equal(doc.querySelectorAll('tbody tr').length, 4);
  search.value = 'tnx';
  search.dispatchEvent(new w.Event('input'));
  assert.equal(doc.querySelectorAll('tbody tr').length, 1);
  assert.equal(doc.querySelector('tbody a').getAttribute('href'), '/terminal?sym=%5ETNX');
});

test('shared on-chain links retain chart options and a full or blocked board reports the failed pin', async t => {
  const url = 'https://www.fynxfinanceworld.com/crypto/on-chain?chart=sopr&with=none&years=1&smooth=30';
  const dom = new JSDOM(read('crypto/on-chain.html'), {runScripts: 'outside-only', url});
  const w = dom.window, q = selector => w.document.querySelector('.cd-view ' + selector);
  t.after(() => w.close());
  w.ResizeObserver = class {observe() {}};
  for (const script of ['desk/common', 'crypto/metrics', 'crypto/core', 'crypto/ui']) w.eval(read('assets/js/' + script + '.js'));
  w.FynxDesk.snapshot = async (_, file) => {
    if (file === 'summary.json') return {asOf: '2026-12-25', metrics: {}};
    assert.equal(file, 'onchain/sopr.json');
    return {start: '2026-01-01', values: Array(100).fill(1)};
  };
  w.eval(read('assets/js/crypto/onchain.js'));
  await settle();
  assert.equal(q('select[aria-label="Compare with"]').value, 'none');
  const smooth = q('select[aria-label="Smoothing"]');
  assert.equal(smooth.value, '30');
  smooth.value = '1';
  smooth.dispatchEvent(new w.Event('change'));
  await settle();
  assert.equal(new URL(w.location.href).searchParams.get('smooth'), '1');
  assert.equal(new URL(w.location.href).searchParams.get('with'), 'none');
  assert.equal(w.document.querySelector('link[rel=canonical]').href, url.split('?')[0]);
  const board = w.FynxCryptoUI.board, pin = q('.mn-head button');
  board.write(w.FynxCryptoMetrics.LIST.filter(m => m.id !== 'sopr').slice(0, 16).map(m => ({id: m.id})));
  pin.click();
  assert.match(q('[role=status]').textContent, /16 charts/);
  assert.equal(board.has('sopr'), false);
  board.write([]);
  pin.click();
  assert.equal(board.has('sopr'), true);
  w.FynxDesk.store.set = () => false;
  pin.click();
  assert.match(q('[role=status]').textContent, /could not save/);
  assert.equal(pin.getAttribute('aria-pressed'), 'true');
});
