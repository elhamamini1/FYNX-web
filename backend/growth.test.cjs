'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const {countsFor, mergeCounts, compareRates, isBot, TOOLS} = require('./growth-core.cjs');
const {createFirestore, loadWith, firebaseStubs} = require('./test-support/memory-firestore.cjs');
const CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';
const batch = (events, extra) => ({v: 1, source: 'google', device: 'phone', events, ...extra});

test('only listed words become counters', () => {
  assert.deepEqual(countsFor(batch([{e: 'visit', p: 'tools/crypto'}, {e: 'page', p: 'tools/crypto'}, {e: 'upgrade_click', p: 'news', t: 'plus'}]), {country: 'US'}), {
    'event|visit': 1, 'source|visit|google': 1, 'device|visit|phone': 1, 'country|visit|US': 1, 'event|page': 1, 'page|tools/crypto': 1,
    'event|upgrade_click': 1, 'from|upgrade_click|news': 1, 'tier|upgrade_click|plus': 1});
  for (const bad of [batch([{e: 'visit', p: '/profile?email=a@b.c'}]), batch([{e: 'purchase', p: 'pro'}]), batch([{e: 'visit', p: 'home'}], {source: 'my@email.com'}),
    batch([]), batch(Array(21).fill({e: 'page', p: 'home'})), batch([{e: 'promo_click', p: 'home', k: 'Balance 10000'}]), batch([{e: 'visit', p: 'home', x: ['a']}]), {...batch([{e: 'page', p: 'home'}]), v: 2}, null, [], 'x']) assert.equal(countsFor(bad), null);
  assert.equal(countsFor(batch([{e: 'visit', p: 'home'}]), {country: 'Boise'})['country|visit|unknown'], 1);
  assert(!JSON.stringify(countsFor(batch([{e: 'page', p: 'home', email: 'a@b.c', amount: 5000}]))).match(/a@b|5000/), 'extra fields are dropped');
});
test('a tool newer than the last deployment is counted without opening the list to anything', () => {
  assert.equal(countsFor(batch([{e: 'page', p: 'tools/brand-new-tool'}]))['page|tools/other'], 1);
  for (const p of ['tools/', 'tools/A B', 'tools/x/y', 'tools/' + 'a'.repeat(61)]) assert.equal(countsFor(batch([{e: 'page', p}])), null);
  assert(TOOLS.size > 40 && [...TOOLS].every(name => /^[a-z0-9-]{1,60}$/.test(name)));
});
test('declared bots are recognised and ordinary browsers are not', () => {
  for (const agent of ['Googlebot/2.1 (+http://www.google.com/bot.html)', 'Mozilla/5.0 HeadlessChrome/130.0', 'curl/8.4.0', '', undefined]) assert.equal(isBot(agent), true, String(agent));
  assert.equal(isBot(CHROME), false);
});
function endpoint() {
  const db = createFirestore(), module = loadWith(path.join(__dirname, 'growth-events.js'), firebaseStubs(db));
  const send = async (body, headers = {}, method = 'POST') => { const h = {origin: 'https://fynxnews.com', 'user-agent': CHROME, 'x-appengine-country': 'US', ...headers}, res = {code: 0, headers: {}, set(k, v) { this.headers[k] = v; return this; }, status(c) { this.code = c; return this; }, end() { return this; }, json() { return this; }};
    await module._test.handler({method, body, rawBody: Buffer.from(JSON.stringify(body)), is: type => type === 'application/json', ip: headers.ip || '203.0.113.9', get: k => h[k.toLowerCase()]}, res);
    return res;
  };
  return {db, send, totals: () => mergeCounts([...db._data.values()].map(d => d.counts))};
}
test('totals add up across batches and nothing about the sender is stored', async () => {
  const {db, send, totals} = endpoint();
  for (let i = 0; i < 12; i++) assert.equal((await send(batch([{e: 'visit', p: 'home'}]))).code, 204);
  assert.equal(totals()['event|visit'], 12);
  assert(!JSON.stringify([...db._data]).includes('203.0.113'));
  assert.match([...db._data.keys()][0], /^fynxGrowthDaily\/\d{4}-\d\d-\d\d\/shards\/\d$/);
});
test('privacy signals, bots, other sites and floods write nothing', async () => {
  for (const headers of [{'sec-gpc': '1'}, {dnt: '1'}, {'user-agent': 'Googlebot/2.1 (+http://www.google.com/bot.html)'}]) { const {db, send} = endpoint(); assert.equal((await send(batch([{e: 'visit', p: 'home'}]), headers)).code, 204); assert.equal(db._writes, 0); }
  const other = endpoint(); assert.equal((await other.send(batch([{e: 'visit', p: 'home'}]), {origin: 'https://example.com'})).code, 403); assert.equal((await other.send({v: 1})).code, 400); assert.equal(other.db._writes, 0);
  const flood = endpoint(); let last; for (let i = 0; i < 40; i++) last = await flood.send(batch([{e: 'page', p: 'home'}])); assert.equal(last.code, 429); assert.equal(flood.db._writes, 30);
});
test('a test result is not called early and reports a real difference with its range', () => {
  assert.equal(compareRates({visits: 200, conversions: 4}, {visits: 200, conversions: 14}).status, 'too-early');
  const clear = compareRates({visits: 5000, conversions: 100}, {visits: 5000, conversions: 160}); assert.equal(clear.status, 'difference'); assert(clear.low > 0 && clear.high < 0.03);
  assert.equal(compareRates({visits: 5000, conversions: 100}, {visits: 5000, conversions: 108}).status, 'no-clear-difference');
  assert.equal(compareRates({visits: 0, conversions: 0}, {visits: 10, conversions: 1}).status, 'no-data');
});
