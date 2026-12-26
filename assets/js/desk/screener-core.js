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
    return {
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
    return (scan?.stocks?.rows || []).map(r => { const cap = r[5] > 0 ? r[5] : null; return {kind: 'stock', symbol: r[0], name: r[1], price: r[2], change: r[3], volume: r[4], cap, sector: r[6] || 'Not classified', industry: r[7] || '', country: r[8] || '', themes: r[10] || [], facts: facts[r[0]] || null, ...ratios(facts[r[0]], cap)}; });
  }
  const etfs = scan => (scan?.etfs?.rows || []).map(r => ({kind: 'etf', symbol: r[0], name: r[1], price: r[2], change: r[3], year: r[4], themes: r[5] || []}));
  const RANGES = ['price', 'change', 'year', 'growth', 'margin', 'pe', 'debtEquity', 'yield'];
  function filter(rows, f) {
    const q = String(f.q || '').trim().toLowerCase(), cap = CAPS.find(c => c[0] === f.cap);
    return rows.filter(r => {
      if (q && !(r.symbol.toLowerCase().startsWith(q) || r.name.toLowerCase().includes(q))) return false;
      if (f.sector && r.sector !== f.sector) return false;
      if (f.theme && !r.themes.includes(f.theme)) return false;
      if (cap && !(finite(r.cap) && r.cap >= cap[2] && r.cap < cap[3])) return false;
      for (const key of RANGES) for (const [side, ok] of [['Min', (v, n) => v >= n], ['Max', (v, n) => v <= n]]) {
        const limit = f[key + side];
        if (finite(limit) && !(finite(r[key]) && ok(r[key], limit))) return false;
      }
      return true;
    });
  }
  // Missing values always sort last, in both directions.
  function sort(rows, key, dir = -1) {
    const text = key === 'symbol' || key === 'name' || key === 'sector';
    return [...rows].sort((a, b) => { const x = a[key], y = b[key];
      if (text) return dir * String(x || '').localeCompare(String(y || ''));
      if (!finite(x) || !finite(y)) return finite(y) - finite(x);
      return dir * (x - y) || a.symbol.localeCompare(b.symbol); });
  }
  return {CAPS, RANGES, ratios, stocks, etfs, filter, sort};
});
