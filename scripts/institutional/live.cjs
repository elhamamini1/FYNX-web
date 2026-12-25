'use strict';
/* The two files behind the dashboard and My Note. Both are rebuilt on every run and published to the institutional-data branch. */
const C = require('./calendar.cjs'), S = require('./signals.cjs');
const {SOURCES} = require('./facts.cjs');
const finite = v => typeof v === 'number' && Number.isFinite(v), r = (v, d = 2) => finite(v) ? Number(v.toFixed(d)) : null;
const GROUPS = {
  Stocks: ['^GSPC', '^IXIC', '^DJI', '^RUT', '^STOXX50E', '^FTSE', '^GDAXI', '^N225', '^HSI', '000001.SS', '^AXJO', '^KS11'], Futures: ['ES=F', 'NQ=F', 'YM=F', 'RTY=F'], Rates: ['^IRX', '^FVX', '^TNX', '^TYX', 'TLT', 'LQD', 'HYG'],
  Currencies: ['DX-Y.NYB', 'EURUSD=X', 'JPY=X', 'GBPUSD=X', 'CHF=X', 'AUDUSD=X', 'CAD=X', 'CNY=X'], Commodities: ['CL=F', 'BZ=F', 'NG=F', 'GC=F', 'SI=F', 'HG=F', 'ZC=F', 'ZW=F'], Crypto: ['BTC-USD', 'ETH-USD', 'SOL-USD', 'XRP-USD'], Volatility: ['^VIX', '^VIX3M', '^VXN', '^MOVE', '^OVX']
};
const row = q => ({s: q.symbol, n: q.name, k: q.kind, g: q.group, p: q.price, d: r(q.change), w: r(q.w1), m: r(q.m1), q: r(q.m3), y: r(q.ytd), at: q.at, ...(q.since ? {since: q.since} : {}), ...(q.stale ? {stale: true} : {})});
const CROSS = [['^GSPC', 'S&P 500'], ['^STOXX50E', 'Euro Stoxx 50'], ['^N225', 'Nikkei 225'], ['TLT', 'Long Treasuries'], ['HYG', 'High-yield bonds'], ['DX-Y.NYB', 'Dollar index'], ['GC=F', 'Gold'], ['CL=F', 'WTI crude'], ['HG=F', 'Copper'], ['BTC-USD', 'Bitcoin']];
function dashboard(f, s, config, now) {
  const pick = list => list.map(x => f.quotes[x]).filter(Boolean).map(row), sent = f.sentiment;
  return {version: 1, generatedAt: new Date(now).toISOString(), collectedAt: f.collectedAt, session: f.session, markets: Object.fromEntries(Object.entries(GROUPS).map(([k, v]) => [k, pick(v)])),
    cross: CROSS.map(([x, name]) => f.quotes[x] && !f.quotes[x].stale ? {...row(f.quotes[x]), n: name} : null).filter(Boolean),
    sectors: s.sectors ? s.sectors.rows.map(x => ({s: x.symbol, n: x.name, d: r(x.change), w: r(x.w1), m: r(x.m1), q: r(x.m3), state: x.state, up: x.up, of: x.count})) : [],
    regime: s.regime ? {label: s.regime.label, score: s.regime.score, sessions: s.regime.sessions, vix: r(s.regime.vix), breadth: r(s.regime.breadth, 1)} : null,
    sentiment: sent && finite(sent.score) ? {score: r(sent.score, 0), label: sent.label, asOf: sent.asOf, week: r(sent.week?.score, 0), month: r(sent.month?.score, 0), history: sent.history.slice(-126).map(x => [x[0], r(x[1], 0)]), parts: sent.indicators.map(i => ({n: i.name, v: r(i.score, 0), l: i.label}))} : null,
    breadth: s.breadth ? {up: s.breadth.up, down: s.breadth.down, of: s.breadth.count} : null,
    fed: s.policy?.odds ? {meeting: s.policy.odds.meeting, lead: s.policy.odds.lead, weight: r(s.policy.odds[s.policy.odds.lead], 0), from: s.policy.from, to: s.policy.to} : null,
    catalysts: S.catalysts(f, now, now + 21 * 864e5).filter(e => !(e.kind === 'Market hours' && e.day === C.eastern(now).date)).sort((a, b) => b.rank - a.rank).slice(0, 14).sort((a, b) => a.day.localeCompare(b.day) || (a.t || 0) - (b.t || 0)).map(e => ({t: e.t, day: e.day, title: e.title, kind: e.kind, forecast: e.forecast || null, previous: e.previous || null, ...(e.symbol ? {symbol: e.symbol} : {})})),
    calendarTo: f.calendarTo, schedule: C.upcoming(config, now, 7).map(x => ({product: x.product, date: x.date, due: new Date(x.due).toISOString()})),
    sources: ['yahoo', 'treasury', 'nyfed', 'forexfactory', 'nasdaq', 'centralbanks'].map(k => ({id: k, name: SOURCES[k].name, timing: SOURCES[k].timing})), gaps: f.gaps.slice(0, 12)};
}
/* One row per instrument for My Note: prices, trend, sensitivity, dates and filings. Members only, so the workflow seals it. */
function personal(f, s, now) {
  const base = f.history, spx = f.quotes['^GSPC'], tnx = f.quotes['^TNX'], out = {}, market = new Map(spx.history), rate = new Map(tnx?.history || []);
  const measure = history => {
    const days = history.filter(([d]) => market.has(d)).slice(-121); if (days.length < 61) return {};
    const x = [], y = [], z = [], w = []; for (let i = 1; i < days.length; i++) { const [d, v] = days[i], [e, u] = days[i - 1], a = v / u - 1, b = market.get(d) / market.get(e) - 1; x.push(a); y.push(b); if (rate.has(d) && rate.has(e)) { z.push(a); w.push(rate.get(d) - rate.get(e)); } }
    const my = S.mean(y), mx = S.mean(x), cov = x.reduce((n, v, i) => n + (v - mx) * (y[i] - my), 0), vr = y.reduce((n, v) => n + (v - my) ** 2, 0);
    return {beta: r(cov / vr), rate: z.length > 50 ? r(S.correlation(z, w)) : null, vol: r(S.sd(x.slice(-20)) * Math.sqrt(252) * 100, 0)};
  };
  const events = Object.fromEntries(f.earnings.map(e => [e.symbol, {date: e.date, time: e.time}])), insider = Object.fromEntries((f.filings?.insider || []).map(i => [i.ticker, i.count])), books = f.fundamentals?.companies || {};
  const over = (v, n) => v.length > n ? r((v.at(-1) / v.at(-1 - n) - 1) * 100) : null, avg = (v, n) => v.length >= n ? S.mean(v.slice(-n)) : null;
  if (base?.dates?.at(-1) === f.session) for (const [symbol, prices] of Object.entries(base.prices)) {
    if (symbol.includes('undefined')) continue; const history = base.dates.map((d, i) => [d, prices[i]]).filter(x => finite(x[1]) && x[1] > 0); if (history.length < 30 || history.at(-1)[0] !== f.session) continue;
    const v = history.map(x => x[1]), info = f.info[symbol], b = books[symbol], year = history.filter(x => x[0] < f.session.slice(0, 4) + '-01-01').at(-1);
    const m50 = avg(v, 50), m200 = avg(v, 200);
    out[symbol] = {n: info?.n || symbol, g: 'Stock', ...(info?.sec ? {sec: info.sec} : {}), p: v.at(-1), d: over(v, 1), w: over(v, 5), m: over(v, 21), q: over(v, 63), y: year ? r((v.at(-1) / year[1] - 1) * 100) : null, a50: m50 ? r(m50) : null, a200: m200 ? r(m200) : null, hi: r(Math.max(...v)), lo: r(Math.min(...v)), ...measure(history), at: f.session,
      ...(events[symbol] ? {er: events[symbol]} : {}), ...(insider[symbol] ? {f4: insider[symbol]} : {}), ...(f.filings?.events[symbol] ? {k8: f.filings.events[symbol].at(-1)} : {}), ...(b?.revenue > 0 && b.revenuePrior > 0 ? {rg: r((b.revenue / b.revenuePrior - 1) * 100, 1)} : {}), ...(b?.revenue > 0 && finite(b.netIncome) ? {nm: r(b.netIncome / b.revenue * 100, 1)} : {})};
  }
  const TYPE = {Crypto: 'Crypto', 'FX majors': 'Currency', 'FX crosses': 'Currency', 'FX emerging': 'Currency', Energy: 'Commodity', Metals: 'Commodity', Agriculture: 'Commodity', Stocks: 'Stock'};
  for (const q of Object.values(f.quotes)) {
    const type = TYPE[q.group] || (/funds$/.test(q.group) ? 'Fund' : /^(?:Americas|Europe|Asia-Pacific)$/.test(q.group) ? 'Index' : null); if (!type || q.stale || out[q.symbol] && type === 'Stock') continue;
    out[q.symbol] = {n: q.name, g: type, p: q.price, d: r(q.change), w: r(q.w1), m: r(q.m1), q: r(q.m3), y: r(q.ytd), a50: r(q.ma50, 4), a200: r(q.ma200, 4), hi: r(q.high52, 4), lo: r(q.low52, 4), ...measure(q.history), at: q.at, ...(q.since ? {since: q.since} : {}), ...(events[q.symbol] ? {er: events[q.symbol]} : {})};
  }
  const tidy = list => list.filter(e => !(e.kind === 'Market hours' && e.day <= f.session)).map(e => ({day: e.day, t: e.t, title: e.title, kind: e.kind, rank: e.rank, ...(e.symbol ? {symbol: e.symbol} : {})}));
  return {version: 1, generatedAt: new Date(now).toISOString(), collectedAt: f.collectedAt, session: f.session, assets: out, catalysts: tidy(S.catalysts(f, now, now + 35 * 864e5)), calendarTo: f.calendarTo, earningsTo: f.earningsTo,
    market: {spx: {p: spx.price, d: r(spx.change), w: r(spx.w1), m: r(spx.m1), y: r(spx.ytd)}, ten: tnx ? {p: tnx.price, d: r(tnx.change), w: r(tnx.w1), m: r(tnx.m1)} : null, regime: s.regime?.label || null, vix: r(s.regime?.vix), sectors: (s.sectors?.rows || []).map(x => ({n: x.name, d: r(x.change), w: r(x.w1), m: r(x.m1), state: x.state})), fed: s.policy?.odds ? {meeting: s.policy.odds.meeting, lead: s.policy.odds.lead, weight: r(s.policy.odds[s.policy.odds.lead], 0)} : null}};
}
module.exports = {dashboard, personal, GROUPS};
