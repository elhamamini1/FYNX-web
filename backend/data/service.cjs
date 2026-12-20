'use strict';
// FYNX Data HTTP functions (Firebase Functions, 1st gen, us-central1, project fynx-c7a28).
//
//   fynxDataCatalog  GET  Public. Dataset catalog + source licensing registry.
//   fynxDataStatus   GET  Public. Freshness of every published FYNX feed, plus registry totals.
//   fynxDataFx       GET  FYNX apps only. ?pair=EUR/USD → { price, source, retrieved_at, ... }
//
// None of these existed before; no existing function is changed. Deploy only these names:
//   firebase deploy --only functions:fynxDataCatalog,functions:fynxDataStatus,functions:fynxDataFx --project fynx-c7a28
// fynxDataFx reads the TWELVEDATA_API_KEY secret from Secret Manager (see docs/fynx-data/twelve-data-key.md).
const functions = require('firebase-functions/v1');
const logger = require('firebase-functions/logger');
const registry = require('./sources.cjs');
const catalog = require('./datasets.cjs');
const feeds = require('./feeds.cjs');
const { createFxService } = require('./fx.cjs');

const ALLOWED_ORIGINS = new Set(['https://data.fynxfinanceworld.com', 'https://fynx-data.web.app', 'https://www.fynxfinanceworld.com', 'https://fynxfinanceworld.com']);

function headers(req, res, { cache = 'public, max-age=300' } = {}) {
  res.set('Cache-Control', cache);
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'no-referrer');
  const origin = req.get('Origin');
  // A response to an originless client must never be reused as a browser response.
  res.vary('Origin');
  if (origin && ALLOWED_ORIGINS.has(origin)) res.set('Access-Control-Allow-Origin', origin);
}

// Small per-instance limiter for public endpoints. Abuse beyond it is capped by maxInstances.
function ipLimiter(perMinute) {
  const hits = new Map();
  return ip => {
    const now = Date.now(), w = hits.get(ip);
    if (!w || now - w.start > 60000) { hits.set(ip, { start: now, n: 1 }); if (hits.size > 5000) hits.clear(); return true; }
    w.n += 1; return w.n <= perMinute;
  };
}

function sourceSummary() {
  return registry.sources.map(s => ({
    id: s.id, name: s.name, provider: s.provider, category: s.category, license: s.license.class,
    summary: s.license.summary, attribution: s.license.attribution || null, terms: s.license.terms || null,
    channels: s.channels, verified: registry.VERIFIED, replacement: s.replacement ? s.replacement.plan : null
  }));
}

function catalogBody() {
  return { name: 'FYNX Data', version: 1, verified: registry.VERIFIED, categories: catalog.CATEGORIES, datasets: catalog.catalog(), sources: sourceSummary() };
}

let statusCache = null;
async function statusBody(now = Date.now()) {
  if (statusCache && now - statusCache.at < 300000) return statusCache.body;
  const check = await feeds.check();
  const classes = {};
  for (const s of registry.sources) classes[s.license.class] = (classes[s.license.class] || 0) + 1;
  const body = { ...check, registry: { sources: registry.sources.length, byLicense: classes } };
  statusCache = { at: now, body };
  return body;
}

// Same runtime account as the existing FYNX API functions. Pinned so the deploy account only
// needs iam.serviceAccounts.actAs on this one account (checked by .github/scripts/fynx-data-deploy.cjs).
const RUNTIME_SERVICE_ACCOUNT = 'fynx-c7a28@appspot.gserviceaccount.com';
const light = functions.runWith({ timeoutSeconds: 30, memory: '256MB', maxInstances: 3, serviceAccount: RUNTIME_SERVICE_ACCOUNT });

exports.fynxDataCatalog = light.https.onRequest((req, res) => {
  headers(req, res, { cache: 'public, max-age=3600' });
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ error: { code: 'method_not_allowed', message: 'Use GET.' } });
  return res.status(200).json(catalogBody());
});

exports.fynxDataStatus = light.https.onRequest(async (req, res) => {
  headers(req, res, { cache: 'public, max-age=120' });
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ error: { code: 'method_not_allowed', message: 'Use GET.' } });
  try { return res.status(200).json(await statusBody()); }
  catch (e) { logger.error('FYNX Data status failed', { service: 'fynx_data', message: String(e && e.message).slice(0, 200) }); return res.status(503).json({ error: { code: 'unavailable', message: 'Status check unavailable.' } }); }
});

let fx;
const fxAllowed = ipLimiter(60);
exports.fynxDataFx = functions.runWith({ timeoutSeconds: 20, memory: '256MB', maxInstances: 3, serviceAccount: RUNTIME_SERVICE_ACCOUNT, secrets: ['TWELVEDATA_API_KEY'] }).https.onRequest(async (req, res) => {
  headers(req, res, { cache: 'private, max-age=30' });
  if (req.method !== 'GET') return res.status(405).json({ error: { code: 'method_not_allowed', message: 'Use GET.' } });
  if (!fxAllowed(req.ip || 'unknown')) { res.set('Retry-After', '60'); return res.status(429).json({ error: { code: 'rate_limited', message: 'Too many requests. Retry in a minute.' } }); }
  fx = fx || createFxService();
  try { return res.status(200).json(await fx.quote(req.query.pair)); }
  catch (e) {
    const status = e.code === 'invalid_input' ? 422 : 503;
    if (status === 503) logger.warn('FYNX Data FX unavailable', { service: 'fynx_data', code: e.code, errors: e.details && e.details.errors });
    return res.status(status).json({ error: { code: e.code || 'unavailable', message: status === 422 ? e.message : 'Price unavailable. Retry shortly.' } });
  }
});

exports._test = { headers, catalogBody, sourceSummary, statusBody, ipLimiter, RUNTIME_SERVICE_ACCOUNT };
