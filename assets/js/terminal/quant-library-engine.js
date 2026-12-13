// Close-to-close research simulations. No order API or browser dependencies.
const sectors = 'XLB XLE XLF XLI XLK XLP XLU XLV XLY IYR';
const stocks = 'AAPL MSFT AMZN JPM XOM JNJ PG KO PEP WMT';
export const models = {
  time_series_momentum: ['SPY EFA EEM TLT IEF GLD DBC UUP VNQ HYG', 1, 12,
    'At month end, take the sign of each 252-session return. Scale to 10% annual volatility using a 60-session exponential estimate.'],
  momentum_cross_sectional: [sectors, 5, 12,
    'Rank returns from 252 to 21 sessions ago. Each month, buy the top fifth and short the bottom fifth.'],
  low_volatility: [stocks, 4, 12, 'Each month, equally weight the calmest 30% by trailing 252-session volatility.'],
  betting_against_beta: ['SPY ' + stocks, 5, 12,
    'First symbol is the market. Each month, balance the market beta of the lowest and highest 30% over 252 sessions. Skip nonpositive leg betas.'],
  short_term_reversal: [stocks, 5, 12, 'On Fridays, buy the bottom fifth and short the top fifth by five-session return.'],
  pairs_trading: ['KO PEP', 2, 2,
    'Estimate the log-price hedge ratio over 120 sessions. Trade the spread beyond ±2 standard deviations of its last 120 observations. Close inside ±0.5.'],
  dual_momentum: ['SPY EFA AGG BIL', 4, 4,
    'Enter two equity funds, bonds and bills in that order. Each month, hold the 252-session equity winner if it beats bills, otherwise bonds.'],
  gtaa_trend_filter: ['SPY EFA IEF VNQ DBC', 1, 12, 'Each month, hold equal sleeves above their 210-session mean. Leave the rest in cash.'],
  risk_parity: ['SPY TLT IEF GLD DBC', 2, 12, 'Rebalance monthly in inverse proportion to 126-session volatility. This approximation ignores correlations.'],
  volatility_targeting: ['SPY', 1, 1, 'Target 15% annual volatility using a 20-session exponential estimate. Cap exposure at 1.5×.'],
  turn_of_month: ['SPY', 1, 1, 'Capture the last and first three sessions of each month. Assumes a complete, known trading calendar. Excludes the final partial month.'],
  overnight_vs_intraday: ['SPY', 1, 1, 'Compare previous close to open with open to close. Both legs pay round-trip costs each day.'],
  crypto_trend: ['BTC-USD ETH-USD', 1, 12, 'Hold equal sleeves above their 50-day mean. Target 40% annual volatility using a 30-day exponential estimate, capped at one sleeve each.']
};

export function symbolsFor(id, input) {
  const [, min, max] = models[id];
  const symbols = input.trim().toUpperCase().split(/[\s,]+/);
  if (symbols.length < min || symbols.length > max || new Set(symbols).size !== symbols.length ||
    symbols.some(s => !/^[A-Z0-9^][A-Z0-9.\-=^&]{0,23}$/.test(s))) {
    throw Error('Enter ' + (min === max ? min : min + '–' + max) + ' distinct market symbols.');
  }
  return symbols;
}

// Seeded practice prices only. A failed market request never substitutes these.
export function practice(count, weekends) {
  let seed = 72671;
  const noise = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296 - 0.5);
  const series = Array.from({length: count}, () => ({day: [], o: [], c: []}));
  for (let d = Date.UTC(2016, 0, 1); d < Date.UTC(2026, 0, 1); d += 86400000) {
    const date = new Date(d);
    if (!weekends && date.getUTCDay() % 6 === 0) continue;
    const common = noise() * .032;
    for (const s of series) {
      const open = (s.c.at(-1) || 100) * (1 + noise() * .013);
      s.day.push(date.toISOString().slice(0, 10));
      s.o.push(open);
      s.c.push(open * (1 + common + noise() * .04));
    }
  }
  return series;
}

const sum = a => a.reduce((s, v) => s + v, 0);
const mean = a => sum(a) / a.length;
const dot = (a, b) => sum(a.map((v, j) => v * b[j]));
function sd(a) {
  const m = mean(a);
  return Math.sqrt(sum(a.map(x => (x - m) ** 2)) / (a.length - 1));
}
function slope(y, x) {
  const m = mean(x), dx = x.map(v => v - m), variance = dot(dx, dx);
  return variance > 1e-14 ? dot(dx, y) / variance : NaN;
}
function ewVol(r, span, ann) {
  const alpha = 2 / (span + 1);
  let m = r[1], variance = 0;
  return r.map((v, i) => {
    if (i < 2) return 0;
    variance = (1 - alpha) * (variance + alpha * (v - m) ** 2);
    m += alpha * (v - m);
    return Math.sqrt(variance * ann);
  });
}

