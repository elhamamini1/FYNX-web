'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const C = require('../../assets/js/desk/fund-calendar-core.js');
const filing = require('../../assets/data/mutual-funds.json');
const funds = C.portfolios(filing);

test('SEC screen keeps share classes together and reports dated source keys', () => {
  assert.ok(funds.length >= 4000);
  assert.equal(funds.length, filing.rows.length);
  assert.equal(new Set(funds.map(r => r.filing)).size, funds.length);
  assert.match(filing.directory, /^\d{4}-\d\d-\d\d$/);
  assert.match(filing.period, /^Q[1-4] \d{4}$/);
  for (const r of funds) {
    assert.match(r.filing, /^\d{10}-\d{2}-\d{6}$/);
    assert.ok(Number.isInteger(r.cik) && Number.isFinite(Date.parse(r.date)));
    assert.ok(r.flow === null || Number.isFinite(r.flow));
    assert.ok(r.tickers.every(t => /^[A-Z]{4}X$/.test(t) && (r.classes[t] === null || Number.isFinite(r.classes[t]))));
  }
  const hits = C.mutual(funds, {search: ' vFIax '});
  assert.equal(hits.length, 1);
  assert.ok(hits[0].tickers.includes('VFIAX'));
  assert.ok(!hits[0].tickers.includes('VOO'));
  if (filing.period === 'Q3 2026') {
    assert.equal(hits[0].filing, '0000036405-26-000473');
    assert.equal(hits[0].classes.VFIAX, 15.19);
    assert.equal(hits[0].date, '2026-06-30');
  }
});

test('Mutual fund rankings use only eligible rows and a single period when selected', () => {
  const date = funds[0].date;
  const top = C.mutual(funds, {top: true, date, trend: 'in', size: 1e8});
  assert.equal(top.length, 25);
  assert.ok(top.every((r, i) => r.date === date && r.flow > 0 && r.assets >= 1e8 && (!i || top[i - 1].assets >= r.assets)));
  const down = C.mutual([...funds, {...funds[0], flow: null}], {order: 'out'});
  assert.ok(down.every((r, i) => Number.isFinite(r.flow) && (!i || down[i - 1].flow <= r.flow)));
  assert.equal(C.mutual(funds, {search: '##missing##'}).length, 0);
});

test('ETF rankings keep losses, skip missing changes and respect themes and benchmark gaps', () => {
  const rows = C.etfs({etfs: {rows: [
    ['A', 'First', 5, -1, null, []], ['B', 'Second', 25, -3, 4, ['bonds']],
    ['C', 'Third', 6, null, -2, ['bonds']], ['D', 'Fourth', null, 22, -1, []]
  ]}});
  assert.deepEqual(C.leaders(rows, 'day').map(r => r.symbol), ['A', 'B']);
  assert.deepEqual(C.leaders(rows, 'day', 'bonds').map(r => r.symbol), ['B']);
  assert.deepEqual(C.leaders(rows, 'year').map(r => r.symbol), ['B', 'C']);
  assert.deepEqual(C.compare(rows, ['B', 'C'], 'A', 'day').map(r => r.gap), [-2, null]);
  assert.equal(C.compare(rows, ['A'], 'MISSING', 'day')[0].gap, null);
  assert.equal(C.leaders(Array(40).fill(rows[0]), 'day').length, 25);
  assert.ok(C.strategies.every(([, ids]) => ids.length + 1 <= 6));
});

test('OCC monthly schedule includes holiday adjustments and works with no network', () => {
  assert.equal(C.eastern(new Date('2027-01-01T02:00:00Z')), '2026-12-31');
  assert.equal(C.eastern(new Date('2027-07-01T04:30:00Z')), '2027-07-01');
  assert.equal(C.expirations(null, {period: '2027', view: 'monthly'}).length, 12);
  assert.equal(C.expirations(null, {period: '2027-06'})[0].date, '2027-06-17');
  assert.equal(C.expirations(null, {period: '2026-06'})[0].date, '2026-06-18');
  assert.deepEqual(C.expirations(null, {today: '2028-01-01'}), []);
});

