'use strict';
// FYNX Enterprise Cloud Functions (Firebase, 1st gen, us-central1). Not deployed by any workflow yet:
// see docs/enterprise.md for the owner-approved deployment steps.
//
//   enterpriseConsole  callable  organization console actions (enterprise-service.cjs)
//   enterpriseInquiry  HTTPS     public "Talk to FYNX" form -> plain-text email via Mailgun
const functions = require('firebase-functions/v1');
const admin = require('firebase-admin');
const logger = require('firebase-functions/logger');
const { createHash, randomUUID } = require('node:crypto');
const core = require('./enterprise-core.cjs');
const { createEnterpriseService } = require('./enterprise-service.cjs');
const { createOwnerCheck } = require('./owner-access.cjs');
const { currentSession } = require('./callable-session.cjs');

const db = () => admin.firestore();
const ALLOWED_ORIGINS = Object.freeze(['https://www.fynxfinanceworld.com', 'https://fynxfinanceworld.com']);
const DEFAULT_RECIPIENT = 'support@fynxfunded.com';
const MAILGUN_URL = 'https://api.mailgun.net/v3/mail.fynxfunded.com/messages';
const INQUIRY_LIMIT_PER_HOUR = 5;

let service;
function getService() {
  if (service) return service;
  const ownerOf = createOwnerCheck({ getUser: uid => admin.auth().getUser(uid), ttlMs: 0 });
  service = createEnterpriseService({
    db: db(),
    ownerOf,
    // Live-environment successful calls this month, from the developer API's own counters (read-only).
    usageFor: async (uid, month) => {
      const snap = await db().collection('fynxDevelopers').doc(uid).collection('environments').doc('live').collection('usage').doc(month).get();
      if (!snap.exists) {
        const profile = await db().collection('fynxDevelopers').doc(uid).get();
        return profile.exists ? 0 : null;
      }
      return Number.isSafeInteger(snap.data().calls) ? snap.data().calls : 0;
    }
  });
  return service;
}

const toHttps = e => {
  if (e instanceof core.EnterpriseError) return new functions.https.HttpsError(e.code, e.message);
  return e instanceof functions.https.HttpsError ? e : new functions.https.HttpsError('internal', 'Temporary service error. Try again.');
};

exports.enterpriseConsole = functions.runWith({ timeoutSeconds: 30, memory: '256MB', maxInstances: 10 }).https.onCall(async (data, context) => {
  const started = Date.now();
  let status = 'ok';
  try {
    if (!context.auth?.uid) throw new core.EnterpriseError('unauthenticated', 'Sign in to use FYNX Enterprise.');
    const user = await admin.auth().getUser(context.auth.uid);
    if (!currentSession(context.auth, user)) throw new core.EnterpriseError('unauthenticated', 'Sign in again.');
    return await getService().handle(user, data);
  } catch (e) {
    const safe = toHttps(e);
    status = safe.code;
    if (!(e instanceof core.EnterpriseError)) logger.error('FYNX Enterprise action failed', { service: 'fynx_enterprise', status });
    throw safe;
  } finally {
    logger.info('FYNX Enterprise action', { service: 'fynx_enterprise', action: getService().ACTIONS.includes(data?.action) ? data.action : 'unknown', status, duration_ms: Date.now() - started });
  }
});

