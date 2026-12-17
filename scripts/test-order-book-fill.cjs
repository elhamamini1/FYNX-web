// site-qa run 156: Stock Market Structure lesson box (assets/js/order-book-fill.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const B = require('../assets/js/order-book-fill.js');

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);

test('lesson example: 100 shares at $50.02, $4 round-trip spread', () => {
  const r = B.analyse(B.PRESETS.lesson);
  assert.equal(r.error, undefined);
  near(r.spread, 0.04); near(r.mid, 50);
  assert.equal(r.filled, 100); near(r.avg, 50.02);
  assert.equal(r.slipTotal, 0); near(r.spreadCost, 4); near(r.vsMidTotal, 2); near(r.vsMidBp, 4);
  assert.equal(r.levelsUsed, 1); assert.equal(r.reason, 'none');
  assert.match(B.explain(r), /costs \$4\.00 before fees/);
  assert.match(B.explain(r), /All 100 shares fill at the best ask of \$50\.02/);
});

test('thin book market buy walks three levels (hand-checked)', () => {
  const r = B.analyse(B.PRESETS.thin);
  // 200 x 12.40 + 300 x 12.45 + 300 x 12.55 = 2480 + 3735 + 3765 = 9980 -> 12.475
  near(r.value, 9980); near(r.avg, 12.475);
  near(r.slipTotal, 60); near(r.slipPerShare, 0.075);
  near(r.mid, 12.35); near(r.vsMidTotal, 100); near(r.vsMidBp, 100 / (800 * 12.35) * 1e4);
  assert.equal(r.levelsUsed, 3); assert.equal(r.lastPrice, 12.55);
  assert.deepEqual(r.rows.map((x) => x.take), [200, 300, 300, 0]);
  assert.match(B.explain(r), /\$0\.075 a share/);
});

test('limit order stops at its limit and leaves the rest unfilled', () => {
  const r = B.analyse(B.PRESETS.limit);
  assert.equal(r.filled, 500); assert.equal(r.unfilled, 300); assert.equal(r.reason, 'limit');
  near(r.avg, 12.43); near(r.slipTotal, 15); near(r.vsMidTotal, 40);
  assert.deepEqual(r.rows.map((x) => x.beyond), [false, false, true, true]);
  assert.match(B.explain(r), /300 shares stay unfilled/);
  const none = B.analyse({ ...B.PRESETS.limit, limit: '12.35' });
  assert.equal(none.filled, 0); assert.equal(none.avg, null);
  assert.match(B.explain(none), /nothing fills now/);
});

test('sell takes bids from the highest price; depth shortfall is reported', () => {
  const r = B.analyse({ side: 'sell', qty: '1,000', type: 'market', asks: '50.02 300', bids: '49.97 600\n49.98 400\n49.95 900' });
  near(r.avg, 49.974); near(r.slipTotal, 6); // 600 shares x $0.01 below the 49.98 best bid near(r.vsMidTotal, 26);
  const d = B.analyse({ side: 'sell', qty: '2500', type: 'market', asks: '50.02 300', bids: '49.98 400\n49.97 600\n49.95 900' });
  assert.equal(d.filled, 1900); assert.equal(d.unfilled, 600); assert.equal(d.reason, 'depth');
  assert.match(B.explain(d), /hold only 1,900 shares/);
});

test('parsing and validation', () => {
  assert.deepEqual(B.parseLevels('50.02,300\n$50.03 1,000\n50.03 x 5\n\n', 'Asks').levels, [{ price: 50.02, size: 300 }, { price: 50.03, size: 1005 }]);
  assert.match(B.parseLevels('50.02', 'Asks').error, /line 1/);
  assert.match(B.parseLevels('50.02 -3', 'Bids').error, /size/);
  assert.match(B.parseLevels('', 'Bids').error, /at least one/);
  assert.match(B.parseLevels(Array(31).fill('1 1').join('\n'), 'Asks').error, /at most 30/);
  assert.match(B.analyse({ ...B.PRESETS.lesson, bids: '50.02 100' }).error, /crossed/);
  assert.match(B.analyse({ ...B.PRESETS.lesson, qty: '0' }).error, /order size/);
  assert.match(B.analyse({ ...B.PRESETS.lesson, type: 'limit', limit: 'abc' }).error, /limit price/);
});

test('300 random books match an independent fill calculation', () => {
  let seed = 156;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let n = 0; n < 300; n++) {
    const mid = 5 + Math.round(rnd() * 20000) / 100;
    const tick = 0.01;
    const asks = [], bids = [];
    let a = mid + tick, b = mid - tick;
    for (let i = 0; i < 1 + Math.floor(rnd() * 6); i++) { a += tick * (1 + Math.floor(rnd() * 4)); asks.push([Math.round(a * 100) / 100, 100 * (1 + Math.floor(rnd() * 10))]); }
    for (let i = 0; i < 1 + Math.floor(rnd() * 6); i++) { b -= tick * (1 + Math.floor(rnd() * 4)); bids.push([Math.round(b * 100) / 100, 100 * (1 + Math.floor(rnd() * 10))]); }
    const side = rnd() < 0.5 ? 'buy' : 'sell';
    const qty = 100 * (1 + Math.floor(rnd() * 30));
    const book = side === 'buy' ? asks.slice().sort((x, y) => x[0] - y[0]) : bids.slice().sort((x, y) => y[0] - x[0]);
    const useLimit = rnd() < 0.4;
    const limit = useLimit ? book[Math.floor(rnd() * book.length)][0] : null;
    let left = qty, cost = 0, got = 0;
    for (const [p, s] of book) {
      if (limit != null && (side === 'buy' ? p > limit : p < limit)) break;
      const t = Math.min(left, s); got += t; cost += t * p; left -= t;
    }
    const r = B.analyse({ side, qty: String(qty), type: useLimit ? 'limit' : 'market', limit: limit == null ? '' : String(limit), asks: asks.map((x) => x.join(' ')).join('\n'), bids: bids.map((x) => x.join(' ')).join('\n') });
    assert.equal(r.error, undefined);
    assert.equal(r.filled, got, `case ${n}`);
    near(r.value, cost, 1e-6);
    const bestAsk = Math.min(...asks.map((x) => x[0])), bestBid = Math.max(...bids.map((x) => x[0]));
    const best = side === 'buy' ? bestAsk : bestBid, m = (bestAsk + bestBid) / 2, sg = side === 'buy' ? 1 : -1;
    near(r.slipTotal, sg * (cost - got * best), 1e-6);
    near(r.vsMidTotal, sg * (cost - got * m), 1e-6);
    assert.ok(r.slipTotal >= -1e-9);
    assert.equal(r.unfilled, qty - got);
  }
});

test('lesson page contains the generator html and head for this box', () => {
  const tool = require('../content/lesson-tools.cjs')['/learn/lessons/stocks/a-beginners-guide-to-stock-market-structure.html'];
  const page = fs.readFileSync(path.join(__dirname, '../learn/lessons/stocks/a-beginners-guide-to-stock-market-structure.html'), 'utf8');
  assert.ok(page.includes(tool.html)); assert.ok(page.includes(tool.head));
  assert.ok(page.includes('<a href="#bkBox">Try it</a>'));
  const src = fs.readFileSync(path.join(__dirname, '../assets/js/order-book-fill.js'), 'utf8');
  assert.ok(!/history\.(replace|push)State|location\.(search|hash)\s*=/.test(src), 'inputs never go in the address');
});
