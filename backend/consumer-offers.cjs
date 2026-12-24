'use strict';
// Trials and introductory discounts for web memberships. Everything here is OFF. An offer runs only when the owner
// has approved it in a reviewed change that sets approved to true, with its dates. Prices are never defined here.
//   {id:'intro-1',approved:false,kind:'coupon',tiers:['plus','pro'],coupon:'<Stripe coupon ID>',starts:'…',ends:'…'}
// The 7-day trial below is ready and switched off. The dates are placeholders for the owner to choose.
const OFFERS = Object.freeze([{id: 'trial-7', approved: false, kind: 'trial', tiers: ['starter', 'plus'], days: 7, starts: '2027-01-15', ends: '2027-04-15'}]);
const DAY = /^\d{4}-\d{2}-\d{2}$/, TIERS = ['starter', 'plus', 'pro'];
function valid(offer) {
  return !!offer && /^[a-z0-9-]{3,40}$/.test(offer.id || '') && offer.approved === true && Array.isArray(offer.tiers) && offer.tiers.length > 0 && offer.tiers.every(t => TIERS.includes(t))
    && DAY.test(offer.starts || '') && DAY.test(offer.ends || '') && offer.starts < offer.ends
    && (offer.kind === 'trial' ? Number.isInteger(offer.days) && offer.days >= 1 && offer.days <= 30 : offer.kind === 'coupon' && /^[A-Za-z0-9_-]{3,64}$/.test(offer.coupon || ''));
}
// One offer per customer, for their first FYNX membership only.
function offerFor({tier, previousSubscriptions, now = Date.now(), offers = OFFERS}) {
  if (!Array.isArray(previousSubscriptions) || previousSubscriptions.length) return null;
  const today = new Date(now).toISOString().slice(0, 10);
  return offers.find(o => valid(o) && o.tiers.includes(tier) && o.starts <= today && today < o.ends) || null;
}
// Extra Stripe Checkout fields. A trial still asks for a card and says when the first charge happens.
function checkoutFields(offer) {
  if (!valid(offer)) return {};
  return offer.kind === 'trial' ? {subscription_data: {trial_period_days: offer.days, trial_settings: {end_behavior: {missing_payment_method: 'cancel'}}}, payment_method_collection: 'always'} : {discounts: [{coupon: offer.coupon}]};
}
// A trialing subscription opens access only if it came from an approved trial of that exact plan.
const trialAccepted = (sub, now = Date.now(), offers = OFFERS) => sub?.status === 'trialing' && Number.isFinite(sub.trial_end) && sub.trial_end * 1000 > now
  && offers.some(o => valid(o) && o.kind === 'trial' && o.id === sub.metadata?.offer && o.tiers.includes(sub.metadata?.tier));
// What the plans page may announce today. Eligibility is still decided at checkout.
const announced = (now = Date.now(), offers = OFFERS) => { const today = new Date(now).toISOString().slice(0, 10); return offers.filter(o => valid(o) && o.starts <= today && today < o.ends).map(o => ({kind: o.kind, tiers: o.tiers, ...(o.kind === 'trial' ? {days: o.days} : {})})); };
module.exports = {OFFERS, announced, valid, offerFor, checkoutFields, trialAccepted};
