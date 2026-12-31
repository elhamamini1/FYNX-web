'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..'), C = require('../assets/js/home-views-core.js'), S = require('../assets/js/home-views-store.js'), Core = require('../assets/js/account-sync-core.js');
const {FakeDB} = require('../backend/test-support/account-sync-fake-db.cjs'), {createService} = require('../backend/account-sync-service.cjs');
const places = require('../assets/js/local-news.js'), relevance = require('../assets/js/content-relevance.js'), topics = require('../assets/data/home-topics.json').topics, fixture = require('../tests/home-views/rules.json');
globalThis.FynxLocal = places;
const ctx = {places, relevance, topics, symbols: {'BTC-USD': 'Bitcoin', AAPL: 'Apple'}, groups: {'BTC-USD': 'Crypto', AAPL: 'Stocks'}};
const now = Date.parse('2026-12-31T12:00:00Z'), item = (title, h = 1, extra = {}) => ({title, url: 'https://site' + title.length + h + '.example.com/' + encodeURIComponent(title), source: 'x', publishedAt: new Date(now - h * 3600000).toISOString(), ...extra});
const active = (...rules) => rules.map(r => ({id: C.ruleId(r), rule: C.rule(r), pinned: false}));

test('shared rule examples', () => {
  for (const [name, id] of Object.entries(fixture.ids)) assert.equal(C.ruleId(fixture.rules[name]), id);
  for (const s of fixture.stories) assert.deepEqual(Object.keys(fixture.rules).filter(k => C.matches(C.rule(fixture.rules[k]), s, ctx)).sort(), [...s.accept].sort(), s.title);
});
test('topic file matches the collector rules', () => assert.equal(fs.readFileSync(path.join(root, 'assets/data/home-topics.json'), 'utf8'), require('./build-home-topics.cjs').build()));
test('a rule is refused, never widened, when one of its parts is unknown', () => {
  assert.equal(C.rule({place: 'state-idaho', topic: '../x'}), null); assert.equal(C.rule({place: 'moon', topic: 'banking'}), null); assert.equal(C.rule({symbol: 'NOPE', place: 'state-idaho'}), null); assert.equal(C.rule({town: 'Paris'}), null); assert.equal(C.rule({}), null);
});
test('a summary can complete a rule but cannot carry it alone', () => {
  const r = C.rule({place: 'country-afghanistan', topic: 'banking'});
  assert.equal(C.matches(r, item('Afghanistan faces winter cash shortage', 1, {reader: {summary: 'Banks in the capital limited withdrawals.'}}), ctx), true);
  assert.equal(C.matches(r, item('Winter cash shortage deepens', 1, {reader: {summary: 'Banks in Afghanistan limited withdrawals.'}}), ctx), false);
});
test('strict views contain only matches; For You labels everything else', () => {
  const rules = active({place: 'state-idaho'}, {symbol: 'BTC-USD'}), items = [item('Idaho wolf plan debated', 5), item('Bitcoin gains', 2), item('Cat wins contest', 1)], world = Array.from({length: 9}, (_, i) => item('World summit ' + i, 1, {id: 'w' + i}));
  const strict = C.select({rules, items, world, suggest: {items: [item('Fintech lender raises funds')], topic: 'fintech', because: 'Bitcoin'}, state: C.empty(), strict: true, ctx, now});
  assert.deepEqual(strict.map(r => r.item.title).sort(), ['Bitcoin gains', 'Idaho wolf plan debated']);
  const mixed = C.select({rules, items, world, state: C.empty(), strict: false, ctx, now}); assert.ok(mixed[0].hits.length); assert.ok(mixed.some(r => r.world)); assert.match(C.why(mixed.find(r => r.world), ctx), /do not follow/); assert.equal(C.why(strict[0], ctx), 'You follow Bitcoin.');
});
test('hidden sources and "less" outrank any boost, in strict views too', () => {
  const s = C.empty(), a = item('Idaho budget passes', 1, {id: 'aaaaaaaa'}), b = item('Idaho fair opens', 1, {id: 'bbbbbbbb'}); s.sources[C.host(a)] = true; s.feedback.bbbbbbbb = {dir: -1, at: 1, topics: [], source: '', title: ''}; s.feedback.aaaaaaaa = {dir: 1, at: 1, topics: [], source: '', title: ''};
  for (const strict of [true, false]) assert.equal(C.select({rules: active({place: 'state-idaho'}), items: [a, b], state: s, strict, ctx, now}).length, 0);
});
test('one request per desk, a bounded number, and one index request for the rest', () => {
  const p = C.plan(active({place: 'state-idaho'}, {place: 'local-boise', topic: 'housing'}, {phrase: 'Palantir'}), ctx); assert.equal(new Set(p.desks).size, p.desks.length); assert.ok(p.desks.includes('state-idaho') && p.desks.includes('local-boise')); assert.equal(p.index, true);
  const many = C.plan(active(...places.STATES.slice(0, 40).map(s => ({place: s.key}))), ctx); assert.equal(many.desks.length, 12); assert.equal(many.index, true); assert.equal(many.trimmed, true);
});
test('calendar uses national data only for countries and economic subjects', () => {
  const cur = (...r) => C.currencies(active(...r), ctx); assert.deepEqual(cur({place: 'state-idaho'}).list, []); assert.deepEqual(cur({place: 'country-afghanistan', topic: 'banking'}).list, []); assert.deepEqual(cur({place: 'country-germany'}).list, ['EUR']); assert.deepEqual(cur({place: 'country-germany', town: 'Berlin'}).list, []); assert.equal(cur({topic: 'economics'}).all, true); assert.deepEqual(cur({symbol: 'BTC-USD'}).list, []); assert.deepEqual(cur({symbol: 'EURUSD=X'}).list, ['EUR', 'USD']);
});
test('sentences say exactly what a rule does', () => {
  assert.equal(C.sentence({place: 'state-idaho'}, ctx), 'Everything FYNX has about Idaho.'); assert.equal(C.sentence({place: 'country-afghanistan', topic: 'banking'}, ctx), 'Only stories about both banking and Afghanistan.'); assert.equal(C.sentence({symbol: 'BTC-USD'}, ctx), 'Stories about Bitcoin, anywhere in the world.');
  assert.deepEqual(C.broader({place: 'local-boise', topic: 'housing'}, ctx), {place: 'state-idaho', topic: 'housing'});
});
test('untrusted records are cleaned and prototype keys ignored', () => {
  const s = C.read(JSON.parse('{"v":1,"view":"timeline:gone","startup":"evil","follows":{"__proto__":{"rule":{"topic":"banking"}},"x":{"rule":{"place":"state-idaho"},"order":"1"},"y":null},"timelines":{"T!":{"name":"bad"},"t1":{"name":"<b>Boise</b>","rules":{}}},"sources":{"a~com":true,"<x>":true},"instruments":{"BTC-USD":1,"EVIL":2}}'));
  assert.deepEqual(Object.keys(s.follows), ['p.state-idaho']); assert.equal(s.view, null); assert.equal(s.startup, null); assert.equal(s.timelines.t1.name, 'b Boise /b'); assert.deepEqual(s.sources, {'a.com': true}); assert.deepEqual(s.instruments, {'BTC-USD': 1}); assert.deepEqual(C.read({v: 2, view: 'interests'}), C.empty());
});

