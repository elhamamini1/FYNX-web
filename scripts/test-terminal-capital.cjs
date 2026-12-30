'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../assets/js/terminal/capital.js');
const F = require('../assets/js/desk/fund-calendar-core.js');
const report = (id, positions, changes = {}) => ({
  id, name: 'Manager ' + id, value: 1000, period: '2024-06-30', filed: '2024-08-01',
  url: 'https://www.sec.gov/Archives/edgar/data/' + id + '/000000000124000001/0000000001-24-000001-index.htm',
  positions, ...changes
});

test('13F overlap uses unrounded weights from the full book and excludes ambiguous tickers', () => {
  const a = C.manager(report(1, [['AAA', 8, 42.5, 4.3], ['BBB', 2, 50], ['CCC', 1, 10], ['CCC', 2, 30], [null, 3, 40]]));
  const b = C.manager(report(2, [['AAA', 7, 300], ['BBB', 1, 20], ['CCC', 1, 40], ['DDD', 5, 80]]));
  assert.equal(a.weights.size, 2);
  assert.equal(a.coverage, .0925);
  const x = C.overlap(a, b);
  assert.equal(x.total, .0625);
  assert.deepEqual(x.rows.map(r => r.symbol), ['AAA', 'BBB']);
  assert.equal(C.overlap(a, a), null);
  assert.equal(C.overlap(a, C.manager(report(3, [['AAA', 1, 10]], {period:'2024-03-31'}))), null);
  assert.equal(C.overlap(a, C.manager(report(3, [['DDD', 1, 100]]))).total, 0);
});
test('13F rejects missing positions, bad denominators, invalid dates and untrusted filing links', () => {
  for (const patch of [{value: 0}, {positions: []}, {positions: [['AAA', 1, 800], ['BBB', 1, 600]]},
    {url: 'https://example.org/filing.htm'}, {filed: '2024-02-30'}, {period: '2999-01-01'}]) {
    assert.equal(C.manager(report(1, [['AAA', 3, 200]], patch)), null);
  }
});

test('Form D peers exclude related notices, separate funds, withhold thin ranks and remove invalid fill ratios', () => {
  const target = {cik: 10, industry: 'Equipment', state: 'NY', fund: 0, sold: 30, offered: 50, investors: 5};
  const rows = [target, {...target, sold: 500}, {...target, cik:11, fund:1}, {...target, cik:12, industry: 'Retail'},
    ...[10,20,30,40,50].map((sold, i) => ({...target, cik: i+1, sold, investors: i, indefinite: !i})),
    {...target, cik: 8, sold: null}, {...target, cik: 9, sold: 0, offered: 0}];
  const {peers, stats, nearest} = C.benchmark(rows, target, 'industry');
  assert.equal(peers.length, 7);
  assert.deepEqual(stats[0], {label: 'Amount sold', value:30, n:5, q1:20, median:30, q3:40, rank:.5});
  assert.equal(stats[1].n, 6);
  assert.equal(stats[2].value, .6);
  assert.equal(stats[2].n, 4);
  assert.equal(stats[2].rank, null);
  assert.equal(nearest[0].cik, 3);
  assert.equal(C.benchmark(rows,target,'type').peers.length, 8);
  assert.equal(C.benchmark(rows,{...target, sold: 55},'state').stats[2].value, null);
  assert.equal(C.benchmark(rows,{...target, sold: null},'state').nearest.length, 0);
});

const edition = {period:'Q3 2024', directory:'2024-06-01'};
const one = '0000000001-24-000001', two = '0000000002-24-000002', three = '0000000003-24-000003';
const source = {...edition, reports:{
  [one]:[1,'S000000001','Fund One','2024-06-30','2024-08-20',10000,500,{AFUND:0,AF:1}],
  [two]:[2,'S000000002','Fund Two','2024-07-31','2024-08-20',9000,0,{BF:2}],
  [three]:[3,'S000000003','Fund Three','2024-07-31','2024-08-20',8000,null,{CF:null}]
}};
const parts = Array.from({length:10},()=>({...edition, reports:{}}));
parts[1].reports[one] = [80,[['First', 7, 'AAA'],['Second', 1, 'BBB']]];
parts[2].reports[two] = [45,[['First', 10, 'AAA'],['BBB', 2, null]]];
parts[3].reports[three] = [1,[['AAA', 10, null]]];
test('Reverse holdings lookups count each series once, filter dates and never guess missing symbols', () => {
  const index = F.holdingsIndex(F.fundIndex(source), parts);
  assert.equal(index.covered, 2);
  assert.equal(index.size, 3);
  const both = F.fundsHolding(index, ['AAA','BBB'], 'all');
  assert.equal(both.length, 1);
  assert.equal(both[0].weight, 8);
  assert.deepEqual(both[0].classes, ['AFUND','AF']);
  assert.deepEqual(F.fundsHolding(index,['AAA','BBB'],'any').map(h=>h.weight), [10,8]);
  assert.equal(F.fundsHolding(index,['AAA'],'any','2024-06-30').length, 1);
  assert.equal(F.fundsHolding(index,['AAA'],'any','2024-04-30').length, 0);
  const mixed = [...parts];
  mixed[1] = {...mixed[1], period:'Q1 2024'};
  assert.throws(()=>F.holdingsIndex(F.fundIndex(source), mixed), /edition/);
});

test('Fund search loads only on submit, keeps queries local, clears stale results, exports matched lines and retries', async t => {
  const {JSDOM} = require('jsdom');
  const read = p => fs.readFileSync(path.resolve(__dirname,'..',p),'utf8');
  const dom = new JSDOM(read('markets/funds.html'), {url:'https://fynxnews.com/markets/funds#holdings', runScripts:'outside-only'});
  const w = dom.window, doc = w.document, calls = [];
  t.after(()=>w.close());
  const settle = () => new Promise(resolve=>setImmediate(resolve));
  let fail = true, exported;
  w.eval(read('assets/js/desk/common.js'));
  w.FynxDesk.getJSON = async url => {
    calls.push(url);
    if (fail) throw Error('Offline');
    const key = path.basename(url, '.json');
    return key === 'index' ? source : parts[+key];
  };
  w.FynxDesk.download = (name, text) => { exported = text; };
  w.eval(read('assets/js/desk/fund-calendar-core.js'));
  w.eval(read('assets/js/desk/funds.js'));
  const input = doc.querySelector('#fc-controls input'), submit = doc.querySelector('#fc-controls button');
  const rows = () => doc.querySelectorAll('#fc-results tbody tr').length;
  input.value = 'bad!';
  submit.click();
  assert.equal(calls.length, 0);
  input.value = 'aaa, bbb';
  submit.click();
  await settle();
  assert.match(doc.querySelector('#fc-status').textContent,/retry/);
  fail = false;
  submit.click();
  await settle();
  assert.equal(rows(), 1);
  assert.ok(calls.every(url => /^\/assets\/data\/fund-positions\/(?:index|\d)\.json$/.test(url)));
  const mode = doc.querySelector('#fc-controls select');
  mode.value = 'any';
  mode.dispatchEvent(new w.Event('change'));
  assert.equal(rows(), 2);
  doc.querySelector('#fc-results button').click();
  assert.match(exported,/Fund One/);
  assert.match(exported,/Fund Two/);
  assert.doesNotMatch(exported,/Fund Three/);
  input.dispatchEvent(new w.Event('input'));
  assert.equal(rows(), 0);
});
