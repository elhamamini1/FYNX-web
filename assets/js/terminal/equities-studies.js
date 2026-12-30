/* Each output index is aligned to the corresponding input bar. Never
 * substitute zero for a missing observation or calculate from a partial window. */
(function (root) {
  'use strict';
  const ok = Number.isFinite;
  const sum = (a) => a.reduce((s, v) => s + v, 0),
    mean = (a) => sum(a) / a.length;
  const safe = (a, b) => (ok(a) && ok(b) && b !== 0 ? a / b : NaN);
  const roll = (a, n, f) =>
    a.map((_, i) => {
      if (i < n - 1) return NaN;
      const w = a.slice(i - n + 1, i + 1);
      return w.every(ok) ? f(w) : NaN;
    });
  const ma = (a, n) => roll(a, n, mean),
    max = (a, n) => roll(a, n, (x) => Math.max(...x)),
    min = (a, n) => roll(a, n, (x) => Math.min(...x));
  const combine = (a, b, f) => a.map((v, i) => (ok(v) && ok(b[i]) ? f(v, b[i]) : NaN));
  const diff = (a, b) => combine(a, b, (x, y) => x - y);
  const shift = (a, n = 1) => a.map((_, i) => a[i - n] ?? NaN);
  function ema(a, n, alpha = 2 / (n + 1)) {
    let prev = NaN,
      count = 0;
    return a.map((x, i) => {
      if (!ok(x)) {
        count = 0;
        prev = NaN;
        return NaN;
      }
      if (++count < n) return NaN;
      prev = count === n ? mean(a.slice(i - n + 1, i + 1)) : prev + (x - prev) * alpha;
      return prev;
    });
  }
  const wilder = (a, n) => ema(a, n, 1 / n);
  const cumulative = (a) => {
    let s = 0;
    return a.map((x) => (s += x));
  };
  const pos = (x) => Math.max(0, x);
  function studies(rows, keys, lower, from = 0, settings = {}) {
    const c = rows.map((x) => x.close),
      o = rows.map((x) => x.open ?? NaN),
      h = rows.map((x) => x.high ?? NaN),
      l = rows.map((x) => x.low ?? NaN),
      vol = rows.map((x) => x.volume ?? NaN);
    const prev = shift(c),
      delta = diff(c, prev),
      mid = c.map((_, i) => (h[i] + l[i]) / 2),
      typ = c.map((x, i) => (2 * mid[i] + x) / 3);
    const tr = c.map((_, i) => (i ? Math.max(h[i], prev[i]) - Math.min(l[i], prev[i]) : h[i] - l[i]));
    const channel = (n) => combine(max(h, n), min(l, n), (a, b) => (a + b) / 2);
    const osc = (a, b, d, n) => {
      const top = max(a, n),
        btm = min(b, n);
      return d.map((x, i) => 100 * safe(x - btm[i], top[i] - btm[i]));
    };
    const top = [],
      bottom = [];
    const add = (name, values, mode = 'line') => top.push({name, values, mode});
    for (const key of keys) {
      if (/^ma(20|50|200)$/.test(key)) add('MA ' + key.slice(2), ma(c, +key.slice(2)));
      if (/^ema(9|21)$/.test(key)) add('EMA ' + key.slice(3), ema(c, +key.slice(3)));
      if (key === 'cross') for (const n of [26, 50, 200]) add('EMA ' + n, ema(c, n));
      if (key === 'bb' || key === 'keltner') {
        const bb = key === 'bb',
          m = bb ? ma(c, 20) : ema(c, 20);
        const width = bb
          ? roll(c, 20, (w) => {
              const avg = mean(w);
              return Math.sqrt(mean(w.map((x) => (x - avg) ** 2)));
            })
          : wilder(tr, 10);
        for (const i of [1, 0, -1])
          add(
            (bb ? 'BB' : 'KC') + ['−', '·', '+'][i + 1],
            m.map((x, j) => x + i * 2 * width[j])
          );
      }
      if (key === 'donchian') {
        add('DC high', max(h, 20));
        add('DC low', min(l, 20));
      }
      if (key === 'vwap') {
        const anchor = settings.anchor || 'visible';
        const bucket = (day) => {
          if (anchor === 'day') return day;
          if (anchor === 'week') {
            const d = new Date(day + 'T00:00:00Z');
            d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
            return d.toISOString().slice(0, 10);
          }
          if (anchor === 'month') return day.slice(0, 7);
          if (anchor === 'quarter') return day.slice(0, 4) + 'Q' + Math.ceil(+day.slice(5, 7) / 3);
          if (anchor === 'year') return day.slice(0, 4);
          return 'visible';
        };
        let group,
          volume = 0,
          avg = 0,
          m2 = 0;
        const sigma = [];
        const vwap = typ.map((x, i) => {
          if (anchor === 'visible' && i < from) return NaN;
          const next = bucket(rows[i].date?.slice(0, 10));
          if (next !== group) {
            group = next;
            volume = avg = m2 = 0;
          }
          const weight = vol[i];
          if (!ok(x) || !ok(weight)) {
            volume = NaN;
            return NaN;
          }
          if (weight > 0) {
            volume += weight;
            const delta = x - avg;
            avg += (delta * weight) / volume;
            m2 += weight * delta * (x - avg);
          }
          sigma[i] = Math.sqrt(Math.max(0, safe(m2, volume)));
          return volume > 0 ? avg : NaN;
        });
        add('VWAP', vwap);
        if (settings.bands)
          for (const sign of [1, -1])
            add(
              sign > 0 ? 'VWAP +1σ' : 'VWAP −1σ',
              vwap.map((x, i) => x + sign * sigma[i])
            );
      }
      if (key === 'custom') {
        const n = settings.period || 100,
          exp = settings.average === 'EMA';
        add((exp ? 'EMA ' : 'MA ') + n, (exp ? ema : ma)(c, n));
      }
      if (key === 'bbi') {
        const bands = [3, 6, 12, 24].map((n) => ma(c, n));
        add(
          'BBI',
          c.map((_, i) => mean(bands.map((a) => a[i])))
        );
      }
      if (key === 'cloud') {
        const fast = channel(9),
          base = channel(26);
        add('Tenkan', fast);
        add('Kijun', base);
        add(
          'Span A',
          shift(
            combine(fast, base, (x, y) => (x + y) / 2),
            26
          )
        );
        add('Span B', shift(channel(52), 26));
        add('Chikou', shift(c, -26));
      }
      if (key === 'pivot') {
        const p = shift(typ),
          a = shift(h),
          b = shift(l),
          r = diff(a, b);
        add('P', p, 'dot');
        for (const sign of [1, -1]) {
          const first = p.map((x, i) => 2 * x - (sign > 0 ? b : a)[i]);
          [first, p.map((x, i) => x + sign * r[i]), first.map((x, i) => x + sign * r[i])].forEach((v, i) =>
            add((sign > 0 ? 'R' : 'S') + (i + 1), v, 'dot')
          );
        }
      }
      if (key === 'trend') {
        const atr = wilder(tr, 10);
        let high,
          low,
          bull = false;
        add(
          'Supertrend',
          mid.map((v, i) => {
            if (!ok(v) || !ok(atr[i])) {
              high = low = undefined;
              return NaN;
            }
            const u = v + 3 * atr[i],
              d = v - 3 * atr[i];
            high = high == null || prev[i] > high ? u : Math.min(high, u);
            low = low == null || prev[i] < low ? d : Math.max(low, d);
            bull = bull ? c[i] >= low : c[i] > high;
            return bull ? low : high;
          }),
          'dot'
        );
      }
      if (key === 'sar') {
        let up = c[1] >= c[0],
          ep = up ? h[0] : l[0],
          sar = up ? l[0] : h[0],
          af = 0.02;
        add(
          'SAR',
          c.map((_, i) => {
            if (!i) return NaN;
            sar += af * (ep - sar);
            sar = up ? Math.min(sar, l[i - 1], l[i - 2] ?? Infinity) : Math.max(sar, h[i - 1], h[i - 2] ?? -Infinity);
            if (up ? l[i] < sar : h[i] > sar) {
              up = !up;
              sar = ep;
              ep = up ? h[i] : l[i];
              af = 0.02;
            } else if (up ? h[i] > ep : l[i] < ep) {
              ep = up ? h[i] : l[i];
              af = Math.min(0.2, af + 0.02);
            }
            return sar;
          }),
          'dot'
        );
      }
      if (key === 'zig') {
        const z = c.map(() => NaN);
        let dir = 0,
          k = 0;
        for (let i = 1; i < c.length; i++) {
          if ((dir >= 0 && c[i] <= 0.95 * c[k]) || (dir <= 0 && c[i] >= 1.05 * c[k])) {
            z[k] = c[k];
            dir = Math.sign(c[i] - c[k]);
            k = i;
          } else if (dir * (c[i] - c[k]) > 0) k = i;
        }
        z[k] = c[k];
        add('Zig zag · provisional', z, 'join');
      }
    }
    const put = (name, values, mode = 'line') => bottom.push({name, values, mode});
    if (lower === 'rsi' || lower === 'srsi') {
      const g = wilder(delta.map(pos), 14),
        loss = wilder(
          delta.map((x) => pos(-x)),
          14
        );
      const r = g.map((x, i) => (x + loss[i] === 0 ? 50 : 100 * safe(x, x + loss[i])));
      if (lower === 'rsi') put('RSI', r);
      else {
        const k = ma(osc(r, r, r, 14), 3);
        put('K', k);
        put('D', ma(k, 3));
      }
    }
    if (lower === 'macd' || lower === 'dma') {
      const macd = lower === 'macd',
        m = macd ? diff(ema(c, 12), ema(c, 26)) : diff(ma(c, 10), ma(c, 50)),
        s = macd ? ema(m, 9) : ma(m, 10);
      put(lower.toUpperCase(), m);
      put('Signal', s);
      if (macd) put('Δ', diff(m, s), 'bar');
    }
    if (lower === 'atr') put('ATR', wilder(tr, 14));
    if (lower === 'obv') put('OBV', cumulative(delta.map((x, i) => (i ? Math.sign(x) * vol[i] : 0))));
    if (lower === 'pvt') put('PVT', cumulative(delta.map((x, i) => (i ? (vol[i] * x) / prev[i] : 0))));
    if (lower === 'adx') {
      const u = diff(h, shift(h)),
        d = diff(shift(l), l),
        atr = wilder(tr, 14);
      const di = (a, b) =>
        wilder(
          a.map((x, i) => (!ok(x) || !ok(b[i]) ? NaN : x > b[i] ? pos(x) : 0)),
          14
        ).map((x, i) => 100 * safe(x, atr[i]));
      const plus = di(u, d),
        minus = di(d, u);
      put(
        'ADX',
        wilder(
          plus.map((x, i) => 100 * safe(Math.abs(x - minus[i]), x + minus[i])),
          14
        )
      );
      put('+DI', plus);
      put('−DI', minus);
    }
    if (lower === 'stoch' || lower === 'will') {
      const k = osc(h, l, c, 14);
      if (lower === 'will')
        put(
          '%R',
          k.map((x) => x - 100)
        );
      else {
        put('K', k);
        put('D', ma(k, 3));
      }
    }
    if (lower === 'kdj') {
      const k = wilder(osc(h, l, c, 9), 3),
        d = wilder(k, 3);
      put('K', k);
      put('D', d);
      put(
        'J',
        k.map((x, i) => 3 * x - 2 * d[i])
      );
    }
    if (lower === 'cci')
      put(
        'CCI',
        roll(typ, 20, (w) => {
          const m = mean(w);
          return safe(w.at(-1) - m, 0.015 * mean(w.map((x) => Math.abs(x - m))));
        })
      );
    if (lower === 'ao') put('AO', diff(ma(mid, 5), ma(mid, 34)), 'bar');
    if (lower === 'mom') put('Momentum', diff(c, shift(c, 10)));
    const pct = (a, b) => combine(a, b, (x, y) => 100 * (safe(x, y) - 1));
    if (lower === 'roc') put('ROC', pct(c, shift(c, 9)));
    if (lower === 'trix') {
      const v = ema(ema(ema(c, 18), 18), 18);
      put('TRIX', pct(v, shift(v)));
    }
    if (lower === 'bias' || lower === 'stretch')
      for (const n of lower === 'bias' ? [6, 12, 24] : [50]) put('Bias ' + n, pct(c, ma(c, n)));
    if (lower === 'zscore') {
      const distance = pct(c, ma(c, 200));
      put(
        'MA 200 distance · 60-bar z',
        roll(distance, 60, (w) => {
          const avg = mean(w),
            sd = Math.sqrt(mean(w.map((x) => (x - avg) ** 2)));
          return safe(w.at(-1) - avg, sd);
        })
      );
    }
    if (lower === 'psy') {
      const v = ma(
        delta.map((x) => (!ok(x) ? NaN : x > 0 ? 100 : 0)),
        12
      );
      put('PSY', v);
      put('MA 6', ma(v, 6));
    }
    const ratio = (a, b) => combine(roll(a, 26, sum), roll(b, 26, sum), (x, y) => 100 * safe(x, y));
    if (lower === 'brar' || lower === 'cr') {
      const ref = lower === 'cr' ? shift(mid) : prev;
      put(lower === 'cr' ? 'CR' : 'BR', ratio(diff(h, ref).map(pos), diff(ref, l).map(pos)));
      if (lower === 'brar') put('AR', ratio(diff(h, o), diff(o, l)));
    }
    if (lower === 'vr') {
      const side = (s) => delta.map((x, i) => (ok(x) ? vol[i] * (x === 0 ? 0.5 : x * s > 0 ? 1 : 0) : NaN));
      const v = ratio(side(1), side(-1));
      put('VR', v);
      put('MA 6', ma(v, 6));
    }
    if (lower === 'eom')
      put(
        'EOM',
        ma(
          diff(mid, shift(mid)).map((x, i) => safe(x * (h[i] - l[i]) * 1e8, vol[i])),
          14
        )
      );
    return {top, bottom};
  }
  if (typeof module === 'object' && module.exports) module.exports = studies;
  else root.FynxEquityStudies = studies;
})(globalThis);
