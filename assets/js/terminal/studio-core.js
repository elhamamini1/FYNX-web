/* FYNX Terminal plugin: shared helpers for the Studio panels (TV, charts, breadth, tiles, seasonality, clocks,
 * COT grid, watchlists, notes). Registers first; the other Studio plugins read T.Studio when they register.
 * Settings are kept with T.store (fx-term-* keys), which saved-settings.js syncs to the signed-in FYNX account.
 * Every number shown comes from a FYNX feed (markets snapshot, live quotes, the market function); nothing is
 * estimated. Text from feeds is inserted with textContent only. */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push(T => {
  'use strict';
  const {el, btn, svg, finite, store} = T;

  /* --- settings: JSON under fx-term-<key>, synced to the account by saved-settings.js ------------------- */
  const SYNC_LIMIT = 19000; // one synced setting holds up to 20,000 characters (saved-settings-core.js)
  function read(key, fallback) { try { const v = JSON.parse(store.get(key) || 'null'); return v ?? fallback; } catch { return fallback; } }
  function write(key, value) {
    const text = JSON.stringify(value);
    store.set(key, text);
    window.dispatchEvent(new CustomEvent('fynx:studio-saved', {detail: {key, size: text.length, tooBig: text.length > SYNC_LIMIT}}));
    return text.length <= SYNC_LIMIT;
  }

  /* --- "saved" status chip, shared by every panel that keeps user data ------------------------------------- */
  function saveState() {
    const s = window.FynxSavedSettings?.state;
    if (!s) return {cls: 'dev', text: 'Saved on this device'};
    if (!s.signedIn) return {cls: 'dev', text: 'Saved on this device · sign in to sync'};
    if (s.status === 'pending' || s.status === 'conflict') return {cls: 'warn', text: 'Saved on this device · account sync will retry'};
    if (s.status === 'partial') return {cls: 'warn', text: 'Saved · some settings too large to sync'};
    if (s.status === 'saving' || s.status === 'waiting') return {cls: 'busy', text: 'Saving to your FYNX account…'};
    return {cls: 'ok', text: 'Saved to your FYNX account'};
  }
  // One pair of listeners for every chip on screen; chips whose panel is gone are dropped, so desk changes do not pile up.
  const chips = new Map(); let chipSweep = 0;
  const chipEvent = e => { for (const [chip, on] of chips) if (chip.isConnected) on(e); else chips.delete(chip); };
  window.addEventListener('fynx:saved-settings-status', chipEvent); window.addEventListener('fynx:studio-saved', chipEvent);
  function saveChip() {
    const chip = el('span', 'st-save'); chip.setAttribute('role', 'status');
    const paint = s => { chip.className = 'st-save st-save-' + s.cls; chip.textContent = (s.cls === 'ok' ? '✓ ' : s.cls === 'busy' ? '◌ ' : '● ') + s.text; };
    paint(saveState());
    // A change was just written: a signed-in account uploads it within a few seconds (saved-settings.js).
    const on = e => {
      if (e.type === 'fynx:studio-saved' && e.detail?.tooBig) return paint({cls: 'warn', text: 'Saved on this device · too large to sync, remove a few items'});
      paint(e.type === 'fynx:studio-saved' && window.FynxSavedSettings?.state?.signedIn ? {cls: 'busy', text: 'Saving to your FYNX account…'} : saveState());
    };
    chips.set(chip, on); clearTimeout(chipSweep); chipSweep = setTimeout(() => { for (const c of chips.keys()) if (!c.isConnected) chips.delete(c); }, 3000);
    return chip;
  }

  /* --- names ------------------------------------------------------------------------------------------------- */
  const LABEL = {'^DJI': 'DOW', '^GSPC': 'S&P 500', '^IXIC': 'NASDAQ', '^NDX': 'NASDAQ 100', '^RUT': 'RUSSELL 2000', '^GSPTSE': 'TSX', '^BVSP': 'IBOVESPA',
    '^FTSE': 'FTSE 100', '^GDAXI': 'DAX', '^FCHI': 'CAC 40', '^STOXX50E': 'EURO STOXX 50', '^N225': 'NIKKEI 225', '^HSI': 'HANG SENG', '000001.SS': 'SHANGHAI', '^AXJO': 'ASX 200',
    '^KS11': 'KOSPI', '^NSEI': 'NIFTY 50', '^VIX': 'VIX', '^MOVE': 'MOVE', '^TNX': 'US 10Y', '^FVX': 'US 5Y', '^TYX': 'US 30Y', '^IRX': 'US 3M', 'DX-Y.NYB': 'DOLLAR INDEX',
    'GC=F': 'GOLD', 'SI=F': 'SILVER', 'CL=F': 'WTI CRUDE', 'BZ=F': 'BRENT CRUDE', 'NG=F': 'NAT GAS', 'HG=F': 'COPPER', 'BTC-USD': 'BITCOIN', 'ETH-USD': 'ETHER',
    'ES=F': 'S&P FUTURES', 'NQ=F': 'NASDAQ FUTURES', 'YM=F': 'DOW FUTURES', 'EURUSD=X': 'EUR/USD', 'GBPUSD=X': 'GBP/USD', 'JPY=X': 'USD/JPY', 'CNY=X': 'USD/CNY', 'CHF=X': 'USD/CHF', 'AUDUSD=X': 'AUD/USD', 'CAD=X': 'USD/CAD'};
  const label = sym => LABEL[sym] || String(T.nameOf(sym) || sym).toUpperCase();
  const isYield = sym => /^\^(TNX|FVX|TYX|IRX)$/.test(sym);

  /* --- quotes: what the Terminal already has, else one batched request to the FYNX market function ---------- */
  const QC = new Map(); let qPending = null; const qWant = new Set();
  function quote(sym) {
    const q = T.quoteFor(sym); if (q && finite(q.price)) return q;
    const c = QC.get(sym); return c && finite(c.price) ? c : null;
  }
  function wantQuotes(syms) {
    const need = syms.filter(s => !T.quoteFor(s) && (!QC.has(s) || Date.now() - QC.get(s).at > 60000));
    if (!need.length) return Promise.resolve(false);
    need.forEach(s => qWant.add(s));
    if (qPending) return qPending;
    qPending = new Promise(r => setTimeout(r, 60)).then(async () => {
      const list = [...qWant].slice(0, 25); list.forEach(s => qWant.delete(s));
      try {
        const d = await T.fnMarket({op: 'quotes', symbols: list.join(',')});
        for (const [s, x] of Object.entries(d?.quotes || {})) if (finite(x?.price)) QC.set(s, {price: x.price, changePercent: finite(x.changePercent) ? x.changePercent : null, previousClose: x.previousClose, dayHigh: x.dayHigh, dayLow: x.dayLow, high52: x.high52, low52: x.low52, volume: x.volume, name: x.name, currency: x.currency, asOf: x.asOf, source: 'Yahoo Finance (delayed)', delayed: true, at: Date.now()});
        for (const s of list) if (!QC.has(s)) QC.set(s, {price: null, at: Date.now()});
        return true;
      } catch (e) { T.report('studio-quotes', e); for (const s of list) QC.set(s, {price: null, at: Date.now()}); return false; }
      finally { qPending = null; }
    });
    return qPending;
  }

  /* --- intraday bars (shared, 2-minute cache) and daily history ------------------------------------------------ */
  const BARS = new Map(), BARS_IN = new Map();
  function intraday(sym) {
    const hit = BARS.get(sym); if (hit && Date.now() - hit.at < 120000) return Promise.resolve(hit.d);
    if (BARS_IN.has(sym)) return BARS_IN.get(sym);
    const p = T.fnMarket({op: 'bars', symbol: sym, prepost: '1'}).then(d => {
      const ok = Array.isArray(d?.t) && d.t.length > 2 ? d : null; BARS.set(sym, {d: ok, at: Date.now()}); return ok;
    }).catch(e => { T.report('studio-bars', e); BARS.set(sym, {d: hit?.d || null, at: Date.now() - 60000}); return hit?.d || null; }).finally(() => BARS_IN.delete(sym));
    BARS_IN.set(sym, p); return p;
  }
  // Regular-session points of today's bars: [[ms, close], …]. Falls back to the whole day when sessions are unknown.
  function sessionPoints(b) {
    if (!b?.t?.length) return [];
    const reg = b.sessions?.regular, pts = b.t.map((t, i) => [t * 1000, b.c[i]]).filter(p => finite(p[1]));
    const inReg = reg ? pts.filter(([t]) => t >= reg.start * 1000 && t <= reg.end * 1000) : [];
    return inReg.length > 4 ? inReg : pts;
  }
  /* History for a range ('3mo' … '10y'; 5y is weekly and 10y monthly bars). Own cache: the Terminal's shared
   * per-symbol history (S.symData) stays the 2-year daily series its focus and compare panels expect. When the
   * market function is unavailable, fall back to that shared history (2 years, or the markets snapshot). */
  const DAILY = new Map(), DAILY_IN = new Map();
  const tidy = (rows, source) => { const out = (rows || []).map(r => ({date: String(r.date).slice(0, 10), close: r.close ?? r.c ?? r.value})).filter(r => finite(r.close)); return out.length ? {rows: out, source} : null; };
  function daily(sym, range = '1y') {
    const key = sym + '|' + range, hit = DAILY.get(key);
    if (hit && Date.now() - hit.at < 300000) return Promise.resolve(hit.v);
    if (DAILY_IN.has(key)) return DAILY_IN.get(key);
    const p = (async () => {
      let v = null;
      try { const d = await T.fnMarket({op: 'chart', symbol: sym, range}); v = tidy(d?.rows, d?.source || 'Yahoo Finance (delayed)'); } catch (e) { T.report('studio-history', e); }
      if (!v) { const d = await T.symHistory(sym, '2y').catch(() => null); v = tidy(d?.rows, d?.source || 'daily history'); }
      DAILY.set(key, {v, at: v ? Date.now() : Date.now() - 240000}); return v;
    })().finally(() => DAILY_IN.delete(key));
    DAILY_IN.set(key, p); return p;
  }

  /* --- charts ---------------------------------------------------------------------------------------------- */
  let gid = 0;
  // Sparkline with a soft gradient fill. values: numbers. base: reference line (previous close).
  function spark(values, {W = 120, H = 34, base = null, up = null, cls = 'st-spark'} = {}) {
    const v = values.filter(finite), s = svg('svg', {viewBox: `0 0 ${W} ${H}`, class: cls, preserveAspectRatio: 'none', 'aria-hidden': 'true'});
    if (v.length < 2) return s;
    const all = finite(base) ? [...v, base] : v, lo = Math.min(...all), hi = Math.max(...all), y = x => H - 2 - (x - lo) / (hi - lo || 1) * (H - 4), dx = W / (v.length - 1);
    const rising = up ?? v.at(-1) >= (finite(base) ? base : v[0]), col = rising ? '#3ecf8e' : '#ff6b5f', id = 'stg' + (++gid);
    const g = svg('linearGradient', {id, x1: 0, x2: 0, y1: 0, y2: 1}); g.append(svg('stop', {offset: '0%', 'stop-color': col, 'stop-opacity': .35}), svg('stop', {offset: '100%', 'stop-color': col, 'stop-opacity': 0}));
    const defs = svg('defs'); defs.append(g); s.append(defs);
    const pts = v.map((x, i) => `${(i * dx).toFixed(1)},${y(x).toFixed(1)}`);
    s.append(svg('polygon', {points: `0,${H} ${pts.join(' ')} ${W},${H}`, fill: `url(#${id})`}));
    if (finite(base)) s.append(svg('line', {x1: 0, x2: W, y1: y(base), y2: y(base), stroke: '#55605b', 'stroke-dasharray': '2 3', 'vector-effect': 'non-scaling-stroke'}));
    s.append(svg('polyline', {points: pts.join(' '), fill: 'none', stroke: col, 'stroke-width': 1.4, 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round'}));
    return s;
  }
  /* Area chart with a right price axis, date labels and reference lines ({v, label, color}).
   * pts: [[x (ms), value], …]. Draws at its own width so the text stays crisp. */
  function area(pts, {W = 600, H = 220, refs = [], color = '#ffb000', fmtV = v => v.toFixed(2), fmtX = x => new Date(x).toLocaleDateString(undefined, {month: 'short', day: 'numeric'}), aria = 'Price chart', ticks = 4, compact = false} = {}) {
    const s = svg('svg', {viewBox: `0 0 ${W} ${H}`, class: 'st-area', role: 'img', 'aria-label': aria});
    const p = pts.filter(q => finite(q[1])); if (p.length < 2) return s;
    const R = compact ? 46 : 58, L = 4, T0 = 8, B = compact ? 16 : 20, vals = [...p.map(q => q[1]), ...refs.map(r => r.v).filter(finite)];
    let lo = Math.min(...vals), hi = Math.max(...vals); const pad = (hi - lo || Math.abs(hi) * 0.01 || 1) * 0.08; lo -= pad; hi += pad;
    const x0 = p[0][0], x1 = p.at(-1)[0], x = t => L + (t - x0) / (x1 - x0 || 1) * (W - L - R), y = v => T0 + (hi - v) / (hi - lo) * (H - T0 - B), id = 'sta' + (++gid);
    const g = svg('linearGradient', {id, x1: 0, x2: 0, y1: 0, y2: 1}); g.append(svg('stop', {offset: '0%', 'stop-color': color, 'stop-opacity': .24}), svg('stop', {offset: '100%', 'stop-color': color, 'stop-opacity': 0}));
    const defs = svg('defs'); defs.append(g); s.append(defs);
    for (let k = 0; k <= ticks; k++) {
      const v = lo + (hi - lo) * k / ticks; s.append(svg('line', {x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'st-grid'}));
      const t = svg('text', {x: W - R + 5, y: y(v) + 3.5, class: 'st-ax'}); t.textContent = fmtV(v); s.append(t);
    }
    const line = p.map(q => `${x(q[0]).toFixed(1)},${y(q[1]).toFixed(1)}`).join(' ');
    s.append(svg('polygon', {points: `${x(x0).toFixed(1)},${H - B} ${line} ${x(x1).toFixed(1)},${H - B}`, fill: `url(#${id})`}));
    // Reference lines; labels sit above their line, or below it when another label is within 13px.
    const placed = [];
    for (const r of refs) {
      if (!finite(r.v)) continue;
      const ly = y(r.v);
      s.append(svg('line', {x1: L, x2: W - R, y1: ly, y2: ly, stroke: r.color || '#8e9b94', 'stroke-width': 1, 'stroke-dasharray': '4 3', opacity: .85}));
      // Right above, right below, then the left end: the first spot no other label occupies.
      const spots = [['end', ly - 4], ['end', ly + 12], ['start', ly - 4], ['start', ly + 12]].filter(([, ty]) => ty > T0 + 8 && ty < H - B - 2);
      const [anchor, ty] = spots.find(([a, ty]) => !placed.some(p => p[0] === a && Math.abs(p[1] - ty) < 13)) || spots[0] || ['end', ly - 4]; placed.push([anchor, ty]);
      const t = svg('text', {x: anchor === 'end' ? W - R - 6 : L + 6, y: ty, class: 'st-ref', 'text-anchor': anchor}); t.style.fill = r.color || '#8e9b94'; t.textContent = `${r.label} ${fmtV(r.v)}`; s.append(t);
    }
    s.append(svg('polyline', {points: line, fill: 'none', stroke: color, 'stroke-width': 1.6, 'stroke-linejoin': 'round'}));
    const last = p.at(-1), tag = svg('g'), ty = y(last[1]);
    tag.append(svg('rect', {x: W - R + 1, y: ty - 8, width: R - 2, height: 16, rx: 2, fill: color}));
    const tt = svg('text', {x: W - R + 5, y: ty + 4, class: 'st-last'}); tt.textContent = fmtV(last[1]); tag.append(tt); s.append(tag);
    const xt = compact ? [0, p.length - 1] : [0, Math.floor(p.length / 3), Math.floor(p.length * 2 / 3), p.length - 1];
    xt.forEach((i, k) => { const t = svg('text', {x: x(p[i][0]), y: H - 5, class: 'st-ax', 'text-anchor': k === 0 ? 'start' : k === xt.length - 1 ? 'end' : 'middle'}); t.textContent = fmtX(p[i][0]); s.append(t); });
    return s;
  }
  const dp = sym => isYield(sym) ? 3 : T.digitsOf(sym);
  const fmtPx = (sym, v) => T.fmt(v, dp(sym));
  const chgAbs = q => finite(q?.price) && finite(q?.previousClose) ? q.price - q.previousClose : finite(q?.price) && finite(q?.changePercent) ? q.price - q.price / (1 + q.changePercent / 100) : null;

  /* --- icons: one stroke set for the Studio controls ----------------------------------------------------------- */
  const ICON = {search: 'M7 2a5 5 0 1 0 0 10A5 5 0 0 0 7 2zM11 11l3.5 3.5', play: 'M4 2.5v11l9-5.5z', stop: 'M3.5 3.5h9v9h-9z', next: 'M3 3v10l7-5zM12.5 3v10', close: 'M3.5 3.5l9 9M12.5 3.5l-9 9',
    sound: 'M2 6v4h3l4 3V3L5 6zM11 5.5a3.5 3.5 0 0 1 0 5M12.8 3.5a6 6 0 0 1 0 9', mute: 'M2 6v4h3l4 3V3L5 6zM11 6l4 4M15 6l-4 4', wall: 'M2 2.5h12v11H2zM8 2.5v11M2 8h12', save: 'M4 2h8v12l-4-3-4 3z',
    star: 'M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z', list: 'M2 4h9M2 8h9M2 12h6M13 3.5v7M13 10.5a1.5 1.5 0 1 1-3 0', out: 'M6 3H3v10h10v-3M9 2.5h4.5V7M13 3L7.5 8.5', corner: 'M2 3h12v10H2zM8 8h5v4H8z', check: 'M3 8.5l3.5 3.5L13 4.5'};
  function icon(name, size = 13) {
    const s = svg('svg', {viewBox: '0 0 16 16', width: size, height: size, class: 'st-ic', 'aria-hidden': 'true'});
    s.append(svg('path', {d: ICON[name] || '', fill: ['play'].includes(name) ? 'currentColor' : 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'})); return s;
  }

  /* --- times ------------------------------------------------------------------------------------------------ */
  const clockFmt = new Map();
  function at(tz, t = Date.now(), opts = {hour: 'numeric', minute: '2-digit'}) {
    const k = tz + JSON.stringify(opts); if (!clockFmt.has(k)) { try { clockFmt.set(k, new Intl.DateTimeFormat('en-US', {timeZone: tz, ...opts})); } catch { clockFmt.set(k, new Intl.DateTimeFormat('en-US', opts)); } }
    return clockFmt.get(k).format(new Date(t));
  }
  // "10:00AM NY | 3PM UK | 11PM HK" for a moment in time (Bloomberg-style schedule line).
  function triTime(t) {
    const one = tz => at(tz, t, {hour: 'numeric', minute: '2-digit'}).replace(':00', '').replace(' ', '');
    return `${one('America/New_York')} NY | ${one('Europe/London')} UK | ${one('Asia/Hong_Kong')} HK`;
  }
  // Repeats fn every ms while the page is visible and test() is true.
  function every(ms, fn, test = () => true) { return setInterval(() => { if (!document.hidden && test()) { try { const r = fn(); if (r?.catch) r.catch(e => T.report('studio-timer', e)); } catch (e) { T.report('studio-timer', e); } } }, ms); }
  const on = id => !!document.getElementById(id);

  /* The language button waits 3 seconds for the header, then floats in the corner (site-translate.js). A signed-in
   * Terminal often opens later than that, which left the button on top of the function keys: put it in the header. */
  (function dockLanguage(tries) {
    const f = document.querySelector('.fynx-lang-float'), exit = document.getElementById('fx-classic');
    if (f && exit?.closest('header.fx-top') && !matchMedia('(max-width:760px)').matches) { f.classList.replace('fynx-lang-float', 'fynx-lang-term'); exit.before(f); return; }
    if (tries > 0 && !document.querySelector('.fynx-lang-term')) setTimeout(dockLanguage, 1000, tries - 1);
  })(12);

  T.Studio = {read, write, saveChip, saveState, SYNC_LIMIT, label, isYield, quote, wantQuotes, intraday, sessionPoints, daily, spark, area, dp, fmtPx, chgAbs, at, triTime, every, on, icon};
  T.EXTRA_GROUPS.push(['Studio · live TV, charts & your lists', []]);
  T.Studio.group = kind => T.EXTRA_GROUPS.find(g => g[0].startsWith('Studio'))[1].push(kind);
});
