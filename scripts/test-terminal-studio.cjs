/* Terminal Studio: FYNX TV, multi-chart, tiles, breadth, seasonality, clocks, positioning grid, watchlists, notes.
 * Checks: terminal.html loads the plugins in order before app.js (so the packaged release includes them); every panel
 * and page registers; the STUDIO desk only uses registered panels and fills its grid; user data is saved under
 * fx-term-* keys (synced to the FYNX account) and survives a reload; watchlist and notes flows work; the TV player
 * builds the right embed and keeps one iframe; seasonality, breadth and exchange-hour maths are correct. */
'use strict';
const {test, after} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const root = path.join(__dirname, '..'), dir = path.join(root, 'assets/js/terminal');
const FILES = ['studio-core', 'studio-markets', 'studio-mine', 'studio-tv', 'studio-watch'];
const windows = []; // the plugins start clocks and refresh timers: close every window so the run ends
after(() => windows.forEach(w => w.close()));

function boot({storage = {}, json = null} = {}) {
  const dom = new JSDOM('<!doctype html><html><body class="fx-terminal"><main id="fx-main"></main><aside id="fx-inspect" hidden><h2 id="fx-inspect-title"></h2><div id="fx-inspect-body"></div></aside></body></html>',
    {url: 'https://www.fynxfinanceworld.com/terminal', runScripts: 'outside-only', pretendToBeVisual: true});
  const w = dom.window, doc = w.document; windows.push(w);
  for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, v);
  w.matchMedia = () => ({matches: false, addEventListener() {}});
  w.structuredClone ||= v => JSON.parse(JSON.stringify(v));
  const el = (tag, cls, text) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text !== undefined && text !== null) n.textContent = String(text); return n; };
  const btn = (text, cls, on, label) => { const b = el('button', cls, text); b.type = 'button'; if (label) b.setAttribute('aria-label', label); if (on) b.addEventListener('click', on); return b; };
  const svg = (tag, attrs = {}) => { const n = doc.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); return n; };
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const quotes = {'^GSPC': {price: 7301.33, changePercent: 1.46, previousClose: 7196.6}, NVDA: {price: 141.22, changePercent: 2.5}, AAPL: {price: 337.76, changePercent: 2.75}};
  const opened = [], renders = [];
  const T = {
    S: {briefing: [], calendar: {events: []}, deskKey: 'studio'}, el, btn, svg, finite,
    signed: (v, d = 2, u = '') => finite(v) ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}${u}` : '—',
    tone: v => !finite(v) ? 'fx-flat' : v > 0 ? 'fx-up' : v < 0 ? 'fx-down' : 'fx-flat',
    fmt: (v, d) => finite(v) ? v.toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d}) : '—',
    ago: () => 'now', store: {get: k => w.localStorage.getItem('fx-term-' + k), set: (k, v) => w.localStorage.setItem('fx-term-' + k, v)},
    panel: id => { const b = doc.getElementById('b-' + id); if (!b) return el('div'); b.replaceChildren(); return b; },
    setText: (id, t) => { const n = doc.getElementById(id); if (n) n.textContent = t; },
    tabs: () => {}, rowButton: (cls, on, label) => btn('', 'fx-row ' + (cls || ''), on, label), link: (t, href, cls) => { const a = el('a', cls, t); a.href = href; return a; },
    inspect: (title, build) => { doc.getElementById('fx-inspect-title').textContent = title; const b = doc.getElementById('fx-inspect-body'); b.replaceChildren(); build(b); doc.getElementById('fx-inspect').hidden = false; },
    kv: (host, rows) => rows.forEach(([k, v]) => v && host.append(el('p', '', `${k}: ${v}`))),
    quoteFor: s => quotes[s] || null, nameOf: s => ({'^GSPC': 'S&P 500', NVDA: 'NVIDIA', AAPL: 'Apple'})[s] || s, shortOf: s => s === '^GSPC' ? 'SPX' : s.replace(/^\^|=X$|-USD$/g, ''), digitsOf: () => 2,
    heatColor: (v, a) => v >= 0 ? `rgba(46,160,90,${a})` : `rgba(214,69,58,${a})`, report() {}, getJSON: json || (async () => { throw new Error('offline'); }), fnMarket: async () => { throw new Error('offline'); }, symHistory: async () => null,
    openPage: (n, a) => opened.push([n, a]), openFinder: ({onPick}) => onPick({symbol: 'AMD'}), setSymbol() {}, resolve: s => s.toUpperCase(),
    R: (...k) => { renders.push(...k); for (const x of k) if (doc.getElementById('b-' + x)) T.RENDER[x]?.(); }, MKQ: () => ({}), periodReturn: () => null,
    PANELS: {top: ['TOP', 'Latest headlines', 'news']}, PANEL_DESC: {}, LINK_LABEL: {}, RENDER: {top() {}}, TABBED: new Set(), EXTRA_GROUPS: [], PAGE_NAMES: [],
    DESK_DEFS: {all: {label: 'ALL', slots: ['top'], focus: 'SPY', news: 'all'}}, DESK_ORDER: ['all', 'dash', 'stocks'],
    EXCHANGES: [['NYSE', 'New York Stock Exchange', 'America/New_York', 9.5, 16, '^GSPC'], ['LSE', 'London', 'Europe/London', 8, 16.5, '^FTSE'], ['HKEX', 'Hong Kong', 'Asia/Hong_Kong', 9.5, 16, '^HSI']],
    MarketStatus: {session: date => { const d = new Date(date + 'T12:00:00Z').getUTCDay(); return d === 0 || d === 6 || date.endsWith('-12-25') ? null : {open: 570, close: 960}; }, nyse: () => ({closed: new Map([['2026-12-25', 'Christmas Day']]), early: new Set()})}
  };
  const pages = {};
  const PG = {add: (n, l, r) => { pages[n] = r; }, setHead() {}, section: t => { const s = el('section'); if (t) s.append(el('h2', '', t)); return s; }, cards: rows => el('div', 'cards', rows.map(r => r.join('|')).join(' ')),
    grid: () => el('div'), pageTabs: () => el('div'), sourceNote: t => el('p', 'note', t), rerender() {}, isOpen: () => false, replaceTopArg() {}, chips: () => el('div')};
  w.FynxTerminalPlugins = [];
  for (const f of FILES) w.eval(fs.readFileSync(path.join(dir, f + '.js'), 'utf8'));
  for (const plug of w.FynxTerminalPlugins) plug(T, PG);
  const mount = id => { const s = el('section'); s.id = 'tp-' + id; const b = el('div'); b.id = 'b-' + id; s.append(b); doc.getElementById('fx-main').append(s); return b; };
  return {dom, w, doc, T, PG, pages, opened, renders, mount, X: T.Studio};
}

test('terminal.html loads the Studio plugins before app.js and after the feeds they share', () => {
  const html = fs.readFileSync(path.join(root, 'terminal.html'), 'utf8'), at = f => html.indexOf('/assets/js/terminal/' + f + '.js');
  const idx = FILES.map(at);
  assert.ok(idx.every(i => i > 0), 'every Studio plugin is linked');
  assert.deepEqual([...idx].sort((a, b) => a - b), idx, 'core → markets → mine → tv → watch');
  assert.ok(at('prime') < idx[0] && at('markets-dash') < idx[0] && at('scanner') < idx[0], 'after the COT, equities and scanner plugins');
  assert.ok(idx.at(-1) < at('app'), 'before app.js, which consumes the plugins');
  assert.ok(FILES.every(f => new RegExp(`<script src="/assets/js/terminal/${f}\\.js\\?v=[^"]+" defer></script>`).test(html)), 'classic scripts (packaged into the member release)');
  assert.ok(html.includes('/assets/css/terminal-studio.css'), 'stylesheet linked');
});

