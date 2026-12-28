/* Pure selectors for the fund screen and options schedule. Keep missing observations out of rankings. */
(function (root, make) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.FynxFundCalendar = make();
})(globalThis, function () {
  'use strict';
  const finite = Number.isFinite;
  function rank(rows, key, direction = -1) {
    return rows.filter(r => finite(r[key])).sort((a, b) => direction * (a[key] - b[key]) || a.name.localeCompare(b.name));
  }
  function portfolios(snapshot) {
    return snapshot.rows.map(([name, assets, flow, date, cik, filing, classes]) => ({
      name, assets, flow, date, cik, filing, classes, tickers: Object.keys(classes)
    })).filter(r => r.name && r.tickers.length && finite(r.assets) && r.assets > 0);
  }
  function mutual(rows, {search = '', date, size = 0, trend, order, top} = {}) {
    const q = search.trim().toUpperCase();
    const matches = rows.filter(r => (!q || r.name.toUpperCase().includes(q) || r.tickers.some(t => t.includes(q)))
      && (!date || date === r.date) && r.assets >= size
      && (!trend || (finite(r.flow) && (trend === 'in' ? r.flow > 0 : r.flow < 0))));
    if (top) return rank(matches, 'assets').slice(0, 25);
    if (order === 'name') return matches.sort((a, b) => a.name.localeCompare(b.name));
    if (order === 'in' || order === 'out') return rank(matches, 'flow', order === 'in' ? -1 : 1);
    return rank(matches, 'assets');
  }
  const strategies = [
    ['US stock indexes', ['SPY', 'QQQ', 'DIA', 'IWM', 'VTI'], 'Compare large companies, smaller companies and the wider US market.'],
    ['Weighting and factors', ['RSP', 'MTUM', 'QUAL', 'VLUE', 'USMV'], 'Check how equal weighting, momentum, quality, value and lower volatility differ from the benchmark.'],
    ['International exposure', ['EFA', 'VEA', 'VWO'], 'Compare developed and emerging markets. Currency movements can affect the US dollar price.'],
    ['Bond exposure', ['AGG', 'SHY', 'IEF', 'TLT', 'HYG'], 'Compare bond funds across maturities and credit exposures. This price view omits interest distributions.']
  ];
  function etfs(source) {
    return source.etfs.rows.map(([symbol, name, price, day, year, themes]) => ({
      symbol, name, price, day, year, themes: Array.isArray(themes) ? themes : []
    })).filter(r => /^[A-Z]{1,5}$/.test(r.symbol) && r.name && finite(r.price) && r.price > 0);
  }
  function leaders(rows, period, theme) {
    return rank(rows.filter(r => !theme || r.themes.includes(theme)), period).slice(0, 25);
  }
  function compare(rows, ids, base, period) {
    const benchmark = rows.find(r => r.symbol === base)?.[period];
    return ids.map(id => rows.find(r => r.symbol === id)).filter(Boolean).map(r => ({
      ...r, gap: finite(benchmark) && finite(r[period]) ? r[period] - benchmark : null
    }));
  }

  // OCC memos 57897 and 60537. Do not extrapolate past the published schedules.
  const schedules = {2026: [16, 20, 20, 17, 15, 18, 17, 21, 18, 16, 20, 18],
    2027: [15, 19, 19, 16, 21, 17, 16, 20, 17, 15, 19, 17]};
  const monthlies = Object.entries(schedules).flatMap(([year, days]) =>
    days.map((day, i) => year + '-' + String(i + 1).padStart(2, '0') + '-' + day));
  function eastern(now = new Date()) {
    return new Intl.DateTimeFormat('sv-SE', {timeZone: 'America/New_York', dateStyle: 'short'}).format(now);
  }
  function expirations(source, {view = 'all', symbol, period, today = eastern()} = {}) {
    const groups = new Map();
    function row(date) {
      if (!groups.has(date)) groups.set(date, {date, monthly: monthlies.includes(date), listings: []});
      return groups.get(date);
    }
    if (view !== 'listed' && !symbol) monthlies.forEach(row);
    if (view !== 'monthly') for (const [id, chain] of Object.entries(source?.underlyings || {})) {
      if ((symbol && symbol !== id) || !/^[A-Z]{1,6}$/.test(id) || !Array.isArray(chain?.expiries)) continue;
      for (const {date} of chain.expiries.slice(0, 10)) {
        if (!/^\d{4}-\d\d-\d\d$/.test(date) || !finite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) continue;
        const group = row(date);
        if (!group.listings.some(x => x.id === id)) group.listings.push({id, asOf: chain.asOf, stale: chain.status === 'stale'});
      }
    }
    return [...groups.values()].filter(r => period ? r.date.startsWith(period) : r.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date));
  }
  function calendar(rows, now = new Date()) {
    const stamp = now.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FYNX//Options calendar//EN'];
    for (const {date, monthly, listings} of rows) {
      const day = date.replaceAll('-', ''), names = listings.map(x => x.id).sort().join(' ');
      lines.push('BEGIN:VEVENT', 'UID:options-' + day + '@fynxnews.com', 'DTSTAMP:' + stamp,
        'DTSTART;VALUE=DATE:' + day, 'TRANSP:TRANSPARENT',
        'SUMMARY:FYNX ' + (monthly ? 'monthly ' : '') + 'options expiration' + (names ? ' - ' + names : ''),
        'DESCRIPTION:Confirm deadlines with your broker. Dates can change.',
        'URL:https://fynxnews.com/markets/options-calendar', 'END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    // ASCII event fields only, so a folded line is always within the 75-octet limit.
    return lines.map(line => line.match(/.{1,72}/g).join('\r\n ')).join('\r\n') + '\r\n';
  }
  return {portfolios, mutual, strategies, etfs, leaders, compare, monthlies, eastern, expirations, calendar};
});
