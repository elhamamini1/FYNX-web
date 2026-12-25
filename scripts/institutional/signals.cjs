'use strict';
/* The FYNX research measures. Each function is described on /research/methodology and tested in tests/institutional.
 * They describe recorded prices and filings. None of them is a forecast or a recommendation. */
const C = require('./calendar.cjs');
const finite = v => typeof v === 'number' && Number.isFinite(v);
const mean = v => v.reduce((s, x) => s + x, 0) / v.length;
const sd = v => { const m = mean(v); return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1)); };
const returns = v => v.slice(1).map((x, i) => x / v[i] - 1);
const percentile = (list, v) => list.length ? list.filter(x => x <= v).length / list.length * 100 : null;
const quantile = (list, p) => { const v = [...list].sort((a, b) => a - b), i = (v.length - 1) * p, k = Math.floor(i); return v[k] + (v[Math.min(k + 1, v.length - 1)] - v[k]) * (i - k); };
function correlation(a, b) { if (a.length !== b.length || a.length < 20) return null; const x = mean(a), y = mean(b), n = a.reduce((s, v, i) => s + (v - x) * (b[i] - y), 0), d = Math.sqrt(a.reduce((s, v) => s + (v - x) ** 2, 0) * b.reduce((s, v) => s + (v - y) ** 2, 0)); return d > 0 ? n / d : null; }
/* Daily changes of several markets on the days they all have. Yields change in points, prices in percent. */
function aligned(list, length) {
  const maps = list.map(q => new Map(q.history)), days = q => [...maps[0].keys()].filter(d => maps.every(m => m.has(d))).sort(), shared = days().slice(-(length + 1));
  return {days: shared.slice(1), moves: list.map((q, i) => shared.slice(1).map((d, k) => { const now = maps[i].get(d), was = maps[i].get(shared[k]); return q.kind === 'yield' ? now - was : now / was - 1; }))};
}

/* 1. Regime: trend by volatility. Four checks for trend, two for volatility; breadth and credit are confirmation only. */
const TREND = {up: 'Uptrend', mixed: 'Mixed trend', down: 'Downtrend'}, VOL = {calm: 'calm', elevated: 'elevated volatility', stressed: 'stressed volatility'};
const stateLabel = key => { const [a, b] = key.split('/'); return `${TREND[a].toLowerCase()}, ${VOL[b]}`; };
function trendAt(values, i) {
  if (i < 199) return null; const avg = n => mean(values.slice(i - n + 1, i + 1)), p = values[i], m50 = avg(50), m200 = avg(200);
  const score = (p > m50) + (p > m200) + (m50 > m200) + (p > values[i - 21]);
  return {score, state: score >= 3 ? 'up' : score <= 1 ? 'down' : 'mixed', checks: [p > m50, p > m200, m50 > m200, p > values[i - 21]]};
}
const volState = (vix, term) => vix >= 28 || term !== null && term >= 1 ? 'stressed' : vix >= 19 || term !== null && term >= .95 ? 'elevated' : 'calm';
function regime(f) {
  const spx = f.quotes['^GSPC'], vix = f.quotes['^VIX'], vix3 = f.quotes['^VIX3M']; if (!spx || !vix) return null;
  const closes = spx.history.map(r => r[1]), now = trendAt(closes, closes.length - 1); if (!now) return null;
  const term = vix3 && !vix3.stale ? vix.price / vix3.price : null, vol = volState(vix.price, term);
  // The same rule applied to earlier closes, to see how long the state has lasted.
  const vixBy = new Map(vix.history), v3By = new Map(vix3?.history || []), past = [];
  for (let i = 199; i < closes.length; i++) { const day = spx.history[i][0], v = vixBy.get(day); if (!finite(v)) continue; const t = trendAt(closes, i), w = v3By.get(day); past.push({day, key: t.state + '/' + volState(v, finite(w) ? v / w : null)}); }
  const key = now.state + '/' + vol; let sessions = 0; for (let i = past.length - 1; i >= 0 && past[i].key === key; i--) sessions++;
  const ind = Object.fromEntries((f.sentiment?.indicators || []).map(i => [i.key, i]));
  return {trend: now.state, vol, key, label: `${TREND[now.state]}, ${VOL[vol]}`, score: now.score, checks: now.checks, term, vix: vix.price, sessions, observed: past.length, before: past.at(-1 - sessions)?.key || null, path: past,
    breadth: finite(ind.breadth?.value) ? ind.breadth.value : null, credit: finite(ind.junk?.value) ? ind.junk.value : null};
}

