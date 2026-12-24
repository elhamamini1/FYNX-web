'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict');
const {build, sellable, active, CURRENT, PROPOSED, LEGACY} = require('./consumer-catalog.cjs'), {createFirestore} = require('./test-support/memory-firestore.cjs'), {reviewTrials, mailboxFree} = require('./consumer-trials.cjs');
const real = p => ({id: p.price, livemode: true, currency: 'usd', type: 'recurring', unit_amount: p.cents, recurring: {interval: p.interval, interval_count: 1, usage_type: 'licensed'}});
const filled = {...PROPOSED, approved: true, prices: PROPOSED.prices.map((p, i) => ({...p, price: p.price || 'price_newprice' + i}))};
test('the live prices stay on sale until the owner approves and every Stripe price exists', () => {
  const waiting = {...PROPOSED, approved: false, prices: PROPOSED.prices.map(p => p.interval === 'year' ? {...p, price: null} : p)}; assert.equal(active.id, sellable(PROPOSED) ? PROPOSED.id : CURRENT.id); assert.equal(build({proposed: waiting}).active, CURRENT); assert.equal(sellable({...waiting, approved: true}), false, 'approval alone is not enough'); assert.equal(sellable({...filled, approved: false}), false); assert.equal(sellable(filled), true); assert.equal(sellable({...filled, prices: [...filled.prices, filled.prices[0]]}), false);
});
test('the proposed prices are the ones the owner asked for', () => { const cents = (t, i) => PROPOSED.prices.find(p => p.tier === t && p.interval === i)?.cents; assert.deepEqual([cents('starter', 'month'), cents('starter', 'year'), cents('plus', 'month'), cents('plus', 'year')], [599, 5999, 999, 9999]); });
test('after the change new members get the new prices and existing members keep theirs', () => {
  const next = build({proposed: filled}); assert.equal(next.active.id, 'web-202701'); assert.equal(next.offered('starter').interval, 'month'); assert.equal(next.offered('starter', 'year').cents, 5999); assert.equal(next.offered('starter', 'week'), null, 'the weekly plan is no longer sold'); assert.equal(next.offered('pro', 'year'), null);
  for (const p of [...CURRENT.prices, ...filled.prices]) assert.equal(next.recognised(real(p), p.tier), true, p.tier + p.interval); for (const p of LEGACY) assert.equal(next.recognised(real(p), p.tier, true), true);
  const plus = filled.prices.find(p => p.tier === 'plus' && p.interval === 'year'); assert.equal(next.recognised(real(plus), 'pro'), false); assert.equal(next.recognised({...real(plus), unit_amount: 1}, 'plus'), false); assert.equal(next.recognised({...real(plus), livemode: false}, 'plus'), false);
});
const offers = [{id: 'trial-7', approved: true, kind: 'trial', tiers: ['plus'], days: 7, starts: '2027-01-01', ends: '2028-01-01'}], now = Date.parse('2027-02-01T00:00:00Z');
function shop() { const subs = [], cancelled = []; return {subs, cancelled, subscriptions: {list: async ({customer}) => ({data: subs.filter(x => x.customer === customer && x.status === 'trialing')}), cancel: async id => { cancelled.push(id); subs.find(x => x.id === id).status = 'canceled'; }}, paymentMethods: {retrieve: async id => ({card: {fingerprint: id.split('_')[1]}})}}; }
const trial = (uid, card) => ({id: 'sub_' + uid, customer: 'cus_' + uid, status: 'trialing', trial_end: now / 1000 + 500000, default_payment_method: 'pm_' + card + '_' + uid, metadata: {product: 'p', fynx_uid: uid, tier: 'plus', offer: 'trial-7'}});
test('one trial per card and mailbox; a second is cancelled before any charge', async () => {
  const db = createFirestore(), s = shop(), check = (uid, email) => reviewTrials(db, s, {uid, customer: 'cus_' + uid, email, product: 'p', offers, now});
  s.subs.push(trial('a', 'visa1')); assert.equal(await check('a', 'jane.doe@gmail.com'), 'recorded'); assert.equal(await check('a', 'jane.doe@gmail.com'), 'recorded', 'a repeated Stripe message changes nothing');
  s.subs.push(trial('b', 'visa1')); assert.equal(await check('b', 'other@example.test'), 'refused'); assert.deepEqual(s.cancelled, ['sub_b']);
  assert.equal(await mailboxFree(db, 'c', 'JaneDoe+new@googlemail.com'), false); assert.equal(await mailboxFree(db, 'a', 'jane.doe@gmail.com'), true); assert.equal(await mailboxFree(db, 'c', 'new@example.test'), true); assert(!JSON.stringify([...db._data]).match(/jane|visa1/), 'only hashes are stored');
});
test('with no approved trial Stripe is not even asked', async () => { assert.equal(await reviewTrials(null, null, {uid: 'a', customer: 'c', email: 'x', product: 'p'}), null); });
