'use strict';
// Invitations. An invitation counts once a new, confirmed account is still in use days later. No reward is given:
// rewards with a money value need the owner's approval first (docs/growth/8-invites.md).
const functions = require('firebase-functions/v1'), logger = require('firebase-functions/logger'), admin = require('firebase-admin'), {randomInt} = require('node:crypto');
const DAY = 86400000, NEW_ACCOUNT_DAYS = 7, CONFIRM_DAYS = 7, RETURN_DAYS = 3, EXPIRE_DAYS = 45, DAILY_LIMIT = 20, LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789', CODE = /^[a-hjkmnp-z2-9]{10}$/;
const fail = (code, message) => { throw new functions.https.HttpsError(code, message); };
const db = () => admin.firestore(), people = () => db().collection('fynxInviters'), codes = () => db().collection('fynxInviteCodes'), invites = () => db().collection('fynxInvites'), totals = () => db().collection('fynxGrowthTotals').doc('invites');
const newCode = () => Array.from({length: 10}, () => LETTERS[randomInt(LETTERS.length)]).join('');
// One mailbox can have many spellings: capitals, +tags, and dots at Gmail.
function mailbox(email) { let [name, host] = String(email || '').trim().toLowerCase().split('@'); if (!host) return ''; if (host === 'googlemail.com') host = 'gmail.com'; name = name.split('+')[0]; return (host === 'gmail.com' ? name.replace(/\./g, '') : name) + '@' + host; }
async function account(context) {
  if (!context.auth) fail('unauthenticated', 'Sign in first.');
  const user = await admin.auth().getUser(context.auth.uid); if (user.disabled) fail('permission-denied', 'This account is disabled.');
  if (!user.email || user.emailVerified !== true) fail('failed-precondition', 'Confirm your email address first.'); return user;
}
async function status(uid) {
  for (let i = 0; i < 4; i++) {
    const code = newCode(), result = await db().runTransaction(async tx => { const mine = await tx.get(people().doc(uid)), taken = await tx.get(codes().doc(code)); if (mine.data()?.code) return mine.data(); if (taken.exists) return null; tx.set(codes().doc(code), {uid, at: Date.now()}); const next = {code, joined: 0, confirmed: 0}; tx.set(people().doc(uid), next, {merge: true}); return next; });
    if (result) return {code: result.code, joined: result.joined || 0, confirmed: result.confirmed || 0};
  }
  fail('unavailable', 'Try again.');
}
async function claim(user, code, now) {
  if (!CODE.test(code)) return {result: 'invalid'};
  if (now - Date.parse(user.metadata.creationTime) > NEW_ACCOUNT_DAYS * DAY) return {result: 'existing-account'};
  const owner = (await codes().doc(code).get()).data()?.uid; if (!owner) return {result: 'invalid'}; if (owner === user.uid) return {result: 'own'};
  let inviter; try { inviter = await admin.auth().getUser(owner); } catch (error) { if (error?.code === 'auth/user-not-found') return {result: 'invalid'}; throw error; }
  if (inviter.disabled) return {result: 'invalid'}; if (mailbox(inviter.email) === mailbox(user.email)) return {result: 'own'};
  const today = new Date(now).toISOString().slice(0, 10);
  return db().runTransaction(async tx => {
    const mine = await tx.get(invites().doc(user.uid)), other = await tx.get(invites().doc(owner)), from = (await tx.get(people().doc(owner))).data() || {}, used = from.day === today ? from.dayCount || 0 : 0;
    if (mine.exists) return {result: 'already'}; if (other.data()?.inviter === user.uid) return {result: 'own'}; if (used >= DAILY_LIMIT) return {result: 'limit'};
    const inc = admin.firestore.FieldValue.increment(1); tx.set(invites().doc(user.uid), {inviter: owner, at: now, state: 'joined'}); tx.set(people().doc(owner), {joined: inc, day: today, dayCount: used + 1}, {merge: true}); tx.set(totals(), {joined: inc}, {merge: true}); return {result: 'joined'};
  });
}
async function handler(data, context) {
  const user = await account(context); if (data?.action === 'status') return status(user.uid); if (data?.action === 'claim') return claim(user, String(data.code || '').toLowerCase(), Date.now()); fail('invalid-argument', 'Unknown request.');
}
// Once a day: an invitation is confirmed when the new reader came back at least three days after joining.
async function review(now = Date.now()) {
  const result = {checked: 0, confirmed: 0, closed: 0}, list = await invites().where('state', '==', 'joined').get();
  for (const snap of list.docs) {
    const invite = snap.data(); if (now - invite.at < CONFIRM_DAYS * DAY) continue; result.checked++;
    try {
      let user = null; try { user = await admin.auth().getUser(snap.id); } catch (error) { if (error?.code !== 'auth/user-not-found') throw error; }
      const seen = Date.parse(user?.metadata?.lastRefreshTime || user?.metadata?.lastSignInTime || ''), good = user && !user.disabled && user.emailVerified && seen - Date.parse(user.metadata.creationTime) >= RETURN_DAYS * DAY;
      if (!good && user && now - invite.at < EXPIRE_DAYS * DAY) continue;
      await db().runTransaction(async tx => { const now2 = (await tx.get(snap.ref)).data(), inviter = invite.inviter ? await tx.get(people().doc(invite.inviter)) : null; if (now2?.state !== 'joined') return; const inc = admin.firestore.FieldValue.increment(1); tx.set(snap.ref, {state: good ? 'confirmed' : 'closed', doneAt: now}, {merge: true}); if (good) { if (inviter?.exists) tx.set(inviter.ref, {confirmed: inc}, {merge: true}); tx.set(totals(), {confirmed: inc}, {merge: true}); } });
      result[good ? 'confirmed' : 'closed']++;
    } catch { logger.warn('FYNX invitation not reviewed'); }
  }
  logger.info('FYNX invitation review', result); return result;
}
// Deleting an account removes its code, its counts and the link between the two people.
async function forget(user) {
  const mine = (await people().doc(user.uid).get()).data(); if (mine?.code) await codes().doc(mine.code).delete(); await people().doc(user.uid).delete(); await invites().doc(user.uid).delete();
  for (const snap of (await invites().where('inviter', '==', user.uid).get()).docs) await snap.ref.set({inviter: null}, {merge: true});
}
exports.webInvite = functions.runWith({timeoutSeconds: 20, memory: '256MB', maxInstances: 2}).https.onCall(handler);
exports.growthInviteReview = functions.runWith({timeoutSeconds: 300, memory: '256MB', maxInstances: 1}).pubsub.schedule('20 6 * * *').timeZone('Etc/UTC').onRun(() => review());
exports.growthInviteForget = functions.runWith({timeoutSeconds: 60, memory: '256MB', maxInstances: 1}).auth.user().onDelete(forget);
exports._test = {handler, claim, review, forget, mailbox, CODE, DAY};
