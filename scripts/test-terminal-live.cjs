/* Terminal LIVE desk: candle maths, trade merging, alerts, the feed's connection rules and how the desk registers.
 * The socket and fetch are stand-ins that speak the documented message format; no network is used. */
'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), L = require('../assets/js/terminal/live-feed.js');
const c = (t, o, h, l, cl, v, n = 1) => ({t, o, h, l, c: cl, v, n});
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test('VWAP weights each minute by its volume and only counts the window', () => {
  const rows = [c(0, 1, 1, 1, 1, 1000), c(100, 10, 10, 10, 10, 1, 2), c(200, 20, 20, 20, 20, 3, 4)], w = L.windowStats(rows, 100);
  near(w.vwap, 17.5); near(w.volume, 4); near(w.value, 70); assert.equal(w.trades, 6); near(w.avg, 4 / 6); near(w.sd, Math.sqrt((56.25 + 3 * 6.25) / 4));
  assert.equal(L.windowStats(rows, 999), null);
});
test('volume at price keeps every dollar and finds the busiest price', () => {
  const p = L.profile([c(0, 9, 10, 10, 10, 5), c(1, 21, 20, 20, 20, 50), c(2, 14, 15, 15, 15, 2)], 10), sum = p.bins.reduce((s, b) => s + b.up + b.down, 0);
  near(sum, 50 + 1000 + 30); assert.equal(p.busiest, 9); near(p.bins[9].down, 1000); assert.equal(L.profile([c(0, 1, 1, 1, 1, 1)]), null);
});
test('candles group into longer ones', () => { const [g, h] = L.group([c(0, 1, 5, 1, 2, 1), c(60, 2, 9, 2, 8, 2), c(300, 8, 8, 7, 7, 1)], 300); assert.deepEqual([g.o, g.h, g.l, g.c, g.v, g.n, h.t], [1, 9, 1, 8, 3, 2, 300]); });
test('the pieces of one order count as one trade, and broken rows are dropped', () => {
  const x = (px, sz, hash, side = 'B') => ({coin: 'BTC', px, sz, hash, side, time: 5}), r = L.mergeFills([x('10', '1', 'a'), x('11', '2', 'a'), x('11', '1', 'b'), x('0', '1', 'c'), x('1', 'x', 'd'), x('9', '1', 'e', '?')]);
  assert.deepEqual(r.map(t => [t.value, t.size, t.price, t.fills]), [[32, 3, 11, 2], [11, 1, 11, 1]]);
});
test('alerts: large trades, fast moves, and no repeats', () => {
  let now = 0; const a = L.createAlerts({now: () => now, minValue: 1000}), m = {id: 'X', name: 'X', tab: 'stocks'};
  assert.equal(a.trade(m, {value: 999}), null); assert.equal(a.trade(m, {value: 1000, buy: true}).kind, 'trade');
  assert.equal(a.price(m, 100), null); now = 10000; const hit = a.price(m, 101); assert.equal(hit.kind, 'move'); near(hit.move, 1); assert.equal(hit.seconds, 10);
  now = 20000; assert.equal(a.price(m, 103), null, 'quiet for 90 seconds'); now = 400000; assert.equal(a.price(m, 120), null, 'an old price is not a sudden move');
});
test('prices keep the five significant figures the exchange uses, and names resolve', () => {
  assert.deepEqual([46953, 7360, 139.1, 97.805, 1.068, .77264, .04917].map(L.digits), [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(L.find('oil').id, 'WTI'); assert.equal(L.find(' tesla ').id, 'TSLA'); assert.equal(L.find('nope'), null); assert.equal(new Set(L.MARKETS.map(m => m.id)).size, L.MARKETS.length);
});

const tick = () => new Promise(r => setImmediate(r));
async function feed(universe) {
  const socks = []; class Socket { constructor() { this.readyState = 0; this.sent = []; socks.push(this); } send(m) { this.sent.push(JSON.parse(m)); } close() { this.readyState = 3; } }
  const fetcher = async (u, o) => { const b = JSON.parse(o.body); return {ok: true, json: async () => b.type === 'metaAndAssetCtxs' ? universe[b.dex || 'main'] : [{t: Date.now() - 60000, o: '1', h: '2', l: '1', c: '2', v: '3', n: 1}]}; };
  const f = L.createFeed({Socket, fetcher}); f.start(); for (let i = 0; i < 12; i++) await tick(); const s = socks[0]; s.readyState = 1; s.onopen(); return {f, s, socks, msg: (channel, data) => s.onmessage({data: JSON.stringify({channel, data})})};
}
const names = (...n) => [{universe: n.map(name => ({name, ...(name === 'xyz:AAPL' ? {isDelisted: true} : {})}))}, n.map(() => ({markPx: '100', midPx: '100', prevDayPx: '80', dayNtlVlm: '5'}))];
test('the feed only asks for contracts that exist, and separates history from live trades', async () => {
  const {f, s, msg} = await feed({main: names('BTC'), xyz: names('xyz:NVDA', 'xyz:AAPL', 'xyz:BRENT')});
  try {
    assert.deepEqual(f.list().map(m => m.id), ['NVDA', 'BRENT', 'BTC'], 'delisted and missing markets are left out; the second contract name is tried');
    near(f.quotes.NVDA.pct, 25); assert.ok(s.sent.some(m => m.subscription?.type === 'l2Book' && m.subscription.coin === 'xyz:NVDA'));
    const t = (px, hash) => [{coin: 'xyz:NVDA', px: String(px), sz: '1000', side: 'B', hash, time: Date.now()}];
    msg('trades', t(101, 'old')); assert.equal(f.top.length, 0); assert.equal(f.alertLog.length, 0); assert.equal(f.tape.length, 1);
    msg('trades', t(102, 'new')); assert.equal(f.top.length, 1); assert.ok(f.alertLog.some(a => a.kind === 'trade')); assert.equal(f.quotes.NVDA.last, 102); assert.equal(f.status, 'live');
    msg('l2Book', {coin: 'xyz:NVDA', time: 1, levels: [[{px: '102', sz: '1'}], [{px: '101', sz: '1'}]]}); assert.equal(f.book, null, 'a crossed book is ignored');
    msg('l2Book', {coin: 'xyz:NVDA', time: 1, levels: [[{px: '101', sz: '1'}], [{px: '102', sz: '1'}]]}); assert.equal(f.quotes.NVDA.bid, 101);
    f.select('BTC'); assert.ok(s.sent.some(m => m.method === 'unsubscribe' && m.subscription.coin === 'xyz:NVDA' && m.subscription.type === 'l2Book')); assert.equal(f.book, null); s.onmessage({data: 'not json'});
  } finally { f.stop(); } assert.equal(f.status, 'idle');
});
test('without the market list the feed still streams the usual contracts', async () => {
  const {f, s, msg} = await feed({main: null, xyz: null});
  try { assert.ok(s.sent.some(m => m.subscription?.coin === 'xyz:NVDA' && m.subscription.type === 'trades')); msg('activeAssetCtx', {coin: 'xyz:NVDA', ctx: {markPx: '139.1', prevDayPx: '135'}}); assert.equal(f.quotes.NVDA.last, 139.1); } finally { f.stop(); }
});
test('terminal.html loads the desk before app.js, with its styles', () => {
  const h = fs.readFileSync(path.join(root, 'terminal.html'), 'utf8'), at = n => h.indexOf('/assets/js/terminal/' + n + '.js');
  assert.ok(at('live-feed') > at('studio-tv') && at('live-desk') > at('live-feed') && at('app') > at('live-desk')); assert.ok(h.includes('/assets/css/terminal-live.css'));
});
test('the desk says the prices are not official exchange prices', () => assert.match(fs.readFileSync(path.join(root, 'assets/js/terminal/live-desk.js'), 'utf8'), /not the official exchange price/));
test('no timer runs while the desk is closed', () => {
  const s = fs.readFileSync(path.join(root, 'assets/js/terminal/live-desk.js'), 'utf8'); assert.deepEqual(s.match(/setInterval\([a-z]+/g), ['setInterval(loop', 'setInterval(second']); assert.ok(s.includes('clearInterval(painter)') && s.includes('clearInterval(seconds)'));
});