test('every Studio panel and page registers, and the STUDIO desk uses only real panels', () => {
  const {T, pages} = boot();
  for (const k of ['tv', 'mchart', 'tiles', 'brd', 'seas', 'wclk', 'cotg', 'mywl', 'notes', 'watch']) {
    assert.ok(Array.isArray(T.PANELS[k]) && typeof T.RENDER[k] === 'function' && T.PANEL_DESC[k], `panel ${k}`);
    const page = T.PANELS[k][2]; if (page) assert.equal(typeof pages[page], 'function', `${k} links to a registered page (${page})`);
  }
  for (const p of ['tv', 'charts', 'breadth', 'seas', 'cotgrid', 'mywl', 'notes', 'watch']) assert.equal(typeof pages[p], 'function', `page ${p}`);
  for (const c of ['TV', 'CHARTS', 'BREADTH', 'SEAS', 'FXCOT', 'MYWL', 'NOTES', 'WATCH']) assert.ok(T.PAGE_NAMES.includes(c), `command ${c}`);
  const d = T.DESK_DEFS.studio;
  assert.ok(d && d.label === 'STUDIO');
  assert.equal(T.DESK_ORDER[1], 'studio', 'STUDIO sits right after ALL');
  assert.ok(d.slots.every(s => T.PANELS[s]), 'every default slot is a registered panel');
  const areas = new Set(d.grid.areas.join(' ').split(/\s+/));
  assert.equal(areas.size, d.slots.length, 'the grid has one area per slot');
  const group = T.EXTRA_GROUPS.find(g => g[0].startsWith('Studio'));
  assert.deepEqual([...group[1]].sort(), ['brd', 'cotg', 'mchart', 'mywl', 'notes', 'seas', 'tiles', 'tv', 'watch', 'wclk'], 'all appear in the Add-a-panel picker');
});

