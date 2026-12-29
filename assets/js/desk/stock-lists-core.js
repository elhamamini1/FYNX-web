/* Public delayed snapshots only. A price window is usable only if every session is present. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./discovery-core.js'));
  else root.FynxStockLists = factory(root.FynxDiscoveryCore);
})(globalThis, function (discovery) {
  'use strict';
  const {move} = discovery;
  const valid = v => Number.isFinite(v) && v > 0;
  const complete = (xs, n) => xs.length >= n && xs.slice(-n).every(valid);
  const by = k => (a, b) => b[k] - a[k] || a.symbol.localeCompare(b.symbol);
  const ranked = (rows, key, limit) => rows.filter(r => Number.isFinite(r[key])).sort(by(key)).slice(0, limit);
  const seven = new Set(['AAPL', 'AMZN', 'GOOGL', 'META', 'MSFT', 'NVDA', 'TSLA']);

  // An equal initial investment in each covered listing. Dividends and
  // subsequent rebalancing are excluded. Never fill holes or use a shifting basket.
  function basket(hist) {
    const members = (hist.indices?.sp500 || []).map(id => hist.prices[id]).filter(xs =>
      Array.isArray(xs) && xs.length === hist.dates.length && complete(xs, 64));
    if (members.length < 400) return null;
    const values = Array(64).fill(0);
    for (const xs of members) xs.slice(-64).forEach((p, i) => { values[i] += p / xs.at(-64) / members.length; });
    return {values, size:members.length};
  }

  function measure(xs, benchmark) {
    if (!complete(xs, 1)) return {};
    const last = xs.at(-1), change = n => complete(xs, n+1) ? move(last, xs.at(-n-1)) : null;
    const high = complete(xs, 21) ? Math.max(...xs.slice(-21,-1)) : null;
    const ma = n => complete(xs,n) ? move(last, xs.slice(-n).reduce((sum,v) => sum+v,0)/n) : null;
    const relative = benchmark && complete(xs,64)
      ? xs.slice(-64).map((v,i) => v / xs.at(-64) / benchmark.values[i]) : null;
    return {
      last, day:change(1), week:change(5), quarter:change(63), long:change(200),
      previous:complete(xs,69) ? move(xs.at(-6), xs.at(-69)) : null,
      ma50:ma(50), ma200:ma(200), high, gap:move(last,high), series:xs.slice(-22),
      relative, newPeak:relative && relative.at(-1) > Math.max(...relative.slice(0,-1)),
      excess:relative ? move(relative.at(-1),relative[0]) : null
    };
  }

  // A point is [observation UTC, EPS, estimate count, scheduled report day].
  // Older feeds only kept the first EPS and latest row. Reconstruct just those
  // endpoints without projecting today's analyst count or date into the past.
  function revisionSeries(row, asOf) {
    const points = new Map(), start = Date.parse(row.firstSeen), end = Date.parse(asOf);
    const add = (at, eps, count, date) => {
      const time = Date.parse(at);
      if (!(time >= start && time <= end) || !Number.isFinite(eps)) return;
      points.set(time, [at, eps, Number.isInteger(count) && count > 0 ? count : null,
        /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null]);
    };
    add(row.firstSeen, row.initial);
    for (const point of row.observations || []) if (Array.isArray(point)) add(...point);
    add(asOf, row.epsForecast, row.estimates, row.date);
    const series = [...points.values()].sort((a,b) => Date.parse(a[0]) - Date.parse(b[0]));
    return series.length > 48 ? [series[0], ...series.slice(-47)] : series;
  }

  function screens(scan, hist) {
    const year = Number(scan.stocks.asOf.slice(0,4));
    const prices = hist?.prices && hist?.dates?.length ? hist : null;
    const benchmark = prices && basket(prices);
    const rows = scan.stocks.rows.map(([symbol,name,quote,change,volume,cap,sector,,,ipo]) => {
      const xs = prices?.prices[symbol.replace('.', '-')];
      return {symbol,name,quote,change,volume,cap,sector:sector || 'Unclassified',ipo,
        ...(xs && xs.length === prices.dates.length ? measure(xs,benchmark) : {})};
    });
    const index = new Map(rows.map(r => [r.symbol, r]));
    const eligible = rows.filter(r => r.quarter > 0);
    const leaders = ranked(eligible, 'quarter', 50);
    const sectors = new Map();
    for (const r of eligible) {
      if (r.sector === 'Unclassified') continue;
      if (!sectors.has(r.sector)) sectors.set(r.sector, []);
      sectors.get(r.sector).push(r);
    }
    const sector = [...sectors.keys()].sort().flatMap(k => ranked(sectors.get(k), 'quarter', 3));
    const stable = rows.filter(r => Number.isFinite(r.previous));
    const before = ranked(stable.filter(r => r.previous > 0), 'previous', 50);
    const after = ranked(stable.filter(r => r.quarter > 0), 'quarter', 50);
    const changes = [...after.filter(r => !before.includes(r)).map(r => ({...r, action:'Entered'})),
      ...before.filter(r => !after.includes(r)).map(r => ({...r, action:'Left'}))];
    const spotlight = ranked(leaders.filter(r => valid(r.volume) && valid(r.quote))
      .map(r => ({...r, traded:r.volume * r.quote})), 'traded', 1);
    const lists = {
      leaders, sector, spotlight, changes,
      large:ranked(eligible.filter(r => r.cap >= 1e10), 'quarter', 20),
      long:ranked(eligible.filter(r => r.long > 0 && r.ma200 > 0), 'long', 50),
      ipo:ranked(rows.filter(r => Number.isInteger(r.ipo) && r.ipo >= year-1 && r.ipo <= year && r.change > 0), 'change', 25),
      seven:ranked(rows.filter(r => seven.has(r.symbol)), 'cap'),
      breakouts:ranked(rows.filter(r => r.gap > 0), 'gap'),
      near:ranked(rows.filter(r => Number.isFinite(r.gap) && r.last <= r.high && r.last >= 0.98 * r.high), 'gap'),
      swings:ranked(eligible.filter(r => r.ma50 > 0 && r.week < 0 && r.gap >= -8 && r.gap < -2), 'quarter'),
      relative:ranked(rows.filter(r => r.newPeak), 'excess'),
      weekly:ranked(rows.filter(r => Number.isFinite(r.week)).map(r => ({...r, magnitude:Math.abs(r.week)})), 'magnitude')
    };
    for (const key of ['short','pre','post','revisions']) {
      const merged = (hist?.lists?.[key]?.rows || []).flatMap(extra => {
        const stock = index.get(extra.symbol);
        return stock ? [{...stock,...extra}] : [];
      });
      if (key === 'short') lists[key] = merged;
      else if (key === 'revisions') {
        const now = hist?.lists?.revisions?.asOf;
        lists[key] = merged.map(r => ({...r, observations:revisionSeries(r,now), delta:Date.parse(r.firstSeen) < Date.parse(now) && Number.isFinite(r.epsForecast)
          && Number.isFinite(r.initial) ? +(r.epsForecast - r.initial).toFixed(4) : null}))
          .sort((a,b) => (a.delta === null) - (b.delta === null) || by('delta')(a,b));
      } else {
        lists[key] = ranked(merged.filter(r => valid(r.price) && valid(r.base))
          .map(r => ({...r, extended:move(r.price,r.base), magnitude:Math.abs(move(r.price,r.base))})), 'magnitude');
      }
    }
    return {lists, basketSize:benchmark?.size || 0, matched:rows.filter(r => valid(r.last)).length};
  }
  return {screens, measure, basket, revisionSeries};
});
