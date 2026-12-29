'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {guides, agenda, budget} = require('../assets/js/advisor.js');
const {prompts, followedMarket, readerLink, shortlist, reminder} = require('../assets/js/briefings.js');
const root = path.resolve(__dirname, '..');

test('Each guide allocates every minute once, including follow-up, for every selection', () => {
  assert.equal(Object.keys(guides).length, 6);
  for (const [key, guide] of Object.entries(guides)) {
    assert.equal(guide.prompts.length, 5);
    for (const duration of [20,40,60]) for (let mask = 0; mask < 32; mask++) {
      const chosen = [0,1,2,3,4].filter(i => mask & (1 << i));
      const rows = agenda(key, duration, chosen);
      assert.equal(rows.length, chosen.length ? chosen.length + 1 : 0);
      assert.equal(rows.reduce((sum, row) => sum + row.duration, 0), chosen.length ? duration : 0);
      assert.ok(rows.every(row => Number.isInteger(row.duration) && row.duration > 0 && row.question.endsWith('?')));
    }
  }
});

test('Practice capacity rounds down to whole households, including fractional-hour budgets', () => {
  assert.deepEqual(budget(40,80,2,35,46,6), {annualMinutes:16560, booked:12000, capacity:110});
  assert.deepEqual(budget(20,1,1,0,1,.25), {annualMinutes:15, booked:20, capacity:0});
  assert.deepEqual(budget(60,3,1,0,1,3), {annualMinutes:180, booked:180, capacity:3});
});

test('Advisor tools and next steps use local resources or approved external destinations', () => {
  for (const item of [...Object.values(guides), ...Object.values(prompts)]) for (const [, href] of item.links) {
    const route = new URL(href, 'https://fynxnews.com');
    if (route.origin === 'https://www.fynxfunded.com') {
      assert.ok(['/trade/demo','/trade/demo?m=HL%3ABTC','/trade/demo?m=FX%3AEURUSD'].includes(route.pathname + route.search));
    } else if (route.hostname !== 'fynxnews.com') {
      assert.match(route.hostname, /^www\.(?:investor|consumerfinance|ssa)\.gov$/);
    } else assert.ok(fs.existsSync(path.join(root, route.pathname + '.html')), href);
  }
});

test('Reading list requires stable internal routes, dated reports and varied desks', () => {
  const now = Date.now();
  const make = (ch, desk, rank, age) => ({title:ch, rank, time:now-age, desk, id:ch.repeat(64), href:'/news/article?id='+ch.repeat(64)+'&edition=us&category='+desk});
  const a = make('a','stocks',1,100);
  const b = make('b','stocks',2,110);
  const c = make('c','crypto',3,120);
  assert.ok(readerLink('/intelligence/markets-1/',a.id));
  for (const invalid of ['https://example.org', '//example.org', '/news/article', a.href+'&id=duplicate', a.href+'&next=/home', b.href]) {
    assert.equal(readerLink(invalid, a.id), false);
  }
  const rows = [a, b, c, a, {...make('d','crypto',2,110), title:' A '}, make('e','stocks',1,86400000), make('f','stocks',1,-100)];
  assert.deepEqual(shortlist(rows, 10, now), [a, c, b]);
  assert.deepEqual(shortlist(rows, 2, now), [a, c]);
});

test('Weekday calendar uses local time, rolls to Monday and contains no private data', () => {
  const now = new Date(2026,11,25,7,30);
  const file = reminder('07:30',now);
  assert.ok(file.includes('DTSTART:20261228T073000\r\n'));
  assert.ok(file.includes('RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR\r\n'));
  assert.ok(file.includes('URL:https://fynxnews.com/briefings\r\n'));
  assert.ok(file.endsWith('END:VCALENDAR\r\n'));
  assert.equal(reminder('25:62',now), '');
  assert.equal(reminder('12:00\r\nTRIGGER:bad',now), '');
});

test('Practice links map only supported followed markets without inventing a ticker', () => {
  const trade = require('../assets/js/trade-core.js');
  assert.equal(followedMarket(['company:BTC-USD'], trade).code, 'BTC');
  assert.equal(followedMarket(['company:EURUSD=X'], trade).code, 'EURUSD');
  assert.equal(followedMarket(['stocks','company:AAPL'], trade).code, 'AAPL');
  assert.equal(followedMarket(['company:CAD=X'], trade).code, 'USDCAD');
  assert.equal(followedMarket(['stocks','region:NVDA','company:UNKNOWN'], trade), null);
});
