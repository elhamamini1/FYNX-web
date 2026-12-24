/* FYNX Terminal: the maths behind the CHARTS desk (pro-charts.js draws it). No DOM and no network, so it is tested on its own. */
(function (root) {
  'use strict';
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  // Relative strength index with Wilder's smoothing. The first n values have no reading.
  function rsi(closes, n = 14) {
    const out = Array(closes.length).fill(null); if (closes.length <= n) return out;
    let up = 0, dn = 0; const read = () => up + dn === 0 ? 50 : 100 * up / (up + dn);
    for (let i = 1; i <= n; i++) { const d = closes[i] - closes[i - 1]; if (d > 0) up += d / n; else dn -= d / n; }
    out[n] = read();
    for (let i = n + 1; i < closes.length; i++) { const d = closes[i] - closes[i - 1]; up = (up * (n - 1) + Math.max(d, 0)) / n; dn = (dn * (n - 1) + Math.max(-d, 0)) / n; out[i] = read(); }
    return out;
  }
  const FIB = [0, 0.236, 0.382, 0.5, 0.618, 0.764, 1];
  const fibonacci = (lo, hi) => FIB.map(k => ({k, price: lo + (hi - lo) * k}));
  // High, low and average of a window of {o, h, l, c} bars.
  function stats(rows) {
    let hi = 0, lo = 0, sum = 0; rows.forEach((r, i) => { if (r.h > rows[hi].h) hi = i; if (r.l < rows[lo].l) lo = i; sum += r.c; });
    return {hi, lo, high: rows[hi].h, low: rows[lo].l, avg: sum / rows.length, change: (rows.at(-1).c / rows[0].c - 1) * 100};
  }
  /* Trend channel: the straight line that best fits every close since the window's last turning point (its high or its low),
   * with parallel lines through the bars furthest above and below it. Needs at least 12 bars, or a tenth of the window. */
  function channel(rows) {
    const s = stats(rows), n = rows.length, need = Math.max(12, Math.ceil(n * 0.1)), from = [Math.max(s.hi, s.lo), Math.min(s.hi, s.lo), 0].find(i => n - i >= need); if (from === undefined) return null;
    let sx = 0, sy = 0, xx = 0, xy = 0; const m = n - from; for (let i = from; i < n; i++) { const x = i - from, y = rows[i].c; sx += x; sy += y; xx += x * x; xy += x * y; }
    const slope = (m * xy - sx * sy) / (m * xx - sx * sx), start = (sy - slope * sx) / m, at = i => start + slope * (i - from); let up = 0, dn = 0;
    for (let i = from; i < n; i++) { up = Math.max(up, rows[i].h - at(i)); dn = Math.min(dn, rows[i].l - at(i)); }
    return {from, slope, at, up, dn};
  }
  // Round axis steps.
  function steps(lo, hi, count) { const raw = (hi - lo) / Math.max(1, count); if (!(raw > 0)) return [lo]; const p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= raw * 0.999), out = []; for (let k = Math.ceil(lo / s - 1e-9); k * s <= hi + s * 1e-9; k++) out.push(Math.abs(k * s) < s * 1e-9 ? 0 : k * s); return out; }
  // Move labels apart so none overlap, keeping their order and staying inside the pane.
  function spread(ys, gap, lo, hi) {
    const o = ys.map((y, i) => ({i, y: Math.max(lo, Math.min(hi, y))})).sort((a, b) => a.y - b.y);
    for (let k = 1; k < o.length; k++) o[k].y = Math.max(o[k].y, o[k - 1].y + gap);
    if (o.length && o.at(-1).y > hi) { o.at(-1).y = hi; for (let k = o.length - 2; k >= 0; k--) o[k].y = Math.min(o[k].y, o[k + 1].y - gap); }
    const out = []; for (const x of o) out[x.i] = x.y; return out;
  }
  // "2026-12-23T09:30" on a clock in tz → UTC milliseconds.
  const formats = {};
  function zoned(local, tz) {
    const guess = Date.parse(local.length > 10 ? local + (local.length === 16 ? ':00Z' : 'Z') : local + 'T00:00:00Z'); if (!tz || !finite(guess)) return guess;
    const f = formats[tz] ||= new Intl.DateTimeFormat('en-US', {timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'});
    const off = t => { const p = Object.fromEntries(f.formatToParts(new Date(t)).map(x => [x.type, x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - t; };
    return guess - off(guess - off(guess));
  }
  // One country's trade with each partner in one year, from trade.json. Values in millions of dollars.
  function partners(data, code, year, order = 'total') {
    const k = data.years.indexOf(year), map = new Map(), get = c => map.get(c) || map.set(c, {code: c, name: data.countries[c]?.name || String(c), exp: 0, imp: 0}).get(c); if (k < 0) return [];
    for (const [i, j, v] of data.flows) { if (i === code) get(j).exp = v[k]; else if (j === code) get(i).imp = v[k]; }
    const rows = [...map.values()].map(r => ({...r, total: r.exp + r.imp, bal: r.exp - r.imp})).filter(r => r.total > 0);
    return order === 'deficit' ? rows.filter(r => r.bal < 0).sort((a, b) => a.bal - b.bal) : order === 'surplus' ? rows.filter(r => r.bal > 0).sort((a, b) => b.bal - a.bal) : rows.sort((a, b) => b[order] - a[order]);
  }
  const api = {FIB, rsi, fibonacci, stats, channel, steps, spread, zoned, partners};
  root.FynxProMath = api; if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
