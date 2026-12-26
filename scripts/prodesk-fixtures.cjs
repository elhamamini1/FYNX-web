'use strict';
/* Test data for the Pro Desk checks. The company below is invented and its filings follow real EDGAR habits: cash flow is
 * reported year-to-date, there is no separate fourth quarter, a stock splits 4-for-1, and one year is restated. */
const S = require('../backend/statements-core.cjs');
const NOW = Date.parse('2026-12-26T08:00:00Z'), DAY = 86400000, iso = t => new Date(t).toISOString().slice(0, 10), day = (y, m, d) => iso(Date.UTC(y, m - 1, d));
const SPLIT = {date: '2022-08-25', ratio: 4};
function companyFacts(cik = 9000001, {scale = 1, growth = 0.09, bank = false} = {}) {
  const gaap = {}, add = (tag, unit, row) => (((gaap[tag] ||= {units: {}}).units[unit] ||= []).push(row)); let n = 0;
  for (let y = 2015; y <= 2026; y++) {
    const ends = [day(y, 3, 31), day(y, 6, 30), day(y, 9, 30), day(y, 12, 31)], start = day(y, 1, 1), qs = [start, day(y, 4, 1), day(y, 7, 1), day(y, 10, 1)], lv = 4e9 * scale * (1 + growth) ** (y - 2015), season = [0.22, 0.24, 0.25, 0.29], cum = {};
    for (let q = 0; q < 4; q++) {
      const filed = q === 3 ? day(y + 1, 2, 14) : iso(Date.parse(ends[q]) + 32 * DAY); if (Date.parse(filed) > NOW) break; const form = q === 3 ? '10-K' : '10-Q', accn = `${String(cik).padStart(10, '0')}-${String(filed.slice(2, 4))}-${String(++n).padStart(6, '0')}`;
      const rev = lv * season[q], op = rev * (0.2 + 0.004 * (y - 2015)), ni = op * 0.76, sh = 5e8 * (1 - 0.012 * (y - 2015)) * (filed > SPLIT.date ? 4 : 1);
      const flow = {RevenueFromContractWithCustomerExcludingAssessedTax: rev, CostOfRevenue: rev * 0.52, GrossProfit: rev * 0.48, ResearchAndDevelopmentExpense: rev * 0.08, SellingGeneralAndAdministrativeExpense: rev * 0.18, OperatingIncomeLoss: op, InterestExpense: 3.2e7 * scale, IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest: op * 0.96, IncomeTaxExpenseBenefit: op * 0.2, NetIncomeLoss: ni};
      const cash = {NetCashProvidedByUsedInOperatingActivities: ni * 1.25, DepreciationDepletionAndAmortization: rev * 0.05, ShareBasedCompensation: rev * 0.02, PaymentsToAcquirePropertyPlantAndEquipment: rev * 0.06, PaymentsOfDividendsCommonStock: ni * 0.35, PaymentsForRepurchaseOfCommonStock: ni * 0.4};
      const put = (tag, unit, s, val) => { if (!bank || !/GrossProfit|CostOf|OperatingIncome/.test(tag)) add(tag, unit, {start: s, end: ends[q], val: Math.round(val * 100) / 100, filed, form, accn}); };
      for (const [k, v] of Object.entries({...flow, ...cash})) cum[k] = (cum[k] || 0) + v;
      if (q < 3) for (const [k, v] of Object.entries(flow)) put(k, 'USD', qs[q], v); // a real 10-K has no fourth-quarter column
      if (q > 0) for (const k of Object.keys(flow)) put(k, 'USD', start, cum[k]);
      for (const k of Object.keys(cash)) put(k, 'USD', start, cum[k]);
      if (q < 3) { put('WeightedAverageNumberOfDilutedSharesOutstanding', 'shares', qs[q], sh); put('EarningsPerShareDiluted', 'USD/shares', qs[q], ni / sh); }
      if (q === 3) { put('WeightedAverageNumberOfDilutedSharesOutstanding', 'shares', start, sh); put('EarningsPerShareDiluted', 'USD/shares', start, cum.NetIncomeLoss / sh); }
      const A = lv * 1.6, bs = {Assets: A, AssetsCurrent: A * 0.4, CashAndCashEquivalentsAtCarryingValue: A * 0.12, AccountsReceivableNetCurrent: A * 0.1, InventoryNet: A * 0.07, PropertyPlantAndEquipmentNet: A * 0.25, Goodwill: A * 0.15, LiabilitiesCurrent: A * 0.24, AccountsPayableCurrent: A * 0.08, LongTermDebtNoncurrent: A * (0.24 - 0.008 * (y - 2015)), LongTermDebtCurrent: A * 0.02, Liabilities: A * 0.58, StockholdersEquity: A * 0.42, RetainedEarningsAccumulatedDeficit: A * 0.3};
      for (const [k, v] of Object.entries(bs)) if (!bank || !/Current$|AssetsCurrent/.test(k)) add(k, 'USD', {end: ends[q], val: Math.round(v), filed, form, accn});
    }
  }
  return {cik, entityName: 'Example Industries, Inc.', facts: {'us-gaap': gaap}};
}
// Ten years of weekly closes from a fixed pseudo-random walk, split-adjusted, with a growing quarterly dividend.
function actions(symbol = 'EXMP', {start = 18, drift = 0.0031, vol = 0.03, seed = 7} = {}) {
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, dates = [], closes = [], dividends = []; let p = start;
  for (let t = NOW - 522 * 7 * DAY; t <= NOW; t += 7 * DAY) { p *= Math.exp(drift + vol * (rnd() + rnd() + rnd() - 1.5)); dates.push(iso(t)); closes.push(Math.round(p * 1e4) / 1e4); }
  for (let y = 2005; y <= 2026; y++) for (const m of [3, 6, 9, 12]) dividends.push({date: day(y, m, 14), amount: Math.round(0.05 * 1.07 ** (y - 2005) * 1e4) / 1e4});
  return {symbol, name: 'Example Industries, Inc.', currency: 'USD', type: 'EQUITY', price: closes.at(-1), asOf: new Date(NOW).toISOString(), dates, closes, dividends, splits: [SPLIT], source: 'fixture'};
}
// Ten years of daily closes per symbol that share a market factor, with the 2020 crash and the 2022 slide built in.
function closes10y(symbols) {
  const dates = [], mkt = []; let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647 - 0.5;
  for (let t = Date.UTC(2016, 11, 27); t <= NOW; t += DAY) { const w = new Date(t).getUTCDay(); if (w === 0 || w === 6) continue; const d = iso(t); dates.push(d); mkt.push(d > '2020-02-19' && d <= '2020-03-23' ? -0.0175 : d > '2020-03-23' && d <= '2020-08-18' ? 0.0045 : d > '2022-01-03' && d <= '2022-10-12' ? -0.0014 : 0.0006 + rnd() * 0.012); }
  const series = {}; symbols.forEach((sym, i) => { const beta = sym === 'SPY' ? 1 : sym === 'TLT' ? -0.2 : 0.5 + (i % 5) * 0.25; let p = 100, begin = sym === 'NEWCO' ? '2024-01-02' : ''; series[sym] = dates.map((d, k) => { p *= Math.exp(beta * mkt[k] + (sym === 'SPY' ? 0 : rnd() * 0.01)); return d < begin ? null : Math.round(p * 100) / 100; }); });
  return {dates, names: {}, failed: {}, series, source: 'fixture'};
}
module.exports = {NOW, SPLIT, companyFacts, actions, closes10y, statements: (cik, o) => S.statements(companyFacts(cik, o), cik, NOW)};
