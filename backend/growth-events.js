'use strict';
const functions = require('firebase-functions/v1'), admin = require('firebase-admin');
const {createHash, randomInt} = require('node:crypto');
const {countsFor, isBot, dayOf} = require('./growth-core.cjs');
const ORIGINS = new Set(['https://fynxnews.com', 'https://www.fynxfinanceworld.com']);
const SHARDS = 8, PER_MINUTE = 30;
// Lives in memory for one minute. The address itself is never stored or logged.
const recent = new Map();
let activeMinute;
function tooMany(ip, now = Date.now()) {
  const minute = Math.floor(now / 60000), key = createHash('sha256').update(minute + ':' + ip).digest('hex');
  if (activeMinute !== minute) { recent.clear(); activeMinute = minute; }
  if (!recent.has(key) && recent.size >= 5000) return true;
  const n = (recent.get(key) || 0) + 1; recent.set(key, n); return n > PER_MINUTE;
}
async function handler(req, res) {
  const origin = req.get('origin'); if (!ORIGINS.has(origin)) return res.status(403).end();
  res.set('Access-Control-Allow-Origin', origin); res.set('Vary', 'Origin'); res.set('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') { res.set('Access-Control-Allow-Methods', 'POST'); res.set('Access-Control-Allow-Headers', 'Content-Type'); return res.status(204).end(); }
  if (req.method !== 'POST') return res.status(405).end();
  if (req.get('sec-gpc') === '1' || req.get('dnt') === '1' || isBot(req.get('user-agent'))) return res.status(204).end();
  if (tooMany(req.ip)) return res.status(429).end();
  if (!req.is('application/json') || !Buffer.isBuffer(req.rawBody) || req.rawBody.length > 8192) return res.status(400).json({error: 'Invalid request'});
  const counts = countsFor(req.body, {country: req.get('x-appengine-country')});
  if (!counts) return res.status(400).json({error: 'Invalid events'});
  const db = admin.firestore(), add = admin.firestore.FieldValue.increment;
  try {
    await db.collection('fynxGrowthDaily').doc(dayOf()).collection('shards').doc(String(randomInt(SHARDS)))
      .set({counts: Object.fromEntries(Object.entries(counts).map(([key, n]) => [key, add(n)]))}, {merge: true});
  } catch { return res.status(503).end(); }
  return res.status(204).end();
}
exports.webGrowthEvent = functions.runWith({timeoutSeconds: 10, memory: '256MB', maxInstances: 2}).https.onRequest(handler);
exports._test = {handler, reset: () => recent.clear()};
