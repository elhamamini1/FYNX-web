'use strict';
/* Research alerts and the publishing clock (part of the separate "growth" Firebase codebase).
 *   webResearchAlerts       a signed-in reader chooses publications and channels
 *   researchAlertDelivery   every 5 minutes: one notification per reader and report, after the report is on the website
 *   notebookAlertDelivery   checks explicitly opted-in one-time notebook conditions on delayed quotes
 *   researchAlertsForget    removes the choice when an account is deleted
 *   researchClock           starts the GitHub publishing workflow at the right New York time
 * Email and browser delivery use the existing notification queue, so its opt-ins, quiet hours and limits still apply. */
const functions = require('firebase-functions/v1'), logger = require('firebase-functions/logger'), admin = require('firebase-admin');
const PRODUCTS = Object.freeze({'morning-note': 'Morning Note', 'midday-brief': 'Midday Market Brief', 'closing-note': 'Closing Note', 'weekly-outlook': 'Weekly Global Outlook', 'monthly-strategy': 'Monthly Global Strategy', 'special-reports': 'Special Research Report'});
const INDEX = 'https://fynxnews.com/research/data/index.json', ID = /^(?:morning-note|midday-brief|closing-note|weekly-outlook|monthly-strategy|special-reports)\/\d{4}-\d\d-\d\d(?:-[a-z]+)?$/, FRESH = 6 * 36e5;
const followers = () => admin.firestore().collection('fynxResearchFollowers'), sent = () => admin.firestore().collection('fynxResearchAlerts');
const fail = (code, message) => { throw new functions.https.HttpsError(code, message); };
const notebook = require('./notebook-alerts.cjs')({admin, fail});
const mask = email => email.replace(/^(.{1,2})[^@]*(@.*)$/, '$1…$2');

async function alertsHandler(data, context) {
  if (!context.auth) fail('unauthenticated', 'Sign in to choose research alerts.');
  const uid = context.auth.uid, ref = followers().doc(uid), user = await admin.auth().getUser(uid); if (user.disabled) fail('permission-denied', 'This account is disabled.');
  if (['notebookRead','notebookSet','notebookDelete'].includes(data?.action)) {
    if (context.auth.token?.firebase?.sign_in_provider === 'anonymous') fail('unauthenticated', 'Sign in to save notebook alerts.');
    return notebook.handle(data, uid, user);
  }
  const prefs = (await admin.firestore().doc(`users/${uid}/account/notificationPreferences`).get()).data() || {}, verified = user.emailVerified === true && !!user.email;
  const view = d => ({products: d?.products || [], email: d?.email === true, push: d?.push === true, address: verified ? mask(user.email) : null, emailReady: verified && prefs.emailEnabled === true, pushReady: prefs.pushEnabled === true});
  if (data?.action === 'read') return view((await ref.get()).data());
  if (data?.action !== 'set' || !Array.isArray(data.products) || data.products.length > 6 || data.products.some(p => !Object.hasOwn(PRODUCTS, p)) || typeof data.email !== 'boolean' || typeof data.push !== 'boolean') fail('invalid-argument', 'Choose publications from the list.');
  if (data.email && !verified) fail('failed-precondition', 'Confirm your email address first.');
  if (data.email && prefs.emailEnabled !== true) fail('failed-precondition', 'Turn on email alerts in your notification settings first.');
  const next = {products: [...new Set(data.products)], email: data.email, push: data.push, updatedAt: Date.now()};
  if (next.products.length) await ref.set(next); else await ref.delete();
  return view(next);
}

