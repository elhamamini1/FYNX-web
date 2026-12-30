/* Deterministic accounting and feed isolation checks. No live orders or external reads. */
const test = require('node:test');
const assert = require('node:assert/strict');
global.window = {FynxTerminalPlugins: []};
require('../assets/js/terminal/practice.js');
const pages = {}, T = {ProDesk: {}, PAGE_NAMES: []};
const node = (tag, cls, text) => ({
  tag, cls, text, children: [], classList: {add() {}}, setAttribute() {},
  append(...parts) { this.children.push(...parts); }
});
T.el = node;
T.btn = (text, cls, click) => ({...node('button', cls, text), click});
const PG = {add: (name, title, render) => { pages[name] = render; }};
window.FynxTerminalPlugins[0](T, PG);
const P = T.Practice;
const near = (got, expected) => assert.ok(Math.abs(got - expected) < 1e-8, got + ' should equal ' + expected);
const q = (price, t = 60000) => ({price, t});
test('both Terminal commands register exactly once', () => {
  assert.deepEqual(Object.keys(pages), ['paper', 'replay']);
  assert.deepEqual(T.PAGE_NAMES, ['PAPER', 'REPLAY']);
});
test('strict quote freshness and candle validation', () => {
  assert.ok(P.fresh(q(500), 89999));
  for (const row of [q(500, 59999), q(500, 99000), q(0, 89000), q(NaN, 89000), null]) assert.equal(P.fresh(row, 90000), false);
  const a = [60, 98, 101, 100, 99, 420], b = [120, 97, 100, 98, 100, 100];
  assert.deepEqual(P.candles([b, a, b, [180, 99, 120, 121, 104, 100], [240, 89, 120, 94, 97, -100],
    [250, 99, 120, 103, 104, 100], [300, 90, 100, 95, 96, 90], null], 60, 60000, 300000), [
    {t: 60000, l: 98, h: 101, o: 100, c: 99, v: 420}, {t: 120000, l: 97, h: 100, o: 98, c: 100, v: 100}
  ]);
});
test('100% sizing reserves fees, reject unsafe inputs and keep cash unchanged', () => {
  const b = P.book(10000), max = P.maxMargin(b, 20);
  for (const args of [[max + .01, 20], [100, Infinity], [-1, 1], [NaN, 5], [100, 1, -1], [100, 1, 0, 100], [100, 0]]) {
    assert.equal(P.enter(b, 'BTC', 1, q(100), ...args), false);
  }
  assert.equal(b.free, b.seed);
  assert.ok(P.enter(b, 'BTC', 1, q(100), max, 20));
  assert.ok(b.free >= 0 && b.free < .011);
  near(P.summary(b, {BTC: q(100)}).equity, b.seed - 2 * max * 20 * .0005);
});
test('independent symbols, limit triggers, fee attribution and idempotent exit', () => {
  const b = P.book(10000);
  P.enter(b, 'BTC', 1, q(100), 1000, 3, 5, 10);
  P.enter(b, 'ETH', -1, q(200), 1000, 2, 1, 10);
  const btc = b.open[0];
  P.mark(b, 'BTC', q(111, 59000)); // older than entry
  assert.equal(b.open.length, 2);
  P.mark(b, 'BTC', q(111));
  assert.equal(b.open.length, 1);
  P.exit(b, btc, q(120), 'Manual');
  assert.equal(b.history.length, 1);
  assert.equal(b.history[0].why, 'Target');
  const gain = 11 * 30 - (3000 + 3330) * .0005;
  near(b.history[0].pnl, gain);
  P.mark(b, 'ETH', q(203));
  const loss = -3 * 10 - (2000 + 2030) * .0005;
  assert.equal(b.history[0].why, 'Stop');
  near(b.history[0].pnl, loss);
  near(b.free, b.seed + gain + loss);
  near(P.summary(b, {}).winRate, 50);
});
test('liquidation caps losses at isolated margin and entry fee for both sides', () => {
  for (const dir of [-1, 1]) for (const lev of [2, 5, 100]) {
    const b = P.book(10000);
    P.enter(b, 'ETH', dir, q(100), 1000, lev);
    const threshold = b.open[0].liq;
    near(1000 + dir * (threshold - 100) * lev * 10 - threshold * lev * 10 * .0005, 0);
    P.mark(b, 'ETH', q(dir === 1 ? 1 : 900));
    assert.equal(b.history[0].why, 'Liquidation');
    near(b.free, 9000 - 1000 * lev * .0005);
  }
});
test('only revealed candles contribute to display, marks and liquidation', () => {
  const r = {book: P.book(10000), step: 60, index: 0, bars: [
    {t: 0, c: 100, h: 130, l: 10}, {t: 60000, c: 101, h: 103, l: 99},
    {t: 120000, c: 110, h: 120, l: 50}, {t: 180000, c: 112, h: 114, l: 110}
  ]};
  P.enter(r.book, 'BTC', 1, P.replayMark(r), 2000, 5);
  assert.deepEqual(P.visible(r), r.bars.slice(0, 1));
  P.advance(r);
  assert.equal(r.book.history.length, 0);
  assert.deepEqual(P.replayMark(r), q(101, 120000));
  assert.equal(P.visible(r).at(-1).h, 103);
  P.advance(r);
  assert.equal(r.book.history[0].why, 'Liquidation');
  assert.equal(r.book.history[0].end, 180000);
  P.enter(r.book, 'BTC', 1, P.replayMark(r), 1000, 1);
  P.advance(r); P.advance(r);
  assert.equal(r.index, 3);
  assert.equal(r.book.history[0].why, 'End of replay');
  assert.equal(r.book.history[0].price, 112);
  assert.equal(r.book.open.length, 0);
});
test('historical requests are read-only and reject gaps near an event', async () => {
  const anchor = Date.UTC(2024, 0, 10, 16), step = 900;
  const raw = Array.from({length: 72}, (_, i) => [anchor / 1000 + (i - 64) * step, 98, 101, 100, 99, 10]);
  T.getJSON = async url => {
    assert.ok(url.startsWith('https://api.exchange.coinbase.com/products/BTC-USD/candles?'));
    return raw;
  };
  const bars = await P.series('BTC', step, anchor);
  assert.equal(bars[63].t + step * 1000, anchor);
  raw.splice(67, 1);
  await assert.rejects(P.series('BTC', step, anchor), /Incomplete/);
});
test('mystery challenge scores only after the forecast window has been revealed', () => {
  const r = {guess: {dir: -1, price: 100, index: 21}, index: 20, bars: []};
  assert.deepEqual(P.prediction(r), {dir: -1, pending: 1});
  r.index = 21; r.bars[21] = {c: 90};
  assert.equal(P.prediction(r).result, 'Correct');
  r.index = 22; r.bars[22] = {c: 110};
  near(P.prediction(r).change, -10);
});
test('a decimal target fires on an exact quote and malformed requests never reach a provider', async () => {
  const b = P.book(10000);
  P.enter(b, 'BTC', 1, q(100), 100, 1, 0, 10);
  P.mark(b, 'BTC', q(110));
  assert.equal(b.history[0].why, 'Target');
  T.getJSON = () => assert.fail('unexpected network call');
  await assert.rejects(P.series('BAD', 900), /Unsupported/);
  await assert.rejects(P.series('BTC', 13), /Unsupported/);
  await assert.rejects(P.series('ETH', 900, NaN), /Unsupported/);
});

test('unsupported requested pairs require an explicit choice before any quote or trade', () => {
  const requested = [];
  T.ProDesk.page = host => host;
  T.getJSON = () => assert.fail('unsupported pair started a network request');
  PG.replaceTopArg = coin => requested.push(coin);
  for (const name of ['paper', 'replay']) {
    const host = node('div');
    pages[name](host, 'BNB-USD', () => true);
    const [, note, choices] = host.children[0].children;
    assert.match(note.text, /BNB-USD is outside/);
    assert.equal(choices.children.length, 12);
    assert.ok(choices.children.every(x => x.text.endsWith('/USD')));
    choices.children.find(x => x.text === 'ETH/USD').click();
  }
  assert.deepEqual(requested, ['ETH', 'ETH']);
});
