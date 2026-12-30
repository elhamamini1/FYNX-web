'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict');
require('../assets/js/terminal/live-feed.js');
const math = require('../assets/js/terminal/perp-charts.js');
const day = 86400000, close = prices => prices.map((c,i) => ({c,t:i*day}));
const near = (v,x) => assert.ok(Math.abs(v-x) < 1e-8,v+' vs '+x);
test('chart validates market, interval, time and ranges, and keeps only the last revision of each bar', () => {
  const sample = {t:100,s:'xyz:GOLD',i:'1h',o:'10',l:'8',h:'12',c:'11',v:'21'};
  const rows = math.bars([sample,{...sample,t:1},{...sample,c:'12'},{...sample,t:101},{...sample,i:'4h',t:10},{...sample,t:9,s:'GOLD'},{...sample,h:9,t:5}],sample.s,sample.i,100);
  assert.deepEqual(rows.map(r=>[r.t,r.c]),[[1,11],[100,12]]);
});
test('Wilder study warmup and Bollinger band population deviation', () => {
  assert.deepEqual(math.rolling([1,2,3,null,5],3,a => a.reduce((s,x) => s+x)),[null,null,6,null,null]);
  near(math.deviation([1,2,3]),Math.sqrt(2/3));
  near(math.deviation([1,2,3],true),1);
});
test('sample daily log volatility requires consecutive closes', () => {
  const a = close([100,110,100,120]);
  const v = math.volatility(a,2);
  assert.deepEqual(v.slice(0,2),[null,null]);
  near(v[2],Math.log(1.1)*Math.sqrt(2*365)*100);
  a[3].t += day; assert.equal(math.volatility(a,2)[3],null);
});
test('matched daily returns for beta and correlation. No interpolation across holes or flat benchmark substitution',() => {
  const a = close([100,120,96,96,115.2]), b = close([100,110,99,99,108.9]);
  const f = math.fit(a,b);
  near(f.beta,2); near(f.corr,1); near(f.intercept,0);
  b.splice(1,1); assert.equal(math.fit(a,b).pairs.length,2); assert.equal(math.fit(a,b).beta,null);
  assert.equal(math.fit(a,close([1,1,1,1,1])).corr,null);
});
test('calendar uses adjacent month-end and year-end close pairs only', () => {
  const periods = math.seasons([['2023-12-31',100],['2024-01-31',115],['2024-02-29',120],['2024-12-31',150],['2025-01-15',180]].map(([day,c]) => ({t:Date.parse(day),c})));
  const a = periods.find(p => p.year === 2024);
  near(a.values[0],15); near(a.values[1],(120/115-1)*100); near(a.values[12],50);
  assert.equal(a.values[11],null); assert.equal(periods[0].values[0],null);
});
test('price bands conserve estimated notional across overlapping and flat candles and cover 70% around the peak', () => {
  const p = math.profile([{l:1,h:3,c:2,v:100},{l:3,h:3,c:3,v:10}],4);
  near(p.total,230); near(p.bins[3].value,80); assert.equal(p.peak,3);
  assert.ok(p.bins.slice(p.left,p.right+1).reduce((s,b) => s+b.value,0) >= .7*p.total);
  assert.equal(math.profile([{l:1,h:1,c:1,v:1}]),null);
});
test('24 hour ranges exclude the incomplete bar, stale bars and any gap', () => {
  const hour = day/24;
  const rows = Array.from({length:26},(_,i)=>({t:i*hour,l:10+i,h:20+i}));
  assert.deepEqual(math.dayRange(rows,'1h',25.5*hour),{end:25*hour,high:44,low:11});
  rows.splice(4,1);
  assert.equal(math.dayRange(rows,'1h',25.5*hour),null);
  assert.equal(math.dayRange(rows,'1w',25.5*hour),null);
});