/* ---------- saving, against the real account sync service ---------- */
function memory() { const m = new Map(); return {m, getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k)}; }
function world() {
  const db = new FakeDB(), service = createService({db}), net = {up: true};
  async function device(uid, storage = memory()) {
    const call = async input => { if (!net.up) throw Error('offline'); return JSON.parse(JSON.stringify(await service.handle(input, {auth: {uid: sync.uid, token: {email_verified: true, firebase: {sign_in_provider: 'password'}}}}))); };
    let store; const sync = new Core.Store({call: x => call(x).catch(e => { throw e.code ? Object.assign(e, {code: 'functions/' + e.code}) : e; }), storage, changed: () => store?.refresh()}), seen = [];
    const account = {sync, accountData: d => sync.record(d, 'default')?.data || null, save: (d, id, data) => sync.save(d, id, data)};
    store = S.create({core: C, storage, account, changed: e => seen.push([e.why, e.uid, Object.keys(e.state.follows)]), later: () => 0});
    const signIn = async u => { await store.identity(null); await sync.switchUser(u, u && 'scope.' + u); await store.identity(u, u); store.refresh(); };
    if (uid !== undefined) await signIn(uid); return {store, sync, storage, seen, signIn, save: async f => { const s = store.clone(); f(s); store.commit(s); await store.flush(); }};
  }
  return {db, net, device};
}
const follow = r => s => { s.follows[C.ruleId(r)] = {rule: C.rule(r), at: 1, order: Object.keys(s.follows).length, pinned: false}; };
const ids = d => Object.keys(d.store.state.follows).sort();

