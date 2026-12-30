'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const E = require('../assets/js/terminal/equities-core.js');
const studies = require('../assets/js/terminal/equities-studies.js');
const {parse} = require('../backend/equity-research.cjs');
const {createResearchService} = require('../backend/research-data.cjs');

test('Equities: layouts and link groups accept only known, bounded settings', () => {
  const saved = E.layout({
    groups: {A: ' brk.b ', B: '<bad>', C: 'constructor'},
    panes: [
      {
        kind: 'chart',
        indicators: ['bb', 'bb', 'constructor', 'toString', null, 'x'],
        weight: -20,
        group: 'pin',
        pin: 'msft',
        range: []
      },
      {kind: 'toString'},
      {kind: 'company', tab: '<svg>'},
      {kind: 'watch', symbols: ['private']},
      null
    ],
    heights: [-1, 999999]
  });
  assert.equal(saved.groups.A, 'BRK-B');
  assert.equal(saved.groups.B, 'MSFT');
  assert.equal(saved.groups.C, 'NVDA');
  assert.equal(saved.panes.length, 3);
  assert.deepEqual(saved.panes[0].indicators, ['bb']);
  assert.equal(saved.panes[0].weight, 0.25);
  assert.equal(saved.panes[0].pin, 'MSFT');
  assert.equal(saved.panes[0].range, '3M');
  assert.equal(saved.panes[1].tab, 'overview');
  assert.ok(!JSON.stringify(saved).includes('private'));
  assert.deepEqual(saved.heights.slice(0, 2), [245, 960]);
  assert.equal(E.layout(null).panes.length, 6);
  assert.equal(E.layout({panes: Array(20).fill({kind: 'watch'})}).panes.length, 12);
  assert.deepEqual(E.layout(saved), saved);
});