test('watchlist: renders, adds a market, saves target and note under fx-term-mywl, survives a reload', () => {
  const s = boot(), host = s.mount('mywl');
  s.T.RENDER.mywl();
  assert.equal(host.querySelectorAll('.st-wl-wrap').length, 8, 'default list has 8 markets');
  [...host.querySelectorAll('.st-foot button')].find(b => /Add market/.test(b.textContent)).click();
  let saved = JSON.parse(s.w.localStorage.getItem('fx-term-mywl'));
  assert.equal(saved.lists[0].items.at(-1).s, 'AMD', 'picked market added');
  assert.equal(host.querySelectorAll('.st-wl-wrap').length, 9);
  host.querySelector('.st-wl-ed').click();
  const body = s.doc.getElementById('fx-inspect-body');
  body.querySelector('input[type=number]').value = '7500'; body.querySelector('textarea').value = 'Breakout level';
  body.querySelector('form').dispatchEvent(new s.w.Event('submit', {cancelable: true}));
  saved = JSON.parse(s.w.localStorage.getItem('fx-term-mywl'));
  assert.deepEqual({t: saved.lists[0].items[0].t, n: saved.lists[0].items[0].n}, {t: 7500, n: 'Breakout level'});
  // A second session (another device after account sync) sees the same list.
  const again = boot({storage: {'fx-term-mywl': s.w.localStorage.getItem('fx-term-mywl')}}), h2 = again.mount('mywl');
  again.T.RENDER.mywl();
  assert.equal(h2.querySelectorAll('.st-wl-wrap').length, 9);
  assert.ok(h2.querySelector('.st-wl-note'), 'the note marker shows');
});

test('watchlist rejects junk from storage and caps lists', () => {
  const junk = {lists: [{name: 'x'.repeat(80), items: [{s: 'AAPL'}, {s: '<img src=x>'}, {s: 'NVDA', t: -5, n: 'y'.repeat(500)}, ...Array.from({length: 60}, (_, i) => ({s: 'S' + i}))]}], cur: 9, sort: 'bogus'};
  const s = boot({storage: {'fx-term-mywl': JSON.stringify(junk)}}), host = s.mount('mywl');
  s.T.RENDER.mywl();
  const rows = host.querySelectorAll('.st-wl-wrap');
  assert.equal(rows.length, 40, 'invalid symbols dropped and the list capped at 40');
  assert.ok(![...host.querySelectorAll('b')].some(b => b.textContent.includes('<')), 'no markup from storage');
});

