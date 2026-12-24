/* Terminal FLOOR desk: study maths, trade figures and the trade publisher, and how the desk registers. No network. */
'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), P = require('../assets/js/terminal/pro-math.js'), W = require('./refresh-trade-flows.cjs'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`), bars = c => c.map(x => ({o: x, h: x + 1, l: x - 1, c: x}));

test('RSI follows Wilder’s smoothing', () => {
  // The worked example published with the indicator: first readings 70.46, 66.25, 66.48.
  const c = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.10, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28, 46.00, 46.03], r = P.rsi(c);
  assert.equal(r[13], null); near(r[14], 70.46, .1); near(r[15], 66.25, .1); near(r[16], 66.48, .1);
  assert.deepEqual(P.rsi([1, 2]), [null, null]); assert.equal(P.rsi(Array(20).fill(5)).at(-1), 50); assert.equal(P.rsi(Array.from({length: 20}, (_, i) => i)).at(-1), 100);
});
test('Fibonacci levels, window figures and channel', () => {
  const f = P.fibonacci(3669.5, 4395.3); near(f[2].price, 3946.76, .01); near(f[3].price, 4032.4, .01); near(f[4].price, 4118.04, .01);
  const down = bars([...Array.from({length: 10}, (_, i) => 100 + i), ...Array.from({length: 30}, (_, i) => 109 - i)]), s = P.stats(down), h = P.channel(down);
  assert.equal(s.hi, 9); near(s.high, 110); near(h.slope, -1, .01); assert.equal(h.from, 9); for (let i = h.from; i < down.length; i++) assert.ok(down[i].h <= h.at(i) + h.up + 1e-9 && down[i].l >= h.at(i) + h.dn - 1e-9, 'every bar is inside');
  assert.equal(P.channel(bars([1, 2, 3])), null);
});
test('axis steps, label spacing and exchange clocks', () => {
  assert.deepEqual(P.steps(-1.1, 1.1, 4), [-1, 0, 1]); const y = P.spread([10, 11, 12, 99], 16, 8, 100); assert.deepEqual(y.map(Math.round), [10, 26, 42, 99]); const z = P.spread([98, 99], 16, 8, 100); near(z[1] - z[0], 16); assert.ok(z[1] <= 100);
  assert.equal(new Date(P.zoned('2026-12-23T09:30', 'America/New_York')).toISOString(), '2026-12-23T14:30:00.000Z'); assert.equal(new Date(P.zoned('2026-07-01T09:30', 'America/New_York')).toISOString(), '2026-07-01T13:30:00.000Z');
});
const names = {842: {iso: 'USA', name: 'United States'}, 156: {iso: 'CHN', name: 'China'}, 484: {iso: 'MEX', name: 'Mexico'}};
test('trade: products are added up by pair, and each side sees the same flow', () => {
  const d = W.build({release: '202601', years: [2023, 2024], names, sums: {2023: new Map([['842,156', 5e6]]), 2024: new Map([['842,156', 6e6], ['156,842', 9e6], ['842,484', 500], ['484,842', 7e6], ['842,842', 1e9]])}});
  assert.equal(d.flows.length, 3, 'a pair under $1M is left out'); near(d.countries[842].totals[1][0], 6000.5); near(d.countries[842].totals[1][1], 16000);
  const us = P.partners(d, 842, 2024); assert.deepEqual(us.map(r => [r.name, r.exp, r.imp, r.bal]), [['China', 6000, 9000, -3000], ['Mexico', 0, 7000, -7000]]);
  assert.deepEqual(P.partners(d, 842, 2024, 'deficit').map(r => r.name), ['Mexico', 'China']); assert.deepEqual(P.partners(d, 156, 2024, 'surplus').map(r => [r.name, r.bal]), [['United States', 3000]]); assert.deepEqual(P.partners(d, 842, 1999), []);
  assert.throws(() => W.check(d), /Rejected/, 'a thin file never replaces a good one');
});
test('trade: the newest release and quoted country names are read', () => {
  assert.equal(W.latestRelease('href="https://www.cepii.fr/DATA_DOWNLOAD/baci/data/BACI_HS17_V202601.zip" x /baci/data/BACI_HS17_V202501.zip'), '202601'); assert.equal(W.latestRelease('nothing'), null);
  const c = W.countries('country_code,country_name,country_iso2,country_iso3\r\n842,USA,US,USA\r\n999,"Name, with comma",XX,XXX\r\n'); assert.equal(c[842].name, 'United States'); assert.equal(c[999].name, 'Name, with comma'); assert.throws(() => W.countries('a,b\n1,2'), /Unexpected/);
});
test('terminal.html loads the desk in order, and its timer stops with it', () => {
  const h = read('terminal.html'), at = n => h.indexOf(`/assets/js/terminal/${n}.js`), s = read('assets/js/terminal/pro-charts.js'); assert.ok(at('pro-math') > at('markets-dash') && at('pro-charts') > at('pro-math') && at('app') > at('pro-charts')); assert.ok(h.includes('/assets/css/terminal-floor.css'));
  assert.equal(s.match(/setInterval\(/g).length, 1); assert.ok(s.includes('clearInterval(timer)')); assert.match(s, /CEPII-BACI/, 'the trade licence asks for credit');
});
