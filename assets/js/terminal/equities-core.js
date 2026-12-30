/* Linked equities workspace. Saved layouts contain only bounded preferences.
 * No feed responses, watchlist contents, notes or history entries. */
(function (root) {
  'use strict';
  const finite = Number.isFinite;
  const ticker = (value) => {
    const id =
      typeof value === 'string'
        ? value
            .trim()
            .toUpperCase()
            .replace(/^\$/, '')
            .replace(/^([A-Z]+)\.([AB])$/, '$1-$2')
        : '';
    return /^[A-Z0-9^][A-Z0-9.^=-]{0,17}$/.test(id) && !['CONSTRUCTOR', 'PROTOTYPE'].includes(id) ? id : '';
  };
  const kinds = {
    company: 'Company',
    chart: 'Price chart',
    watch: 'Watchlist',
    filings: 'SEC filings',
    news: 'News',
    movers: 'Movers'
  };
  const tabs = {
    overview: 'Overview',
    accounts: 'Financials',
    analysts: 'Analysts',
    estimates: 'Estimates',
    events: 'Events',
    owners: 'Ownership',
    funds: 'ETF holdings',
    people: 'People',
    congress: 'Congress filings',
    short: 'Short interest',
    sales: 'Revenue mix',
    debt: 'Debt maturities',
    risk: 'Returns & risk',
    options: 'Options',
    history: 'Price history',
    intraday: 'Intraday history',
    season: 'Seasonality',
    research: 'Research tools'
  };
  const ranges = {
    '1D': '1d',
    '5D': '5d',
    '1M': '2y',
    '3M': '2y',
    '6M': '2y',
    YTD: '2y',
    '1Y': '2y',
    '2Y': '2y',
    '5Y': '5y',
    '10Y': '10y'
  };
  const overlays = {
    ma20: 'MA 20',
    ma50: 'MA 50',
    ma200: 'MA 200',
    ema9: 'EMA 9',
    ema21: 'EMA 21',
    cross: 'EMA 26 / 50 / 200',
    bb: 'Bollinger 20 ±2σ',
    keltner: 'Keltner 20 / 2',
    donchian: 'Donchian 20',
    vwap: 'VWAP',
    custom: 'Custom average',
    profile: 'Volume profile',
    sar: 'Parabolic SAR',
    trend: 'Supertrend 10 / 3',
    cloud: 'Ichimoku 9 / 26 / 52',
    zig: 'Zig zag 5%',
    pivot: 'Prior pivots',
    bbi: 'BBI',
    walls: 'Gamma walls',
    move: 'ATM straddle range',
    journal: 'Journal dates',
    regime: 'MA trend state'
  };
  const lower = {
    none: 'No lower study',
    rsi: 'RSI 14',
    macd: 'MACD 12 / 26 / 9',
    stoch: 'Stochastic 14 / 3',
    atr: 'ATR 14',
    obv: 'OBV',
    adx: 'ADX & DMI 14',
    srsi: 'Stochastic RSI',
    kdj: 'KDJ 9 / 3 / 3',
    cci: 'CCI 20',
    will: 'Williams %R',
    roc: 'ROC 9',
    mom: 'Momentum 10',
    ao: 'Awesome oscillator',
    trix: 'TRIX 18',
    dma: 'DMA 10 / 50',
    bias: 'Bias 6 / 12 / 24',
    psy: 'PSY 12 / 6',
    brar: 'BRAR 26',
    cr: 'CR 26',
    vr: 'Volume ratio 26 / 6',
    pvt: 'Price volume trend',
    eom: 'Ease of movement 14',
    stretch: 'Distance to MA 50 (%)',
    zscore: 'MA 200 distance z-score'
  };
  const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
  const choice = (v, allowed, fallback) => (typeof v === 'string' && allowed.includes(v) ? v : fallback);
  const defaults = () => Object.keys(kinds).map((kind) => ({kind}));
  function layout(raw) {
    const saved = Array.isArray(raw?.panes)
      ? raw.panes.filter((p) => typeof p?.kind === 'string' && Object.hasOwn(kinds, p.kind)).slice(0, 12)
      : [];
    const panes = (saved.length ? saved : defaults()).map((p) => {
      const result = {
        kind: p.kind,
        group: choice(p.group, ['A', 'B', 'C', 'D', 'pin'], 'A'),
        weight: finite(p.weight) ? clamp(p.weight, 0.25, 5) : ['chart', 'news'].includes(p.kind) ? 2 : 1
      };
      if (result.group === 'pin') result.pin = ticker(p.pin) || 'AAPL';
      if (p.kind === 'company') result.tab = choice(p.tab, Object.keys(tabs), 'overview');
      if (p.kind === 'watch') {
        result.tiles = !!p.tiles;
        result.sort = choice(p.sort, ['manual', 'name', 'price', 'chg'], 'manual');
      }
      if (p.kind === 'chart')
        Object.assign(result, {
          range: choice(p.range, Object.keys(ranges), '3M'),
          style: choice(p.style, ['Candles', 'Line', 'OHLC', 'Area'], 'Candles'),
          indicators: Array.isArray(p.indicators)
            ? [...new Set(p.indicators.filter((k) => typeof k === 'string' && Object.hasOwn(overlays, k)))]
            : ['ma20', 'ma50'],
          average: ['MA', 'EMA'].includes(p.average) ? p.average : 'MA',
          period: Number.isInteger(p.period) ? clamp(p.period, 2, 500) : 100,
          anchor: choice(p.anchor, ['visible', 'day', 'week', 'month', 'quarter', 'year'], 'visible'),
          bands: p.bands === true,
          lower: choice(p.lower, Object.keys(lower), 'none'),
          volume: p.volume !== false,
          compare: ticker(p.compare)
        });
      if (p.kind === 'filings')
        result.form = choice(
          p.form,
          ['all', 'reports', 'current', 'insider', 'ownership', 'proxy', 'registration', 'letters'],
          'all'
        );
      if (p.kind === 'movers') result.floor = [0, 1, 5, 10].includes(p.floor) ? p.floor : 0;
      if (p.kind === 'movers') result.mode = choice(p.mode, ['Gainers', 'Losers', 'Active'], 'Gainers');
      if (p.kind === 'news')
        result.feed = choice(p.feed, ['company', 'stocks', 'all', 'technology', 'finance', 'macro'], 'company');
      return result;
    });
    const groups = Object.fromEntries(
      ['A', 'B', 'C', 'D'].map((key, i) => [key, ticker(raw?.groups?.[key]) || ['AAPL', 'MSFT', 'NVDA', 'SPY'][i]])
    );
    return {
      panes,
      groups,
      theme: choice(raw?.theme, ['terminal', 'midnight', 'contrast', 'pine'], 'terminal'),
      heights: Array.from({length: 6}, (_, i) => (finite(raw?.heights?.[i]) ? clamp(raw.heights[i], 245, 960) : null))
    };
  }
  function scan(data) {
    const d = data?.stocks;
    if (!Array.isArray(d?.rows) || !Array.isArray(d.fields)) return [];
    const f = Object.fromEntries(d.fields.map((k, i) => [k, i]));
    const rows = [];
    for (const r of d.rows) {
      const symbol = ticker(r?.[f.symbol]);
      if (!symbol || !finite(r[f.price]) || r[f.price] <= 0) continue;
      rows.push({
        symbol,
        name: r[f.name],
        sector: r[f.sector],
        industry: r[f.industry],
        price: r[f.price],
        change: r[f.changePct],
        volume: r[f.volume],
        cap: r[f.marketCap]
      });
    }
    return rows;
  }
  function rank(rows, mode) {
    const active = mode === 'Active',
      up = mode === 'Gainers';
    return rows
      .filter((r) => (active ? finite(r.volume) && r.volume > 0 : finite(r.change) && (up ? r.change > 0 : r.change < 0)))
      .sort(
        (a, b) =>
          (active ? b.volume - a.volume : up ? b.change - a.change : a.change - b.change) || a.symbol.localeCompare(b.symbol)
      );
  }
  function matchesHistory(d, sym, range) {
    if (!Array.isArray(d?.rows) || !d.rows.length) return false;
    if ((d.symbol && ticker(d.symbol) !== sym) || (d.range && d.range !== range)) return false;
    const intraday = range === '1d' || range === '5d';
    return d.rows.every((r) => typeof r?.date === 'string' && r.date.includes('T') === intraday);
  }
  function bars(d) {
    const map = new Map();
    for (const r of d?.rows || []) {
      const date = String(r?.date || ''),
        c = r?.close ?? r?.c ?? r?.value;
      if (!/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d)?$/.test(date) || !finite(Date.parse(date)) || !finite(c) || c <= 0) continue;
      const [o, h, l, v] = [r.open ?? r.o, r.high ?? r.h, r.low ?? r.l, r.volume ?? r.v];
      const full = [o, h, l].every(finite) && l > 0 && h >= Math.max(o, c) && l <= Math.min(o, c);
      map.set(date, {date, close: c, ...(full ? {open: o, high: h, low: l} : {}), volume: finite(v) && v >= 0 ? v : null});
    }
    return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
  }
  function start(rows, range) {
    const end = rows.at(-1)?.date;
    if (!end || ['1D', '5D', '2Y', '5Y', '10Y'].includes(range)) return 0;
    const d = new Date(end.slice(0, 10) + 'T00:00:00Z');
    if (range === 'YTD') d.setUTCMonth(0, 1);
    else {
      const day = d.getUTCDate();
      d.setUTCDate(1);
      d.setUTCMonth(d.getUTCMonth() - (range === '1Y' ? 12 : parseInt(range, 10)));
      const last = new Date(d);
      last.setUTCMonth(last.getUTCMonth() + 1, 0);
      d.setUTCDate(Math.min(day, last.getUTCDate()));
    }
    const from = d.toISOString().slice(0, 10);
    return Math.max(
      0,
      rows.findIndex((x) => x.date >= from)
    );
  }
  function relative(base, other) {
    const index = new Map(other.map((x) => [x.date, x.close]));
    const first = base.find((r) => index.has(r.date));
    if (!first) return null;
    const scale = first.close / index.get(first.date);
    return {first: first.date, values: base.map((r) => (index.has(r.date) ? index.get(r.date) * scale : null))};
  }
  // Compare timestamps as a unit. Never merge a price from one snapshot
  // with the change, currency or trading range from another.
  function latest(...quotes) {
    return (
      quotes.filter((q) => finite(q?.price)).sort((a, b) => (Date.parse(b.asOf) || 0) - (Date.parse(a.asOf) || 0))[0] || null
    );
  }
  function returns(rows, range) {
    if (!rows.length) return null;
    const end = new Date(rows.at(-1).date.slice(0, 10) + 'T00:00Z');
    const anchor = new Date(end);
    const months = range.endsWith('Y') ? 12 * parseInt(range, 10) : parseInt(range, 10);
    anchor.setUTCMonth(end.getUTCMonth() - months, 1);
    const cap = new Date(anchor);
    cap.setUTCMonth(cap.getUTCMonth() + 1, 0);
    anchor.setUTCDate(Math.min(cap.getUTCDate(), end.getUTCDate()));
    const base = rows.findLast((r) => Date.parse(r.date) <= anchor);
    return base && anchor - Date.parse(base.date) <= 7 * 86400000 ? 100 * (rows.at(-1).close / base.close - 1) : null;
  }
  function months(rows, now = new Date()) {
    const completed = new Map();
    for (const r of rows) {
      const month = r.date.slice(0, 7);
      if (month < now.toISOString().slice(0, 7)) completed.set(month, r);
    }
    const monthly = Array.from({length: 12}, () => []);
    let previous;
    for (const [month, r] of completed) {
      const [year, m] = month.split('-').map(Number);
      const key = year * 12 + m;
      // Skip gaps and partial months if the last daily bar is over a week from month end.
      const end = Date.UTC(year, m, 0);
      if (end - Date.parse(r.date) > 7 * 86400000) continue;
      if (previous?.key === key - 1) monthly[m - 1].push(100 * (r.close / previous.close - 1));
      previous = {key, close: r.close};
    }
    return monthly;
  }
  function presets(raw) {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((x) => typeof x?.name === 'string' && x.name.trim() && Array.isArray(x.layout?.panes))
      .slice(0, 6)
      .map((x) => ({name: x.name.trim().slice(0, 32), layout: layout(x.layout)}));
  }
  const api = {
    matchesHistory,
    returns,
    months,
    presets,
    latest,
    ticker,
    kinds,
    tabs,
    ranges,
    overlays,
    lower,
    clamp,
    layout,
    scan,
    rank,
    bars,
    start,
    relative
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FynxEquityCore = api;
})(globalThis);
