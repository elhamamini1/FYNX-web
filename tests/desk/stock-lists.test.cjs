'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {JSDOM} = require('jsdom');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {screens, measure, basket} = require('../../assets/js/desk/stock-lists-core.js');
const {stockLists, shortList, extended, forecasts} = require('../../scripts/stock-list-snapshots.cjs');
const read = file => readFileSync(join(__dirname, '../..', file), 'utf8');
const scan = {stocks:{asOf:'2026-12-28T10:00:00Z', rows:[
  ['A','A Co',10,2,500,1e10,'Banks','','',2026],
  ['B','B Co',20,1,600,3e9,'Banks','','',2024],
  ['C','C Co',20,3,700,4e10,'Insurance','','',null]
]}};
const hist = {dates:Array(201).fill('2026-12-28'), prices:{
  A:[...Array(200).fill(100), 115],
  B:[...Array(200).fill(100), 98],
  C:[...Array(199).fill(100),null,200]
}};
test('screens use the prior range, count both boundaries correctly and exclude gaps', () => {
  const {lists} = screens(scan, hist);
  for (const key of ['breakouts','large','long','leaders','ipo','spotlight','sector']) {
    assert.deepEqual(lists[key].map(r => r.symbol), ['A']);
  }
  assert.deepEqual(lists.near.map(r => r.symbol),['B']);
  assert.equal(lists.spotlight[0].traded, 5000);
  assert.equal(lists.changes[0].action, 'Entered');
  assert.equal(lists.breakouts[0].high, 100);
  assert.equal(measure(hist.prices.C).day,null);
  assert.equal(measure(hist.prices.C).quarter,null);
  assert.equal(measure([1,2,3,4,5,0]).week,undefined);
  assert.equal(measure([2,2,2,2,2,1]).week,-50);
  assert.equal(screens(scan,null).lists.ipo.length,1);
  assert.equal(screens(scan,null).lists.leaders.length,0);
});
test('relative line needs an aligned, fixed basket and a strict new high', () => {
  const members = Array.from({length:400},(_,i) => 'M'+i);
  const source = {indices:{sp500:members}, dates:Array(64).fill('2026-12-28'),
    prices:Object.fromEntries(members.map(s => [s,Array(64).fill(10)]))};
  const b = basket(source);
  assert.equal(b.size,400);
  const line = measure([...Array(63).fill(100),120],b);
  assert.equal(line.newPeak,true);
  assert.ok(Math.abs(line.excess - 20) < 1e-6);
  assert.equal(measure(Array(64).fill(100),b).newPeak,false);
  source.prices.M0[20] = null;
  assert.equal(basket(source),null);
});
test('extended-hours bars use source boundaries and the right regular baseline on a short day', () => {
  const span = (start,end) => [{start,end}];
  const doc = {spark:{result:[{symbol:'A', response:[{
    meta:{symbol:'A', currency:'USD',exchangeTimezoneName:'America/New_York', tradingPeriods:{
      regular:[span(1000,2200),span(90000,90600)],
      pre:[span(0,1000),span(87000,90000)], post:[span(2200,4000),span(90600,91800)]}},
    timestamp:[1900,2600,89700,90000,90300,90600,90900,91800],
    indicators:{quote:[{close:[100,110,115,120,125,130,135,1000]}]}
  }]}]}};
  const x = extended(doc, 91800000);
  assert.equal(x.pre.rows[0].price,115);
  assert.equal(x.pre.rows[0].base,100);
  assert.equal(x.post.rows[0].price,135);
  assert.equal(x.post.rows[0].base,125);
  const partial = extended(doc,90500000);
  assert.equal(partial.post.rows[0].price,110);
  doc.spark.result[0].response[0].indicators.quote[0].close[0] = null;
  assert.equal(extended(doc,91800000).pre,undefined);
});
test('source rank survives unmatched listings without inventing short percentages', () => {
  const data = {canonicalName:'MOST_SHORTED_STOCKS',
    criteriaMeta:{sortType:'DESC', sortField:'short_percentage_of_shares_outstanding.value'},
    quotes:[{symbol:'Z',quoteType:'EQUITY'}, {symbol:'A',quoteType:'EQUITY'},
      ...Array(50).fill({symbol:'F',quoteType:'EQUITY'})]};
  const result = {finance:{result:[data]}};
  const short = shortList(result, Date.now());
  assert.deepEqual(short.rows[1], {rank:2,symbol:'A'});
  assert.equal(screens(scan,{lists:{short}}).lists.short[0].rank,2);
  data.criteriaMeta.sortType = 'ASC';
  assert.throws(() => shortList(result, Date.now()), /Unrecognized/);
});
test('a revision compares forecasts for the same quarter and keeps the first observation', () => {
  const doc = {generatedAt:'2026-12-27T04:20:00Z',events:[
    {symbol:'A', date:'2027-01-05',fiscalQuarter:'Nov/2026',epsForecast:1.23,lastYearEPS:1.05},
    {symbol:'B', date:'2027-01-05',fiscalQuarter:'Nov/2026',epsForecast:null}]};
  const baseline = forecasts(doc);
  const latest = revisions => screens(scan,{lists:{revisions}}).lists.revisions[0];
  assert.equal(baseline.rows.length,1);
  assert.equal(latest(baseline).delta,null);
  doc.generatedAt = '2026-12-28T04:30:00Z';
  doc.events[0].epsForecast = 1.34;
  const revised = forecasts(doc,baseline);
  assert.equal(latest(revised).delta,0.11);
  doc.events[0].fiscalQuarter = 'Dec/2026';
  assert.equal(latest(forecasts(doc,revised)).delta,null);
});
test('upstream failures preserve source timestamps and flag saved data', async () => {
  const prev = {pre:{asOf:'2026-12-27',rows:[]}, short:{asOf:'2026-12-03',rows:[]}};
  const out = await stockLists(scan,prev,Date.now(),async () => {throw Error('Offline');});
  assert.equal(out.short.stale,true);
  assert.equal(out.short.asOf,prev.short.asOf);
  assert.equal(out.pre.stale,true);
  assert.equal(prev.short.stale,undefined);
});
test('list controls deep link, filter and reset without publishing the search', async t => {
  const dom = new JSDOM(read('markets/stock-lists.html'), {
    runScripts:'outside-only',url:'https://fynxnews.com/markets/stock-lists?list=near'});
  t.after(() => dom.window.close());
  const w = dom.window, doc = w.document;
  w.eval(read('assets/js/desk/common.js'));
  const scanWithIPO = {stocks:{...scan.stocks,rows:[...scan.stocks.rows,
    ['XYZ','New listing',10,9,100,1e9,'Banks','','',2026]]}};
  w.FynxDesk.snapshot = async (_,file) => file === 'scanner.json' ? scanWithIPO : hist;
  w.FynxDesk.getJSON = async () => ({});
  for (const file of ['discovery-core','discovery','stock-lists-core','stock-lists']) {
    w.eval(read('assets/js/desk/'+file+'.js'));
  }
  await new Promise(resolve => setImmediate(resolve));
  const picker = doc.querySelector('#desk-tool select'), search = doc.querySelector('#desk-tool input[type=search]');
  assert.equal(picker.value,'near');
  assert.equal(picker.options.length,17);
  assert.equal(doc.querySelector('#desk-tool tbody a').textContent,'B');
  search.value = 'irrelevant'; search.dispatchEvent(new w.Event('input'));
  assert.equal(doc.querySelector('#desk-tool table'), null);
  assert.equal(w.location.search,'?list=near');
  doc.querySelector('#desk-tool>.md-tools button').click();
  assert.equal(doc.querySelector('#desk-tool tbody a').textContent,'B');
  picker.value='breakouts'; picker.dispatchEvent(new w.Event('change'));
  assert.equal(w.location.search,'?list=breakouts');
  assert.equal(doc.querySelector('#desk-tool tbody a').textContent,'A');
  assert.equal(doc.querySelector('#desk-tool tbody .md-tools a').getAttribute('href'),'/markets/compare?symbols=A,SPY');
  picker.value='ipo'; picker.dispatchEvent(new w.Event('change'));
  assert.equal(doc.querySelector('#desk-tool tbody .md-tools a').getAttribute('href'),'/markets/compare?chart=XYZ');
  picker.value='pre'; picker.dispatchEvent(new w.Event('change'));
  assert.match(doc.querySelector('#desk-tool .md-empty').textContent,/unavailable/);
});
test('missing calendar days and EPS preserve the original estimate without displaying stale rows', () => {
  const event = {symbol:'A', date:'2027-01-05', fiscalQuarter:'Nov/2026', epsForecast:0};
  const first = forecasts({generatedAt:'2026-12-27T04:00:00Z', events:[event]});
  const skipped = forecasts({generatedAt:'2026-12-28T04:00:00Z',events:[]}, first);
  const missing = forecasts({generatedAt:'2026-12-29T04:00:00Z',events:[{...event, epsForecast:null}]}, skipped);
  assert.deepEqual(skipped.rows, []);
  assert.deepEqual(screens(scan, {lists:{revisions:missing}}).lists.revisions, []);
  assert.equal(missing.pending[0].lastSeen, first.asOf);
  const fresh = forecasts({generatedAt:'2026-12-30T04:00:00Z',
    events:[{...event, date:'2027-01-06', epsForecast:-0.08}]}, missing);
  assert.equal(fresh.rows[0].initial, 0);
  assert.equal(fresh.rows[0].firstSeen, first.asOf);
  assert.equal(screens(scan,{lists:{revisions:fresh}}).lists.revisions[0].delta, -0.08);
  assert.deepEqual(fresh.pending, []);
  const expired = forecasts({generatedAt:'2027-01-27T04:00:00Z',events:[]}, missing);
  assert.deepEqual(expired.pending, []);
});

