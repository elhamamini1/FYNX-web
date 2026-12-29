/* FYNX Screener: pure filtering over the published whole-market snapshot (scanner.json) and, when available,
 * annual figures from SEC XBRL frames (fundamentals.json). A missing figure never passes a filter that needs it. */
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.FynxScreener = api; })(typeof globalThis === 'undefined' ? this : globalThis, function () {
  'use strict';
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const CAPS = [['mega', 'Mega (over $200B)', 2e11, Infinity], ['large', 'Large ($10B to $200B)', 1e10, 2e11], ['mid', 'Mid ($2B to $10B)', 2e9, 1e10], ['small', 'Small ($300M to $2B)', 3e8, 2e9], ['micro', 'Micro (under $300M)', 0, 3e8]];
  // Annual ratios. Undefined cases (loss-making P/E, negative equity) are null, never zero.
  function ratios(f, cap) {
    if (!f) return {};
    const div = (a, b) => finite(a) && finite(b) && b > 0 ? a / b : null;
    const million = n => finite(n) ? n / 1e6 : null;
    const pct = (a, b) => finite(div(a, b)) ? a / b * 100 : null;
    return {
      salesM: million(f.revenue), priorSalesM: million(f.revenuePrior), incomeM: million(f.netIncome),
      bookM: million(f.equity), debtM: million(f.debt), dividendsM: million(f.dividends),
      ps: cap > 0 ? div(cap, f.revenue) : null,
      pb: cap > 0 ? div(cap, f.equity) : null,
      earningsYield: pct(f.netIncome, cap), endRoe: pct(f.netIncome, f.equity),
      growth: finite(f.revenue) && f.revenuePrior > 0 ? (f.revenue / f.revenuePrior - 1) * 100 : null,
      margin: finite(f.netIncome) && f.revenue > 0 ? f.netIncome / f.revenue * 100 : null,
      pe: f.netIncome > 0 && cap > 0 ? cap / f.netIncome : null,
      debtEquity: div(f.debt, f.equity),
      yield: finite(f.dividends) && f.dividends >= 0 && cap > 0 ? f.dividends / cap * 100 : null
    };
  }
  // A few companies file their profit in the wrong unit, a thousand times too large or more. Over $10B, and more than five
  // times both sales and equity, is treated as unknown. The same rule runs when the file is made (refresh-fundamentals.cjs).
  const checked = f => f && Math.abs(f.netIncome) > 1e10 && Math.abs(f.netIncome) > 5 * Math.max(f.revenue || 0, Math.abs(f.equity || 0)) ? {...f, netIncome: null} : f;
  function stocks(scan, fundamentals) {
    const source = fundamentals?.companies || {}, facts = Object.fromEntries((scan?.stocks?.rows || []).map(r => [r[0], checked(source[r[0]])]).filter(r => r[1]));
    return (scan?.stocks?.rows || []).map(r => { const cap = r[5] > 0 ? r[5] : null; return {kind: 'stock', symbol: r[0], name: r[1], price: r[2], change: r[3], volume: r[4], cap, marketM: finite(cap) ? cap / 1e6 : null, ipo: r[9], sector: r[6] || 'Not classified', industry: r[7] || '', country: r[8] || '', themes: r[10] || [], facts: facts[r[0]] || null, ...ratios(facts[r[0]], cap)}; });
  }
  const etfs = scan => (scan?.etfs?.rows || []).map(r => ({kind: 'etf', symbol: r[0], name: r[1], price: r[2], change: r[3], year: r[4], themes: r[5] || []}));
  const LISTING = {marketM: 'Market value ($M)', volume: 'Volume', ipo: 'IPO year'};
  const ANNUAL = {ps: 'Price / sales', pb: 'Price / book', earningsYield: 'Earnings yield (%)', endRoe: 'Profit / ending equity (%)',
    salesM: 'Revenue ($M)', priorSalesM: 'Prior revenue ($M)', incomeM: 'Net income ($M)', bookM: 'Equity ($M)',
    debtM: 'Debt ($M)', dividendsM: 'Dividends ($M)', marginRank: 'Sector margin percentile', growthRank: 'Sector growth percentile',
    peRank: 'Sector P/E percentile'};
  const FUND = {fundAssets:'Fund series assets ($M)',fundFlow:'3-month net flows ($M)',fundReturn:'Class total return, 3 months (%)'};
  const ETF_RISK = {volatility:'Annualized volatility (%)',drawdown:'Max drawdown (%)',tracking:'Tracking error vs. SPY (%)',beta:'Beta vs. SPY'};
  const TECHNICAL = {week: '5 sessions (%)', month: '21 sessions (%)', ma50: 'vs. 50-day SMA (%)', ma200: 'vs. 200-day SMA (%)', rsi: 'RSI (14)'};
  const RANGES = ['price', 'change', 'year', 'growth', 'margin', 'pe', 'debtEquity', 'yield', ...Object.keys(LISTING), ...Object.keys(ANNUAL), ...Object.keys(TECHNICAL), ...Object.keys(ETF_RISK), ...Object.keys(FUND)];
  // Midranks on all valid observations before filtering. Missing fields do not rank.
  function sectorRanks(rows) {
    const groups = new Map();
    for (const r of rows) {
      if (!r.sector || r.sector === 'Not classified') continue;
      if (!groups.has(r.sector)) groups.set(r.sector, []);
      groups.get(r.sector).push(r);
    }
    for (const group of groups.values()) for (const field of ['margin', 'growth', 'pe']) {
      const peers = group.filter(r => finite(r[field])).sort((a,b) => a[field] - b[field]);
      if (peers.length < 5) continue;
      for (let i = 0, j; i < peers.length; i = j) {
        j = i + 1;
        while (j < peers.length && peers[i][field] === peers[j][field]) j++;
        // Equivalent to Terminal percentileRank on this cohort, using one pass per sector.
        const rank = 100 * (i + j) / (2 * peers.length);
        for (let k = i; k < j; k++) peers[k][field + 'Rank'] = rank;
      }
    }
    return rows;
  }
  function filter(rows, f) {
    const q = String(f.q || '').trim().toLowerCase(), cap = CAPS.find(c => c[0] === f.cap);
    const ranges = RANGES.filter(k => finite(f[k+'Min']) || finite(f[k+'Max']));
    return rows.filter(r => {
      if (q && !(r.symbol.toLowerCase().startsWith(q) || r.name.toLowerCase().includes(q))) return false;
      if (f.sector && r.sector !== f.sector) return false;
      if (f.country && r.country !== f.country) return false;
      if (f.industry && r.industry !== f.industry) return false;
      if (f.theme && !r.themes.includes(f.theme)) return false;
      if (cap && !(finite(r.cap) && r.cap >= cap[2] && r.cap < cap[3])) return false;
      for (const key of ranges) for (const [side, ok] of [['Min', (v, n) => v >= n], ['Max', (v, n) => v <= n]]) {
        const limit = f[key + side];
        if (finite(limit) && !(finite(r[key]) && ok(r[key], limit))) return false;
      }
      return true;
    });
  }
  // Missing values always sort last, in both directions.
  function sort(rows, key, dir = -1) {
    const text = ['symbol','name','sector','country','industry','reportDate'].includes(key);
    return [...rows].sort((a, b) => { const x = a[key], y = b[key];
      if (text) return !x || !y ? Number(!x) - Number(!y) : dir * String(x).localeCompare(String(y));
      if (!finite(x) || !finite(y)) return finite(y) - finite(x);
      return dir * (x - y) || a.symbol.localeCompare(b.symbol); });
  }
  function etfHistory(row, catalog, lab) {
    const asset=catalog.get(row.symbol), spy=catalog.get('SPY');
    if(!asset||!spy||asset.stale||spy.stale)return {};
    const dates=[...spy.prices.keys()].sort();
    const result={prices:dates.map(day=>asset.prices.get(day)??null)};
    if(dates.length<127 || Date.parse(dates.at(-1))>Date.now() || !dates.slice(-127).every(d=>asset.prices.has(d)))return result;
    const run=lab.simulate(catalog,{text:row.symbol,benchmark:'SPY',window:'126',cycle:'hold',bps:0});
    if(run.short||run.gap||run.newer)return result;
    const {drawdown,volatility,tracking,beta}=run.risk;
    return {...result,drawdown:drawdown*100,volatility:finite(volatility)?volatility*100:null,tracking:finite(tracking)?tracking*100:null,beta};
  }
  return {CAPS, RANGES, LISTING, ANNUAL, TECHNICAL, ETF_RISK, FUND, etfHistory, sectorRanks, ratios, stocks, etfs, filter, sort};
});