/* 2. Sector rotation: the eleven SPDR sector funds against SPY. */
const SECTORS = [['XLK', 'Information Technology'], ['XLC', 'Communication Services'], ['XLY', 'Consumer Discretionary'], ['XLF', 'Financials'], ['XLI', 'Industrials'], ['XLB', 'Materials'], ['XLE', 'Energy'], ['XLRE', 'Real Estate'], ['XLV', 'Health Care'], ['XLP', 'Consumer Staples'], ['XLU', 'Utilities']];
const CYCLICAL = ['XLY', 'XLF', 'XLI', 'XLB', 'XLK'], DEFENSIVE = ['XLP', 'XLU', 'XLV'];
function sectors(f) {
  const spy = f.quotes.SPY; if (!spy || spy.stale) return null; const rows = [];
  for (const [symbol, name] of SECTORS) {
    const q = f.quotes[symbol]; if (!q || q.stale || !finite(q.change)) continue;
    const r1 = q.m1 - spy.m1, r3 = q.m3 - spy.m3, group = f.members.filter(m => m.sector === name);
    rows.push({symbol, name, change: q.change, w1: q.w1, m1: q.m1, m3: q.m3, rel1m: r1, rel3m: r3, state: r3 >= 0 ? r1 >= 0 ? 'Leading' : 'Weakening' : r1 >= 0 ? 'Improving' : 'Lagging', up: group.filter(m => m.change > 0).length, count: group.length, at: q.at});
  }
  if (rows.length < 8) return null;
  const avg = (list, key) => { const v = rows.filter(r => list.includes(r.symbol)).map(r => r[key]); return v.length ? mean(v) : null; };
  return {rows: rows.sort((a, b) => b.change - a.change), cyclical: {day: avg(CYCLICAL, 'change') - avg(DEFENSIVE, 'change'), month: avg(CYCLICAL, 'm1') - avg(DEFENSIVE, 'm1')}, spy: spy.change};
}

/* 3. Correlation of daily moves over 60 shared sessions, beside the 60 before them. */
const CROSS = [['^GSPC', 'S&P 500'], ['^TNX', '10-year yield'], ['DX-Y.NYB', 'Dollar index'], ['GC=F', 'Gold'], ['CL=F', 'WTI crude'], ['BTC-USD', 'Bitcoin'], ['HYG', 'High-yield bonds']];
function correlations(f, window = 60) {
  const list = CROSS.filter(([s]) => f.quotes[s] && f.quotes[s].history.length > window * 2).map(([s, name]) => ({...f.quotes[s], name})); if (list.length < 4) return null;
  const {moves, days} = aligned(list, window * 2); if (days.length < window * 2) return null;
  const at = (i, j, from, to) => correlation(moves[i].slice(from, to), moves[j].slice(from, to)), matrix = list.map((_, i) => list.map((__, j) => i === j ? 1 : at(i, j, window, window * 2))), shifts = [];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const was = at(i, j, 0, window), now = matrix[i][j]; if (finite(was) && finite(now)) shifts.push({a: list[i].name, b: list[j].name, now, was, change: now - was}); }
  return {names: list.map(q => q.name), matrix, window, from: days[window], to: days.at(-1), shifts: shifts.sort((a, b) => Math.abs(b.change) - Math.abs(a.change)), stockBond: shifts.find(s => s.a === 'S&P 500' && s.b === '10-year yield') || null};
}

/* 4. Volatility: what options price against what the index has done. */
function volatility(f) {
  const vix = f.quotes['^VIX'], spx = f.quotes['^GSPC']; if (!vix || !spx || spx.history.length < 22) return null;
  const realized = sd(returns(spx.history.slice(-21).map(r => r[1]))) * Math.sqrt(252) * 100, year = vix.history.map(r => r[1]);
  return {vix: vix.price, change: vix.change, at: vix.at, realized, premium: vix.price - realized, rank: percentile(year, vix.price), days: year.length, term: f.quotes['^VIX3M'] ? vix.price / f.quotes['^VIX3M'].price : null, dayMove: vix.price / Math.sqrt(252), monthMove: vix.price / Math.sqrt(12),
    others: ['^VIX9D', '^VIX', '^VIX3M', '^VIX6M', '^VXN', '^VVIX', '^MOVE', '^OVX', '^GVZ'].map(s => f.quotes[s]).filter(q => q && !q.stale).map(q => ({symbol: q.symbol, name: q.name, price: q.price, change: q.change, rank: percentile(q.history.map(r => r[1]), q.price), at: q.at}))};
}

