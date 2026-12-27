/* Public research calculations. Returns, weights and thresholds are in percentage points. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FynxStudies = api;
})(globalThis, function () {
  'use strict';
  const day = 86400000;
  const keys = ['XAUUSD', 'SPX500', 'EURUSD'];
  const names = ['Gold', 'US 500 CFD', 'EUR/USD'];
  const sum = (a) => a.reduce((n, x) => n + x, 0);
  const mean = (a) => sum(a) / a.length;
  const validDate = (d) =>
    /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
  function matched(series, now = Date.now(), count = keys.length) {
    if (series.length !== count) throw Error('Incomplete market set');
    const prices = series.map(
      (list) =>
        new Map(
          list
            .filter(
              ({ d, c }) =>
                validDate(d) &&
                Date.parse(d) + day <= now &&
                ![0, 6].includes(new Date(d).getUTCDay()) &&
                Number.isFinite(c) &&
                c > 0
            )
            .map((r) => [r.d, r.c])
        )
    );
    const dates = [...prices[0].keys()].filter((d) => prices.every((p) => p.has(d))).sort();
    return dates.map((d) => ({ d, closes: prices.map((p) => p.get(d)) }));
  }
  function returns(prices) {
    return prices.slice(1).map(({ d, closes }, i) => ({
      d,
      prev: prices[i].d,
      values: closes.map((c, j) => (c / prices[i].closes[j] - 1) * 100)
    }));
  }
  // 95% Wilson score interval, in percent: how far the rate could sit from the observed one with this few dates.
  function interval(hits, total) {
    const z = 1.959964,
      p = hits / total,
      d = 1 + (z * z) / total;
    const mid = (p + (z * z) / (2 * total)) / d;
    const half = (z / d) * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total));
    return [Math.max(0, mid - half) * 100, Math.min(1, mid + half) * 100];
  }
  const hit = (r, i, t) => Math.abs(r.values[i]) >= t;
  function compare(prices, calendar, group = 'fed', threshold = 1, exclude2020 = false) {
    const claims = group === 'claims';
    const dates = claims ? calendar.claims : Object.keys(calendar.fed);
    const set = new Set(dates);
    if (
      !set.size ||
      !dates.every(validDate) ||
      !['fed', 'cut', 'hold', 'hike', 'claims'].includes(group) ||
      ![0.5, 1, 2].includes(threshold)
    )
      throw Error('Invalid study');
    // Published windows. Claims dates start with the archive in 2023 and run to the last full month of bundled closes.
    const [first, end] = claims ? ['2023-01-01', '2026-11-01'] : ['2017-01-01', '2026-01-01'];
    const rows = returns(prices).filter((r) => {
      if (r.d < first || r.d >= end || (exclude2020 && r.d.startsWith('2020'))) return false;
      if (Date.parse(r.d) - Date.parse(r.prev) > 4 * day) return false;
      // Avoid assigning Sunday decisions or releases without a shared close to comparison days.
      if (dates.some((t) => r.prev < t && t < r.d)) return false;
      return claims || group === 'fed' || !set.has(r.d) || calendar.fed[r.d] === group;
    });
    const events = rows.filter((r) => set.has(r.d));
    const other = rows.filter((r) => !set.has(r.d));
    if (!events.length || !other.length) throw Error('No matched dates');
    const stats = names.map((name, i) => {
      const large = events.filter((r) => hit(r, i, threshold));
      const count = other.filter((r) => hit(r, i, threshold)).length;
      return {
        name,
        hits: large.length,
        up: large.filter((r) => r.values[i] > 0).length,
        total: events.length,
        otherHits: count,
        otherTotal: other.length,
        rate: (100 * large.length) / events.length,
        range: interval(large.length, events.length),
        otherRange: interval(count, other.length),
        baseline: (100 * count) / other.length
      };
    });
    return { rows, events, stats };
  }
  function correlation(a, b) {
    if (a.length < 2 || a.length !== b.length) return null;
    const x = mean(a),
      y = mean(b);
    const denom = Math.sqrt(sum(a.map((n) => (n - x) ** 2)) * sum(b.map((n) => (n - y) ** 2)));
    return denom ? sum(a.map((n, i) => (n - x) * (b[i] - y))) / denom : null;
  }
  function brief(prices, date, windowSize = 20) {
    const end = prices.findIndex((p) => p.d === date);
    if (![20, 60, 120].includes(windowSize) || end < windowSize) throw Error('Insufficient history');
    const history = prices.slice(end - windowSize, end + 1);
    const changes = returns(history);
    const series = names.map((_, i) => changes.map((r) => r.values[i]));
    const markets = names.map((name, i) => {
      const values = series[i],
        avg = mean(values),
        last = values.at(-1);
      const high = Math.max(...history.map((row) => row.closes[i]));
      return {
        name,
        last,
        change: (history.at(-1).closes[i] / history[0].closes[i] - 1) * 100,
        rank: values.filter((n) => Math.abs(n) >= Math.abs(last)).length,
        volatility: Math.sqrt((sum(values.map((n) => (n - avg) ** 2)) / (windowSize - 1)) * 252),
        belowHigh: (history.at(-1).closes[i] / high - 1) * 100,
        correlations: series.map((b) => correlation(values, b))
      };
    });
    return {
      markets,
      prev: changes.at(-1).prev,
      start: history[0].d,
      up: markets.filter((m) => m.last > 0).length
    };
  }

  function pathStats(daily) {
    let wealth = 1,
      peak = 1,
      maxDrawdown = 0,
      bottom = 0,
      peakIndex = 0,
      from = 0;
    const curve = [wealth];
    daily.forEach((v, i) => {
      wealth *= 1 + v / 100;
      curve.push(wealth);
      if (wealth >= peak) {
        peak = wealth;
        peakIndex = i + 1;
      }
      if (wealth / peak - 1 < maxDrawdown) {
        maxDrawdown = wealth / peak - 1;
        bottom = i + 1;
        from = peakIndex;
      }
    });
    const recovery = curve.findIndex((v, i) => i > bottom && v >= curve[from]);
    return { change: (wealth - 1) * 100, drawdown: maxDrawdown * 100, from, bottom, recovery, curve };
  }
  function pairStats(rows, n) {
    if (![20, 60, 252, 756].includes(n) || rows.length !== n + 1 || rows.some((r) => r.closes.length !== 2))
      throw Error('Insufficient shared history');
    const data = returns(rows);
    const [a, b] = [0, 1].map((i) => data.map((r) => r.values[i]));
    return { paths: [pathStats(a), pathStats(b)], corr: correlation(a, b) };
  }
  function stress(prices, weights, cost, loss) {
    if (
      weights.length !== 3 ||
      !weights.every((w) => Number.isFinite(w) && w >= 0) ||
      Math.abs(sum(weights) - 100) > 1e-7 ||
      !Number.isFinite(cost) ||
      cost < 0 ||
      cost > 100 ||
      !(loss > 0 && loss <= 100) ||
      prices.length < 21
    ) {
      throw Error(
        'Use at least 21 shared closes, weights adding to 100%, a cost of 0–100 bps and a loss threshold above 0% up to 100%.'
      );
    }
    const rows = returns(prices);
    const daily = rows.map((r) => sum(r.values.map((v, j) => (v * weights[j]) / 100)) - cost / 100);
    const worst = daily.indexOf(Math.min(...daily));
    // A fixed seed makes the 20-session resampling experiment reproducible.
    let seed = 6137;
    const pick = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return daily[Math.floor((seed / 4294967296) * daily.length)];
    };
    const trials = Array.from({ length: 1000 }, () => pathStats(Array.from({ length: 20 }, pick)).change).sort(
      (a, b) => a - b
    );
    return {
      ...pathStats(daily),
      daily,
      worst: rows[worst].d,
      min: daily[worst],
      parts: weights.map((w, i) => (w * rows[worst].values[i]) / 100),
      low: trials[49],
      median: trials[499],
      high: trials[949],
      breaches: trials.filter((v) => v <= -loss).length
    };
  }
  return { keys, names, matched, returns, compare, brief, pairStats, stress, hit, interval, validDate };
});