function align(series, years, overnight) {
  const index = series.map(s => {
    if (!Array.isArray(s?.day) || s.day.length !== s.c?.length || (overnight && s.o?.length !== s.day.length))
      throw Error('Incomplete daily history. Check each symbol.');
    const map = new Map();
    s.day.forEach((day, i) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day)) ||
        (i && day <= s.day[i - 1]) || !Number.isFinite(s.c[i]) || s.c[i] <= 0 ||
        (overnight && !(Number.isFinite(s.o[i]) && s.o[i] > 0)))
        throw Error('Invalid or unordered price history. Choose another market.');
      map.set(day, i);
    });
    return map;
  });
  let days = series[0].day.filter(day => index.every(map => map.has(day)));
  if (years && days.length) {
    const start = Date.parse(days.at(-1)) - years * 365.25 * 86400000;
    days = days.filter(day => Date.parse(day) >= start);
  }
  if (days.length < 360) throw Error('Need at least 360 shared daily observations. Try a longer range or different symbols.');
  const c = series.map((s, j) => days.map(d => s.c[index[j].get(d)]));
  const o = overnight ? days.map(d => series[0].o[index[0].get(d)]) : [];
  const r = c.map(prices => prices.map((p, i) => i ? p / prices[i - 1] - 1 : 0));
  return {days, c, o, r};
}

function targets(id, {days, c, r}, ann) {
  const n = c.length, flat = () => Array(n).fill(0);
  const warm = {pairs_trading: 119, risk_parity: 126, short_term_reversal: 5, gtaa_trend_filter: 209,
    volatility_targeting: 20, crypto_trend: 49, turn_of_month: 0, overnight_vs_intraday: 0}[id] ?? 252;
  const span = {crypto_trend: 30, time_series_momentum: 60, volatility_targeting: 20}[id];
  const vols = span && r.map(a => ewVol(a, span, ann));
  const logs = id === 'pairs_trading' && c.map(a => a.map(Math.log));
  const spread = [];
  let position = 0;
  const month = i => days[i]?.slice(0, 7);
  const lastMonth = month(days.length - 1);
  // Only the session calendar is known in advance. Every price slice ends at t.
  function at(t) {
    if (t < warm) return null;
    const trailing = (a, k) => a.slice(t + 1 - k, t + 1);
    const mom = (k, skip = 0) => c.map(p => p[t - skip] / p[t - k] - 1);
    const rank = scores => scores.map((_, j) => j).sort((a, b) => scores[a] - scores[b]);
    if (id === 'turn_of_month') {
      const i = t + 2;
      return [Number(month(i) !== month(i + 1) || month(i) !== month(i - 3))];
    }
    if (id === 'volatility_targeting') return [vols[0][t] > 0 ? Math.min(1.5, .15 / vols[0][t]) : 0];
    if (id === 'crypto_trend') return c.map((p, j) =>
      p[t] > mean(trailing(p, 50)) && vols[j][t] > 0 ? Math.min(1, .4 / vols[j][t]) / n : 0);
    if (id === 'pairs_trading') {
      const beta = slope(trailing(logs[0], 120), trailing(logs[1], 120));
      const v = logs[0][t] - beta * logs[1][t];
      spread.push(v);
      if (spread.length < 120) return null;
      const window = spread.slice(-120), z = (v - mean(window)) / sd(window);
      if (!Number.isFinite(z)) { position = 0; return flat(); }
      if (!position && Math.abs(z) > 2) position = -Math.sign(z);
      else if (Math.abs(z) < .5) position = 0;
      return [position, -position * beta].map(x => x / (1 + Math.abs(beta)));
    }
    if (id === 'short_term_reversal') {
      if (new Date(days[t]).getUTCDay() !== 5) return null;
    } else if (month(t) === month(t + 1)) return null;
    if (id === 'time_series_momentum') return mom(252).map((v, j) =>
      vols[j][t] > 0 ? Math.sign(v) * Math.min(1, .10 / (n * vols[j][t])) : 0);
    if (id === 'gtaa_trend_filter') return c.map(p => p[t] > mean(trailing(p, 210)) ? 1 / n : 0);
    const w = flat();
    if (id === 'dual_momentum') {
      const m = mom(252), win = m[0] >= m[1] ? 0 : 1;
      w[m[win] > m[3] ? win : 2] = 1;
    } else if (id === 'risk_parity') {
      const inv = r.map(a => sd(trailing(a, 126))).map(v => v > 0 ? 1 / v : 0);
      const total = sum(inv);
      return total ? inv.map(x => x / total) : flat();
    } else if (id === 'low_volatility') {
      const ids = rank(r.map(a => sd(trailing(a, 252)))).slice(0, Math.round(.3 * n));
      ids.forEach(j => { w[j] = 1 / ids.length; });
    } else if (id === 'betting_against_beta') {
      const beta = r.slice(1).map(a => slope(trailing(a, 252), trailing(r[0], 252)));
      if (!beta.every(Number.isFinite)) return flat();
      const ids = rank(beta), k = Math.round(.3 * ids.length);
      const low = ids.slice(0, k), high = ids.slice(-k);
      const a = mean(low.map(i => beta[i])), b = mean(high.map(i => beta[i]));
      if (a > 0 && b > a) {
        low.forEach(i => { w[i + 1] = 2 * b / (a + b) / k; });
        high.forEach(i => { w[i + 1] = -2 * a / (a + b) / k; });
      }
    } else {
      const scores = id === 'short_term_reversal' ? mom(5).map(x => -x) : mom(252, 21);
      const order = rank(scores), k = Math.round(.2 * n);
      if (scores[order[0]] !== scores[order[n - 1]]) {
        order.slice(0, k).forEach(j => { w[j] = -1 / k; });
        order.slice(-k).forEach(j => { w[j] = 1 / k; });
      }
    }
    return w;
  }
  const end = id === 'turn_of_month' ? days.findIndex(d => d.startsWith(lastMonth)) : days.length;
  return {at, warm, end};
}