/* 5. Liquidity: Federal Reserve assets minus Treasury cash minus reverse repo. Volume compares with FYNX's own saved sessions. */
function liquidity(f) {
  const get = id => f.us[id]?.points, assets = get('WALCL'), cash = get('WTREGEN'), repo = get('RRPONTSYD'); let net = null;
  if (assets && cash && repo) {
    const on = (rows, day) => rows.filter(r => r[0] <= day).at(-1)?.[1], at = day => { const a = on(assets, day), t = on(cash, day), r = on(repo, day); return [a, t, r].every(finite) ? (a - t) / 1000 - r : null; };
    const last = assets.at(-1)[0], back = assets.at(-5)?.[0], now = at(last), was = back && at(back);
    if (finite(now)) net = {value: now, change: finite(was) ? now - was : null, day: last, from: back, assets: assets.at(-1)[1] / 1000, cash: on(cash, last) / 1000, repo: on(repo, last), series: assets.slice(-104).map(r => [r[0], at(r[0])]).filter(r => finite(r[1]))};
  }
  const saved = (f.memory?.volumes || []).filter(d => d.day < f.session).slice(-20), unusual = [];
  const rows = (f.scanner?.stocks?.rows || []), fields = f.scanner?.stocks?.fields || [], col = k => fields.indexOf(k), today = {};
  const members = new Map(f.members.map(m => [m.symbol, m]));
  // The screener carries volume with its own price. Volume counts only when that price is this session's close.
  for (const r of rows) { const m = members.get(r[col('symbol')]); if (m && finite(r[col('volume')]) && Math.abs(r[col('price')] / m.price - 1) < .0015) today[m.symbol] = r[col('volume')]; }
  const matched = Object.keys(today).length, usable = matched >= f.members.length * .8;
  if (usable && saved.length >= 10) for (const [symbol, volume] of Object.entries(today)) { const past = saved.map(d => d.v[symbol]).filter(finite); if (past.length >= 10) unusual.push({symbol, name: members.get(symbol).name, volume, ratio: volume / mean(past), change: members.get(symbol).change}); }
  return {net, volumes: usable ? today : null, matched, sessionsSaved: saved.length, unusual: unusual.filter(u => u.ratio >= 1.5).sort((a, b) => b.ratio - a.ratio).slice(0, 10)};
}

/* 6. Federal Reserve expectations from 30-day fed funds futures. */
function policy(f) {
  const fed = f.fed; if (!fed?.effr) return null; const path = fed.path || [], last = path.at(-1), o = fed.odds;
  return {effr: fed.effr.value, effrDate: fed.effr.date, from: fed.effr.targetFrom, to: fed.effr.targetTo, odds: o ? {...o, lead: ['cut50', 'cut', 'hold', 'hike', 'hike50'].reduce((a, b) => o[b] > o[a] ? b : a)} : null, path, end: last ? {month: last.month, rate: last.rate, change: (last.rate - fed.effr.value) * 100} : null};
}

/* 7. Positioning: net futures positions reported to the CFTC. Reported positions, never inferred ones. */
const POSITIONS = ['ES', 'NQ', 'RTY', 'ZT', 'ZN', 'DXY', 'EUR', 'JPY', 'GBP', 'GC', 'CL', 'BTC'];
function positioning(f) {
  const out = []; for (const key of POSITIONS) {
    const m = f.cot?.markets?.[key]; if (!m) continue; const group = m.spec, rows = m.history.filter(h => Array.isArray(h[group]) && h.oi > 0); if (rows.length < 60) continue;
    const net = rows.map(h => h[group][0] - h[group][1]), share = rows.map((h, i) => net[i] / h.oi * 100), last = rows.at(-1);
    if (f.now - Date.parse(last.date) > 16 * 864e5) continue;
    out.push({key, label: m.label, group: {leveraged: 'Leveraged funds', managedMoney: 'Managed money', nonCommercial: 'Non-commercial traders'}[group] || group, net: net.at(-1), change: net.at(-1) - net.at(-2), share: share.at(-1), rank: percentile(share, share.at(-1)), weeks: rows.length, day: last.date, managers: last.assetManagers ? last.assetManagers[0] - last.assetManagers[1] : null});
  }
  return out.length ? {rows: out, day: out[0].day} : null;
}

