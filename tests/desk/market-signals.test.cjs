'use strict';
// The market signals pages: arithmetic, what the data job publishes, and page registration.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '../..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), S = require('../../assets/js/desk/signals-core.js'), {pages, url} = require('../../scripts/build-market-signals.cjs');
const near = (a, b, e = 1e-6) => assert(Math.abs(a - b) <= e, `${a} is not ${b}`), line = (n, f) => Array.from({length: n}, (_, i) => f(i)), bars = symbol => require(`../../assets/data/research/bars/${symbol}-D1.json`).bars;

test('averages and RSI match values worked out by hand', () => {
  assert.deepEqual(S.smaSeries([1, 2, 3, 4], 2), [null, 1.5, 2.5, 3.5]);
  const e = S.emaSeries([1, 2, 3, 4], 2); assert.equal(e[0], null); near(e[1], 1.5); near(e[2], 2.5); near(e[3], 3.5);
  // Two-period Wilder RSI on 10, 12, 11, 13: gains 1 and losses .5 → 66.67, then gains 1.5 and losses .25 → 85.71.
  const r = S.rsiSeries([10, 12, 11, 13], 2); near(r[2], 200 / 3, 1e-9); near(r[3], 100 * 1.5 / 1.75, 1e-9); assert.equal(S.rsiSeries(line(20, () => 5)).at(-1), 50);
});
test('a rating is +100 when every check rises, −100 when every check falls, and null without enough prices', () => {
  const up = S.rate(line(260, i => 100 * 1.004 ** i * (1 + i * i / 1e6))), down = S.rate(line(260, i => 400 * .996 ** i)); assert.equal(up.score, 100); assert.equal(up.band, 'strong-up'); assert.equal(up.votes.length, 14); assert.equal(up.stretch, 'high'); assert(down.score <= -75); assert.equal(down.band, 'strong-down');
  assert.equal(S.rate(line(20, () => 1)), null); assert.equal(S.rate([1, null, 3]), null); assert.equal(S.rate(line(40, i => 10 + i)).terms.long, null);
  assert.deepEqual(S.ticks(-0.3, 11.2), [0, 2.5, 5, 7.5, 10]); assert.deepEqual(S.ticks(6801, 7899), [7000, 7250, 7500, 7750]);
  assert.deepEqual([100, 60, 59, 20, 19, -19, -20, -59, -60].map(S.band), ['strong-up', 'strong-up', 'up', 'up', 'mixed', 'mixed', 'down', 'down', 'strong-down']);
});
test('groups count equally, so many averages cannot outvote momentum', () => { const r = S.rate(bars('EURUSD').slice(-300).map(b => b.close)), t = Object.values(r.terms); near(r.score, t.reduce((a, b) => a + b) / 4, 1e-9); });
test('a stock is rated from daily and weekly closes', () => { const d = line(23, i => 100 + i), w = line(53, i => 50 + i), r = S.rateStock(d, w); assert.equal(r.band, 'strong-up'); assert.equal(r.votes.filter(v => v.term === 'long').length, 3); assert.equal(S.rateStock(d.slice(0, 5), w), null); assert.equal(S.rateStock(null, w), null); });
test('evidence never looks ahead and covers each day once', () => {
  const c = bars('SPX500').map(b => b.close), a = S.evidence(c, 20), cut = c.length - 400, b = S.evidence(c.slice(0, cut), 20);
  assert.equal(Object.values(a.rows).reduce((s, r) => s + r.days, 0), a.base.days); assert.equal(a.base.days, c.length - 220);
  // Changing only the last twenty prices changes what followed, never which rating a day was given.
  const later = S.evidence(c.map((v, i) => i >= c.length - 20 ? v * 2 : v), 20); for (const k of Object.keys(a.rows)) assert.equal(later.rows[k].days, a.rows[k].days, k); assert(b.base.days < a.base.days); assert.equal(S.evidence(c.slice(0, 300)), null);
  const noise = (() => { let s = 7; return () => (s = s * 16807 % 2147483647) / 2147483647 - .5; })(); let x = 100; const flat = S.evidence(line(2600, () => x *= 1 + noise() * .02), 20); assert(Object.values(flat.rows).filter(r => r.clear).length <= 1, 'random prices should rarely look clear');
});