test('notes: Enter saves with the market tag in FOCUS mode, delete offers undo, everything under fx-term-notes', () => {
  const s = boot(); s.T.S.sym = {symbol: 'NVDA'};
  const host = s.mount('notes'); s.T.RENDER.notes();
  const ta = host.querySelector('.st-compose textarea'); ta.value = 'Waiting for 140 retest';
  ta.dispatchEvent(new s.w.KeyboardEvent('keydown', {key: 'Enter', bubbles: true, cancelable: true}));
  let saved = JSON.parse(s.w.localStorage.getItem('fx-term-notes'));
  assert.equal(saved.items.length, 1); assert.equal(saved.items[0].x, 'Waiting for 140 retest'); assert.equal(saved.items[0].s, 'NVDA');
  assert.equal(host.querySelectorAll('.st-note').length, 1);
  [...host.querySelectorAll('.st-note-a')].find(b => b.textContent === '✕').click();
  assert.equal(JSON.parse(s.w.localStorage.getItem('fx-term-notes')).items.length, 0);
  const undo = [...host.querySelectorAll('.st-foot button')].find(b => b.textContent === 'Undo'); assert.ok(undo, 'undo offered'); undo.click();
  saved = JSON.parse(s.w.localStorage.getItem('fx-term-notes'));
  assert.equal(saved.items.length, 1, 'restored');
  // Over the account sync budget: the typed note stays on screen and nothing is written.
  const big = {items: Array.from({length: 40}, (_, i) => ({id: 'n' + i, t: i + 1, x: 'z'.repeat(480)}))};
  const full = boot({storage: {'fx-term-notes': JSON.stringify(big)}}), h = full.mount('notes'); full.T.RENDER.notes();
  const t2 = h.querySelector('.st-compose textarea'); t2.value = 'one more';
  t2.form.dispatchEvent(new full.w.Event('submit', {cancelable: true}));
  assert.equal(JSON.parse(full.w.localStorage.getItem('fx-term-notes')).items.length, 40);
  assert.equal(h.querySelector('.st-compose textarea').value, 'one more');
  assert.match(h.querySelector('.st-msg').textContent, /full/);
});

test('FYNX TV: one player, a live-channel embed muted by default, stop clears it and the state is saved', () => {
  const s = boot(), tv = s.X.TV;
  tv.play('cnbc-tv');
  let frames = s.doc.querySelectorAll('#stv-player iframe');
  assert.equal(frames.length, 1);
  const src = new URL(frames[0].src);
  assert.match(src.href, /^https:\/\/www\.youtube\.com\/embed\/live_stream\?channel=UCrp_UI8XtuYfpiqluWLD7Lw/, 'no confirmed stream: the channel’s live URL');
  assert.equal(src.searchParams.get('mute'), '1'); assert.equal(src.searchParams.get('enablejsapi'), '1');
  tv.play('bloomberg-tv', {vid: 'AbCdEfGhIj1', title: 'Show', kind: 'video'});
  frames = s.doc.querySelectorAll('#stv-player iframe');
  assert.equal(frames.length, 1, 'switching replaces the stream, never adds a second player');
  assert.match(frames[0].src, /youtube-nocookie\.com\/embed\/AbCdEfGhIj1/);
  assert.equal(tv.playing.channel, 'bloomberg-tv');
  assert.equal(JSON.parse(s.w.localStorage.getItem('fx-term-tv')).on, true);
  tv.stop();
  assert.equal(s.doc.querySelectorAll('#stv-player iframe').length, 0);
  assert.equal(tv.playing, null);
  assert.equal(JSON.parse(s.w.localStorage.getItem('fx-term-tv')).on, false);
  assert.deepEqual([...tv.channels].map(c => [c.id, c.channel]).sort(), require('../fn/feed.js').LIVE_CHANNELS.map(c => [c.id, c.channel]).sort(), 'the player and the feed know the same channels');
});

test('seasonality: month-end closes become monthly returns from daily or monthly rows', () => {
  const {X} = boot();
  const rows = [{date: '2025-11-28', close: 100}, {date: '2025-12-15', close: 104}, {date: '2025-12-31', close: 110}, {date: '2026-01-30', close: 99}, {date: '2026-02-03', close: 101}];
  const m = X.monthly(rows);
  assert.ok(Math.abs(m.table['2025'][11] - 10) < 1e-9, 'Dec: 100 → 110 = +10%');
  assert.ok(Math.abs(m.table['2026'][0] + 10) < 1e-9, 'Jan: 110 → 99 = −10%');
  assert.equal(m.lastKey, '2026-02');
});

