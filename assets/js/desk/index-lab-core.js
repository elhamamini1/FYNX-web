/* Dated price-return simulations. All amounts in the ledger are points of starting capital (100). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FynxIndexLab = api;
})(globalThis, function () {
  'use strict';
  const sum = values => values.reduce((a, b) => a + b, 0);
  const ticker = s => String(s).trim().toUpperCase().replaceAll('-', '.');
  const valid = s => /^[A-Z][A-Z0-9.]{0,9}$/.test(s);
  const isDay = day => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day;
  function catalog(history, markets, stocks = []) {
    const labels = new Map(stocks.map(r => [ticker(r.symbol), r])), assets = new Map();
    function add(s, name, sector, series, stale, source) {
      const symbol = ticker(s);
      if (!valid(symbol) || !Array.isArray(series)) return;
      const prices = new Map();
      for (const point of series) {
        if (Array.isArray(point) && isDay(point[0]) && Number.isFinite(point[1]) && point[1] > 0) prices.set(point[0], point[1]);
      }
      if (prices.size < 2) return;
      assets.set(symbol, {symbol, name: name || symbol, sector: sector || 'Unclassified', prices, stale: !!stale, source});
    }
    // Use one source per instrument. The smaller terminal snapshot also supplies USD fund benchmarks.
    for (const q of Object.values(markets?.quotes || {})) {
      if (q?.currency !== 'USD' || !(q.group === 'Stocks' || / funds$/i.test(q.group))) continue;
      const sector = q.group === 'Stocks' ? labels.get(ticker(q.symbol))?.sector : q.group;
      add(q.symbol, q.name, sector, q.history, q.stale || markets.stale, 'Markets');
    }
    if (Array.isArray(history?.dates)) for (const [s, series] of Object.entries(history.prices || {})) {
      if (!Array.isArray(series) || series.length !== history.dates.length) continue;
      const info = labels.get(ticker(s));
      add(s, info?.name, info?.sector, series.map((price, j) => [history.dates[j], price]), history.stale, 'History');
    }
    return assets;
  }

  function parse(text) {
    const seen = new Set(), rows = [];
    for (const [n, line] of String(text).split(/\r?\n/).entries()) {
      if (!line.trim()) continue;
      const parts = line.trim().split(/\s*,\s*|\s+/), symbol = ticker(parts[0]), rate = parts[1] ?? '1';
      const amount = Number(rate.replace(/%$/, ''));
      if (!valid(symbol) || parts.length > 2 || !/^(?:\d+\.?\d*|\.\d+)%?$/.test(rate) || !Number.isFinite(amount) || amount <= 0) {
        throw Error(`Check line ${n + 1}. Enter one ticker and a positive weight, such as JPM 25.`);
      }
      if (seen.has(symbol)) throw Error(`${symbol} appears twice. Combine its weights on a single line.`);
      seen.add(symbol);
      rows.push({symbol, amount});
    }
    if (!rows.length || rows.length > 50) throw Error('Enter between 1 and 50 different symbols.');
    const total = sum(rows.map(r => r.amount));
    if (!Number.isFinite(total)) throw Error('Reduce the weights and try again.');
    return rows.map(r => ({symbol: r.symbol, weight: r.amount / total}));
  }

  // Deduct costs from the same capital being invested. Buys, sales and fees must balance.
  function reset(values, weights, rate) {
    const before = sum(values);
    const volume = capital => sum(values.map((value, i) => Math.abs(weights[i] * capital - value)));
    let after = before;
    // At most 5% per side, so this converges to floating-point precision in 14 steps.
    for (let n = 0; n < 14; n++) after = before - rate * volume(after);
    const positions = weights.map(w => w * after);
    return {positions, cost: before - after, turnover: volume(after) / (2 * before)};
  }
  function risk(path, gap) {
    const a = [], b = [];
    let peak = 100, drawdown = 0;
    for (let k = 1; k < path.length; k++) {
      peak = Math.max(peak, path[k].index);
      drawdown = Math.min(drawdown, path[k].index / peak - 1);
      a.push(path[k].index / path[k - 1].index - 1);
      b.push(path[k].benchmark / path[k - 1].benchmark - 1);
    }
    if (a.length < 20 || gap) return {drawdown, volatility: null, tracking: null, beta: null};
    const cov = (x, y) => {
      const mx = sum(x) / x.length, my = sum(y) / y.length;
      return sum(x.map((v, i) => (v - mx) * (y[i] - my))) / (x.length - 1);
    };
    const diff = a.map((v, i) => v - b[i]), variance = cov(b, b);
    return {drawdown, volatility: Math.sqrt(252 * cov(a, a)), tracking: Math.sqrt(252 * cov(diff, diff)),
      beta: variance > 1e-16 ? cov(a, b) / variance : null};
  }
  const bucket = (day, cycle) => cycle === 'monthly' ? day.slice(0, 7) : day.slice(0, 4) + Math.floor((Number(day.slice(5, 7)) - 1) / 3);
  function simulate(assets, {text, benchmark, cycle, bps, window}) {
    const weights = parse(text);
    if (!['hold', 'monthly', 'quarterly'].includes(cycle)) throw Error('Select a rebalance schedule.');
    if (!['all', '21', '63', '126'].includes(window)) throw Error('Select a lookback period.');
    if (!Number.isFinite(bps) || bps < 0 || bps > 500) throw Error('Enter a trading cost between 0 and 500 basis points.');
    const missing = weights.filter(w => !assets.has(w.symbol));
    if (missing.length) throw Error('Dated prices unavailable for ' + missing.map(w => w.symbol).join(', ') + '. Choose another ticker or refresh the data.');
    const ref = assets.get(benchmark);
    if (benchmark !== 'equal' && !ref) throw Error(`${benchmark} history is unavailable. Choose a different benchmark or refresh the data.`);
    const members = weights.map(w => assets.get(w.symbol)), series = ref ? [...members, ref] : members;
    const dates = [...new Set(series.flatMap(s => [...s.prices.keys()]))].sort();
    const shared = dates.filter(d => series.every(s => s.prices.has(d)));
    if (shared.length < 2) throw Error('The selected symbols and benchmark have fewer than two shared price dates. Change the selection.');
    const days = window === 'all' ? shared : shared.slice(-Number(window) - 1);
    const first = days[0], last = days.at(-1);
    const omitted = dates.filter(d => first <= d && d <= last).length - days.length;
    const gap = omitted > 0 || days.some((day, i) => i && Date.parse(day) - Date.parse(days[i - 1]) > 5 * 864e5);
    const target = weights.map(w => w.weight);
    let values = target.map(w => w * 100);
    const contribution = target.map(() => 0), events = [];
    const path = [{day: first, index: 100, benchmark: 100, hold: 100, cost: 0, turnover: 0}];
    for (let j = 1; j < days.length; j++) {
      const day = days[j], prev = days[j - 1];
      const growth = members.map(s => s.prices.get(day) / s.prices.get(first));
      const hold = 100 * sum(growth.map((x, i) => x * target[i]));
      const level = 100 * (ref ? ref.prices.get(day) / ref.prices.get(first) : sum(growth) / members.length);
      values = values.map((v, i) => {
        const next = v * (members[i].prices.get(day) / members[i].prices.get(prev));
        contribution[i] += next - v;
        return next;
      });
      let cost = 0, turnover = 0;
      if (cycle !== 'hold' && j < days.length - 1 && bucket(day, cycle) !== bucket(prev, cycle)) {
        const rebalance = reset(values, target, bps / 10000);
        ({cost, turnover, positions: values} = rebalance);
        events.push({day, cost, turnover, index: sum(values)});
      }
      const index = sum(values);
      if (![index, hold, level].every(n => Number.isFinite(n) && n > 0)) throw Error('The prices are outside the supported range.');
      path.push({day, index, benchmark: level, hold, cost, turnover});
    }
    const end = path.at(-1), sections = new Map();
    const rows = members.map(({symbol, sector, name, source, prices}, i) => {
      const final = values[i] / end.index;
      const group = sections.get(sector) || {sector, target: 0, final: 0, points: 0, count: 0};
      group.count++; group.target += target[i]; group.final += final; group.points += contribution[i];
      sections.set(sector, group);
      return {symbol, sector, name, source, target: target[i], final, points: contribution[i], change: prices.get(last) / prices.get(first) - 1};
    });
    const byImpact = (a, b) => b.points - a.points;
    return {benchmark, cycle, bps, rows: rows.sort(byImpact), sectors: [...sections.values()].sort(byImpact), path, events, end,
      first, last, gap, omitted, short: window !== 'all' && days.length <= Number(window),
      stale: series.some(s => s.stale), newer: dates.at(-1) > last, effective: 1 / sum(rows.map(r => r.final ** 2)),
      risk: risk(path, gap), cost: sum(events.map(r => r.cost)), turnover: sum(events.map(r => r.turnover))};
  }

  return {catalog, parse, simulate, ticker};
});
