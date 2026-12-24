/* FYNX Terminal plugin: the FLOOR desk, a trading-floor view of the whole market.
 *  ALLIN   One-day comparison: index futures and the dollar, metals, and crypto, each line from 0% at the session's first price
 *  STUDY   One market with Fibonacci levels, a trend channel, average, volume and RSI
 *  MOSTV   US stocks by money traded today, with bars; also by shares, gainers and losers
 *  IMAP    S&P 500 by sector, industry and company: size = market value, colour = move, with every sector's own move
 *  TRADE   Who a country trades with: exports, imports and balance with each partner, 2017 to the latest year
 *  WBONDS  US, euro area, UK and Japan government yields: day and month change, and where today sits in its recent range
 * A strip of eight city clocks sits above the desk. Pages: ALLINONE, STUDY, TRADEFLOW.
 * Data: FYNX's market function (Yahoo Finance, delayed), equities.json and scanner.json, the macro desk's official yield
 * curves, and trade.json (CEPII BACI). Maths: pro-math.js. Nothing is estimated or filled in. */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T, PG) => {
  'use strict';
  const P = window.FynxProMath; if (!P || !T.DESK_DEFS || T.DESK_DEFS.floor) return;
  const {el, btn, svg, finite, tone, store, S} = T, signed = (v, d = 2, u = '') => T.signed(Number(v.toFixed(d)) || 0, d, u).replace(/^\+(?=0(\.0+)?([^\d.]|$))/, ''), $ = id => document.getElementById(id), main = $('fx-main'), NY = 'America/New_York';
  const get = (k, d, ok) => { const v = store.get('floor-' + k); return v !== null && (!ok || ok.includes(v)) ? v : d; }, save = (k, v) => store.set('floor-' + k, String(v));
  const put = (n, t) => { if (n && n.textContent !== t) n.textContent = t; }, cls = (n, c) => { if (n.className !== c) n.className = c; };
  const pct = (v, d = 2) => finite(v) ? signed(v, d, '%') : '—', now = () => Date.now();
  const money = m => !finite(m) ? '—' : Math.abs(m) >= 1e6 ? (m / 1e6).toFixed(2) + 'T' : Math.abs(m) >= 1e3 ? (m / 1e3).toFixed(1) + 'B' : Math.abs(m) >= 1 ? m.toFixed(0) + 'M' : m.toFixed(1) + 'M'; // m is in millions
  const shares = v => !finite(v) ? '—' : v >= 1e9 ? (v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(0) + 'K' : String(Math.round(v));
  const phone = () => innerWidth < 761;
  const FONT = "'IBM Plex Mono',ui-monospace,monospace";
  let ink = null; const C = () => ink ||= Object.fromEntries(Object.entries({up: '#3ecf8e', dn: '#ff6b5f', am: '#ffb000', mu: '#8e9b94', ln: '#1f2825', ln2: '#2a3530', tx: '#e7ece9', bl: '#5b8def', p: '#0d1112'}).map(([k, d]) => [k, getComputedStyle(document.body).getPropertyValue('--' + k).trim() || d]));

  /* --- mounting: a view is built once in its box, then only updated ------------------------------------------ */
  const views = new Set(), built = new WeakMap(); let timer = 0, seconds = 0;
  function mount(host, make) {
    if (!host) return null; if (built.has(host)) return built.get(host);
    host.replaceChildren(); const v = make(host) || {}; v.host = host; built.set(host, v); views.add(v);
    if (v.draw && window.ResizeObserver) { v.ro = new ResizeObserver(() => { cancelAnimationFrame(v.raf); v.raf = requestAnimationFrame(() => v.host.isConnected && v.draw()); }); v.ro.observe(host); }
    wake(); return v;
  }
  // One timer, alive only while one of these views or the clock strip is on screen.
  function wake() { const need = !bar.hidden || views.size > 0; if (need && !timer) timer = setInterval(second, 1000); else if (!need && timer) { clearInterval(timer); timer = 0; } }
  function second() {
    seconds++; for (const v of [...views]) if (!v.host.isConnected) { v.ro?.disconnect(); views.delete(v); }
    if (!document.hidden) { clocks(); if (seconds % 120 === 0) for (const v of views) v.refresh?.(); } wake();
  }
  const panelView = (kind, make) => () => { const v = mount($('b-' + kind), make); v?.update?.(); };
  const tabs = (kind, items, cur, pick) => { const h = $(kind + '-tabs'), sig = JSON.stringify([items, cur]); if (h && h.dataset.sig !== sig) { T.tabs(kind + '-tabs', items, cur, pick); h.dataset.sig = sig; } };
  // Up to four requests at a time; the same request made twice shares one answer for two minutes.
  const cache = new Map(); let running = 0; const queue = [];
  function ask(params, ttl = 115000) {
    const key = JSON.stringify(params), hit = cache.get(key); if (hit && now() - hit.at < ttl) return hit.p;
    const p = new Promise((ok, no) => { queue.push(() => T.fnMarket(params, 20000).then(ok, no)); }); cache.set(key, {at: now(), p}); if (cache.size > 80) cache.delete(cache.keys().next().value);
    p.catch(() => cache.delete(key)); pump(); return p;
  }
  function pump() { while (running < 4 && queue.length) { running++; queue.shift()().finally(() => { running--; pump(); }).catch(() => {}); } }

  /* --- canvas ------------------------------------------------------------------------------------------------- */
  function surface(c) {
    const r = c.getBoundingClientRect(), k = Math.min(3, window.devicePixelRatio || 1), W = Math.round(r.width), H = Math.round(r.height); if (W < 60 || H < 30) return null;
    const w = Math.round(W * k), h = Math.round(H * k); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const g = c.getContext('2d'); if (!g) return null; g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H); g.font = `10.5px ${FONT}`; g.textBaseline = 'middle'; g.lineJoin = 'round'; return {g, W, H};
  }
  const hline = (g, y, x0, x1, color, dash = []) => { g.strokeStyle = color; g.lineWidth = 1; g.setLineDash(dash); g.beginPath(); g.moveTo(x0, Math.round(y) + .5); g.lineTo(x1, Math.round(y) + .5); g.stroke(); g.setLineDash([]); };
  const vline = (g, x, y0, y1, color, dash = []) => { g.strokeStyle = color; g.lineWidth = 1; g.setLineDash(dash); g.beginPath(); g.moveTo(Math.round(x) + .5, y0); g.lineTo(Math.round(x) + .5, y1); g.stroke(); g.setLineDash([]); };
  function tagAt(g, x, y, w, text, color) { g.fillStyle = color; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 5, y - 7.5); g.lineTo(x + w, y - 7.5); g.lineTo(x + w, y + 7.5); g.lineTo(x + 5, y + 7.5); g.fill(); g.fillStyle = '#000'; g.textAlign = 'left'; g.fillText(text, x + 9, y + .5); }
  // Text that stays readable on top of lines.
  function label(g, text, x, y, color, align = 'left') { g.textAlign = align; g.lineWidth = 3; g.strokeStyle = 'rgba(6,8,10,.8)'; g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y); }
  const pointer = (c, move) => { const at = e => move(e.clientX - c.getBoundingClientRect().left); c.addEventListener('pointermove', at); c.addEventListener('pointerdown', at); c.addEventListener('pointerleave', () => move(null)); };
  const clockText = (t, tz) => new Date(t).toLocaleTimeString('en-US', {timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}), dateText = (t, tz, o = {month: 'short', day: 'numeric'}) => new Date(t).toLocaleDateString('en-US', {timeZone: tz, ...o});

  /* ===== ALLIN: comparison ======================================================================================= */
  const PANES = [
    {name: 'Index futures and dollar', h: 1.2, list: [['ES=F', 'S&P 500 fut', '#c08cff', 1.9], ['NQ=F', 'Nasdaq 100 fut', '#5b8def', 1.3], ['RTY=F', 'Russell 2000 fut', '#9cc44a', 1.5], ['DX-Y.NYB', 'Dollar index', '#ffffff', 1.3]]},
    {name: 'Metals', h: 1, list: [['GC=F', 'Gold', '#ffe45c', 1.9], ['SI=F', 'Silver', '#b9c2c0', 1.5, [3, 2]], ['HG=F', 'Copper', '#e8915a', 1.3]]},
    {name: 'Crypto', h: .9, list: [['BTC-USD', 'Bitcoin', '#d5dbd8', 1.6], ['ETH-USD', 'Ethereum', '#6fc3ff', 1.4], ['SOL-USD', 'Solana', '#e6a63c', 1.4]]}
  ];
  const SPANS = ['1D', '5D', '1M', '3M', 'YTD', '1Y'];
  async function series(sym, span) {
    if (span === '1D') { const b = await ask({op: 'bars', symbol: sym, prepost: '1'}); return b.t.map((t, i) => [t * 1000, b.c[i]]); }
    if (span === '5D') { const d = await ask({op: 'chart', symbol: sym, range: '5d'}, 290000); return d.rows.map(r => [P.zoned(r.date, d.timezone), r.close]); }
    const d = await T.symHistory(sym, '2y'); if (!d?.rows) return []; const days = {'1M': 31, '3M': 92, '1Y': 366}[span], y = new Date().getUTCFullYear(), rows = d.rows.map(r => [Date.parse(r.date.slice(0, 10)), r.close ?? r.c ?? r.value]).filter(r => finite(r[1]));
    const from = span === 'YTD' ? Date.UTC(y, 0, 1) : now() - days * 864e5, i = rows.findIndex(r => r[0] >= from); return i < 0 ? [] : rows.slice(span === 'YTD' ? Math.max(0, i - 1) : i);
  }
  function allView(kind) {
    return host => {
      const box = el('div', 'fl-all'), foot = el('p', 'fx-foot'), hidden = new Set((get('off', '') || '').split(',').filter(Boolean)), v = {data: {}, at: null, span: get('span', '1D', SPANS), run: 0};
      const panes = PANES.map((p, k) => {
        const d = el('div', 'fl-pane'), leg = el('div', 'fl-leg'), c = el('canvas'), wrap = el('div', 'fl-cv'); d.style.flex = `${p.h} 1 0`; wrap.append(c); leg.append(el('b', '', p.name)); c.setAttribute('role', 'img'); c.setAttribute('aria-label', p.name + ', change in percent');
        const keys = p.list.map(([id, name, color]) => { const b = btn('', 'fl-key', () => { hidden.has(id) ? hidden.delete(id) : hidden.add(id); save('off', [...hidden].join()); draw(); }), i = el('i'), n = el('em', 'fx-num'); i.style.background = color; b.append(i, el('span', '', name), n); leg.append(b); return {id, b, n}; });
        d.append(leg, wrap); box.append(d); pointer(c, x => { v.at = x; draw(); }); return {p, c, keys, last: k === PANES.length - 1};
      });
      host.append(box, foot);
      function draw() {
        const all = PANES.flatMap(p => p.list.map(l => v.data[l[0]])).filter(d => d?.length > 1); if (!all.length) return;
        const t0 = Math.min(...all.map(d => d[0][0])), tn = Math.max(...all.map(d => d.at(-1)[0])), t1 = v.span === '1D' ? Math.max(tn, Math.min(t0 + 23 * 3600e3, tn + 5 * 3600e3)) : tn;
        for (const q of panes) {
          const view = surface(q.c); if (!view) continue; const {g, W, H} = view, col = C(), R = 62, B = q.last ? 18 : 4, pw = W - R, ph = H - B, X = t => (t - t0) / (t1 - t0 || 1) * pw, time = v.at === null || v.at > pw ? null : t0 + v.at / pw * (t1 - t0);
          const lines = q.p.list.map(([id, name, color, w, dash], i) => { const d = v.data[id]; return d?.length > 1 && !hidden.has(id) ? {id, name, color, w, dash, d, base: d[0][1]} : null; }).filter(Boolean), val = (l, k) => (l.d[k][1] / l.base - 1) * 100;
          for (const k of q.keys) { const l = lines.find(x => x.id === k.id); k.b.classList.toggle('off', hidden.has(k.id)); k.b.setAttribute('aria-pressed', String(!hidden.has(k.id))); let i = l ? l.d.length - 1 : 0; if (l && time !== null) { i = l.d.findIndex(r => r[0] > time); i = i < 0 ? l.d.length - 1 : Math.max(0, i - 1); } put(k.n, l ? pct(val(l, i)) : hidden.has(k.id) ? 'hidden' : v.data[k.id] ? 'no data' : '…'); cls(k.n, 'fx-num ' + (l ? tone(val(l, i)) : 'fx-dim')); }
          if (!lines.length) continue;
          let lo = 0, hi = 0; for (const l of lines) for (let i = 0; i < l.d.length; i++) { const x = val(l, i); if (x < lo) lo = x; if (x > hi) hi = x; } const pad = (hi - lo || .2) * .09; lo -= pad; hi += pad; const Y = x => (hi - x) / (hi - lo) * ph;
          const ticks = P.steps(lo, hi, Math.max(2, ph / 42)), dp = Math.abs((ticks[1] ?? 1) - (ticks[0] ?? 0)) < .1 ? 2 : Math.abs((ticks[1] ?? 1) - (ticks[0] ?? 0)) < 1 ? 2 : 1;
          const ends = P.spread(lines.map(l => Y(val(l, l.d.length - 1))), 16, 8, ph - 8);
          for (const x of ticks) { hline(g, Y(x), 0, pw, col.ln, [1, 3]); if (ends.every(e => Math.abs(e - Y(x)) > 12)) { g.fillStyle = col.mu; g.textAlign = 'left'; g.fillText(x.toFixed(dp), pw + 9, Y(x)); } }
          const day = v.span === '1D', many = Math.max(2, Math.floor(pw / 90)), step = day ? 3600e3 * ([1, 2, 3, 4, 6].find(h => (t1 - t0) / 3600e3 / h <= many) || 6) : (t1 - t0) / many;
          for (let t = day ? Math.ceil(t0 / step) * step : t0 + step; t < t1; t += step) { vline(g, X(t), 0, ph, col.ln, [1, 3]); if (q.last && X(t) > 18 && X(t) < pw - 18) { g.fillStyle = col.mu; g.textAlign = 'center'; g.fillText(day ? clockText(t, NY) : dateText(t, NY, v.span === '1Y' ? {month: 'short', year: '2-digit'} : undefined), X(t), H - 7); } }
          { const l = lines[0], y0 = Y(0); g.beginPath(); g.moveTo(X(l.d[0][0]), y0); l.d.forEach((r, i) => g.lineTo(X(r[0]), Y(val(l, i)))); g.lineTo(X(l.d.at(-1)[0]), y0); g.closePath(); const f = g.createLinearGradient(0, 0, 0, ph), z = Math.max(0, Math.min(1, y0 / ph)); f.addColorStop(0, 'rgba(62,207,142,.38)'); f.addColorStop(z, 'rgba(62,207,142,.12)'); f.addColorStop(z, 'rgba(214,72,58,.22)'); f.addColorStop(1, 'rgba(150,40,32,.55)'); g.fillStyle = f; g.fill(); }
          hline(g, Y(0), 0, pw, col.mu);
          for (const l of [...lines].reverse()) { g.strokeStyle = l.color; g.lineWidth = l.w; g.setLineDash(l.dash || []); g.beginPath(); l.d.forEach((r, i) => i ? g.lineTo(X(r[0]), Y(val(l, i))) : g.moveTo(X(r[0]), Y(val(l, i)))); g.stroke(); g.setLineDash([]); }
          lines.forEach((l, i) => tagAt(g, pw + 1, ends[i], R - 2, signed(val(l, l.d.length - 1), 2), l.color));
          if (time !== null) { vline(g, v.at, 0, ph, col.am); if (q.last) { const text = day || v.span === '5D' ? `${dateText(time, NY)} ${clockText(time, NY)}` : dateText(time, NY, {month: 'short', day: 'numeric', year: 'numeric'}), w = g.measureText(text).width + 12, x = Math.max(0, Math.min(pw - w, v.at - w / 2)); g.fillStyle = col.am; g.fillRect(x, H - 16, w, 16); g.fillStyle = '#000'; g.textAlign = 'left'; g.fillText(text, x + 6, H - 7.5); } }
        }
      }
      async function load(quiet) {
        const run = ++v.run, span = v.span; if (!quiet) { v.data = {}; put(foot, 'Loading prices…'); }
        let ok = 0; await Promise.all(PANES.flatMap(p => p.list).map(async ([id]) => { let d = null; try { d = (await series(id, span)).filter(r => finite(r[0]) && finite(r[1])); } catch (e) { T.report('floor-allin', e); } if (run !== v.run || !host.isConnected) return; if (d?.length > 1) ok++; if (d?.length || !quiet) v.data[id] = d || []; draw(); }));
        if (run === v.run) put(foot, ok ? (span === '1D' ? 'Each line starts at 0% at its first price of the session · 5-minute prices, New York time' : `Each line starts at 0% at its first price of the ${span === '5D' ? 'five days' : 'period'}`) + ' · tap a name to hide it · Yahoo Finance, delayed' : 'Prices are not answering right now. FYNX retries every two minutes.');
      }
      Object.assign(v, {draw, refresh: () => ['1D', '5D'].includes(v.span) && load(true), update() { if (kind) tabs(kind, SPANS.map(s => [s, s]), v.span, v.set); }, set(s) { v.span = s; save('span', s); v.update(); load(); }}); load(); return v;
    };
  }

  /* ===== STUDY: one market with studies ============================================================================ */
  const STUDY = ['1D', '5D', '1M', '3M', '1Y', '5Y'], TOOLS = [['fib', 'Fibonacci'], ['chan', 'Channel'], ['avg', 'Average'], ['vol', 'Volume'], ['rsi', 'RSI 14'], ['candle', 'Candles']];
  async function studyRows(sym, span) {
    if (span === '1D' || span === '5D' || span === '1M') {
      const b = await ask(span === '1D' ? {op: 'bars', symbol: sym, prepost: '1'} : {op: 'bars', symbol: sym, interval: '15m'}, span === '1D' ? 115000 : 590000), rows = b.t.map((t, i) => ({t: t * 1000, day: b.day[i], o: b.o[i], h: b.h[i], l: b.l[i], c: b.c[i], v: b.v[i]})), tz = b.timezone || 'UTC';
      if (span === '1D') return {rows, tz, step: '5-minute', prev: b.previousClose}; const days = [...new Set(rows.map(r => r.day))].slice(span === '5D' ? -5 : -22); return {rows: rows.filter(r => r.day >= days[0]), tz, step: '15-minute'};
    }
    const d = await T.symHistory(sym, span === '5Y' ? '5y' : '2y'); if (!d?.rows?.length) throw new Error('No history'); const from = new Date(now() - {'3M': 92, '1Y': 366, '5Y': 1830}[span] * 864e5).toISOString().slice(0, 10);
    return {tz: 'UTC', step: span === '5Y' && !d.fallback ? 'weekly' : 'daily', rows: d.rows.map(r => { const c = r.close ?? r.c ?? r.value; return {t: Date.parse(r.date.slice(0, 10)), day: r.date.slice(0, 10), o: r.open ?? c, h: r.high ?? c, l: r.low ?? c, c, v: r.volume ?? 0}; }).filter(r => finite(r.c) && r.day >= from)};
  }
  function studyView(kind, wanted) {
    return host => {
      const v = {sym: wanted || get('sym', 'GC=F'), span: get('study', '1M', STUDY), d: null, at: null, run: 0}, on = new Set((get('tools', 'fib,chan,avg,vol,rsi')).split(','));
      const head = el('div', 'lv-head'), sym = btn('', 'fl-sym', () => T.openFinder({title: 'Study a market', onPick: m => v.pick(m.symbol)}), 'Change market'), last = el('span', 'lv-big fx-num'), chg = el('span', 'lv-move fx-num'), facts = el('div', 'lv-facts fx-num'), chips = el('div', 'fx-chips fl-tools'), wrap = el('div', 'fl-cv fl-grow'), c = el('canvas'), rw = el('div', 'fl-cv fl-rsi'), rc = el('canvas'), read = el('p', 'fx-readout');
      head.append(sym, last, chg); wrap.append(c); rw.append(rc); c.setAttribute('role', 'img'); rc.setAttribute('role', 'img'); rc.setAttribute('aria-label', 'Relative strength index, 14 bars');
      for (const [k, name] of TOOLS) { const b = btn(name, 'fx-chip', () => { on.has(k) ? on.delete(k) : on.add(k); save('tools', [...on].join()); b.setAttribute('aria-pressed', String(on.has(k))); draw(); }); b.setAttribute('aria-pressed', String(on.has(k))); chips.append(b); }
      host.append(head, facts, chips, wrap, rw, read); for (const x of [c, rc]) pointer(x, px => { v.at = px; draw(); });
      const digits = p => p >= 1000 ? 2 : p >= 10 ? 2 : p >= 1 ? 4 : 5, fmt = p => finite(p) ? p.toLocaleString('en-US', {minimumFractionDigits: v.dp, maximumFractionDigits: v.dp}) : '—';
      function draw() {
        rw.hidden = !on.has('rsi'); const rows = v.d?.rows; if (!rows || rows.length < 2) return; const view = surface(c); if (!view) return; const {g, W, H} = view, col = C(), n = rows.length, now_ = rows.at(-1).c, up = rows.at(-1).c >= rows[0].c;
        const R = Math.max(62, g.measureText(fmt(v.st.high)).width + 18), B = 18, future = on.has('chan') && v.ch ? .07 : .012, pw = W - R, bw = pw * (1 - future) / n, X = i => (i + .5) * bw, volH = on.has('vol') && v.hasVol ? H * .13 : 0, ph = H - B, pad = (v.st.high - v.st.low || now_ * .002) * .05, lo = v.st.low - pad - (volH ? (v.st.high - v.st.low) * .12 : 0), hi = v.st.high + pad, Y = p => (hi - p) / (hi - lo) * ph;
        const end = (n - 1) + Math.floor(pw * future / bw);
        for (const p of P.steps(lo, hi, Math.max(3, ph / 44))) { hline(g, Y(p), 0, pw, col.ln, [1, 3]); if (Math.abs(Y(p) - Y(now_)) > 13) { g.fillStyle = col.mu; g.textAlign = 'left'; g.fillText(fmt(p), pw + 9, Y(p)); } }
        // Day or month borders, labelled where there is room.
        const intra = v.d.step.endsWith('minute'), mark = r => v.span === '1D' ? clockText(r.t, v.d.tz).slice(0, 2) : intra ? r.day : r.day.slice(0, v.span === '5Y' ? 4 : 7); let free = 0;
        for (let i = 1; i < n; i++) if (mark(rows[i]) !== mark(rows[i - 1])) { const x = i * bw; vline(g, x, 0, ph, col.ln2, [2, 4]); const text = v.span === '1D' ? clockText(rows[i].t, v.d.tz) : intra ? dateText(Date.parse(rows[i].day), 'UTC') : v.span === '5Y' ? rows[i].day.slice(0, 4) : dateText(rows[i].t, 'UTC', {month: 'short', year: '2-digit'}), w = g.measureText(text).width; if (x >= free && x + w < pw) { g.fillStyle = col.mu; g.textAlign = 'left'; g.fillText(text, x + 3, H - 8); free = x + w + 16; } }
        if (volH) { const vm = Math.max(...rows.map(r => r.v)); g.globalAlpha = .5; rows.forEach((r, i) => { const h = r.v / vm * volH; g.fillStyle = r.c >= r.o ? col.up : col.dn; g.fillRect(i * bw + bw * .12, ph - h, Math.max(.8, bw * .76), h); }); g.globalAlpha = 1; }
        if (on.has('candle')) rows.forEach((r, i) => { g.strokeStyle = g.fillStyle = r.c >= r.o ? col.up : col.dn; g.lineWidth = 1; g.beginPath(); g.moveTo(X(i), Y(r.h)); g.lineTo(X(i), Y(r.l)); g.stroke(); const a = Y(Math.max(r.o, r.c)); g.fillRect(i * bw + bw * .14, a, Math.max(.8, bw * .72), Math.max(1, Y(Math.min(r.o, r.c)) - a)); });
        else { const line = () => rows.forEach((r, i) => i ? g.lineTo(X(i), Y(r.c)) : g.moveTo(X(i), Y(r.c))); g.beginPath(); line(); g.lineTo(X(n - 1), ph); g.lineTo(X(0), ph); g.closePath(); const f = g.createLinearGradient(0, 0, 0, ph); f.addColorStop(0, 'rgba(91,141,239,.42)'); f.addColorStop(1, 'rgba(91,141,239,.08)'); g.fillStyle = f; g.fill(); g.beginPath(); line(); g.strokeStyle = col.tx; g.lineWidth = 1.3; g.stroke(); }
        if (on.has('chan') && v.ch) { const h = v.ch, a = h.from; g.fillStyle = 'rgba(255,255,255,.09)'; g.beginPath(); g.moveTo(X(a), Y(h.at(a) + h.up)); g.lineTo(X(end), Y(h.at(end) + h.up)); g.lineTo(X(end), Y(h.at(end) + h.dn)); g.lineTo(X(a), Y(h.at(a) + h.dn)); g.fill(); for (const [o, dash] of [[h.up, []], [h.dn, []], [0, [4, 4]]]) { g.strokeStyle = o ? '#dfe5e2' : col.mu; g.lineWidth = 1; g.setLineDash(dash); g.beginPath(); g.moveTo(X(a), Y(h.at(a) + o)); g.lineTo(X(end), Y(h.at(end) + o)); g.stroke(); } g.setLineDash([]); }
        if (on.has('fib')) for (const {k, price} of P.fibonacci(v.st.low, v.st.high)) { const color = {0: '#ff8a5c', 1: '#ff8a5c', .5: '#5ce1e6', .618: '#8fd16a', .382: '#8fd16a'}[k] || col.mu, y = Y(price), ly = y < 14 ? y + 8 : y - 7; hline(g, y, 0, pw, color); label(g, `${Number((k * 100).toFixed(1))}%`, 4, ly, color); label(g, fmt(price), pw - 4, ly, color, 'right'); }
        if (on.has('avg')) { hline(g, Y(v.st.avg), 0, pw, col.am, [2, 3]); label(g, 'Average ' + fmt(v.st.avg), pw * .5, Y(v.st.avg) - 7, col.am, 'center'); }
        hline(g, Y(now_), X(n - 1), pw, col.tx, [2, 2]); tagAt(g, pw + 1, Y(now_), R - 2, fmt(now_), '#ffffff');
        const i = v.at === null || v.at > pw ? n - 1 : Math.max(0, Math.min(n - 1, Math.floor(v.at / bw))), r = rows[i]; if (v.at !== null && v.at <= pw) vline(g, X(i), 0, ph, col.am);
        put(read, `${intra ? `${dateText(r.t, v.d.tz)} ${clockText(r.t, v.d.tz)}` : dateText(r.t, 'UTC', {month: 'short', day: 'numeric', year: 'numeric'})}  O ${fmt(r.o)}  H ${fmt(r.h)}  L ${fmt(r.l)}  C ${fmt(r.c)}${v.hasVol ? '  Vol ' + shares(r.v) : ''}${on.has('rsi') && finite(v.rsi[i]) ? '  RSI ' + v.rsi[i].toFixed(1) : ''}`);
        c.setAttribute('aria-label', `${T.nameOf(v.sym)}, ${v.span}: ${fmt(now_)}, ${pct(v.st.change)}`);
        if (!on.has('rsi')) return; const q = surface(rc); if (!q) return; const G = q.g, h = q.H, y = x => 4 + (100 - x) / 100 * (h - 8);
        for (const [x, color] of [[70, col.dn], [50, col.ln2], [30, col.up]]) { hline(G, y(x), 0, pw, color, x === 50 ? [1, 3] : []); G.fillStyle = col.mu; G.textAlign = 'left'; const cur = v.rsi.at(-1); if (!finite(cur) || Math.abs(y(x) - y(cur)) > 12) G.fillText(String(x), pw + 9, y(x)); }
        G.strokeStyle = col.tx; G.lineWidth = 1.1; G.beginPath(); let started = false; v.rsi.forEach((x, k) => { if (!finite(x)) return; started ? G.lineTo(X(k), y(x)) : G.moveTo(X(k), y(x)); started = true; }); G.stroke(); if (finite(v.rsi.at(-1))) tagAt(G, pw + 1, Math.max(8, Math.min(h - 8, y(v.rsi.at(-1)))), R - 2, v.rsi.at(-1).toFixed(1), '#ffffff'); if (v.at !== null && v.at <= pw) vline(G, X(i), 0, h, col.am);
        G.fillStyle = col.mu; G.textAlign = 'left'; G.fillText('RSI 14', 4, 9);
      }
      function paint() {
        const rows = v.d.rows, now_ = rows.at(-1).c, q = T.quoteFor(v.sym), s = v.st = P.stats(rows); v.dp = finite(T.digitsOf(v.sym)) ? T.digitsOf(v.sym) : digits(now_); v.ch = P.channel(rows); v.rsi = P.rsi(rows.map(r => r.c)); v.hasVol = rows.some(r => r.v > 0);
        if (kind) T.setText('t-' + kind, `${T.nameOf(v.sym)} · studies`); put(last, fmt(now_)); put(chg, `${pct(q?.changePercent)} today`); cls(chg, 'lv-move fx-num ' + tone(q?.changePercent)); const when = r => v.d.step.endsWith('minute') ? `${dateText(r.t, v.d.tz)} ${clockText(r.t, v.d.tz)}` : dateText(r.t, 'UTC', {month: 'short', day: 'numeric', year: '2-digit'});
        facts.replaceChildren(...[['High', `${fmt(s.high)} on ${when(rows[s.hi])}`], ['Low', `${fmt(s.low)} on ${when(rows[s.lo])}`], ['Average', fmt(s.avg)], [v.span + ' change', pct(s.change)], ...(v.ch ? [['Channel', `${v.ch.slope >= 0 ? 'rising' : 'falling'} since ${when(rows[v.ch.from])}`]] : [])].map(([k, x]) => { const e = el('span', '', k + ' '); e.append(el('b', '', x)); return e; })); draw();
      }
      async function load(quiet) {
        const run = ++v.run; put(sym, `${T.shortOf(v.sym)} ▾`); sym.title = T.nameOf(v.sym) + ': change market'; if (kind) T.setText('t-' + kind, `${T.nameOf(v.sym)} · studies`); if (!quiet) { v.d = null; put(read, 'Loading prices…'); for (const x of [c, rc]) surface(x); facts.replaceChildren(); put(last, ''); put(chg, ''); }
        try { const d = await studyRows(v.sym, v.span); if (run !== v.run || !host.isConnected) return; if (d.rows.length < 2) throw new Error('No prices'); v.d = d; paint(); } catch (e) { T.report('floor-study', e); if (run === v.run && !quiet) put(read, 'Prices for this market and range are not available right now. Try another range.'); }
      }
      Object.assign(v, {draw, refresh: () => STUDY.indexOf(v.span) < 3 && load(true), update() { if (kind) tabs(kind, STUDY.map(s => [s, s]), v.span, v.set); if (v.d) paint(); }, set(s) { v.span = s; save('study', s); v.update(); load(); }, pick(s) { v.sym = s; if (!wanted) save('sym', s); load(); }}); load(); return v;
    };
  }

  /* ===== MOSTV: most active US stocks ================================================================================ */
  const MOST = [['value', 'Value'], ['vol', 'Volume'], ['up', 'Chg up'], ['down', 'Chg down']];
  const most = panelView('flmost', host => {
    const v = {tab: get('most', 'value', MOST.map(m => m[0]))}, head = el('div', 'fx-th fl-most'), list = el('div'), foot = el('p', 'fx-foot', 'Loading US stocks…'); ['STOCK', 'LAST', '% CHG', 'VALUE', 'SHARES'].forEach(x => head.append(el('span', '', x))); host.append(head, list, foot);
    const rows = Array.from({length: 40}, () => { const o = {}, r = T.rowButton('fl-most', () => o.q && T.setSymbol({symbol: o.q.sym, name: o.q.name})); o.r = r; o.c = [el('b'), el('span', 'fx-num'), el('span', 'fx-num'), el('span', 'fx-num fl-bar'), el('span', 'fx-num fl-bar vol')]; r.append(...o.c); r.hidden = true; list.append(r); return o; });
    async function paint() {
      await T.Equities.load(); if (!host.isConnected) return; const all = T.Equities.all().filter(q => finite(q.price) && q.price >= 1 && finite(q.chg) && q.vol > 0).map(q => ({...q, value: q.price * q.vol})), big = all.filter(q => q.value >= 5e7);
      const top = (v.tab === 'vol' ? all.sort((a, b) => b.vol - a.vol) : v.tab === 'up' ? big.sort((a, b) => b.chg - a.chg) : v.tab === 'down' ? big.sort((a, b) => a.chg - b.chg) : all.sort((a, b) => b.value - a.value)).slice(0, 40), mv = Math.max(...top.map(q => q.value)), ms = Math.max(...top.map(q => q.vol));
      rows.forEach((o, i) => { const q = o.q = top[i]; o.r.hidden = !q; if (!q) return; o.r.setAttribute('aria-label', `${q.name}, ${pct(q.chg)}`); o.r.title = q.name; put(o.c[0], q.sym); put(o.c[1], q.price.toFixed(2)); put(o.c[2], pct(q.chg)); cls(o.c[2], 'fx-num ' + tone(q.chg)); put(o.c[3], money(q.value / 1e6)); o.c[3].style.setProperty('--w', q.value / mv * 100 + '%'); put(o.c[4], shares(q.vol)); o.c[4].style.setProperty('--w', q.vol / ms * 100 + '%'); });
      put(foot, top.length ? `Value = price × shares traded today${['up', 'down'].includes(v.tab) ? ' · stocks with $50M or more traded' : ''} · Nasdaq screener, delayed` : 'US stocks are not available right now. FYNX retries every two minutes.');
    }
    return Object.assign(v, {refresh: paint, update() { tabs('flmost', MOST, v.tab, t => { v.tab = t; save('most', t); v.update(); }); paint().catch(e => T.report('floor-most', e)); }});
  });

  /* ===== IMAP: market map ============================================================================================== */
  const SECTOR = {'Information Technology': 'Technology', 'Communication Services': 'Communication', 'Consumer Discretionary': 'Consumer Disc.'}, MAPS = [['1D', 'TODAY'], ['1W', '1W'], ['1M', '1M'], ['YTD', 'YTD']], LIM = {'1D': 3, '1W': 6, '1M': 10, YTD: 25};
  const avgMove = list => { let w = 0, s = 0; for (const q of list) if (finite(q.r)) { w += q.cap; s += q.cap * q.r; } return w ? s / w : null; };
  const map = panelView('flmap', host => {
    const E = T.Equities, v = {per: get('map', '1D', MAPS.map(m => m[0])), sig: ''}, title = el('div', 'fl-mtitle'), box = el('div', 'fl-map'), scale = el('div', 'fl-scale fx-num'); host.append(title, box, scale); put(title, 'Loading the S&P 500…');
    function draw(force) {
      if (!E.at()) return; const W = box.clientWidth, H = box.clientHeight, sig = [W, H, v.per, E.at()].join(); if (W < 80 || H < 80 || (!force && sig === v.sig)) return; v.sig = sig; const lim = LIM[v.per], heat = r => E.heat(r, lim);
      const qs = E.members('sp500').map(E.member).filter(q => q && finite(q.cap) && q.cap > 0).map(q => ({...q, r: E.ret(q, v.per)})).sort((a, b) => b.cap - a.cap).slice(0, phone() ? 130 : 520); if (!qs.length) return put(title, 'The S&P 500 map is not available right now.');
      const all = avgMove(qs); title.replaceChildren('S&P 500 by sector ', Object.assign(el('b', 'fx-num ' + tone(all)), {textContent: pct(all)}), el('span', '', `${qs.filter(q => q.r > 0).length} up · ${qs.filter(q => q.r < 0).length} down`));
      const by = (list, k) => { const m = new Map(); for (const q of list) (m.get(q[k]) || m.set(q[k], []).get(q[k])).push(q); return [...m].map(([name, l]) => ({name, l, v: l.reduce((s, q) => s + q.cap, 0)})); }, place = (n, r) => { Object.assign(n.style, {left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px'}); return n; }, out = document.createDocumentFragment();
      for (const s of E.squarify(by(qs, 'sector'), 0, 0, W, H)) {
        const sec = place(el('div', 'fl-sec'), s), move = avgMove(s.l), hh = s.h > 44 && s.w > 56 ? 17 : 0; if (hh) { const h = el('div', 'fl-sech'); h.append(el('span', '', SECTOR[s.name] || s.name), el('em', 'fx-num ' + tone(move), pct(move))); sec.append(h); }
        for (const d of E.squarify(by(s.l, 'industry'), 0, hh, s.w - 2, s.h - hh - 2)) { const ind = place(el('div', 'fl-ind'), d), ih = d.h > 48 && d.w > 74 ? 12 : 0; if (ih) ind.append(el('span', 'fl-indh', d.name));
          for (const t of E.squarify(d.l.map(q => ({q, v: q.cap})), 0, ih, d.w, d.h - ih)) { const q = t.q, b = place(btn('', 'fl-tile', () => T.setSymbol({symbol: q.sym, name: q.name}), `${q.sym} ${q.name}: ${pct(q.r)}, $${E.cap(q.cap)}`), t), fs = Math.min(26, Math.sqrt(t.w * t.h) / 4.3); b.style.background = heat(q.r); b.title = `${q.name}\n${q.industry}\n${pct(q.r)} · $${E.cap(q.cap)}`; if (fs >= 6.5 && t.w > 21) { b.style.fontSize = fs.toFixed(1) + 'px'; b.append(el('b', '', q.sym)); if (t.h > fs * 2.5) b.append(el('span', '', pct(q.r))); } else b.tabIndex = -1; ind.append(b); }
          sec.append(ind); }
        out.append(sec);
      }
      box.replaceChildren(out); const bar = el('i'); bar.style.background = `linear-gradient(90deg,${[-1, -.5, 0, .5, 1].map(k => heat(k * lim)).join()})`; scale.replaceChildren(el('span', '', `−${lim}%`), bar, el('span', '', `+${lim}%`), el('span', 'fl-src', 'Size = market value · Nasdaq and Yahoo Finance, delayed'));
    }
    const paint = async () => { await E.load(); if (host.isConnected) draw(); };
    return Object.assign(v, {draw, refresh: paint, update() { tabs('flmap', MAPS, v.per, p => { v.per = p; save('map', p); v.update(); }); paint().catch(e => T.report('floor-map', e)); }});
  });

  /* ===== TRADE: who trades with whom =================================================================================== */
  let trade = null; const TRADE_URL = T.TDATA.replace('terminal-data', 'trade-data') + 'trade.json', loadTrade = () => trade ||= T.getJSON(TRADE_URL, {timeout: 30000}).then(d => { if (d?.version !== 1 || !Array.isArray(d.flows)) throw new Error('Unexpected trade file'); return d; }).catch(e => { trade = null; throw e; });
  const ORDERS = [['total', 'Total'], ['exp', 'Exports'], ['imp', 'Imports'], ['deficit', 'Deficit'], ['surplus', 'Surplus']];
  function tradeView(kind, wanted) {
    return host => {
      const v = {order: get('order', 'total', ORDERS.map(o => o[0])), iso: wanted || get('country', 'USA'), year: null, d: null, hot: null}, bar_ = el('div', 'fl-ctl'), who = el('select'), when = el('select'), sum = el('span', 'fl-sum fx-num'), body = el('div', 'fl-trade'), art = el('div', 'fl-art'), table = el('div', 'fl-tt'), foot = el('p', 'fx-foot', 'Loading trade figures…');
      who.setAttribute('aria-label', 'Country'); when.setAttribute('aria-label', 'Year'); bar_.append(who, when, sum); body.append(art, table); host.append(bar_, body, foot); bar_.hidden = true;
      who.onchange = () => pick(who.value); when.onchange = () => { v.year = Number(when.value); draw(); };
      const code = () => Number(Object.entries(v.d.countries).find(([, c]) => c.iso === v.iso)?.[0]); function pick(iso) { v.iso = iso; if (!wanted) save('country', iso); who.value = iso; draw(); }
      const focus = c => { v.hot = c; for (const n of host.querySelectorAll('[data-c]')) n.classList.toggle('hot', Number(n.dataset.c) === c), n.classList.toggle('cold', c !== null && Number(n.dataset.c) !== c); };
      const short = n => ({'United States': 'USA', 'United Kingdom': 'UK', 'South Korea': 'S. Korea', 'Other Asia (mostly Taiwan)': 'Other Asia', 'Saudi Arabia': 'S. Arabia', 'South Africa': 'S. Africa', Switzerland: 'Switz.', Netherlands: 'Neth.', Philippines: 'Philipp.'}[n] || (n.length > 11 ? n.slice(0, 10) + '.' : n));
      function draw() {
        if (!v.d) return; const me = code(), k = v.d.years.indexOf(v.year), c = v.d.countries[me], [ex, im] = c.totals[k], list = P.partners(v.d, me, v.year, v.order), n = phone() ? 12 : 20, top = list.slice(0, n), key = {deficit: 'bal', surplus: 'bal'}[v.order] || v.order;
        sum.replaceChildren('Exports ', el('b', '', '$' + money(ex)), '  Imports ', el('b', '', '$' + money(im)), '  Balance ', el('b', tone(ex - im), (ex >= im ? '+$' : '−$') + money(Math.abs(ex - im)))); if (!top.length) { art.replaceChildren(el('p', 'fx-empty', 'No partners in this view.')); table.replaceChildren(); return; }
        /* The chosen country fills the top of the circle. Each ribbon is one partner: as wide as the trade, green when the
         * chosen country sells more than it buys, red when it buys more. Bars outside the circle: exports, imports. */
        const Z = 620, cx = Z / 2, cy = Z / 2, r = 178, pt = (a, q) => [cx + Math.cos(a) * q, cy + Math.sin(a) * q], f = a => a.map(x => x.toFixed(1)).join(','), own = Math.PI * .42, gap = .13, start = -Math.PI / 2 + own / 2 + gap, each = (Math.PI * 2 - own - gap * 2) / top.length, sumT = top.reduce((s, x) => s + x.total, 0), big = Math.max(...top.map(x => Math.max(x.exp, x.imp))), wide = Math.max(...top.map(x => x.total));
        const pic = svg('svg', {viewBox: phone() ? `-52 -14 ${Z + 104} ${Z + 66}` : `0 0 ${Z} ${Z}`, class: 'fl-chord', role: 'img', 'aria-label': `${c.name}: trade with its ${top.length} partners in this view, ${v.year}`}), arc = (a0, a1, q) => `A${q},${q} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${f(pt(a1, q))}`;
        for (const q of [r + 24, r + 48, r + 72]) pic.append(svg('circle', {cx, cy, r: q, class: 'ring'}));
        let from = -Math.PI / 2 + own / 2; // the first partner clockwise takes the right-hand end, so ribbons do not cross
        top.forEach((x, i) => {
          const a = start + each * (i + .5), w = own * x.total / sumT, a1 = from, a0 = from - w; from = a0; const h = Math.max(.004, each * .39 * x.total / wide), group = svg('g', {class: 'fl-rib', 'data-c': x.code}), good = x.bal >= 0;
          group.append(svg('path', {d: `M${f(pt(a0, r))} ${arc(a0, a1, r)} Q${f([cx, cy])} ${f(pt(a - h, r))} ${arc(a - h, a + h, r)} Q${f([cx, cy])} ${f(pt(a0, r))}Z`, fill: good ? 'var(--up)' : 'var(--dn)'}));
          for (const [val, side, color] of [[x.exp, -1, 'var(--bl)'], [x.imp, 1, 'var(--am)']]) { const len = val / big * 72, b0 = a + (side < 0 ? -each * .3 : each * .03), b1 = b0 + each * .27; if (len > .4) group.append(svg('path', {d: `M${f(pt(b0, r + 3))} L${f(pt(b0, r + 3 + len))} ${arc(b0, b1, r + 3 + len)} L${f(pt(b1, r + 3))}Z`, fill: color, class: 'b'})); }
          const flip = Math.cos(a) < 0, [lx, ly] = pt(a, r + 82), t = svg('text', {x: lx.toFixed(1), y: ly.toFixed(1), 'text-anchor': flip ? 'end' : 'start', transform: `rotate(${(a * 180 / Math.PI + (flip ? 180 : 0)).toFixed(1)} ${lx.toFixed(1)} ${ly.toFixed(1)})`, dy: '.35em'}); t.textContent = short(x.name); const tip = svg('title', {}); tip.textContent = `${x.name}\nExports $${money(x.exp)}\nImports $${money(x.imp)}\nBalance ${x.bal >= 0 ? '+' : '−'}$${money(Math.abs(x.bal))}`; group.append(t, tip);
          group.addEventListener('pointerenter', () => focus(x.code)); group.addEventListener('pointerleave', () => focus(null)); group.addEventListener('click', () => pick(v.d.countries[x.code].iso)); pic.append(group);
        });
        pic.append(svg('circle', {cx, cy, r, class: 'rim'}), svg('path', {d: `M${f(pt(-Math.PI / 2 - own / 2, r))} ${arc(-Math.PI / 2 - own / 2, -Math.PI / 2 + own / 2, r)} L${f(pt(-Math.PI / 2 + own / 2, r + 12))} A${r + 12},${r + 12} 0 0 0 ${f(pt(-Math.PI / 2 - own / 2, r + 12))}Z`, class: 'me'})); const name = svg('text', {x: cx, y: cy - r - 26, class: 'me-t', 'text-anchor': 'middle'}); name.textContent = c.name; pic.append(name);
        const legend = el('div', 'fl-tl'); for (const [a, b] of [['var(--bl)', 'Exports'], ['var(--am)', 'Imports'], ['var(--up)', 'Sells more'], ['var(--dn)', 'Buys more']]) { const s = el('span'), i = el('i'); i.style.background = a; s.append(i, b); legend.append(s); } art.replaceChildren(pic, legend);
        const h = el('div', 'fx-th fl-tr'); ['', 'PARTNER', 'EXPORTS', 'IMPORTS', 'BALANCE'].forEach(x => h.append(el('span', '', x))); const m = Math.max(...top.map(x => Math.abs(x[key])));
        table.replaceChildren(h, ...top.map((x, i) => { const row = T.rowButton('fl-tr fx-num', () => pick(v.d.countries[x.code].iso), `${x.name}: show its trade`); row.dataset.c = x.code; row.style.setProperty('--w', Math.abs(x[key]) / m * 100 + '%'); row.append(el('span', 'fx-dim', String(i + 1)), Object.assign(el('b', '', x.name), {title: x.name}), el('span', '', money(x.exp)), el('span', '', money(x.imp)), el('span', tone(x.bal), (x.bal >= 0 ? '+' : '−') + money(Math.abs(x.bal)))); row.addEventListener('pointerenter', () => focus(x.code)); row.addEventListener('pointerleave', () => focus(null)); return row; }));
        foot.replaceChildren(`Goods only, US dollars, whole years. The latest year can still be revised. Tap a partner to see its trade. Source: `, T.link('CEPII-BACI', v.d.sourceURL), ` ${v.d.release.slice(0, 4)}, from UN Comtrade reports, Etalab Open Licence 2.0`);
      }
      loadTrade().then(d => { if (!host.isConnected) return; v.d = d; v.year = d.years.at(-1); if (!Object.values(d.countries).some(c => c.iso === v.iso)) v.iso = 'USA'; who.replaceChildren(...Object.values(d.countries).sort((a, b) => a.name.localeCompare(b.name)).map(c => new Option(c.name, c.iso, false, c.iso === v.iso))); when.replaceChildren(...[...d.years].reverse().map(y => new Option(y, y))); bar_.hidden = false; draw(); }).catch(e => { T.report('floor-trade', e); put(foot, 'Trade figures are not available right now. Reopen the desk to try again.'); });
      return Object.assign(v, {update() { if (kind) tabs(kind, ORDERS, v.order, v.set); }, set(o) { v.order = o; save('order', o); v.update(); draw(); }});
    };
  }

  /* ===== WBONDS: government yields ======================================================================================= */
  const bonds = () => {
    const host = $('b-flbond'); if (!host) return; const areas = [['US', 'United States'], ['EA', 'Euro area AAA'], ['GB', 'United Kingdom'], ['JP', 'Japan']].map(([a, name]) => ({a, name, h: S.desk?.curves?.[a]?.history || []})).filter(x => x.h.length > 1); if (!areas.length) return host.replaceChildren(el('p', 'fx-empty', 'Loading government yields…'));
    const sig = areas.map(x => x.a + x.h.at(-1).date).join(); if (host.dataset.sig === sig && host.childElementCount > 1) return; host.dataset.sig = sig; const us = areas.find(x => x.a === 'US')?.h.at(-1).values['10Y'], head = el('div', 'fx-th fl-bond'), out = [head]; ['BOND', 'YIELD', 'DAY', '1M', 'RECENT RANGE'].forEach(x => head.append(el('span', '', x)));
    for (const {name, h} of areas) {
      const last = h.at(-1), ten = last.values['10Y'], gap = finite(ten) && finite(us) && name !== 'United States' ? ` · 10Y ${signed((ten - us) * 100, 0)} bp vs US` : ''; out.push(el('p', 'lv-sub', `${name}${gap} · ${last.date}`));
      for (const t of ['2Y', '5Y', '10Y', '30Y']) { const all = h.map(x => x.values[t]).filter(finite), y = last.values[t]; if (!finite(y) || all.length < 5) continue; const lo = Math.min(...all), hi = Math.max(...all), back = d => { const day = new Date(Date.parse(last.date) - d * 864e5).toISOString().slice(0, 10); return d ? h.findLast(x => x.date <= day && finite(x.values[t])) : h.slice(0, -1).findLast(x => finite(x.values[t])); }, bp = o => o ? (y - o.values[t]) * 100 : null, d1 = bp(back(0)), m1 = bp(back(30)), row = el('div', 'fx-row fl-bond fx-num'), range = el('span', 'fl-range'), dot = el('i'); dot.style.left = (hi > lo ? (y - lo) / (hi - lo) * 100 : 50) + '%'; range.append(el('small', '', lo.toFixed(2)), el('span'), el('small', '', hi.toFixed(2))); range.children[1].append(dot);
        // Rising yields mean falling bond prices, so up is not coloured as good news.
        row.append(el('b', '', t), el('span', 'fl-y', y.toFixed(2) + '%'), el('span', '', finite(d1) ? signed(d1, 0) : '—'), el('span', '', finite(m1) ? signed(m1, 0) : '—'), range); out.push(row); }
    }
    host.replaceChildren(...out, el('p', 'fx-foot', `Day and 1M change in basis points · range = the last ${Math.max(...areas.map(x => x.h.length))} published days · official closes from the US Treasury, ECB, Bank of England and Japan’s Ministry of Finance`));
  };

  /* ===== clock strip ======================================================================================================= */
  const CITIES = [['New York', NY], ['London', 'Europe/London'], ['Milan', 'Europe/Rome'], ['Dubai', 'Asia/Dubai'], ['Hong Kong', 'Asia/Hong_Kong'], ['Tokyo', 'Asia/Tokyo'], ['Sydney', 'Australia/Sydney'], ['Los Angeles', 'America/Los_Angeles']], bar = el('section', 'fl-clocks'); bar.hidden = true; bar.setAttribute('aria-label', 'World clocks');
  const hands = CITIES.map(([name, tz]) => { const d = el('div'), t = el('b', 'fx-num'), n = el('span'), day = el('em'); n.append(name, day); d.append(t, n); bar.append(d); return {d, t, day, f: new Intl.DateTimeFormat('en-US', {timeZone: tz, hourCycle: 'h23', weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit'})}; }); main.before(bar);
  function clocks() { if (bar.hidden) return; const at = new Date(); for (const h of hands) { const p = Object.fromEntries(h.f.formatToParts(at).map(x => [x.type, x.value])); put(h.t, `${p.hour}:${p.minute}:${p.second}`); put(h.day, ' ' + p.weekday); h.d.classList.toggle('day', +p.hour >= 7 && +p.hour < 18); } }

  /* ===== register ============================================================================================================ */
  const KINDS = {flall: ['ALLIN', 'Market comparison', panelView('flall', allView('flall')), 'Index futures, dollar, metals and crypto on one timeline, in percent', 'allinone'], flstudy: ['STUDY', 'Chart studies', panelView('flstudy', studyView('flstudy')), 'Any market with Fibonacci levels, trend channel, average, volume and RSI', 'study'], flmost: ['MOSTV', 'Most active stocks', most, 'US stocks by money traded, with bars; also volume, gainers and losers', 'scan'],
    flmap: ['IMAP', 'Market map', map, 'S&P 500 by sector, industry and company with each sector’s move', 'hmap'], fltrade: ['TRADE', 'Trade flows', panelView('fltrade', tradeView('fltrade')), 'A country’s exports, imports and balance with each partner', 'tradeflow'], flbond: ['WBONDS', 'World bond yields', bonds, 'US, euro area, UK and Japan yields with changes and recent range', 'macro']};
  for (const [k, [code, title, render, text, page]] of Object.entries(KINDS)) { T.PANELS[k] = [code, title, page]; T.PANEL_DESC[k] = text; T.RENDER[k] = render; if (k !== 'flbond') T.TABBED.add(k); }
  for (const p of ['allinone', 'study', 'tradeflow']) T.LINK_LABEL[p] = 'Full'; T.EXTRA_GROUPS.push(['Floor · market overview', Object.keys(KINDS)]);
  T.DESK_DEFS.floor = {...T.DESK_DEFS.all, label: 'FLOOR', noun: 'Markets', who: 'every trader', storyKind: null, slots: ['flall', 'flstudy', 'flmost', 'flmap', 'fltrade', 'mchart', 'flbond'],
    grid: {cols: 'repeat(6, minmax(0, 1fr))', areas: ['s1 s1 s1 s2 s2 s2', 's1 s1 s1 s2 s2 s2', 's3 s3 s4 s4 s4 s4', 's3 s3 s4 s4 s4 s4', 's5 s5 s5 s6 s6 s7', 's5 s5 s5 s6 s6 s7']}};
  { const at = T.DESK_ORDER.indexOf('live'); T.DESK_ORDER.splice((at >= 0 ? at : T.DESK_ORDER.indexOf('all')) + 1, 0, 'floor'); }
  const sync = () => { const on = main.dataset.desk === 'floor'; bar.hidden = !on; if (on) { ink = null; clocks(); } wake(); }; new MutationObserver(sync).observe(main, {attributes: true, attributeFilter: ['data-desk']}); sync();
  if (PG) {
    const page = (name, title, code, sub, choices, make) => PG.add(name, title, (host, arg) => { PG.setHead(code, title, sub); const bar_ = el('div', 'pg-toolbar'), box = el('div', 'fl-page fl-page-' + name); host.append(bar_, box); const v = mount(box, make(arg)), cur = () => v.span || v.order, paint = () => bar_.replaceChildren(PG.pageTabs(choices, cur(), s => { v.set(s); paint(); })); paint(); });
    page('allinone', 'Market comparison', 'ALLIN', 'Index futures, dollar, metals and crypto on one timeline', SPANS.map(s => [s, s]), () => allView()); T.LINK_LABEL.allinone = 'Full';
    page('study', 'Chart studies', 'STUDY', 'Fibonacci levels, trend channel, average, volume and RSI', STUDY.map(s => [s, s]), arg => studyView(null, typeof arg === 'string' && arg ? (T.EDGE_TO_FX[T.resolve(arg)] || T.resolve(arg) || arg.toUpperCase()) : null));
    page('tradeflow', 'Trade flows', 'TRADE', 'Exports, imports and balance between countries, by year', ORDERS, arg => tradeView(null, typeof arg === 'string' && /^[A-Za-z]{3}$/.test(arg) ? arg.toUpperCase() : null));
    T.PAGE_NAMES.push('ALLINONE', 'STUDY', 'TRADEFLOW');
  }
  T.Floor = {views, mount};
});
