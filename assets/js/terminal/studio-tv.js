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
 * The player reports back (YouTube's documented player messages): a video that ends hands over to the next one in the
 * queue, a channel that turns out to be off air falls back to its latest broadcast, and a video that cannot be embedded
 * is skipped. Search, topics and the queue live in studio-watch.js.
 * Channel IDs match fn/feed.js (CHANNELS, WORLD_LIVE and STUDIO_EXTRA). */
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
    {id: 'sky-news', name: 'Sky News', short: 'SKY NEWS', channel: 'UCoMdktPbSTixAyNGwb-UYkQ', world: true},
    {id: 'fox-business', name: 'Fox Business', short: 'FOX BIZ', channel: 'UCCXoCcu9Rp7NPbTzIvogpZg'},
    {id: 'bloomberg-podcasts', name: 'Bloomberg Podcasts', short: 'BBG RADIO', channel: 'UChF5O40UBqAc82I7-i5ig6A'},
    {id: 'kitco-news', name: 'Kitco News', short: 'KITCO', channel: 'UC9ijza42jVR3T6b8bColgvg'},
    {id: 'cnbc-tv18', name: 'CNBC-TV18', short: 'CNBC-TV18', channel: 'UCmRbHAgG2k2vDUvb3xsEunQ'},
    {id: 'et-now', name: 'ET Now', short: 'ET NOW', channel: 'UCI_mwTKUhicNzFrhm33MzBQ'},
    {id: 'federal-reserve', name: 'Federal Reserve', short: 'FED', channel: 'UCAzhpt9DmG6PnHXjmJTvRGQ'},
    {id: 'al-jazeera', name: 'Al Jazeera English', short: 'AL JAZEERA', channel: 'UCNye-wNBqNL5ZzHSJj3l8Bg', world: true},
    {id: 'cna', name: 'CNA', short: 'CNA', channel: 'UC83jt4dlz1Gjl58fzQrrKZg', world: true},
    {id: 'france-24', name: 'France 24 English', short: 'FRANCE 24', channel: 'UCQfwfsi5VrQ8yKZ-UWmAEFg', world: true},
    {id: 'euronews', name: 'Euronews', short: 'EURONEWS', channel: 'UCSrZ3UV4jOidv8ppoVuvW9Q', world: true},
    {id: 'nbc-news', name: 'NBC News', short: 'NBC NEWS', channel: 'UCeY0bbntWzzVIaj2z3QigXg', world: true},
    {id: 'abc-news', name: 'ABC News', short: 'ABC NEWS', channel: 'UCBi2mrWuNuyYy4gbM6fU18Q', world: true}];
  const CH = Object.fromEntries(CHANNELS.map(c => [c.id, c]));
  const FEED = /(^|\.)vercel\.app$/.test(location.hostname) ? '/fn/feed.js' : 'https://fynxfinanceworld.vercel.app/fn/feed.js';
  const RAIL = ['^GSPC', '^IXIC', '^DJI', '^RUT', '^VIX', '^TNX', 'DX-Y.NYB', 'GC=F', 'CL=F', 'BTC-USD', 'EURUSD=X', '^FTSE', '^GDAXI', '^N225'];
  const WALL_IDX = ['^GSPC', '^IXIC', '^DJI', '^FTSE', '^GDAXI', '^N225', '^HSI'];

  const ST = Object.assign({ch: 'bloomberg-tv', on: null, dock: 'bl', multi: ['cnbc-tv', 'yahoo-finance', 'schwab-network'], screens: 1, idx: '^GSPC', rot: true, auto: true}, X.read('tv', {}));
  if (!CH[ST.ch]) ST.ch = 'bloomberg-tv';
  const save = () => X.write('tv', {ch: ST.ch, on: ST.on, dock: ST.dock, multi: ST.multi, screens: ST.screens, idx: ST.idx, rot: ST.rot, auto: ST.auto});

  /* --- media: video library and live status -------------------------------------------------------------------- *
   * Library: the FYNX feed (fresh), the hourly published snapshot and the copy packaged with the site, merged. */
  const SNAPSHOT = 'https://raw.githubusercontent.com/elhamamini1/FYNX-web/world-data/video.json';
  const MEDIA = {lib: null, live: null, extra: [], at: 0, req: null};
  const PROVEN = new Map(); // channel → {live, at}: what the player itself found when a channel was opened
  function loadMedia(force) {
    if (!force && MEDIA.at && Date.now() - MEDIA.at < 120000) return Promise.resolve(MEDIA);
    if (MEDIA.req) return MEDIA.req;
    const done = () => { MEDIA.at = Date.now(); emit(); };
    const get = (url, timeout, use) => T.getJSON(url, {timeout}).then(d => { if (d) { use(d); done(); } }).catch(() => {});
    const rows = d => Array.isArray(d.items) ? d.items : [];
    MEDIA.req = Promise.all([
      get(FEED + '?kind=live&desk=studio', 20000, d => { if (Array.isArray(d.items) || Array.isArray(d.sources)) MEDIA.live = {...d, at: Date.now()}; }),
      get(FEED + '?kind=library&desk=studio', 20000, d => { if (rows(d).length) MEDIA.extra = rows(d); }),
      get(SNAPSHOT, 12000, d => { if (rows(d).length) MEDIA.lib = d; }).then(() => MEDIA.lib ? null : get('/assets/world/video.json', 12000, d => { if (rows(d).length) MEDIA.lib = d; }))
    ]).then(() => { done(); return MEDIA; }).finally(() => { MEDIA.req = null; });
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
    const seen = PROVEN.get(ch.id); if (seen && Date.now() - seen.at < 10 * 60000) return seen.live ? 'live' : 'offline';
    if (liveId(ch)) return 'live';
    const s = MEDIA.live?.sources?.find(x => x.id === ch.id)?.status;
    return s === 'offline' ? 'offline' : 'unknown';
  }
  const byDate = (a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt));
  function library(source) {
    const seen = new Set(), all = [...(MEDIA.live?.broadcasts || []), ...MEDIA.extra, ...(MEDIA.lib?.broadcasts || []), ...(MEDIA.lib?.items || [])];
    return all.filter(v => yt(v.id) && v.title && !/\baudio only\b/i.test(v.title) && !seen.has(v.id) && seen.add(v.id) && (!source || v.source === source)).sort(byDate);
  }
  // Channels on air now, business first: [{ch, stream|null}].
  const onAir = () => CHANNELS.filter(c => status(c) === 'live').map(ch => ({ch, stream: liveId(ch)}));
  // What to play for a channel: its confirmed live stream, its latest broadcast when off air, or its live channel URL.
  function pick(ch) {
    const live = liveId(ch); if (live) return {kind: 'live', vid: live.id, title: live.title};
    if (status(ch) === 'offline') { const v = library(ch.id)[0]; if (v) return {kind: 'replay', vid: v.id, title: v.title}; }
    return {kind: 'stream', title: ch.name};
  }
  function embed(ch, p, muted) {
    const q = new URLSearchParams({...(p.start > 5 ? {start: String(Math.floor(p.start))} : {}), autoplay: '1', mute: muted ? '1' : '0', playsinline: '1', rel: '0', enablejsapi: '1', origin: location.origin});
    return p.vid ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(p.vid)}?${q}` : `https://www.youtube.com/embed/live_stream?channel=${encodeURIComponent(ch.channel)}&${q}`;
  }
  const watchUrl = (ch, p) => p?.vid ? 'https://www.youtube.com/watch?v=' + p.vid : `https://www.youtube.com/channel/${ch.channel}/live`;

  /* --- the one player ------------------------------------------------------------------------------------------ */
  const P = {box: null, screen: null, frame: null, title: null, snd: null, target: null, cur: null, muted: true, mode: 'off', timer: 0, raf: 0, hello: 0, heard: false, started: false, t: 0, d: 0, skips: 0};
  const emit = () => window.dispatchEvent(new CustomEvent('fynx:tv'));
  const HOOKS = {start: null, progress: null, leave: null}; // set by studio-watch.js (recently watched, resume points)
  const iconBtn = (name, cls, on, label) => { const b = btn('', cls, on, label); b.title = label; b.append(X.icon(name)); return b; };
  function ensure() {
    if (P.box) return;
    const box = el('div', 'stv-player'); box.id = 'stv-player'; box.hidden = true; box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'FYNX TV player');
    const screen = el('div', 'stv-screen'), bar = el('div', 'stv-dockbar'), dot = el('i', 'stv-dot');
    P.title = el('span', 'stv-dock-title');
    P.snd = iconBtn('mute', 'stv-ib', () => setMuted(!P.muted), 'Turn sound on');
    bar.append(dot, P.title, P.snd, iconBtn('corner', 'stv-ib', () => { const c = ['bl', 'br', 'tr', 'tl']; ST.dock = c[(c.indexOf(ST.dock) + 1) % 4]; save(); sync(); }, 'Move the mini player to another corner'),
      iconBtn('wall', 'stv-ib', () => T.openPage('tv'), 'Open the FYNX TV wall'), iconBtn('close', 'stv-ib', stop, 'Stop FYNX TV'));
    box.append(screen, bar); document.body.append(box);
    Object.assign(P, {box, screen});
    addEventListener('scroll', schedule, {capture: true, passive: true}); addEventListener('resize', schedule);
    addEventListener('message', heard); addEventListener('pagehide', leave);
  }
  function schedule() { if (!P.cur || P.raf) return; P.raf = requestAnimationFrame(() => { P.raf = 0; sync(); }); }
  function post(o) { try { P.frame?.contentWindow?.postMessage(JSON.stringify(o), '*'); } catch {} }
  const send = (func, args = []) => post({event: 'command', func, args});
  function setMuted(m) {
    P.muted = m; send(m ? 'mute' : 'unMute'); if (!m) { send('setVolume', [85]); send('playVideo'); }
    paintDock(); emit();
  }
  /* What the player reports: state (0 = ended, 1 = playing), errors, position. Only messages from the frame on screen
   * and from YouTube's own origins count. */
  function heard(e) {
    if (!P.cur || !P.frame || e.source !== P.frame.contentWindow || !/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(e.origin)) return;
    let d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
    if (!d || typeof d !== 'object') return;
    if (!P.heard) { P.heard = true; clearInterval(P.hello); send('addEventListener', ['onStateChange']); send('addEventListener', ['onError']); }
    if (d.event === 'onError') return failed();
    const info = d.info && typeof d.info === 'object' ? d.info : null, state = d.event === 'onStateChange' ? d.info : info?.playerState;
    if (info) {
      if (info.videoData?.isLive === true && P.cur.p.kind === 'stream') { P.cur.p.kind = 'live'; if (info.videoData.title) P.cur.p.title = String(info.videoData.title).slice(0, 300); PROVEN.set(P.cur.ch.id, {live: true, at: Date.now()}); paintDock(); emit(); }
      if (finite(info.currentTime)) { P.t = info.currentTime; if (finite(info.duration)) P.d = info.duration; }
    }
    if (state === 1) P.started = true;
    if (state === 0 && P.started) ended();
  }
  function ended() {
    P.started = false; leave(true);
    if (P.cur.p.kind === 'live' || P.cur.p.kind === 'stream') { PROVEN.set(P.cur.ch.id, {live: false, at: Date.now()}); return play(P.cur.ch.id); }
    if (ST.auto && Q.items.length && step(1)) return;
    emit();
  }
  // The player could not show it: an off-air channel plays its latest broadcast; a blocked video gives way to the next.
  function failed() {
    const {ch, p} = P.cur;
    if (p.kind === 'stream' || p.kind === 'live') {
      PROVEN.set(ch.id, {live: false, at: Date.now()});
      if (library(ch.id).length) return play(ch.id);
    } else if (Q.items.length && P.skips < 4) { P.skips++; if (step(1, true)) return; }
    P.cur.failed = true; emit();
  }
  function leave(done) { if (P.cur && P.cur.p.vid && P.cur.p.kind !== 'live') HOOKS.leave?.(P.cur, done === true ? 0 : P.t, P.d); P.t = 0; P.d = 0; }

  /* --- the queue: what plays next ------------------------------------------------------------------------------- */
  const Q = {label: '', key: '', items: [], i: -1};
  const videoOf = v => ({vid: v.id, title: v.title, kind: v.live ? 'live' : 'video', name: v.show || v.publisher, publisher: v.publisher, at: v.publishedAt, about: v.description || '', item: v});
  function playQueue(items, {label = '', key = '', at = 0, sound = false, start = 0} = {}) {
    const list = items.filter(v => yt(v?.id)); if (!list.length) return false;
    Object.assign(Q, {label, key, items: list, i: Math.min(Math.max(0, at), list.length - 1)});
    const v = Q.items[Q.i]; play(v.source, {...videoOf(v), sound, start, queued: true}); return true;
  }
  function step(n, keepSkips) {
    const v = Q.items[Q.i + n]; if (!v) return false;
    Q.i += n; if (!keepSkips) P.skips = 0;
    play(v.source, {...videoOf(v), queued: true}); return true;
  }
  // Newer videos on the same topic join right after the one on screen.
  function refill(key, items) {
    if (!key || Q.key !== key) return;
    const have = new Set(Q.items.map(v => v.id)), fresh = items.filter(v => yt(v.id) && !have.has(v.id)); if (!fresh.length) return;
    Q.items.splice(Q.i + 1, 0, ...fresh); emit();
  }
  function play(id, opts = {}) {
    ensure(); leave();
    const known = CH[id], ch = known || (opts.vid ? {id, name: opts.name || opts.publisher || id, short: String(opts.publisher || opts.name || id).toUpperCase().slice(0, 14)} : CH[ST.ch] || CHANNELS[0]);
    const p = opts.vid ? {kind: opts.kind || 'video', vid: opts.vid, title: opts.title || ch.name, at: opts.at, about: opts.about, start: opts.start, item: opts.item} : pick(ch);
    if (!opts.queued) { Object.assign(Q, {label: '', key: '', items: [], i: -1}); P.skips = 0; }
    if (opts.sound) P.muted = false;
    const f = document.createElement('iframe');
    f.src = embed(ch, p, P.muted); f.title = `FYNX TV · ${ch.name}${p.kind === 'replay' ? ' (latest broadcast)' : ''}`;
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin';
    // YouTube's player accepts mute/unMute/setVolume commands by postMessage once loaded (enablejsapi=1), and starts
    // reporting back after it hears "listening".
    Object.assign(P, {heard: false, started: false, t: 0, d: 0}); clearInterval(P.hello);
    f.addEventListener('load', () => {
      if (P.frame !== f) return;
      const hello = () => post({event: 'listening', id: 'fynx-tv', channel: 'widget'}); hello();
      let n = 0; P.hello = setInterval(() => { if (P.heard || ++n > 20) return clearInterval(P.hello); hello(); }, 500);
      if (!P.muted) setTimeout(() => setMuted(false), 600);
    });
    P.screen.replaceChildren(f); P.frame = f; P.cur = {ch, p};
    if (known && !opts.vid) { ST.ch = ch.id; } ST.on = true; save();
    clearInterval(P.timer); P.timer = setInterval(sync, 300);
    if (opts.item && p.kind === 'video') HOOKS.start?.(opts.item);
    paintDock(); sync(); emit();
  }
  function stop() {
    leave();
    if (P.frame) { P.frame.src = 'about:blank'; P.frame.remove(); }
    P.frame = null; P.cur = null; P.mode = 'off'; ST.on = false; save(); Object.assign(Q, {label: '', key: '', items: [], i: -1});
    clearInterval(P.timer); clearInterval(P.hello); if (P.box) P.box.hidden = true; emit();
  }
  function attach(node) { P.target = node; sync(); }
  const isLive = () => P.cur && (P.cur.p.kind === 'live' || P.cur.p.kind === 'stream');
  function paintDock() {
    if (!P.cur) return;
    P.title.textContent = `${P.cur.p.kind === 'replay' ? 'REPLAY' : P.cur.p.kind === 'video' ? 'VIDEO' : 'LIVE'} · ${P.cur.p.kind === 'video' ? P.cur.p.title : P.cur.ch.name}`;
    P.box.classList.toggle('is-live', isLive());
    P.snd.replaceChildren(X.icon(P.muted ? 'mute' : 'sound')); P.snd.title = P.muted ? 'Turn sound on' : 'Mute'; P.snd.setAttribute('aria-label', P.snd.title);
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
    if (!v || v.shown < need) for (const n of [document.querySelector('.stw-page .stw-main, .stx-page .stx-main'), document.querySelector('#b-tv .stv-stage')]) { const w = n && n !== P.target ? visible(n) : null; if (w && w.shown >= 0.35 && !n.querySelector('.stv-poster')) { P.target = n; v = w; break; } }
    const s = P.box.style;
    if (v && v.shown >= need) {
      P.mode = 'attached'; P.box.className = 'stv-player' + (isLive() ? ' is-live' : '');
      s.left = v.r.left + 'px'; s.top = v.r.top + 'px'; s.width = v.r.width + 'px'; s.height = v.r.height + 'px'; s.right = s.bottom = '';
      s.clipPath = v.clip.some(Boolean) ? `inset(${v.clip.map(x => x.toFixed(0) + 'px').join(' ')})` : '';
    } else {
      P.mode = 'dock'; P.box.className = 'stv-player dock dock-' + ST.dock + (isLive() ? ' is-live' : ''); s.clipPath = '';
      s.left = s.top = s.right = s.bottom = s.width = s.height = '';
    }
  }

  /* --- small builders ----------------------------------------------------------------------------------------- */
  function channelChips(onPick) {
    const row = el('div', 'stv-chips'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'TV channels');
    // On air first (business before world news), then the rest in their usual order.
    const rank = c => (status(c) === 'live' ? 0 : 2) + (c.world ? 1 : 0);
    for (const c of [...CHANNELS].sort((a, b) => rank(a) - rank(b))) {
      const st = status(c), on = P.cur?.ch.id === c.id || (!P.cur && ST.ch === c.id);
      const b = btn('', 'stv-chip' + (on ? ' on' : '') + ' st-' + st, () => onPick(c.id), `${c.name}${st === 'live' ? ', live now' : st === 'offline' ? ', off air: plays the latest broadcast' : ''}`);
      b.setAttribute('aria-pressed', String(on)); b.append(el('i'), document.createTextNode(c.short)); row.append(b);
    }
    requestAnimationFrame(() => { const on = row.querySelector('.on'); if (on && row.scrollWidth > row.clientWidth) row.scrollLeft = Math.max(0, on.offsetLeft - row.offsetLeft - 40); });
    return row;
  }
  function controls({wall = false} = {}) {
    const box = el('div', 'stv-ctl');
    const add = (name, text, on, label, cls = '') => { const b = btn('', 'stv-btn ' + cls, on, label); b.title = label; b.append(X.icon(name, 12)); if (text) b.append(el('span', '', text)); box.append(b); return b; };
    if (P.cur) {
      add(P.muted ? 'mute' : 'sound', P.muted ? 'Sound' : 'Mute', () => setMuted(!P.muted), P.muted ? 'Turn sound on' : 'Mute', P.muted ? 'on' : '');
      if (Q.items[Q.i + 1]) add('next', 'Next', () => step(1), 'Play the next video: ' + Q.items[Q.i + 1].title);
      if (!wall) add('wall', 'TV wall', () => T.openPage('tv'), 'Open the FYNX TV wall', 'stv-wide');
      add('stop', '', stop, 'Stop FYNX TV');
      const a = T.link('', watchUrl(P.cur.ch, P.cur.p), 'stv-btn stv-yt'); a.append(X.icon('out', 12)); a.title = 'Watch on YouTube'; a.setAttribute('aria-label', 'Watch on YouTube (opens a new tab)'); box.append(a);
    } else add('play', 'Play', () => play(ST.ch, {sound: true}), 'Play FYNX TV', 'on');
    return box;
  }
  function onAirLabel() {
    if (!P.cur) return `${CH[ST.ch].short} · ready`;
    if (P.cur.p.kind === 'video' && Q.items.length > 1) return `${Q.label ? Q.label.toUpperCase() + ' · ' : ''}${Q.i + 1} of ${Q.items.length}`;
    return `${P.cur.p.kind === 'live' ? '● LIVE' : P.cur.p.kind === 'replay' ? 'REPLAY' : P.cur.p.kind === 'video' ? 'VIDEO' : '● LIVE FEED'} · ${P.cur.ch.short}`;
  }
  function poster(host, {big = false} = {}) {
    const p = el('div', 'stv-poster' + (big ? ' big' : ''));
    const ch = CH[ST.ch];
    const go = btn('', 'stv-go', () => play(ST.ch, {sound: true}), `Play ${ch.name}`);
    go.append(el('span', 'stv-go-i', '▶'), el('b', '', `Watch ${ch.name}`), el('small', '', status(ch) === 'live' ? 'Live now' : status(ch) === 'offline' ? 'Off air · latest broadcast' : 'Live business TV'));
    p.append(el('div', 'stv-brand', 'FYNX TV'), go);
    const lib = library().slice(0, big ? 4 : 2);
    if (lib.length) { const l = el('div', 'stv-latest'); lib.forEach((v, i) => { const b = btn('', 'stv-lv', () => playQueue(lib, {at: i, label: 'Latest broadcasts', sound: true}), `Play: ${v.title}`); b.append(el('small', '', `${v.publisher || v.show} · ${T.ago(v.publishedAt)}`), el('span', '', v.title)); l.append(b); }); p.append(l); }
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
    const host = T.panel('tv'), W = X.Watch; host.classList.add('stv-pan');
    const stage = el('div', 'stv-stage'), body = el('div', 'stv-body');
    if (P.cur) attachSoon(stage); else poster(stage);
    const now = el('div', 'stv-now'), bar = el('div', 'stv-bar'); bar.append(channelChips(id => play(id)));
    body.append(stage, now); W?.mount(host, body);
    host.append(body, bar, rail()); paintNow();
    T.setText('n-tv', onAirLabel());
    // First visit on a large screen: start the default channel muted (browsers allow muted autoplay).
    if (ST.on === null && !P.cur && matchMedia('(min-width: 900px)').matches) setTimeout(() => { if (!P.cur && document.getElementById('b-tv')) { play(ST.ch); T.R('tv'); } }, 600);
    else if (ST.on && !P.cur) setTimeout(() => { if (!P.cur && document.getElementById('b-tv')) { play(ST.ch); T.R('tv'); } }, 600);
  }
  // What is on: badge, title, publisher, the markets it talks about, and the controls.
  function nowInfo({wall = false} = {}) {
    const out = [], c = P.cur;
    const text = el('div', 'stv-now-t'), line = el('div', 'stv-now-h');
    if (c) {
      const kind = c.p.kind, badge = kind === 'replay' ? 'REPLAY' : kind === 'video' ? 'VIDEO' : 'LIVE';
      const viewers = kind === 'live' ? (c.p.item?.viewers || liveId(c.ch)?.viewers) : null;
      line.append(el('b', 'stv-badge ' + (badge === 'LIVE' ? 'live' : ''), badge), el('span', 'stv-now-n', c.failed ? 'This video cannot play here. Open it on YouTube or pick another.' : c.p.title || c.ch.name)); line.title = c.p.title || '';
      text.append(line, X.Watch?.context(c) || el('div', 'stv-now-s', c.ch.name));
      const sub = text.querySelector('.stv-now-s'); if (sub && viewers) sub.prepend(el('span', '', `${viewers.toLocaleString('en-US')} watching`));
    } else { line.append(el('span', 'stv-now-n', 'Pick a channel, a topic, or search for anything in finance.')); text.append(line); }
    out.push(text, controls({wall})); return out;
  }
  const paintNow = () => document.querySelectorAll('.stv-now').forEach(n => n.replaceChildren(...nowInfo({wall: !!n.closest('.fx-page-body')})));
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
    await X.wantQuotes(rows.map(r => String(r[f.symbol]).replace(/[./]/g, '-'))); if (!alive() || !host.isConnected) return;
    for (const r of rows) {
      const sym = String(r[f.symbol]), q = X.quote(sym.replace(/[./]/g, '-')), chg = finite(q?.changePercent) ? q.changePercent : r[f.changePct], px = q ? q.price : r[f.price], abs = finite(chg) ? px - px / (1 + chg / 100) : null; // the screener can be a session behind: a live quote wins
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
    if (X.Watch) host.append(X.Watch.strip());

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
        const b = btn('', 'stw-card', () => { playQueue(vids, {at: vids.indexOf(v), label: 'Latest broadcasts', sound: true}); window.scrollTo({top: 0, behavior: 'smooth'}); host.closest('.fx-page-body')?.scrollTo?.({top: 0, behavior: 'smooth'}); }, `Play: ${v.title}`);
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
  T.PANEL_DESC.tv = 'Search any finance topic, follow topics and watch live business TV: Bloomberg, CNBC, Yahoo Finance, Fox Business, Schwab and more';
  T.LINK_LABEL.tv = 'TV wall';
  T.RENDER.tv = renderPanel;
  X.group('tv');
  if (PG) T.PAGE_NAMES.push('TV', 'FYNXTV', 'LIVE');
  X.TV = {play, playQueue, step, refill, stop, attach: attachSoon, setMuted, poster, channelChips, nowInfo, library, onAir, status, hooks: HOOKS, media: MEDIA, queue: Q, options: ST, saveOptions: save, find: id => CH[id],
    get current() { return P.cur; }, get playing() { return P.cur ? {channel: P.cur.ch.id, kind: P.cur.p.kind, muted: P.muted, mode: P.mode} : null; }, channels: CHANNELS, loadMedia};

  // Redraw the panel when channel state changes (not while it is merely playing: the iframe lives outside it).
  window.addEventListener('fynx:tv', () => {
    paintNow();
    if (!document.getElementById('b-tv')) return;
    const box = document.getElementById('b-tv'), stage = box.querySelector('.stv-stage');
    if (P.cur && stage?.querySelector('.stv-poster')) { stage.replaceChildren(); attach(stage); }
    const bar = box.querySelector('.stv-bar'); if (bar) bar.replaceChildren(channelChips(id => play(id)));
    T.setText('n-tv', onAirLabel());
  });
  window.addEventListener('fynx:ticks', () => { const r = document.querySelector('#b-tv .stv-rail'); if (r) r.replaceWith(rail()); });
  setTimeout(loadMedia, 0); // after studio-watch.js has registered
  X.every(5 * 60000, () => loadMedia(true), () => X.on('b-tv') || !!document.querySelector('.stw-page'));

  /* --- STUDIO desk: FYNX TV, charts, breadth, your lists ------------------------------------------------------------ */
  if (T.DESK_DEFS && !T.DESK_DEFS.studio) {
    T.DESK_DEFS.studio = {...T.DESK_DEFS.all, label: 'STUDIO', noun: 'Studio', who: 'every trader', storyKind: null,
      slots: ['tv', 'mchart', 'mywl', 'wclk', 'brd', 'tiles', 'cotg', 'top', 'notes', 'seas'],
      grid: {cols: '1.15fr 1.15fr 1fr 1fr 0.95fr 0.95fr', areas: ['s1 s1 s2 s2 s3 s4', 's1 s1 s2 s2 s3 s5', 's6 s7 s7 s8 s9 s10']}};
    const at = T.DESK_ORDER.indexOf('all'); T.DESK_ORDER.splice(at >= 0 ? at + 1 : 0, 0, 'studio');
  }
});
