/* Deterministic tests. The artificial rates below only exercise the model. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../assets/js/macro-desk/model.js');
const {projection, refresh} = require('./build-terminal-fed.cjs');
const {fetchFed} = require('./refresh-macro-desk.cjs');
const {checkEntry} = require('./public-file-policy.cjs');
const snapshot = require('../assets/data/terminal-fed.json');
const bank = require('../assets/data/macro/central-banks.json').banks.find(b => b.area === 'US');
global.window = {FynxTerminalPlugins:[]};
require('../assets/js/terminal/fed-policy.js');
const pages = {}, T = {M:model,ProDesk:{},PAGE_NAMES:[]};
window.FynxTerminalPlugins[0](T, {add(name,title,render) { pages[name] = render; }});
const {decisions} = T.FedPolicy;
const asOf = '2026-12-30T12:00:00Z', now = Date.parse(asOf);
const effr = {value:4, targetFrom:3.75,targetTo:4,date:'2026-12-29'};
const quote = (month,rate,previousRate) => ({month, rate, previousRate, asOf});
const near = (a,b) => assert(Math.abs(a-b)<1e-7, a+' != '+b);

test('DOTS is one native function. Both dated Fed snapshots ship as public JSON', () => {
  assert.deepEqual(T.PAGE_NAMES,['DOTS']);
  assert.deepEqual(Object.keys(pages),['dots']);
  assert(checkEntry(require('node:path').resolve(__dirname,'..'),require.resolve('../assets/data/terminal-fed.json'),true));
  assert.equal(snapshot.releases.length,2);
  for (const r of snapshot.releases) {
    for (const [i,y] of r.years.entries()) {
      const levels = r.dots.flatMap(row => Array(row[i+1]).fill(row[0])).sort((a,b)=>a-b);
      const med = (levels[Math.floor(levels.length/2)] + levels[Math.floor((levels.length-1)/2)]) / 2;
      assert.ok(levels.length >= 10 && levels.length <= 19);
      assert.ok(Math.abs(med - r.medians[i]) < 0.113,y);
    }
    assert.equal(r.core.at(-1),null);
    if (r.date === '2026-12-09') {
      assert.deepEqual(r.medians,[4.1,4.6,4.1,3.6,3.4]);
      assert.deepEqual(r.years.map((_,i)=>r.dots.reduce((sum,row)=>sum+row[i+1],0)),[18,18,17,17,18]);
    }
  }
});

test('Fed refresh is cached daily, rejects missing tables, and cannot replace newer releases with older ones', async () => {
  assert.equal(await refresh(snapshot, Date.parse(snapshot.checked), () => { throw Error('unexpected fetch'); }), snapshot);
  assert.throws(()=>projection('<table></table>',snapshot.releases[0].date),/xt6/);
  await assert.rejects(refresh(snapshot, Date.parse(snapshot.checked)+86400000, () =>
    '/monetarypolicy/fomcprojtabl20240320.htm" /monetarypolicy/fomcprojtabl20240612.htm"'), /calendar/);
});

test('Late decision uses following clean month. Other months weight calendar days and preserve the target spread', () => {
  const path = [quote('2027-01',4.03),quote('2027-02',4.2,4.1),quote('2027-03',(17*4.2+14*3.9)/31,4.1)];
  const rows = decisions({effr,path},bank,now);
  assert.equal(rows.length,2);
  near(rows[0].change,20); near(rows[0].odds[3],80); near(rows[0].previous[3],40);
  near(rows[1].change,-30); near(rows[1].odds[0],20); near(rows[1].odds[1],80);
  near(rows[1].midpoint,3.775);
  for (const r of rows) near(r.odds.reduce((a,b)=>a+b,0),100);
});

test('No stale data, crossed decision, calendar gap or unsupported tail can produce another projected meeting', () => {
  const path = [quote('2027-02',4.1),quote('2027-05',4.2)];
  const fed = {effr,path};
  assert.equal(decisions(fed,bank,now).length,1);
  assert.equal(decisions(fed,bank,now+6*86400000).length,0);
  assert.equal(decisions(fed,bank,now-240000).length,0);
  assert.equal(decisions(fed,null,now).length,0);
  assert.equal(decisions({...fed,odds:{meeting:'2026-12-09'}},bank,now).length,0);
  assert.equal(decisions({...fed,effr:{...effr,date:'2027-01-27'}},bank,Date.parse('2027-01-27T20:00:00Z')).length,0);
  assert.equal(decisions({...fed,effr:{...effr,targetFrom:null}},bank,now)[0].midpoint,null);
  assert.equal(decisions({...fed,path:[quote('2027-03',4.2)]},bank,now).length,0);
});

test('An older two-contract snapshot remains usable without projecting a further meeting', () => {
  const odds = {meeting:'2027-01-27',contracts:[{symbol:'ZQG27.CBT',price:96.4,asOf}]};
  const list = decisions({effr,odds},bank,now);
  assert.equal(list.length,1); near(list[0].change,-40); near(list[0].odds[0],60);
  assert.equal(list[0].previous,null);
});

test('The publisher carries prior closes and dated fallback volume, excluding an incomplete daily bar', async t => {
  t.mock.method(global,'fetch',async input => {
    const url = new URL(input), symbol = url.pathname.split('/').at(-1);
    const payload = url.hostname === 'markets.newyorkfed.org'
      ? {refRates:[{percentRate:4,effectiveDate:'2026-12-29',targetRateFrom:3.75,targetRateTo:4}]}
      : {chart:{result:[{meta:{symbol,regularMarketPrice:95.8,regularMarketTime:now/1000,chartPreviousClose:95.9},
        timestamp:[now/1000-86400,now/1000],indicators:{quote:[{volume:[125,0]}]}}]}};
    return {ok:true,text:async()=>JSON.stringify(payload)};
  });
  const fed = await fetchFed(now), first = decisions(fed,bank,now)[0];
  assert.equal(fed.path.length,13);
  assert.equal(fed.path.at(-1).month,'2027-12');
  assert.equal(first.volume,125);
  assert.equal(first.volumeDate,'2026-12-29');
  near(first.previous[3],40);
});