test('gamma matches Black-Scholes, calls add and puts subtract', () => {
  near(S.gamma(100, 100, .2, 365), .0198476, 1e-6);
  const one = {type: 'C', strike: 100, days: 30, iv: .2, gamma: .07, oi: 10}, x = S.exposure([one, {...one, type: 'P', strike: 95, oi: 4}], 100); near(x.total, .07 * 6 * 100 * 100 * 100 * .01, 1e-6); assert.equal(x.callWall, 100); assert.equal(x.putWall, 95); assert.equal(S.exposure([], 100), null); assert.equal(S.exposure([{...one, oi: null}], 100), null);
  const f = S.exposure([{type: 'C', strike: 105, days: 20, iv: .25, oi: 100}, {type: 'P', strike: 95, days: 20, iv: .25, oi: 100}], 100); assert(f.flip > 95 && f.flip < 105);
});
test('busy contracts need real volume above open interest', () => { const c = {type: 'C', strike: 1, last: 2}; const r = S.unusual([{...c, volume: 499, oi: 1}, {...c, volume: 600, oi: 600}, {...c, volume: 900, oi: 300}, {...c, volume: 900, oi: 0}, {...c, volume: 900, oi: null}]); assert.equal(r.length, 1); assert.equal(r[0].ratio, 3); assert.equal(r[0].premium, 180000); });
test('the data job publishes gamma from the whole chain', () => {
  const {summarizeOptions} = require('../../scripts/refresh-terminal-markets.cjs'); assert.equal(typeof summarizeOptions, 'function');
  const now = Date.parse('2026-12-01T15:00:00Z'), options = []; for (let k = 60; k <= 140; k++) for (const t of ['C', 'P']) options.push({option: `ABC261218${t}${String(k * 1000).padStart(8, '0')}`, bid: 1, ask: 1.2, last_trade_price: 1.1, iv: .3, gamma: .02, delta: t === 'C' ? .5 : -.5, open_interest: k === 110 && t === 'C' ? 9000 : 100, volume: k === 90 && t === 'P' ? 5000 : 10});
  const u = summarizeOptions('ABC', {timestamp: '2026-12-01 15:00:00', data: {current_price: 100, options}}, now); assert.equal(u.flow.basis, 'full'); assert.equal(u.flow.contracts, 162); assert.equal(u.flow.callWall, 110); assert.equal(u.flow.unusual.length, 1); assert.equal(u.flow.unusual[0].strike, 90); assert(u.flow.strikes.every(([k]) => k >= 88 && k <= 112)); assert(JSON.stringify(u.flow).length < 6000);
});

test('seasonality leaves the month in progress out and matches a direct sum', () => {
  const s = S.seasonality(bars('XAUUSD')), all = bars('XAUUSD'), end = k => all.filter(b => b.time.startsWith(k)).at(-1).close; near(s.cells.find(c => c.year === 2020 && c.month === 6).value, (end('2020-07') / end('2020-06') - 1) * 100, 1e-9);
  assert.equal(s.cells.filter(c => c.partial).length, 1); assert.equal(s.cells.at(-1).partial, true); for (const m of s.months) assert.equal(m.years, s.cells.filter(c => !c.partial && S.MONTHS[c.month] === m.name).length);
  assert.equal(s.days.length, 366); near(s.paths['2020'].at(-1), (end('2020-12') / end('2019-12') - 1) * 100, 1e-9); assert.equal(s.paths[s.current].at(-1), null); assert.equal(S.seasonality([]), null);
});
test('a ratio uses shared dates only', () => { const d = line(60, i => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)), a = d.map((x, i) => [x, 100 + i]), b = d.filter((_, i) => i % 2).map(x => [x, 50]), r = S.ratio(a, b); assert.equal(r.data.length, 30); assert.equal(r.now, 159 / 50); assert(r.percentile > 98); assert.equal(S.ratio(a, b.slice(0, 5)), null); assert.equal(S.ratio(a, d.map(x => [x, 60]), 1, 'spread').now, 99); });
test('zones do not overlap, hold every level once and sit on the right side of the price', () => {
  const c = bars('SPX500').slice(-250).map(b => b.close), L = S.levels(c, {price: c.at(-1), high52: Math.max(...c), low52: Math.min(...c), dayHigh: c.at(-1) * 1.004, dayLow: c.at(-1) * .996}); assert(L.above.every(z => z.price > L.price) && L.below.every(z => z.price <= L.price));
  const all = [...L.below].reverse().concat(L.above); for (let i = 1; i < all.length; i++) assert(all[i].low >= all[i - 1].high); for (const z of all) { assert(z.reach == null || z.reach >= 0 && z.reach <= 100); assert(z.high - z.low <= L.price * L.typical / 200 + 1e-6); }
  for (const side of [L.above, L.below]) for (let i = 1; i < side.length; i++) assert(side[i].reach <= side[i - 1].reach, 'a farther zone cannot be reached more often'); assert.equal(S.levels(c.slice(-10)), null);
});
test('currency strength sums to nothing and follows a single mover', () => {
  const d = line(40, i => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)), q = Object.fromEntries(['EURUSD=X', 'GBPUSD=X', 'AUDUSD=X', 'NZDUSD=X', 'JPY=X', 'CAD=X', 'CHF=X'].map(s => [s, {history: d.map((x, i) => [x, s === 'JPY=X' ? 100 + i : 1])}])), v = S.dollarValues(q), r = S.strength(v, 21); assert.equal(r.at(-1).currency, 'JPY');
  near(r.reduce((s, x) => s + Math.log(1 + x.value / 100), 0), 0, 1e-9); near(S.cross(v, 'USD', 'JPY', 21), (139 / 118 - 1) * 100, 1e-9); assert.equal(S.dollarValues({}), null); near(S.strengthPath(v, 21).JPY.at(-1)[1], r.at(-1).value, 1e-9);
});
test('sector changes are weighted by value and stablecoins stay in their own sector', () => {
  const c = (id, marketCap, change24h, ...categories) => ({id, symbol: id, name: id, price: 1, marketCap, change24h, volume: 1, categories}), r = S.sectors([c('a', 110, 10, 'defi'), c('b', 90, -10, 'defi'), c('c', 100, 0, 'defi'), c('usd', 1000, 0, 'defi', 'stable'), c('u2', 10, 0, 'stable'), c('u3', 10, 0, 'stable')]);
  const d = r.rows.find(x => x.id === 'defi'); assert.equal(d.coins, 3); near(d.change24h, 0, 1e-9); assert.equal(r.rows.find(x => x.id === 'stable').coins, 3); const w = S.whatIf({price: 2, marketCap: 200}, 1000, 3); assert.deepEqual([w.price, w.multiple, w.holding, w.value], [10, 5, 6, 30]); assert.equal(S.whatIf({price: 2, marketCap: 200}, 0), null);
  const t = S.treemap([5, 3, 2].map(value => ({value})), 200, 100); near(t.reduce((s, x) => s + x.w * x.h, 0), 20000, 1e-6); near(t[0].w * t[0].h, 10000, 1e-6);
});

