/* Market signals: the arithmetic behind /markets/technical-ratings, /technical-levels, /options-activity, /seasonality,
 * /ratios, /currency-strength, /crypto-sectors and /crypto-what-if.
 * Pure functions with no DOM, shared by the pages, the tests and the data job (scripts/refresh-terminal-markets.cjs).
 * A figure that cannot be worked out from published prices is null. Nothing is filled in or estimated silently. */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.FynxSignals = api;
})(typeof globalThis === 'undefined' ? this : globalThis, function () {
  'use strict';
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
  const sd = a => { if (a.length < 2) return null; const m = mean(a); return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1)); };
  const median = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const pctChange = (now, then) => finite(now) && finite(then) && then > 0 ? (now / then - 1) * 100 : null;

  /* ---------- Moving averages and momentum. Each returns an array as long as the input, null until there is enough history. */
  function smaSeries(c, n) {
    const out = new Array(c.length).fill(null); let sum = 0;
    for (let i = 0; i < c.length; i++) { sum += c[i]; if (i >= n) sum -= c[i - n]; if (i >= n - 1) out[i] = sum / n; }
    return out;
  }
  // Seeded with the simple average of the first n values, then smoothed by 2 / (n + 1).
  function emaSeries(c, n) {
    const out = new Array(c.length).fill(null); if (c.length < n) return out;
    let e = mean(c.slice(0, n)); out[n - 1] = e; const k = 2 / (n + 1);
    for (let i = n; i < c.length; i++) { e = c[i] * k + e * (1 - k); out[i] = e; }
    return out;
  }
  // Wilder's relative strength index.
  function rsiSeries(c, n = 14) {
    const out = new Array(c.length).fill(null); if (c.length <= n) return out;
    let up = 0, down = 0; const value = () => up + down === 0 ? 50 : 100 * up / (up + down);
    for (let i = 1; i <= n; i++) { const d = c[i] - c[i - 1]; if (d > 0) up += d / n; else down -= d / n; }
    out[n] = value();
    for (let i = n + 1; i < c.length; i++) { const d = c[i] - c[i - 1]; up = (up * (n - 1) + Math.max(d, 0)) / n; down = (down * (n - 1) + Math.max(-d, 0)) / n; out[i] = value(); }
    return out;
  }
  function macdSeries(c) {
    const fast = emaSeries(c, 12), slow = emaSeries(c, 26), line = c.map((_, i) => slow[i] == null ? null : fast[i] - slow[i]);
    const from = line.findIndex(v => v != null), signal = new Array(c.length).fill(null);
    if (from >= 0) emaSeries(line.slice(from), 9).forEach((v, i) => { signal[from + i] = v; });
    return {line, signal};
  }

  /* ---------- Technical rating: −100 (every check points down) to +100 (every check points up). */
  const TERMS = [['short', 'Short term'], ['medium', 'Medium term'], ['long', 'Long term'], ['momentum', 'Momentum']];
  const BANDS = [['strong-up', 'Strong uptrend', 60], ['up', 'Uptrend', 20], ['mixed', 'Mixed', -20], ['down', 'Downtrend', -60], ['strong-down', 'Strong downtrend', -Infinity]];
  const band = score => { if (!finite(score)) return null; if (score <= -60) return 'strong-down'; if (score <= -20) return 'down'; if (score < 20) return 'mixed'; return score < 60 ? 'up' : 'strong-up'; };
  const bandLabel = id => BANDS.find(b => b[0] === id)?.[1] || 'Not enough history';
  const side = (a, b) => a > b ? 1 : a < b ? -1 : 0;
  const LINES = [['short', 'sma', 10], ['short', 'ema', 10], ['short', 'sma', 20], ['short', 'ema', 20], ['medium', 'sma', 50], ['medium', 'ema', 50], ['long', 'sma', 100], ['long', 'ema', 100], ['long', 'sma', 200], ['long', 'ema', 200]];
  function prepare(c) {
    return {c, lines: LINES.map(([term, kind, n]) => ({term, kind, n, v: (kind === 'sma' ? smaSeries : emaSeries)(c, n)})), rsi: rsiSeries(c), macd: macdSeries(c)};
  }
  function votesAt(p, i) {
    const {c} = p, votes = [], add = (term, label, vote, value) => votes.push({term, label, vote, value});
    for (const l of p.lines) if (l.v[i] != null) add(l.term, `${l.n}-day ${l.kind === 'sma' ? 'simple' : 'exponential'} average`, side(c[i], l.v[i]), l.v[i]);
    const f = p.lines.find(l => l.kind === 'sma' && l.n === 50).v[i], s = p.lines.find(l => l.kind === 'sma' && l.n === 200).v[i];
    if (f != null && s != null) add('long', '50-day average against 200-day', side(f, s), f);
    const r = p.rsi[i]; if (r != null) add('momentum', 'Relative strength index (14)', r > 55 ? 1 : r < 45 ? -1 : 0, r);
    const m = p.macd; if (m.signal[i] != null) add('momentum', 'MACD against its signal line', side(m.line[i], m.signal[i]), m.line[i] - m.signal[i]);
    if (i >= 20) add('momentum', 'Change over 20 sessions', side(c[i], c[i - 20]), pctChange(c[i], c[i - 20]));
    return votes;
  }
  /* Each term counts the same, so ten averages cannot outvote momentum. At least two terms are needed. */
  function score(votes) {
    const terms = {}; for (const [t] of TERMS) { const v = votes.filter(x => x.term === t); terms[t] = v.length ? mean(v.map(x => x.vote)) * 100 : null; }
    const have = Object.values(terms).filter(finite);
    return {terms, score: have.length >= 2 ? mean(have) : null};
  }
  function stretch(c, r) {
    if (c.length < 20) return null; const w = c.slice(-20), m = mean(w), s = sd(w), z = s ? (c.at(-1) - m) / s : 0;
    if (r > 70 || z > 2) return 'high'; if (r < 30 || z < -2) return 'low'; return null;
  }
  function rate(closes) {
    if (!Array.isArray(closes) || closes.length < 21 || !closes.every(v => finite(v) && v > 0)) return null;
    const p = prepare(closes), at = i => { const votes = votesAt(p, i); return {...score(votes), votes}; }, last = at(closes.length - 1);
    const weekAgo = closes.length > 26 ? at(closes.length - 6).score : null, r = p.rsi.at(-1);
    const n = {up: last.votes.filter(v => v.vote > 0).length, flat: last.votes.filter(v => v.vote === 0).length, down: last.votes.filter(v => v.vote < 0).length};
    return {score: last.score, band: band(last.score), terms: last.terms, votes: last.votes, counts: n, rsi: r, weekAgo, change: finite(weekAgo) && finite(last.score) ? last.score - weekAgo : null, stretch: stretch(closes, r)};
  }
  /* Stocks are published as 23 daily and 53 weekly closes. Weekly averages stand in for the longer daily ones: 10 weeks ≈ 50 sessions. */
  function rateStock(daily, weekly) {
    const ok = a => Array.isArray(a) && a.length > 0 && a.every(v => finite(v) && v > 0);
    if (!ok(daily) || !ok(weekly) || daily.length < 21) return null;
    const at = (d, w) => {
      const votes = [], x = d.at(-1), add = (term, label, vote, value) => votes.push({term, label, vote, value}), sma = (a, n) => a.length >= n ? mean(a.slice(-n)) : null;
      for (const n of [10, 20]) { const m = sma(d, n); if (m != null) add('short', `${n}-day simple average`, side(x, m), m); }
      const w10 = sma(w, 10), w20 = sma(w, 20), w40 = sma(w, 40);
      if (w10 != null) add('medium', '10-week average (about 50 days)', side(x, w10), w10);
      if (w20 != null) add('long', '20-week average (about 100 days)', side(x, w20), w20);
      if (w40 != null) add('long', '40-week average (about 200 days)', side(x, w40), w40);
      if (w10 != null && w40 != null) add('long', '10-week average against 40-week', side(w10, w40), w10);
      const r = rsiSeries(d).at(-1); if (r != null) add('momentum', 'Relative strength index (14)', r > 55 ? 1 : r < 45 ? -1 : 0, r);
      if (d.length > 20) add('momentum', 'Change over 20 sessions', side(x, d.at(-21)), pctChange(x, d.at(-21)));
      return {...score(votes), votes, rsi: r};
    };
    const now = at(daily, weekly), n = {up: now.votes.filter(v => v.vote > 0).length, flat: now.votes.filter(v => v.vote === 0).length, down: now.votes.filter(v => v.vote < 0).length};
    return {score: now.score, band: band(now.score), terms: now.terms, votes: now.votes, counts: n, rsi: now.rsi, weekAgo: null, change: null, stretch: stretch(daily, now.rsi)};
  }
  /* What followed each rating in the past. Windows overlap, so the number of independent readings is about days ÷ horizon. */
  function evidence(closes, horizon = 20) {
    if (!Array.isArray(closes) || closes.length < 500) return null;
    const p = prepare(closes), groups = {}, all = [];
    for (let i = 200; i + horizon < closes.length; i++) {
      const s = score(votesAt(p, i)).score, r = pctChange(closes[i + horizon], closes[i]); all.push(r); (groups[band(s)] ||= []).push(r);
    }
    const base = {days: all.length, average: mean(all), up: all.filter(v => v > 0).length / all.length * 100}, rows = {};
    for (const [id] of BANDS) {
      const g = groups[id] || [], independent = g.length / horizon;
      if (!g.length) { rows[id] = {days: 0}; continue; }
      const average = mean(g), se = independent >= 2 ? sd(g) / Math.sqrt(independent) : null, t = se ? (average - base.average) / se : null;
      rows[id] = {days: g.length, independent: Math.floor(independent), average, up: g.filter(v => v > 0).length / g.length * 100, edge: average - base.average, t, clear: finite(t) && Math.abs(t) >= 2 && independent >= 8};
    }
    return {horizon, base, rows};
  }

  /* ---------- Levels where several methods agree. Closes only, plus the last session's high and low. */
  function roundLevels(x) {
    const mag = 10 ** Math.floor(Math.log10(x)), step = x / mag < 2 ? mag / 10 : x / mag < 5 ? mag / 4 : mag / 2, k = Math.round(x / step), out = [];
    for (let i = k - 3; i <= k + 3; i++) if (i > 0) out.push(+(i * step).toPrecision(8)); return out;
  }
  function levels(closes, quote = {}) {
    if (!Array.isArray(closes) || closes.length < 60 || !closes.every(v => finite(v) && v > 0)) return null;
    const x = finite(quote.price) && quote.price > 0 ? quote.price : closes.at(-1), moves = closes.slice(-61).slice(1).map((v, i) => Math.abs(v / closes.slice(-61)[i] - 1)), typical = mean(moves);
    if (!(typical > 0)) return null;
    const raw = [], add = (family, label, price, weight) => { if (finite(price) && price > 0 && Math.abs(price / x - 1) <= typical * 25) raw.push({family, label, price, weight}); };
    const last = a => a.at(-1);
    for (const n of [20, 50, 100, 200]) { add('average', `${n}-day average`, last(smaSeries(closes, n)), n >= 100 ? 2 : 1); }
    const w20 = closes.slice(-20), m = mean(w20), s = sd(w20); add('band', 'Upper Bollinger band', m + 2 * s, 1); add('band', 'Lower Bollinger band', m - 2 * s, 1);
    for (const [n, label] of [[20, '20-day'], [60, '60-day']]) { const w = closes.slice(-n); add('range', `${label} highest close`, Math.max(...w), n === 60 ? 2 : 1); add('range', `${label} lowest close`, Math.min(...w), n === 60 ? 2 : 1); }
    add('range', '52-week high', quote.high52, 2); add('range', '52-week low', quote.low52, 2);
    for (const [n, label] of [[60, '60-day'], [closes.length, 'one-year']]) { const w = closes.slice(-n), lo = Math.min(...w), hi = Math.max(...w); if (n === 60 || closes.length > 180) for (const f of [38.2, 50, 61.8]) add('fibonacci', `${f}% of the ${label} range`, hi - (hi - lo) * f / 100, 1); }
    const {dayHigh: h, dayLow: l} = quote;
    if (finite(h) && finite(l) && h > l && l > 0) { const P = (h + l + x) / 3; add('pivot', 'Pivot point', P, 1); add('pivot', 'Pivot R1', 2 * P - l, 1); add('pivot', 'Pivot S1', 2 * P - h, 1); add('pivot', 'Pivot R2', P + h - l, 1); add('pivot', 'Pivot S2', P - h + l, 1); }
    for (const r of roundLevels(x)) add('round', 'Round number', r, 1);
    raw.sort((a, b) => a.price - b.price);
    // Neighbours join while the whole zone stays within half of a typical day's move.
    const zones = [], width = x * typical * .5;
    for (const r of raw) { const z = zones.at(-1); if (z && r.price - z.items[0].price <= width) z.items.push(r); else zones.push({items: [r]}); }
    const half = closes.length - 1, reach = {};
    // How often the close moved at least this far, in this direction, within five sessions over the past year.
    const reached = (distance) => { let hit = 0, n = 0; for (let i = 0; i + 5 <= half; i++) { n++; const w = closes.slice(i + 1, i + 6); if (distance >= 0 ? Math.max(...w) / closes[i] - 1 >= distance : Math.min(...w) / closes[i] - 1 <= distance) hit++; } return n >= 60 ? hit / n * 100 : null; };
    const out = zones.map(z => {
      const total = z.items.reduce((t, i) => t + i.weight, 0), price = z.items.reduce((t, i) => t + i.price * i.weight, 0) / total, families = new Set(z.items.map(i => i.family)).size, d = price / x - 1;
      return {low: z.items[0].price, high: z.items.at(-1).price, price, distance: d * 100, days: Math.abs(d) / typical, strength: total + (families - 1), families, items: z.items, reach: reached(d)};
    });
    return {price: x, typical: typical * 100, above: out.filter(z => z.price > x).sort((a, b) => a.price - b.price), below: out.filter(z => z.price <= x).sort((a, b) => b.price - a.price)};
  }

  /* ---------- Options: gamma exposure and contracts trading more than their open interest. */
  const pdf = z => Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
  function gamma(spot, strike, iv, days) {
    if (!(spot > 0 && strike > 0 && iv > 0)) return 0; const v = iv * Math.sqrt(Math.max(days, .5) / 365);
    return pdf((Math.log(spot / strike) + v * v / 2) / v) / (spot * v);
  }
  /* contracts: [{type:'C'|'P', strike, days, iv, gamma, oi}]. Dollars dealers would trade per 1% move, if they are long calls and short puts. */
  function exposure(contracts, spot) {
    const list = (contracts || []).filter(c => finite(c.strike) && finite(c.oi) && c.oi > 0 && finite(c.iv) && c.iv > 0 && c.iv < 5 && finite(c.days) && c.days >= 0); if (!list.length || !(spot > 0)) return null;
    const unit = s => 100 * s * s * .01, by = new Map(); let total = 0;
    for (const c of list) {
      const g = finite(c.gamma) && c.gamma > 0 ? c.gamma : gamma(spot, c.strike, c.iv, c.days), v = g * c.oi * unit(spot) * (c.type === 'C' ? 1 : -1);
      const row = by.get(c.strike) || {strike: c.strike, call: 0, put: 0}; row[c.type === 'C' ? 'call' : 'put'] += v; by.set(c.strike, row); total += v;
    }
    const strikes = [...by.values()].sort((a, b) => a.strike - b.strike), profile = [];
    for (let k = -24; k <= 24; k++) { const s = spot * (1 + k * .005); let t = 0; for (const c of list) t += gamma(s, c.strike, c.iv, c.days) * c.oi * unit(s) * (c.type === 'C' ? 1 : -1); profile.push([s, t]); }
    let flip = null;
    for (let i = 1; i < profile.length; i++) { const [a, x] = profile[i - 1], [b, y] = profile[i]; if (x === 0 || x * y < 0) { const at = x === 0 ? a : a + (b - a) * Math.abs(x) / (Math.abs(x) + Math.abs(y)); if (flip == null || Math.abs(at - spot) < Math.abs(flip - spot)) flip = at; } }
    const calls = strikes.filter(s => s.call > 0), puts = strikes.filter(s => s.put < 0);
    return {total, strikes, profile, flip, callWall: calls.length ? calls.reduce((a, b) => b.call > a.call ? b : a).strike : null, putWall: puts.length ? puts.reduce((a, b) => b.put < a.put ? b : a).strike : null, contracts: list.length};
  }
  /* Busy contracts: at least 500 traded and more traded today than were open this morning. */
  function unusual(contracts, limit = 40) {
    return (contracts || []).filter(c => finite(c.volume) && c.volume >= 500 && finite(c.oi) && c.oi > 0 && c.volume > c.oi).map(c => ({...c, ratio: c.volume / c.oi, premium: finite(c.last) ? c.last * c.volume * 100 : null}))
      .sort((a, b) => (b.premium ?? 0) - (a.premium ?? 0)).slice(0, limit);
  }
  /* The published chain (nearest strikes of ten expiries) → flat contracts. */
  function flatten(underlying) {
    const out = [];
    for (const e of underlying?.expiries || []) for (const row of e.chain || []) for (const [type, k] of [['C', 'call'], ['P', 'put']]) { const c = row[k]; if (c) out.push({type, strike: row.strike, expiry: e.date, days: e.dte, iv: c.iv, gamma: c.gamma, delta: c.delta, oi: c.oi, volume: c.volume, last: c.last}); }
    return out;
  }
  /* What the data job publishes from the whole chain, trimmed to the strikes worth drawing. */
  function flow(contracts, spot) {
    const e = exposure(contracts, spot); if (!e) return null; const r0 = v => Math.round(v);
    return {basis: 'full', contracts: e.contracts, total: r0(e.total), flip: finite(e.flip) ? +e.flip.toFixed(2) : null, callWall: e.callWall, putWall: e.putWall, profile: e.profile.map(([s, v]) => [+s.toFixed(2), r0(v)]),
      strikes: e.strikes.filter(s => Math.abs(s.strike / spot - 1) <= .12).map(s => [s.strike, r0(s.call), r0(s.put)]), unusual: unusual(contracts, 25).map(c => ({type: c.type, strike: c.strike, expiry: c.expiry, days: c.days, iv: c.iv, delta: c.delta, oi: c.oi, volume: c.volume, last: c.last}))};
  }

  /* ---------- Seasonality from daily bars: [{time, close}]. */
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function seasonality(bars) {
    const rows = (bars || []).filter(b => finite(b.close) && b.close > 0 && /^\d{4}-\d{2}-\d{2}/.test(b.time)).map(b => [b.time.slice(0, 10), b.close]); if (rows.length < 400) return null;
    const ends = []; for (const [d, c] of rows) { const k = d.slice(0, 7), z = ends.at(-1); if (z && z.k === k) { z.c = c; z.d = d; } else ends.push({k, c, d}); }
    // The month in progress is shown but never averaged. A month is complete once a later one has begun.
    const cells = ends.slice(1).map((e, i) => ({year: +e.k.slice(0, 4), month: +e.k.slice(5) - 1, value: pctChange(e.c, ends[i].c), partial: i === ends.length - 2}));
    const months = MONTHS.map((name, m) => {
      const v = cells.filter(c => c.month === m && !c.partial).map(c => c.value), a = mean(v), s = sd(v), t = v.length > 2 && s ? a / (s / Math.sqrt(v.length)) : null;
      return {name, years: v.length, average: a, median: median(v), up: v.filter(x => x > 0).length, best: v.length ? Math.max(...v) : null, worst: v.length ? Math.min(...v) : null, t, clear: finite(t) && Math.abs(t) >= 2.3 && v.length >= 8};
    });
    // Paths through the year: percent since the previous year's last close, one point per calendar day.
    const byYear = {}; for (const [d, c] of rows) (byYear[d.slice(0, 4)] ||= []).push([d.slice(5), c]);
    const years = Object.keys(byYear).sort(), days = []; for (let t = Date.UTC(2024, 0, 1); t < Date.UTC(2025, 0, 1); t += 864e5) days.push(new Date(t).toISOString().slice(5, 10));
    const paths = {};
    for (let i = 1; i < years.length; i++) { const start = byYear[years[i - 1]].at(-1)[1], map = new Map(byYear[years[i]]), lastDay = byYear[years[i]].at(-1)[0]; let v = 0; paths[years[i]] = days.map(d => { if (d > lastDay && i === years.length - 1) return null; if (map.has(d)) v = pctChange(map.get(d), start); return v; }); }
    const full = years.slice(1, -1), average = days.map((_, i) => mean(full.map(y => paths[y][i])));
    return {from: rows[0][0], to: rows.at(-1)[0], cells, months, years: [...new Set(cells.map(c => c.year))], days, paths, average, full, current: years.at(-1)};
  }

  /* ---------- Ratio of two dated series [[date, value]], on shared dates only. */
  function ratio(a, b, scale = 1, mode = 'ratio') {
    const other = new Map(b || []), data = (a || []).filter(([d, v]) => finite(v) && finite(other.get(d)) && (mode === 'spread' || other.get(d) > 0)).map(([d, v]) => [d, mode === 'spread' ? (v - other.get(d)) * scale : v / other.get(d) * scale]);
    if (data.length < 30) return null;
    const v = data.map(r => r[1]), now = v.at(-1), m = mean(v), s = sd(v), below = v.filter(x => x < now).length, same = v.filter(x => x === now).length, back = n => v.length > n ? mode === 'spread' ? now - v.at(-1 - n) : pctChange(now, v.at(-1 - n)) : null;
    return {data, now, average: m, sd: s, z: s ? (now - m) / s : null, percentile: (below + same / 2) / v.length * 100, low: Math.min(...v), high: Math.max(...v), month: back(21), quarter: back(63), from: data[0][0], to: data.at(-1)[0]};
  }

  /* ---------- Currency strength: the average log move of a currency against the other seven. */
  const CURRENCIES = ['USD', 'EUR', 'JPY', 'GBP', 'AUD', 'CAD', 'CHF', 'NZD'];
  const PAIRS = {EUR: ['EURUSD=X', 1], GBP: ['GBPUSD=X', 1], AUD: ['AUDUSD=X', 1], NZD: ['NZDUSD=X', 1], JPY: ['JPY=X', -1], CAD: ['CAD=X', -1], CHF: ['CHF=X', -1]};
  /* series: {EUR:[[date,close]]…} as quoted against the dollar. Returns dollar values of each currency on shared dates. */
  function dollarValues(quotes) {
    const maps = {}; for (const [c, [symbol, sign]] of Object.entries(PAIRS)) { const h = quotes?.[symbol]?.history; if (!Array.isArray(h) || h.length < 30) return null; maps[c] = new Map(h.filter(r => r[1] > 0).map(([d, v]) => [d, sign > 0 ? v : 1 / v])); }
    const dates = [...maps.EUR.keys()].filter(d => Object.values(maps).every(m => m.has(d))).sort(); if (dates.length < 30) return null;
    const values = {USD: dates.map(() => 1)}; for (const c of Object.keys(maps)) values[c] = dates.map(d => maps[c].get(d)); return {dates, values};
  }
  function strength(dv, sessions) {
    const n = dv.dates.length, from = n - 1 - sessions; if (from < 0) return null;
    const log = c => Math.log(dv.values[c][n - 1] / dv.values[c][from]), all = CURRENCIES.map(c => [c, log(c)]), sum = all.reduce((s, r) => s + r[1], 0);
    // Average against the other seven = own move minus the mean of the others.
    return all.map(([c, v]) => ({currency: c, value: (Math.exp(v - (sum - v) / 7) - 1) * 100})).sort((a, b) => b.value - a.value);
  }
  function strengthPath(dv, sessions) {
    const n = dv.dates.length, from = Math.max(0, n - 1 - sessions), out = {};
    for (const c of CURRENCIES) out[c] = []; for (let i = from; i < n; i++) { const logs = CURRENCIES.map(c => Math.log(dv.values[c][i] / dv.values[c][from])), sum = logs.reduce((s, v) => s + v, 0); CURRENCIES.forEach((c, k) => out[c].push([dv.dates[i], (Math.exp(logs[k] - (sum - logs[k]) / 7) - 1) * 100])); }
    return out;
  }
  const cross = (dv, a, b, sessions) => { const n = dv.dates.length - 1, i = n - sessions; return i < 0 ? null : (dv.values[a][n] / dv.values[b][n] / (dv.values[a][i] / dv.values[b][i]) - 1) * 100; };

  /* ---------- Crypto sectors and "what if" values. rows follow scanner.json: fields name each column. */
  const SECTORS = [['l1', 'Layer 1 networks'], ['l2', 'Layer 2 networks'], ['defi', 'Decentralized finance'], ['ai', 'Artificial intelligence'], ['meme', 'Meme coins'], ['rwa', 'Real-world assets'], ['gaming', 'Gaming'], ['depin', 'Physical infrastructure'], ['solana', 'Solana ecosystem'], ['stable', 'Stablecoins']];
  const coins = data => { const f = data?.fields || []; return (data?.rows || []).map(r => Object.fromEntries(f.map((k, i) => [k, r[i]]))).filter(c => finite(c.price) && c.price > 0 && finite(c.marketCap) && c.marketCap > 0); };
  // Value-weighted change: what the group is worth now against what the same coins were worth then.
  const weighted = (list, key) => { let now = 0, then = 0; for (const c of list) if (finite(c[key]) && c[key] > -100) { now += c.marketCap; then += c.marketCap / (1 + c[key] / 100); } return then ? (now / then - 1) * 100 : null; };
  function sectors(list) {
    const total = list.reduce((s, c) => s + c.marketCap, 0), stable = new Set(list.filter(c => c.categories?.includes('stable')).map(c => c.id));
    const row = (id, label, members) => { const cap = members.reduce((s, c) => s + c.marketCap, 0), moved = members.filter(c => finite(c.change24h)), top = [...members].sort((a, b) => b.marketCap - a.marketCap); const ranked = moved.filter(c => c.marketCap >= 5e7).sort((a, b) => b.change24h - a.change24h);
      return {id, label, coins: members.length, cap, share: total ? cap / total * 100 : null, volume: members.reduce((s, c) => s + (finite(c.volume) ? c.volume : 0), 0), change1h: weighted(members, 'change1h'), change24h: weighted(members, 'change24h'), change7d: weighted(members, 'change7d'), up: moved.length ? moved.filter(c => c.change24h > 0).length / moved.length * 100 : null, largest: top[0] || null, leader: ranked[0] || null, laggard: ranked.at(-1) || null, members: top}; };
    // Dollar tokens also carry chain and sector tags. They would hide the move, so they count only as stablecoins.
    return {total, rows: SECTORS.map(([id, label]) => row(id, label, list.filter(c => c.categories?.includes(id) && (id === 'stable' || !stable.has(c.id))))).filter(r => r.coins >= 3), bitcoin: list.find(c => c.id === 'bitcoin') || null, ethereum: list.find(c => c.id === 'ethereum') || null, stableCap: list.filter(c => stable.has(c.id)).reduce((s, c) => s + c.marketCap, 0), all: row('all', 'All covered coins', list), market: row('market', 'Without stablecoins', list.filter(c => !stable.has(c.id)))};
  }
  function whatIf(coin, target, amount) {
    if (!coin || !(coin.price > 0) || !(coin.marketCap > 0) || !(target > 0)) return null; const multiple = target / coin.marketCap, price = coin.price * multiple;
    return {supply: coin.marketCap / coin.price, multiple, price, change: (multiple - 1) * 100, holding: finite(amount) && amount >= 0 ? amount * coin.price : null, value: finite(amount) && amount >= 0 ? amount * price : null};
  }
  /* ---------- Chart replay: one practice run over past daily bars. The run only ever exposes bars up to the current one.
   * A position holds the whole balance. It opens and closes at the current close and pays `cost` (a fraction) each time. */
  function replay(bars, start, length = 100, cost = .0005, cash = 10000) {
    if (!Array.isArray(bars) || start < 1 || length < 1 || start + length >= bars.length) return null;
    let i = start, side = 0, entry = 0, base = cash, opened = null; const end = start + length, equity = [cash], trades = [];
    const price = () => bars[i].close, value = () => side ? Math.max(0, base * (1 + side * (price() / entry - 1))) : base;
    const close = () => { if (!side) return; const before = opened.balance; base = value() * (1 - cost); trades.push({side, from: opened.i, to: i, entry, exit: price(), result: (base / before - 1) * 100}); side = 0; equity[equity.length - 1] = base; };
    return {
      get index() { return i; }, get side() { return side; }, get entry() { return side ? entry : null; }, get value() { return value(); }, get done() { return i >= end; }, get left() { return end - i; }, trades, equity, start, end, cash,
      visible: n => bars.slice(Math.max(0, i - n + 1), i + 1),
      step() { if (i >= end) return false; i++; equity.push(value()); if (side && value() <= 0 || i >= end) close(); return true; },
      open(s) { if (i >= end || s === side || (s !== 1 && s !== -1) || value() <= 0) return false; close(); opened = {i, balance: base}; base *= 1 - cost; side = s; entry = price(); equity[equity.length - 1] = value(); return true; },
      close() { if (!side || i >= end) return false; close(); return true; },
      summary() { let peak = equity[0], fall = 0; for (const v of equity) { peak = Math.max(peak, v); fall = Math.min(fall, (v / peak - 1) * 100); } const wins = trades.filter(t => t.result > 0).length; return {result: (value() / cash - 1) * 100, hold: pctChange(price(), bars[start].close), trades: trades.length, wins, fall, bars: i - start}; }
    };
  }
  /* Round axis steps (1, 2, 2.5 or 5 times a power of ten) that cover min to max. */
  function ticks(min, max, want = 5) {
    const raw = (max - min) / want || 1, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw * .999), out = [];
    for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : +v.toPrecision(12)); return out;
  }
  /* Squarified treemap in percent coordinates. Input sorted by value, largest first. */
  function treemap(items, w = 100, h = 100) {
    const total = items.reduce((s, i) => s + i.value, 0), out = []; if (!(total > 0)) return out;
    let x = 0, y = 0, W = w, H = h, rest = items.map(i => ({...i, area: i.value / total * w * h}));
    const worst = (row, side) => { const s = row.reduce((t, i) => t + i.area, 0); return Math.max(...row.map(i => Math.max(side * side * i.area / (s * s), s * s / (side * side * i.area)))); };
    while (rest.length) {
      const sideLen = Math.min(W, H); let row = [rest[0]], k = 1; while (k < rest.length && worst([...row, rest[k]], sideLen) <= worst(row, sideLen)) row.push(rest[k++]);
      const s = row.reduce((t, i) => t + i.area, 0), depth = s / sideLen; let o = 0;
      for (const i of row) { const len = i.area / depth; out.push(W >= H ? {...i, x, y: y + o, w: depth, h: len} : {...i, x: x + o, y, w: len, h: depth}); o += len; }
      if (W >= H) { x += depth; W -= depth; } else { y += depth; H -= depth; } rest = rest.slice(k);
    }
    return out;
  }
  return {finite, mean, sd, median, clamp, pctChange, smaSeries, emaSeries, rsiSeries, macdSeries, TERMS, BANDS, band, bandLabel, rate, rateStock, evidence, roundLevels, levels, gamma, exposure, unusual, flatten, flow, MONTHS, seasonality, ratio, CURRENCIES, dollarValues, strength, strengthPath, cross, SECTORS, coins, weighted, sectors, whatIf, replay, ticks, treemap};
});
