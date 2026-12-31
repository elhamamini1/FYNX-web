'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const P = require('../../assets/js/desk/paper-core.js');
const S = require('../../assets/js/desk/sessions-core.js');
const D = require('../../assets/js/desk/common.js');
const J = require('../../assets/js/journal-mt5.js');
const settings = {initial:1000, fee:5, spread:20, regular:false};
const order = {key:'stock:X', symbol:'X', name:'Test', side:'buy', qty:4, kind:'stock', type:'market'};
const now = Date.parse('2027-01-04T15:05:00.000Z');
const book = change => P.create(now, {...settings, ...change});
const sell = qty => ({...order, side:'sell', qty});

test('existing accounts keep their initial balance, import keys and zero-cost model', () => {
  const a = P.create(now);
  delete a.rules;
  assert.ok(P.valid(a));
  assert.deepEqual(P.rules(a), {initial:100000, fee:0, spread:0, regular:false});
  const b = P.place(a, order, 100, now).account;
  const c = P.place(b, sell(4), 102, now+1).account;
  assert.equal(P.summary(c, {}).profit, 8);
  assert.equal(P.journalRows(c)[1][0], 'PAPER-P1');
  assert.equal(a.cash, 100000);
});

test('plan limits and custom cash apply to losses, challenges and orders', () => {
  for (const key of ['initial','spread','fee']) {
    for (const invalid of [-1, 0.1, '1', Infinity, NaN, key==='initial' ? 10000001 : 501]) {
      assert.throws(() => book({[key]:invalid}), RangeError);
      assert.equal(P.valid({...book(), rules:{...settings, [key]:invalid}}), false);
    }
  }
  assert.throws(() => book({initial:0}), RangeError);
  assert.throws(() => book({regular:'true'}), RangeError);
  assert.equal(P.buyingPower(book(), 'stock', 100), 9);
  assert.match(P.place(book(), {...order,qty:10}, 100, now).error, /cash/);
  const opened = P.place(book(), order, 100, now).account;
  assert.equal(opened.cash, 599.4);
  assert.equal(P.summary(opened, {[order.key]:{price:100}}).profit, -.6);
  assert.ok(P.place(opened, sell(4), 99, now+1).account.done.includes('small'));
  assert.ok(!P.place(opened, sell(4), 95, now+1).account.done.includes('small'));
  for (const price of [0.32, 17.91, 82814.3]) {
    const qty = P.buyingPower(book(), 'crypto', price);
    assert.ok(P.place(book(), {...order,kind:'crypto',qty}, price, now).filled);
  }
});

test('partial exits conserve cents and round trip net results through the Journal once', () => {
  const a = P.place(book(), order, 100, now).account;
  const b = P.place(a, sell(1), 110, now+60000).account;
  const c = P.place(b, sell(3), 90, now+120000).account;
  assert.equal(c.cash, 978.84);
  const report = P.performance(c);
  assert.deepEqual(report.curve, [1000, 1009.69, 978.84]);
  assert.ok(Math.abs(report.drawdown - 30.85/1009.69*100) < 1e-10);
  assert.equal(report.fees, .38);
  const parsed = J.parseReport(D.csv(P.journalRows(c)), 'fynx-paper-trades.csv');
  const entries = J.toJournal(parsed.positions, parsed.info, 0);
  assert.deepEqual(entries.map(t=>t.pl), [9.69,-30.85]);
  assert.deepEqual(entries.map(t=>t.commission), [-.1,-.28]);
  assert.ok(entries[0].id.includes('PAPER'));
  assert.notEqual(P.journalRows({...c,startedAt:now+1})[1][0], P.journalRows(c)[1][0]);
});

