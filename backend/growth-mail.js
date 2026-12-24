'use strict';
const functions = require('firebase-functions/v1'), logger = require('firebase-functions/logger'), admin = require('firebase-admin');
const {randomBytes, timingSafeEqual} = require('node:crypto');
const {nextMessage, compose, readStories, DAY} = require('./growth-mail-core.cjs');
const contacts = () => admin.firestore().collection('fynxGrowthContacts');
const fail = (code, message) => { throw new functions.https.HttpsError(code, message); };
const WORDING = 'tips-weekly-2026-12';
const settings = (env = process.env) => ({on: env.FYNX_LIFECYCLE_MAIL === 'on', address: String(env.FYNX_MAIL_POSTAL_ADDRESS || '').trim(), limit: Math.min(Math.max(Number(env.FYNX_MAIL_DAILY_LIMIT) || 100, 1), 2000), domain: env.FYNX_MAIL_DOMAIN || 'mail.fynxfunded.com'});

// The signed-in reader's own choice. No address is stored; it is read from the account when an email is sent.
async function consentHandler(data, context) {
  if (!context.auth) fail('unauthenticated', 'Sign in to choose your emails.');
  const uid = context.auth.uid, ref = contacts().doc(uid);
  if (data?.action === 'read') return {consent: (await ref.get()).data()?.consent === true};
  if (data?.action !== 'set' || typeof data.consent !== 'boolean') fail('invalid-argument', 'Choose yes or no.');
  const user = await admin.auth().getUser(uid); if (user.disabled) fail('permission-denied', 'This account is disabled.');
  if (data.consent && (!user.email || user.emailVerified !== true)) fail('failed-precondition', 'Confirm your email address first.');
  return admin.firestore().runTransaction(async tx => {
    const old = (await tx.get(ref)).data() || {}, now = Date.now();
    if (old.consent === data.consent) return {consent: data.consent};
    // A second yes does not restart the welcome series.
    tx.set(ref, {consent: data.consent, changedAt: now, wording: WORDING, stop: old.stop || randomBytes(24).toString('hex'), ...(data.consent && !old.consentAt ? {consentAt: now, sent: {}} : {})}, {merge: true});
    return {consent: data.consent};
  });
}
const page = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} | FYNX</title><style>body{margin:0;padding:48px 20px;font:17px/1.55 Inter,system-ui,sans-serif;color:#111815;background:#fff}main{max-width:480px;margin:auto}h1{font-size:26px;line-height:1.25}button{min-height:48px;padding:0 22px;border:0;border-radius:5px;background:#174c3b;color:#fff;font:600 16px Inter,system-ui,sans-serif;cursor:pointer}a{color:#174c3b}</style></head><body><main><h1>${title}</h1>${body}</main></body></html>`;
// Works without signing in. Opening the link only shows a button, so a mail scanner cannot unsubscribe anyone;
// mail apps use the one-click POST.
async function stopHandler(req, res) {
  res.set('Cache-Control', 'no-store'); res.set('Referrer-Policy', 'no-referrer'); res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'");
  const uid = String(req.query?.u || ''), key = String(req.query?.k || ''), bad = () => res.status(400).send(page('This link is not complete', '<p>Open the link from your latest FYNX email, or change your choice in <a href="https://fynxnews.com/preferences">Preferences</a>.</p>'));
  if (!['GET', 'POST'].includes(req.method)) return res.status(405).end();
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid) || !/^[a-f0-9]{48}$/.test(key)) return bad();
  const ref = contacts().doc(uid), stop = (await ref.get()).data()?.stop;
  if (typeof stop !== 'string' || stop.length !== key.length || !timingSafeEqual(Buffer.from(stop), Buffer.from(key))) return bad();
  if (req.method === 'GET') return res.status(200).send(page('Stop FYNX emails?', `<p>You will stop getting tips and the weekly email. Receipts and account messages still arrive.</p><form method="post" action="?u=${uid}&amp;k=${key}"><button type="submit">Stop emails</button></form>`));
  await ref.set({consent: false, changedAt: Date.now()}, {merge: true});
  return res.status(200).send(page('You will not get more of these emails', '<p>You can turn them on again in <a href="https://fynxnews.com/preferences">Preferences</a>.</p>'));
}
async function send(user, message, stopUrl, cfg, fetcher) {
  const body = new URLSearchParams({from: `FYNX <notifications@${cfg.domain}>`, to: user.email, subject: message.subject, text: message.text, html: message.html, 'h:List-Unsubscribe': `<${stopUrl}>`, 'h:List-Unsubscribe-Post': 'List-Unsubscribe=One-Click', 'h:Reply-To': 'support@fynxfinanceworld.com', 'o:tag': 'fynx-growth', 'o:tracking': 'no'});
  const response = await fetcher(`https://api.mailgun.net/v3/${cfg.domain}/messages`, {method: 'POST', headers: {Authorization: 'Basic ' + Buffer.from('api:' + process.env.MAILGUN_API_KEY).toString('base64')}, body, signal: AbortSignal.timeout(15000)});
  if (!response.ok) throw Error('Mail provider ' + response.status);
}
async function run({now = Date.now(), fetcher = fetch, cfg = settings()} = {}) {
  const result = {checked: 0, sent: 0, failed: 0};
  if (!cfg.on || cfg.address.length < 10) return {...result, off: true};
  const db = admin.firestore(), dayRef = db.collection('fynxGrowthMailDays').doc(new Date(now).toISOString().slice(0, 10)); let used = (await dayRef.get()).data()?.sent || 0, stories = [];
  const weekly = new Date(now).getUTCDay() === 1;
  if (weekly) try { const r = await fetcher('https://fynxnews.com/intelligence/news-sitemap.xml', {signal: AbortSignal.timeout(15000)}); if (r.ok) stories = readStories(await r.text(), now); } catch { /* No stories, no weekly email. */ }
  const list = await contacts().where('consent', '==', true).get();
  for (const snap of list.docs) {
    if (used >= cfg.limit) break; result.checked++; let id = null;
    try {
      const uid = snap.id, user = await admin.auth().getUser(uid), billing = (await db.collection('fynxConsumerLive').doc(uid).get()).data() || {};
      const person = {verified: user.emailVerified === true && !!user.email, disabled: user.disabled, paid: !!billing.billingTier, checkoutAt: billing.checkoutAttempt?.session ? billing.checkoutAttempt.at : NaN, lastActive: Date.parse(user.metadata?.lastRefreshTime || user.metadata?.lastSignInTime || '')};
      // Record before sending. If the provider's answer is lost, the reader misses one email instead of getting it twice.
      const claim = await db.runTransaction(async tx => { const c = (await tx.get(snap.ref)).data(), next = nextMessage(person, c, now, {weekly: weekly && stories.length >= 3}); if (!next) return null; tx.set(snap.ref, {sent: {[next]: now}}, {merge: true}); return {next, stop: c.stop}; });
      if (!claim) continue; id = claim.next;
      const stopUrl = `https://us-central1-fynx-c7a28.cloudfunctions.net/webMailStop?u=${uid}&k=${claim.stop}`;
      await send(user, compose(id, {stopUrl, address: cfg.address, stories}), stopUrl, cfg, fetcher); used++; result.sent++;
      await dayRef.set({sent: admin.firestore.FieldValue.increment(1), kinds: {[id]: admin.firestore.FieldValue.increment(1)}}, {merge: true});
    } catch (error) {
      if (error?.code === 'auth/user-not-found') { await snap.ref.delete(); continue; }
      result.failed++; logger.warn('FYNX growth email not sent', {message: id || 'none'});
      if (result.failed >= 10 && !result.sent) break;
    }
  }
  logger.info('FYNX growth email run', result); return result;
}
// Account deletion removes the email choice and history.
const forget = user => contacts().doc(user.uid).delete();
exports.webMailConsent = functions.runWith({timeoutSeconds: 20, memory: '256MB', maxInstances: 2}).https.onCall(consentHandler);
exports.webMailStop = functions.runWith({timeoutSeconds: 20, memory: '256MB', maxInstances: 2}).https.onRequest(stopHandler);
exports.growthMailDelivery = functions.runWith({secrets: ['MAILGUN_API_KEY'], timeoutSeconds: 300, memory: '256MB', maxInstances: 1}).pubsub.schedule('30 14 * * *').timeZone('Etc/UTC').onRun(() => run());
exports.growthMailForget = functions.runWith({timeoutSeconds: 30, memory: '256MB', maxInstances: 1}).auth.user().onDelete(forget);
exports._test = {consentHandler, stopHandler, run, settings, forget, DAY};
