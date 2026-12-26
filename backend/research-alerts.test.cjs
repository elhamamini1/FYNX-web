'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
class HttpsError extends Error { constructor(code, message) { super(message); this.code = code; } }
/* A small in-memory Firestore: enough for documents, create() and the follower query. */
function load({users = {}, docs = {}} = {}) {
  const data = new Map(Object.entries(docs)), ref = p => ({id: p.split('/').at(-1), get: async () => ({exists: data.has(p), data: () => data.get(p)}), set: async v => { data.set(p, v); }, delete: async () => { data.delete(p); }, create: async v => { if (data.has(p)) throw Object.assign(Error('exists'), {code: 6}); data.set(p, v); }});
  const query = (name, s = {}) => ({doc: id => ref(name + '/' + id), where: (f, op, v) => query(name, {...s, v}), orderBy: () => query(name, s), limit: n => query(name, {...s, n}), startAfter: a => query(name, {...s, a}), get: async () => { const list = [...data].filter(([k, d]) => k.startsWith(name + '/') && (!s.v || d.products?.includes(s.v))).map(([k, d]) => ({id: k.split('/')[1], data: () => d})).sort((a, b) => a.id < b.id ? -1 : 1).filter(d => !s.a || d.id > s.a).slice(0, s.n); return {docs: list}; }});
  const firestore = () => ({collection: query, doc: ref}); firestore.FieldPath = {documentId: () => 'id'}; firestore.FieldValue = {serverTimestamp: () => 'now'};
  const chain = {https: {onCall: f => f, HttpsError}, pubsub: {schedule: () => ({timeZone: () => ({onRun: f => f})})}, auth: {user: () => ({onDelete: f => f})}}, stubs = {'firebase-functions/v1': {https: {HttpsError}, runWith: () => chain}, 'firebase-functions/logger': {info() {}, warn() {}}, 'firebase-admin': {firestore, auth: () => ({getUser: async id => users[id] || {emailVerified: false}})}};
  const module = {exports: {}}; vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'research-alerts.js'), 'utf8'), {module, exports: module.exports, require: n => n === './notebook-alerts.cjs' ? require(n) : stubs[n], process: {env: {}}, fetch: () => { throw Error('no network'); }, AbortSignal, Intl, Date, Object}); return {...module.exports._test, data};
}
const NOW = Date.parse('2026-12-28T11:06:00Z'), report = (id, extra = {}) => ({id, product: id.split('/')[0], status: 'published', headline: 'Stock futures steady before the open', points: ['One.', 'Two.', 'Three.', 'Four.'], publishedAt: '2026-12-28T11:00:00.000Z', ...extra});
const feed = (...reports) => async () => ({ok: true, json: async () => ({reports})}), notes = x => [...x.data.keys()].filter(k => k.includes('/notifications/'));