test('Equities: coherent quote snapshots and true volume leaders, even when day change is missing', () => {
  const latest = {price: 105, asOf: '2025-11-10T14:00Z'},
    prior = {price: 103, asOf: '2025-11-07T14:00Z', changePercent: 18};
  assert.equal(E.latest(prior, latest), latest);
  assert.equal(E.latest(latest, prior), latest);
  assert.equal(E.latest({price: null}, null), null);
  const rows = E.scan({
    stocks: {
      fields: ['price', 'symbol', 'changePct', 'volume'],
      rows: [
        [10, 'ABC', -5, 50],
        [10, 'BRK.B', 3, 25],
        [2, 'ZZ', null, 400],
        [5, 'AAA', 0, null],
        [null, 'BAD', 80, 2000]
      ]
    }
  });
  assert.deepEqual(
    E.rank(rows, 'Gainers').map((x) => x.symbol),
    ['BRK-B']
  );
  assert.deepEqual(
    E.rank(rows, 'Losers').map((x) => x.symbol),
    ['ABC']
  );
  assert.deepEqual(
    E.rank(rows, 'Active').map((x) => x.symbol),
    ['ZZ', 'ABC', 'BRK-B']
  );
});
test('Equities: missing OHLC and volume stay absent, comparison aligns by date, calendar lookback clamps to month end', () => {
  const rows = E.bars({
    rows: [
      {date: '2025-03-31', close: 30},
      {date: '2025-02-28', close: 10},
      {date: '2025-01-31', close: 5},
      {date: '2025-03-03', close: null}
    ]
  });
  assert.equal(rows[0].volume, null);
  assert.equal(rows[0].open, undefined);
  assert.equal(E.start(rows, '1M'), 1);
  const other = [
    {date: '2025-02-28', close: 50},
    {date: '2025-03-31', close: 60}
  ];
  assert.deepEqual(E.relative(rows, other), {first: '2025-02-28', values: [null, 10, 12]});
  assert.equal(E.relative(rows, []), null);
});
const bars = Array.from({length: 260}, (_, i) => ({close: i + 1, high: i + 2, low: i, open: i + 0.5, volume: i + 1}));
test('Equities: study windows include prior history, avoid warmup values and use population deviation for bands', () => {
  const {top, bottom} = studies(bars, ['ma20', 'ma50', 'ma200', 'bb', 'vwap'], 'rsi', 20);
  const line = (k) => top.find((s) => s.name === k).values;
  assert.ok(Number.isNaN(line('MA 20')[18]));
  assert.equal(line('MA 20')[19], 10.5);
  assert.equal(line('MA 50')[49], 25.5);
  assert.equal(line('MA 200')[199], 100.5);
  assert.equal(line('BB+')[19], 10.5 + 2 * Math.sqrt(33.25));
  assert.equal(line('BB−')[19], 10.5 - 2 * Math.sqrt(33.25));
  assert.equal(line('VWAP')[20], 21);
  assert.equal(line('VWAP')[21], (21 * 21 + 22 * 22) / 43);
  assert.equal(bottom[0].values[14], 100);
  const missing = studies([{close: 4}, {close: 5}], ['ma20', 'vwap'], 'atr');
  for (const s of [...missing.top, ...missing.bottom]) assert.ok(!s.values.some(Number.isFinite));
});
test('Equities: all study outputs align with source bars and never emit infinity', () => {
  const data = bars.map((r, i) => ({
    ...r,
    close: r.close + Math.sin(i) * 4,
    low: r.low + Math.sin(i) * 4,
    high: r.high + Math.sin(i) * 4
  }));
  for (const id of Object.keys(E.lower)) {
    const {bottom} = studies(data, [], id);
    if (id !== 'none') assert.ok(bottom.length, id);
    for (const s of bottom) {
      assert.equal(s.values.length, bars.length);
      assert.ok(s.values.some(Number.isFinite), id);
      assert.ok(s.values.every((x) => Number.isFinite(x) || Number.isNaN(x)));
    }
  }
  for (const id of Object.keys(E.overlays).filter((k) => !['move', 'walls', 'profile', 'regime', 'journal'].includes(k))) {
    const {top} = studies(data, [id], 'none');
    assert.ok(top.length, id);
    for (const s of top) assert.equal(s.values.length, bars.length);
  }
});
test('Equities: report parsing keeps missing values distinct from zero and omits unrelated provider content', () => {
  const d = parse('estimates', {
    yearlyForecast: {
      rows: [{fiscalEnd: 'Sep 2027', up: 0, consensusEPSForecast: 'N/A', highEPSForecast: 3.2, lowEPSForecast: 0}]
    }
  });
  assert.deepEqual(d.annual[0], {period: 'Sep 2027', eps: null, high: 3.2, low: 0, analysts: null, up: 0, down: null});
  const s = parse('summary', {bidAsk: {'Bid * Size': {value: '$322.10 * 1,200'}, 'Ask * Size': {value: 'N/A'}}});
  assert.deepEqual(s.bid, {price: 322.1, size: 1200});
  assert.deepEqual(s.ask, {price: null, size: null});
  const p = parse('owners', {
    ownershipSummary: {SharesOutstandingPCT: {value: '76.8%'}},
    holdingsTransactions: {table: {rows: [{ownerName: 'One', date: '9/30/26', sharesChange: '-2,100', url: 'javascript:'}]}}
  });
  assert.equal(p.percent, 76.8);
  assert.equal(p.holders[0].change, -2100);
  assert.ok(!Object.hasOwn(p.holders[0], 'url'));
});
test('Equities: service rejects invalid requests, keeps partial results, retries failed tables and coalesces in-flight reads', async () => {
  let count = 0;
  const service = createResearchService({
    fetcher: async (url) => {
      count++;
      assert.equal(new URL(url).hostname, 'api.nasdaq.com');
      if (url.endsWith('ratings')) return Response.json({data: {symbol: 'aapl', meanRatingType: 'Hold'}});
      if (url.endsWith('targetprice')) return Response.json({data: {symbol: 'MSFT', consensusOverview: {priceTarget: 10}}});
      return new Response('Unavailable', {status: 503});
    }
  });
  const q = {action: 'equity', symbol: 'AAPL', q: 'analysts'};
  for (const bad of [{symbol: '../../'}, {symbol: 'SPY?bar'}, {q: 'toString'}, {q: 'bad'}])
    await assert.rejects(service.query({...q, ...bad}), {status: 400});
  assert.equal(count, 0);
  const [a, b] = await Promise.all([service.query(q), service.query(q)]);
  assert.deepEqual(a, b);
  assert.equal(count, 3);
  assert.deepEqual(Object.keys(a.read), ['ratings']);
  assert.equal(a.target, undefined);
  await service.query(q);
  assert.equal(count, 5);
});