// ----- public inquiry form -----
async function sendInquiryEmail(q, { at, reference, env = process.env, fetcher = fetch }) {
  const key = env.MAILGUN_API_KEY?.trim();
  if (!key || /\s/.test(key)) throw new Error('Inquiry delivery is not configured.');
  const mail = core.inquiryEmail(q, { at, reference });
  const body = new FormData();
  body.set('from', 'FYNX Enterprise <notifications@mail.fynxfunded.com>');
  body.set('to', core.email(env.FYNX_ENTERPRISE_INQUIRY_TO || DEFAULT_RECIPIENT, 'Inquiry recipient'));
  body.set('h:Reply-To', q.email);
  body.set('subject', mail.subject);
  body.set('text', mail.text);
  body.set('o:tag', 'enterprise-inquiry');
  if (env.FYNX_ENTERPRISE_INQUIRY_TESTMODE === 'yes') body.set('o:testmode', 'yes');
  const response = await fetcher(MAILGUN_URL, { method: 'POST', redirect: 'error', headers: { Authorization: 'Basic ' + Buffer.from('api:' + key).toString('base64') }, body, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('Mailgun HTTP ' + response.status);
  return (await response.json()).id || null;
}

async function inquiryRate(ipHash) {
  const ref = db().collection('fynxEnterpriseInquiryRate').doc(ipHash);
  await db().runTransaction(async tx => {
    const s = (await tx.get(ref)).data() || {}, t = Date.now();
    const count = t - (s.start || 0) < 3600000 ? (s.count || 0) + 1 : 1;
    if (count > INQUIRY_LIMIT_PER_HOUR) throw new core.EnterpriseError('resource-exhausted', 'Too many inquiries from this network. Try again in an hour or email us directly.');
    tx.set(ref, { start: count === 1 ? t : s.start, count, expireAt: new Date(t + 86400000) });
  });
}

const HTTP_STATUS = { 'invalid-argument': 422, 'resource-exhausted': 429, 'failed-precondition': 409 };

exports.enterpriseInquiry = functions.runWith({ secrets: ['MAILGUN_API_KEY'], timeoutSeconds: 30, memory: '256MB', maxInstances: 3 }).https.onRequest(async (req, res) => {
  const origin = req.get('Origin') || '';
  res.set('Vary', 'Origin');
  res.set('Cache-Control', 'no-store');
  res.set('X-Content-Type-Options', 'nosniff');
  if (ALLOWED_ORIGINS.includes(origin)) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Access-Control-Allow-Methods', 'POST');
    res.set('Access-Control-Allow-Headers', 'Content-Type');
    res.set('Access-Control-Max-Age', '3600');
  }
  if (req.method === 'OPTIONS') return res.status(ALLOWED_ORIGINS.includes(origin) ? 204 : 403).end();
  if (req.method !== 'POST') return res.status(405).json({ error: { message: 'Use POST.' } });
  if (!ALLOWED_ORIGINS.includes(origin)) return res.status(403).json({ error: { message: 'Submit the form on fynxfinanceworld.com.' } });
  if (!req.is('application/json') || !Buffer.isBuffer(req.rawBody) || req.rawBody.length > 12000) return res.status(400).json({ error: { message: 'Send the form as JSON under 12KB.' } });
  const reference = 'ENT-' + randomUUID().slice(0, 8).toUpperCase(), at = Date.now();
  let q;
  try {
    q = core.inquiry(req.body);
    // Use the framework's proxy policy, never a visitor-selected forwarding header.
    const ip = req.ip || 'unknown';
    await inquiryRate(createHash('sha256').update('fynx-enterprise:' + ip).digest('hex'));
  } catch (e) {
    if (e instanceof core.EnterpriseError) return res.status(HTTP_STATUS[e.code] || 400).json({ error: { message: e.message } });
    logger.error('FYNX Enterprise inquiry rejected', { service: 'fynx_enterprise', reference });
    return res.status(503).json({ error: { message: 'The inquiry service is unavailable. Email us directly instead.' } });
  }
  try {
    await sendInquiryEmail(q, { at, reference });
    logger.info('FYNX Enterprise inquiry sent', { service: 'fynx_enterprise', reference, firmType: q.firmType });
    return res.status(200).json({ reference, received: true });
  } catch {
    // Keep the inquiry for 30 days so it is not lost when email delivery fails; the owner is alerted by the log.
    logger.error('FYNX Enterprise inquiry email failed', { service: 'fynx_enterprise', reference });
    try {
      await db().collection('fynxEnterpriseInquiries').doc(reference).set({ ...q, reference, at, status: 'email_failed', expireAt: new Date(at + 30 * 86400000) });
      return res.status(202).json({ reference, received: true, delayed: true });
    } catch {
      return res.status(503).json({ error: { message: 'The inquiry could not be delivered. Email us directly instead.' } });
    }
  }
});

exports._test = { sendInquiryEmail, ALLOWED_ORIGINS, DEFAULT_RECIPIENT };
