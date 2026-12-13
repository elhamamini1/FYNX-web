/* Pure analytics for the Terminal. Daily observations can include a partial last session.
 * Never pad non-trading dates or use quote arrival order to align markets. */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FynxMonitorMath = factory();
})(globalThis, function () {
  'use strict';
  const valid = Number.isFinite;
  const day = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) &&
    valid(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
  function history(q) {
    const series = q?.history;
    if (!Array.isArray(series) || !series.length) return [];
    for (let i = 0; i < series.length; i++) {
      const row = series[i];
      if (!Array.isArray(row) || !day(row[0]) || !valid(row[1]) || row[1] <= 0 ||
        (i && row[0] <= series[i - 1][0])) return [];
    }
    return series;
  }
  function common(a, b) {
    const byDate = new Map(b);
    return a.filter(([date]) => byDate.has(date)).map(([date, price]) => [date, price, byDate.get(date)]);
  }
  const change = (a, b) => 100 * (b / a - 1);
  function risk(rows, n) {
    if (rows.length <= n || n < 2) return null;
    const points = rows.slice(-n - 1);
    let peak = points[0][1], dd = 0, av = 0, bv = 0, va = 0, vb = 0, cov = 0;
    for (let i = 1; i <= n; i++) {
      const a = change(points[i - 1][1], points[i][1]), b = change(points[i - 1][2], points[i][2]);
      const da = a - av, db = b - bv;
      av += da / i; bv += db / i;
      va += da * (a - av); vb += db * (b - bv); cov += da * (b - bv);
      peak = Math.max(peak, points[i][1]);
      dd = Math.min(dd, change(peak, points[i][1]));
    }
    const left = change(points[0][1], points[n][1]), right = change(points[0][2], points[n][2]);
    return {points, left, right, excess: left - right, dd, sigma: Math.sqrt(va / (n - 1)),
      corr: va > 0 && vb > 0 ? Math.max(-1, Math.min(1, cov / Math.sqrt(va * vb))) : null,
      beta: vb > 0 ? cov / vb : null};
  }
  // Transparent relative price ratio, not a proprietary index. x is the n-period
  // change in that ratio. y is the change in x over the last five common intervals.
  function trail(rows, n, endDate, length = 10) {
    const out = [], rel = i => rows[i][1] / rows[i][2], x = i => change(rel(i - n), rel(i));
    let end = rows.length - 1;
    while (end >= 0 && rows[end][0] > endDate) end--;
    if (end < 0 || rows[end][0] !== endDate) return out;
    for (let i = Math.max(n + 5, end - length + 1); i <= end; i++) {
      out.push({date: rows[i][0], x: x(i), y: x(i) - x(i - 5)});
    }
    return out;
  }
  // Each observed node is the out-of-the-money side with a two-sided quote.
  // Use exact listed strikes. Never fill holes or blend expiries.
  function surface(u, today) {
    if (!valid(u?.price) || u.price <= 0 || !Array.isArray(u.expiries)) return [];
    return u.expiries.filter(e => day(e?.date) && e.date > today && Array.isArray(e.chain)).map(e => {
      const nodes = new Map();
      for (const row of e.chain) {
        if (!valid(row?.strike) || row.strike <= 0) continue;
        const side = row.strike >= u.price ? 'call' : 'put', q = row[side];
        if (!valid(q?.bid) || !valid(q.ask) || q.bid <= 0 || q.ask < q.bid || !valid(q.iv) || q.iv <= 0) continue;
        nodes.set(row.strike, {strike: row.strike, side, iv: q.iv * 100, bid: q.bid, ask: q.ask});
      }
      return {date: e.date, nodes, move: e.movePercent, atm: e.atmIV};
    }).sort((a, b) => a.date.localeCompare(b.date));
  }
  // Intercept-only Newey-West standard error, Bartlett weights, finite sample
  // correction. Bandwidth follows statsmodels cov_hac. No annualisation.
  function evidence(eq, start, end) {
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end >= eq.length ||
        end - start < 2 || !valid(eq[start]) || eq[start] <= 0) return null;
    const r = [];
    for (let i = start + 1; i <= end; i++) {
      if (!valid(eq[i]) || eq[i] <= 0) return null;
      r.push(eq[i] / eq[i - 1] - 1);
    }
    const n = r.length, lags = Math.min(n - 1, Math.floor(4 * (n / 100) ** (2 / 9)));
    const mean = r.reduce((s, x) => s + x, 0) / n, d = r.map(v => v - mean);
    let sum = d.reduce((s, v) => s + v * v, 0);
    for (let k = 1; k <= lags; k++) {
      let cross = 0;
      for (let i = k; i < n; i++) cross += d[i] * d[i - k];
      sum += 2 * (1 - k / (lags + 1)) * cross;
    }
    const se = Math.sqrt(sum / (n * (n - 1)));
    return {n, mean, lags, t: valid(se) && se > Number.EPSILON ? mean / se : null};
  }
  function excerpts(raw) {
    const topics = [
      ['Outlook', /\b(guidance|guide|outlook|forecast|expect\w*|project\w*|raise[ds]?|lower\w*|anticipate\w*)\b/i],
      ['Margins', /\b(margin\w*|costs?|profit\w*|ebitda|operating income|expenses?)\b/i],
      ['Demand', /\b(revenue|sales|backlog|bookings|demand|orders|growth)\b/i],
      ['Capital', /\b(cash|capex|debt|dividend\w*|repurchase\w*|buyback\w*|liquidity)\b/i],
      ['Risks', /\b(risks?|uncertain\w*|headwind\w*|pressure\w*|tariff\w*|delay\w*)\b/i]
    ];
    const lines = raw.split(/\r?\n/).map((s, i) => ({line: i + 1, s: s.trim()})).filter(x => x.s);
    return topics.map(([topic, re]) => ({topic, hits: lines.filter(x => re.test(x.s))}));
  }
  return {history, common, risk, change, trail, surface, evidence, excerpts};
});
