'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), {createFirestore, loadWith, firebaseStubs} = require('./test-support/memory-firestore.cjs');
const DAY = 86400000, iso = t => new Date(t).toISOString();
function setup() {
  const db = createFirestore(), users = new Map(), now = Date.now(), add = (uid, days, extra = {}) => users.set(uid, {uid, email: uid + '@example.test', emailVerified: true, disabled: false, metadata: {creationTime: iso(now - days * DAY), lastRefreshTime: iso(now)}, providerData: [], ...extra});
  const api = loadWith(path.join(__dirname, 'growth-invites.js'), firebaseStubs(db, users))._test, call = (uid, data) => api.handler(data, uid ? {auth: {uid, token: {}}} : {}); add('ann', 90); return {db, users, add, api, call, now, invite: uid => db._data.get('fynxInvites/' + uid), ann: () => db._data.get('fynxInviters/ann')};
}
test('one random code per confirmed account', async () => {
  const s = setup(), [a, b] = await Promise.all([s.call('ann', {action: 'status'}), s.call('ann', {action: 'status'})]); assert.match(a.code, s.api.CODE); assert.deepEqual(a, b); assert.deepEqual(a, {code: a.code, joined: 0, confirmed: 0});
  s.add('new', 0, {emailVerified: false}); await assert.rejects(s.call('new', {action: 'status'}), {code: 'failed-precondition'}); await assert.rejects(s.call(null, {action: 'status'}), {code: 'unauthenticated'}); await assert.rejects(s.call('ann', {action: 'reward'}), {code: 'invalid-argument'});
});
test('a new reader counts once, even when the request is repeated at the same moment', async () => {
  const s = setup(), {code} = await s.call('ann', {action: 'status'}); s.add('bob', 1); const r = await Promise.all([1, 2, 3].map(() => s.call('bob', {action: 'claim', code}))); assert.deepEqual(r.map(x => x.result).sort(), ['already', 'already', 'joined']); assert.equal(s.ann().joined, 1); assert.equal((await s.call('ann', {action: 'status'})).joined, 1);
  assert(!JSON.stringify(await s.call('ann', {action: 'status'})).includes('bob'), 'the inviter never learns who joined');
});
test('own, second-spelling, returning, made-up and circular invitations do not count', async () => {
  const s = setup(); s.add('g', 90, {email: 'jane.doe@gmail.com'}); const {code} = await s.call('g', {action: 'status'}); assert.equal((await s.call('g', {action: 'claim', code})).result, 'existing-account');
  s.add('young', 1); const own = (await s.call('young', {action: 'status'})).code; assert.equal((await s.call('young', {action: 'claim', code: own})).result, 'own');
  s.add('g2', 0, {email: 'JaneDoe+2@googlemail.com'}); assert.equal((await s.call('g2', {action: 'claim', code})).result, 'own'); s.add('old', 30); assert.equal((await s.call('old', {action: 'claim', code})).result, 'existing-account'); s.add('x', 0); for (const bad of ['', 'zzzzzzzzzz', '../../x', 'a'.repeat(500)]) assert.equal((await s.call('x', {action: 'claim', code: bad})).result, 'invalid');
  assert.equal((await s.call('x', {action: 'claim', code: own})).result, 'joined'); const back = (await s.call('x', {action: 'status'})).code; assert.equal((await s.call('young', {action: 'claim', code: back})).result, 'own');
  s.users.get('g').disabled = true; s.add('y', 0); assert.equal((await s.call('y', {action: 'claim', code})).result, 'invalid');
});
test('one code cannot be used by a crowd in a day', async () => { const s = setup(), {code} = await s.call('ann', {action: 'status'}), all = []; for (let i = 0; i < 25; i++) { s.add('u' + i, 0); all.push((await s.call('u' + i, {action: 'claim', code})).result); } assert.equal(all.filter(x => x === 'joined').length, 20); assert.equal(s.ann().joined, 20); });
test('an invitation is confirmed only after the reader comes back, once', async () => {
  const s = setup(), {code} = await s.call('ann', {action: 'status'}); for (const uid of ['stay', 'gone', 'del']) { s.add(uid, 0); await s.call(uid, {action: 'claim', code}); }
  s.users.get('stay').metadata.lastRefreshTime = iso(s.now + 5 * DAY); s.users.delete('del'); assert.equal((await s.api.review(s.now + 2 * DAY)).checked, 0); const at = s.now + 8 * DAY; assert.deepEqual(await s.api.review(at), {checked: 3, confirmed: 1, closed: 1}); await s.api.review(at); assert.equal(s.ann().confirmed, 1); assert.equal(s.invite('gone').state, 'joined'); await s.api.review(s.now + 46 * DAY); assert.equal(s.invite('gone').state, 'closed'); assert.deepEqual(s.db._data.get('fynxGrowthTotals/invites'), {joined: 3, confirmed: 1});
});
test('deleting an account removes its code and the link to people it invited', async () => { const s = setup(), {code} = await s.call('ann', {action: 'status'}); s.add('bob', 0); await s.call('bob', {action: 'claim', code}); await s.api.forget({uid: 'ann'}); assert(!JSON.stringify([...s.db._data]).includes('ann')); assert.equal(s.invite('bob').inviter, null); s.add('late', 0); assert.equal((await s.call('late', {action: 'claim', code})).result, 'invalid'); });
