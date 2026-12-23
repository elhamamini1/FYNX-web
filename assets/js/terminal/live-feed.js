/* FYNX Terminal live feed: the data engine behind the LIVE desk (live-desk.js draws it).
 * Streams Hyperliquid's public market data (free, no key) straight to the browser: prices, trades, order books and
 * one-minute candles, around the clock. Stocks, indices and commodities there are perpetual contracts ("xyz:NVDA").
 * They follow the real market closely but are NOT the official exchange price, and the desk says so.
 * Docs: https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/websocket/subscriptions
 * No DOM in this file, nothing stored, nothing sent except the subscriptions. */
(function (root) {
  'use strict';
  const URL_WS = 'wss://api.hyperliquid.xyz/ws', URL_INFO = 'https://api.hyperliquid.xyz/info', DEX = 'xyz';
  // id, name, tab, contract names to try in order, quote the Terminal already has for the real market, other names people type
  const MARKETS = [
    ['NVDA', 'Nvidia', 'stocks', ['NVDA'], 'NVDA'], ['AAPL', 'Apple', 'stocks', ['AAPL'], 'AAPL'], ['MSFT', 'Microsoft', 'stocks', ['MSFT'], 'MSFT'], ['GOOGL', 'Alphabet', 'stocks', ['GOOGL'], 'GOOGL', 'GOOGLE GOOG'],
    ['AMZN', 'Amazon', 'stocks', ['AMZN'], 'AMZN'], ['META', 'Meta', 'stocks', ['META'], 'META', 'FACEBOOK'], ['TSLA', 'Tesla', 'stocks', ['TSLA'], 'TSLA'], ['ANT', 'Anthropic', 'stocks', ['ANT', 'ANTH'], null],
    ['SPCX', 'SpaceX', 'stocks', ['SPCX'], null], ['AMD', 'AMD', 'stocks', ['AMD'], 'AMD'], ['PLTR', 'Palantir', 'stocks', ['PLTR'], 'PLTR'], ['COIN', 'Coinbase', 'stocks', ['COIN'], 'COIN'],
    ['MU', 'Micron', 'stocks', ['MU'], 'MU'], ['ORCL', 'Oracle', 'stocks', ['ORCL'], 'ORCL'], ['NFLX', 'Netflix', 'stocks', ['NFLX'], 'NFLX'], ['INTC', 'Intel', 'stocks', ['INTC'], 'INTC'],
    ['AVGO', 'Broadcom', 'stocks', ['AVGO'], 'AVGO'], ['TSM', 'TSMC', 'stocks', ['TSM'], 'TSM'], ['SNDK', 'Sandisk', 'stocks', ['SNDK'], 'SNDK'], ['CRWV', 'CoreWeave', 'stocks', ['CRWV'], 'CRWV'],
    ['SP500', 'S&P 500', 'macro', ['SP500'], '^GSPC', 'SPX S&P S&P500 SPY US500'], ['US100', 'US Tech 100', 'macro', ['XYZ100'], '^NDX', 'NASDAQ NDX QQQ XYZ100 NAS100'], ['JP225', 'Japan 225', 'macro', ['JP225'], '^N225', 'NIKKEI NKY'], ['KR200', 'Korea 200', 'macro', ['KR200'], null, 'KOSPI'],
    ['GOLD', 'Gold', 'macro', ['GOLD'], 'GC=F', 'XAU XAUUSD GC'], ['SILVER', 'Silver', 'macro', ['SILVER'], 'SI=F', 'XAG XAGUSD SI'], ['PLAT', 'Platinum', 'macro', ['PLATINUM'], null, 'PLATINUM'], ['COPPER', 'Copper', 'macro', ['COPPER'], 'HG=F', 'HG'],
    ['WTI', 'WTI crude', 'macro', ['CL'], 'CL=F', 'OIL CL CRUDE'], ['BRENT', 'Brent crude', 'macro', ['BRENTOIL', 'BRENT'], 'BZ=F', 'BZ'], ['NATGAS', 'Natural gas', 'macro', ['NATGAS'], 'NG=F', 'NG GAS'], ['EUR', 'Euro', 'macro', ['EUR'], 'EURUSD=X', 'EURUSD EUR/USD'],
    ['BTC', 'Bitcoin', 'crypto', ['BTC'], 'BTC-USD', 'BTCUSD BTC-USD'], ['ETH', 'Ethereum', 'crypto', ['ETH'], 'ETH-USD', 'ETHER ETHUSD'], ['SOL', 'Solana', 'crypto', ['SOL'], 'SOL-USD'], ['XRP', 'XRP', 'crypto', ['XRP'], 'XRP-USD'],
    ['HYPE', 'Hyperliquid', 'crypto', ['HYPE'], null], ['DOGE', 'Dogecoin', 'crypto', ['DOGE'], 'DOGE-USD'], ['BNB', 'BNB', 'crypto', ['BNB'], 'BNB-USD'], ['ADA', 'Cardano', 'crypto', ['ADA'], 'ADA-USD'],
    ['LINK', 'Chainlink', 'crypto', ['LINK'], 'LINK-USD'], ['AVAX', 'Avalanche', 'crypto', ['AVAX'], 'AVAX-USD'], ['SUI', 'Sui', 'crypto', ['SUI'], null], ['LTC', 'Litecoin', 'crypto', ['LTC'], 'LTC-USD']
  ].map(([id, name, tab, contracts, exchange, also]) => Object.freeze({id, name, tab, exchange, contracts: contracts.map(c => tab === 'crypto' ? c : DEX + ':' + c), words: [id, name.toUpperCase(), ...(also ? also.split(' ') : [])]}));
  const BY_ID = Object.fromEntries(MARKETS.map(m => [m.id, m]));
  const find = text => { const t = String(text || '').trim().toUpperCase(); return t ? MARKETS.find(m => m.words.includes(t)) || null : null; };

  const num = v => { const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN; return Number.isFinite(n) ? n : null; };
  const pos = v => { const n = num(v); return n !== null && n > 0 ? n : null; };
  // The exchange quotes prices to five significant figures.
  const digits = p => !(p > 0) ? 2 : Math.max(0, Math.min(6, 4 - Math.floor(Math.log10(p))));

  /* --- maths on candles {t, o, h, l, c, v, n} ------------------------------------------------------------- */
  function candle(x) {
    const c = {t: num(x?.t), o: pos(x?.o), h: pos(x?.h), l: pos(x?.l), c: pos(x?.c), v: num(x?.v), n: num(x?.n) || 0};
    return c.t === null || !c.o || !c.h || !c.l || !c.c || c.v === null || c.v < 0 || c.h < c.l ? null : c;
  }
  const typical = c => (c.h + c.l + c.c) / 3;
  // Volume-weighted average price and its spread since a moment in time.
  function windowStats(rows, since) {
    let v = 0, pv = 0, n = 0; const inside = rows.filter(c => c.t >= since);
    for (const c of inside) { v += c.v; pv += typical(c) * c.v; n += c.n; }
    if (!(v > 0)) return null;
    const vwap = pv / v; let s = 0; for (const c of inside) s += c.v * (typical(c) - vwap) ** 2;
    return {vwap, volume: v, value: pv, trades: n, avg: n ? v / n : null, sd: Math.sqrt(s / v)};
  }
  // Value traded at each price level, split by whether the minute closed up or down.
  function profile(rows, count = 22) {
    const used = rows.filter(c => c.v > 0); if (used.length < 2) return null;
    const lo = Math.min(...used.map(typical)), hi = Math.max(...used.map(typical)), step = (hi - lo) / count; if (!(step > 0)) return null;
    const bins = Array.from({length: count}, (_, i) => ({lo: lo + i * step, hi: lo + (i + 1) * step, up: 0, down: 0}));
    for (const c of used) { const p = typical(c), b = bins[Math.min(count - 1, Math.floor((p - lo) / step))]; b[c.c >= c.o ? 'up' : 'down'] += p * c.v; }
    let busiest = 0; bins.forEach((b, i) => { if (b.up + b.down > bins[busiest].up + bins[busiest].down) busiest = i; });
    return {bins, busiest, lo, hi, max: bins[busiest].up + bins[busiest].down};
  }
  function group(rows, ms) {
    const out = [];
    for (const c of rows) { const t = Math.floor(c.t / ms) * ms, g = out[out.length - 1]; if (g && g.t === t) { g.h = Math.max(g.h, c.h); g.l = Math.min(g.l, c.l); g.c = c.c; g.v += c.v; g.n += c.n; } else out.push({...c, t}); }
    return out;
  }
  // One market order usually fills in pieces: count the pieces as one trade.
  function mergeFills(list) {
    const out = [];
    for (const x of list) {
      const px = pos(x?.px), size = pos(x?.sz), time = num(x?.time); if (!px || !size || time === null || !['A', 'B'].includes(x.side)) continue;
      const last = out[out.length - 1], order = `${x.side}|${time}|${x.hash || ''}`;
      if (last && last.order === order) { last.value += px * size; last.size += size; last.price = px; last.fills++; }
      else out.push({order, coin: x.coin, price: px, size, value: px * size, time, buy: x.side === 'B', fills: 1});
    }
    return out;
  }

  /* --- alerts: one very large trade, or a fast move --------------------------------------------------------- */
  const FAST = {stocks: 0.6, macro: 0.35, crypto: 0.8}, WINDOW = 60000, QUIET = 90000;
  function createAlerts({now = Date.now, minValue = 25000} = {}) {
    const track = new Map(), muted = new Map(); let min = minValue;
    return {
      get min() { return min; }, set min(v) { if (v > 0) min = v; }, reset() { track.clear(); },
      trade(m, t) { return t.value >= min ? {kind: 'trade', id: m.id, name: m.name, buy: t.buy, value: t.value, price: t.price, time: t.time} : null; },
      price(m, p) {
        const t = now(), rows = track.get(m.id) || []; track.set(m.id, rows);
        if (!rows.length || t - rows[rows.length - 1][0] >= 1000) rows.push([t, p]);
        while (rows.length && t - rows[0][0] > WINDOW) rows.shift();
        if (rows.length < 2 || t - (muted.get(m.id) ?? -Infinity) < QUIET) return null;
        const move = (p / rows[0][1] - 1) * 100; if (Math.abs(move) < FAST[m.tab]) return null;
        muted.set(m.id, t); return {kind: 'move', id: m.id, name: m.name, buy: move > 0, move, seconds: Math.max(1, Math.round((t - rows[0][0]) / 1000)), price: p, time: t};
      }
    };
  }

  /* --- the feed ------------------------------------------------------------------------------------------- */
  const RANGES = {'1H': [3600e3, '1m'], '1D': [86400e3, '1m'], '1W': [7 * 86400e3, '1h'], '1M': [30 * 86400e3, '4h'], '300D': [300 * 86400e3, '1d']};
  const TAPE = 160, TOP = 20;
  function createFeed({Socket = root.WebSocket, fetcher = (...a) => root.fetch(...a), now = Date.now, report = () => {}} = {}) {
    const quotes = {}, coinOf = {}, idOf = {}, listeners = new Set(), firstBatch = new Set(), alerts = createAlerts({now});
    const F = {quotes, tape: [], top: [], alertLog: [], book: null, candles: {}, status: 'idle', selected: 'NVDA', alerts, seq: 0};
    let ws = null, wanted = false, retry = 0, retryTimer = 0, beat = 0, lastMsg = 0, universe = null, bbo = new Set(), hits = [], generation = 0;
    const emit = (type, data) => { for (const f of listeners) { try { f(type, data); } catch (e) { report('live-paint', e); } } };
    const setStatus = s => { if (F.status !== s) { F.status = s; emit('status', s); } };
    const send = o => { if (ws?.readyState === 1) ws.send(JSON.stringify(o)); };
    const sub = (on, subscription) => send({method: on ? 'subscribe' : 'unsubscribe', subscription});
    async function info(body) {
      const r = await fetcher(URL_INFO, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body), credentials: 'omit', referrerPolicy: 'no-referrer', signal: root.AbortSignal?.timeout?.(15000)});
      if (!r.ok) throw new Error('HTTP ' + r.status); return r.json();
    }
    const hit = n => { const s = Math.floor(now() / 1000), l = hits[hits.length - 1]; if (l && l[0] === s) l[1] += n; else hits.push([s, n]); while (hits.length > 6) hits.shift(); };
    // Average over the last five finished seconds.
    F.rate = () => { const s = Math.floor(now() / 1000); return Math.round(hits.reduce((t, [at, n]) => t + (at < s && at >= s - 5 ? n : 0), 0) / 5); };

    function context(id, x) {
      const mark = pos(x?.markPx), mid = pos(x?.midPx), prev = pos(x?.prevDayPx), value = num(x?.dayNtlVlm); if (!mark && !mid) return;
      const q = quotes[id] ||= {id, last: null, tradeAt: 0, digits: digits(mark || mid)};
      if (mark) q.mark = mark; if (mid) q.mid = mid; if (prev) q.prev = prev; if (value !== null) q.value = value;
      const oi = num(x.openInterest), funding = num(x.funding); if (oi !== null) q.oi = oi; if (funding !== null) q.funding = funding;
      // The last trade is the price. A market that has not traded for a minute shows its midpoint instead.
      if (!q.last || now() - q.tradeAt > 60000) price(q, mid || mark); else move(q);
      emit('quote', id);
    }
    function move(q) { q.change = q.prev ? q.last - q.prev : null; q.pct = q.prev ? (q.last / q.prev - 1) * 100 : null; q.at = now(); }
    function price(q, p) { if (q.last && p !== q.last) q.up = p > q.last; q.last = p; move(q); }

    function onTrades(list) {
      if (!Array.isArray(list) || !list.length) return;
      const id = idOf[list[0]?.coin]; if (!id) return;
      const m = BY_ID[id], history = firstBatch.delete(list[0].coin), rows = mergeFills([...list].sort((a, b) => a.time - b.time || 0)); if (!rows.length) return;
      const q = quotes[id] ||= {id, last: null, tradeAt: 0, digits: digits(rows[0].price)};
      for (const t of rows) {
        const before = q.last; price(q, t.price); q.tradeAt = history ? Math.min(t.time, now()) : now();
        const row = {n: ++F.seq, id, price: t.price, size: t.size, value: t.value, time: t.time, buy: t.buy, up: before === null || t.price === before ? t.buy : t.price > before, history};
        F.tape.push(row);
        if (history) continue; // trades from before the page opened fill the tape, but are not "since you opened this"
        if (F.top.length < TOP || t.value > F.top[F.top.length - 1].value) { F.top.push(row); F.top.sort((a, b) => b.value - a.value); F.top.length = Math.min(F.top.length, TOP); }
        const a = alerts.trade(m, t); if (a) alarm(a);
      }
      if (history) F.tape.sort((a, b) => a.time - b.time);
      if (F.tape.length > TAPE) F.tape.splice(0, F.tape.length - TAPE);
      if (!history) { const a = alerts.price(m, q.last); if (a) alarm(a); }
      live(id, q.last); emit('quote', id); emit('trade', id);
    }
    function alarm(a) { a.n = ++F.seq; F.alertLog.unshift(a); F.alertLog.length = Math.min(F.alertLog.length, 40); emit('alert', a); }
    function onBook(d) {
      const id = idOf[d?.coin]; if (!id || id !== F.selected || !Array.isArray(d.levels)) return;
      const side = s => (Array.isArray(s) ? s : []).map(x => [pos(x?.px), pos(x?.sz)]).filter(x => x[0] && x[1]);
      const bids = side(d.levels[0]), asks = side(d.levels[1]); if (!bids.length || !asks.length || bids[0][0] >= asks[0][0]) return;
      F.book = {id, bids, asks, time: num(d.time) || now()}; const q = quotes[id]; if (q) { q.bid = bids[0][0]; q.ask = asks[0][0]; }
      emit('book', id); emit('quote', id);
    }
    function onBbo(d) { const id = idOf[d?.coin], q = quotes[id]; if (!q || !Array.isArray(d.bbo)) return; const b = pos(d.bbo[0]?.px), a = pos(d.bbo[1]?.px); if (b) q.bid = b; if (a) q.ask = a; emit('quote', id); }
    function onCandle(d) {
      for (const raw of Array.isArray(d) ? d : [d]) {
        const id = idOf[raw?.s], c = candle(raw); if (!id || !c) continue;
        const rows = F.candles[id + '|1m'] ||= []; if (!rows.length) { rows.push(c); continue; } // without history the chart grows from the stream
        const last = rows[rows.length - 1]; if (c.t === last.t) rows[rows.length - 1] = c; else if (c.t > last.t) { rows.push(c); if (rows.length > 1500) rows.shift(); }
        emit('candle', id);
      }
    }
    // The longer ranges follow the last trade between reloads.
    function live(id, p) { for (const i of ['1h', '4h', '1d']) { const rows = F.candles[id + '|' + i], c = rows?.[rows.length - 1]; if (c) { c.c = p; c.h = Math.max(c.h, p); c.l = Math.min(c.l, p); } } }
    function handle(m) {
      const d = m?.data;
      if (m?.channel === 'trades') { hit(Array.isArray(d) ? d.length : 0); onTrades(d); }
      else if (m?.channel === 'activeAssetCtx') { hit(1); const id = idOf[d?.coin]; if (id) context(id, d.ctx); }
      else if (m?.channel === 'l2Book') { hit(1); onBook(d); }
      else if (m?.channel === 'bbo') { hit(1); onBbo(d); }
      else if (m?.channel === 'candle') { hit(1); onCandle(d); }
      else if (m?.channel === 'error') report('live-sub', new Error(String(d).slice(0, 160)));
    }

    // Which contracts exist today, with a first price for each: the desk fills before the stream starts.
    async function loadUniverse() {
      const parts = await Promise.allSettled([info({type: 'metaAndAssetCtxs'}), info({type: 'metaAndAssetCtxs', dex: DEX})]), have = new Map();
      for (const p of parts) if (p.status === 'fulfilled' && Array.isArray(p.value?.[0]?.universe)) p.value[0].universe.forEach((u, i) => { if (u?.name && !u.isDelisted) have.set(u.name, p.value[1]?.[i]); });
      if (!have.size) return null;
      const next = {};
      for (const m of MARKETS) {
        const failed = parts[m.tab === 'crypto' ? 0 : 1].status !== 'fulfilled', coin = m.contracts.find(c => have.has(c)) || (failed ? m.contracts[0] : null);
        if (coin) { next[m.id] = coin; if (have.get(coin)) { coinOf[m.id] = coin; context(m.id, have.get(coin)); } }
      }
      return next;
    }
    F.has = id => !universe || !!universe[id];
    F.list = tab => MARKETS.filter(m => (!tab || m.tab === tab) && F.has(m.id));

    async function open() {
      const mine = ++generation; clearTimeout(retryTimer); setStatus(retry ? 'retrying' : 'connecting');
      try { if (!universe) { const found = await loadUniverse(); if (mine !== generation || !wanted) return;
        // No list today: ask for the usual contracts, and look the list up again on the next connection.
        const u = found || Object.fromEntries(MARKETS.map(m => [m.id, m.contracts[0]])); universe = found; Object.assign(coinOf, u); for (const [id, c] of Object.entries(u)) idOf[c] = id; if (!u[F.selected]) F.selected = Object.keys(u)[0]; emit('markets'); } }
      catch (e) { report('live-markets', e); if (mine === generation) again(); return; }
      let s; try { s = new Socket(URL_WS); } catch (e) { report('live-ws', e); return again(); }
      ws = s;
      s.onopen = () => {
        if (ws !== s) return; lastMsg = now(); firstBatch.clear(); alerts.reset();
        for (const coin of Object.values(coinOf)) { firstBatch.add(coin); sub(true, {type: 'activeAssetCtx', coin}); sub(true, {type: 'trades', coin}); }
        for (const id of bbo) if (coinOf[id]) sub(true, {type: 'bbo', coin: coinOf[id]});
        watch(true); clearInterval(beat);
        // The server closes a silent connection after a minute; a quiet one here is dead.
        beat = setInterval(() => { if (now() - lastMsg > 25000) { try { s.close(); } catch {} drop(s); } else send({method: 'ping'}); }, 10000);
      };
      s.onmessage = e => { if (ws !== s) return; lastMsg = now(); let m; try { m = JSON.parse(e.data); } catch { return; } if (F.status !== 'live' && ['trades', 'activeAssetCtx', 'l2Book'].includes(m?.channel)) { retry = 0; setStatus('live'); } handle(m); };
      s.onerror = () => {}; s.onclose = () => drop(s);
    }
    function drop(s) { if (ws !== s) return; ws = null; clearInterval(beat); if (wanted) again(); else setStatus('idle'); }
    function again() { setStatus('retrying'); clearTimeout(retryTimer); retryTimer = setTimeout(() => { if (wanted) open(); }, Math.min(30000, 1000 * 2 ** retry++)); }
    function watch(on) {
      const coin = coinOf[F.selected]; if (!coin) return; sub(on, {type: 'l2Book', coin}); sub(on, {type: 'candle', coin, interval: '1m'});
      if (on) for (const r of ['1D', F.range || '1D']) load(F.selected, r, true).catch(() => {});
    }
    const loading = new Map();
    // Candles for a range. The 1-minute day also feeds VWAP and volume at price.
    function load(id, range, fresh = false) {
      const [ms, step] = RANGES[range] || RANGES['1D'], key = id + '|' + step, coin = coinOf[id] || BY_ID[id]?.contracts[0];
      if (!coin || (F.candles[key] && !fresh)) return Promise.resolve(F.candles[key] || null);
      if (loading.has(key)) return loading.get(key);
      const p = info({type: 'candleSnapshot', req: {coin, interval: step, startTime: now() - (step === '1m' ? 86400e3 : ms), endTime: now()}}).then(d => {
        const rows = (Array.isArray(d) ? d : []).map(candle).filter(Boolean).sort((a, b) => a.t - b.t); if (rows.length) F.candles[key] = rows; emit('candle', id); return rows;
      }).catch(e => { report('live-candles', e); emit('candle', id); throw e; }).finally(() => loading.delete(key));
      loading.set(key, p); return p;
    }
    F.load = load;
    F.rows = (id, range) => {
      const [ms, step] = RANGES[range] || RANGES['1D'], rows = F.candles[id + '|' + step]; if (!rows) return null;
      const cut = rows.filter(c => c.t >= now() - ms); return range === '1D' ? group(cut, 300e3) : cut;
    };
    F.minutes = id => F.candles[id + '|1m'] || null;
    F.on = f => { listeners.add(f); return () => listeners.delete(f); };
    F.select = id => { if (!BY_ID[id] || !F.has(id) || id === F.selected) return false; watch(false); F.selected = id; F.book = null; if (ws?.readyState === 1) watch(true); else load(id, '1D').catch(() => {}); emit('select', id); return true; };
    F.quoteTabs = ids => { const next = new Set(ids); for (const id of bbo) if (!next.has(id) && coinOf[id]) sub(false, {type: 'bbo', coin: coinOf[id]}); for (const id of next) if (!bbo.has(id) && coinOf[id]) sub(true, {type: 'bbo', coin: coinOf[id]}); bbo = next; };
    F.start = () => { if (wanted) return; wanted = true; retry = 0; open(); };
    F.stop = () => { if (!wanted) return; wanted = false; generation++; clearTimeout(retryTimer); clearInterval(beat); const s = ws; ws = null; try { s?.close(); } catch {} hits = []; setStatus('idle'); };
    F.handle = handle; F.market = id => BY_ID[id];
    return F;
  }
  const api = {MARKETS, RANGES, find, digits, candle, windowStats, profile, group, mergeFills, createAlerts, createFeed};
  root.FynxLiveFeed = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
