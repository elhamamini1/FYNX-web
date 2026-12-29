/* FYNX Pro Desk: pure calculations, no DOM and no network. Shared by the terminal pages (prodesk.js) and the Node tests
 * (scripts/test-prodesk-core.cjs). Every ratio is computed from a reported figure; when an input is missing the result
 * is null and the page says so. Nothing is estimated silently.
 *
 * Statements      ratios and growth per fiscal year or quarter, trailing twelve months
 * Valuation       price multiples through time using only figures already filed on each date
 * Dividends       yearly totals, growth, streak, payout, yield history
 * Credit          Altman Z and Z″, Piotroski F, Beneish M, interest cover → estimated rating band
 * Cross-section   one row of ratios per company, sector medians, percentile ranks, regression
 * Portfolio       Brinson–Fachler attribution, historical replays, factor shocks
 * Deal flow       merger spread, filings grouped into deals, IPOs and private rounds */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FynxProDesk = api;
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  const DAY = 86400000;
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const div = (a, b) => finite(a) && finite(b) && b !== 0 ? a / b : null;
  const sum = a => a.reduce((x, y) => x + y, 0);
  const mean = a => a.length ? sum(a) / a.length : null;
  const median = a => { const s = a.filter(finite).sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
  const quantile = (a, q) => { const s = a.filter(finite).sort((x, y) => x - y); if (!s.length) return null; const p = (s.length - 1) * q, i = Math.floor(p); return s[i] + ((s[i + 1] ?? s[i]) - s[i]) * (p - i); };
  const days = (a, b) => (Date.parse(b) - Date.parse(a)) / DAY;

  /* ---------------------------------------- statements ---------------------------------------- */
  // One column of a statements table as plain numbers. Shares are restated for splits that happened after their filing.
  const splitFactor = (splits, after) => (splits || []).reduce((f, s) => s.date > after ? f * s.ratio : f, 1);
  function columns(table, splits) {
    return table.ends.map((end, i) => {
      const c = {end, known: '', derived: {}};
      for (const [id, row] of Object.entries(table.cells)) {
        const x = row[i]; if (!x) continue;
        const k = id === 'shares' ? splitFactor(splits, x[1]) : id === 'eps' ? 1 / splitFactor(splits, x[1]) : 1;
        c[id] = x[0] * k; if (x[4]) c.derived[id] = true; if (x[2] > c.known) c.known = x[2];
      }
      return complete(c);
    });
  }
  function complete(c) {
    if (!finite(c.grossProfit) && finite(c.revenue) && finite(c.costOfRevenue)) c.grossProfit = c.revenue - c.costOfRevenue;
    if (!finite(c.liabilities) && finite(c.assets) && finite(c.equity)) c.liabilities = c.assets - c.equity;
    if (finite(c.operatingCash) && finite(c.capex)) c.fcf = c.operatingCash - Math.abs(c.capex);
    if (finite(c.longTermDebt) || finite(c.currentDebt)) c.debt = (c.longTermDebt || 0) + (c.currentDebt || 0);
    if (finite(c.debt) && finite(c.cash)) c.netDebt = c.debt - c.cash - (c.shortInvestments || 0);
    if (finite(c.operatingIncome) && finite(c.depreciation)) c.ebitda = c.operatingIncome + c.depreciation;
    return c;
  }
  const FLOWS = ['revenue', 'costOfRevenue', 'grossProfit', 'rnd', 'sga', 'operatingIncome', 'interestExpense', 'pretax', 'tax', 'netIncome', 'operatingCash', 'depreciation', 'sbc', 'capex', 'acquisitions', 'dividends', 'buybacks'];
  // Trailing twelve months at quarter i: four consecutive quarters, or null. Balance-sheet items are the latest quarter's.
  function trailing(q, i) {
    if (i < 3) return null;
    const four = q.slice(i - 3, i + 1);
    for (let k = 1; k < 4; k++) { const d = days(four[k - 1].end, four[k].end); if (d < 75 || d > 105) return null; }
    const out = {...four[3], known: four.map(c => c.known).sort().at(-1), ttm: true};
    for (const id of FLOWS) out[id] = four.every(c => finite(c[id])) ? sum(four.map(c => c[id])) : null;
    // Average share count: a fourth quarter has none of its own, so use the quarters that report one.
    const sh = four.map(c => c.shares).filter(finite); out.shares = finite(four[3].shares) ? four[3].shares : sh.length ? sh.at(-1) : null;
    out.eps = div(out.netIncome, sh.length ? mean(sh) : null);
    for (const id of ['fcf', 'ebitda']) delete out[id];
    return complete(out);
  }
  /* Chartable measures. f(c, prev) gets a column and the comparable column one year earlier. kind: usd | pct | x | ps | n */
  const M = (id, label, group, kind, f) => ({id, label, group, kind, f});
  const g = id => (c, p) => p && finite(c[id]) && finite(p[id]) && p[id] > 0 ? c[id] / p[id] - 1 : null;
  const METRICS = [
    M('revenue', 'Revenue', 'Size', 'usd', c => c.revenue), M('grossProfit', 'Gross profit', 'Size', 'usd', c => c.grossProfit), M('operatingIncome', 'Operating income', 'Size', 'usd', c => c.operatingIncome), M('ebitda', 'EBITDA', 'Size', 'usd', c => c.ebitda),
    M('netIncome', 'Net income', 'Size', 'usd', c => c.netIncome), M('operatingCash', 'Operating cash flow', 'Size', 'usd', c => c.operatingCash), M('fcf', 'Free cash flow', 'Size', 'usd', c => c.fcf), M('eps', 'Diluted EPS', 'Per share', 'ps', c => c.eps),
    M('fcfPerShare', 'Free cash flow per share', 'Per share', 'ps', c => div(c.fcf, c.shares)), M('bookPerShare', 'Book value per share', 'Per share', 'ps', c => div(c.equity, c.shares)), M('shares', 'Diluted shares', 'Per share', 'n', c => c.shares),
    M('revenueGrowth', 'Revenue growth (y/y)', 'Growth', 'pct', g('revenue')), M('epsGrowth', 'EPS growth (y/y)', 'Growth', 'pct', g('eps')), M('fcfGrowth', 'Free cash flow growth (y/y)', 'Growth', 'pct', g('fcf')),
    M('grossMargin', 'Gross margin', 'Profitability', 'pct', c => div(c.grossProfit, c.revenue)), M('operatingMargin', 'Operating margin', 'Profitability', 'pct', c => div(c.operatingIncome, c.revenue)), M('netMargin', 'Net margin', 'Profitability', 'pct', c => div(c.netIncome, c.revenue)), M('fcfMargin', 'Free cash flow margin', 'Profitability', 'pct', c => div(c.fcf, c.revenue)),
    M('rndShare', 'R&D as % of revenue', 'Profitability', 'pct', c => div(c.rnd, c.revenue)), M('sbcShare', 'Stock pay as % of revenue', 'Profitability', 'pct', c => div(c.sbc, c.revenue)), M('capexShare', 'Capex as % of revenue', 'Profitability', 'pct', c => finite(c.capex) ? div(Math.abs(c.capex), c.revenue) : null),
    M('roe', 'Return on equity', 'Returns', 'pct', (c, p, y) => y && c.equity > 0 ? div(c.netIncome, c.equity) : null), M('roa', 'Return on assets', 'Returns', 'pct', (c, p, y) => y ? div(c.netIncome, c.assets) : null),
    M('roic', 'Return on invested capital', 'Returns', 'pct', (c, p, y) => { if (!y || !finite(c.operatingIncome) || !finite(c.equity)) return null; const t = c.pretax > 0 && finite(c.tax) ? Math.min(0.35, Math.max(0, c.tax / c.pretax)) : 0.21, cap = c.equity + (c.debt || 0) - (c.cash || 0); return cap > 0 ? c.operatingIncome * (1 - t) / cap : null; }),
    M('debt', 'Total debt', 'Balance sheet', 'usd', c => c.debt), M('netDebt', 'Net debt', 'Balance sheet', 'usd', c => c.netDebt), M('cash', 'Cash and equivalents', 'Balance sheet', 'usd', c => c.cash), M('currentRatio', 'Current ratio', 'Balance sheet', 'x', c => div(c.currentAssets, c.currentLiabilities)),
    M('debtEquity', 'Debt to equity', 'Balance sheet', 'x', c => c.equity > 0 ? div(c.debt, c.equity) : null), M('interestCover', 'Interest cover', 'Balance sheet', 'x', c => c.interestExpense > 0 ? div(c.operatingIncome, c.interestExpense) : null),
    M('dividends', 'Dividends paid', 'Shareholder returns', 'usd', c => c.dividends), M('buybacks', 'Share buybacks', 'Shareholder returns', 'usd', c => c.buybacks), M('payout', 'Dividend payout ratio', 'Shareholder returns', 'pct', c => c.netIncome > 0 ? div(c.dividends, c.netIncome) : null)
  ];
  const METRIC = Object.fromEntries(METRICS.map(m => [m.id, m]));
  // basis: annual | quarterly | ttm → [{end, value, derived}]
  function metricSeries(stmt, splits, id, basis) {
    const m = METRIC[id]; if (!m) return [];
    const q = basis === 'annual' ? null : columns(stmt.quarterly, splits), cols = basis === 'annual' ? columns(stmt.annual, splits) : basis === 'ttm' ? q.map((_, i) => trailing(q, i)) : q;
    const back = basis === 'annual' ? 1 : 4, out = [];
    cols.forEach((c, i) => {
      if (!c) return;
      const p = cols[i - back], near = p && Math.abs(days(p.end, c.end) - 365) < 40 ? p : null, v = m.f(c, near, basis !== 'quarterly');
      if (finite(v)) out.push({end: c.end, value: v, derived: basis === 'quarterly' && Boolean(c.derived[id])});
    });
    return out;
  }
  const cagr = (first, last, years) => finite(first) && finite(last) && first > 0 && last > 0 && years > 0 ? Math.pow(last / first, 1 / years) - 1 : null;

  /* ---------------------------------------- valuation through time ---------------------------------------- */
  const MULTIPLES = [['pe', 'P/E', 'Price to earnings'], ['ps', 'P/S', 'Price to sales'], ['pfcf', 'P/FCF', 'Price to free cash flow'], ['pb', 'P/B', 'Price to book'], ['evEbitda', 'EV/EBITDA', 'Enterprise value to EBITDA']];
  function valuationHistory({stmt, dates, closes, splits}) {
    const q = columns(stmt.quarterly, splits), annual = columns(stmt.annual, splits);
    const reports = q.map((_, i) => trailing(q, i)).filter(Boolean);
    // Fall back to fiscal years where quarters are incomplete (older filings, foreign filers).
    const covered = new Set(reports.map(r => r.end));
    for (const a of annual) if (!covered.has(a.end) && finite(a.netIncome)) reports.push({...a, ttm: false});
    reports.sort((a, b) => a.known.localeCompare(b.known) || a.end.localeCompare(b.end));
    const out = {dates: [], price: [], report: []}; for (const [k] of MULTIPLES) out[k] = [];
    let j = -1;
    dates.forEach((d, i) => {
      while (j + 1 < reports.length && reports[j + 1].known <= d) j++;
      let r = null; for (let k = j; k >= 0; k--) if (!r || reports[k].end > r.end) r = reports[k];
      if (!r || days(r.end, d) > 500 || !finite(r.shares) || r.shares <= 0) return;
      const cap = closes[i] * r.shares, pos = v => finite(v) && v > 0 ? v : null;
      const row = {pe: div(cap, pos(r.netIncome)), ps: div(cap, pos(r.revenue)), pfcf: div(cap, pos(r.fcf)), pb: div(cap, pos(r.equity)), evEbitda: finite(r.netDebt) && cap + r.netDebt > 0 ? div(cap + r.netDebt, pos(r.ebitda)) : null};
      out.dates.push(d); out.price.push(closes[i]); out.report.push(r.end); for (const [k] of MULTIPLES) out[k].push(row[k]);
    });
    return out;
  }
  function bandStats(values) {
    const v = values.filter(finite); if (v.length < 26) return null;
    const m = mean(v), sd = Math.sqrt(mean(v.map(x => (x - m) ** 2))), now = [...values].reverse().find(finite);
    return {n: v.length, mean: m, median: median(v), sd, lo: Math.min(...v), hi: Math.max(...v), p10: quantile(v, 0.1), p25: quantile(v, 0.25), p75: quantile(v, 0.75), p90: quantile(v, 0.9), now, current: finite(values.at(-1)), z: sd ? (now - m) / sd : null, percentile: v.filter(x => x <= now).length / v.length};
  }

  /* ---------------------------------------- dividends ---------------------------------------- */
  function dividendProfile({dividends, dates, closes, price, now = Date.now()}) {
    const list = (dividends || []).filter(d => finite(d.amount) && d.amount > 0); if (!list.length) return null;
    const today = new Date(now).toISOString().slice(0, 10), thisYear = Number(today.slice(0, 4)), back = n => new Date(now - n * DAY).toISOString().slice(0, 10);
    const totals = new Map(), counts = new Map(); for (const d of list) { const y = Number(d.date.slice(0, 4)); totals.set(y, (totals.get(y) || 0) + d.amount); counts.set(y, (counts.get(y) || 0) + 1); }
    const years = []; for (let y = Number(list[0].date.slice(0, 4)); y <= thisYear; y++) years.push({year: y, total: totals.get(y) || 0, count: counts.get(y) || 0, complete: y < thisYear});
    const done = years.filter(y => y.complete);
    // Raises are judged on the largest regular rate paid in the year, so a payment slipping across New Year is not a cut.
    const usual = median(done.slice(-5).map(y => y.count).filter(Boolean)) || counts.get(thisYear) || 0;
    const rate = y => { const a = list.filter(d => d.date.startsWith(String(y))).map(d => d.amount).sort((p, q) => p - q); return a.length ? median(a) : 0; };
    let streak = 0, kept = 0; for (let y = thisYear - (counts.get(thisYear) ? 0 : 1); totals.get(y - 1); y--) { if (rate(y) > rate(y - 1) * 1.0005) streak++; else break; }
    for (let y = thisYear - (counts.get(thisYear) ? 0 : 1); totals.get(y - 1); y--) { if (rate(y) >= rate(y - 1) * 0.9995) kept++; else break; }
    const last = list.at(-1), ttm = sum(list.filter(d => d.date > back(370) && d.date <= today).slice(-Math.max(usual, 1)).map(d => d.amount)), active = days(last.date, today) < 400;
    const gaps = list.slice(-9).map((d, i, a) => i ? days(a[i - 1].date, d.date) : null).filter(finite), gap = median(gaps), per = !gap ? null : gap < 45 ? 12 : gap < 135 ? 4 : gap < 270 ? 2 : 1;
    const growth = n => { const a = done.at(-1), b = done.find(y => y.year === a?.year - n); return a && b ? cagr(b.total, a.total, n) : null; };
    const yields = (dates || []).map((d, i) => { const from = new Date(Date.parse(d) - 370 * DAY).toISOString().slice(0, 10), paid = list.filter(x => x.date > from && x.date <= d); return paid.length >= Math.max(1, usual - 1) ? sum(paid.slice(-Math.max(usual, 1)).map(x => x.amount)) / closes[i] : null; });
    const next = active && gap ? new Date(Date.parse(last.date) + gap * DAY).toISOString().slice(0, 10) : null;
    return {years, ttm: active ? ttm : 0, forward: active && per ? last.amount * per : null, active, last, perYear: per, streak, uncut: kept, yield: active ? div(ttm, price) : 0, forwardYield: active && per ? div(last.amount * per, price) : null,
      growth: {1: growth(1), 3: growth(3), 5: growth(5), 10: growth(10)}, yields, nextEstimate: next && next > today ? next : null};
  }

  /* ---------------------------------------- credit and accounting quality ---------------------------------------- */
  const need = (o, ids) => ids.filter(k => !finite(o?.[k]));
  function altman(c, marketCap) {
    const miss = need(c, ['currentAssets', 'currentLiabilities', 'assets', 'retainedEarnings', 'operatingIncome', 'liabilities', 'revenue']);
    if (miss.length || !(c.assets > 0) || !(c.liabilities > 0)) return {score: null, missing: miss};
    const A = c.assets, wc = (c.currentAssets - c.currentLiabilities) / A, re = c.retainedEarnings / A, eb = c.operatingIncome / A, s = c.revenue / A, eq = c.equity ?? A - c.liabilities;
    const z2 = 6.56 * wc + 3.26 * re + 6.72 * eb + 1.05 * eq / c.liabilities, zone = (v, hi, lo) => v > hi ? 'Safe zone' : v >= lo ? 'Grey zone' : 'Distress zone';
    const parts = [['Working capital ÷ assets', wc, 1.2], ['Retained earnings ÷ assets', re, 1.4], ['Operating income ÷ assets', eb, 3.3], ['Market value ÷ liabilities', finite(marketCap) ? marketCap / c.liabilities : null, 0.6], ['Revenue ÷ assets', s, 1]];
    const z = finite(marketCap) ? sum(parts.map(p => p[1] * p[2])) : null;
    return {score: z, zone: finite(z) ? zone(z, 2.99, 1.81) : null, parts, z2, zone2: zone(z2, 2.6, 1.1), missing: []};
  }
  // Piotroski (2000): nine yes/no tests on this year vs last year. Ratios use assets at the start of each year.
  function piotroski(c, p, pp) {
    if (!c || !p) return null;
    const lt = x => finite(x?.longTermDebt) ? x.longTermDebt : finite(x?.debt) ? x.debt : null, a0 = p.assets, a1 = pp?.assets;
    const roa = div(c.netIncome, a0), roaP = div(p.netIncome, a1), cfo = div(c.operatingCash, a0), lev = div(lt(c), c.assets), levP = div(lt(p), p.assets), cr = div(c.currentAssets, c.currentLiabilities), crP = div(p.currentAssets, p.currentLiabilities), gm = div(c.grossProfit, c.revenue), gmP = div(p.grossProfit, p.revenue), at = div(c.revenue, a0), atP = div(p.revenue, a1);
    const t = (name, group, ok, detail) => ({name, group, pass: ok, detail}), cmp = (a, b, f) => finite(a) && finite(b) ? f(a, b) : null, pc = v => finite(v) ? (v * 100).toFixed(1) + '%' : 'n/a', x = v => finite(v) ? v.toFixed(2) + '×' : 'n/a';
    const tests = [t('Profitable (return on assets above zero)', 'Profitability', finite(roa) ? roa > 0 : null, pc(roa)), t('Operating cash flow above zero', 'Profitability', finite(cfo) ? cfo > 0 : null, pc(cfo) + ' of assets'), t('Return on assets improved', 'Profitability', cmp(roa, roaP, (a, b) => a > b), `${pc(roaP)} → ${pc(roa)}`), t('Cash flow exceeds net income', 'Profitability', cmp(cfo, roa, (a, b) => a > b), `${pc(cfo)} vs ${pc(roa)}`),
      t('Long-term debt fell relative to assets', 'Balance sheet', cmp(lev, levP, (a, b) => a < b || (a === 0 && b === 0)), `${pc(levP)} → ${pc(lev)}`), t('Current ratio improved', 'Balance sheet', cmp(cr, crP, (a, b) => a > b), `${x(crP)} → ${x(cr)}`), t('No new shares issued', 'Balance sheet', cmp(c.shares, p.shares, (a, b) => a <= b * 1.0005), finite(c.shares) && finite(p.shares) ? `${((c.shares / p.shares - 1) * 100).toFixed(1)}% share count` : 'n/a'),
      t('Gross margin improved', 'Efficiency', cmp(gm, gmP, (a, b) => a > b), `${pc(gmP)} → ${pc(gm)}`), t('Asset turnover improved', 'Efficiency', cmp(at, atP, (a, b) => a > b), `${x(atP)} → ${x(at)}`)];
    const known = tests.filter(q => q.pass !== null);
    return {score: known.filter(q => q.pass).length, of: known.length, tests};
  }
  // Beneish (1999) eight-variable M-score. Above −1.78 is the published flag for a closer look, not proof of anything.
  function beneish(c, p) {
    const ids = ['receivables', 'revenue', 'grossProfit', 'currentAssets', 'ppe', 'assets', 'depreciation', 'sga', 'netIncome', 'operatingCash', 'currentLiabilities'], missing = [...new Set([...need(c, ids), ...need(p, ids)])];
    if (missing.length) return {score: null, missing};
    const ltd = x => finite(x.longTermDebt) ? x.longTermDebt : 0, soft = x => 1 - (x.currentAssets + x.ppe) / x.assets, dep = x => x.depreciation / (x.depreciation + x.ppe), lv = x => (x.currentLiabilities + ltd(x)) / x.assets;
    const v = [['Receivables growing faster than sales', (c.receivables / c.revenue) / (p.receivables / p.revenue), 0.92], ['Gross margin deteriorating', (p.grossProfit / p.revenue) / (c.grossProfit / c.revenue), 0.528], ['More “soft” assets on the balance sheet', soft(c) / soft(p), 0.404], ['Sales growth', c.revenue / p.revenue, 0.892], ['Slower depreciation', dep(p) / dep(c), 0.115], ['Overheads versus sales', (c.sga / c.revenue) / (p.sga / p.revenue), -0.172], ['Profit not backed by cash', (c.netIncome - c.operatingCash) / c.assets, 4.679], ['Leverage', lv(c) / lv(p), -0.327]];
    if (!v.every(x => finite(x[1]))) return {score: null, missing: ['a usable ratio']};
    const score = -4.84 + sum(v.map(x => x[1] * x[2]));
    return {score, flag: score > -1.78, parts: v, missing: []};
  }
  // Interest cover → rating band, from the lookup Aswath Damodaran (NYU Stern) publishes for non-financial firms.
  const BIG = [[8.5, 'AAA'], [6.5, 'AA'], [5.5, 'A+'], [4.25, 'A'], [3, 'A−'], [2.5, 'BBB'], [2.25, 'BB+'], [2, 'BB'], [1.75, 'B+'], [1.5, 'B'], [1.25, 'B−'], [0.8, 'CCC'], [0.65, 'CC'], [0.2, 'C'], [-Infinity, 'D']];
  const SMALL = [[12.5, 'AAA'], [9.5, 'AA'], [7.5, 'A+'], [6, 'A'], [4.5, 'A−'], [4, 'BBB'], [3.5, 'BB+'], [3, 'BB'], [2.5, 'B+'], [2, 'B'], [1.5, 'B−'], [1.25, 'CCC'], [0.8, 'CC'], [0.5, 'C'], [-Infinity, 'D']];
  function syntheticRating(c, marketCap) {
    if (!finite(c.operatingIncome)) return {rating: null, cover: null};
    if (!finite(c.interestExpense)) return {rating: null, cover: null, reason: 'Interest expense is not reported as a separate figure.'};
    if (c.interestExpense <= 0) return {rating: null, cover: null, reason: 'No interest expense reported.'};
    const cover = c.operatingIncome / c.interestExpense, large = !finite(marketCap) || marketCap >= 5e9;
    return {cover, large, rating: (large ? BIG : SMALL).find(([lo]) => cover > lo)[1]};
  }
  const isFinancial = sic => { const n = Number(sic); return n >= 6000 && n < 6800; };

  /* ---------------------------------------- cross-section ---------------------------------------- */
  const XM = [
    ['cap', 'Market cap', 'usd', 0], ['pe', 'P/E', 'x', -1], ['ps', 'P/S', 'x', -1], ['pb', 'P/B', 'x', -1], ['netMargin', 'Net margin', 'pct', 1], ['roe', 'Return on equity', 'pct', 1], ['growth', 'Revenue growth', 'pct', 1], ['debtEquity', 'Debt to equity', 'x', -1],
    ['yield', 'Dividend yield', 'pct', 0], ['payout', 'Payout ratio', 'pct', 0], ['revenue', 'Revenue', 'usd', 0], ['r1m', '1-month return', 'pct', 1], ['r3m', '3-month return', 'pct', 1], ['r6m', '6-month return', 'pct', 1], ['ytd', 'Year-to-date return', 'pct', 1], ['r1y', '1-year return', 'pct', 1]
  ].map(([id, label, kind, better]) => ({id, label, kind, better}));
  /* Annual SEC frames carry a few filings in the wrong unit (a $4.4B profit filed as 4,433) and, for banks and landlords,
   * sometimes only the part of revenue that comes from customer contracts. A ratio built on those would look real and be
   * wrong, so the figure is dropped and the ratio reads “—”. */
  function cleanFacts(x, sector) {
    const o = {...x}, ni = Math.abs(o.netIncome);
    if (finite(o.netIncome) && o.netIncome !== 0 && ((o.revenue > 0 && ni < o.revenue / 5000) || (!(o.revenue > 0) && o.equity > 0 && ni < o.equity / 5000) || (o.dividends > 0 && ni < o.dividends / 200) || (ni > 1e10 && o.revenue > 0 && ni > 5 * o.revenue))) o.netIncome = null;
    if (o.revenue > 0 && ((finite(o.netIncome) && o.netIncome > o.revenue) || (o.equity > 0 && ((/Financ/.test(sector) && o.revenue < o.equity * 0.2) || (/Real Estate/.test(sector) && o.revenue < o.equity * 0.04))))) o.revenue = o.revenuePrior = null;
    if (finite(o.dividends) && o.dividends < 0) o.dividends = -o.dividends;
    return o;
  }
  const cap1 = (v, hi) => finite(v) && v <= hi ? v : null; // multiples past these limits say “almost no profit”, not a price
  function crossSection({scanner, fundamentals, equities}) {
    const f = Object.fromEntries((scanner?.stocks?.fields || []).map((k, i) => [k, i])), rows = [], ix = equities?.indices || {}, sp = new Set(ix.sp500 || []), nd = new Set(ix.ndx || []), seen = new Set();
    for (const r of scanner?.stocks?.rows || []) {
      const sym = String(r[f.symbol]).replace(/[./]/g, '-'), cap = r[f.marketCap], price = r[f.price]; if (!finite(cap) || cap <= 0 || !finite(price) || price <= 0 || seen.has(sym)) continue;
      seen.add(sym);
      const info = equities?.info?.[sym], x = cleanFacts(fundamentals?.companies?.[sym] || {}, info?.sec || r[f.sector] || ''), c = equities?.closes?.[sym], pos = v => finite(v) && v > 0 ? v : null, chg = b => finite(b) && b > 0 ? price / b - 1 : null;
      const o = {sym, name: String(info?.n || r[f.name] || sym), sector: info?.sec || r[f.sector] || 'Other', gics: Boolean(info?.sec), industry: info?.ind || r[f.industry] || '', cap, price, day: finite(r[f.changePct]) ? r[f.changePct] / 100 : null, sp500: sp.has(sym), ndx: nd.has(sym), cik: x.cik || null,
        revenue: pos(x.revenue), pe: cap1(div(cap, pos(x.netIncome)), 1000), ps: cap1(div(cap, pos(x.revenue)), 1000), pb: cap1(div(cap, pos(x.equity)), 1000), netMargin: x.revenue > 0 ? div(x.netIncome, x.revenue) : null, roe: x.equity > 0 ? div(x.netIncome, x.equity) : null, growth: x.revenue > 0 && x.revenuePrior > 0 ? x.revenue / x.revenuePrior - 1 : null, debtEquity: x.equity > 0 && finite(x.debt) ? x.debt / x.equity : null,
        yield: finite(x.dividends) && x.dividends >= 0 ? x.dividends / cap : null, payout: x.netIncome > 0 && finite(x.dividends) ? x.dividends / x.netIncome : null, r1m: chg(c?.d?.[0]), r3m: chg(c?.w?.at(-14)), r6m: chg(c?.w?.at(-27)), ytd: chg(c?.y0), r1y: chg(c?.w?.[0])};
      rows.push(o);
    }
    return rows;
  }
  // Share of peers with a value at or below this one (0–1). Ties count half, so an all-equal field reads 0.5.
  function percentileRank(values, v) { const a = values.filter(finite); if (!finite(v) || a.length < 5) return null; let lo = 0, eq = 0; for (const x of a) { if (x < v) lo++; else if (x === v) eq++; } return (lo + eq / 2) / a.length; }
  function rankAgainst(rows, sym) {
    const me = rows.find(r => r.sym === sym); if (!me) return null;
    let peers = rows.filter(r => r.sym !== sym && r.sector === me.sector && r.gics === me.gics && (me.gics || r.cap > 3e8));
    const metrics = XM.map(m => { const vals = peers.map(p => p[m.id]).filter(finite), rank = percentileRank([...vals, me[m.id]], me[m.id]); return {...m, value: me[m.id], median: median(vals), n: vals.length, rank, score: rank === null || !m.better ? null : m.better > 0 ? rank : 1 - rank}; });
    const industry = peers.filter(p => p.industry && p.industry === me.industry), near = (industry.length >= 4 ? industry : peers).slice().sort((a, b) => Math.abs(Math.log(a.cap / me.cap)) - Math.abs(Math.log(b.cap / me.cap))).slice(0, 10);
    return {me, peers, metrics, closest: near, sameIndustry: industry.length >= 4};
  }
  function regression(xs, ys) {
    const p = xs.map((x, i) => [x, ys[i]]).filter(([a, b]) => finite(a) && finite(b)), n = p.length; if (n < 8) return null;
    const mx = mean(p.map(a => a[0])), my = mean(p.map(a => a[1])); let sxy = 0, sxx = 0, syy = 0; for (const [a, b] of p) { sxy += (a - mx) * (b - my); sxx += (a - mx) ** 2; syy += (b - my) ** 2; }
    if (!sxx || !syy) return null; const slope = sxy / sxx; return {n, slope, intercept: my - slope * mx, r2: sxy * sxy / (sxx * syy)};
  }

  /* ---------------------------------------- portfolio ---------------------------------------- */
  /* Brinson–Fachler with interaction. holdings: [{sym, sector, weight, ret}] (starting weights, sum 1); bench the same.
   * A sector the benchmark does not hold has no benchmark return, so its whole effect is the choice to own it. */
  function attribution(holdings, bench) {
    const total = l => sum(l.map(h => h.weight * h.ret)), wsum = l => sum(l.map(h => h.weight)); if (!holdings.length || !bench.length) return null;
    const Rp = total(holdings) / wsum(holdings), Rb = total(bench) / wsum(bench), Wp = wsum(holdings), Wb = wsum(bench), sectors = [...new Set([...holdings, ...bench].map(h => h.sector))];
    const rows = sectors.map(s => {
      const a = holdings.filter(h => h.sector === s), b = bench.filter(h => h.sector === s), wp = wsum(a) / Wp, wb = wsum(b) / Wb, own = a.length ? total(a) / wsum(a) : null, idx = b.length ? total(b) / wsum(b) : null, rp = own ?? idx, rb = idx ?? own;
      const out = {sector: s, wp, wb, rp: own, rb: idx, allocation: (wp - wb) * (rb - Rb), selection: wb * (rp - rb), interaction: (wp - wb) * (rp - rb)}; out.total = out.allocation + out.selection + out.interaction; return out;
    }).sort((a, b) => Math.abs(b.total) - Math.abs(a.total));
    const add = k => sum(rows.map(r => r[k])); return {Rp, Rb, active: Rp - Rb, rows, allocation: add('allocation'), selection: add('selection'), interaction: add('interaction')};
  }
  // Index members weighted by market value at the start of the period. Two listed classes of one company share its value.
  function indexWeights(rows, key, period) {
    const list = rows.filter(r => r[key] && finite(r[period]) && r[period] > -1), classes = new Map(); for (const r of list) { const k = r.cik || r.sym; classes.set(k, (classes.get(k) || 0) + 1); }
    const start = list.map(r => r.cap / classes.get(r.cik || r.sym) / (1 + r[period])), W = sum(start);
    return list.map((r, i) => ({sym: r.sym, name: r.name, sector: r.sector, weight: start[i] / W, ret: r[period]}));
  }
  const EPISODES = [
    {id: 'covid', name: 'Covid crash', from: '2020-02-19', to: '2020-03-23', why: 'Economies shut down; the fastest bear market on record'}, {id: 'rates', name: '2022 rate shock', from: '2022-01-03', to: '2022-10-12', why: 'Inflation and rapid Fed hikes hit stocks and bonds together'},
    {id: 'q418', name: 'Late-2018 sell-off', from: '2018-09-20', to: '2018-12-24', why: 'Fed tightening and trade tension'}, {id: 'svb', name: 'US regional bank run', from: '2023-03-08', to: '2023-03-13', why: 'Silicon Valley Bank failed in days'},
    {id: 'carry', name: 'Yen carry unwind', from: '2024-07-31', to: '2024-08-05', why: 'A Bank of Japan hike forced leveraged trades to close'}, {id: 'tariff', name: 'April 2025 tariff shock', from: '2025-04-02', to: '2025-04-08', why: 'New US tariffs were announced after the close on 2 April'},
    {id: 'rebound', name: 'Covid rebound', from: '2020-03-23', to: '2020-08-18', why: 'Stimulus and near-zero rates; the recovery case'}];
  const levelAt = (m, dates, d) => { let v = null; for (const x of dates) { if (x > d) break; const y = m.get(x); if (finite(y)) v = y; } return v; };
  // positions: [{sym, weight}]; series: Map(sym → Map(date → close)). A holding without prices in the window uses beta × benchmark, flagged.
  function replay(positions, series, ep, {bench = 'SPY', betas = {}} = {}) {
    const dates = [...(series.get(bench)?.keys() || [])].sort(); if (!dates.length || dates[0] > ep.from || dates.at(-1) < ep.to) return null;
    const move = s => { const m = series.get(s); if (!m) return null; const first = [...m.keys()].sort()[0]; if (!first || first > ep.from) return null; const a = levelAt(m, dates, ep.from), b = levelAt(m, dates, ep.to); return finite(a) && finite(b) && a > 0 ? b / a - 1 : null; };
    const b = move(bench), W = sum(positions.map(p => p.weight)); if (!finite(b) || !W) return null;
    const rows = positions.map(p => { const r = move(p.sym), proxy = r === null, beta = finite(betas[p.sym]) ? betas[p.sym] : 1; return {...p, weight: p.weight / W, ret: proxy ? Math.max(-1, beta * b) : r, proxy}; });
    // Worst point inside the window, holding the starting quantities.
    let worst = 0; for (const d of dates) { if (d < ep.from || d > ep.to) continue; let v = 0; for (const r of rows) { const m = series.get(r.sym), a = m && !r.proxy ? levelAt(m, dates, ep.from) : null, x = a ? levelAt(m, dates, d) / a - 1 : null, bx = levelAt(series.get(bench), dates, d) / levelAt(series.get(bench), dates, ep.from) - 1; v += r.weight * (x ?? Math.max(-1, (finite(betas[r.sym]) ? betas[r.sym] : 1) * bx)); } worst = Math.min(worst, v); }
    return {ep, ret: sum(rows.map(r => r.weight * r.ret)), bench: b, worst, rows: rows.map(r => ({...r, contribution: r.weight * r.ret})).sort((x, y) => x.contribution - y.contribution), proxied: rows.filter(r => r.proxy).map(r => r.sym)};
  }
  // The worst stretch of n trading days for these positions in the data available for all of them.
  function worstWindow(positions, series, n = 63) {
    const syms = positions.map(p => p.sym).filter(s => series.get(s)?.size > n * 2); if (!syms.length || syms.length < positions.length) return null;
    const dates = [...series.get(syms[0]).keys()].filter(d => syms.every(s => series.get(s).has(d))).sort(), W = sum(positions.map(p => p.weight)); if (dates.length < n * 2) return null;
    let best = null; for (let i = n; i < dates.length; i++) { const r = sum(positions.map(p => p.weight / W * (series.get(p.sym).get(dates[i]) / series.get(p.sym).get(dates[i - n]) - 1))); if (!best || r < best.ret) best = {ret: r, from: dates[i - n], to: dates[i]}; }
    return {...best, start: dates[0]};
  }

  /* ---------------------------------------- deal flow ---------------------------------------- */
  // Offer = cash + ratio × acquirer price. Implied odds: the market price as a blend of the offer and the price if the deal fails.
  function mergerSpread({price, cash = 0, ratio = 0, acquirer = 0, breakPrice, days: d, dividends = 0}) {
    const offer = (cash || 0) + (ratio || 0) * (acquirer || 0) + (dividends || 0); if (!finite(price) || price <= 0 || !(offer > 0)) return null;
    const gross = offer / price - 1, out = {offer, gross, dollars: offer - price, annual: finite(d) && d > 0 ? gross > -1 ? Math.pow(1 + gross, 365 / d) - 1 : null : null, simple: finite(d) && d > 0 ? gross * 365 / d : null};
    if (finite(breakPrice) && breakPrice > 0 && breakPrice < offer) { out.probability = Math.max(0, Math.min(1, (price - breakPrice) / (offer - breakPrice))); out.downside = breakPrice / price - 1; out.ratio = gross > 0 ? Math.abs(out.downside) / gross : null; }
    return out;
  }
  const STAGES = [
    [/^SC TO-T(\/A)?$/, 'Tender offer', 'A buyer is offering to purchase shares directly from holders'], [/^SC 14D9(\/A)?$/, 'Target’s response', 'The target’s board tells holders whether to accept an offer'], [/^(DEFM14A|DEFM14C)$/, 'Shareholder vote set', 'Final merger proxy: the vote date and full deal terms'],
    [/^(PREM14A|PREM14C|PRER14A)$/, 'Draft merger proxy', 'Preliminary proxy, under SEC review before the vote'], [/^(S-4|F-4)(\/A)?$/, 'Merger or exchange registration', 'New securities to be issued in a merger or an exchange offer'], [/^SC 13E3(\/A)?$/, 'Going private', 'An insider or controlling holder is buying out the rest'], [/^425$/, 'Deal communication', 'Presentations, letters and calls about a pending deal']];
  const filingURL = (cik, acc) => `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${acc.replace(/-/g, '')}/${acc}-index.htm`;
  const flat = f => Object.entries(f?.days || {}).flatMap(([day, rows]) => rows.map(([cik, name, form, , acc]) => ({day, cik, name, form, acc, tickers: f.tickers?.[cik] || [], url: filingURL(cik, acc)})));
  // Buyer and target usually file the same document, so companies that share a filing are one deal.
  function dealFilings(f) {
    const rows = flat(f).map(r => ({...r, stage: STAGES.findIndex(([re]) => re.test(r.form))})).filter(r => r.stage >= 0), parent = new Map(), find = x => { while (parent.get(x) !== x) x = parent.get(x); return x; };
    for (const r of rows) for (const k of ['c' + r.cik, 'a' + r.acc]) if (!parent.has(k)) parent.set(k, k);
    for (const r of rows) { const a = find('c' + r.cik), b = find('a' + r.acc); if (a !== b) parent.set(a, b); }
    const by = new Map();
    for (const r of rows) { const k = find('c' + r.cik); if (!by.has(k)) by.set(k, {parties: new Map(), filings: new Map()}); const e = by.get(k); e.parties.set(r.cik, {cik: r.cik, name: r.name, tickers: r.tickers}); if (!e.filings.has(r.acc)) e.filings.set(r.acc, r); }
    const shellCo = n => /\b(merger sub|acquisition sub|bidco|purchaser|parent,? (inc|llc|corp))\b/i.test(n);
    return [...by.values()].map(e => {
      const filings = [...e.filings.values()].sort((a, b) => b.day.localeCompare(a.day) || a.stage - b.stage), key = filings[0], stage = key.stage;
      const parties = [...e.parties.values()].sort((a, b) => Number(b.tickers.length > 0) - Number(a.tickers.length > 0) || Number(shellCo(a.name)) - Number(shellCo(b.name)) || a.name.localeCompare(b.name));
      return {parties, tickers: [...new Set(parties.map(p => p.tickers[0]).filter(Boolean))], name: parties[0].name, day: filings[0].day, stage, label: STAGES[stage][1], why: STAGES[stage][2], form: key.form, url: key.url, filings, count: filings.length};
    }).sort((a, b) => a.stage - b.stage || b.day.localeCompare(a.day) || a.name.localeCompare(b.name));
  }
  const shell = n => /\b(acquisition|blank check|spac)\b/i.test(n);
  function ipoFilings(f) {
    const by = new Map();
    for (const r of flat(f)) { const t = /^(S-1|F-1)$/.test(r.form) ? 'New registration' : /^(S-1|F-1)\/A$/.test(r.form) ? 'Updated registration' : r.form === '424B4' ? 'Final prospectus' : /^8-A12B$/.test(r.form) ? 'Exchange listing' : null; if (!t) continue; if (!by.has(r.cik)) by.set(r.cik, {...r, steps: [], spac: shell(r.name)}); by.get(r.cik).steps.push({day: r.day, form: r.form, label: t, url: r.url}); }
    // An exchange listing alone also covers funds and debt, so it only counts next to a registration.
    return [...by.values()].filter(e => e.steps.some(s => s.form !== '8-A12B')).map(e => { e.steps.sort((a, b) => b.day.localeCompare(a.day)); return {...e, day: e.steps[0].day, form: e.steps[0].form, label: e.steps[0].label, url: e.steps[0].url}; }).sort((a, b) => b.day.localeCompare(a.day) || a.name.localeCompare(b.name));
  }
  // The filing index can repeat a single accession under multiple co-issuers.
  // Form D reports one offering amount for that accession. A different accession
  // for the same issuer and day is a separate notice and must survive.
  function uniqueNotices(rows, key) {
    const used = new Set();
    return rows.filter(row => {
      const acc = row[key];
      if (!/^\d{10}-\d{2}-\d{6}$/.test(acc) || used.has(acc)) return false;
      used.add(acc);
      return true;
    });
  }
  const privateFilings = f => uniqueNotices(flat(f).filter(r => r.form === 'D'), 'acc').sort((a, b) => b.day.localeCompare(a.day));
  function privateRounds(d) {
    if (d?.version !== 1 || !Array.isArray(d.rounds) || !Array.isArray(d.fields)) return [];
    const index = d.fields.indexOf('accession');
    return uniqueNotices(d.rounds.filter(Array.isArray), index)
      .map(r => Object.fromEntries(d.fields.map((k, i) => [k, r[i]])))
      .filter(r => Number.isSafeInteger(r.cik) && r.cik > 0 && r.name && /^\d{4}-\d\d-\d\d$/.test(r.filed));
  }
  function issuerTimeline(sub, privateOffers) {
    const rows = [];
    for (const f of uniqueNotices(sub.filings, 'accession')) {
      const label = privateOffers
        ? ({'D': 'Offering notice', 'D/A': 'Amendment'})[f.form]
        : STAGES.find(([re]) => re.test(f.form))?.[1] ||
          (/^8-K(\/A)?$/.test(f.form) && (f.items || []).filter(i => ['2.01', '5.01'].includes(i.code))
            .map(i => i.code === '2.01' ? 'Acquisition or disposition' : 'Change in control').join(' · '));
      if (label) rows.push({...f, label, link: filingURL(sub.cik, f.accession)});
    }
    return rows.sort((a, b) => b.filed.localeCompare(a.filed) || b.accession.localeCompare(a.accession));
  }
  const fundLike = n => /\b(fund|funds|lp|l\.p\.|partners|capital|ventures|spv|series [a-z0-9]+ of|reit|trust|feeder|co-?invest\w*|opportunit(y|ies)|holdings llc|investors?)\b/i.test(n);

  return {finite, div, sum, mean, median, quantile, days, cagr, splitFactor, columns, trailing, METRICS, METRIC, metricSeries, MULTIPLES, valuationHistory, bandStats, dividendProfile, altman, piotroski, beneish, syntheticRating, isFinancial, XM, crossSection, percentileRank, rankAgainst, regression, cleanFacts, attribution, indexWeights, EPISODES, replay, worstWindow, mergerSpread, STAGES, dealFilings, ipoFilings, privateFilings, privateRounds, issuerTimeline, fundLike, shell, filingURL};
});
