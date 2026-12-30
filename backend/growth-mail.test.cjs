'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const {MESSAGES, nextMessage, readStories, compose, DAY, HOUR} = require('./growth-mail-core.cjs');
const {createFirestore, loadWith, firebaseStubs} = require('./test-support/memory-firestore.cjs');
const NOW = Date.parse('2027-01-12T14:30:00Z'), person = {verified: true, disabled: false, paid: false, lastActive: NOW - DAY}, yes = (age, sent = {}) => ({consent: true, consentAt: NOW - age, sent}), ADDRESS = '1 Test Street, Boise, ID 83702';
test('the first week follows the agreed order with space between messages', () => {
  const got = [], contact = {consent: true, consentAt: NOW, sent: {}};
  for (let h = 0; h < 24 * 14; h += 24) { const id = nextMessage({...person, lastActive: NOW + h * HOUR}, contact, NOW + h * HOUR); if (id) { contact.sent[id] = NOW + h * HOUR; got.push([id, h / 24]); } }
  assert.deepEqual(got, [['welcome', 0], ['watchlist', 1], ['tools', 3], ['pro', 5]]);
});
test('nobody is written to without a yes, a confirmed address and an active account', () => {
  for (const [p, c] of [[person, {...yes(0), consent: false}], [person, null], [{...person, verified: false}, yes(0)], [{...person, disabled: true}, yes(0)], [null, yes(0)]]) assert.equal(nextMessage(p, c, NOW), null);
});
test('members are not sold what they have, and limits always win', () => {
  assert.equal(nextMessage({...person, paid: true}, yes(6 * DAY, {welcome: 1, watchlist: 1, tools: 1}), NOW), null);
  assert.equal(nextMessage(person, yes(6 * DAY, {tools: NOW - 19 * HOUR}), NOW), null);
  assert.equal(nextMessage({...person, checkoutAt: NOW - DAY}, yes(30 * DAY), NOW), 'checkout'); assert.equal(nextMessage({...person, paid: true, checkoutAt: NOW - DAY}, yes(30 * DAY), NOW), null); assert.equal(nextMessage({...person, checkoutAt: NOW - DAY}, yes(30 * DAY, {checkout: NOW - 30 * DAY}), NOW), null); assert.equal(nextMessage({...person, checkoutAt: NOW - HOUR}, yes(30 * DAY), NOW), null);
});
test('weekly, quiet and long-gone readers', () => {
  const old = yes(40 * DAY); assert.equal(nextMessage(person, old, NOW, {weekly: true}), 'weekly'); assert.equal(nextMessage(person, old, NOW), null); assert.equal(nextMessage(person, {...old, sent: {weekly: NOW - 5 * DAY}}, NOW, {weekly: true}), null);
  assert.equal(nextMessage({...person, lastActive: NOW - 30 * DAY}, old, NOW, {weekly: true}), 'inactive'); assert.equal(nextMessage({...person, lastActive: NOW - 30 * DAY}, {...old, sent: {inactive: NOW - 60 * DAY}}, NOW, {weekly: true}), null); assert.equal(nextMessage({...person, lastActive: NOW - 100 * DAY}, old, NOW, {weekly: true}), null);
});
const feed = (n, age = DAY) => '<urlset>' + Array.from({length: n}, (_, i) => `<url><loc>https://fynxnews.com/intelligence/story-${i}/</loc><news:news><news:publication_date>${new Date(NOW - age).toISOString()}</news:publication_date><news:title>Rates &amp; &lt;b&gt;prices ${i}</news:title></news:news></url>`).join('') + '<url><loc>https://evil.example/intelligence/x/</loc><news:title>Bad</news:title></url></urlset>';
test('each message has a stop link and postal address, escapes titles, and links to real pages', () => {
  const stories = readStories(feed(4), NOW); assert.equal(stories.length, 4); assert.equal(readStories(feed(4, 5 * DAY), NOW).length, 0);
  for (const id of Object.keys(MESSAGES)) { const m = compose(id, {stopUrl: 'https://example.test/stop', address: ADDRESS, stories}); for (const part of [m.text, m.html]) { assert(part.includes('https://example.test/stop'), id); assert(part.includes(ADDRESS)); } assert(!/<b>prices/.test(m.html)); assert(!/!|act now|last chance|hurry/i.test(m.subject)); const page = MESSAGES[id].action[1].split(/[?#]/)[0]; assert(fs.existsSync(path.join(__dirname, '..', page === '/intelligence/' ? 'intelligence/index.html' : page.slice(1) + '.html')), page); }
  assert.throws(() => compose('welcome', {stopUrl: 'https://x.test', address: ''}), /required/); assert.throws(() => compose('weekly', {stopUrl: 'https://x.test', address: ADDRESS, stories: stories.slice(0, 2)}), /stories/);
});
function setup(extra = {}) {
  const db = createFirestore(), users = new Map([['u1', {uid: 'u1', email: 'reader@example.test', emailVerified: true, disabled: false, metadata: {lastRefreshTime: new Date(NOW).toISOString()}, ...extra}]]), api = loadWith(path.join(__dirname, 'growth-mail.js'), firebaseStubs(db, users)), sent = [];
  const fetcher = async (url, options) => { if (url.includes('news-sitemap')) return {ok: true, text: async () => feed(4)}; sent.push(Object.fromEntries(options.body)); return {ok: true}; };
  return {db, users, sent, api, me: {auth: {uid: 'u1'}}, run: (o = {}) => api._test.run({now: NOW, fetcher, cfg: {on: true, address: ADDRESS, limit: 50, domain: 'mail.example.test'}, ...o}), stop: async (method, query) => { const res = {code: 0, body: '', set() { return this; }, status(c) { this.code = c; return this; }, send(b) { this.body = b; return this; }, end() { return this; }}; await api._test.stopHandler({method, query}, res); return res; }};
}
test('delivery is off without the switch and a postal address', async () => {
  const s = setup(); assert.deepEqual([s.api._test.settings({}).on, s.api._test.settings({FYNX_LIFECYCLE_MAIL: 'yes'}).on, s.api._test.settings({FYNX_LIFECYCLE_MAIL: 'on'}).on], [false, false, true]);
  await s.api._test.consentHandler({action: 'set', consent: true}, s.me); for (const cfg of [{on: false, address: ADDRESS, limit: 9}, {on: true, address: '', limit: 9}]) assert.equal((await s.run({cfg})).off, true); assert.equal(s.sent.length, 0);
});
test('a yes sends one welcome, repeats nothing, and a stop ends it', async () => {
  const s = setup(); await s.api._test.consentHandler({action: 'set', consent: true}, s.me); const at = Date.now();
  await s.run({now: at}); await s.run({now: at}); assert.equal(s.sent.length, 1); assert.equal(s.sent[0].subject, 'Welcome to FYNX'); assert.equal(s.sent[0].to, 'reader@example.test'); assert.equal(s.sent[0]['h:List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click'); assert.equal(s.sent[0]['o:tracking'], 'no');
  assert(!JSON.stringify([...s.db._data]).includes('reader@example.test'), 'the address is not stored');
  const [, query] = s.sent[0]['h:List-Unsubscribe'].match(/\?(.*)>/), q = Object.fromEntries(new URLSearchParams(query));
  assert.equal((await s.stop('GET', q)).code, 200); assert.equal((await s.api._test.consentHandler({action: 'read'}, s.me)).consent, true, 'opening the link changes nothing');
  assert.equal((await s.stop('POST', {...q, k: 'a'.repeat(48)})).code, 400); assert.equal((await s.stop('POST', {u: '../x', k: q.k})).code, 400); assert.equal((await s.stop('POST', q)).code, 200); assert.equal((await s.api._test.consentHandler({action: 'read'}, s.me)).consent, false);
  await s.run({now: at + 3 * DAY}); assert.equal(s.sent.length, 1);
  await s.api._test.consentHandler({action: 'set', consent: true}, s.me); assert.equal(s.db._data.get('fynxGrowthContacts/u1').sent.welcome, at, 'a second yes does not restart the series');
});
test('a lost provider answer never causes a second copy, and the daily limit holds', async t => {
  // Always exercise Monday's sitemap read, which is separate from delivery attempts.
  t.mock.method(Date, 'now', () => NOW - DAY);
  const s = setup(); await s.api._test.consentHandler({action: 'set', consent: true}, s.me); const at = Date.now();
  let calls = 0;
  const failing = async url => {
    if (url === 'https://fynxnews.com/intelligence/news-sitemap.xml') return {ok: true, text: async () => feed(4)};
    calls++;
    throw Error('timeout');
  };
  assert.equal((await s.run({now: at, fetcher: failing})).failed, 1); await s.run({now: at + HOUR}); assert.equal(calls, 1); assert.equal(s.sent.length, 0);
  const many = setup(); for (let i = 0; i < 5; i++) { many.users.set('m' + i, {...many.users.get('u1'), uid: 'm' + i}); await many.api._test.consentHandler({action: 'set', consent: true}, {auth: {uid: 'm' + i}}); } await many.run({now: Date.now(), cfg: {on: true, address: ADDRESS, limit: 2, domain: 'x.test'}}); assert.equal(many.sent.length, 2);
});
test('consent needs a signed-in, confirmed account, and deletion removes it', async () => {
  const s = setup({emailVerified: false}); await assert.rejects(s.api._test.consentHandler({action: 'set', consent: true}, {}), {code: 'unauthenticated'}); await assert.rejects(s.api._test.consentHandler({action: 'set', consent: true}, s.me), {code: 'failed-precondition'}); await assert.rejects(s.api._test.consentHandler({action: 'set', consent: 'yes'}, s.me), {code: 'invalid-argument'});
  await s.api._test.consentHandler({action: 'set', consent: false}, s.me); s.db._data.set('fynxGrowthContacts/u1', {consent: true}); await s.api._test.forget({uid: 'u1'}); assert.equal(s.db._data.size, 0);
});

test('daily opt-in is independent, verified, freshness gated, repeat-safe and reversible',async()=>{
  const s=setup(), action=(daily)=>s.api._test.consentHandler({action:'daily-set',expectedUid:'u1',daily},s.me);
  const cfg={on:false,daily:true,address:ADDRESS,limit:5,domain:'mail.example.test'};
  await assert.rejects(s.api._test.consentHandler({action:'daily-set',expectedUid:'u2',daily:true},s.me),{code:'permission-denied'});
  await assert.rejects(setup({emailVerified:false}).api._test.consentHandler({action:'daily-set',expectedUid:'u1',daily:true},s.me),{code:'failed-precondition'});
  await action(true);
  assert.equal((await s.api._test.consentHandler({action:'read'},s.me)).consent,false);
  assert.equal((await s.run({cfg})).sent,0,'24-hour-old stories expire');
  const messages=[];
  const deliver=()=>s.run({cfg,fetcher:async (url,options)=>{
    if(url.includes('news-sitemap'))return {ok:true,text:async()=>feed(4,HOUR)};
    messages.push(Object.fromEntries(options.body));return {ok:true};
  }});
  await deliver();await deliver();
  assert.equal(messages.length,1);
  assert.equal(messages[0].subject,'FYNX Daily Brief');
  const query=Object.fromEntries(new URLSearchParams(messages[0]['h:List-Unsubscribe'].match(/\?(.*)>/)[1]));
  assert.equal(query.list,'daily');
  assert.equal((await s.stop('GET',query)).code,200);
  assert.equal((await s.api._test.consentHandler({action:'daily-read',expectedUid:'u1'},s.me)).daily,true);
  assert.equal((await s.stop('POST',query)).code,200);
  assert.equal((await s.api._test.consentHandler({action:'daily-read',expectedUid:'u1'},s.me)).daily,false);
});