test('a choice saved on one device opens on another and leaves other preferences alone', async () => {
  const w = world(), a = await w.device('alice'); await a.sync.save('preferences', 'default', {currency: 'GBP', nativeOnly: {x: 1}}); await a.save(s => { follow({place: 'state-idaho'})(s); s.view = 'interests'; }); assert.equal(a.store.status, 'saved');
  const b = await w.device('alice'); assert.deepEqual(ids(b), ['p.state-idaho']); assert.equal(C.opening(b.store.state), 'interests'); assert.equal(b.sync.record('preferences', 'default').data.currency, 'GBP'); assert.deepEqual(b.sync.record('preferences', 'default').data.nativeOnly, {x: 1});
  assert.equal(b.sync.records('newsInterests').length, 0); assert.equal(b.sync.records('notificationPreferences').length, 0);
});
test('two devices editing at once keep both edits', async () => {
  const w = world(), a = await w.device('alice'), b = await w.device('alice'); await a.save(follow({place: 'state-idaho'})); await b.save(follow({topic: 'banking'})); for (let i = 0; i < 3; i++) { await b.sync.flush().catch(() => {}); await b.store.flush(); }
  await a.sync.refresh(); await b.sync.refresh(); assert.deepEqual(ids(a), ['p.state-idaho', 'tc.banking']); assert.deepEqual(ids(b), ids(a)); assert.equal(b.sync.conflicts.length, 0); assert.equal(b.store.status, 'saved');
});
test('an edit made offline waits, survives a reload and then saves once', async () => {
  const w = world(), a = await w.device('alice'), disk = a.storage; w.net.up = false; await a.save(follow({place: 'state-idaho'})); assert.equal(a.store.status, 'pending'); await a.save(follow({topic: 'banking'})); assert.equal(a.store.status, 'pending');
  const again = await w.device(undefined, disk); await again.signIn('alice'); assert.deepEqual(ids(again), ['p.state-idaho', 'tc.banking']); w.net.up = true; await again.sync.refresh(); await again.store.flush(); await again.sync.flush(); again.store.refresh(); assert.equal(again.store.status, 'saved');
  const b = await w.device('alice'); assert.deepEqual(ids(b), ['p.state-idaho', 'tc.banking']);
});
test('switching accounts never shows or saves another reader\'s choices', async () => {
  const w = world(), d = await w.device('alice'); await d.save(follow({place: 'state-idaho'})); d.seen.length = 0; await d.signIn('bob'); assert.deepEqual(ids(d), []); assert.ok(d.seen.every(([, uid, f]) => uid === 'alice' || !f.length)); await d.save(follow({topic: 'banking'})); await d.signIn('alice'); assert.deepEqual(ids(d), ['p.state-idaho']); await d.signIn(null); assert.deepEqual(ids(d), []); assert.equal(d.store.status, 'guest');
});
test('guest choices stay on the device until the reader adds them', async () => {
  const w = world(), d = await w.device(null); await d.save(follow({place: 'state-idaho'})); assert.equal(d.store.status, 'device'); await d.signIn('alice'); assert.deepEqual(ids(d), []); assert.deepEqual(Object.keys(d.store.guest().follows), ['p.state-idaho']); assert.equal((await w.device('alice')).sync.record('preferences', 'default'), null);
});
test('unfollow, reset and what reset leaves alone', async () => {
  const w = world(), a = await w.device('alice'); await a.sync.save('newsInterests', 'default', {topics: ['stocks']}); await a.sync.save('preferences', 'default', {currency: 'EUR'}); await a.save(follow({place: 'state-idaho'})); await a.save(follow({topic: 'banking'})); await a.save(s => { delete s.follows['p.state-idaho']; }); assert.deepEqual(ids(await w.device('alice')), ['tc.banking']);
  a.store.reset(); const s = a.store.clone(); follow({topic: 'energy'})(s); a.store.commit(s); await a.store.flush(); await a.store.flush(); const b = await w.device('alice'); assert.deepEqual(ids(b), ['tc.energy']); assert.deepEqual(b.sync.record('newsInterests').data.topics, ['stocks']); assert.equal(b.sync.record('preferences').data.currency, 'EUR');
});
test('timelines: concurrent rename and rule edits merge, unpin keeps, delete falls back to Global', async () => {
  const w = world(), a = await w.device('alice'), t = {name: 'Boise Real Estate', rules: {}, at: 1, order: 0, pinned: true, types: {}}; const r = C.rule({place: 'local-boise', topic: 'housing'}), rid = C.ruleId(r); await a.save(s => { s.timelines.t1 = {...t, rules: {[rid]: r}}; s.view = s.startup = 'timeline:t1'; });
  const b = await w.device('alice'); await a.save(s => { s.timelines.t1.name = 'Boise homes'; s.timelines.t1.pinned = false; }); await b.save(s => { const e = C.rule({place: 'state-idaho', topic: 'housing'}); s.timelines.t1.rules[C.ruleId(e)] = e; }); await b.store.flush(); await b.sync.flush(); await a.sync.refresh();
  assert.equal(a.store.state.timelines.t1.name, 'Boise homes'); assert.equal(Object.keys(a.store.state.timelines.t1.rules).length, 2); assert.equal(a.store.state.timelines.t1.pinned, false);
  await a.save(s => { delete s.timelines.t1; }); assert.equal(C.opening(a.store.state), 'global'); await b.sync.refresh(); assert.equal(C.opening(b.store.state), 'global');
});
test('off by default, and nothing in this feature can start an alert', () => {
  assert.match(fs.readFileSync(path.join(root, 'home.html'), 'utf8'), /<meta name="fynx-my-home" content="off">/);
  for (const f of ['core', 'store', 'page', 'panel', 'boot']) { const src = fs.readFileSync(path.join(root, `assets/js/home-views-${f}.js`), 'utf8'); assert.doesNotMatch(src, /geolocation|innerHTML|insertAdjacentHTML|requestPermission|setTopics\(|setRegions\(|setCompanies\(|setFirstWatchlist|'notificationPreferences'/, f); }
});
test('every file has the published cache version the switch asks for', () => {
  const V = /V = '([^']+)'/.exec(fs.readFileSync(path.join(root, 'assets/js/home-views-boot.js'), 'utf8'))[1], pins = require('./release-asset-overrides/my-home.json');
  for (const f of fs.readdirSync(path.join(root, 'assets/js')).filter(f => f.startsWith('home-views-'))) assert.equal(pins['assets/js/' + f], V, f);
  assert.equal(pins['assets/css/home-views.css'], V);
});