test('each follower gets one notification per report, however many runs see it', async () => {
  const x = load({docs: {'fynxResearchFollowers/a': {products: ['morning-note'], email: true, push: false}, 'fynxResearchFollowers/b': {products: ['closing-note'], email: true, push: true}, 'fynxResearchFollowers/c': {products: ['morning-note', 'closing-note'], email: false, push: true}}});
  const first = await x.deliver({now: NOW, fetcher: feed(report('morning-note/2026-12-28'))}); assert.equal(first.notified, 2);
  assert.equal((await x.deliver({now: NOW + 3e5, fetcher: feed(report('morning-note/2026-12-28'))})).notified, 0);
  assert.deepEqual(notes(x), ['users/a/notifications/research-morning-note-2026-12-28', 'users/c/notifications/research-morning-note-2026-12-28']);
  const a = x.data.get(notes(x)[0]); assert.deepEqual([...a.deliveryChannels], ['email']); assert.equal(a.category, 'market_research'); assert.equal(a.sourceUrl, '/research/morning-note/2026-12-28'); assert.equal(a.message, 'One. Two. Three.');
});
test('an interrupted run continues without a second notification', async () => {
  const docs = Object.fromEntries(['a', 'b', 'c', 'd', 'e'].map(k => ['fynxResearchFollowers/' + k, {products: ['morning-note'], email: false, push: true}])), x = load({docs: {...docs, 'users/b/notifications/research-morning-note-2026-12-28': {title: 'kept'}}});
  const r = await x.deliver({now: NOW, page: 2, fetcher: feed(report('morning-note/2026-12-28'))}); assert.equal(r.notified, 4); assert.equal(notes(x).length, 5); assert.equal(x.data.get('users/b/notifications/research-morning-note-2026-12-28').title, 'kept');
});
test('old, future, withdrawn and malformed reports are not sent', async () => {
  const x = load({docs: {'fynxResearchFollowers/a': {products: ['morning-note', 'closing-note'], email: true, push: true}}});
  await x.deliver({now: NOW, fetcher: feed(report('closing-note/2026-12-24', {publishedAt: '2026-12-25T02:00:00Z'}), report('morning-note/2026-12-29', {publishedAt: '2026-12-29T11:00:00Z'}), report('morning-note/2026-12-28', {status: 'withdrawn'}), report('../../evil', {product: 'morning-note'}))}); assert.equal(notes(x).length, 0);
  await assert.rejects(x.deliver({now: NOW, fetcher: async () => ({ok: false, status: 503})}), /503/);
});
test('readers must sign in, and email needs a confirmed address and the account email switch', async () => {
  const x = load({users: {u: {emailVerified: true, email: 'reader@example.com'}, v: {emailVerified: false, email: 'v@example.com'}}, docs: {'users/v/account/notificationPreferences': {emailEnabled: true}}}), as = uid => ({auth: {uid}}), ask = {action: 'set', products: ['morning-note'], email: true, push: false};
  await assert.rejects(x.alertsHandler({action: 'read'}, {}), e => e.code === 'unauthenticated'); await assert.rejects(x.alertsHandler(ask, as('v')), /Confirm your email/); await assert.rejects(x.alertsHandler(ask, as('u')), /Turn on email alerts/);
  await assert.rejects(x.alertsHandler({...ask, products: ['signals']}, as('u')), e => e.code === 'invalid-argument');
  x.data.set('users/u/account/notificationPreferences', {emailEnabled: true}); const r = await x.alertsHandler(ask, as('u')); assert.equal(r.address, 're…@example.com'); assert.deepEqual([...r.products], ['morning-note']);
  await x.alertsHandler({...ask, products: []}, as('u')); assert.equal(x.data.has('fynxResearchFollowers/u'), false); await x.alertsHandler(ask, as('u')); await x.forget({uid: 'u'}); assert.equal(x.data.has('fynxResearchFollowers/u'), false);
});
test('the clock follows New York time through both seasons and needs its token', async () => {
  const x = load(), on = t => x.shouldStart(Date.parse(t));
  assert.ok(on('2026-12-28T10:40:00Z') && on('2027-07-06T09:40:00Z') && on('2026-12-27T20:40:00Z') && on('2027-01-04T12:40:00Z')); assert.ok(!on('2026-12-28T09:40:00Z') && !on('2026-12-26T10:40:00Z') && !on('2026-12-28T12:40:00Z'));
  await assert.rejects(x.clock({now: Date.parse('2026-12-28T10:40:00Z'), env: {}}), /not set/); let call; assert.equal(await x.clock({now: Date.parse('2026-12-28T10:40:00Z'), env: {GITHUB_RESEARCH_TOKEN: 't'}, fetcher: async (u, o) => { call = [u, o]; return {status: 204}; }}), true);
  assert.match(call[0], /elhamamini1\/FYNX-web\/actions\/workflows\/publish-research\.yml\/dispatches$/); await assert.rejects(x.clock({now: Date.parse('2026-12-28T10:40:00Z'), env: {GITHUB_RESEARCH_TOKEN: 't'}, fetcher: async () => ({status: 401})}), /401/); assert.equal(await x.clock({now: Date.parse('2026-12-28T10:45:00Z'), env: {}}), false);
});

test('notebook calls cannot use anonymous, switched or disabled accounts and account deletion forgets rules', async () => {
  const x = load({users:{locked:{disabled:true}}, docs:{'fynxNotebookAlerts/u':{rules:[]},'fynxNotebookAlerts/b':{rules:[]}}});
  const ask = {action:'notebookRead', expectedUid:'u'};
  await assert.rejects(x.alertsHandler(ask, {}), e => e.code === 'unauthenticated');
  await assert.rejects(x.alertsHandler(ask, {auth:{uid:'u',token:{firebase:{sign_in_provider:'anonymous'}}}}), e => e.code === 'unauthenticated');
  await assert.rejects(x.alertsHandler(ask, {auth:{uid:'b'}}), e => e.code === 'permission-denied');
  await assert.rejects(x.alertsHandler({...ask,expectedUid:'locked'}, {auth:{uid:'locked'}}), /disabled/);
  await x.forget({uid:'u'});
  assert(!x.data.has('fynxNotebookAlerts/u') && x.data.has('fynxNotebookAlerts/b'));
});