const idOf = report => ('research-' + report.id).replace(/[^A-Za-z0-9_-]/g, '-');
function notification(report, uid, follower) {
  return {userId: uid, category: 'market_research', kind: 'research', title: `${PRODUCTS[report.product]}: ${report.headline}`.slice(0, 140), message: (report.points || []).slice(0, 3).join(' ').slice(0, 560), source: 'FYNX Research', sourceUrl: '/research/' + report.id, link: '/research/' + report.id, deliveryChannels: ['email', 'push'].filter(c => follower[c] === true), read: false, archived: false};
}
/* A report is sent once. Each reader's notification has a fixed id, so a repeated or interrupted run cannot send it twice. */
async function deliver({now = Date.now(), fetcher = fetch, page = 300} = {}) {
  const response = await fetcher(INDEX, {headers: {Accept: 'application/json'}, signal: AbortSignal.timeout(15000)}); if (!response.ok) throw Error('Research index HTTP ' + response.status);
  const reports = ((await response.json()).reports || []).filter(r => ID.test(r?.id) && r.status === 'published' && Object.hasOwn(PRODUCTS, r.product) && typeof r.headline === 'string' && now - Date.parse(r.publishedAt) >= 0 && now - Date.parse(r.publishedAt) < FRESH), out = {reports: 0, notified: 0};
  for (const report of reports.sort((a, b) => a.publishedAt.localeCompare(b.publishedAt))) {
    const mark = sent().doc(idOf(report)); let state = (await mark.get()).data() || {}; if (state.done) continue; out.reports++;
    for (let round = 0; round < 20; round++) {
      let query = followers().where('products', 'array-contains', report.product).orderBy(admin.firestore.FieldPath.documentId()).limit(page); if (state.after) query = query.startAfter(state.after);
      const list = await query.get();
      for (const doc of list.docs) { try { await admin.firestore().doc(`users/${doc.id}/notifications/${idOf(report)}`).create({...notification(report, doc.id, doc.data()), timestamp: admin.firestore.FieldValue.serverTimestamp()}); out.notified++; } catch (error) { if (error?.code !== 6 && error?.code !== 'already-exists') throw error; } }
      state = {after: list.docs.at(-1)?.id || state.after || null, done: list.docs.length < page, at: now, headline: report.headline}; await mark.set(state); if (state.done) break;
    }
  }
  if (out.reports) logger.info('FYNX research alerts', out); return out;
}

/* New York times to start the publisher. It works out what is due, so an extra start does nothing. */
const STARTS = ['05:40', '11:45', '13:20', '16:20', '09:45', '14:30', '19:00'], SUNDAY = ['15:40'], MONTH = ['07:40'];
function shouldStart(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone: 'America/New_York', weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).formatToParts(new Date(ms)).map(x => [x.type, x.value])), t = `${p.hour}:${p.minute}`;
  return p.weekday === 'Sun' ? SUNDAY.includes(t) : p.weekday !== 'Sat' && (STARTS.includes(t) || Number(p.day) <= 5 && MONTH.includes(t));
}
async function clock({now = Date.now(), fetcher = fetch, env = process.env} = {}) {
  if (!shouldStart(now)) return false; const token = String(env.GITHUB_RESEARCH_TOKEN || '').trim(); if (!token) throw Error('GITHUB_RESEARCH_TOKEN is not set');
  const response = await fetcher('https://api.github.com/repos/elhamamini1/FYNX-web/actions/workflows/publish-research.yml/dispatches', {method: 'POST', headers: {Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'fynx-research-clock'}, body: JSON.stringify({ref: 'main', inputs: {action: 'run'}}), signal: AbortSignal.timeout(20000)});
  if (response.status !== 204) throw Error('GitHub did not start the publisher: HTTP ' + response.status); logger.info('FYNX research publisher started'); return true;
}
const forget = user => Promise.all([followers().doc(user.uid).delete(), notebook.forget(user.uid)]);
exports.webResearchAlerts = functions.runWith({timeoutSeconds: 20, memory: '256MB', maxInstances: 2}).https.onCall(alertsHandler);
exports.researchAlertDelivery = functions.runWith({timeoutSeconds: 300, memory: '256MB', maxInstances: 1}).pubsub.schedule('*/5 * * * *').timeZone('America/New_York').onRun(() => deliver());
exports.notebookAlertDelivery = functions.runWith({timeoutSeconds: 240, memory: '256MB', maxInstances: 1}).pubsub.schedule('*/5 9-16 * * 1-5').timeZone('America/New_York').onRun(async () => {
  const out = await notebook.deliver();
  if (out.accounts) logger.info('FYNX notebook alert checks', out);
  return out;
});
exports.researchAlertsForget = functions.runWith({timeoutSeconds: 30, memory: '256MB', maxInstances: 1}).auth.user().onDelete(forget);
exports.researchClock = functions.runWith({secrets: ['GITHUB_RESEARCH_TOKEN'], timeoutSeconds: 60, memory: '256MB', maxInstances: 1}).pubsub.schedule('*/5 5-19 * * *').timeZone('America/New_York').onRun(() => clock());
exports._test = {alertsHandler, deliver, clock, shouldStart, notification, idOf, forget, PRODUCTS};
