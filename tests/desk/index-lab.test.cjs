'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const body = require('../../content/index-lab.cjs');
const C = require('../../assets/js/desk/index-lab-core.js');
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);
const dates = ['2026-01-30', '2026-02-02', '2026-02-03'];
const fund = (symbol, history) => ({symbol, currency: 'USD', name: symbol, group: 'Equity funds', history});
const history = {dates, prices: {AAA: [100, 200, 100], BBB: [100, 100, 100]}};
const market = {quotes: {SPY: fund('SPY', dates.map((day, i) => [day, 100 + i]))}};
const assets = C.catalog(history, market, [{symbol: 'AAA', sector: 'Metals'}, {symbol: 'BBB', sector: 'Metals'}]);
const options = {text: 'AAA 50\nBBB 50', benchmark: 'SPY', cycle: 'monthly', window: 'all', bps: 0};
const simulate = (overrides, a = assets) => C.simulate(a, {...options, ...overrides});

test('positive relative weights normalize, aliases resolve, invalid entries are never dropped', () => {
  assert.deepEqual(C.parse(' brk-b, 3\n\n JpM '), [{symbol: 'BRK.B', weight: .75}, {symbol: 'JPM', weight: .25}]);
  near(C.parse('AAA 25%\nBBB 75%')[0].weight, .25);
  for (const text of ['', 'AAA 0', 'AAA NaN', 'BBB -1', 'ABC 1 2', 'ABC,,1', 'AAPL\naapl', 'brk.b\nBRK-B', '=SUM()', 'AAA 1e7']) {
    assert.throws(() => C.parse(text), Error, text);
  }
  assert.throws(() => C.parse(Array.from({length: 51}, (_, i) => 'S' + i).join('\n')), /50/);
  assert.throws(() => simulate({text: 'AAA\nXXX'}), /XXX/);
  assert.throws(() => simulate({benchmark: 'VTI'}), /VTI/);
  for (const bps of [NaN, 501, -1, Infinity]) assert.throws(() => simulate({bps}), /basis points/);
  assert.throws(() => simulate({cycle: 'hourly'}), /schedule/);
  assert.throws(() => simulate({window: 'forever'}), /lookback/);
});

test('hold, month and quarter schedules use pre-reset returns and preserve a fully invested ledger', () => {
  const hold = simulate({cycle: 'hold'});
  near(hold.end.index, 100);
  near(hold.end.benchmark, 102);
  near(hold.risk.drawdown, -1 / 3);
  assert.equal(hold.risk.volatility, null);
  assert.equal(hold.events.length, 0);
  const r = simulate({});
  assert.equal(r.events.length, 1);
  assert.equal(r.events[0].day, '2026-02-02');
  near(r.end.index, 112.5);
  near(r.end.hold, 100);
  near(r.turnover, 1 / 6);
  near(r.rows[0].points, 12.5);
  near(r.sectors[0].points, 12.5);
  near(r.sectors[0].final, 1);
  near(r.effective, 1.8);
  near(simulate({cycle: 'quarterly'}).end.index, 100);
  const q = simulate({cycle: 'quarterly', benchmark: 'equal'}, C.catalog({...history, dates: ['2026-03-31', '2026-04-01', '2026-04-02']}));
  near(q.end.index, 112.5);
  near(q.end.benchmark, 100);
  assert.equal(simulate({benchmark: 'equal'}, C.catalog({...history, dates: ['2026-01-29', '2026-01-30', '2026-02-02']})).events.length, 0);
});

test('trade costs include both sides and come out of invested capital, with exact attribution after multiple resets', () => {
  const r = simulate({bps: 100});
  near(r.cost, .5);
  near(r.end.index, 149.5 * .75);
  near(r.end.index - 100, r.sectors[0].points - r.cost);
  const many = C.catalog({dates: ['2025-12-31', '2026-01-02', '2026-02-02', '2026-03-02', '2026-04-01'],
    prices: {AAA: [10, 12, 8, 9, 11], BBB: [15, 14, 8, 4, 9], CCC: [6, 9, 11, 9, 11]}});
  const p = simulate({benchmark: 'equal', bps: 500, text: 'AAA 7\nBBB 2\nCCC'}, many);
  assert.equal(p.events.length, 3);
  assert.ok(p.cost > 0);
  near(p.rows.reduce((a, b) => a + b.points, 0) - p.cost, p.end.index - 100);
  near(p.rows.reduce((a, b) => a + b.final, 0), 1);
  for (const event of p.events) near(event.cost, event.turnover * 2 * (event.index + event.cost) * .05);
});

test('alignment rejects malformed, missing or non-USD observations and suppresses risk on internal gaps', () => {
  const cat = C.catalog({dates: ['2026-02-30', ...dates], prices: {AAA: [18, 10, 100, 20], BBB: [90, 12, 0, 15], CCC: [2], DDD: [3, 0, null, 1]}}, {
    quotes: {SPY: {...market.quotes.SPY, stale: true}, BAD: {...fund('BAD', market.quotes.SPY.history), currency: 'CAD'}}
  });
  assert.deepEqual([...cat.keys()].sort(), ['AAA', 'BBB', 'SPY']);
  const r = simulate({window: '21'}, cat);
  assert.deepEqual(r.path.map(p => p.day), [dates[0], dates[2]]);
  assert.ok(r.gap && r.short && r.stale);
  assert.equal(r.omitted, 1);
  near(r.end.index, 162.5);
  const partial = C.catalog({dates, prices: {AAA: [10, null, 13], BBB: [null, 14, 12]}}, market);
  assert.throws(() => simulate({}, partial), /shared/);
});