/* 8. Breadth and movers for the S&P 500. */
function breadth(f) {
  const m = f.members; if (m.length < 400) return null; const sorted = [...m].sort((a, b) => b.change - a.change), up = m.filter(x => x.change > 0).length, down = m.filter(x => x.change < 0).length;
  return {up, down, flat: m.length - up - down, count: m.length, median: quantile(m.map(x => x.change), .5), gainers: sorted.slice(0, 8), losers: sorted.slice(-8).reverse()};
}

/* 9. Price levels: averages, ranges and the move that options imply for one session. Closes only. */
const LEVELS = [['^GSPC', '^VIX'], ['^NDX', '^VXN'], ['^TNX', null], ['DX-Y.NYB', null], ['GC=F', '^GVZ'], ['CL=F', '^OVX'], ['BTC-USD', null]];
function levels(f) {
  return LEVELS.map(([s, v]) => [f.quotes[s], f.quotes[v]]).filter(([q]) => q && !q.stale && q.ma20).map(([q, v]) => {
    // Volatility from options when it exists, otherwise from the last 20 daily moves.
    const own = q.kind === 'yield' ? sd(q.history.slice(-21).slice(1).map((r, i) => r[1] - q.history.slice(-21)[i][1])) : sd(returns(q.history.slice(-21).map(r => r[1]))) * q.price, move = v && !v.stale ? q.price * v.price / 100 / Math.sqrt(252) : own;
    const marks = [['20-day average', q.ma20], ['50-day average', q.ma50], ['200-day average', q.ma200], ['20-day high close', q.high20], ['20-day low close', q.low20], ['52-week high close', q.high52], ['52-week low close', q.low52]].filter(x => finite(x[1]));
    const above = marks.filter(x => x[1] > q.price * 1.0001).sort((a, b) => a[1] - b[1])[0] || null, below = marks.filter(x => x[1] < q.price * .9999).sort((a, b) => b[1] - a[1])[0] || null;
    return {symbol: q.symbol, name: q.name, kind: q.kind, price: q.price, move, basis: v && !v.stale ? 'options' : 'recorded', high: q.price + move, low: q.price - move, above, below, ma20: q.ma20, ma50: q.ma50, ma200: q.ma200, high20: q.high20, low20: q.low20, at: q.at};
  });
}

/* 10. Historical comparison: the 20 past weeks since 2012 whose recent moves looked most like this one, then what followed. */
function analogs(f, count = 20, ahead = 4) {
  const w = f.weekly; if (!w?.spx || w.dates.length < 300) return null; const n = w.spx.length, rows = [];
  for (let i = 26; i < n; i++) { const p = w.spx, y = w.tnx, d = w.dxy; if (![p[i], p[i - 4], p[i - 26], y[i], y[i - 4], d[i], d[i - 4]].every(finite)) continue; rows.push({i, v: [p[i] / p[i - 4] - 1, p[i] / p[i - 26] - 1, y[i] - y[i - 4], d[i] / d[i - 4] - 1]}); }
  const now = rows.at(-1); if (!now || now.i !== n - 1) return null;
  const scale = now.v.map((_, k) => sd(rows.map(r => r.v[k]))), past = rows.filter(r => r.i <= n - 1 - ahead - 8).map(r => ({...r, gap: Math.sqrt(r.v.reduce((s, x, k) => s + ((x - now.v[k]) / scale[k]) ** 2, 0))})).sort((a, b) => a.gap - b.gap), chosen = [];
  for (const r of past) { if (chosen.every(c => Math.abs(c.i - r.i) >= 4)) chosen.push(r); if (chosen.length === count) break; }
  const next = i => (w.spx[i + ahead] / w.spx[i] - 1) * 100, after = chosen.map(r => next(r.i)), all = rows.filter(r => r.i + ahead < n).map(r => next(r.i));
  return {count: chosen.length, ahead, from: w.dates[0].slice(0, 4), median: quantile(after, .5), low: quantile(after, .1), high: quantile(after, .9), up: after.filter(x => x > 0).length, allMedian: quantile(all, .5), allUp: all.filter(x => x > 0).length / all.length * 100, now: {m1: now.v[0] * 100, m6: now.v[1] * 100, y: now.v[2] * 100, usd: now.v[3] * 100}, dates: chosen.slice(0, 5).map(r => w.dates[r.i])};
}

