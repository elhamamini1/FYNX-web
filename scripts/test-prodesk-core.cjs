'use strict';
/* Pro Desk calculations against values worked out by hand or published by the method's author. */
const {test} = require('node:test'), assert = require('node:assert/strict'), P = require('../assets/js/terminal/prodesk-core.js'), F = require('./prodesk-fixtures.cjs');
const near = (a, b, e = 1e-6, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} ≈ ${b}`);

test('split adjustment uses the filing date, not the period', () => {
  assert.equal(P.splitFactor([{date: '2022-08-25', ratio: 4}], '2022-02-14'), 4); assert.equal(P.splitFactor([{date: '2022-08-25', ratio: 4}], '2023-02-14'), 1);
  const t = {ends: ['2021-12-31', '2022-12-31'], cells: {shares: [[100, '2022-02-14', '2022-02-14', 'a', 0], [404, '2023-02-14', '2023-02-14', 'b', 0]], eps: [[8, '2022-02-14', '2022-02-14', 'a', 0], [2.1, '2023-02-14', '2023-02-14', 'b', 0]]}}, c = P.columns(t, [{date: '2022-08-25', ratio: 4}]);
  assert.deepEqual([c[0].shares, c[1].shares, c[0].eps, c[1].eps], [400, 404, 2, 2.1]);
});
test('trailing twelve months needs four consecutive quarters', () => {
  const q = (end, v) => ({end, known: end, derived: {}, revenue: v, netIncome: v / 10, shares: 10}), l = [q('2025-03-31', 1), q('2025-06-30', 2), q('2025-09-30', 3), q('2025-12-31', 4), q('2026-06-30', 9)];
  const t = P.trailing(l, 3); assert.equal(t.revenue, 10); near(t.eps, 0.1); assert.equal(P.trailing(l, 4), null, 'a gap is not bridged'); assert.equal(P.trailing(l, 2), null);
});
test('statements → trailing figures reproduce the fixture company exactly', () => {
  const st = F.statements(1), q = P.columns(st.quarterly, [F.SPLIT]), a = P.columns(st.annual, [F.SPLIT]), y = a.find(c => c.end === '2024-12-31'), t = P.trailing(q, q.findIndex(c => c.end === '2024-12-31'));
  near(t.revenue, 4e9 * 1.09 ** 9, 1); near(t.revenue, y.revenue, 1, 'four quarters add up to the year'); near(t.netIncome, y.netIncome, 1); near(t.fcf, y.fcf, 1);
  near(y.shares, 5e8 * (1 - 0.108) * 4, 1); near(a.find(c => c.end === '2019-12-31').shares, 5e8 * (1 - 0.048) * 4, 1, 'shares filed before the split are restated');
  const g = P.metricSeries(st, [F.SPLIT], 'revenueGrowth', 'annual'); g.forEach(p => near(p.value, 0.09, 1e-6)); assert.ok(P.metricSeries(st, [F.SPLIT], 'roe', 'quarterly').length === 0, 'returns are not shown on one quarter of profit');
});
test('valuation uses only figures already filed on each date', () => {
  const st = F.statements(1), h = P.valuationHistory({stmt: st, dates: ['2025-02-10', '2025-02-20'], closes: [50, 50], splits: [F.SPLIT]});
  assert.deepEqual(h.report, ['2024-09-30', '2024-12-31'], 'the 10-K filed on 14 February is unknown on the 10th');
  const c = P.columns(st.annual, [F.SPLIT]).find(x => x.end === '2024-12-31'); near(h.ps[1], 50 * c.shares / c.revenue, 1e-6); near(h.pe[1], 50 * c.shares / c.netIncome, 1e-6);
  const loss = P.bandStats([...Array(30).fill(10), null]); assert.equal(loss.current, false); assert.equal(P.bandStats([1, 2, 3]), null, 'too little history');
});
test('dividends: streak, growth and yield', () => {
  const a = F.actions(), r = P.dividendProfile({...a, now: F.NOW}); assert.equal(r.streak, 21); assert.equal(r.perYear, 4); near(r.growth[5], 0.07, 2e-3); near(r.ttm, a.dividends.slice(-4).reduce((s, d) => s + d.amount, 0), 1e-9); near(r.yield, r.ttm / a.price, 1e-9); assert.match(r.nextEstimate, /^2027-03/);
  const cut = P.dividendProfile({...a, dividends: a.dividends.map(d => d.date > '2020' && d.date < '2021' ? {...d, amount: 0.01} : d), now: F.NOW}); assert.equal(cut.streak, 6);
  const stopped = P.dividendProfile({...a, dividends: a.dividends.filter(d => d.date < '2023'), now: F.NOW}); assert.equal(stopped.active, false); assert.equal(stopped.yield, 0); assert.equal(P.dividendProfile({dividends: []}), null);
  // Coca-Cola, recorded from Yahoo Finance on 2026-12-26: the December payment moved to 1 December in 2025, which is not a cut.
  const ko = [[2023, .46], [2024, .485], [2025, .51], [2026, .53]].flatMap(([y, v]) => ['03-15', '06-14', '09-15', y > 2024 ? '12-01' : '11-29'].map(d => ({date: `${y}-${d}`, amount: v}))), k = P.dividendProfile({dividends: ko, dates: ['2026-12-24'], closes: [94.07], price: 94.07, now: F.NOW}); near(k.yield, 2.12 / 94.07, 1e-9); assert.equal(k.streak, 3);
});
const cur = {currentAssets: 400, currentLiabilities: 200, assets: 1000, retainedEarnings: 300, operatingIncome: 150, liabilities: 500, equity: 500, revenue: 1200, netIncome: 100, operatingCash: 130, longTermDebt: 200, shares: 100, grossProfit: 480, receivables: 120, ppe: 300, depreciation: 60, sga: 180, interestExpense: 30};
const prev = {...cur, currentAssets: 350, assets: 950, revenue: 1100, netIncome: 80, operatingCash: 90, longTermDebt: 230, grossProfit: 420, receivables: 100, ppe: 290, depreciation: 58, sga: 170};
test('Altman Z and Z″', () => { const z = P.altman(cur, 900); near(z.score, 1.2 * .2 + 1.4 * .3 + 3.3 * .15 + .6 * 1.8 + 1.2, 1e-9); assert.equal(z.zone, 'Safe zone'); near(z.z2, 6.56 * .2 + 3.26 * .3 + 6.72 * .15 + 1.05, 1e-9); assert.deepEqual(P.altman({...cur, retainedEarnings: undefined}, 900).missing, ['retainedEarnings']); });
test('Piotroski F', () => { const f = P.piotroski(cur, prev, {...prev, assets: 900}); assert.equal(f.of, 9); assert.equal(f.score, 9); const g = P.piotroski({...cur, shares: 120, netIncome: -5}, prev, {...prev, assets: 900}); assert.equal(g.tests.filter(t => t.pass === false).length, 3); assert.equal(P.piotroski({...cur, grossProfit: undefined}, prev, prev).of, 8, 'a missing input is not a failed test'); });
test('Beneish M equals −2.48 when nothing changes and profit is all cash', () => { const same = {...cur, netIncome: 130}, m = P.beneish(same, same); near(m.score, -4.84 + .92 + .528 + .404 + .892 + .115 - .172 - .327, 1e-9); assert.equal(m.flag, false); assert.equal(P.beneish(cur, {}).score, null); });
test('interest-cover rating bands', () => { assert.equal(P.syntheticRating({operatingIncome: 150, interestExpense: 30}, 1e10).rating, 'A'); assert.equal(P.syntheticRating({operatingIncome: 150, interestExpense: 30}, 1e9).rating, 'A−'); assert.equal(P.syntheticRating({operatingIncome: -5, interestExpense: 30}, 1e10).rating, 'D'); assert.equal(P.syntheticRating({operatingIncome: 5}, 1).rating, null); });
test('company figures filed in the wrong unit, or for part of the business, are dropped', () => {
  assert.equal(P.cleanFacts({revenue: 94.72e9, netIncome: 4433, dividends: 1.374e9}, 'Industrials').netIncome, null); assert.equal(P.cleanFacts({revenue: 28.4e9, netIncome: 1.157e12}, 'Health Care').netIncome, null); assert.equal(P.cleanFacts({revenue: 12.967e6, netIncome: 384e6, equity: 4.36e9}, 'Real Estate').revenue, null);
  const ok = {revenue: 416e9, netIncome: 112e9, equity: 88e9, dividends: 15e9}; assert.deepEqual(P.cleanFacts(ok, 'Information Technology'), ok); assert.equal(P.cleanFacts({revenue: 5e9, netIncome: 4e6}, 'Retail').netIncome, 4e6, 'a thin but real profit stays');
});
test('attribution effects add up to the difference', () => {
  const b = [{sector: 'Tech', weight: .5, ret: .10}, {sector: 'Energy', weight: .5, ret: 0}], r = P.attribution([{sector: 'Tech', weight: .8, ret: .12}, {sector: 'Bonds', weight: .2, ret: .02}], b), t = r.rows.find(x => x.sector === 'Tech');
  near(r.Rp, .1); near(r.Rb, .05); near(t.allocation, .3 * .05); near(t.selection, .5 * .02); near(t.interaction, .3 * .02); near(r.allocation + r.selection + r.interaction, r.active, 1e-12); near(r.rows.find(x => x.sector === 'Bonds').total, .2 * (.02 - .05));
  const w = P.indexWeights([{sym: 'GOOG', cik: 1, cap: 100, i: true, ytd: 0}, {sym: 'GOOGL', cik: 1, cap: 100, i: true, ytd: 0}, {sym: 'X', cik: 2, cap: 100, i: true, ytd: 0}], 'i', 'ytd'); near(w[2].weight, .5, 1e-9, 'two share classes count once');
});
test('crisis replay uses a flagged beta proxy when a holding did not trade yet', () => {
  const d = F.closes10y(['SPY', 'AAA', 'NEWCO']), m = new Map(Object.entries(d.series).map(([k, a]) => [k, new Map(d.dates.map((x, i) => [x, a[i]]).filter(x => x[1] !== null))])), ep = P.EPISODES[0], r = P.replay([{sym: 'SPY', weight: 1}, {sym: 'NEWCO', weight: 1}], m, ep, {betas: {NEWCO: 1.5}});
  assert.deepEqual(r.proxied, ['NEWCO']); near(r.ret, (r.bench + 1.5 * r.bench) / 2, 1e-9); assert.ok(r.bench < -0.3 && r.worst <= r.ret); near(P.replay([{sym: 'SPY', weight: 3}], m, ep).ret, r.bench, 1e-12); assert.equal(P.worstWindow([{sym: 'SPY', weight: 1}], m).to, '2020-03-23');
});
test('deal spread', () => { const s = P.mergerSpread({price: 48, cash: 50, breakPrice: 40, days: 73}); near(s.gross, 2 / 48); near(s.annual, (50 / 48) ** 5 - 1); near(s.probability, .8); near(s.downside, 40 / 48 - 1); near(P.mergerSpread({price: 90, ratio: .5, acquirer: 200, days: 0}).offer, 100); assert.equal(P.mergerSpread({price: 0, cash: 5}), null); });
test('filings: both sides of a deal become one entry; blank-check IPOs are marked', () => {
  const f = {days: {'2026-12-23': [[1, 'Target Corp', 'SC TO-T', 'x', '0000000001-26-000001'], [2, 'Buyer Merger Sub, Inc.', 'SC TO-T', 'x', '0000000001-26-000001'], [1, 'Target Corp', '425', 'x', '0000000001-26-000002'], [3, 'Alpha Acquisition Corp', 'S-1', 'x', '0000000001-26-000003'], [4, 'Robot Co', 'S-1/A', 'x', '0000000001-26-000004'], [5, 'Bond Fund', '8-A12B', 'x', '0000000001-26-000005'], [6, 'Seed Fund III LP', 'D', 'x', '0000000001-26-000006']]}, tickers: {1: ['TGT']}}, d = P.dealFilings(f);
  assert.equal(d.length, 1); assert.deepEqual([d[0].label, d[0].name, d[0].tickers, d[0].parties.length, d[0].count], ['Tender offer', 'Target Corp', ['TGT'], 2, 2]);
  assert.deepEqual(P.ipoFilings(f).map(x => [x.name, x.spac]), [['Alpha Acquisition Corp', true], ['Robot Co', false]]); assert.equal(P.privateFilings(f).length, 1); assert.ok(P.fundLike('Seed Fund III LP') && !P.fundLike('Zenflow, Inc.'));
});
test('ranks and regression', () => { assert.equal(P.percentileRank([1, 2, 3, 4, 5], 5), .9); assert.equal(P.percentileRank([1, 2], 1), null); const r = P.regression([1, 2, 3, 4, 5, 6, 7, 8], [3, 5, 7, 9, 11, 13, 15, 17]); near(r.slope, 2); near(r.intercept, 1); near(r.r2, 1); });

test('private markets normalize co-issuer duplicates in old snapshots, fallback index and history', () => {
  const a = '0000000001-26-000001', b = '0000000001-26-000002', date = '2026-12-23';
  const fields = ['accession', 'name', 'cik', 'filed', 'sold'];
  const rows = [[a, 'A', 1, date, 500], [a, 'A', 1, date, 500], [b, 'A', 1, date, null]];
  const normalized = P.privateRounds({version: 1, fields, rounds: rows});
  assert.deepEqual(normalized.map(r => r.sold), [500, null]);
  assert.deepEqual(P.privateRounds({version: 1, fields: [], rounds: rows}), []);
  assert.equal(P.privateFilings({days: {[date]: [[1, 'A', 'D', '', a], [2, 'B', 'D', '', a]]}}).length, 1);
  const filings = [{accession: a, filed: date, form: 'D'}, {accession: a, filed: date, form: 'D'}, {accession: b, filed: date, form: 'D/A'}];
  const history = P.issuerTimeline({cik: 1, filings}, true);
  assert.deepEqual(history.map(f => f.label), ['Amendment', 'Offering notice']);
  assert.match(history[0].link, /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/1\/000000000126000002\/0000000001-26-000002-index.htm$/);
  assert.equal(P.issuerTimeline({cik: 1, filings}, false).length, 0);
});

test('M&A filings keep date and link together, with no inferred completion from generic agreements', () => {
  const acc = i => '0000000001-26-00000' + i;
  const days = {'2026-12-22': [[1, 'A', 'SC TO-T', '', acc(1)]], '2026-12-23': [[1, 'A', 'SC 14D9', '', acc(2)]]};
  const [group] = P.dealFilings({days});
  assert.equal(group.form, 'SC 14D9');
  assert.equal(group.day, '2026-12-23');
  assert.ok(group.url.includes(acc(2)));
  const filings = ['1.01', '2.01', '5.01', '2.02'].map((code, i) => ({form: '8-K', filed: '2026-12-23', accession: acc(i), items: [{code}]}));
  filings.push({form: 'S-4/A', filed: '2026-11-30', accession: acc(4)});
  assert.deepEqual(P.issuerTimeline({cik: 1, filings}, false).map(f => f.label),
    ['Change in control', 'Acquisition or disposition', 'Merger or exchange registration']);
});
