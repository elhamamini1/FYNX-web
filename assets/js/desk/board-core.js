/* Market boards (/markets/stocks, /futures, /rates-bonds …): which instruments each page lists, and the small summary
 * row made from a published quote. Shared by the page (market-board.js) and the data job (scripts/refresh-terminal-markets.cjs).
 * Nothing is estimated: a value the source did not send stays null and shows as a dash. */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.FynxBoardCore = api;
})(typeof globalThis === 'undefined' ? this : globalThis, function () {
  'use strict';
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  // Some index feeds send 0 where they have no value.
  const real = v => finite(v) && v > 0 ? v : null;
  const round = (v, d) => finite(v) ? Math.round(v * 10 ** d) / 10 ** d : null;
  const g = (title, ...groups) => ({title, groups});
  const s = (title, ...symbols) => ({title, symbols});
  const BOARDS = {
    stocks: [g('Large US companies', 'Stocks')],
    indexes: [g('Americas', 'Americas'), g('Europe', 'Europe'), g('Asia-Pacific', 'Asia-Pacific'), g('Volatility', 'Volatility')],
    futures: [g('Stock index futures', 'Equity futures'), g('Energy', 'Energy'), g('Metals', 'Metals'), g('Agriculture', 'Agriculture'), g('Interest rate futures', 'Rate futures'), g('Currency and Bitcoin futures', 'Currency futures')],
    'rates-bonds': [g('US Treasury yields', 'Yields'), g('Treasury futures', 'Rate futures'), g('Bond funds', 'Bond funds'), s('Bond market volatility', '^MOVE')],
    currencies: [g('Major pairs', 'FX majors'), g('Cross rates', 'FX crosses'), g('Emerging markets', 'FX emerging'), g('Dollar index', 'Dollar')],
    commodities: [g('Energy', 'Energy'), g('Metals', 'Metals'), g('Agriculture', 'Agriculture'), s('Commodity funds', 'GLD', 'SLV', 'GDX', 'USO', 'UNG', 'DBA', 'COPX')],
    energy: [g('Oil, gas and fuels', 'Energy'), s('Energy funds', 'XLE', 'USO', 'UNG', 'ICLN', 'TAN', 'URA'), s('Energy companies', 'XOM', 'CVX'), s('Oil volatility', '^OVX')],
    sectors: [g('S&P 500 sectors', 'Sector funds'), g('Themes and industries', 'Thematic funds')],
    etfs: [g('US stock funds', 'Equity funds'), g('International funds', 'International funds'), g('Factor and size funds', 'Factor funds'), g('Bond funds', 'Bond funds'), s('Commodity, Bitcoin and property funds', 'GLD', 'SLV', 'GDX', 'USO', 'UNG', 'DBA', 'IBIT', 'VNQ'), g('Themes and industries', 'Thematic funds')]
  };
  const isYield = row => row.group === 'Yields';
  // Change over a number of sessions: percent for prices, basis points for yields.
  const change = (yields, now, then) => !(then > 0) ? null : yields ? round((now - then) * 100, 1) : round((now / then - 1) * 100, 2);
  const back = (closes, days, yields) => closes.length > days ? change(yields, closes.at(-1), closes.at(-1 - days)) : null;
  /* One published quote (with its daily closes) → one row. */
  function summary(q) {
    if (!q || typeof q.symbol !== 'string' || !real(q.price)) return null;
    const history = (Array.isArray(q.history) ? q.history : []).filter(r => Array.isArray(r) && /^\d{4}-\d{2}-\d{2}$/.test(r[0]) && real(r[1]));
    const yields = q.group === 'Yields', closes = history.map(r => r[1]), year = history.length ? history.at(-1)[0].slice(0, 4) : '';
    const before = history.filter(r => r[0] < year + '-01-01').at(-1);
    const low = real(q.low52) ?? (closes.length > 200 ? Math.min(...closes) : null), high = real(q.high52) ?? (closes.length > 200 ? Math.max(...closes) : null);
    return {symbol: q.symbol, name: String(q.name || q.symbol), group: String(q.group || ''), price: q.price, previous: real(q.previousClose),
      changePercent: finite(q.changePercent) ? q.changePercent : null, dayLow: real(q.dayLow), dayHigh: real(q.dayHigh), volume: real(q.volume), low52: low, high52: high,
      week: back(closes, 5, yields), month: back(closes, 21, yields), ytd: before ? change(yields, closes.at(-1), before[1]) : null,
      spark: closes.slice(-30), asOf: q.asOf || null, stale: q.stale === true || q.status === 'stale'};
  }
  const listed = new Set(Object.values(BOARDS).flat().flatMap(x => x.groups || [])), singles = new Set(Object.values(BOARDS).flat().flatMap(x => x.symbols || []));
  /* The whole snapshot → boards.json: every listed instrument once, without the long price history. */
  const snapshot = quotes => Object.values(quotes || {}).filter(q => listed.has(q.group) || singles.has(q.symbol)).map(summary).filter(Boolean);
  function sections(key, rows) {
    return (BOARDS[key] || []).map(part => ({title: part.title, rows: part.groups ? rows.filter(r => part.groups.includes(r.group)) : part.symbols.map(id => rows.find(r => r.symbol === id)).filter(Boolean)})).filter(x => x.rows.length);
  }
  /* The day's move: percent for prices, basis points for yields. */
  const move = row => isYield(row) ? {value: finite(row.previous) ? round((row.price - row.previous) * 100, 1) : null, unit: 'bp'} : {value: row.changePercent, unit: '%'};
  const position = row => finite(row.low52) && finite(row.high52) && row.high52 > row.low52 ? Math.max(0, Math.min(100, (row.price - row.low52) / (row.high52 - row.low52) * 100)) : null;
  function sort(rows, key, dir) {
    const value = r => key === 'name' ? r.name.toLowerCase() : key === 'move' ? move(r).value : r[key];
    return [...rows].sort((a, b) => { const x = value(a), y = value(b); if (x == null || y == null) return (x == null) - (y == null); return (x < y ? -1 : x > y ? 1 : 0) * dir; });
  }
  return {BOARDS, finite, summary, snapshot, sections, move, position, sort, isYield};
});
