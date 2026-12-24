'use strict';
/* Finance workspaces: formulas against published or independently derived answers, page registration and the data collector. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const F = require('../../assets/js/finance/core.js'), near = (a, b, d = 0.01, m) => assert.ok(typeof a === 'number' && Math.abs(a - b) <= d, m || `${a} is not within ${d} of ${b}`);
const root = path.resolve(__dirname, '../..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('project appraisal matches spreadsheet functions', () => {
  near(F.npv(10, [-10000, 3000, 4200, 6800]), 1307.29); near(F.irr([-70000, 12000, 15000, 18000, 21000, 26000])[0], 8.6631, 1e-3); near(F.mirr([-120000, 39000, 30000, 21000, 37000, 46000], 10, 12), 12.6094, 1e-3);
  const two = F.irr([-100, 230, -132]); assert.equal(two.length, 2); near(two[0], 10, 1e-6); near(two[1], 20, 1e-6); assert.deepEqual(F.irr([100, 200]), []);
  near(F.payback([-100, 50, 50, 50]), 2); near(F.payback([-100, 40, 40, 40]), 2.5); assert.equal(F.payback([-100, 10]), null);
  const a = F.appraise([-1000, 600, 600], 10); near(a.index, (600 / 1.1 + 600 / 1.21) / 1000, 1e-9); near(a.annual * (1 / 1.1 + 1 / 1.21), a.npv, 1e-9); near(F.appraise([-100, 60, 60], 0).annual, 10, 1e-9);
});
test('cost of capital and leverage', () => {
  near(F.capm(4, 1.2, 5), 10, 1e-9); const w = F.wacc({equity: 600, debt: 400, costEquity: 12, costDebt: 6, tax: 25}); near(w.wacc, 9, 1e-9); near(F.relever(F.unlever(1.3, 40, 60, 21), 40, 60, 21), 1.3, 1e-12);
  const c = F.waccCurve([{share: 0, cost: 5}, {share: 50, cost: 5}], {assetBeta: 1, free: 5, premium: 5, tax: 0}); near(c[0].wacc, 10, 1e-9); near(c[1].wacc, 10, 1e-9, 'without tax and with riskless debt, the mix does not matter');
  const l = F.leverage({units: 1000, price: 10, variable: 6, fixed: 2000, interest: 500, tax: 20, shares: 100}); near(l.operating, 2, 1e-9); near(l.total, 4000 / 1500, 1e-9); near(l.breakeven, 625, 1e-9); near((l.at(1010).ebit / l.ebit - 1) * 100, 2, 1e-9);
  const f = F.financing({ebit: 100, interest: 10, shares: 10, tax: 20, raise: 100, rate: 10, price: 20}); const [d, e] = f.at(f.equal); near(d, e, 1e-9);
  const r = F.waterfall(100, [{amount: 60, rank: 1}, {amount: 60, rank: 2}, {amount: 20, rank: 2}, {amount: 5, rank: 3}]); assert.deepEqual(r.rows.map(x => x.paid), [60, 30, 10, 0]); assert.equal(r.left, 0); assert.equal(F.waterfall(200, [{amount: 60, rank: 1}]).left, 140);
});
test('working capital', () => {
  const c = F.cycle({revenue: 3650, costs: 1825, receivable: 300, inventory: 100, payable: 50}); near(c.days, 30 + 20 - 10, 1e-9); const f = F.freed(c, {dso: 20, dio: 20, dpo: 10}, {revenue: 3650, costs: 1825}); near(f.receivable, 100, 1e-9);
  const o = F.orderSize({demand: 1000, order: 10, holding: 0.5, lead: 36.5, safety: 0}); near(o.quantity, 200, 1e-9); near(o.reorder, 100, 1e-9); assert.ok(o.at(190) > o.cost && o.at(210) > o.cost);
  near(F.discountCost(2, 10, 30), 44.59, 0.01); assert.deepEqual(F.aging([{late: -5, amount: 1}, {late: 0, amount: 2}, {late: 1, amount: 4}, {late: 61, amount: 8}, {late: 400, amount: 16}]).map(b => b.amount), [3, 4, 0, 8, 16]);
});
test('company value', () => {
  const v = {revenue: 100, growth: 3, terminal: 3, margin: 20, tax: 25, reinvest: 0, wacc: 10, years: 7, debt: 20, cash: 5, shares: 10}, r = F.dcf(v); near(r.firm, 100 * 1.03 * .15 / .07, 1e-9, 'constant growth equals the one-line formula'); near(r.share, (r.firm - 15) / 10, 1e-9);
  assert.ok(F.dcf({...v, terminal: 10}).error); near(F.impliedGrowth({...v, reinvest: 30}, F.dcf({...v, reinvest: 30, growth: 12}).share), 12, 1e-6);
  const m = F.multiples([{sales: 1, ebitda: 8, earnings: 10}, {sales: 3, ebitda: 0, earnings: 20}, {sales: 100, ebitda: 10, earnings: 0}], {sales: 50, ebitda: 10, earnings: -5, debt: 10, cash: 0, shares: 10}); near(m[0][2], 14, 1e-9); near(m[1][2], 8, 1e-9); assert.equal(m[2][2], null);
  near(F.gordon(2, 4, 9), 41.6, 1e-9); assert.equal(F.gordon(2, 9, 9), null); const b = F.buyback({earnings: 100, shares: 100, price: 20, spend: 200, premium: 0, funding: 0, rate: 0, tax: 0}); near(b.after, 100 / 90, 1e-9); near(F.buyback({earnings: 100, shares: 100, price: 20, spend: 200, premium: 0, rate: 5, tax: 0}).change, 0, 1e-9, 'an earnings yield equal to the after-tax cost changes nothing');
});
test('deals', () => {
  const m = {aEarnings: 100, aShares: 100, aPrice: 20, tEarnings: 20, tShares: 10, tPrice: 40, premium: 0, stock: 100, rate: 0, synergies: 0, fees: 0, tax: 25}; near(F.merger(m).change, 0, 1e-9, 'equal price to earnings paid in shares changes nothing'); const n = F.merger({...m, premium: 50}); near(F.merger({...m, premium: 50, synergies: n.needed}).change, 0, 1e-9);
  const l = F.lbo({ebitda: 50, entry: 9, debt: 5, rate: 9, growth: 6, capex: 20, tax: 21, years: 5, exit: 9, fees: 2}); near(Object.values(l.parts).reduce((a, b) => a + b), l.out - l.equity, 1e-9); near(l.equity * Math.pow(1 + l.irr / 100, 5), l.out, 1e-6); near(F.lbo({ebitda: 10, entry: 10, debt: 0, rate: 0, growth: 0, capex: 100, tax: 0, years: 3, exit: 10, fees: 0}).irr, 0, 1e-9); assert.ok(F.lbo({ebitda: 10, entry: 5, debt: 6, rate: 5, growth: 0, capex: 0, tax: 0, years: 3, exit: 5, fees: 0}).error);
});
test('startup rounds: shares add up, terms hold, sale proceeds are fully paid out', () => {
  const r = F.round({holders: [{name: 'F', shares: 8e6}], safes: [{name: 'S', amount: 1e6, cap: 1e7, discount: 0}], pre: 15e6, invest: 5e6, pool: 10}); near(r.rows.reduce((s, x) => s + x.now, 0), 100, 1e-8); near(r.rows[2].now, 25, 1e-9); near(r.rows[3].now, 10, 1e-9); near(r.rows[1].now, 6.5, 1e-6, '10% before the round, diluted by 35%');
  const d = F.round({holders: [{name: 'F', shares: 1e6}], safes: [{name: 'S', amount: 1e6, cap: 0, discount: 20}], pre: 9e6, invest: 1e6, pool: 0}); near(d.rows[1].value, 1.25e6, 1); assert.ok(F.round({holders: [], safes: [], pre: 1, invest: 1, pool: 0}).error); assert.ok(F.round({holders: [{shares: 1}], safes: [], pre: 1, invest: 1, pool: 60}).error);
  for (const v of [5e5, 4e6, 6e6, 2e7, 1e8]) { const p = F.exit(r.rows, v); near(p.reduce((s, x) => s + x.gets, 0), v, 1e-3); for (const x of p) if (x.put && v > 6e6) assert.ok(x.gets >= Math.min(x.put, x.shares / r.total * v) - 1e-6); } near(F.exit(r.rows, 3e6)[0].gets, 0); near(F.exit(r.rows, 1e8)[2].gets, 25e6, 1);
});
test('cash forecast and hedging', () => {
  const f = F.forecast({cash: 100, months: 6}, [{type: 'in', amount: 10, every: 'month', growth: 10, start: 1}, {type: 'out', amount: 60, every: 'quarter', growth: 0, start: 2}, {type: 'out', amount: 50, every: 'once', growth: 9, start: 3}]); assert.deepEqual(f.rows.map(r => Math.round(r.out)), [0, 60, 50, 0, 60, 0]); near(f.rows[2].into, 12.1, 1e-9); near(f.low.balance, Math.min(...f.rows.map(r => r.balance))); assert.equal(f.out, 5);
  const h = F.hedge({amount: 100, spot: 1, forward: 1.02, ratio: 100, receive: true}); near(h.at(.5), 102); near(h.at(2), 102); near(F.hedge({amount: 100, spot: 1, forward: 1, ratio: 50, receive: false}).at(2), -150);
});
test('bonds match Excel PRICE, YIELD and DURATION examples', () => {
  const b = {settle: '2008-02-15', maturity: '2017-11-15', coupon: 5.75, frequency: 2}; near(F.bondPrice(b, 6.5).clean, 94.63436, 1e-4); near(F.bondYield({...b, maturity: '2016-11-15'}, 95.04287), 6.5, 1e-5);
  const d = {settle: '2018-07-01', maturity: '2048-01-01', coupon: 8, frequency: 2}, r = F.bondRisk(d, 9); near(r.macaulay, 10.919145, 1e-5); near(r.modified, 10.448943, 1e-5); const h = .01, p = y => F.bondPrice(d, y).dirty; near((p(9 - h) - p(9 + h)) / (2 * h / 100) / p(9), r.modified, 1e-5); near((p(9 + h) + p(9 - h) - 2 * p(9)) / (h / 100) ** 2 / p(9), r.convexity, 1e-2);
  near(F.bondPrice({settle: '2026-01-01', maturity: '2036-01-01', coupon: 0, frequency: 0}, 5).clean, 100 / 1.05 ** 10, 1e-9); near(F.bondPrice({settle: '2026-01-31', maturity: '2027-01-31', coupon: 5, frequency: 1}, 5).clean, 100, 1e-9); near(F.bondPrice({settle: '2026-04-15', maturity: '2030-10-15', coupon: 6, frequency: 2}, 6).clean, 100, 1e-9);
});
test('options: textbook values, parity, Greeks and simulation', () => {
  near(F.cdf(1.96), .9750021048517795, 1e-13); near(F.cdf(-8), 6.22096057427178e-16, 1e-27); const o = {spot: 42, strike: 40, years: .5, rate: 10, vol: 20}, c = F.blackScholes({...o, type: 'call'}), p = F.blackScholes({...o, type: 'put'}); near(c.price, 4.7594, 1e-4); near(p.price, .8086, 1e-4); near(c.price - p.price, 42 - 40 * Math.exp(-.05), 1e-10);
  for (const type of ['call', 'put']) { const q = {spot: 100, strike: 95, years: .7, rate: 3, yield: 2, vol: 30, type}, g = F.blackScholes(q), v = x => F.blackScholes({...q, ...x}).price, h = 1e-3; near(g.delta, (v({spot: 100 + h}) - v({spot: 100 - h})) / 2 / h, 1e-6); near(g.gamma, (v({spot: 100.01}) + v({spot: 99.99}) - 2 * v({})) / 1e-4, 1e-4); near(g.vega, (v({vol: 30 + h}) - v({vol: 30 - h})) / 2 / h, 1e-6); near(g.rho, (v({rate: 3 + h}) - v({rate: 3 - h})) / 2 / h, 1e-6); near(g.theta, (v({years: .7 - 1e-5}) - v({years: .7 + 1e-5})) / 2e-5 / 365, 1e-6); near(F.impliedVol(q, g.price), 30, 1e-8); near(F.binomial(q, 1500, false), g.price, .01); }
  near(F.binomial({spot: 50, strike: 50, years: 5 / 12, rate: 10, vol: 40, type: 'put'}, 1000), 4.283, .003); const m = F.monteCarlo({...o, type: 'call'}); assert.ok(Math.abs(m.price - c.price) < m.margin * 2); assert.equal(m.price, F.monteCarlo({...o, type: 'call'}).price); assert.ok(F.monteCarlo({...o, type: 'call'}, {kind: 'barrier', barrier: 45}).price < m.price); assert.ok(F.monteCarlo({...o, type: 'call'}, {kind: 'asian'}).price < m.price);
});
test('forwards, swaps and credit', () => {
  near(F.forward({spot: 40, rate: 5, income: 0, storage: 0, years: .25}), 40.503, 1e-3); near(F.currencyForward({spot: 1.1, home: 4, abroad: 4, days: 180}), 1.1, 1e-12); const flat = F.curve([5, 5, 5]); near(flat[2], 1.05 ** -3, 1e-12); const par = [4, 4.5, 5]; near(F.swap({notional: 1e6, fixed: 5, years: 3, receive: true}, par).value, 0, 1e-6); assert.ok(F.swap({notional: 1e6, fixed: 6, years: 3, receive: true}, par).value > 0); near(F.fra({notional: 1, contract: 0, short: 4, long: 4, shortDays: 90, longDays: 180}).forward, 4 / 1.01, 1e-9);
  near(F.black76({forward: 5, strike: 5, years: 1, vol: 20, type: 'call'}), F.black76({forward: 5, strike: 5, years: 1, vol: 20, type: 'put'}), 1e-12); near(F.creditSwap({notional: 1e6, spread: 120, recovery: 40, years: 5}).chance, (1 - Math.exp(-.1)) * 100, 1e-9);
});
test('performance and risk', () => {
  const p = F.performance([.1, -.5, .2, .5], {periods: 1}); near(p.total, (1.1 * .5 * 1.2 * 1.5 - 1) * 100, 1e-9); near(p.worst, -50, 1e-9); assert.deepEqual([p.from, p.to], [1, 2]); const market = [.01, -.02, .03, .005, -.01, .02], twice = market.map(x => 2 * x), q = F.performance(twice, {periods: 252, market}); near(q.beta, 2, 1e-12); near(q.correlation, 1, 1e-12); near(q.alpha, 0, 1e-9);
  near(F.performance([.02, 0, .02, 0], {periods: 12}).sharpe, .01 / Math.sqrt(4 / 3 * .0001) * Math.sqrt(12), 1e-9); const r = [Array.from({length: 50}, (_, i) => Math.sin(i) / 100), Array.from({length: 50}, (_, i) => Math.cos(i * 1.7) / 50)]; near(F.riskShare(r, [.6, .4]).reduce((a, b) => a + b), 100, 1e-9); assert.deepEqual(F.align([[{date: 'a', close: 1}, {date: 'b', close: 2}, {date: 'c', close: 4}], [{date: 'a', close: 1}, {date: 'c', close: 3}]]), {dates: ['c'], returns: [[3], [2]]});
});
test('payments, crypto, Islamic finance, public debt and retirement', () => {
  near(F.poolLoss(2), -5.719, 1e-3); near(F.effective(12, 12), 12.6825, 1e-4); const t = F.transfer({amount: 100, fee: 5, percent: 0, rate: 9.5, market: 10}); near(t.got, 902.5); near(t.cost, 9.75); near(t.fees + t.markup, 9.75, 1e-9);
  near(F.flatLoan({amount: 1200, rate: 0, months: 12}).real, 0, 1e-6); near(F.flatLoan({amount: 1000, rate: 12, months: 12}).real, 21.46, .01); const d = F.debtPath({debt: 100, interest: 5, growth: 5, balance: -3, years: 2}); assert.deepEqual(d.path.map(Math.round), [100, 103, 106]); const s = F.debtPath({debt: 90, interest: 6, growth: 4, balance: 0, years: 1}).steady; near(F.debtPath({debt: 90, interest: 6, growth: 4, balance: s, years: 5}).path[5], 90, 1e-9);
  assert.deepEqual(F.planLimit(2027, 40), {plan: 25500, ira: 7500}); assert.deepEqual(F.planLimit(2027, 50), {plan: 34000, ira: 8600}); assert.deepEqual(F.planLimit(2027, 61), {plan: 37250, ira: 8600}); assert.deepEqual(F.planLimit(2026, 64), {plan: 32500, ira: 8600}); near(F.match(100000, 4, [[3, 100], [2, 50]]), 3500); near(F.match(100000, 10, [[3, 100], [2, 50]]), 4000);
  near(F.annuityValue(1000, 6, 120), 90073.45); near(F.annuityRate(90073.45, 1000, 120), 6, 1e-5); assert.equal(F.annuityRate(1e6, 1, 12), 0); near(F.utilization([{balance: 300, limit: 1000}, {balance: 100, limit: 0}]).all, 30);
});

const {pages, groups, url} = require('../../scripts/build-money-pages.cjs'), topics = require('../../content/topic-products.cjs'), sets = require('../../content/country-data.cjs');
test('every page has its script, section links lead to real sections, and menus list every page', () => {
  const code = Object.fromEntries(['personal', 'corporate', 'markets', 'economy', 'specialist', 'planning'].map(a => [a, read(`assets/js/finance/${a}.js`) + (a === 'economy' ? read('assets/js/finance/official.js') : '')])), dirs = read('scripts/package-static.cjs') + read('scripts/public-site-files.cjs'); for (const d of ['corporate-finance', 'public-finance', 'financial-system']) assert.equal(dirs.split(`'${d}'`).length, 3);
  for (const g of groups) for (const p of g.pages) { const html = read(p.file); assert.equal((html.match(/id="desk-nav"[\s\S]*?<\/nav>/)[0].match(/<a /g) || []).length, g.pages.length); if (p.app) { assert.ok(new RegExp(`pages(\\.${p.run}|\\['${p.run}'\\]) = `).test(code[p.app]), p.run); assert.ok(html.includes(`finance/${p.app}.js`)); } }
  for (const l of topics.live) { const [u, hash] = l.url.split('#'), p = pages.find(x => url(x) === u); if (hash && p) assert.ok([`key: '${hash}'`, `block('${hash}'`, `id: '${hash}'`].some(t => code[p.app].includes(t)), l.url); }
});
test('country pages use only openly licensed series, and the directory is complete', () => {
  const open = new Set(JSON.parse(read('assets/config/market-wdi.json')).indicators); for (const s of Object.values(sets)) { assert.ok(s.series[s.pick]); for (const c of [...Object.keys(s.series), ...(s.parts || []).flatMap(p => Object.keys(p[1]))]) assert.ok(open.has(c), c); }
  const html = read('financial-system.html'), list = require('../../content/institutions.cjs'); assert.equal((html.match(/data-place=/g) || []).length, Object.keys(list).length); for (const [, , site] of Object.values(list)) assert.match(site, /^https?:\/\/[^ ]+$/);
});
test('data collector: keeps good data, refuses short files, thins old points', async () => {
  const {collect, thin, SERIES} = require('../../scripts/refresh-finance-data.cjs'), now = Date.parse('2026-12-24T00:00:00Z'), line = (d, v) => `${d},${v}`, days = Array.from({length: 60}, (_, i) => new Date(now - (60 - i) * 864e5).toISOString().slice(0, 10)), csv = id => `observation_date,${id}\n` + days.map((d, i) => line(d, i)).join('\n'), idOf = u => new URL(u).searchParams.get('id'), quiet = {sleep: async () => {}, now};
  const warn = console.warn; console.warn = () => {}; try {
    const ok = await collect(null, {...quiet, request: async u => new Response(csv(idOf(u)))}); assert.equal(Object.keys(ok.series).length, Object.keys(SERIES).length); assert.equal(ok.series.M2SL.points.length, 60);
    const next = await collect(ok, {...quiet, request: async u => idOf(u) === 'M2SL' ? new Response('oops', {status: 500}) : idOf(u) === 'WALCL' ? new Response('observation_date,WALCL\n' + days.slice(0, 5).map(d => line(d, 1)).join('\n')) : new Response(csv(idOf(u)))}); assert.ok(next.series.M2SL.stale && next.series.WALCL.stale); assert.equal(next.series.WALCL.points.length, 60);
    await assert.rejects(collect(ok, {...quiet, request: async () => { throw Error('down'); }}), /Nothing was published/);
  } finally { console.warn = warn; }
  const {world} = require('../../scripts/refresh-finance-data.cjs'), names = Array.from({length: 200}, (_, i) => 'A' + String.fromCharCode(65 + (i / 26 | 0)) + String.fromCharCode(65 + i % 26)), reply = u => u.includes('country?') ? [{pages: 1}, names.map(id => ({id, name: id, region: {id: 'X'}}))] : [{pages: 1, lastupdated: '2026-12-01'}, names.flatMap(c => [2023, 2024].map(y => ({countryiso3code: c, date: String(y), value: y === 2024 && c === 'AAA' ? null : 1.23456789})))], good = await world(null, {...quiet, request: async u => new Response(JSON.stringify(reply(u)))}), s = good['public-finance'].series['GC.TAX.TOTL.GD.ZS'];
  assert.deepEqual(Object.keys(good).sort(), Object.keys(sets).sort()); assert.equal(s.values.AAA[2023 - 1980], 1.2346); assert.equal(s.values.AAA[2024 - 1980], null); assert.equal(s.values.AAB.length, 47);
  console.warn = () => {}; const kept = await world(good, {...quiet, request: async u => u.includes('GC.TAX.TOTL') ? new Response('{}') : new Response(JSON.stringify(reply(u)))}); console.warn = warn; assert.ok(kept['public-finance'].series['GC.TAX.TOTL.GD.ZS'].stale);
  assert.deepEqual(thin([['2010-01-05', 1], ['2010-01-29', 2], ['2010-02-10', 3], ['2026-12-01', 4], ['2026-12-02', 5]], now).map(p => p[1]), [2, 3, 4, 5]);
});
test('finance pages never write record text as markup', () => { for (const f of ['workspace', 'personal', 'corporate', 'markets', 'economy', 'specialist', 'planning', 'official', 'more']) assert.doesNotMatch(read(`assets/js/finance/${f}.js`), /innerHTML|insertAdjacentHTML|outerHTML|document\.write|eval\(/); });