test('exchange clocks: open, weekend and holiday states with countdowns', () => {
  const {X, T, w} = boot(); // the plugins run inside the window, so its clock is the one to set
  const nyse = T.EXCHANGES[0], real = w.Date.now;
  try {
    w.Date.now = () => Date.parse('2026-12-22T15:00:00Z'); // Tue 10:00 New York
    let st = X.exState(nyse); assert.equal(st.state, 'open'); assert.match(st.text, /Closes in 6h 0m/);
    w.Date.now = () => Date.parse('2026-12-26T15:00:00Z'); // Saturday
    st = X.exState(nyse); assert.equal(st.state, 'closed'); assert.match(st.text, /Opens in 2d|Opens in \d+h/);
    w.Date.now = () => Date.parse('2026-12-25T15:00:00Z'); // Christmas
    st = X.exState(nyse); assert.equal(st.label, 'HOLIDAY'); assert.match(st.text, /Christmas Day/);
    w.Date.now = () => Date.parse('2026-12-22T04:30:00Z'); // 12:30 Hong Kong: lunch break
    st = X.exState(T.EXCHANGES[2]); assert.equal(st.state, 'lunch');
  } finally { w.Date.now = real; }
});

test('breadth: advancers, decliners, 20-day average and highs/lows from the members snapshot', async () => {
  const s = boot();
  const d20 = Array.from({length: 23}, (_, i) => 100 + i);
  s.T.Equities = {load: async () => ({generatedAt: 'x', indices: {sp500: ['A', 'B', 'C'], ndx: ['A'], dow: ['B']}, info: {A: {sec: 'Tech'}, B: {sec: 'Tech'}, C: {sec: 'Energy'}},
    closes: {A: {p: 123, c: 1, t: '2026-12-18', d: d20, w: Array.from({length: 52}, () => 90)}, B: {p: 90, c: -2, t: '2026-12-18', d: d20, w: Array.from({length: 52}, () => 95)}, C: {p: 110, c: 0, t: '2026-12-18', d: d20, w: []}}})};
  s.T.loadScanner = async () => ({stocks: {fields: ['symbol', 'price', 'changePct'], rows: [['A', 123, 1], ['B', 90, -2], ['Z', 5, 3]]}});
  const d = await s.X.breadthData();
  assert.deepEqual([d.sp.adv, d.sp.dec, d.sp.unch], [1, 1, 1]);
  assert.deepEqual([d.all.n, d.all.adv, d.all.dec], [3, 2, 1], 'all US stocks from the screener');
  assert.equal(d.sp.above20, 1, 'only A (123) sits above its 20-day average (112.5); C (110) is below');
  assert.equal(d.sp.hi4, 1); assert.equal(d.sp.lo4, 1); assert.equal(d.sp.hi52, 1); assert.equal(d.sp.lo52, 1);
  assert.deepEqual(Array.from(d.sectors, x => x.name).sort(), ['Energy', 'Tech']);
});

test('the save chip tells guests their data stays on this device and signed-in users it reaches the account', () => {
  const s = boot();
  assert.match(s.X.saveChip().textContent, /this device/);
  s.w.FynxSavedSettings = {state: {signedIn: true, status: 'synced'}};
  assert.match(s.X.saveChip().textContent, /Saved to your FYNX account/);
  s.w.FynxSavedSettings = {state: {signedIn: true, status: 'pending'}};
  assert.match(s.X.saveChip().textContent, /will retry/);
});