/* 11. Catalysts: only events on a published schedule. */
const RANK = {high: 3, medium: 2, low: 1};
const BANK_CCY = ['USD', 'EUR', 'JPY', 'GBP', 'CNY'];
function expiry(month) { const first = new Date(month + '-01T12:00:00Z').getUTCDay(); let d = `${month}-${String(1 + (5 - first + 7) % 7 + 14).padStart(2, '0')}`; if (!C.isTradingDay(d)) d = C.previousTradingDay(d); return d; }
function catalysts(f, from, to) {
  const list = [];
  for (const e of f.calendar) if (e.t >= from && e.t < to && (RANK[e.impact] >= 2 || e.currency === 'USD' && RANK[e.impact])) list.push({t: e.t, day: C.eastern(e.t).date, title: `${e.currency} ${e.title}`, rank: RANK[e.impact] + (BANK_CCY.indexOf(e.currency) === 0 ? .5 : 0), forecast: e.forecast, previous: e.previous, kind: 'Economic release', src: e.src});
  const a = C.eastern(from).date, b = C.eastern(to - 1).date;
  for (const e of f.banks) if (e.date >= a && e.date <= b) list.push({t: null, day: e.date, title: `${e.bank} rate decision`, rank: e.short === 'Fed' ? 5 : 3.5, kind: 'Central bank', src: e.src});
  for (const e of f.earnings) if (e.date >= a && e.date <= b) list.push({t: null, day: e.date, title: `${e.name} earnings`, symbol: e.symbol, rank: e.marketCap > 5e11 ? 4 : e.marketCap > 1e11 ? 2.2 : 1.5, cap: e.marketCap, forecast: finite(e.epsForecast) ? 'EPS ' + e.epsForecast : null, kind: 'Earnings', src: e.src});
  for (let d = a; d <= b; d = C.addDays(d, 1)) {
    if (d === expiry(d.slice(0, 7))) list.push({t: null, day: d, title: 'Monthly US options expiry', rank: 2, kind: 'Market structure', src: 'nyse'});
    if (C.weekday(d) % 6 && !C.isTradingDay(d)) list.push({t: null, day: d, title: 'US stock market closed', rank: 2.5, kind: 'Market hours', src: 'nyse'});
    else if (C.isEarlyClose(d)) list.push({t: null, day: d, title: 'US stock market closes at 1:00 PM ET', rank: 2.5, kind: 'Market hours', src: 'nyse'});
  }
  return list.sort((x, y) => x.day.localeCompare(y.day) || (x.t || 0) - (y.t || 0));
}

/* 12. Earnings reactions: the first close after a scheduled report, for reports FYNX saved before they happened. */
function earningsReactions(f) {
  const saved = (f.memory?.earnings || []).filter(e => e.date < f.session && f.history?.prices?.[e.symbol]), out = [];
  for (const e of saved) {
    const dates = f.history.dates, prices = f.history.prices[e.symbol], at = dates.findIndex(d => d >= e.date), late = /after/i.test(e.time || ''), i = dates[at] === e.date && !late ? at : dates[at] === e.date ? at + 1 : at;
    if (i < 1 || !finite(prices[i]) || !finite(prices[i - 1])) continue; out.push({symbol: e.symbol, name: e.name, date: e.date, change: (prices[i] / prices[i - 1] - 1) * 100, exact: /after|pre|before/i.test(e.time || '')});
  }
  const recent = out.filter(e => e.date >= C.addDays(f.session, -45)); return {count: recent.length, up: recent.filter(e => e.change > 0).length, median: recent.length ? quantile(recent.map(e => e.change), .5) : null, rows: recent.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12)};
}

