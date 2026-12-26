'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), C = require('../../assets/js/desk/investing-core.js'), J = require('../../scripts/refresh-investing.cjs');
const near = (a, b, e = .01) => assert.ok(Math.abs(a - b) <= e, `${a} is not close to ${b}`);
// One simple company: price $50, 100 million shares, $5 billion. Amounts in thousands of dollars.
const FACTS = {cik: 1, year: 2025, revenue: [4e6, 3.6e6, 3.2e6, 2.9e6, 2.6e6, 2.4e6], netIncome: [4e5, 3.5e5, 3e5, 2.6e5, 2.2e5, 2e5], operating: [5.5e5, 5e5], gross: [2e6, 1.7e6], cashFlow: [5e5], capex: [1e5], dividends: [1e5], buybacks: [2e5], assets: [3e6, 2.9e6], current: [1.2e6, 1.1e6], currentDebts: [5e5, 5e5], liabilities: [1.2e6], equity: [1.8e6, 1.7e6], retained: [1.5e6], debt: [3e5, 3.5e5], cash: [2e5], plant: [8e5], shares: [1e5, 1.02e5]};
const row = (s, price = 50, cap = 5e9, sector = 'Industrials') => [s, s + ' Inc', price, 1, 1e6, cap, sector, 'Tools', 'United States', null, []];
const one = C.company(row('AAA'), FACTS, [2025, 1, .9, .8, .7]);

test('ratios of one company match a hand calculation', () => {
  assert.equal(one.usable, true); near(one.pe, 12.5); near(one.eps, 4); near(one.book, 18); near(one.pb, 5 / 1.8); near(one.fcf, 4e8, 1); near(one.fcfYield, 8); near(one.currentRatio, 2.4); near(one.roe, 400 / 1800 * 100); near(one.yield, 2); near(one.payout, 25); near(one.returned, 6);
  near(one.ev, 5.1e9, 1); near(one.earningsYield, 550 / 5100 * 100); near(one.roc, 550 / (700 - 200 + 800) * 100);
  near(one.profit5.rate, (Math.pow(2, 1 / 5) - 1) * 100); assert.equal(one.profit5.years, 5); near(one.z, 1.2 * 700 / 3000 + 1.4 * .5 + 3.3 * 550 / 3000 + .6 * 5000 / 1200 + 4 / 3); assert.equal(one.pio.score, 9); assert.equal(one.pio.known, 9);
});
test('a missing figure is never treated as zero and never passes a test', () => {
  const c = C.extend(C.company(row('BBB'), {cik: 2, revenue: [1e6], shares: [1e5]})); assert.equal(c.pe, null); assert.equal(c.fcf, null); assert.equal(c.z, null); for (const i of C.IDEAS) if (i.test) assert.ok(!i.test(c), i.id);
  assert.equal(C.company(row('CCC'), null).usable, false);
});
test('share splits after the report are accepted, other mismatches are not', () => {
  const at = shares => C.company(row('AAA'), {...FACTS, shares: [shares]});
  assert.equal(at(1e4).usable, true, '10 for 1'); near(at(1e4).eps, 4); assert.equal(at(2e5).usable, true, 'two shares in one unit'); assert.equal(at(7.2e4).usable, true, 'within normal drift'); assert.equal(at(1.3e4).usable, false); assert.equal(at(1).usable, false);
});
test('a bank whose sales tag covers only part of its income has no margin', () => assert.equal(C.company(row('BNK', 50, 5e9, 'Finance'), {...FACTS, revenue: [3e5]}).margin, null));
test('debt under a non-standard label falls back to everything owed beyond a year', () => { const c = C.company(row('AAA'), {...FACTS, debt: undefined}); assert.equal(c.guess, true); near(c.owed, 7e8, 1); assert.equal(c.debt, null); });
test('extreme ratios are marked', () => { assert.equal(one.odd, false); assert.equal(C.company(row('AAA', 10, 1e9), FACTS).odd, true); });