test('waiting limits respect executable sides, stops can gap and future snapshots do not fill', () => {
  const a = P.place(book(), {...order,type:'limit',trigger:99}, 100, now).account;
  const tick = (account, price, at) => P.update(account, {[order.key]:{price,asOf:at}}, now+5);
  assert.equal(tick(a, 99, now+1).events.length, 0);
  assert.equal(tick(a, 98, now+6).events.length, 0);
  const b = tick(a, 98, now+2).account;
  assert.ok(b.fills[0].price <= 99 && b.fills[0].price > 98);
  const c = P.place(b, {...sell(4), type:'stop',trigger:90}, 98, now+3).account;
  const d = tick(c, 89, now+4).account;
  assert.ok(d.fills[1].price < 89);
  assert.equal(d.orders.length, 0);
});

test('regular trading checks both clocks, handles early close, holiday, weekend and unknown calendars', () => {
  const a = book({regular:true});
  const attempt = (t, asOf=t) => P.place(a, order, 100, t, asOf, S);
  assert.ok(attempt(now, now-300000).filled);
  assert.match(attempt(now, now-2400000).error, /regular/);
  assert.match(attempt(now, now-3600001).error, /hour/);
  assert.match(attempt(now, now+1).error, /hour/);
  assert.match(P.place(a, order, 100, now, now).error, /regular/);
  const pending = P.place(a, {...order,type:'limit',trigger:99}, 100, now, now, S).account;
  for(const date of ['2027-01-09T15:05Z','2027-01-18T15:05Z','2027-11-26T18:00Z','2029-01-02T15:05Z']) {
    const t = Date.parse(date);
    assert.match(attempt(t).error, /regular/);
    assert.ok(P.place(a, {...order,kind:'crypto'}, 100, t, t, S).filled);
    assert.equal(P.update(pending, {[order.key]:{price:90,asOf:t}}, t, S).events.length, 0);
  }
  assert.equal(P.update(pending, {[order.key]:{price:90,asOf:now+1}}, now+1, S).events.length, 1);
});

test('allocation requires complete marks and includes cash and each product class', () => {
  const a = P.place(book({spread:0,fee:0}), order, 100, now).account;
  assert.equal(P.allocation(P.summary(a, {})), null);
  assert.deepEqual(P.allocation(P.summary(a, {[order.key]:{price:100}})).map(m=>m.weight), [60,40,0,0]);
  assert.equal(P.allocation({value:0}), null);
});

test('source page and release asset overrides agree, all practice routes reference existing products', () => {
  const page = require('../../content/desk-pages.cjs').find(p => p.file === 'paper-trading.html');
  const html = fs.readFileSync(require.resolve('../../paper-trading.html'),'utf8');
  const versions = require('../../scripts/release-asset-overrides/practice.json');
  assert.ok(html.includes(page.body));
  assert.ok(html.includes(page.how));
  for (const [, body] of page.sources) assert.ok(html.includes(body));
  for (const key of ['paper-core','paper-trading']) {
    const asset = 'assets/js/desk/' + key + '.js';
    assert.ok(html.includes('/'+asset+'?v='+versions[asset]));
  }
  for (const route of ['screener','trade','markets/options-activity','terminal','journal']) {
    assert.ok(require.resolve('../../'+route+'.html'));
    assert.ok(page.body.includes('href="/'+route));
  }
  const investment = require('../../lib/wiki/volumes.cjs').volumes().find(b=>b.slug==='investment-and-trading');
  for (const chapter of ['portfolio-management','risk-management']) {
    assert.ok(investment.chapters.some(c=>c.slug===chapter));
    assert.ok(page.body.includes('/wiki/book/'+investment.slug+'/'+chapter));
  }
});

test('future snapshots, unsafe quantities and missing marks cannot manufacture a balance', () => {
  const a = book();
  assert.match(P.place(a, order, 100, now, now+1).error, /future/);
  assert.match(P.place(a, {...order,kind:'crypto',qty:1e9}, 0.0000001, now).error, /precision/);
  assert.match(P.place(a, {...order,kind:'options'}, 100, now).error, /supported/);
  const b = P.place(a, order, 100, now).account;
  for (const price of [null,0,-1,NaN]) {
    const s = P.summary(b, {[order.key]:{price}});
    assert.equal(s.missing, 1);
    assert.equal(s.positions[0].profit, null);
    assert.equal(s.value, 1000);
    assert.equal(P.allocation(s), null);
  }
});