/* 13. Valuation of S&P 500 companies: market value over the latest annual net income filed with the SEC. */
function valuation(f) {
  const rows = f.scanner?.stocks?.rows, fields = f.scanner?.stocks?.fields, book = f.fundamentals?.companies; if (!rows || !book) return null;
  const at = k => fields.indexOf(k), caps = new Map(rows.map(r => [r[at('symbol')], r[at('marketCap')]])), seen = new Set(); let cap = 0, income = 0, revenue = 0, prior = 0, count = 0, growing = 0, compared = 0;
  for (const m of f.members) { const b = book[m.symbol], c = caps.get(m.symbol); if (!b || !finite(b.netIncome) || !(c > 0) || seen.has(b.cik)) continue; seen.add(b.cik); cap += c; income += b.netIncome; count++; if (b.revenue > 0 && b.revenuePrior > 0) { revenue += b.revenue; prior += b.revenuePrior; compared++; if (b.revenue > b.revenuePrior) growing++; } }
  if (count < 300 || income <= 0) return null; const pe = cap / income, y10 = f.curves.US?.values['10Y'];
  return {count, pe, yield: 100 / pe, gap: finite(y10) ? 100 / pe - y10 : null, y10, growth: (revenue / prior - 1) * 100, growing: growing / compared * 100, compared, year: f.fundamentals.year, capsAt: f.scanner.stocks.asOf, booksAt: f.fundamentals.generatedAt};
}

/* 14. Events large enough for a special report. */
function triggers(f, state = {}) {
  const out = [], q = s => f.quotes[s], fresh = s => q(s) && !q(s).stale && q(s).date === f.session && !q(s).since ? q(s) : null, add = (kind, why, extra) => out.push({kind, why, ...extra});
  const s = fresh('^GSPC'), v = fresh('^VIX'), y = fresh('^TNX'), o = fresh('CL=F'), b = q('BTC-USD');
  if (s && s.history.length > 22) { const past = returns(s.history.slice(-22, -1).map(r => r[1])), z = s.change / 100 / sd(past); if (Math.abs(s.change) >= 3 || Math.abs(s.change) >= 2 && Math.abs(z) >= 3) add('stocks', 'S&P 500 daily move', {symbol: '^GSPC'}); }
  if (v && v.price >= 25 && v.change / v.previous >= .3) add('volatility', 'VIX rose at least 30% in a session', {symbol: '^VIX'});
  if (y && Math.abs(y.change) >= 20) add('rates', '10-year yield moved at least 20 basis points', {symbol: '^TNX'});
  if (o && Math.abs(o.change) >= 8) add('oil', 'WTI crude moved at least 8%', {symbol: 'CL=F'});
  if (b && !b.stale && !b.since && Math.abs(b.change) >= 12) add('crypto', 'Bitcoin moved at least 12%', {symbol: 'BTC-USD'});
  for (const pair of ['EURUSD=X', 'JPY=X', 'GBPUSD=X']) { const x = q(pair); if (x && !x.stale && !x.since && Math.abs(x.change) >= 2.5) add('currency', x.name + ' moved at least 2.5%', {symbol: pair}); }
  // The Fed's outcome is taken from the New York Fed's own published target range, the day after the meeting.
  const last = BANKS_US.filter(d => d < C.eastern(f.now).date).at(-1), e = f.fed?.effr;
  if (last && e?.date > last && e.targetTo !== null && state.fedDecision !== last && f.now - Date.parse(last) < 6 * 864e5) add('fed', 'Federal Reserve decision', {decision: last, was: state.fedRange || null});
  for (const r of earningsReactions(f).rows) if (r.date >= C.addDays(f.session, -4) && Math.abs(r.change) >= 8 && (f.info[r.symbol]?.cap || 0) >= 3e11) add('earnings', `${r.name} moved after its report`, {symbol: r.symbol, reaction: r});
  return out;
}
const BANKS_US = (b => [b.previous, ...b.decisions])(require('../../assets/data/macro/central-banks.json').banks.find(b => b.area === 'US'));

const all = f => ({regime: regime(f), sectors: sectors(f), correlations: correlations(f), volatility: volatility(f), liquidity: liquidity(f), policy: policy(f), positioning: positioning(f), breadth: breadth(f), levels: levels(f), analogs: analogs(f), reactions: earningsReactions(f), valuation: valuation(f)});
module.exports = {all, stateLabel, regime, trendAt, volState, sectors, correlations, correlation, volatility, liquidity, policy, positioning, breadth, levels, analogs, catalysts, expiry, earningsReactions, valuation, triggers, mean, sd, quantile, percentile, returns, aligned, SECTORS, CROSS};