test('dividend streaks: rises, holds, cuts, and splits only with proof', () => {
  assert.deepEqual([C.streak([1, .9, .8, .8, .7]).raised, C.streak([1, .9, .8, .8, .7]).kept], [2, 4]); assert.equal(C.streak([1, .9, .8]).capped, true); assert.equal(C.streak([.5, 1, .9]).raised, 0); assert.equal(C.streak([.5, .5, 1.1, 1]).rate, null, 'no growth rate across a cut');
  const m = v => new Map(v === null ? [] : [[1, v]]), none = Array.from({length: 4}, () => m(null)), d = [m(1.1), m(1), m(3.8), m(3.6)];
  assert.deepEqual(J.dividendLine(1, d, none, [m(400), m(400), m(100), m(100)]).list, [1.1, 1, .95, .9], 'four for one'); assert.deepEqual(J.dividendLine(1, d, none, [m(100), m(100), m(100), m(100)]).list, [1.1, 1, 3.8, 3.6], 'same share count: a real cut');
});
test('income plan', () => {
  const base = {amount: 10000, monthly: 0, yield: 4, growth: 0, price: 0, tax: 0, years: 3, reinvest: true}, r = C.income(base); near(r.total, 10000 * 1.04 ** 3, .01); near(r.first.income, 400); near(C.income({...base, reinvest: false}).total, 11200); near(C.income({...base, tax: 50}).total, 10000 * 1.02 ** 3); assert.match(C.income({...base, yield: NaN}).error, /Dividend yield/); assert.match(C.income({...base, years: 2.5}).error, /whole/);
});

test('cash value and the growth the price assumes agree with each other', () => {
  near(C.cashValue({cash: 100, growth: 3, discount: 10, forever: 3}), 100 * 1.03 / .07, .001); assert.equal(C.cashValue({cash: 1, growth: 1, discount: 2, forever: 2}), null);
  const a = {cash: 100, discount: 9, forever: 2.5}; near(C.impliedGrowth(a, C.cashValue({...a, growth: 12.3})), 12.3, 1e-6); assert.equal(C.impliedGrowth(a, 1e9), null);
  const r = C.fairValue(one, {growth: 5, discount: 9, forever: 2.5, tax: 21, bond: 5}, {pe: 15, count: 9, label: 'tools'}), v = Object.fromEntries(r.methods.map(m => [m.id, m.value])); near(v.graham, Math.sqrt(22.5 * 4 * 18)); near(v.peers, 60); near(v.today, (550e6 * .79 / .09 - 1e8) / 1e8); near(v.growth, 4 * (one.profit5.rate + 2)); assert.equal(r.used, 3); assert.equal(r.mid, C.median([v.cash, v.peers, v.growth]));
  assert.match(C.fairValue(one, {growth: 5, discount: 4, forever: 4.5, tax: 21, bond: 5}).error, /higher/); assert.equal(C.checks(one, 20).flatMap(g => g.tests).length, 20);
});
test('every idea has a rule, columns that exist and a stable order', () => {
  assert.equal(C.IDEAS.length, 14); assert.equal(new Set(C.IDEAS.map(i => i.id)).size, 14); for (const i of C.IDEAS) { assert.ok(i.rule.length > 60); for (const k of i.cols) assert.ok(C.COL[k], k); assert.ok(i.pick || i.test); }
  const list = [one, C.company(row('DDD', 100, 1e10), {...FACTS, cik: 3}), C.company(row('EEE', 25, 2.5e9), {...FACTS, cik: 4, shares: [1e5]})].map(c => C.extend(c)); assert.deepEqual(C.idea('good-cheap', list).map(c => c.symbol), ['EEE', 'AAA', 'DDD']);
});

test('holdings are read from plain text and unreadable lines are reported', () => {
  const p = C.parseHoldings('aapl 20\nBRK-B, 3\nVOO $5,000\nAAPL 5\nnonsense\nKO 0'); assert.deepEqual(p.rows, [{symbol: 'AAPL', amount: 25, dollars: false}, {symbol: 'BRK.B', amount: 3, dollars: false}, {symbol: 'VOO', amount: 5000, dollars: true}]); assert.deepEqual(p.bad, ['nonsense', 'KO 0']);
});
test('portfolio checkup', () => {
  const r = C.portfolio([{symbol: 'AAA', amount: 60}, {symbol: 'FFF', amount: 1000, dollars: true}, {symbol: 'ZZZ', amount: 1}], [one], [['FFF', 'Fund', 10]], {}); near(r.total, 4000); near(r.rows[0].weight, 75); assert.deepEqual(r.missing, ['ZZZ']); near(r.effective, 1 / (.75 ** 2 + .25 ** 2)); near(r.pe, 12.5); near(r.income, 60); near(r.covered, 75); assert.ok(r.flags.some(f => /AAA is 75%/.test(f.title)));
  assert.equal(C.portfolio([{symbol: 'ZZZ', amount: 1}], [], []).total, 0);
});