function stats(returns, ann) {
  let value = 1, peak = 1, dd = 0;
  const curve = returns.map(x => {
    value *= 1 + x;
    peak = Math.max(peak, value);
    dd = Math.min(dd, value / peak - 1);
    return value;
  });
  const years = returns.length / ann, vol = sd(returns) * Math.sqrt(ann);
  const sharpe = vol > 1e-12 ? mean(returns) * ann / vol : null;
  return {curve, years, dd, total: value - 1, cagr: value ** (1 / years) - 1, vol, sharpe,
    t: sharpe === null ? null : sharpe * Math.sqrt(years), hit: returns.filter(x => x > 0).length / returns.length};
}

export function simulate(id, series, {bps = 10, years = 0, holdout = 30, ann = 252} = {}) {
  if (!Object.hasOwn(models, id) || series.length < models[id][1] || series.length > models[id][2] ||
    ![252, 365].includes(ann) || !Number.isFinite(bps) || bps < 0 || bps > 500 ||
    ![0, 3, 5].includes(years) || ![20, 30, 40].includes(holdout)) throw Error('Check model, symbols, costs and test window.');
  const overnight = id === 'overnight_vs_intraday';
  const data = align(series, years, overnight), {days, c, o, r} = data;
  const {at, warm, end} = targets(id, data, ann);
  let held = r.map(() => 0), started = overnight;
  const rows = [];
  for (let i = warm + 1; i < end; i++) {
    const returns = r.map(a => a[i]);
    const bench = id === 'betting_against_beta' || id === 'dual_momentum' ? returns[0] : mean(returns);
    let turn, gross, intraday;
    if (overnight) {
      gross = o[i] / c[0][i - 1] - 1;
      turn = 2;
      intraday = c[0][i] / o[i] - 1 - turn * bps / 10000;
    } else {
      // Yesterday's decision fills today AFTER existing holdings earn today's return.
      const target = at(i - 1);
      if (target) started = true;
      if (!started) continue;
      gross = dot(held, returns);
      if (gross <= -1) throw Error('Simulated loss exhausted the portfolio.');
      const drift = held.map((w, j) => w * (1 + returns[j]) / (1 + gross));
      turn = target ? sum(target.map((w, j) => Math.abs(w - drift[j]))) : 0;
      held = target || drift;
    }
    const cost = turn * bps / 10000, net = gross - cost;
    if (!Number.isFinite(net) || net <= -1 || intraday <= -1) throw Error('Simulation exhausted capital. Review exposure and costs.');
    rows.push({day: days[i], gross, cost, net, turn, bench, intraday});
  }
  if (rows.length < 60) throw Error('Too few shared dates after the model warm-up.');
  const cut = Math.floor(rows.length * (1 - holdout / 100));
  const metric = (key, start = 0, stop) => stats(rows.slice(start, stop).map(x => x[key]), ann);
  return {rows, cut, ann, turnover: mean(rows.map(x => x.turn)) * ann, full: metric('net'), gross: metric('gross'),
    train: metric('net', 0, cut), test: metric('net', cut), bench: metric('bench'), benchTest: metric('bench', cut),
    intraday: overnight ? metric('intraday') : null, intradayTest: overnight ? metric('intraday', cut) : null};
}
