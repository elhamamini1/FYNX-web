'use strict';
// Every web membership price. The shop sells ONE catalog at a time. "proposed" is waiting for the owner's approval and
// cannot be sold: it needs approved:true and a real Stripe price ID on every line. Turn it on with
// ops/activate-consumer-catalog.cjs, never by hand. Members keep the price they joined at, because a price that was
// ever sold stays in the list that access checks recognise.
const line = (tier, interval, cents, price) => Object.freeze({tier, interval, cents, price});
const CURRENT = Object.freeze({id: 'web-202612', approved: true, prices: Object.freeze([
  line('starter', 'week', 299, 'price_1UmIRTKF1DV2t1wMy3XB06Gw'), line('plus', 'month', 999, 'price_1UmIRUKF1DV2t1wMz83EX5oY'), line('pro', 'month', 2099, 'price_1UmIRVKF1DV2t1wMpmR9ay95')])});
const PROPOSED = Object.freeze({id: 'web-202701', approved: false, prices: Object.freeze([
  line('starter', 'month', 599, null), line('starter', 'year', 5999, null),
  line('plus', 'month', 999, 'price_1UmIRUKF1DV2t1wMz83EX5oY'), line('plus', 'year', 9999, null),
  line('pro', 'month', 2099, 'price_1UmIRVKF1DV2t1wMpmR9ay95')])});
const LEGACY = Object.freeze([line('starter', 'month', 599, 'price_1UKRLQKF1DV2t1wM2UGmB0Y6'), line('plus', 'month', 1099, 'price_1UKRMFKF1DV2t1wMgCkO7SlM'), line('pro', 'month', 3099, 'price_1UKRN0KF1DV2t1wM1yPmZJ6L')]);
const ID = /^price_[A-Za-z0-9]{8,}$/, INTERVALS = ['week', 'month', 'year'];
const sellable = c => c?.approved === true && /^web-\d{6}$/.test(c.id) && c.prices.length > 0 && c.prices.every(p => ID.test(p.price || '') && Number.isInteger(p.cents) && p.cents > 0 && INTERVALS.includes(p.interval))
  && new Set(c.prices.map(p => p.price)).size === c.prices.length && new Set(c.prices.map(p => p.tier + p.interval)).size === c.prices.length;
function build({current = CURRENT, proposed = PROPOSED, legacy = LEGACY} = {}) {
  const active = sellable(proposed) ? proposed : current, sold = [...current.prices, ...(proposed.prices.filter(p => ID.test(p.price || '')))];
  const matches = (price, list) => list.some(p => price?.id === p.price && price.livemode === true && price.currency === 'usd' && price.unit_amount === p.cents && price.type === 'recurring' && price.recurring?.interval === p.interval && price.recurring.interval_count === 1 && price.recurring.usage_type === 'licensed');
  return {active, legacy,
    // Recognises prices sold now or earlier in this list; old monthly prices are asked for separately.
    recognised: (price, tier, old = false) => matches(price, (old ? legacy : sold).filter(p => p.tier === tier)),
    // The price a checkout may use. Without an interval: the plan's only price, or monthly when there is a choice.
    offered(tier, interval) { const mine = active.prices.filter(p => p.tier === tier); if (interval === undefined) return mine.length === 1 ? mine[0] : mine.find(p => p.interval === 'month') || null; return mine.find(p => p.interval === interval) || null; }};
}
module.exports = {...build(), build, sellable, CURRENT, PROPOSED, LEGACY};