test('a replay run never shows later bars, charges each fill and closes at the end', () => {
  const list = [10, 10, 11, 12, 9, 8, 8, 8].map((close, i) => ({time: '2026-01-0' + (i + 1), open: close, high: close, low: close, close})), r = S.replay(list, 1, 4, .01, 1000); assert.equal(r.visible(50).length, 2); assert.equal(r.open(1), true); near(r.value, 990); r.step(); near(r.value, 990 * 1.1); assert.equal(r.visible(50).at(-1).close, 11);
  r.open(-1); const base = 990 * 1.1 * .99; near(r.trades[0].result, (base / 1000 - 1) * 100); near(r.value, base * .99); r.step(); near(r.value, base * .99 * (1 - 1 / 11)); r.step(); r.step(); assert.equal(r.done, true); assert.equal(r.side, 0); assert.equal(r.trades.length, 2); assert.equal(r.step(), false); assert.equal(r.open(1), false);
  near(r.value, base * .99 * (1 + 3 / 11) * .99); const s = r.summary(); near(s.hold, -20); assert.equal(s.trades, 2); assert.equal(s.wins, 2 - (r.trades[0].result > 0 ? 0 : 1) - (r.trades[1].result > 0 ? 0 : 1)); assert(s.fall < 0); assert.equal(S.replay(list, 5, 4), null);
});
test('every page exists, is in both menus and the sitemap, and links only to pages that exist', () => {
  const {groups} = require('../../assets/js/public-sections.js'), menu = new Set(groups.flatMap(g => g.entries.map(e => e.path))), header = read('assets/js/terminal-header.js'), routes = new Set(Object.values(JSON.parse(read('assets/config/url-routes.json')))), sitemap = read('sitemap.xml'), index = JSON.parse(read('assets/resource-index.json'));
  assert.equal(pages.length, 9);
  for (const p of pages) { const u = url(p), html = read(p.file), main = html.match(/<main[\s\S]*<\/main>/)[0]; assert(menu.has(u), u); assert(header.includes(`'${u}'`), u); assert(sitemap.includes(`<loc>https://www.fynxfinanceworld.com${u}</loc>`), u); assert.equal(index.filter(e => e.url === u).length, 1); assert.equal((main.match(/<h1/g) || []).length, 1); assert(html.includes('/assets/css/market-signals.css') && html.includes('/assets/js/desk/' + p.scripts[2] + '.js')); assert(p.name.length <= 70, p.name); assert(p.description.length <= 190, p.key);
    for (const [, href] of main.matchAll(/href="(\/[^"#?]*)/g)) assert(routes.has(href) || routes.has(href + '/'), u + ' → ' + href); }
});
test('page code builds text safely and keeps typed values out of the address', () => { for (const f of ['ui', 'ratings', 'levels', 'options', 'seasonality', 'replay', 'ratios', 'strength', 'crypto']) { const s = read(`assets/js/desk/signals-${f}.js`); assert.doesNotMatch(s, /innerHTML|insertAdjacentHTML|document\.write|replaceState|pushState|eval\(/, f); } });
