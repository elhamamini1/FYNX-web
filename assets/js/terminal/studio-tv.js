/* FYNX Terminal plugin: FYNX TV — live business television inside the Terminal.
 *  TV panel   the live channel on any desk, with channel switcher, sound, mini-player and a market rail
 *  TV page    the TV wall: live video with an intraday lower third and latest headline, a rotating Top News card,
 *             an index with its intraday chart, the most active US stocks, the next scheduled release ("Later
 *             today") and a column of index tiles; optional 4-screen multiview, broadcasts library and seasonality.
 *  STUDIO     a desk built around FYNX TV, charts, breadth and the user's own lists.
 * One player for the whole Terminal: the YouTube iframe is created once and positioned over whichever TV screen is
 * on view, so switching desks or opening pages never restarts the stream. When no TV screen is on view the same
 * player shrinks into a corner mini-player; ✕ stops it.
 * Streams play in YouTube's player. A channel's confirmed live stream (FYNX feed) plays by video ID; otherwise its
 * live channel URL, or, when the feed says the channel is off air, its latest broadcast, labelled REPLAY.
 * Channel IDs match fn/feed.js (CHANNELS + WORLD_LIVE). */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T, PG) => {
  'use strict';
  const X = T.Studio; if (!X) return;
  const {S, el, btn, signed, tone, finite} = T;

  const CHANNELS = [
    {id: 'bloomberg-tv', name: 'Bloomberg Television', short: 'BLOOMBERG', channel: 'UCIALMKvObZNtJ6AmdCLP7Lg'},
    {id: 'cnbc-tv', name: 'CNBC Television', short: 'CNBC', channel: 'UCrp_UI8XtuYfpiqluWLD7Lw'},
    {id: 'yahoo-finance', name: 'Yahoo Finance', short: 'YAHOO FIN', channel: 'UCEAZeUIeJs0IjQiqTCdVSIg'},
    {id: 'cnbc-international', name: 'CNBC International', short: 'CNBC INTL', channel: 'UCo7a6riBFJ3tkeHjvkXPn1g'},
    {id: 'schwab-network', name: 'Schwab Network', short: 'SCHWAB', channel: 'UCqoSrYgusd8ZddtMoWhjHYA'},
    {id: 'dw-news', name: 'DW News', short: 'DW NEWS', channel: 'UCknLrEdhRCp1aegoMqRaCZg', world: true},
    {id: 'sky-news', name: 'Sky News', short: 'SKY NEWS', channel: 'UCoMdktPbSTixAyNGwb-UYkQ', world: true}];
  const CH = Object.fromEntries(CHANNELS.map(c => [c.id, c]));
  const FEED = /(^|\.)vercel\.app$/.test(location.hostname) ? '/fn/feed.js' : 'https://fynxfinanceworld.vercel.app/fn/feed.js';
  const RAIL = ['^GSPC', '^IXIC', '^DJI', '^RUT', '^VIX', '^TNX', 'DX-Y.NYB', 'GC=F', 'CL=F', 'BTC-USD', 'EURUSD=X', '^FTSE', '^GDAXI', '^N225'];
  const WALL_IDX = ['^GSPC', '^IXIC', '^DJI', '^FTSE', '^GDAXI', '^N225', '^HSI'];

  const ST = Object.assign({ch: 'bloomberg-tv', on: null, dock: 'bl', multi: ['cnbc-tv', 'yahoo-finance', 'schwab-network'], screens: 1, idx: '^GSPC', rot: true}, X.read('tv', {}));
  if (!CH[ST.ch]) ST.ch = 'bloomberg-tv';
  const save = () => X.write('tv', {ch: ST.ch, on: ST.on, dock: ST.dock, multi: ST.multi, screens: ST.screens, idx: ST.idx, rot: ST.rot});

  /* --- media: video library (same origin) and live status (FYNX feed) ----------------------------------------- */
  const MEDIA = {lib: null, live: null, at: 0, req: null};
  function loadMedia(force) {
    if (!force && MEDIA.at && Date.now() - MEDIA.at < 120000) return Promise.resolve(MEDIA);
    if (MEDIA.req) return MEDIA.req;
    MEDIA.req = Promise.allSettled([T.getJSON('/assets/world/video.json', {timeout: 12000}), T.getJSON(FEED + '?kind=live', {timeout: 8000})]).then(([lib, live]) => {
      if (lib.status === 'fulfilled' && Array.isArray(lib.value?.items)) MEDIA.lib = lib.value;
      if (live.status === 'fulfilled' && (Array.isArray(live.value?.items) || Array.isArray(live.value?.sources))) MEDIA.live = {...live.value, at: Date.now()};
      MEDIA.at = Date.now(); window.dispatchEvent(new CustomEvent('fynx:tv'));
      return MEDIA;
    }).finally(() => { MEDIA.req = null; });
    return MEDIA.req;
  }
  const yt = id => /^[\w-]{11}$/.test(id || '');
  function liveId(ch) {
    const fresh = MEDIA.live && Date.now() - Date.parse(MEDIA.live.fetchedAt || MEDIA.live.at) < 30 * 60000;
    const a = fresh ? (MEDIA.live.items || []).find(v => v.source === ch.id && v.live !== false && yt(v.id)) : null; if (a) return a;
    const libFresh = MEDIA.lib?.liveCheckedAt && Date.now() - Date.parse(MEDIA.lib.liveCheckedAt) < 3 * 3600000;
    return libFresh ? (MEDIA.lib.live || []).find(v => v.source === ch.id && yt(v.id)) || null : null;
  }
  function status(ch) {
    if (liveId(ch)) return 'live';
    const s = MEDIA.live?.sources?.find(x => x.id === ch.id)?.status;
    return s === 'offline' ? 'offline' : 'unknown';
  }
  const byDate = (a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt));
  function library(source) {
    const seen = new Set(), all = [...(MEDIA.live?.broadcasts || []), ...(MEDIA.lib?.broadcasts || []), ...(MEDIA.lib?.items || [])];
    return all.filter(v => yt(v.id) && v.title && !seen.has(v.id) && seen.add(v.id) && (!source || v.source === source)).sort(byDate);
  }
  // What to play for a channel: its confirmed live stream, its latest broadcast when off air, or its live channel URL.
  function pick(ch) {
    const live = liveId(ch); if (live) return {kind: 'live', vid: live.id, title: live.title};
    if (status(ch) === 'offline') { const v = library(ch.id)[0]; if (v) return {kind: 'replay', vid: v.id, title: v.title}; }
    return {kind: 'stream', title: ch.name};
  }
  function embed(ch, p, muted) {
    const q = new URLSearchParams({autoplay: '1', mute: muted ? '1' : '0', playsinline: '1', rel: '0', enablejsapi: '1', origin: location.origin});
    return p.vid ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(p.vid)}?${q}` : `https://www.youtube.com/embed/live_stream?channel=${encodeURIComponent(ch.channel)}&${q}`;
  }
  const watchUrl = (ch, p) => p?.vid ? 'https://www.youtube.com/watch?v=' + p.vid : `https://www.youtube.com/channel/${ch.channel}/live`;

  /* --- the one player ------------------------------------------------------------------------------------------ */
  const P = {box: null, screen: null, frame: null, title: null, snd: null, target: null, cur: null, muted: true, mode: 'off', timer: 0, raf: 0};
  const emit = () => window.dispatchEvent(new CustomEvent('fynx:tv'));
  function ensure() {
    if (P.box) return;
    const box = el('div', 'stv-player'); box.id = 'stv-player'; box.hidden = true; box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'FYNX TV player');
    const screen = el('div', 'stv-screen'), bar = el('div', 'stv-dockbar'), dot = el('i', 'stv-dot');
    P.title = el('span', 'stv-dock-title');
    P.snd = btn('', 'stv-ib', () => setMuted(!P.muted), 'Turn sound on');
    bar.append(dot, P.title, P.snd, btn('◱', 'stv-ib', () => { const c = ['bl', 'br', 'tr', 'tl']; ST.dock = c[(c.indexOf(ST.dock) + 1) % 4]; save(); sync(); }, 'Move the mini player to another corner'),
      btn('⤢', 'stv-ib', () => T.openPage('tv'), 'Open the FYNX TV wall'), btn('✕', 'stv-ib', stop, 'Stop FYNX TV'));
    box.append(screen, bar); document.body.append(box);
    Object.assign(P, {box, screen});
    addEventListener('scroll', schedule, {capture: true, passive: true}); addEventListener('resize', schedule);
  }
  function schedule() { if (!P.cur || P.raf) return; P.raf = requestAnimationFrame(() => { P.raf = 0; sync(); }); }
  function send(func, args = []) { try { P.frame?.contentWindow?.postMessage(JSON.stringify({event: 'command', func, args}), '*'); } catch {} }
  function setMuted(m) {
    P.muted = m; send(m ? 'mute' : 'unMute'); if (!m) { send('setVolume', [85]); send('playVideo'); }
    paintDock(); emit();
  }
  function play(id, opts = {}) {
    ensure();
    const ch = CH[id] || CH[ST.ch] || CHANNELS[0], p = opts.vid ? {kind: opts.kind || 'video', vid: opts.vid, title: opts.title || ch.name} : pick(ch);
    if (opts.sound) P.muted = false;
    const f = document.createElement('iframe');
    f.src = embed(ch, p, P.muted); f.title = `FYNX TV · ${ch.name}${p.kind === 'replay' ? ' (latest broadcast)' : ''}`;
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.referrerPolicy = 'strict-origin-when-cross-origin';
    // YouTube's player accepts mute/unMute/setVolume commands by postMessage once loaded (enablejsapi=1).
    f.addEventListener('load', () => { if (!P.muted) setTimeout(() => setMuted(false), 600); });
    P.screen.replaceChildren(f); P.frame = f; P.cur = {ch, p};
    if (!opts.vid) { ST.ch = ch.id; } ST.on = true; save();
    clearInterval(P.timer); P.timer = setInterval(sync, 300);
    paintDock(); sync(); emit();
  }
  function stop() {
    if (P.frame) { P.frame.src = 'about:blank'; P.frame.remove(); }
    P.frame = null; P.cur = null; P.mode = 'off'; ST.on = false; save();
    clearInterval(P.timer); if (P.box) P.box.hidden = true; emit();
  }
  function attach(node) { P.target = node; sync(); }
  function paintDock() {
    if (!P.cur) return;
    P.title.textContent = `${P.cur.p.kind === 'replay' ? 'REPLAY' : P.cur.p.kind === 'video' ? 'VIDEO' : 'LIVE'} · ${P.cur.ch.name}`;
    P.snd.textContent = P.muted ? '🔇' : '🔊'; P.snd.setAttribute('aria-label', P.muted ? 'Turn sound on' : 'Mute');
  }
  function visible(node) {
    if (!node?.isConnected) return null;
    const r = node.getBoundingClientRect(); if (r.width < 80 || r.height < 45) return null;
    let top = Math.max(r.top, 0), left = Math.max(r.left, 0), right = Math.min(r.right, innerWidth), bottom = Math.min(r.bottom, innerHeight);
    for (const c of [node.closest('.tp-b'), node.closest('.fx-grid'), node.closest('.fx-page-body')]) { if (!c) continue; const k = c.getBoundingClientRect(); top = Math.max(top, k.top); left = Math.max(left, k.left); right = Math.min(right, k.right); bottom = Math.min(bottom, k.bottom); }
    const shown = Math.max(0, right - left) * Math.max(0, bottom - top) / (r.width * r.height);
    return {r, shown, clip: [top - r.top, r.right - right, r.bottom - bottom, left - r.left].map(v => Math.max(0, v))};
  }
  function sync() {
    if (!P.box) return;
    if (!P.cur) { P.box.hidden = true; return; }
    P.box.hidden = false;
    // The screen it was given, else any TV screen on view (the wall page, the desk's TV panel), else the corner.
    const need = P.mode === 'attached' ? 0.15 : 0.35;
    let v = visible(P.target);
    if (!v || v.shown < need) for (const n of [document.querySelector('.stw-page .stw-main'), document.querySelector('#b-tv .stv-stage')]) { const w = n && n !== P.target ? visible(n) : null; if (w && w.shown >= 0.35 && !n.querySelector('.stv-poster')) { P.target = n; v = w; break; } }
    const s = P.box.style;
    if (v && v.shown >= need) {
      P.mode = 'attached'; P.box.className = 'stv-player';
      s.left = v.r.left + 'px'; s.top = v.r.top + 'px'; s.width = v.r.width + 'px'; s.height = v.r.height + 'px'; s.right = s.bottom = '';
      s.clipPath = v.clip.some(Boolean) ? `inset(${v.clip.map(x => x.toFixed(0) + 'px').join(' ')})` : '';
    } else {
      P.mode = 'dock'; P.box.className = 'stv-player dock dock-' + ST.dock; s.clipPath = '';
      s.left = s.top = s.right = s.bottom = s.width = s.height = '';
    }
  }

  /* --- small builders ----------------------------------------------------------------------------------------- */
  function channelChips(onPick) {
    const row = el('div', 'stv-chips'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'TV channels');
    for (const c of CHANNELS) {
      const st = status(c), on = P.cur?.ch.id === c.id || (!P.cur && ST.ch === c.id);
      const b = btn('', 'stv-chip' + (on ? ' on' : '') + ' st-' + st, () => onPick(c.id), `${c.name}${st === 'live' ? ', live now' : st === 'offline' ? ', off air: plays the latest broadcast' : ''}`);
      b.setAttribute('aria-pressed', String(on)); b.append(el('i'), document.createTextNode(c.short)); row.append(b);
    }
    return row;
  }
  function controls({wall = false} = {}) {
    const box = el('div', 'stv-ctl');
    if (P.cur) {
      box.append(btn(P.muted ? '🔇 Sound' : '🔊 Mute', 'stv-btn' + (P.muted ? '' : ' on'), () => setMuted(!P.muted), P.muted ? 'Turn sound on' : 'Mute'));
      if (!wall) box.append(btn('⤢ TV wall', 'stv-btn', () => T.openPage('tv'), 'Open the FYNX TV wall'));
      box.append(btn('■ Stop', 'stv-btn', stop, 'Stop FYNX TV'));
      const a = T.link('YouTube ↗', watchUrl(P.cur.ch, P.cur.p), 'stv-btn stv-yt'); a.setAttribute('aria-label', 'Watch on YouTube (opens a new tab)'); box.append(a);
    } else box.append(btn('▶ Play', 'stv-btn on', () => play(ST.ch), 'Play FYNX TV'));
    return box;
  }
  function onAirLabel() {
    if (!P.cur) return `${CH[ST.ch].short} · ready`;
    return `${P.cur.p.kind === 'live' ? '● LIVE' : P.cur.p.kind === 'replay' ? 'REPLAY' : P.cur.p.kind === 'video' ? 'VIDEO' : '● LIVE FEED'} · ${P.cur.ch.short}`;
  }
  function poster(host, {big = false} = {}) {
    const p = el('div', 'stv-poster' + (big ? ' big' : ''));
    const ch = CH[ST.ch];
    const go = btn('', 'stv-go', () => play(ST.ch, {sound: true}), `Play ${ch.name}`);
    go.append(el('span', 'stv-go-i', '▶'), el('b', '', `Watch ${ch.name}`), el('small', '', status(ch) === 'live' ? 'Live now' : status(ch) === 'offline' ? 'Off air · latest broadcast' : 'Live business TV'));
    p.append(el('div', 'stv-brand', 'FYNX TV'), go);
    const lib = library().slice(0, big ? 4 : 2);
    if (lib.length) { const l = el('div', 'stv-latest'); lib.forEach(v => { const b = btn('', 'stv-lv', () => play(v.source, {vid: v.id, title: v.title, kind: 'video', sound: true}), `Play: ${v.title}`); b.append(el('small', '', `${v.publisher || v.show} · ${T.ago(v.publishedAt)}`), el('span', '', v.title)); l.append(b); }); p.append(l); }
    host.append(p);
  }
  // Market rail under the video: index, rates, dollar, commodities and crypto, scrolling like a TV ticker.
  function rail() {
    const r = el('div', 'stv-rail'), track = el('div', 'stv-track'), items = [];
    for (const s of RAIL) {
      const q = X.quote(s); if (!q) continue;
      const it = el('span', 'stv-ri'); it.append(el('b', '', X.label(s)), el('span', 'fx-num', X.fmtPx(s, q.price)), el('em', 'fx-num ' + tone(q.changePercent), X.isYield(s) && finite(X.chgAbs(q)) ? signed(X.chgAbs(q) * 100, 1, 'bp') : signed(q.changePercent, 2, '%')));
      items.push(it);
    }
    if (!items.length) { r.append(el('span', 'stv-ri fx-dim', 'Loading markets…')); return r; }
    track.append(...items, ...items.map(n => { const c = n.cloneNode(true); c.setAttribute('aria-hidden', 'true'); return c; }));
    track.style.setProperty('--dur', Math.max(30, items.length * 5) + 's'); r.append(track); return r;
  }

  /* --- TV panel ------------------------------------------------------------------------------------------------ */
  function renderPanel() {
    const host = T.panel('tv'); host.classList.add('stv-pan');
    const stage = el('div', 'stv-stage');
    if (P.cur) attachSoon(stage); else poster(stage);
    const bar = el('div', 'stv-bar'); bar.append(channelChips(id => play(id)), controls());
    host.append(stage, bar, rail());
    T.setText('n-tv', onAirLabel());
    // First visit on a large screen: start the default channel muted (browsers allow muted autoplay).
    if (ST.on === null && !P.cur && matchMedia('(min-width: 900px)').matches) setTimeout(() => { if (!P.cur && document.getElementById('b-tv')) { play(ST.ch); T.R('tv'); } }, 600);
    else if (ST.on && !P.cur) setTimeout(() => { if (!P.cur && document.getElementById('b-tv')) { play(ST.ch); T.R('tv'); } }, 600);
  }
  // Attach after layout so the stage has its final size.
  const attachSoon = node => requestAnimationFrame(() => { if (node.isConnected) attach(node); });

  /* --- TV wall page --------------------------------------------------------------------------------------------- */
  const sideLabel = (text, n) => { const s = el('div', 'stw-side a' + n); s.append(el('span', '', text)); return s; };
  function lowerThird(sym) {
    const box = el('div', 'stw-lt'), q = X.quote(sym);
    const tag = el('div', 'stw-lt-q');
    tag.append(el('span', 'stw-lt-k', 'INTRADAY'), el('b', 'stw-lt-n', X.label(sym)));
    if (q) {
      const a = X.chgAbs(q), up = (q.changePercent ?? 0) >= 0;
      tag.append(el('span', 'stw-lt-p fx-num', X.fmtPx(sym, q.price)), el('span', 'stw-lt-c fx-num ' + tone(q.changePercent), `${up ? '▲' : '▼'} ${finite(a) ? T.fmt(Math.abs(a), X.dp(sym)) : '—'}`), el('span', 'stw-lt-c fx-num ' + tone(q.changePercent), finite(q.changePercent) ? Math.abs(q.changePercent).toFixed(2) + '%' : '—'));
    } else tag.append(el('span', 'stw-lt-p fx-dim', 'Loading…'));
    box.append(tag);
    const h = (S.briefing || []).filter(x => x.title).sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))[0];
    if (h) {
      const fresh = Date.now() - Date.parse(h.publishedAt) < 15 * 60000;
      const n = btn('', 'stw-lt-news', () => T.openPage('article', h), h.title); n.append(el('b', fresh ? 'brk' : '', fresh ? 'BREAKING' : 'LATEST'), el('span', '', h.title)); box.append(n);
    }
    return box;
  }
  function topNews(page) {
    const box = el('div', 'stw-news');
    const list = (S.briefing || []).filter(x => x.title && !x.stale).concat((S.briefing || []).filter(x => x.title && x.stale)).slice(0, 18);
    if (!list.length) { box.append(el('p', 'fx-empty', 'Loading headlines…')); return box; }
    const pages = Math.min(6, Math.ceil(list.length / 3)), i = page % pages, h = list[i * 3];
    const head = btn('', 'stw-news-h', () => T.openPage('article', h), h.title); head.append(el('span', '', h.title)); box.append(head);
    const meta = el('div', 'stw-news-m'); meta.append(el('span', '', `${h.source} · ${T.ago(h.publishedAt)}`), el('span', 'stw-pg', `Page ${i + 1} of ${pages}`), el('span', 'stw-next', '')); box.append(meta);
    const ul = el('ul', 'stw-news-l');
    for (const x of list.slice(i * 3 + 1, i * 3 + 3)) { const li = el('li'), b = btn('', 'stw-news-i', () => T.openPage('article', x), x.title); b.append(el('span', '', x.title), el('small', '', ` ${x.source}`)); li.append(b); ul.append(li); }
    box.append(ul); return box;
  }
  async function indexBox(host, sym, alive) {
    host.replaceChildren();
    const q = X.quote(sym), a = X.chgAbs(q);
    const head = el('div', 'stw-ix-h');
    head.append(el('b', 'stw-ix-n', X.label(sym)));
    if (q) head.append(el('span', 'fx-num', X.fmtPx(sym, q.price)), el('span', 'fx-num ' + tone(q.changePercent), signed(a, X.dp(sym))), el('span', 'fx-num ' + tone(q.changePercent), signed(q.changePercent, 2, '%')));
    host.append(head);
    if (q && (finite(q.dayHigh) || finite(q.previousClose))) { const s = el('div', 'stw-ix-s fx-num'); s.textContent = [finite(q.dayHigh) ? 'Hi ' + X.fmtPx(sym, q.dayHigh) : '', finite(q.dayLow) ? 'Lo ' + X.fmtPx(sym, q.dayLow) : '', finite(q.previousClose) ? 'Prev ' + X.fmtPx(sym, q.previousClose) : ''].filter(Boolean).join('   '); host.append(s); }
    const chart = el('div', 'stw-ix-c'); chart.append(el('p', 'fx-empty', 'Loading intraday chart…')); host.append(chart);
    const b = await X.intraday(sym); if (!alive() || !chart.isConnected) return;
    chart.replaceChildren();
    const pts = X.sessionPoints(b), W = Math.max(320, Math.round(chart.clientWidth || 420)), H = Math.max(150, Math.round(chart.clientHeight || 180));
    if (pts.length > 4) {
      chart.append(el('span', 'stw-ix-tag', 'Intraday'), X.area(pts, {W, H, color: '#ffb000', refs: finite(b.previousClose) ? [{v: b.previousClose, label: 'Prev', color: '#8e9b94'}] : [], fmtV: v => T.fmt(v, X.dp(sym) > 2 ? X.dp(sym) : 0), fmtX: t => new Date(t).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'}), aria: `${X.label(sym)} intraday`, compact: true}));
      return;
    }
    const d = await X.daily(sym, '6mo'); if (!alive() || !chart.isConnected) return;
    const rows = (d?.rows || []).slice(-63);
    if (rows.length > 4) chart.append(el('span', 'stw-ix-tag', 'Daily · 3 months'), X.area(rows.map(r => [Date.parse(r.date + 'T12:00:00Z'), r.close]), {W, H, color: '#ffb000', fmtV: v => T.fmt(v, X.dp(sym) > 2 ? X.dp(sym) : 0), aria: `${X.label(sym)} last 3 months`, compact: true}));
    else chart.append(el('p', 'fx-empty', 'No chart data for this market right now.'));
  }
  async function mostActive(host, alive) {
    host.replaceChildren(el('h3', 'stw-h', 'Most Active · US'));
    const d = await T.loadScanner?.().catch(() => null); if (!alive() || !host.isConnected) return;
    const st = d?.stocks; if (!st?.rows?.length) { host.append(el('p', 'fx-empty', 'Loading the most active stocks…')); return; }
    const f = Object.fromEntries(st.fields.map((k, i) => [k, i]));
    const rows = st.rows.filter(r => finite(r[f.volume]) && finite(r[f.price]) && r[f.price] >= 1).sort((a, b) => b[f.volume] - a[f.volume]).slice(0, 5);
    for (const r of rows) {
      const chg = r[f.changePct], px = r[f.price], abs = finite(chg) ? px - px / (1 + chg / 100) : null, sym = String(r[f.symbol]);
      const b = T.rowButton('stw-ma', () => T.openPage('des', sym.replace(/[./]/g, '-')), `${r[f.name]} (${sym})`);
      b.append(el('span', 'stw-ma-n', String(r[f.name]).replace(/\s+(Inc\.?|Corp(oration)?\.?|Co\.|Company|plc|Ltd\.?|Holdings?|Class [A-Z]|Common Stock).*$/i, '').slice(0, 22) || sym), el('span', 'fx-num', T.fmt(px, 2)), el('span', 'fx-num ' + tone(chg), signed(abs, 2)), el('span', 'fx-num ' + tone(chg), signed(chg, 2, '%')));
      host.append(b);
    }
  }
  function laterToday(host) {
    host.replaceChildren(el('h3', 'stw-h', 'Later Today'));
    const now = Date.now(), ev = (S.calendar?.events || []).filter(e => Date.parse(e.time) > now && ['high', 'medium'].includes(e.impact)).sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
    const soon = ev.filter(e => Date.parse(e.time) - now < 24 * 3600000), list = (soon.length ? soon : ev).slice(0, 2);
    if (!list.length) { host.append(el('p', 'fx-empty', S.calendar ? 'No scheduled high-impact releases ahead.' : 'Loading the calendar…')); return; }
    if (!soon.length) host.firstChild.textContent = 'Next Up';
    list.forEach((e, i) => {
      const b = T.rowButton('stw-lt-ev' + (i ? ' sm' : ''), () => T.openPage('cal'), `${e.title}, ${e.currency}`);
      b.append(el('b', '', `“${e.title}”`), el('span', '', `${e.currency} · ${e.impact === 'high' ? 'High impact' : 'Medium impact'}${e.forecast ? ' · fcst ' + e.forecast : ''}${e.previous ? ' · prev ' + e.previous : ''}`), el('small', 'fx-num', X.triTime(Date.parse(e.time))));
      host.append(b);
    });
  }
  function tilesCol(host, alive) {
    const syms = (X.tileSyms?.() || ['^DJI', '^GSPC', '^IXIC', '^RUT', '^GSPTSE', '^VIX']).slice(0, 6);
    const draw = () => host.replaceChildren(...syms.map(s => X.tile ? X.tile(s, {compact: true}) : el('div')));
    draw(); X.wantQuotes(syms).then(got => { if (got && alive() && host.isConnected) draw(); });
  }

  let wallTimers = [];
  PG?.add('tv', 'FYNX TV', (host, arg, alive) => {
    wallTimers.forEach(clearInterval); wallTimers = [];
    if (arg && CH[arg] && P.cur?.ch.id !== arg) play(arg);
    PG.setHead('TV', 'FYNX TV', 'Live business television with markets, headlines and the day’s schedule · streams play in YouTube’s player');
    { const root = el('div', 'stw-page'); host.append(root); host = root; } // the page body is shared by every page: style a wrapper
    const top = el('div', 'stw-top');
    const screens = el('div', 'stw-seg'); [[1, '1 screen'], [4, '4 screens']].forEach(([n, l]) => { const b = btn(l, ST.screens === n ? 'on' : '', () => { ST.screens = n; save(); PG.rerender(); }); b.setAttribute('aria-pressed', String(ST.screens === n)); screens.append(b); });
    top.append(channelChips(id => { play(id, {sound: !P.muted}); PG.rerender(); }), controls({wall: true}), screens);
    host.append(top);

    const wall = el('div', 'stw-wall');
    const vid = el('div', 'stw-box stw-vid'), stage = el('div', 'stw-stage' + (ST.screens === 4 ? ' quad' : ''));
    const main = el('div', 'stw-main'); stage.append(main);
    if (ST.screens === 4) {
      const mainId = P.cur?.ch.id || ST.ch;
      const others = [...ST.multi, ...CHANNELS.map(c => c.id)].filter((id, i, a) => CH[id] && id !== mainId && a.indexOf(id) === i).slice(0, 3);
      ST.multi = others;
      others.forEach((id, k) => {
        const ch = CH[id], tile = el('div', 'stw-mv'), f = document.createElement('iframe'), p = pick(ch);
        f.src = embed(ch, p, true); f.title = `${ch.name} (muted)`; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.loading = 'lazy';
        const lab = el('div', 'stw-mv-l'); lab.append(el('span', '', ch.short), btn('▲ Main', 'stw-mv-b', () => { const was = P.cur?.ch.id || ST.ch; ST.multi[k] = was; save(); play(id, {sound: !P.muted}); PG.rerender(); }, `Make ${ch.name} the main screen with sound`));
        tile.append(f, lab); stage.append(tile);
      });
    }
    if (!P.cur) poster(main, {big: true}); else attachSoon(main);
    const featured = [S.sym?.symbol, '^GSPC', '^IXIC', '^DJI', 'BTC-USD', 'GC=F', 'CL=F'].filter(Boolean);
    let fi = 0; const lt = el('div'); lt.append(lowerThird(featured[0]));
    vid.append(stage, lt);
    const news = el('div', 'stw-box stw-nbox'); let np = 0; news.append(topNews(np));
    const ix = el('div', 'stw-box stw-ix'), ixHost = el('div', 'stw-ix-body'), ixChips = el('div', 'stw-ixchips');
    const drawChips = () => { ixChips.replaceChildren(...WALL_IDX.map(s => { const b = btn(X.label(s).replace('NIKKEI 225', 'NIKKEI').replace('HANG SENG', 'HSI'), s === ST.idx ? 'on' : '', () => { ST.idx = s; ST.rot = false; save(); drawChips(); indexBox(ixHost, s, alive); }); b.setAttribute('aria-pressed', String(s === ST.idx)); return b; }), btn(ST.rot ? '⟳ Auto' : '⟳ Off', 'stw-rot' + (ST.rot ? ' on' : ''), () => { ST.rot = !ST.rot; save(); drawChips(); }, 'Rotate through the indices every 20 seconds')); };
    drawChips();
    const ma = el('div', 'stw-ma-list');
    ix.append(ixChips, ixHost, ma);
    const later = el('div', 'stw-box stw-later');
    const tiles = el('div', 'stw-box stw-tiles');
    wall.append(sideLabel('FYNX Television', 1), vid, ix, tiles, sideLabel('Top News', 2), news, later);
    host.append(wall);
    indexBox(ixHost, ST.idx, alive); mostActive(ma, alive); laterToday(later); tilesCol(tiles, alive);

    // Rotations: lower third every 8 s, Top News every 12 s (with a countdown), index every 20 s, data every 60 s.
    let left = 12;
    const tickNews = () => { const n = news.querySelector('.stw-next'); if (n) n.textContent = `Next in 0:${String(left).padStart(2, '0')}`; };
    tickNews();
    wallTimers.push(setInterval(() => {
      if (!alive()) { wallTimers.forEach(clearInterval); wallTimers = []; return; }
      if (document.hidden) return;
      if (--left <= 0) { left = 12; np++; news.replaceChildren(topNews(np)); }
      tickNews();
    }, 1000));
    wallTimers.push(setInterval(() => { if (!alive() || document.hidden) return; fi = (fi + 1) % featured.length; lt.replaceChildren(lowerThird(featured[fi])); }, 8000));
    wallTimers.push(setInterval(() => { if (!alive() || document.hidden || !ST.rot) return; ST.idx = WALL_IDX[(WALL_IDX.indexOf(ST.idx) + 1) % WALL_IDX.length]; drawChips(); indexBox(ixHost, ST.idx, alive); }, 20000));
    wallTimers.push(setInterval(() => { if (!alive() || document.hidden) return; mostActive(ma, alive); laterToday(later); tilesCol(tiles, alive); }, 60000));

    // Below the wall: the broadcasts library and seasonality for the index on screen.
    const libSec = PG.section('Latest broadcasts & interviews');
    const grid = el('div', 'stw-lib');
    const drawLib = () => {
      grid.replaceChildren();
      const vids = library().slice(0, 12);
      if (!vids.length) { grid.append(el('p', 'fx-empty', MEDIA.at ? 'The video library is refreshing; check back shortly.' : 'Loading videos…')); return; }
      for (const v of vids) {
        const b = btn('', 'stw-card', () => { play(v.source, {vid: v.id, title: v.title, kind: 'video', sound: true}); window.scrollTo({top: 0, behavior: 'smooth'}); host.closest('.fx-page-body')?.scrollTo?.({top: 0, behavior: 'smooth'}); }, `Play: ${v.title}`);
        const im = el('img'); im.src = `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`; im.alt = ''; im.loading = 'lazy'; im.referrerPolicy = 'no-referrer'; im.onerror = () => im.remove();
        const th = el('span', 'stw-th'); th.append(im, el('i', '', '▶'));
        b.append(th, el('small', '', `${v.show || v.publisher} · ${T.ago(v.publishedAt)}`), el('span', '', v.title)); grid.append(b);
      }
    };
    drawLib(); libSec.append(grid, PG.sourceNote('Publisher videos from CNBC, Bloomberg, Yahoo Finance, Reuters, The Wall Street Journal, The Economist and Schwab Network, newest first. They play here in YouTube’s player; FYNX does not host or edit them.'));
    host.append(libSec);
    if (X.seasonSection) host.append(X.seasonSection(ST.idx === '^GSPC' ? '^GSPC' : ST.idx, alive));
    loadMedia().then(() => { if (alive()) { drawLib(); if (!P.cur) { main.replaceChildren(); poster(main, {big: true}); } top.replaceChild(channelChips(id => { play(id, {sound: !P.muted}); PG.rerender(); }), top.firstChild); } });
  });

  /* --- register ------------------------------------------------------------------------------------------------ */
  T.PANELS.tv = ['TV', 'FYNX TV · live', 'tv'];
  T.PANEL_DESC.tv = 'Live business TV: Bloomberg, CNBC, Yahoo Finance, Schwab, DW, Sky · keeps playing as you move around';
  T.LINK_LABEL.tv = 'TV wall';
  T.RENDER.tv = renderPanel;
  X.group('tv');
  if (PG) T.PAGE_NAMES.push('TV', 'FYNXTV', 'LIVE');
  X.TV = {play, stop, attach, get playing() { return P.cur ? {channel: P.cur.ch.id, kind: P.cur.p.kind, muted: P.muted, mode: P.mode} : null; }, channels: CHANNELS, loadMedia};

  // Redraw the panel when channel state changes (not while it is merely playing: the iframe lives outside it).
  window.addEventListener('fynx:tv', () => {
    if (!document.getElementById('b-tv')) return;
    const box = document.getElementById('b-tv'), stage = box.querySelector('.stv-stage');
    if (P.cur && stage?.querySelector('.stv-poster')) { stage.replaceChildren(); attach(stage); }
    const bar = box.querySelector('.stv-bar'); if (bar) bar.replaceChildren(channelChips(id => play(id)), controls());
    T.setText('n-tv', onAirLabel());
  });
  window.addEventListener('fynx:ticks', () => { const r = document.querySelector('#b-tv .stv-rail'); if (r) r.replaceWith(rail()); });
  loadMedia();
  X.every(5 * 60000, () => loadMedia(true), () => X.on('b-tv') || !!document.querySelector('.stw-page'));

  /* --- STUDIO desk: FYNX TV, charts, breadth, your lists ------------------------------------------------------------ */
  if (T.DESK_DEFS && !T.DESK_DEFS.studio) {
    T.DESK_DEFS.studio = {...T.DESK_DEFS.all, label: 'STUDIO', noun: 'Studio', who: 'every trader', storyKind: null,
      slots: ['tv', 'mchart', 'mywl', 'wclk', 'brd', 'tiles', 'cotg', 'top', 'notes', 'seas'],
      grid: {cols: '1.15fr 1.15fr 1fr 1fr 0.95fr 0.95fr', areas: ['s1 s1 s2 s2 s3 s4', 's1 s1 s2 s2 s3 s5', 's6 s7 s7 s8 s9 s10']}};
    const at = T.DESK_ORDER.indexOf('all'); T.DESK_ORDER.splice(at >= 0 ? at + 1 : 0, 0, 'studio');
  }
});
