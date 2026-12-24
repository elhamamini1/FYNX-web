'use strict';
// One free trial per person: by mailbox before checkout, and by card once Stripe has it. Only one-way hashes are kept.
// A refused trial is cancelled before any charge. Runs only while an approved trial exists (consumer-offers.cjs).
const {createHash} = require('node:crypto'), mailbox = require('./mailbox.cjs'), {OFFERS, trialAccepted} = require('./consumer-offers.cjs');
const key = (kind, value) => createHash('sha256').update('fynx-trial-v1\0' + kind + '\0' + value).digest('hex'), uses = db => db.collection('fynxTrialUses');
async function mailboxFree(db, uid, email) { const box = mailbox(email); if (!box) return false; const used = (await uses(db).doc(key('mail', box)).get()).data(); return !used || used.uid === uid; }
async function reviewTrials(db, stripe, {uid, customer, email, product, offers = OFFERS, now = Date.now()}) {
  if (!offers.some(o => o.approved === true && o.kind === 'trial')) return null;
  const page = await stripe.subscriptions.list({customer, status: 'trialing', limit: 10}); let result = null;
  for (const sub of page.data) {
    if (sub.metadata?.product !== product || sub.metadata.fynx_uid !== uid || !trialAccepted(sub, now, offers)) continue;
    const pm = typeof sub.default_payment_method === 'string' ? await stripe.paymentMethods.retrieve(sub.default_payment_method) : sub.default_payment_method, print = pm?.card?.fingerprint;
    const refs = [mailbox(email) && uses(db).doc(key('mail', mailbox(email))), print && uses(db).doc(key('card', print))].filter(Boolean);
    const allowed = await db.runTransaction(async tx => { const found = []; for (const ref of refs) found.push((await tx.get(ref)).data()); if (found.some(x => x && x.uid !== uid)) return false; refs.forEach((ref, i) => { if (!found[i]) tx.set(ref, {uid, at: now}); }); return true; });
    if (!allowed) { await stripe.subscriptions.cancel(sub.id); result = 'refused'; } else result ||= 'recorded';
  }
  return result;
}
module.exports = {mailboxFree, reviewTrials, key};
