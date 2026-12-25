'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const C = require('./growth-report-core.cjs'), {PRODUCT, PRICES, LEGACY_PRICES} = require('./consumer-live-policy.cjs'), {PLANS} = require('./consumer-core.cjs'), {OWNER_EMAILS} = require('./owner-access.cjs');
const {createFirestore, loadWith, firebaseStubs} = require('./test-support/memory-firestore.cjs');
const DAY = 86400000, NOW = Date.parse('2027-01-20T12:00:00Z'), iso = days => new Date(NOW - days * DAY).toISOString(), sec = days => Math.floor((NOW - days * DAY) / 1000);
const user = (made, seen, extra = {}) => ({emailVerified: true, providerData: [{providerId: 'google.com'}], metadata: {creationTime: iso(made), lastRefreshTime: iso(seen)}, ...extra});
const price = (tier, legacy) => ({id: (legacy ? LEGACY_PRICES : PRICES)[tier], livemode: true, currency: 'usd', type: 'recurring', unit_amount: legacy ? {starter: 599, plus: 1099, pro: 3099}[tier] : PLANS[tier].cents, recurring: {interval: legacy ? 'month' : PLANS[tier].interval, interval_count: 1, usage_type: 'licensed'}});
const sub = (tier, extra = {}) => ({livemode: true, status: 'active', customer: 'cus_' + tier, start_date: sec(60), created: sec(60), metadata: {product: PRODUCT, tier}, items: {data: [{price: price(tier, extra.legacy)}]}, ...extra});
test('monthly revenue turns weekly plans into months and keeps old prices', () => {
  const s = C.subscriptionStats([sub('starter'), sub('plus'), sub('pro'), sub('plus', {legacy: true}), sub('plus', {livemode: false}), sub('plus', {metadata: {product: 'other', tier: 'plus'}}), sub('pro', {status: 'trialing'}), sub('plus', {status: 'past_due'}), sub('pro', {items: {data: [{price: {...price('pro'), unit_amount: 1}}]}})], NOW);
  assert.equal(s.mrrCents, Math.round((PLANS.starter.interval === 'week' ? 299 * 365.25 / 84 : PLANS.starter.cents) + 999 + 2099 + 1099)); assert.equal(s.members, 5); assert.equal(s.trialing, 1); assert.equal(s.problem, 1); assert.equal(s.unrecognized, 1); assert.equal(s.lifetimeCents, null); assert.equal(s.churn30, null, 'too few members to state a rate');
});
test('churn and lifetime value wait for enough members, then add up', () => {
  const many = [...Array(38).fill(0).map(() => sub('plus')), sub('plus', {status: 'canceled', ended_at: sec(10)}), sub('plus', {status: 'canceled', ended_at: sec(5)}), sub('plus', {status: 'canceled', ended_at: sec(50)})], s = C.subscriptionStats(many, NOW);
  assert.equal(s.lost30, 2); assert.equal(s.churn30, 2 / 40); assert.equal(s.lifetimeCents, 999 / (2 / 40));
});
test('past revenue is rebuilt from real dates and ends at the figure shown today', () => {
  const item = (t, start) => ({data: [{price: price(t), current_period_start: sec(start)}]});
  const subs = [sub('plus', {start_date: sec(40)}), sub('pro', {start_date: sec(10)}), sub('plus', {status: 'canceled', start_date: sec(80), ended_at: sec(20)}), sub('plus', {status: 'past_due', start_date: sec(60), items: item('plus', 5)}), sub('pro', {status: 'trialing', start_date: sec(30)}), sub('pro', {status: 'incomplete', start_date: sec(30)}), sub('plus', {livemode: false})];
  const h = C.revenueHistory(subs, NOW), on = d => h.find(x => x.day === iso(d).slice(0, 10)); assert.equal(h.length, 90); assert.equal(on(85).mrrCents, 0); assert.equal(on(70).mrrCents, 999); assert.equal(on(30).mrrCents, 999 * 3); assert.equal(on(15).mrrCents, 999 * 2); assert.equal(on(8).mrrCents, 999 * 2 + 2099); assert.equal(h.at(-1).mrrCents, C.subscriptionStats(subs, NOW).mrrCents); assert.equal(h.at(-1).mrrCents, 999 + 2099); assert.equal(h.at(-1).day, iso(0).slice(0, 10));
});
test('accounts, activity and return rates come from sign-in dates', () => {
  const a = C.accountStats([user(1, 0), user(10, 0), user(40, 35, {emailVerified: false, providerData: [{providerId: 'password'}]}), {metadata: {creationTime: iso(1)}, providerData: []}], NOW);
  assert.deepEqual([a.total, a.verified, a.active1, a.active30], [3, 2, 2, 2]); assert.deepEqual(a.providers, {Google: 2, Email: 1}); assert.equal(a.kept7.rate, null); assert.equal(a.kept7.joined, 2); assert.equal(a.created[iso(1).slice(0, 10)], 1);
  const kept = C.accountStats([...Array(15).fill(user(20, 1)), ...Array(5).fill(user(20, 19))], NOW).kept7; assert.equal(kept.rate, .75);
});
test('payments and refunds count web members only', () => {
  const p = C.paymentStats([{customer: 'a', livemode: true, status: 'paid', amount_paid: 999}, {customer: 'x', livemode: true, status: 'paid', amount_paid: 5000}, {customer: 'a', livemode: true, status: 'open', attempt_count: 2}, {customer: 'a', livemode: true, status: 'paid', amount_paid: 0}], [{status: 'succeeded', amount: 999, charge: {customer: 'a'}}, {status: 'succeeded', amount: 1, charge: {customer: 'x'}}, {status: 'pending', amount: 1, charge: {customer: 'a'}}], ['a']);
  assert.deepEqual(p, {payments: 1, paidCents: 999, failed: 1, refunds: 1, refundedCents: 999});
});
test('visits add up by step and page tests keep their versions apart', () => {
  const v = C.visitStats([{day: 'a', counts: {'event|visit': 100, 'event|signup_done': 5, 'source|visit|google': 70, 'test|line|a|visit': 50}}, {day: 'b', counts: {'event|visit': 50, 'test|line|b|visit': 40}}]);
  assert.equal(v.steps[0].count, 150); assert.equal(v.signupRate, 5 / 150); assert.deepEqual(v.tests.line, {a: {visit: 50}, b: {visit: 40}}); assert.equal(v.verdicts.line.status, 'too-early'); assert.equal(C.visitStats([]).signupRate, null); assert.equal(C.visitStats([{day: 'a', counts: {}}]).collected, false);
});
function setup() {
  const db = createFirestore(), record = (uid, extra) => ({uid, email: 'reader@example.test', emailVerified: true, disabled: false, tokensValidAfterTime: iso(400), metadata: {creationTime: iso(50), lastRefreshTime: iso(0)}, providerData: [{providerId: 'google.com'}], ...extra});
  const users = new Map([['own', record('own', {email: OWNER_EMAILS[0]})], ['fake', record('fake', {email: OWNER_EMAILS[0], emailVerified: false})], ['reader', record('reader')]]);
  const api = loadWith(path.join(__dirname, 'growth-report.js'), {...firebaseStubs(db, users), stripe: function () { throw Error('no key'); }}); return {db, api, call: (uid, data, token = {auth_time: Math.floor(Date.now() / 1000)}) => api._test.handler(data, uid ? {auth: {uid, token}} : {})};
}
test('only the verified owner gets figures, whatever the request claims', async () => {
  const s = setup(); await assert.rejects(s.call(null, {}), {code: 'unauthenticated'}); for (const uid of ['reader', 'fake', 'missing']) await assert.rejects(s.call(uid, {owner: true, days: 30}, {auth_time: Math.floor(Date.now() / 1000), owner: true, admin: true}), {code: 'permission-denied'}); assert.equal(s.db._writes, 0); await assert.rejects(s.call('own', {}, {}), {code: 'unauthenticated'});
});
test('a source that fails is marked unavailable instead of showing zero', async () => {
  const s = setup(), r = await s.call('own', {days: 7}); assert.equal(r.members.unavailable, true); assert.equal(r.payments.unavailable, true); assert.equal(r.accounts.total, 3); assert.equal(r.traffic.connected, false); assert.equal(r.visits.collected, false); assert.equal(r.visits.daily.length, 7); assert(!JSON.stringify(r).includes('@'), 'no addresses leave the server');
});
test('without the Stripe secret the report says so and never asks Stripe', async () => {
  process.env.FYNX_DASHBOARD_BILLING = 'off'; try { const s = setup(), r = await s.call('own', {days: 7}); assert.deepEqual(r.members, {connected: false}); assert.deepEqual(r.payments, {connected: false}); assert.equal(r.accounts.total, 3); } finally { delete process.env.FYNX_DASHBOARD_BILLING; }
});
test('Cloudflare is optional and errors are not turned into numbers', async () => {
  const {api} = setup(), env = {FYNX_CLOUDFLARE_ZONES: 'a'.repeat(32) + ',' + 'b'.repeat(32), CLOUDFLARE_ANALYTICS_TOKEN: 't'}, zone = n => ({httpRequests1dGroups: [{dimensions: {date: '2027-01-19'}, sum: {pageViews: n, requests: n * 9}, uniq: {uniques: 1}}]});
  assert.deepEqual(await api._test.cloudflare(NOW, null, {}), {connected: false}); const ok = await api._test.cloudflare(NOW, async () => ({ok: true, json: async () => ({data: {viewer: {zones: [zone(10), zone(5)]}}})}), env); assert.equal(ok.pageviews, 15); assert.equal(Object.hasOwn(ok, 'uniques'), false, 'daily uniques cannot be added up');
  await assert.rejects(api._test.cloudflare(NOW, async () => ({ok: true, json: async () => ({errors: [{}]})}), env)); await assert.rejects(api._test.pages(async () => ({data: [{id: 'x'}], has_more: true}), {}, 3), /Incomplete/);
});
test('observations need enough data', () => { assert.deepEqual(C.insights({visits: C.visitStats([{day: 'a', counts: {'event|visit': 5, 'event|signup_open': 4}}]), accounts: {total: 3, verified: 1}, members: {problem: 0, ending: 0}}), []); assert.match(C.insights({visits: C.visitStats([{day: 'a', counts: {'event|visit': 900, 'event|signup_open': 100, 'event|signup_done': 20}}])})[0], /20 of 100/); });