test('risk uses daily changes with a dated trailing window, no artificial beta for a constant reference', () => {
  const days = Array.from({length: 28}, (_, j) => '2026-02-' + String(j + 1).padStart(2, '0'));
  const prices = days.map((_, i) => i % 2 ? 110 : 100);
  const a = C.catalog({dates: days, prices: {AAA: prices}}, {quotes: {SPY: fund('SPY', days.map((d, j) => [d, prices[j]]))}});
  const r = simulate({text: 'AAA', window: '21'}, a);
  assert.equal(r.path.length, 22);
  assert.equal(r.first, days[6]);
  assert.equal(r.short, false);
  near(r.risk.beta, 1);
  near(r.risk.tracking, 0);
  near(r.risk.volatility, Math.sqrt(252 * 11 * 10 / (21 * 20)) * (.1 + 1 / 11));
  const b = C.catalog({dates: days, prices: {AAA: prices}}, {quotes: {SPY: fund('SPY', days.map(d => [d, 100]))}});
  assert.equal(simulate({text: 'AAA'}, b).risk.beta, null);
  prices[7] = null;
  const c = C.catalog({dates: days, prices: {AAA: prices}}, {quotes: {SPY: fund('SPY', days.map(d => [d, 100]))}});
  assert.equal(simulate({text: 'AAA'}, c).risk.volatility, null);
});

const settle = () => new Promise(resolve => setImmediate(resolve));
function mount(t, offline = false) {
  const dom = new JSDOM('<main class="research-main md">' + body + '</main>', {runScripts: 'outside-only', url: 'https://fynxnews.com/research/index-lab'});
  const w = dom.window;
  t.after(() => w.close());
  const load = file => w.eval(fs.readFileSync(path.join(__dirname, '../../assets/js/desk/' + file + '.js'), 'utf8'));
  ['common', 'screener-core', 'index-lab-core'].forEach(load);
  const calls = [], files = [];
  w.FynxDesk.download = (name, text) => files.push({name, text});
  w.FynxDesk.getJSON = async urls => {
    calls.push(urls);
    if (offline) throw Error('offline');
    return {dates, prices: Object.fromEntries(['AAPL', 'JNJ', 'JPM', 'XOM', 'KO', 'MSFT'].map((s, j) => [s, [10, 10 + j, 12]]))};
  };
  w.FynxDesk.snapshot = async (branch, file) => {
    calls.push([branch, file]);
    if (offline) throw Error('offline');
    return file === 'markets.json' ? market : {stocks: {rows: [['AAPL', '=unsafe', 10, 1, 100, 100, 'Technology']]}};
  };
  load('index-lab');
  return {q: s => w.document.querySelector(s), w, files, calls, reconnect: () => { offline = false; }};
}

test('page supports local edits, keyboard chart inspection, add, equalize, CSV, reset and honest validation', async t => {
  const {q, w, calls, files} = mount(t);
  await settle();
  assert.equal(q('#il-warning').textContent, '');
  assert.ok(q('svg path'));
  assert.equal(q('#il-results').getAttribute('aria-busy'), 'false');
  const slider = q('input[type=range]');
  slider.value = 0; slider.dispatchEvent(new w.Event('input', {bubbles: true}));
  assert.match(slider.getAttribute('aria-valuetext'), /2026-01-30, index 100.00/);
  q('#il-find').value = 'MSFT'; q('#il-add').click();
  assert.match(q('#il-weights').value, /MSFT/);
  q('#il-equal').click();
  assert.match(q('#il-weights').value, /AAPL 1/);
  q('#il-results button').click();
  assert.match(files[0].name, /2026-02-03.csv/);
  assert.match(files[0].text, /'=unsafe/);
  assert.match(files[0].text, /2026-01-30,100,100,100,0,0/);
  q('#il-weights').value = 'UNKNOWN';
  q('#il-weights').dispatchEvent(new w.Event('input', {bubbles: true}));
  assert.equal(q('#il-results button'), null);
  q('#il-run').click();
  assert.match(q('#il-warning').textContent, /UNKNOWN/);
  assert.equal(q('svg'), null);
  q('#il-clear').click();
  assert.equal(q('#il-weights').value, '');
  q('#il-example').click();
  assert.ok(q('#il-breakdown table'));
  assert.equal(calls.length, 3, 'changing holdings triggers no price or account requests');
});

test('a failed refresh can recover without resetting user inputs', async t => {
  const {q, reconnect} = mount(t, true);
  await settle();
  assert.match(q('#il-status').textContent, /unavailable/);
  assert.ok(q('#il-run').disabled);
  assert.equal(q('svg'), null);
  q('#il-weights').value = 'AAPL 3\nMSFT 1';
  reconnect(); q('#il-refresh').click();
  await settle();
  assert.equal(q('#il-weights').value, 'AAPL 3\nMSFT 1');
  assert.match(q('#il-breakdown').textContent, /75.00%/);
});