/* --- FYNX TV player feedback, search and topics ---------------------------------------------------------------------- */
const vid = (n, title, source = 'cnbc-tv', hours = 1, more = {}) => ({id: 'vid' + String(n).padStart(8, '0'), title, source, show: source, publisher: {'cnbc-tv': 'CNBC', reuters: 'Reuters', 'schwab-network': 'Schwab Network'}[source] || source, publishedAt: new Date(Date.now() - hours * 3600000).toISOString(), ...more});
const LIB = [vid(1, 'Nvidia slides after export rules', 'cnbc-tv', 1), vid(2, 'Where NVDA stands now', 'schwab-network', 3), vid(3, 'Bitcoin steadies near 47,000', 'reuters', 5), vid(4, 'Fed is one and done, says strategist', 'cnbc-tv', 8), vid(5, 'Ancient mosaic unearthed in Greece', 'reuters', 2), vid(6, 'Mad Money 12/22/26 | Audio Only', 'cnbc-tv', 1)];
const feedOf = ({live = [], sources = [], watch = null, calls = []} = {}) => async url => {
  calls.push(url);
  if (/kind=live/.test(url)) return {kind: 'live', items: live, broadcasts: [], sources, fetchedAt: new Date().toISOString()};
  if (/kind=library/.test(url)) return {kind: 'library', items: LIB};
  if (/kind=watch/.test(url)) { if (!watch) throw new Error('HTTP 502'); return {kind: 'watch', items: watch}; }
  throw new Error('offline');
};
// What YouTube's player posts to the page.
const say = (s, data) => { const f = s.doc.querySelector('#stv-player iframe'); s.w.dispatchEvent(new s.w.MessageEvent('message', {data: JSON.stringify(data), origin: 'https://www.youtube.com', source: f.contentWindow})); };
const onScreen = s => s.doc.querySelector('#stv-player iframe')?.src || '';

test('FYNX TV: an ended video hands over to the next, a blocked one is skipped, and other pages cannot pretend to be the player', async () => {
  const s = boot({json: feedOf()}), tv = s.X.TV; await tv.loadMedia();
  assert.ok(!tv.library().some(v => /audio only/i.test(v.title)), 'audio-only uploads stay out');
  tv.playQueue(LIB.slice(0, 3), {label: 'Test'});
  assert.match(onScreen(s), /vid00000001/);
  s.w.dispatchEvent(new s.w.MessageEvent('message', {data: '{"event":"onError","info":150}', origin: 'https://evil.example', source: s.doc.querySelector('#stv-player iframe').contentWindow}));
  assert.match(onScreen(s), /vid00000001/, 'a message from another origin is ignored');
  say(s, {event: 'onStateChange', info: 0}); assert.match(onScreen(s), /vid00000001/, 'ended before it ever played: ignored');
  say(s, {event: 'onStateChange', info: 1}); say(s, {event: 'onStateChange', info: 0});
  assert.match(onScreen(s), /vid00000002/);
  say(s, {event: 'onError', info: 150}); assert.match(onScreen(s), /vid00000003/);
  assert.equal(tv.current.ch.name, 'reuters', 'a publisher that is not a TV channel keeps its own name');
  assert.equal(s.doc.querySelectorAll('#stv-player iframe').length, 1);
  tv.options.auto = false; say(s, {event: 'onStateChange', info: 1}); say(s, {event: 'onStateChange', info: 0}); assert.match(onScreen(s), /vid00000003/, 'autoplay off');
});

test('FYNX TV: a channel with an unknown status tries its live stream, then falls back to its latest broadcast', async () => {
  const s = boot({json: feedOf({sources: [{id: 'cnbc-tv', status: 'unknown'}]})}), tv = s.X.TV; await tv.loadMedia();
  tv.play('cnbc-tv'); assert.match(onScreen(s), /live_stream\?channel=UCrp_UI8XtuYfpiqluWLD7Lw/);
  say(s, {event: 'onError', info: 150});
  assert.match(onScreen(s), /vid00000001/); assert.equal(tv.playing.kind, 'replay'); assert.equal(tv.status(tv.find('cnbc-tv')), 'offline');
  const t = boot({json: feedOf({sources: [{id: 'cnbc-tv', status: 'unknown'}]})}); await t.X.TV.loadMedia(); t.X.TV.play('cnbc-tv');
  say(t, {event: 'infoDelivery', info: {playerState: 1, videoData: {isLive: true, title: 'Squawk Box'}}});
  assert.equal(t.X.TV.playing.kind, 'live'); assert.equal(t.X.TV.current.p.title, 'Squawk Box'); assert.equal(t.X.TV.status(t.X.TV.find('cnbc-tv')), 'live');
});

