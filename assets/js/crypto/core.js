/* Crypto Desk: calculations only. No network, no storage, no page code. Tested in tests/crypto/core.test.cjs. */
(function (root) {
  'use strict';
  const num = v => typeof v === 'number' && Number.isFinite(v), DAY = 864e5;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), sum = a => a.reduce((s, v) => s + v, 0);
  const iso = t => new Date(t).toISOString().slice(0, 10), addDays = (d, n) => iso(Date.parse(d + 'T00:00:00Z') + n * DAY);
  const between = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY);
  /* Trailing average. A window with fewer than half its values has no average. */
  function average(values, n) {
    if (n <= 1) return values.slice(); const out = []; let s = 0, c = 0;
    for (let i = 0; i < values.length; i++) { if (num(values[i])) { s += values[i]; c++; } if (i >= n && num(values[i - n])) { s -= values[i - n]; c--; } out.push(c * 2 >= n ? s / c : null); }
    return out;
  }
  /* Share of values at or below v, from 0 to 100. Equal values count half, so the middle of a flat series is 50. */
  function percentile(values, v) { let under = 0, same = 0, n = 0; for (const x of values) if (num(x)) { n++; if (x < v) under++; else if (x === v) same++; } return n && num(v) ? (under + same / 2) / n * 100 : null; }
  const rank = (values, i, window) => percentile(values.slice(Math.max(0, i - window + 1), i + 1), values[i]);
  const last = values => { for (let i = values.length - 1; i >= 0; i--) if (num(values[i])) return i; return -1; };
  const change = (a, b) => num(a) && num(b) && a !== 0 ? (b / a - 1) * 100 : null;

  /* ---- FYNX Crypto Score: 0 (defensive) to 100 (supportive). Each lens is the average rank of its inputs within the last four years.
   * Every input is published next to the score, so a reader can check it. It describes the past and present; it does not forecast. */
  const WINDOW = 1461;
  const LENSES = {
    trend: {name: 'Price trend', text: 'Is the price above its own averages and above what recent buyers paid?', inputs: {long: 'Price against its 200-day average', recent: 'Price against short-term holder cost'}},
    money: {name: 'Money coming in', text: 'Is new money entering, or is it leaving at a loss?', inputs: {capital: '30-day change in realized value', net: '30-day net realized profit, as a share of realized value'}},
    holders: {name: 'Holder behavior', text: 'Are people who move coins doing it at a profit?', inputs: {sopr: 'Short-term holder SOPR, 30-day average', profit: 'Share of supply in profit'}},
    use: {name: 'Network use', text: 'Are more people using the network than a year ago?', inputs: {active: 'Active addresses, 30-day against 365-day average', volume: 'Value moved, 30-day against 365-day average'}}
  };
  /* s: daily arrays on the same dates. Returns every input as a daily array. */
  function lensInputs(s) {
    const n = s.price.length, avg200 = average(s.price, 200), ratio = (a, b) => a.map((v, i) => num(v) && num(b[i]) && b[i] ? v / b[i] : null), against = v => ratio(average(v, 30), average(v, 365)), net = average(s.net, 30);
    return {trend: {long: ratio(s.price, avg200), recent: ratio(s.price, s.sthCost)},
      money: {capital: Array.from({length: n}, (_, i) => i < 30 ? null : change(s.realizedCap[i - 30], s.realizedCap[i])), net: net.map((v, i) => num(v) && s.realizedCap[i] ? v * 30 / s.realizedCap[i] * 100 : null)},
      holders: {sopr: average(s.sthSopr, 30), profit: s.inProfit}, use: {active: against(s.active), volume: against(s.volume)}};
  }
  function scoreAt(inputs, i, window = WINDOW) {
    const lenses = {}; for (const [k, set] of Object.entries(inputs)) { const parts = {}; for (const [name, values] of Object.entries(set)) parts[name] = num(values[i]) ? {value: values[i], rank: rank(values, i, window)} : null; const ranks = Object.values(parts).filter(Boolean).map(p => p.rank); lenses[k] = {parts, score: ranks.length ? sum(ranks) / ranks.length : null}; }
    const all = Object.values(lenses).map(l => l.score).filter(num); return {score: all.length === Object.keys(inputs).length ? sum(all) / all.length : null, lenses};
  }
  const band = v => !num(v) ? 'Not available' : v < 20 ? 'Defensive' : v < 40 ? 'Weak' : v < 60 ? 'Mixed' : v < 80 ? 'Constructive' : 'Strong';

  /* ---- Mining. Hash rate in TH/s, power in watts, electricity in dollars per kWh, fee in percent. */
  const SUBSIDY = height => 50 / Math.pow(2, Math.floor(height / 210000)), nextHalving = height => (Math.floor(height / 210000) + 1) * 210000;
  function mining({ths, watts, kwh, fee, price, difficulty, subsidy, fees = 0, hardware = 0, difficultyGrowth = 0, uptime = 100}) {
    const perDay = ths * 1e12 * 86400 / (difficulty * 4294967296) * uptime / 100, coins = perDay * (subsidy + fees), gross = coins * price, pool = gross * fee / 100, power = watts / 1000 * 24 * kwh * uptime / 100, day = gross - pool - power;
    const keep = coins * (1 - fee / 100), breakPrice = keep > 0 ? power / keep : null, breakPower = watts > 0 && uptime > 0 ? (gross - pool) / (watts / 1000 * 24 * uptime / 100) : null, months = [];
    let total = -hardware, payback = hardware > 0 ? null : 0;
    for (let k = 0; k < 60; k++) { const net = ((gross - pool) / Math.pow(1 + difficultyGrowth / 100, k) - power) * 30.4375; if (payback === null && net > 0 && total + net >= 0) payback = k + -total / net; total += net; months.push(total); }
    return {coins, gross, pool, power, day, breakPrice, breakPower, payback, months, margin: gross ? day / gross * 100 : null, efficiency: ths ? watts / ths : null, hashprice: ths ? gross / ths * 1000 : null};
  }
  /* Periods when the one-month hash rate is under the two-month one: miners are leaving. */
  function ribbons(short, long) { const out = []; let from = -1; for (let i = 0; i < short.length; i++) { const under = num(short[i]) && num(long[i]) && short[i] < long[i]; if (under && from < 0) from = i; if (!under && from >= 0) { out.push([from, i - 1]); from = -1; } } if (from >= 0) out.push([from, short.length - 1]); return out.filter(([a, b]) => b - a >= 3); }

  /* ---- Futures. A rate paid every `hours` hours, as a yearly rate without compounding. */
  const yearly = (rate, hours) => num(rate) && hours > 0 ? rate * 8766 / hours * 100 : null;
  function futuresTotals(rows) { const oi = sum(rows.map(r => r.oi)), volume = sum(rows.map(r => r.volume)), rated = rows.filter(r => num(r.funding) && r.oi > 0); return {oi, volume, funding: rated.length ? sum(rated.map(r => r.funding * r.oi)) / sum(rated.map(r => r.oi)) : null, positive: rated.length ? rated.filter(r => r.funding > 0).length / rated.length * 100 : null}; }

  /* ---- Liquidation map: an estimate, not a record of real positions.
   * Open interest is spread over recent candles by traded volume, each at its typical price, half long and half short.
   * Each part is split between the chosen leverages. A level is dropped once a later candle has traded through it.
   * candles: [time, high, low, close, volume]. Result: buckets of dollars at risk under (long) and over (short) the price. */
  const LEVERAGE = {careful: [[5, .4], [10, .4], [25, .2]], mixed: [[10, .4], [25, .35], [50, .25]], aggressive: [[25, .35], [50, .4], [100, .25]]};
  const liquidationPrice = (entry, leverage, side, maintenance = .5) => side === 'long' ? entry * (1 - 1 / leverage + maintenance / 100) : entry * (1 + 1 / leverage - maintenance / 100);
  function liquidationMap({candles, oi, price, mix = 'mixed', step, range = 25}) {
    const list = candles.filter(c => c.slice(1).every(num) && c[4] > 0), volume = sum(list.map(c => c[4])), width = step || price * .005, levels = [];
    if (!list.length || !(oi > 0) || !(price > 0)) return {buckets: [], long: 0, short: 0, width, kept: 0};
    // Highest high and lowest low from each candle to the end, so a level can be checked in one step.
    const high = Array(list.length + 1).fill(-Infinity), low = Array(list.length + 1).fill(Infinity); for (let i = list.length - 1; i >= 0; i--) { high[i] = Math.max(high[i + 1], list[i][1]); low[i] = Math.min(low[i + 1], list[i][2]); }
    list.forEach((c, i) => { const entry = (c[1] + c[2] + c[3]) / 3, dollars = oi * c[4] / volume; for (const [lev, share] of LEVERAGE[mix]) for (const side of ['long', 'short']) { const at = liquidationPrice(entry, lev, side); if (side === 'long' ? low[i + 1] <= at || at >= price : high[i + 1] >= at || at <= price) continue; if (Math.abs(at / price - 1) * 100 > range) continue; levels.push([at, dollars * share / 2, side, lev]); } });
    const map = new Map(); for (const [at, usd, side, lev] of levels) { const k = Math.floor((at - price) / width), b = map.get(k) || {k, from: price + k * width, to: price + (k + 1) * width, usd: 0, side, by: {}}; b.usd += usd; b.by[lev] = (b.by[lev] || 0) + usd; map.set(k, b); }
    const buckets = [...map.values()].sort((a, b) => a.k - b.k), long = sum(buckets.filter(b => b.side === 'long').map(b => b.usd)), short = sum(buckets.filter(b => b.side === 'short').map(b => b.usd));
    return {buckets, long, short, width, kept: (long + short) / oi * 100};
  }
  /* Dollars at risk if the price moves by a percentage from here. */
  const atRisk = (map, price, move) => sum(map.buckets.filter(b => move < 0 ? b.side === 'long' && b.to > price * (1 + move / 100) : b.side === 'short' && b.from < price * (1 + move / 100)).map(b => b.usd));

  /* ---- Cost basis. rows: [price from, coins]. */
  function costSummary(rows, width, price) {
    const total = sum(rows.map(r => r[1])), under = sum(rows.filter(r => r[0] + width <= price).map(r => r[1])), inside = rows.find(r => r[0] <= price && r[0] + width > price), part = inside ? inside[1] * (price - inside[0]) / width : 0;
    const share = (lo, hi) => sum(rows.map(([p, c]) => c * Math.max(0, Math.min(hi, p + width) - Math.max(lo, p)) / width)) / total * 100;
    let run = 0, median = null; for (const [p, c] of rows) { if (run + c >= total / 2) { median = p + width * (total / 2 - run) / c; break; } run += c; }
    const above = rows.filter(r => r[0] >= price).sort((a, b) => b[1] - a[1])[0] || null, below = rows.filter(r => r[0] + width <= price && r[0] > 0).sort((a, b) => b[1] - a[1])[0] || null;
    return {total, profit: (under + part) / total * 100, median, near: share(price * .95, price * 1.05), above, below, share};
  }

  /* ---- Halving cycles: the price on each day after a halving, as a multiple of the price that day. */
  const HALVINGS = ['2012-11-28', '2016-07-09', '2020-05-11', '2024-04-20'];
  function cycles(start, prices) { return HALVINGS.map((d, i) => { const a = between(start, d), b = HALVINGS[i + 1] ? between(start, HALVINGS[i + 1]) : prices.length; if (a < 0 || !num(prices[a])) return null; const values = prices.slice(a, b).map(p => num(p) ? p / prices[a] : null); let top = -1; values.forEach((v, k) => { if (num(v) && (top < 0 || v > values[top])) top = k; }); return {date: d, price: prices[a], values, top, high: values[top]}; }).filter(Boolean); }

  /* Largest-triangle downsampling keeps peaks and lows when a long line is drawn in few pixels. Returns indexes. */
  function sample(values, most) {
    const at = values.map((v, i) => i).filter(i => num(values[i])); if (at.length <= most) return at; const out = [at[0]], size = (at.length - 2) / (most - 2); let a = 0;
    for (let i = 0; i < most - 2; i++) { const s = Math.floor(i * size) + 1, e = Math.min(at.length - 1, Math.floor((i + 1) * size) + 1), ns = e, ne = Math.min(at.length, Math.floor((i + 2) * size) + 1); let ax = 0, ay = 0, c = 0; for (let j = ns; j < ne; j++) { ax += j; ay += values[at[j]]; c++; } if (!c) { ax = at.length - 1; ay = values[at[at.length - 1]]; c = 1; } ax /= c; ay /= c; let best = -1, pick = s; for (let j = s; j < e; j++) { const area = Math.abs((a - ax) * (values[at[j]] - values[at[a]]) - (a - j) * (ay - values[at[a]])); if (area > best) { best = area; pick = j; } } out.push(at[pick]); a = pick; }
    out.push(at[at.length - 1]); return out;
  }
  const api = {num, clamp, sum, iso, addDays, between, average, percentile, rank, last, change, WINDOW, LENSES, lensInputs, scoreAt, band, SUBSIDY, nextHalving, mining, ribbons, yearly, futuresTotals, LEVERAGE, liquidationPrice, liquidationMap, atRisk, costSummary, HALVINGS, cycles, sample};
  root.FynxCrypto = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis === 'undefined' ? this : globalThis);