test('Equities: ETF files keep their own dates, quantity and weight, exclude derivatives and cache by fund', async () => {
  let calls = 0;
  const service = createResearchService({
    fetcher: async (url) => {
      calls++;
      assert.equal(new URL(url).hostname, 'www.ishares.com');
      if (url.includes('2000')) return new Response('Offline', {status: 502});
      const body = [
        'Test fund',
        'Fund Holdings as of,"Jun 17, 2026"',
        '',
        'Ticker,Name,Asset Class,Quantity,Market Weight',
        '"ABC","Example, Inc.","Equity","1,000","0.12"',
        '"ABC","Option","Derivative","1","88.19"',
        '"OTHER","Example","Equity","12","0.01"'
      ].join('\r\n');
      return new Response(body);
    }
  });
  const q = {action: 'equity', symbol: 'ABC', q: 'funds'},
    d = await service.query(q);
  assert.equal(calls, 5);
  assert.equal(d.funds[0].date, 'Jun 17, 2026');
  assert.equal(d.funds[0].pct, 0.12);
  assert.equal(d.funds[0].shares, 1000);
  assert.equal(d.funds.at(-1).status, 'unavailable');
  const other = await service.query({...q, symbol: 'XYZ'});
  assert.equal(calls, 6);
  assert.equal(other.funds[0].status, 'no match');
  assert.ok(!JSON.stringify(other).includes('ABC'));
});

test('Equities: daily return windows reject short histories and seasonality excludes partial or missing months', () => {
  const rows = [
    ['2019-12-31', 80],
    ['2024-12-31', 100],
    ['2025-01-10', 120],
    ['2025-01-31', 150],
    ['2025-03-14', 170],
    ['2025-04-30', 100],
    ['2025-05-20', 50]
  ].map(([date, close]) => ({date, close}));
  const m = E.months(rows, new Date('2025-05-25T12:00:00Z'));
  assert.deepEqual(m.flat(), [50]);
  assert.equal(E.returns(rows.slice(0, 2), '5Y'), 25);
  assert.equal(E.returns(rows.slice(1, 2), '5Y'), null);
  assert.equal(E.returns(rows.slice(0, 4), '1M'), 50);
  assert.equal(E.returns(rows, '1M'), null);
  const presets = E.presets([
    {name: '  One ', layout: {panes: [{kind: 'chart', private: 'note'}]}},
    null,
    {name: [], layout: {}}
  ]);
  assert.equal(presets.length, 1);
  assert.equal(presets[0].name, 'One');
  assert.equal(presets[0].layout.panes[0].private, undefined);
});

test('Equities: anchored VWAP resets on the first bar of each session, with volume-weighted bands', () => {
  const rows = ['2026-01-02T09:30', '2026-01-02T09:35', '2026-01-05T09:30'].map((date, i) => ({
    date,
    close: 10 + i * 4,
    volume: i === 1 ? 3 : 1,
    high: 11 + i * 4,
    low: 9 + i * 4
  }));
  const {top} = studies(rows, ['vwap', 'custom'], 'none', 1, {anchor: 'day', bands: true, average: 'MA', period: 2});
  assert.deepEqual(top[0].values, [10, 13, 18]);
  assert.equal(top[1].values[1], 13 + Math.sqrt(3));
  assert.equal(top[2].values[2], 18);
  assert.deepEqual(top[3].values, [NaN, 12, 16]);
});

test('Equities: reject mismatched symbols and daily observations returned for intraday requests', () => {
  const daily = {symbol: 'AAPL', range: '2y', rows: [{date: '2026-06-05', close: 5}]};
  assert.ok(E.matchesHistory(daily, 'AAPL', '2y'));
  assert.ok(!E.matchesHistory(daily, 'MSFT', '2y'));
  assert.ok(!E.matchesHistory(daily, 'AAPL', '1d'));
  assert.ok(!E.matchesHistory({rows: daily.rows}, 'AAPL', '1d'));
  const intra = {symbol: 'AAPL', range: '1d', rows: [{date: '2026-06-05T09:35', close: 5}]};
  assert.ok(E.matchesHistory(intra, 'AAPL', '1d'));
  assert.ok(!E.matchesHistory(intra, 'AAPL', '5d'));
  assert.ok(!E.matchesHistory({rows: intra.rows}, 'AAPL', '2y'));
});
