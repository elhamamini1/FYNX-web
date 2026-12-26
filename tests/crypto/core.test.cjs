'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), C = require('../../assets/js/crypto/core.js'), M = require('../../assets/js/crypto/metrics.js');
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} is not close to ${b}`);

test('averages skip missing days and wait for enough of them', () => {
  assert.deepEqual(C.average([2, 4, 6, 8], 2), [2, 3, 5, 7]); assert.deepEqual(C.average([null, null, null, 9], 4), [null, null, null, null]); assert.deepEqual(C.average([1, 2], 1), [1, 2]);
});
test('a percentile ranks a value among its history', () => {
  near(C.percentile([1, 2, 3, 4], 4), 87.5); near(C.percentile([1, 2, 3, 4], 1), 12.5); near(C.percentile([5, 5, 5], 5), 50); assert.equal(C.percentile([], 1), null); assert.equal(C.percentile([1, 2], null), null);
  assert.equal(C.rank([9, 1, 2, 3], 3, 3), C.percentile([1, 2, 3], 3));
});
test('mining matches the published hash price for December 26, 2026', () => {
  // Bitview: difficulty 134,676,186,573,113.92, price 48,983.74, hash price 23.24 dollars per PH/s a day (24-hour hash rate, so within 3%).
  const r = C.mining({ths: 1000, watts: 0, kwh: 0, fee: 0, price: 48983.74, difficulty: 134676186573113.92, subsidy: 3.125, fees: .0146}); near(r.gross, 23.24, .7); near(r.hashprice, r.gross, 1e-9);
});
test('at the break-even price or power cost a miner earns nothing', () => {
  const a = {ths: 234, watts: 3510, kwh: .07, fee: 1, price: 49000, difficulty: 1.34676e14, subsidy: 3.125, fees: .015, uptime: 97}, r = C.mining(a);
  near(C.mining({...a, price: r.breakPrice}).day, 0, 1e-9); near(C.mining({...a, kwh: r.breakPower}).day, 0, 1e-9); near(r.gross - r.pool - r.power, r.day, 1e-12);
});
test('payback counts falling income and says when it never comes', () => {
  const a = {ths: 234, watts: 3510, kwh: .03, fee: 0, price: 49000, difficulty: 1.34676e14, subsidy: 3.125, hardware: 500}, r = C.mining(a), month = r.day * 30.4375; near(r.payback, 500 / month, 1e-9);
  assert.ok(C.mining({...a, difficultyGrowth: 3}).payback > r.payback); assert.equal(C.mining({...a, kwh: .5}).payback, null);
});
test('the reward halves every 210,000 blocks', () => { assert.equal(C.SUBSIDY(839999), 6.25); assert.equal(C.SUBSIDY(840000), 3.125); assert.equal(C.nextHalving(981667), 1050000); });
test('funding becomes a yearly rate for any interval', () => { near(C.yearly(.0001, 8), 10.9575); near(C.yearly(.0000125, 1), 10.9575); assert.equal(C.yearly(NaN, 8), null); });
test('totals weigh funding by open interest', () => { const t = C.futuresTotals([{oi: 300, volume: 1, funding: 10}, {oi: 100, volume: 2, funding: -10}]); assert.equal(t.oi, 400); assert.equal(t.volume, 3); near(t.funding, 5); near(t.positive, 50); });

test('liquidation prices sit on the right side of the entry', () => { near(C.liquidationPrice(100, 10, 'long'), 90.5); near(C.liquidationPrice(100, 10, 'short'), 109.5); near(C.liquidationPrice(100, 50, 'long'), 98.5); });
test('the map never holds more than open interest and drops levels that were crossed', () => {
  const calm = Array.from({length: 24}, (_, i) => [i, 100.2, 99.8, 100, 10]), map = C.liquidationMap({candles: calm, oi: 1000, price: 100, step: 1}); near(map.long + map.short, 1000, 1e-6); near(map.long, map.short, 1e-6);
  assert.ok(map.buckets.every(b => b.side === 'long' ? b.from < 100 : b.to > 100)); near(C.sum(map.buckets.map(b => C.sum(Object.values(b.by)))), 1000, 1e-6);
  const crash = C.liquidationMap({candles: [...calm, [24, 100, 80, 95, 1e-9]], oi: 1000, price: 95, step: 1}); assert.ok(crash.long < 1e-6, 'a fall to 80 closed every long opened near 100'); assert.ok(crash.short > 0);
  assert.deepEqual(C.liquidationMap({candles: [], oi: 1, price: 1}).buckets, []);
});
test('risk grows with the size of the move', () => { const map = C.liquidationMap({candles: Array.from({length: 24}, (_, i) => [i, 101, 99, 100, 10]), oi: 1000, price: 100, step: .5}); assert.ok(C.atRisk(map, 100, -10) > C.atRisk(map, 100, -3)); assert.ok(C.atRisk(map, 100, -30) <= map.long + 1e-9); assert.ok(C.atRisk(map, 100, 10) <= map.short + 1e-9); });

test('cost basis splits coins at the price', () => {
  const rows = [[0, 100], [1000, 100], [2000, 200]], s = C.costSummary(rows, 1000, 2000); assert.equal(s.total, 400); near(s.profit, 50); near(s.median, 2000); assert.deepEqual(s.above, [2000, 200]); assert.deepEqual(s.below, [1000, 100]);
  near(C.costSummary(rows, 1000, 2500).profit, 75); near(C.costSummary(rows, 1000, 9000).profit, 100);
});
test('halving cycles start at one and do not run into the next', () => { const start = '2012-01-01', prices = Array.from({length: 5500}, (_, i) => 10 + i), c = C.cycles(start, prices); assert.equal(c.length, 4); assert.ok(c.every(x => x.values[0] === 1)); assert.equal(c[0].values.length, C.between(C.HALVINGS[0], C.HALVINGS[1])); assert.equal(c[3].top, c[3].values.length - 1); });
test('miners leaving: periods under the long average', () => { assert.deepEqual(C.ribbons([5, 1, 1, 1, 1, 5], [2, 2, 2, 2, 2, 2]), [[1, 4]]); assert.deepEqual(C.ribbons([5, 1, 5], [2, 2, 2]), []); });

test('the score uses only the past and stays between 0 and 100', () => {
  const n = 2000, wave = (a, b) => Array.from({length: n}, (_, i) => a + b * Math.sin(i / 90) + i * .01), s = {price: wave(100, 30), sthCost: wave(100, 10), realizedCap: wave(1000, 40), net: wave(0, 5), sthSopr: wave(1, .05), inProfit: wave(70, 20), active: wave(900, 100), volume: wave(500, 90)};
  const full = C.scoreAt(C.lensInputs(s), 1800), cut = C.scoreAt(C.lensInputs(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.slice(0, 1801)]))), 1800); near(full.score, cut.score, 1e-9); assert.ok(full.score >= 0 && full.score <= 100);
  near(full.score, C.sum(Object.values(full.lenses).map(l => l.score)) / 4); assert.deepEqual(Object.keys(full.lenses), Object.keys(C.LENSES)); for (const [k, l] of Object.entries(C.LENSES)) assert.deepEqual(Object.keys(full.lenses[k].parts), Object.keys(l.inputs));
  assert.equal(C.scoreAt(C.lensInputs({...s, active: s.active.map(() => null), volume: s.volume.map(() => null)}), 1800).score, null); assert.equal(C.band(null), 'Not available'); assert.equal(C.band(19), 'Defensive'); assert.equal(C.band(80), 'Strong');
});
test('downsampling keeps the ends and the peak', () => { const v = Array.from({length: 5000}, (_, i) => i === 2345 ? 999 : Math.sin(i / 50)), p = C.sample(v, 300); assert.equal(p[0], 0); assert.equal(p.at(-1), 4999); assert.ok(p.includes(2345)); assert.ok(p.length <= 300); assert.deepEqual(C.sample([1, null, 3], 10), [0, 2]); });

test('every measure is complete and unique', () => {
  assert.equal(new Set(M.LIST.map(x => x.id)).size, M.LIST.length); assert.equal(new Set(M.LIST.map(x => x.series)).size, M.LIST.length); for (const x of M.LIST) { assert.ok(M.GROUPS[x.group], x.id); assert.ok(x.text.length > 30 && x.read.length > 15, x.id); assert.match(x.series, /^[a-z0-9_]+$/); } assert.ok(M.HEAT.every(id => M.byId[id]));
});