test('Listed dates de-duplicate symbols and merge OCC dates without implying additional listings', () => {
  const source = {underlyings: {
    SPY: {status: 'stale', expiries: [{date: '2027-01-13'}, {date: '2027-01-15'}, {date: '2027-01-15'}, {date: '2027-02-30'}]},
    IWM: {expiries: [{date: '2027-01-13'}]}
  }};
  const rows = C.expirations(source, {period: '2027-01'});
  assert.equal(rows.length, 2);
  assert.equal(rows[0].listings.length, 2);
  assert.equal(rows[1].listings.length, 1);
  assert.equal(rows[1].listings[0].stale, true);
  assert.equal(rows[1].monthly, true);
  assert.equal(C.expirations(source, {symbol: 'IWM', today: '2027-01-10'}).length, 1);
  assert.equal(C.expirations(source, {view: 'listed', today: '2027-01-14'}).length, 1);
  assert.equal(C.expirations(source, {view: 'monthly', period: '2027-01'})[0].listings.length, 0);
});

test('ICS exports use all-day dates, stable identifiers, UTC stamps and line folding', () => {
  const rows = C.expirations(null, {period: '2027'});
  rows[0].listings = Array.from({length: 18}, (_, i) => ({id: 'ETF' + i}));
  const output = C.calendar(rows, new Date('2026-12-28T09:00:00Z'));
  assert.equal((output.match(/BEGIN:VEVENT/g) || []).length, 12);
  assert.match(output, /DTSTAMP:20261228T090000Z/);
  assert.match(output, /DTSTART;VALUE=DATE:20270617/);
  assert.equal(new Set(output.match(/UID:.*$/gm)).size, 12);
  assert.ok(output.split('\r\n').every(line => line.length <= 75));
  assert.ok(output.endsWith('END:VCALENDAR\r\n'));
});

test('ranked ETF tickers open the selected quote without requiring chart history', async t => {
  const {JSDOM} = require('jsdom');
  const read = path => require('node:fs').readFileSync(require('node:path').join(__dirname,'../..',path),'utf8');
  const dom = new JSDOM(read('markets/funds.html'), {
    url:'https://fynxnews.com/markets/funds#etf-top',runScripts:'outside-only'
  });
  const w = dom.window, doc = w.document;
  t.after(() => w.close());
  w.eval(read('assets/js/desk/common.js'));
  w.FynxDesk.snapshot = async () => ({etfs:{asOf:'2026-12-24T21:00:00Z',rows:[
    ['XYZ','New ETF',12,12,3,[]],['ABC','Older ETF',9,2,16,[]],['SPY','Index ETF',20,1,2,[]]
  ]}});
  w.eval(read('assets/js/desk/fund-calendar-core.js'));
  w.eval(read('assets/js/desk/funds.js'));
  await new Promise(resolve => setImmediate(resolve));
  const top = () => doc.querySelector('#fc-results tbody .fc-etf a').getAttribute('href');
  assert.equal(top(),'/markets/trending?symbol=XYZ');
  const period = doc.querySelector('#fc-controls select');
  period.value = 'year';
  period.dispatchEvent(new w.Event('change'));
  assert.equal(top(),'/markets/trending?symbol=ABC');
  const loaded = new Promise(resolve => w.addEventListener('hashchange',resolve,{once:true}));
  w.location.hash = '#strategies';
  await loaded;
  await new Promise(resolve => setImmediate(resolve));
  const base = doc.querySelector('#fc-controls label:last-child select');
  base.value = 'QQQ';
  base.dispatchEvent(new w.Event('change'));
  assert.equal(top(),'/markets/compare?symbols=SPY%2CQQQ');
});
