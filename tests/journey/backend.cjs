'use strict';
// Runs the real membership code (checkout, access checks, webhook) with an in-memory database, the sign-in emulator and
// the stand-in Stripe. `root` can point at a copy in which the proposed prices are switched on.
const path = require('node:path'), {createFirestore, HttpsError} = require('../../backend/test-support/memory-firestore.cjs'), Module = require('node:module'), {randomBytes} = require('node:crypto');
async function start({root, emulator, project, fakeStripe}) {
  const Stripe = require(path.resolve(__dirname, '../../backend/node_modules/stripe')), db = createFirestore(), secret = 'whsec_' + randomBytes(16).toString('hex'); let webhook, workspace;
  const user = async uid => { const r = await fetch(`${emulator}/identitytoolkit.googleapis.com/v1/projects/${project}/accounts:lookup`, {method: 'POST', headers: {Authorization: 'Bearer owner', 'Content-Type': 'application/json'}, body: JSON.stringify({localId: [uid]})}), u = (await r.json()).users?.[0]; if (!u) throw Object.assign(Error('missing'), {code: 'auth/user-not-found'}); return {uid, email: u.email, emailVerified: u.emailVerified === true, disabled: u.disabled === true, tokensValidAfterTime: new Date(Number(u.validSince || 0) * 1000).toISOString(), metadata: {creationTime: new Date(Number(u.createdAt)).toISOString(), lastRefreshTime: u.lastRefreshAt}, providerData: u.providerUserInfo || []}; };
  const trigger = {runWith: () => ({https: {onCall: f => f, onRequest: f => f}}), https: {HttpsError}}, FieldValue = require('../../backend/test-support/memory-firestore.cjs').FieldValue;
  const post = async (payload, signature) => { let status = 200; await webhook({method: 'POST', rawBody: Buffer.from(payload), get: () => signature}, {status(n) { status = n; return this; }, send() {}, json() {}}); return status; };
  const stripe = fakeStripe.create({Stripe, prices: [...require(path.join(root, 'backend/consumer-catalog.cjs')).active.prices, ...require(path.join(root, 'backend/consumer-catalog.cjs')).LEGACY], secret, onEvent: post}), port = await stripe.listen();
  function Client(key, options) { return new Stripe(key, {...options, host: '127.0.0.1', port, protocol: 'http', telemetry: false}); } Object.assign(Client, {webhooks: Stripe.webhooks});
  const stubs = {stripe: Client, 'firebase-functions/v1': trigger, 'firebase-functions/logger': {info() {}, warn() {}, error() {}}, 'firebase-admin': {firestore: Object.assign(() => db, {FieldValue}), auth: () => ({getUser: user})}};
  process.env.FYNX_CONSUMER_STRIPE_SECRET_KEY = 'sk_' + 'live_' + randomBytes(12).toString('hex'); process.env.FYNX_CONSUMER_STRIPE_WEBHOOK_SECRET = secret; process.env.FYNX_WEB_TEST_PLANS = '';
  const original = Module._load; Module._load = function (request, ...rest) { return Object.hasOwn(stubs, request) ? stubs[request] : original.call(this, request, ...rest); };
  try { workspace = require(path.join(root, 'backend/consumer-live-workspace.cjs')); webhook = require(path.join(root, 'backend/consumer-live-events.cjs')).consumerLiveWebhook; } finally { Module._load = original; }
  // A robot does an hour of clicks in a minute, so the per-minute limit is reset for it. `seen` counts the calls.
  const seen = [], robot = true, claims = token => JSON.parse(Buffer.from(token.split('.')[1], 'base64url'));
  async function call(name, data, token) { if (name !== 'consumerLiveWorkspace') return {status: 404, body: {error: {status: 'NOT_FOUND', message: 'Not deployed in this test'}}}; let auth = null; if (token) { const c = claims(token); auth = {uid: c.user_id || c.sub, token: c}; seen.push(data?.action); if (robot) db._data.delete(`fynxConsumerLive/${auth.uid}/internal/rate`); } try { return {status: 200, body: {result: await workspace.consumerLiveWorkspace(data, {auth})}}; } catch (error) { return error instanceof HttpsError ? {status: 400, body: {error: {status: error.code.toUpperCase().replace(/-/g, '_'), message: error.message}}} : {status: 500, body: {error: {status: 'INTERNAL', message: String(error.message)}}}; } }
  return {seen, call, post, stripe, db, customer: uid => db._data.get('fynxConsumerLive/' + uid)?.customer, close: () => stripe.close()};
}
module.exports = {start};
