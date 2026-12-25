#!/usr/bin/env node
'use strict';
// Creates the three missing Stripe prices. Creating a price charges nobody and puts nothing on sale.
//   STRIPE_KEY=sk_test_… node ops/create-consumer-prices.cjs            test mode, for a rehearsal
//   STRIPE_KEY=sk_live_… node ops/create-consumer-prices.cjs --live     live mode, after the owner's approval
// Running it again finds the same prices instead of making new ones. The key is read from the environment and never printed.
const {PROPOSED} = require('../backend/consumer-catalog.cjs'), {PLANS} = require('../backend/consumer-core.cjs');
async function createPrices(stripe, {live}) {
  const out = {};
  for (const p of PROPOSED.prices.filter(x => !x.price)) {
    const lookup = `fynx_${p.tier}_${p.interval}_${PROPOSED.id}`, found = (await stripe.prices.list({lookup_keys: [lookup], limit: 1})).data[0];
    let price = found; if (!price) { const name = 'FYNX ' + PLANS[p.tier].name, product = await stripe.products.create({name, metadata: {product: live ? 'fynx_consumer_live' : 'fynx_consumer_test', tier: p.tier}}, {idempotencyKey: lookup + '-product'}); price = await stripe.prices.create({product: product.id, currency: 'usd', unit_amount: p.cents, recurring: {interval: p.interval, usage_type: 'licensed'}, lookup_key: lookup, nickname: `${name}, ${p.interval}ly`}, {idempotencyKey: lookup}); }
    if (price.unit_amount !== p.cents || price.currency !== 'usd' || price.recurring?.interval !== p.interval || price.livemode !== live) throw Error('Stripe returned a different price for ' + lookup);
    out[`${p.tier}.${p.interval}`] = price.id;
  }
  return out;
}
module.exports = {createPrices};
if (require.main === module) (async () => {
  const key = process.env.STRIPE_KEY || '', live = process.argv.includes('--live'); if (!(live ? /^(sk|rk)_live_/ : /^(sk|rk)_test_/).test(key)) throw Error(live ? 'Set STRIPE_KEY to a live key.' : 'Set STRIPE_KEY to a test key, or add --live after approval.');
  const ids = await createPrices(new (require('../backend/node_modules/stripe'))(key), {live}); console.log(Object.entries(ids).map(([k, v]) => `${k}=${v}`).join(' ')); console.log(live ? '\nUse these with ops/activate-consumer-catalog.cjs.' : '\nTest prices only. They cannot be used on the live site.');
})().catch(error => { console.error(error.message); process.exit(1); });