test('the first scheduled refresh compares matching symbols against the dated bundled snapshot', async () => {
  const seed = JSON.parse(read('assets/data/stock-lists.json'));
  const prior = seed.revisions.rows[0];
  const generatedAt = new Date(Date.parse(seed.revisions.asOf) + 3600000).toISOString();
  const events = [{...prior, epsForecast:prior.epsForecast + 0.25}];
  const updated = await stockLists(scan, seed, Date.parse(generatedAt), async url => {
    if (url.endsWith('earnings.json')) return {generatedAt,events};
    throw Error('Unrelated feed offline');
  });
  assert.equal(updated.revisions.rows.length, 1);
  assert.equal(updated.revisions.rows[0].initial, prior.initial);
  assert.equal(updated.revisions.rows[0].firstSeen, prior.firstSeen);
  assert.equal(updated.revisions.rows[0].epsForecast, events[0].epsForecast);
  assert.equal(updated.revisions.pending.length, seed.revisions.rows.length - 1);
});

test('Magnificent Seven stays searchable with only the Nasdaq snapshot while history screens report unavailable', async t => {
  const dom = new JSDOM(read('markets/stock-lists.html'), {
    runScripts:'outside-only',url:'https://fynxnews.com/markets/stock-lists?list=seven'});
  t.after(() => dom.window.close());
  const w = dom.window, doc = w.document;
  w.eval(read('assets/js/desk/common.js'));
  w.FynxDesk.snapshot = async (_,file) => {
    if (file !== 'scanner.json') throw Error('History unavailable');
    return {stocks:{asOf:scan.stocks.asOf,rows:[
      ['MSFT','Microsoft',20,3,500,2e11,'Technology'],['AAPL','Apple',10,1,300,1e11,'Technology']
    ]}};
  };
  w.FynxDesk.getJSON = async () => ({});
  for (const file of ['discovery-core','discovery','stock-lists-core','stock-lists']) {
    w.eval(read('assets/js/desk/'+file+'.js'));
  }
  await new Promise(resolve => setImmediate(resolve));
  const tickers = () => Array.from(doc.querySelectorAll('#desk-tool tbody tr td:first-child a'),a => a.textContent);
  assert.deepEqual(tickers(), ['MSFT','AAPL']);
  assert.match(doc.querySelector('#desk-tool').textContent,/history is unavailable/);
  assert.equal(doc.querySelector('#desk-tool tbody td:nth-child(5)').textContent,'—');
  const search = doc.querySelector('#desk-tool input[type=search]');
  search.value = 'apple'; search.dispatchEvent(new w.Event('input'));
  assert.deepEqual(tickers(), ['AAPL']);
  doc.querySelector('#desk-tool>.md-tools button').click();
  assert.deepEqual(tickers(), ['MSFT','AAPL']);
  const picker = doc.querySelector('#desk-tool select');
  picker.value='leaders'; picker.dispatchEvent(new w.Event('change'));
  assert.match(doc.querySelector('#desk-tool .md-empty').textContent,/unavailable/);
});