test('Social Security amounts match the published SSA rules', () => {
  // ssa.gov/oact/quickcalc/earlyretire.html: starting at 62 pays 70% when full age is 67, and 70.83% when it is 66 and 10 months.
  assert.equal(C.fullAge(1960), 804); assert.equal(C.fullAge(1959), 802); assert.equal(C.fullAge(1955), 794); assert.equal(C.fullAge(1954), 792); near(C.claimFactor(1960, 744), .7, 1e-9); near(C.claimFactor(1959, 744), .70833, 1e-4); near(C.claimFactor(1960, 840), 1.24, 1e-9); near(C.claimFactor(1954, 840), 1.32, 1e-9); near(C.claimFactor(1960, 804), 1, 1e-9); near(C.claimFactor(1960, 900), 1.24, 1e-9);
  const r = C.socialSecurity({birthYear: 1964, benefit: 2000, live: 88, growth: 0}); assert.equal(r.rows[0].pay, 1400); assert.equal(r.rows.at(-1).pay, 2480); assert.equal(r.rows[0].total, 1400 * 26 * 12); assert.equal(r.best.age, 840);
  // 62 against 70: 1,400 × 96 months behind, 1,080 a month faster: 124.4 months after 70.
  assert.equal(r.breaks[2].age, 840 + 125); assert.equal(C.socialSecurity({birthYear: 1964, benefit: 2000, live: 70, growth: 0}).best.age, 744); assert.match(C.socialSecurity({birthYear: 1900, benefit: 1, live: 80}).error, /Year of birth/);
});
test('required withdrawals use the IRS Uniform Lifetime Table', () => {
  for (const [age, f] of [[72, 27.4], [73, 26.5], [75, 24.6], [80, 20.2], [90, 12.2], [100, 6.4], [120, 2], [125, 2]]) assert.equal(C.lifeFactor(age), f); assert.equal(C.lifeFactor(71), null);
  const now = C.withdrawals({birthYear: 1953, balance: 100000, growth: 0, year: 2026}); assert.equal(now.begun, true); near(now.rows[0].take, 100000 / 26.5); near(now.rows[1].take, (100000 - 100000 / 26.5) / 25.5);
  const later = C.withdrawals({birthYear: 1960, balance: 100000, growth: 10, year: 2033}); assert.equal(later.first, 2035); assert.equal(later.startAge, 75); near(later.rows[0].start, 121000); assert.equal(C.withdrawals({birthYear: 1959, balance: 1, growth: 0, year: 2026}).first, 2032); assert.equal(later.deadline, 'April 1, 2036');
});
test('market gauges line dates up and rank against history', () => {
  const months = Array.from({length: 24}, (_, i) => `20${24 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}-01`), q = months.filter((_, i) => i % 3 === 0).concat(['2026-01-01', '2026-04-01', '2026-07-01', '2026-10-01']), g = {series: {equities: {id: 'E', rows: q.map((d, i) => [d, 1e6 * (i + 1)])}, gdp: {id: 'G', rows: q.map(d => [d, 1000])}}};
  const v = C.gauges(g, null).find(x => x.id === 'value'); near(v.last, 1200); assert.equal(v.rank, 100); assert.equal(v.since, '2024');
  const us = {series: {WALCL: {rows: months.map(d => [d, 7e6])}, WTREGEN: {rows: months.map(d => [d, 5e5])}, RRPONTSYD: {rows: months.map(d => [d, 100])}}}; near(C.gauges({series: {}}, us).find(x => x.id === 'liquidity').last, 6.4);
  assert.deepEqual(C.cycle([[2021, 10, 1], [2025, 20, 1], [2022, -5, 2]]).slice(0, 2).map(r => [r.count, r.average, r.up]), [[2, 15, 100], [1, -5, 0]]);
});