test('Watch: search understands tickers and names, and adds live and archive results from the FYNX search', async () => {
  const live = vid(20, 'Nvidia earnings call LIVE', 'cnbc-tv', 0, {live: true, viewers: 1200}), old = vid(21, 'Nvidia CEO interview', 'bloomberg-tv', 24 * 40), calls = [];
  const s = boot({json: feedOf({watch: [live, old], calls})}), W = s.X.Watch; await s.X.TV.loadMedia();
  let r = W.results('NVDA'); assert.deepEqual(Array.from(r.recent, v => v.id), [LIB[0].id, LIB[1].id], 'NVDA also finds Nvidia');
  assert.equal(W.results('mosaic').recent.length, 1); assert.equal(W.results('zzzz').recent.length, 0);
  W.choose('NVDA'); await new Promise(f => setTimeout(f, 20));
  assert.ok(calls.some(u => /kind=watch&q=nvidia$/.test(u)), 'a ticker searches by company name');
  r = W.results('NVDA'); assert.equal(r.live[0].id, live.id); assert.equal(r.older[0].id, old.id);
  assert.deepEqual([...W.kept().find], ['NVDA'], 'recent search kept');
  assert.deepEqual([...W.markets('AMD Price Target Hike Raises Questions; CEO on AI and bitcoin')], ['AMD', 'BTC-USD'], 'names map to markets; CEO and AI are not tickers');
});

test('Watch: a topic plays its stream first, then its videos; follow, save and history persist under fx-term-watch', async () => {
  const live = vid(30, 'LIVE: Bitcoin breaks 50,000', 'cnbc-tv', 0, {live: true});
  const s = boot({json: feedOf({watch: [live]})}), W = s.X.Watch, TV = s.X.TV; await TV.loadMedia();
  W.playSubject('crypto'); assert.match(onScreen(s), /vid00000003/, 'the library answers at once');
  await new Promise(f => setTimeout(f, 20)); assert.equal(TV.queue.items[1].id, live.id, 'a stream found later is next');
  W.playSubject('crypto'); assert.match(onScreen(s), /vid00000030/); assert.equal(TV.playing.kind, 'live');
  TV.playQueue([LIB[3]]); let k = JSON.parse(s.w.localStorage.getItem('fx-term-watch')); assert.equal(k.hist[0].id, LIB[3].id);
  say(s, {event: 'infoDelivery', info: {playerState: 1, currentTime: 95, duration: 300}}); TV.stop();
  k = JSON.parse(s.w.localStorage.getItem('fx-term-watch')); assert.equal(k.hist[0].t, 95, 'resume point');
  const again = boot({storage: {'fx-term-watch': JSON.stringify({topics: ['fed', 'uranium', 'fed', 7], later: [{id: 'bad', title: 'x'}, LIB[0]], hist: 'junk'})}});
  assert.deepEqual([...again.X.Watch.kept().topics], ['fed', 'uranium', '7']); assert.equal(again.X.Watch.kept().later.length, 1); assert.equal(again.X.Watch.kept().hist.length, 0);
});

test('Watch: panel and page render, and a failed search still shows the library and says so', async () => {
  const s = boot({json: feedOf()}), host = s.mount('tv'); await s.X.TV.loadMedia(); s.T.RENDER.tv();
  assert.ok(host.querySelector('.stx-search input')); assert.ok(host.querySelectorAll('.stx-topic').length >= 18);
  const i = host.querySelector('.stx-search input'); i.value = 'nvidia'; i.form.dispatchEvent(new s.w.Event('submit', {cancelable: true, bubbles: true}));
  await new Promise(f => setTimeout(f, 80));
  assert.equal(host.querySelectorAll('.stx-row').length, 2); assert.match(host.querySelector('.stx-msg').textContent, /library/);
  host.querySelector('.stx-save').click(); await new Promise(f => setTimeout(f, 60)); assert.equal(s.X.Watch.kept().later.length, 1);
  const page = s.doc.createElement('div'); page.className = 'fx-page-body'; s.doc.body.append(page); s.pages.watch(page, 'fed', () => true);
  assert.match(page.textContent, /Fed & rates/); assert.ok(page.querySelector('.stx-main')); assert.ok(page.querySelectorAll('.stx-card').length >= 1);
});
