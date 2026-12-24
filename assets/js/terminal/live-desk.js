/* FYNX Terminal plugin: the LIVE desk. Markets that move on screen: a flashing watchlist, a live line or candle chart,
 * order book, trades tape, the biggest trades, VWAP and volume at price, a live heat map, alerts and the news wire,
 * under a bar with city clocks and a moving price tape. Data: live-feed.js (Hyperliquid public feed, 24/7).
 * Commands: LIVE opens the desk, LIVE TSLA opens it on Tesla; on the desk a plain name (TSLA, GOLD, BTC) switches it.
 * To remove the desk, delete its three tags (terminal-live.css, live-feed.js, live-desk.js) from terminal.html. */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T, PG) => {
  'use strict';
  const L = window.FynxLiveFeed; if (!L || !T.DESK_DEFS || T.DESK_DEFS.live) return;
  const {el, btn, finite, signed, tone, store, S} = T, $ = id => document.getElementById(id), main = $('fx-main'), TK = window.FynxTick;
  const feed = L.createFeed({report: T.report}), Q = feed.quotes, reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const opt = {tab: store.get('live-tab') || 'stocks', range: store.get('live-range') || '1D', candles: store.get('live-candles') === '1', tape: store.get('live-tape') || 'all', heat: store.get('live-heat') || 'heat', wire: 'all', sound: false};
  if (!['stocks', 'macro', 'crypto'].includes(opt.tab)) opt.tab = 'stocks'; if (!L.RANGES[opt.range]) opt.range = '1D';
  if (feed.market(store.get('live-sym'))) feed.selected = store.get('live-sym'); feed.range = opt.range;
  { const m = Number(store.get('live-alert')); if ([10000, 25000, 100000, 250000].includes(m)) feed.alerts.min = m; }
  const save = (k, v) => { opt[k] = v; store.set('live-' + k, v === true ? '1' : v === false ? '0' : String(v)); };

  /* --- words and numbers ------------------------------------------------------------------------------------ */
  // Formatters are kept: building one per price, hundreds of times a second, was the busiest part of the desk.
  const styles = {}, styleFor = d => styles[d] ||= new Intl.NumberFormat('en-US', {minimumFractionDigits: d, maximumFractionDigits: d}), hms = new Intl.DateTimeFormat([], {hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'});
  const px = (v, d) => finite(v) ? styleFor(d).format(v) : '—';
  const show = (id, v) => px(v, Q[id]?.digits ?? 2);
  const short = v => !finite(v) ? '—' : v >= 1e9 ? (v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1e4 ? (v / 1e3).toFixed(1) + 'K' : v >= 1e3 ? (v / 1e3).toFixed(2) + 'K' : v >= 100 ? v.toFixed(0) : v.toFixed(v >= 1 ? 1 : 3);
  const cash = v => !finite(v) ? '—' : '$' + (v >= 1e9 ? (v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : v.toFixed(0));
  const diff = (v, d) => finite(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + px(Math.abs(v), d) : '—';
  const clock = t => hms.format(t);
  const nameOf = id => feed.market(id)?.name || id;
  // The text itself is changed, not the element's children: replacing children makes the browser re-check the whole page's styles.
  const put = (n, text) => { if (!n) return; const t = n.firstChild; if (t && t === n.lastChild && t.nodeType === 3) { if (t.data !== text) t.data = text; } else if (n.textContent !== text) n.textContent = text; };
  const cls = (n, c) => { if (n.className !== c) n.className = c; };
  // Text that changes in place, and flashes the way the rest of the Terminal does (Settings: Market Data Display).
  const tick = (n, key, value, text, d) => { put(n, text); if (!finite(value)) return; if (TK) TK.update(n, 'lv:' + key, value, {digits: d}); };
  // Build a panel once; later renders only update it. Returns null when the box is not on screen.
  const built = new WeakMap();
  function box(kind, build) { const h = $('b-' + kind); if (!h) return null; if (!built.has(h)) { h.replaceChildren(); built.set(h, build(h) || {}); } return built.get(h); }
  const waiting = () => feed.status === 'retrying' ? 'The live feed is not answering. FYNX keeps trying.' : 'Connecting to the live feed…';
  const table = (heads, c) => { const h = el('div', 'fx-th ' + c); heads.forEach(x => h.append(el('span', '', x))); return h; };
  const paintTabs = (kind, items, now, pick) => { const h = $(kind + '-tabs'), sig = JSON.stringify([items, now]); if (h && h.dataset.sig !== sig) { T.tabs(kind + '-tabs', items, now, pick); h.dataset.sig = sig; } };

  function select(id) {
    if (!feed.market(id)) return; if (!feed.has(id)) return T.say(`${nameOf(id)} is not on the live feed right now.`);
    store.set('live-sym', id); feed.select(id); if (opt.range !== '1D') feed.load(id, opt.range).catch(() => {}); full();
  }

  /* --- watchlist --------------------------------------------------------------------------------------------- */
  const TABS = [['stocks', 'Stocks'], ['macro', 'Indices & oil'], ['crypto', 'Crypto']];
  function watch() {
    paintTabs('lvw', TABS, opt.tab, v => { save('tab', v); const h = $('b-lvw'); if (h) built.delete(h); wantQuotes(); watch(); });
    const v = box('lvw', host => {
      const rows = new Map(), list = el('div'); host.append(table(['MARKET', 'LAST', 'CHG 24H', '% 24H', 'BID', 'ASK', 'VALUE'], 'lv-w'), list);
      for (const m of feed.list(opt.tab)) {
        const r = T.rowButton('lv-w', () => select(m.id), `${m.name}, show live`), n = el('span', 'fx-sym'), c = ['last', 'chg', 'pct', 'bid', 'ask', 'val'].map(k => el('span', 'fx-num lv-' + k, '—'));
        n.append(el('b', '', m.name), el('small', '', m.id)); r.append(n, ...c); rows.set(m.id, {r, c}); list.append(r);
      }
      host.append(el('p', 'fx-foot', 'Live contracts that trade 24/7 on Hyperliquid. They follow the real market but are not the official exchange price. Not advice.'));
      return {rows};
    });
    if (!v) return;
    for (const id of v.rows.keys()) quoteRow(id, v);
    T.setText('n-lvw', feed.status === 'live' ? '24/7' : feed.status === 'retrying' ? 'reconnecting' : '');
  }
  function quoteRow(id, v = built.get($('b-lvw'))) {
    const row = v?.rows?.get(id), q = Q[id]; if (!row) return; row.r.classList.toggle('sel', id === feed.selected); if (!q) return;
    const [last, chg, pct, bid, ask, val] = row.c, d = q.digits;
    tick(last, 'w:' + id, q.last, px(q.last, d), d);
    put(chg, diff(q.change, d)); cls(chg, 'fx-num lv-chg ' + tone(q.change)); put(pct, signed(q.pct, 2, '%')); cls(pct, 'fx-num lv-pct ' + tone(q.pct));
    put(bid, px(q.bid, d)); put(ask, px(q.ask, d)); put(val, short(q.value));
  }
  const wantQuotes = () => feed.quoteTabs($('b-lvw') ? feed.list(opt.tab).map(m => m.id) : []);

  /* --- chart --------------------------------------------------------------------------------------------------- */
  const css = n => getComputedStyle(document.body).getPropertyValue(n).trim();
  let ink = null; const colors = () => ink ||= {up: css('--up') || '#3ecf8e', dn: css('--dn') || '#ff6b5f', am: css('--am') || '#ffb000', mu: css('--mu') || '#8e9b94', ln: css('--ln') || '#1f2825', tx: css('--tx') || '#e7ece9'};
  function canvas(c) {
    const r = c.getBoundingClientRect(), k = Math.min(3, window.devicePixelRatio || 1), W = Math.round(r.width), H = Math.round(r.height); if (W < 40 || H < 40) return null;
    if (c.width !== Math.round(W * k) || c.height !== Math.round(H * k)) { c.width = Math.round(W * k); c.height = Math.round(H * k); }
    const g = c.getContext('2d'); if (!g) return null; g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H); g.font = "10.5px 'IBM Plex Mono',ui-monospace,monospace"; return {g, W, H};
  }
  // Round price steps for the axis.
  function steps(lo, hi, n) { const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].map(x => x * p).find(x => x >= raw), out = []; for (let v = Math.ceil(lo / s) * s; v <= hi; v += s) out.push(v); return out; }
  function chart() {
    paintTabs('lvc', [...Object.keys(L.RANGES).map(r => [r, r]), ['line', 'Line'], ['candle', 'Candle']], null, v => {
      if (v === 'line' || v === 'candle') save('candles', v === 'candle'); else { save('range', v); feed.range = v; feed.load(feed.selected, v).catch(() => {}); }
      chart();
    });
    for (const b of $('lvc-tabs')?.children || []) { const on = b.textContent === opt.range || b.textContent === (opt.candles ? 'Candle' : 'Line'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    const v = box('lvc', host => {
      const head = el('div', 'lv-head'), a = {sym: el('b', 'lv-sym'), last: el('span', 'lv-big fx-num'), chg: el('span', 'lv-move fx-num')}, facts = el('div', 'lv-facts fx-num'), wrap = el('div', 'lv-cv'), c = el('canvas'), read = el('p', 'fx-readout'), links = el('div', 'fx-chips');
      head.append(a.sym, a.last, a.chg); c.setAttribute('role', 'img'); wrap.append(c);
      const go = (text, page, arg) => links.append(btn(text + ' ▸', 'fx-chip fx-chip-link', () => T.openPage(page, arg?.())));
      const real = () => feed.market(feed.selected)?.exchange || undefined;
      go('Backtest', 'btest'); go('Market panic check', 'panic'); links.append(btn('Full research page ▸', 'fx-chip fx-chip-link lv-des', () => real() ? T.openPage('des', T.FX_TO_EDGE[real()] || real()) : T.say('No exchange listing to open for this market.')));
      host.append(head, facts, wrap, read, links);
      const o = {...a, facts, c, read, links, at: null};
      const move = e => { const r = c.getBoundingClientRect(); o.at = e.clientX - r.left; draw(o); }, leave = () => { o.at = null; draw(o); };
      c.addEventListener('pointermove', move); c.addEventListener('pointerdown', move); c.addEventListener('pointerleave', leave);
      if (window.ResizeObserver) new ResizeObserver(() => draw(o)).observe(wrap);
      return o;
    });
    if (v) { headline(v); draw(v); }
  }
  function headline(v = built.get($('b-lvc'))) {
    if (!v?.sym) return; const id = feed.selected, q = Q[id], m = feed.market(id); T.setText('t-lvc', `${nameOf(id)} · live`); put(v.sym, id); if (!q) return put(v.facts, waiting());
    const d = q.digits; tick(v.last, 'h:' + id, q.last, px(q.last, d), d); put(v.chg, `${diff(q.change, d)}  ${signed(q.pct, 2, '%')}`); cls(v.chg, 'lv-move fx-num ' + tone(q.pct));
    const day = feed.minutes(id), real = m.exchange && T.quoteFor(m.exchange), items = [['Bid / ask', `${px(q.bid, d)} / ${px(q.ask, d)}`], ['24h high', day ? px(Math.max(...day.map(c => c.h)), d) : '—'], ['24h low', day ? px(Math.min(...day.map(c => c.l)), d) : '—'], ['24h value', cash(q.value)], ['24h ago', px(q.prev, d)]];
    if (real && finite(real.price)) items.push([m.tab === 'crypto' ? 'Terminal quote' : 'Exchange, delayed', T.fmt(real.price, T.digitsOf(m.exchange))]);
    const sig = items.map(i => i.join()).join('|'); if (v.sig === sig) return; v.sig = sig;
    v.facts.replaceChildren(...items.map(([k, x]) => { const s = el('span', '', k + ' '); s.append(el('b', '', x)); return s; }));
    v.links.querySelector('.lv-des').hidden = !m.exchange;
  }
  function draw(v = built.get($('b-lvc'))) {
    if (!v?.c) return; const id = feed.selected, rows = feed.rows(id, opt.range), q = Q[id], view = canvas(v.c); if (!view) return; const {g, W, H} = view, C = colors();
    v.c.setAttribute('aria-label', `${nameOf(id)} live price chart, ${opt.range}`);
    if (!rows || rows.length < 2) { g.fillStyle = C.mu; g.fillText(feed.status === 'retrying' ? waiting() : 'Loading chart…', 10, 20); return; }
    const d = q?.digits ?? 2, now = q?.last || rows.at(-1).c, R = Math.max(54, g.measureText(px(rows.at(-1).h, d)).width + 14), B = 17, top = 8, volH = Math.max(18, H * .16), ph = H - B - volH - top - 6, pw = W - R;
    let lo = Math.min(now, ...rows.map(c => opt.candles ? c.l : c.c)), hi = Math.max(now, ...rows.map(c => opt.candles ? c.h : c.c)); const pad = (hi - lo || hi * .002) * .07; lo -= pad; hi += pad;
    const n = rows.length, bw = pw / n, x = i => (i + .5) * bw, y = p => top + (hi - p) / (hi - lo) * ph, vm = Math.max(...rows.map(c => c.v)) || 1, rise = now >= rows[0].o, main = rise ? C.up : C.dn;
    g.lineWidth = 1; g.textBaseline = 'middle'; g.textAlign = 'left';
    for (const p of steps(lo, hi, Math.max(2, Math.round(ph / 46)))) { const yy = Math.round(y(p)) + .5; g.strokeStyle = C.ln; g.beginPath(); g.moveTo(0, yy); g.lineTo(pw, yy); g.stroke(); g.fillStyle = C.mu; if (Math.abs(yy - y(now)) > 13) g.fillText(px(p, d), pw + 6, yy); }
    const long = ['1M', '300D', '1W'].includes(opt.range), many = Math.max(2, Math.floor(pw / 95)); g.textAlign = 'center'; g.fillStyle = C.mu;
    for (let k = 1; k < many; k++) { const i = Math.round(k * n / many), t = new Date(rows[i].t); g.fillText(long ? t.toLocaleDateString([], {month: 'short', day: 'numeric'}) : t.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}), x(i), H - B / 2 + 1); }
    rows.forEach((c, i) => { const h = Math.max(1, c.v / vm * volH); g.globalAlpha = .65; g.fillStyle = c.c >= c.o ? C.up : C.dn; g.fillRect(i * bw + bw * .15, H - B - h, Math.max(1, bw * .7), h); }); g.globalAlpha = 1;
    if (opt.candles) rows.forEach((c, i) => { const last = i === n - 1, close = last ? now : c.c, up = close >= c.o; g.strokeStyle = g.fillStyle = up ? C.up : C.dn; const cx = Math.round(x(i)) + .5; g.beginPath(); g.moveTo(cx, y(Math.max(c.h, close))); g.lineTo(cx, y(Math.min(c.l, close))); g.stroke(); const a = y(Math.max(c.o, close)), b = y(Math.min(c.o, close)); g.fillRect(i * bw + bw * .15, a, Math.max(1, bw * .7), Math.max(1, b - a)); });
    else {
      g.beginPath(); rows.forEach((c, i) => { const yy = y(i === n - 1 ? now : c.c); if (i) g.lineTo(x(i), yy); else g.moveTo(x(i), yy); }); g.strokeStyle = main; g.lineWidth = 1.7; g.lineJoin = 'round'; g.stroke();
      g.lineTo(x(n - 1), top + ph); g.lineTo(x(0), top + ph); g.closePath(); const f = g.createLinearGradient(0, top, 0, top + ph); f.addColorStop(0, main + '40'); f.addColorStop(1, main + '00'); g.fillStyle = f; g.fill();
      g.beginPath(); g.arc(x(n - 1), y(now), 3, 0, 7); g.fillStyle = main; g.fill();
    }
    const yn = Math.round(y(now)) + .5; g.strokeStyle = C.am; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(0, yn); g.lineTo(pw, yn); g.stroke(); g.setLineDash([]);
    g.fillStyle = C.am; g.fillRect(pw, yn - 8, R, 16); g.fillStyle = '#000'; g.textAlign = 'left'; g.fillText(px(now, d), pw + 6, yn + .5);
    let i = n - 1; if (v.at !== null && v.at <= pw) { i = Math.max(0, Math.min(n - 1, Math.floor(v.at / bw))); g.strokeStyle = C.mu; g.beginPath(); g.moveTo(Math.round(x(i)) + .5, top); g.lineTo(Math.round(x(i)) + .5, H - B); g.stroke(); }
    const c = rows[i], t = new Date(c.t); put(v.read, `${t.toLocaleString([], opt.range === '300D' ? {month: 'short', day: 'numeric', year: 'numeric'} : {month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'})}  O ${px(c.o, d)}  H ${px(c.h, d)}  L ${px(c.l, d)}  C ${px(i === n - 1 ? now : c.c, d)}  Vol ${short(c.v)}`);
  }

  /* --- order book -------------------------------------------------------------------------------------------- */
  const LEVELS = 14;
  function book() {
    const v = box('lvb', host => {
      host.append(table(['SIZE', 'BID', 'ASK', 'SIZE'], 'lv-b')); const list = el('div', 'lv-book'), sum = el('div', 'lv-share'), bar = el('i'), foot = el('p', 'fx-foot');
      const rows = Array.from({length: LEVELS}, () => { const r = el('div', 'fx-row lv-b fx-num'), c = ['lv-bs', 'fx-up', 'fx-down', 'lv-as'].map(k => el('span', k)); r.append(...c); list.append(r); return {r, c}; });
      sum.append(bar); host.append(list, sum, foot); return {rows, bar, foot};
    });
    if (!v) return; const id = feed.selected, b = feed.book?.id === id ? feed.book : null; T.setText('n-lvb', id); if (!b) { v.rows.forEach(({r, c}) => { c.forEach(n => put(n, '')); r.style.cssText = ''; }); return put(v.foot, waiting()); }
    const d = Q[id]?.digits ?? 2, bids = b.bids.slice(0, LEVELS), asks = b.asks.slice(0, LEVELS), max = Math.max(...bids.map(x => x[1]), ...asks.map(x => x[1]));
    v.rows.forEach(({r, c}, i) => {
      const x = bids[i], y = asks[i]; r.style.setProperty('--b', x ? (x[1] / max * 50).toFixed(1) + '%' : '0%'); r.style.setProperty('--a', y ? (y[1] / max * 50).toFixed(1) + '%' : '0%');
      put(c[1], x ? px(x[0], d) : ''); put(c[2], y ? px(y[0], d) : ''); put(c[0], x ? short(x[1]) : ''); put(c[3], y ? short(y[1]) : '');
    });
    const sb = b.bids.reduce((s, x) => s + x[0] * x[1], 0), sa = b.asks.reduce((s, x) => s + x[0] * x[1], 0), share = sb / (sb + sa) * 100, spread = b.asks[0][0] - b.bids[0][0];
    v.bar.style.width = share.toFixed(1) + '%'; put(v.foot, `Buyers hold ${share.toFixed(0)}% of the visible book · spread ${px(spread, d)} (${(spread / b.asks[0][0] * 1e4).toFixed(1)} bp)`);
  }

  /* --- trades --------------------------------------------------------------------------------------------------- */
  const TAPES = {all: ['All', () => true], big: ['$1K+', t => t.value >= 1000], huge: ['$10K+', t => t.value >= 10000], one: ['Selected', t => t.id === feed.selected]};
  if (!TAPES[opt.tape]) opt.tape = 'all';
  function rowsOf(host, count) {
    host.append(table(['TIME', 'MARKET', 'PRICE', 'VALUE'], 'lv-t')); const rows = [], list = el('div'); host.append(list);
    for (let i = 0; i < count; i++) { const o = {}, r = T.rowButton('lv-t fx-num', () => o.id && select(o.id)); o.r = r; o.c = [el('time'), el('b'), el('span'), el('span')]; r.append(...o.c); r.hidden = true; rows.push(o); list.append(r); }
    const foot = el('p', 'fx-foot'); host.append(foot); return {rows, foot, seen: feed.seq};
  }
  function fillTrades(v, list) {
    v.rows.forEach((o, i) => {
      const t = list[i]; o.r.hidden = !t; if (!t) return; const same = o.n === t.n; o.id = t.id; o.n = t.n; if (same) return;
      put(o.c[0], clock(t.time)); put(o.c[1], t.id); put(o.c[2], `${show(t.id, t.price)} ${t.up ? '↑' : '↓'}`); cls(o.c[2], t.up ? 'fx-up' : 'fx-down'); put(o.c[3], cash(t.value));
      cls(o.r, `fx-row lv-t fx-num ${t.buy ? 'buy' : 'sell'}${t.value >= feed.alerts.min ? ' huge' : t.value >= 1000 ? ' big' : ''}`); o.r.setAttribute('aria-label', `${nameOf(t.id)} ${t.buy ? 'bought' : 'sold'} ${cash(t.value)} at ${show(t.id, t.price)}`);
      if (t.n > v.seen && !t.history) TK?.flash(o.r, t.buy ? 'up' : 'down');
    });
    v.seen = Math.max(v.seen, ...list.map(t => t.n), 0);
  }
  function tape() {
    paintTabs('lvt', Object.entries(TAPES).map(([k, x]) => [k, x[0]]), opt.tape, v => { save('tape', v); tape(); });
    const v = box('lvt', host => { const o = rowsOf(host, 60); host.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { o.hold = true; T.setText('n-lvt', 'paused'); } }); host.addEventListener('pointerleave', () => { o.hold = false; T.setText('n-lvt', ''); tape(); }); return o; });
    if (!v || v.hold) return; const list = []; for (let i = feed.tape.length - 1; i >= 0 && list.length < 60; i--) if (TAPES[opt.tape][1](feed.tape[i])) list.push(feed.tape[i]);
    fillTrades(v, list); put(v.foot, list.length ? 'Green: a buyer took the offer. Red: a seller hit the bid. Point at the list to hold it still.' : feed.status === 'live' ? 'Waiting for the next trade…' : waiting());
  }
  function top() { const v = box('lvx', host => rowsOf(host, 20)); if (!v) return; fillTrades(v, feed.top); put(v.foot, feed.top.length ? 'The biggest single trades since you opened this desk.' : feed.status === 'live' ? 'The biggest trades appear here as they happen.' : waiting()); }

  /* --- VWAP and volume at price ------------------------------------------------------------------------------- */
  function vwap() {
    const v = box('lvv', host => {
      const t = el('table', 'fx-table lv-vw'), h = el('tr'); ['WINDOW', 'VWAP', 'VOLUME', 'VALUE', 'TRADES', 'AVG SIZE', 'STD DEV'].forEach(x => h.append(el('th', '', x))); t.append(h);
      const rows = [['Last 24 hours', 864e5], ['Last hour', 36e5], ['Last 15 minutes', 9e5]].map(([n, ms]) => { const r = el('tr'), c = Array.from({length: 6}, () => el('td', 'fx-num', '—')); r.append(el('th', '', n), ...c); t.append(r); return {ms, c}; });
      const key = el('div', 'lv-key'); key.append(el('b', '', 'Volume at price, 24h')); for (const [c, n] of [['up', 'Rising'], ['dn', 'Falling'], ['bz', 'Busiest price']]) { const s = el('span', c); s.append(el('i'), document.createTextNode(n)); key.append(s); }
      const wrap = el('div', 'lv-prof'), bars = Array.from({length: 22}, () => { const b = el('div'), d = el('i', 'dn'), u = el('i', 'up'); b.append(d, u); wrap.append(b); return {b, d, u}; }), axis = el('div', 'lv-axis fx-num'), a = [el('span'), el('span'), el('span')]; axis.append(...a);
      host.append(t, key, wrap, axis); return {rows, bars, a, wrap};
    });
    if (!v) return; const id = feed.selected, rows = feed.minutes(id), d = Q[id]?.digits ?? 2; T.setText('n-lvv', id);
    for (const r of v.rows) { const w = rows && L.windowStats(rows, Date.now() - r.ms), x = w ? [px(w.vwap, d), short(w.volume), cash(w.value), Math.round(w.trades).toLocaleString('en-US'), short(w.avg), px(w.sd, Math.max(2, d))] : Array(6).fill('—'); r.c.forEach((n, i) => put(n, x[i])); }
    const p = rows && L.profile(rows, 22); v.wrap.classList.toggle('none', !p); if (!p) return;
    p.bins.forEach((b, i) => { const n = v.bars[i], last = Q[id]?.last; n.d.style.height = b.down / p.max * 100 + '%'; n.u.style.height = b.up / p.max * 100 + '%'; n.b.className = (i === p.busiest ? 'bz' : '') + (last >= b.lo && last < b.hi ? ' now' : ''); n.b.title = `${px(b.lo, d)} to ${px(b.hi, d)}: ${cash(b.up + b.down)} traded`; });
    put(v.a[0], px(p.lo, d)); put(v.a[1], 'busiest ' + px((p.bins[p.busiest].lo + p.bins[p.busiest].hi) / 2, d)); put(v.a[2], px(p.hi, d));
  }

  /* --- heat map and movers ------------------------------------------------------------------------------------- */
  function heat() {
    paintTabs('lvh', [['heat', 'Heat'], ['movers', 'Movers']], opt.heat, v => { save('heat', v); const h = $('b-lvh'); if (h) built.delete(h); heat(); });
    const all = feed.list().filter(m => finite(Q[m.id]?.pct)), up = all.filter(m => Q[m.id].pct > 0).length;
    const v = box('lvh', host => { const g = el('div', opt.heat === 'heat' ? 'fx-heat lv-heat' : 'lv-mov'); host.append(g); return {g, tiles: new Map()}; }); if (!v) return;
    T.setText('n-lvh', all.length ? `${up} up · ${all.length - up} down` : ''); if (!all.length) { if (!v.g.childElementCount) v.g.append(el('p', 'fx-empty', waiting())); return; }
    if (opt.heat === 'heat') {
      if (!v.tiles.size) v.g.replaceChildren();
      for (const m of all) {
        let t = v.tiles.get(m.id); if (!t) { const b = btn('', 'fx-tile', () => select(m.id)), n = el('span'); b.append(el('b', '', m.id), n); t = {b, n}; v.tiles.set(m.id, t); v.g.append(b); }
        const p = Q[m.id].pct, text = signed(p, 2, '%'); if (t.n.textContent !== text) { t.n.textContent = text; t.b.style.background = T.heatColor(p, .15 + Math.min(1, Math.abs(p) / 4) * .75); t.b.setAttribute('aria-label', `${m.name} ${text}`); }
      }
      return;
    }
    const sorted = [...all].sort((a, b) => Q[b.id].pct - Q[a.id].pct), list = [...sorted.slice(0, 6), ...sorted.slice(-6)], sig = list.map(m => m.id).join();
    if (v.order !== sig) { v.order = sig; v.tiles.clear(); v.g.replaceChildren(...list.flatMap((m, i) => { const r = T.rowButton('fx-r3', () => select(m.id), m.name), s = el('span', 'fx-sym'), a = el('span', 'fx-num'), b = el('span'); s.append(el('b', '', m.name)); r.append(s, a, b); v.tiles.set(m.id, {a, b}); return i === 0 ? [el('p', 'lv-sub', 'Rising most, 24h'), r] : i === 6 ? [el('p', 'lv-sub', 'Falling most, 24h'), r] : [r]; })); }
    for (const m of list) { const t = v.tiles.get(m.id), q = Q[m.id]; tick(t.a, 'm:' + m.id, q.last, px(q.last, q.digits), q.digits); put(t.b, signed(q.pct, 2, '%')); cls(t.b, 'fx-num ' + tone(q.pct)); }
  }

  /* --- alerts and news wire ------------------------------------------------------------------------------------- */
  const alertText = a => a.kind === 'trade' ? `${a.name}: ${cash(a.value)} ${a.buy ? 'bought' : 'sold'} in one trade at ${show(a.id, a.price)}` : `${a.name} ${a.buy ? 'up' : 'down'} ${Math.abs(a.move).toFixed(2)}% in ${a.seconds} seconds, now ${show(a.id, a.price)}`;
  const news = new Map(); let story = 1000, firstNews = true;
  function wire() {
    paintTabs('lvn', [['all', 'All'], ['news', 'News'], ['alerts', 'Alerts']], opt.wire, v => { opt.wire = v; wire(); });
    const v = box('lvn', host => {
      const rule = el('label', 'lv-rule', 'Alert me about single trades over '), s = el('select'); for (const n of [10000, 25000, 100000, 250000]) s.add(new Option('$' + n / 1000 + 'K', n, false, n === feed.alerts.min)); s.onchange = () => { feed.alerts.min = Number(s.value); store.set('live-alert', s.value); tape(); }; rule.append(s);
      const list = el('div', 'lv-wire'); host.append(rule, list); return {list, cursor: 0};
    });
    if (!v) return;
    // Number headlines oldest first, so a new one always gets the next number.
    const heads = [...(S.briefing || [])].filter(h => h?.title && finite(Date.parse(h.publishedAt))).sort((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt)).slice(-40);
    for (const h of heads) if (!news.has(h.url)) news.set(h.url, {n: ++story, fresh: firstNews ? 0 : Date.now()}); if (heads.length) firstNews = false;
    const items = []; if (opt.wire !== 'news') items.push(...feed.alertLog.slice(0, opt.wire === 'all' ? 5 : 40).map(a => ({key: 'a' + a.n, a}))); if (opt.wire !== 'alerts') items.push(...heads.reverse().map(h => ({key: h.url, h, m: news.get(h.url)})));
    const sig = items.map(i => i.key + (i.m && Date.now() - i.m.fresh < 600000 ? '*' : '')).join('|') + opt.wire; if (sig === v.sig) return; v.sig = sig; v.cursor = 0;
    v.list.replaceChildren(...items.map(({a, h, m}) => {
      const r = T.rowButton('lv-n' + (a ? ' alert' : ''), () => a ? select(a.id) : T.openPage('article', h), a ? alertText(a) : h.title), old = !a && Date.now() - Date.parse(h.publishedAt) > 72e6;
      const t = el('span', 'lv-nt'); if (m && m.fresh && Date.now() - m.fresh < 600000) t.append(el('em', '', 'NEW')); t.append(document.createTextNode(a ? alertText(a) : h.title)); if (h) t.append(el('small', '', h.source));
      r.append(el('b', 'fx-num', a ? 'ALERT' : String(m.n)), el('time', '', a ? clock(a.time) : old ? new Date(h.publishedAt).toLocaleDateString([], {month: 'short', day: 'numeric'}) : T.hhmm(h.publishedAt)), t); return r;
    }));
    if (!items.length) v.list.append(el('p', 'fx-empty', opt.wire === 'alerts' ? `Watching for single trades over $${feed.alerts.min / 1000}K and sudden moves.` : 'Loading headlines…'));
  }
  // The wire reads itself: the highlight steps down the headlines every five seconds, unless someone is using the list.
  function readOn() {
    const v = built.get($('b-lvn')), l = v?.list; if (!l || !l.isConnected || document.hidden || reduced.matches || l.matches(':hover') || l.contains(document.activeElement)) return; const rows = l.querySelectorAll('.lv-n'); if (rows.length < 2) return;
    rows[v.cursor]?.classList.remove('read'); v.cursor = (v.cursor + 1) % rows.length; const r = rows[v.cursor]; r.classList.add('read'); l.scrollTo({top: Math.max(0, r.offsetTop - l.offsetTop - l.clientHeight / 3), behavior: 'smooth'});
  }

  /* --- the bar above the desk: clocks, status, alert, moving tape ------------------------------------------------ */
  const CITIES = [['New York', 'America/New_York', 'NYSE', 9.5, 16], ['London', 'Europe/London', 'LSE', 8, 16.5], ['Hong Kong', 'Asia/Hong_Kong', 'HKEX', 9.5, 16, 12, 13], ['Tokyo', 'Asia/Tokyo', 'TSE', 9, 15.5, 11.5, 12.5]];
  const formats = CITIES.map(c => new Intl.DateTimeFormat('en-US', {timeZone: c[1], hourCycle: 'h23', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'}));
  // Holidays come from the calendar the site already keeps for London, Hong Kong and Tokyo; New York's state comes from the header.
  function city(i, at = new Date()) {
    const [, , code, open, close, lunch, back] = CITIES[i], p = Object.fromEntries(formats[i].formatToParts(at).map(x => [x.type, x.value])), h = Number(p.hour) + Number(p.minute) / 60, day = window.FynxExchangeHolidays?.[code]?.[p.year], key = p.month + '-' + p.day;
    let state = ['Sat', 'Sun'].includes(p.weekday) || day?.closed?.includes(key) || h < open || h >= close ? 'CLOSED' : lunch && h >= lunch && h < back ? 'LUNCH' : 'OPEN';
    if (state !== 'CLOSED' && day?.early?.includes(key) && h >= (code === 'LSE' ? 12.5 : 12)) state = 'CLOSED';
    if (code === 'NYSE') { const s = $('fx-mstat')?.dataset.s; if (s) state = {open: 'OPEN', pre: 'PRE-MARKET', post: 'AFTER HOURS'}[s] || 'CLOSED'; }
    return {time: `${p.hour}:${p.minute}:${p.second}`, state};
  }
  const bar = el('section', 'lv-bar'); bar.hidden = true; bar.setAttribute('aria-label', 'Live markets');
  const line = el('div', 'lv-line'), clocks = el('div', 'lv-clocks fx-num'), say = el('div', 'lv-alert'), state = el('span', 'lv-state'), rate = el('span', 'fx-num'), sound = btn('', 'fx-chip', () => { opt.sound = !opt.sound; paintSound(); if (opt.sound) beep(); }), track = el('div', 'lv-track'), lane = el('div', 'lv-lane');
  const hands = CITIES.map(([name]) => { const s = el('span'), t = el('b'), e = el('em'); s.append(document.createTextNode(name + ' '), t, e); clocks.append(s); return {t, e}; });
  const tag = el('b', '', 'ALERTS'), msg = el('span'); say.setAttribute('role', 'status'); say.append(tag, msg); state.append(el('i'), rate); line.append(clocks, say, state, sound); lane.append(track); bar.append(line, lane); main.before(bar);
  function paintSound() { sound.textContent = opt.sound ? 'Sound on' : 'Sound off'; sound.setAttribute('aria-pressed', String(opt.sound)); } paintSound();
  let audio = null; function beep(high = true) { try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume?.(); const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime; o.frequency.value = high ? 880 : 520; g.gain.setValueAtTime(.06, t); g.gain.exponentialRampToValueAtTime(.0001, t + .22); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .24); } catch {} }
  let alertUntil = 0; const cells = new Map();
  function showAlert(a) { alertUntil = Date.now() + 9000; put(tag, 'ALERT'); put(msg, `${clock(a.time)}  ${alertText(a)}`); say.className = 'lv-alert on ' + (a.buy ? 'up' : 'dn'); TK?.flash(say, a.buy ? 'up' : 'down'); if (opt.sound) beep(a.buy); }
  function buildTape() {
    cells.clear(); track.replaceChildren(); const list = [...feed.list('stocks').slice(0, 12), ...feed.list('macro').slice(0, 9), ...feed.list('crypto').slice(0, 6)]; if (!list.length) return;
    for (const copy of [0, 1]) for (const m of list) { const b = btn('', 'fx-q', () => select(m.id), copy ? undefined : m.name), p = el('span', '', '—'), c = el('em'); if (copy) { b.tabIndex = -1; b.setAttribute('aria-hidden', 'true'); } b.append(el('b', '', m.id), p, c); track.append(b); if (!cells.has(m.id)) cells.set(m.id, []); cells.get(m.id).push([p, c]); }
    track.style.setProperty('--dur', list.length * 3.2 + 's'); for (const id of cells.keys()) tapeCell(id);
  }
  function tapeCell(id) { const q = Q[id]; if (q) (cells.get(id) || []).forEach(([p, c], i) => { tick(p, `s${i}:${id}`, q.last, px(q.last, q.digits), q.digits); put(c, finite(q.pct) ? (q.pct >= 0 ? '▲ ' : '▼ ') + Math.abs(q.pct).toFixed(2) + '%' : ''); cls(c, tone(q.pct)); }); }
  function paintBar() {
    if (bar.hidden) return; CITIES.forEach((_, i) => { const c = city(i); put(hands[i].t, c.time); put(hands[i].e, c.state); cls(hands[i].e, c.state === 'OPEN' ? 'fx-up' : c.state === 'CLOSED' ? 'fx-dim' : 'fx-warn'); });
    state.dataset.s = feed.status; put(rate, feed.status === 'live' ? `LIVE · ${feed.rate()} updates a second` : feed.status === 'retrying' ? 'RECONNECTING' : 'CONNECTING');
    if (Date.now() > alertUntil) { put(tag, 'ALERTS'); put(msg, `Watching for single trades over $${feed.alerts.min / 1000}K and sudden moves`); cls(say, 'lv-alert'); }
  }

  /* --- register --------------------------------------------------------------------------------------------------- */
  const KINDS = {lvw: ['LIVE', 'Live markets', watch, 'Stocks, indices, oil, gold and crypto with prices that move, 24/7'], lvc: ['CHART', 'Live chart', chart, 'Line or candle chart that moves with every trade'], lvb: ['DEPTH', 'Order book', book, 'Live buyers and sellers at each price'], lvt: ['TAPE', 'Trades, live', tape, 'Every trade as it happens'],
    lvv: ['VWAP', 'Price & volume', vwap, 'Average price by volume and where the volume traded'], lvh: ['LHEAT', 'Live heat map', heat, 'Every live market coloured by its 24-hour move'], lvx: ['BIG', 'Top trades', top, 'The biggest single trades since you opened the desk'], lvn: ['WIRE', 'Alerts & news', wire, 'Large trades, sudden moves and the news wire']};
  for (const [k, [code, title, render, text]] of Object.entries(KINDS)) { T.PANELS[k] = [code, title]; T.PANEL_DESC[k] = text; T.RENDER[k] = render; }
  for (const k of ['lvw', 'lvc', 'lvt', 'lvh', 'lvn']) T.TABBED.add(k);
  T.EXTRA_GROUPS.push(['Live · real-time markets', Object.keys(KINDS)]);
  T.DESK_DEFS.live = {...T.DESK_DEFS.all, label: 'LIVE', noun: 'Live markets', who: 'every trader', storyKind: null, slots: ['lvw', 'lvc', 'lvb', 'lvt', 'lvv', 'lvh', 'lvx', 'lvn'],
    grid: {cols: '1.1fr 1.1fr 1.2fr 1.2fr 1.05fr 1.15fr', areas: ['s1 s1 s2 s2 s3 s4', 's1 s1 s2 s2 s3 s4', 's5 s5 s6 s7 s8 s8']}};
  { const at = T.DESK_ORDER.indexOf('all'); T.DESK_ORDER.splice(at + 1, 0, 'live'); }

  const onScreen = () => Object.keys(KINDS).some(k => $('b-' + k));
  const full = () => { for (const [k, x] of Object.entries(KINDS)) if ($('b-' + k)) x[2](); };
  const dirty = new Set(), due = {}; let gone = 0;
  feed.on((type, x) => {
    if (type === 'quote') dirty.add(x); else if (type === 'alert') { if (!bar.hidden) showAlert(x); due.wire = true; }
    else if (type === 'markets') { const h = $('b-lvw'); if (h) built.delete(h); buildTape(); wantQuotes(); full(); } else if (type === 'status') { full(); paintBar(); } else if (type === 'book') due.book = true; else if (type === 'candle') due.candle = true;
  });
  let beatNo = 0;
  // One paint loop, about seven times a second: only what changed is touched, and nothing runs while the desk is off screen.
  function paint() {
    if (document.hidden || !onScreen()) return; beatNo++;
    const page = document.body.classList.contains('fx-paging'); if (page) return;
    for (const id of dirty) { quoteRow(id); if (!bar.hidden) tapeCell(id); } const mine = dirty.has(feed.selected); if (dirty.size) due.heat = true; dirty.clear();
    if (mine) headline(); if (beatNo % 2 === 0) tape(); if (due.book) { due.book = false; book(); } if (beatNo % 4 === 0) { top(); if (mine || due.candle) { draw(); } } if (due.candle || beatNo % 14 === 0) { due.candle = false; vwap(); }
    if (due.heat && beatNo % 7 === 0) { due.heat = false; heat(); } if (due.wire || beatNo % 70 === 0) { due.wire = false; wire(); }
  }
  const loop = () => { try { paint(); } catch (e) { T.report('live-desk', e); } };
  let painter = 0, seconds = 0, count = 0; // both timers exist only while the desk (or its connection) is in use
  function sync() {
    const desk = main.dataset.desk === 'live', on = !document.hidden && onScreen();
    if (bar.hidden === desk) { bar.hidden = !desk; document.body.classList.toggle('fx-livedesk', desk); if (desk && !cells.size) buildTape(); }
    if (on) { gone = 0; if (feed.status === 'idle') { ink = null; feed.start(); wantQuotes(); } } else if (feed.status !== 'idle' && ++gone > 15) feed.stop(); // a short look away keeps the connection
    if (on && !painter) painter = setInterval(loop, 140); else if (!on && painter) { clearInterval(painter); painter = 0; }
    const busy = on || feed.status !== 'idle'; if (busy && !seconds) seconds = setInterval(second, 1000); else if (!busy && seconds) { clearInterval(seconds); seconds = 0; }
    paintBar();
  }
  function second() {
    count++; sync(); if (document.hidden) return; if (count % 5 === 0) readOn();
    // Candles are re-read every ten minutes so a long session keeps exact figures.
    if (count % 600 === 0 && feed.status === 'live') for (const r of new Set(['1D', opt.range])) feed.load(feed.selected, r, true).catch(() => {});
  }
  // Every desk change rebuilds the grid and sets data-desk, so this also sees panels added to other desks.
  new MutationObserver(() => { sync(); wantQuotes(); }).observe(main, {attributes: true, attributeFilter: ['data-desk']});
  document.addEventListener('visibilitychange', sync); setTimeout(sync, 0);

  /* --- commands: LIVE TSLA anywhere; on this desk a plain market name switches the desk ------------------------------ */
  document.addEventListener('submit', e => {
    if (e.target?.id !== 'fx-cmd-form') return; const input = $('fx-command'), text = input.value.trim(), named = /^LIVE\s+(.+)$/i.exec(text), here = S.deskKey === 'live' && !S.sym && !S.cmp, m = named ? L.find(named[1]) : here ? L.find(text) : null; if (!m) return;
    e.preventDefault(); e.stopImmediatePropagation(); input.value = ''; if (!here) T.run('DESK LIVE'); if (m.tab !== opt.tab) { save('tab', m.tab); const h = $('b-lvw'); if (h) built.delete(h); wantQuotes(); } select(m.id); if (feed.has(m.id)) T.say(`${m.name}: live`);
  }, true);
  T.Live = {feed, select, options: opt, city};
});