test('13F: options and bonds are left out, share classes and names are matched with care', () => {
  const line = (n, c, cusip, v, s, x = '') => `<ns1:infoTable><ns1:nameOfIssuer>${n}</ns1:nameOfIssuer><ns1:titleOfClass>${c}</ns1:titleOfClass><ns1:cusip>${cusip}</ns1:cusip><ns1:value>${v}</ns1:value><ns1:sshPrnamt>${s}</ns1:sshPrnamt><ns1:sshPrnamtType>SH</ns1:sshPrnamtType>${x}</ns1:infoTable>`;
  const p = J.parseHoldings(line('AT&amp;T INC', 'COM', '00206R102', 100, 10) + line('AT&amp;T INC', 'COM', '00206R102', 50, 5) + line('TESLA INC', 'COM', '88160R101', 900, 1, '<ns1:putCall>Put</ns1:putCall>') + line('BOND CO', 'NOTE', '123456789', 7, 7).replace('>SH<', '>PRN<')); assert.deepEqual(p.rows, [{cusip: '00206R102', name: 'AT&T INC', kind: 'COM', value: 150, shares: 15}]); assert.equal(p.options, 1);
  const t = J.tickerBook({0: {cik_str: 1, ticker: 'GOOGL', title: 'Alphabet Inc.'}, 1: {cik_str: 1, ticker: 'GOOG', title: 'Alphabet Inc.'}, 2: {cik_str: 2, ticker: 'TSM', title: 'Taiwan Semiconductor Manufacturing Co Ltd'}, 3: {cik_str: 3, ticker: 'XA', title: 'Twin Corp'}, 4: {cik_str: 4, ticker: 'XB', title: 'Twin Inc'}});
  assert.equal(t('ALPHABET INC', 'CAP STK CL C'), 'GOOG'); assert.equal(t('TAIWAN SEMICONDUCTOR MANUFAC', 'SPONSORED ADS'), 'TSM'); assert.equal(t('TWIN CORP'), null, 'two companies share the name'); assert.equal(t('UNKNOWN CO'), null); assert.equal(t('ALPHABET INC', 'WARRANT'), null); assert.equal(t.nameOf('TSM', 'TAIWAN SEMICONDUCTOR MANUFAC'), 'Taiwan Semiconductor Manufacturing Co Ltd'); assert.equal(t.nameOf(null, 'BANK OF NOWHERE PLC'), 'Bank of Nowhere PLC');
  const c = J.compare([{cusip: 'a', name: 'A', value: 75, shares: 12}, {cusip: 'b', name: 'B', value: 25, shares: 1}], [{cusip: 'a', name: 'A', value: 10, shares: 10}, {cusip: 'z', name: 'Z', value: 5, shares: 5}], () => null); assert.deepEqual(c.rows.map(r => [r.n, r.w, r.c]), [['A', 75, 20], ['B', 25, null]]); assert.deepEqual(c.sold.map(r => r.n), ['Z']);
});
test('IPO list keeps first-time registrants only', () => {
  const ev = J.parseMaster('CIK|Company|Form|Date|File\n5|NEWCO|S-1|2026-10-01|edgar/data/5/0000000005-26-000001.txt\n5|NEWCO|S-1/A|2026-10-20|edgar/data/5/0000000005-26-000002.txt\n5|NEWCO|424B4|2026-11-01|edgar/data/5/0000000005-26-000003.txt\n6|OLDCO|10-K|2026-10-01|edgar/data/6/0000000006-26-000001.txt'); assert.equal(ev.length, 3);
  const sub = (form, filingDate) => ({name: 'NewCo Inc.', sic: '7372', sicDescription: 'Software', tickers: ['NEW'], exchanges: ['Nasdaq'], filings: {recent: {form, filingDate}, files: []}}), r = J.ipoRow(ev, sub(['10-Q', 'S-1'], ['2026-12-01', '2026-10-01'])); assert.equal(r.status, 'Priced'); assert.equal(r.updates, 1); assert.equal(r.ticker, 'NEW'); assert.match(r.url, /000000000526000003\/0000000005-26-000003-index\.htm$/);
  assert.equal(J.ipoRow(ev, sub(['10-K', 'S-1'], ['2025-03-01', '2026-10-01'])), null, 'already a reporting company'); assert.equal(J.ipoRow(ev.slice(0, 1), sub(['S-1'], ['2026-10-01'])).status, 'Filed');
});
test('the newest annual report is used, with the balance sheet of its own year', () => {
  const m = v => new Map(v === undefined ? [] : [[1, v * 1000]]), pad = (...v) => Array.from({length: 8}, (_, i) => m(v[i])), F = Object.fromEntries(['revenue', 'netIncome', 'operating', 'gross', 'cashFlow', 'capex', 'dividends', 'buybacks'].map(k => [k, []])), q = (a, b, c) => ({Q4: pad(...a), Q3: pad(...b), Q2: pad(...c)});
  const flows = {...F, revenue: [pad(20, 18, 15), pad(500, 400, 300)], netIncome: [pad(50, 40, 30)]}, bal = {assets: [q([undefined, 900], [1000, 800], [])], equity: [q([undefined, 450], [500, 400], [])]}, t = {0: {cik_str: 1, ticker: 'SEP', title: 'Sep Co'}};
  const c = J.combineQuality(t, flows, bal, [m(1), m(1), m(1), m(1)], 2026).SEP; assert.equal(c.year, 2026); assert.deepEqual(c.revenue.slice(0, 2), [500, 400], 'the larger, complete sales tag'); assert.deepEqual(c.assets, [1000, 800]);
  const late = J.combineQuality(t, {...F, netIncome: [pad(undefined, 40, 30)]}, bal, [m(), m(1), m(1), m(1)], 2026).SEP; assert.equal(late.year, 2025); assert.deepEqual(late.assets, [900]); assert.deepEqual(late.netIncome, [40, 30]);
});
