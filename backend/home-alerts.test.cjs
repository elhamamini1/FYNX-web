'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), A = require('./home-alerts.cjs'), core = require('./account-sync-core.cjs');
const {FakeDB} = require('./test-support/account-sync-fake-db.cjs'), places = require('../assets/js/local-news.js'), topics = require('../assets/data/home-topics.json').topics;
const ctx = {places, topics}, now = Date.parse('2026-12-31T12:00:00Z'), hour = 3600000;
const item = (id, title, h) => ({id, title, url: 'https://example.com/' + id, source: 'example.com', publishedAt: new Date(now - h * hour).toISOString()});
const home = {v: 1, follows: {a: {rule: {place: 'state-idaho'}}, b: {rule: {place: 'local-boise', topic: 'housing'}}}, timelines: {t1: {name: 'Homes', rules: {x: {place: 'local-boise', topic: 'housing'}}}}};
const items = [item('s1', 'Boise housing prices fall', 1), item('s2', 'Idaho budget passes', 2), item('s3', 'Idaho fair opens', 30), item('s4', 'UK banks report profits', 1)], on = (x = {}) => ({every: 'day', email: true, at: now - 10 * hour, ...x});
const due = (homeAlerts, more = {}) => A.due({prefs: {homeAlerts}, home, items, now, ctx, ...more});
test('following never alerts; only a saved alert with a channel does', () => {
  for (const alerts of [undefined, {}, {'p.state-idaho': null}, {'p.state-idaho': on({email: false})}, {'p.state-idaho': on({every: 'always'})}]) assert.deepEqual(due(alerts), []);
  const [d] = due({'p.state-idaho': on()}); assert.deepEqual(d.stories, ['s1', 's2']); assert.deepEqual(d.channels, ['email']); assert.equal(d.title, '2 new stories: Idaho');
});
test('no repeats across alerts or runs, and nothing older than the alert', () => {
  const list = due({'p.local-boise_tc.housing': on(), 'p.state-idaho': on({push: true})}); assert.deepEqual(list.map(d => d.stories), [['s1'], ['s2']]); assert.deepEqual(due({'p.state-idaho': on()}, {sent: {last: {'p.state-idaho': now - 2 * hour}}}), []); assert.deepEqual(due({'p.state-idaho': on()}, {sent: {stories: ['s1', 's2']}}), []);
});
test('unfollow, deleted timeline, hidden source and the news switch all stop it', () => {
  assert.deepEqual(due({'p.state-utah': on(), 'timeline-gone': on()}), []); assert.equal(due({'timeline-t1': on()})[0].title, '1 new story: Homes'); assert.deepEqual(due({'p.state-idaho': on()}, {home: {...home, sources: {'example~com': true}}}), []); assert.deepEqual(due({'p.state-idaho': on()}, {prefs: {breakingNews: false, homeAlerts: {'p.state-idaho': on()}}}), []);
});
test('a retry writes one notification', async () => {
  const db = new FakeDB(); db.seed('users/u/account/notificationPreferences', {homeAlerts: {'p.state-idaho': on()}}); db.seed('users/u/account/preferences', {homeViews: home});
  assert.equal(await A.run({db, uid: 'u', items, ctx, now}), 1); assert.equal(await A.run({db, uid: 'u', items, ctx, now: now + 60000}), 0); assert.equal([...db.data.keys()].filter(k => k.startsWith('users/u/notifications/')).length, 1);
});
test('the server checks Home choices and leaves other preferences free', () => {
  const ok = d => core.validateData('preferences', d); ok({homeViews: null}); ok({homeViews: {v: 1, view: 'interests', follows: {x: null}}}); ok({currency: 'GBP', nativeOnly: {a: [1]}});
  for (const homeViews of ['x', {v: 2}, {v: 1, follows: []}, {v: 1, view: 5}, {v: 1, useHistory: 'yes'}, {v: 1, feedback: {a: 'x'.repeat(41000)}}]) assert.throws(() => ok({homeViews}), {code: 'invalid-argument'});
});
