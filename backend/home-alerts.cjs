'use strict';
/* My Home alerts: optional digests for a follow or a timeline. NOT DEPLOYED and not exported as a Cloud Function.
 * It only writes a notification to the reader's existing inbox collection. The existing delivery functions then apply
 * verified email, subscribed browsers, quiet hours, hourly limits and each channel's own switch.
 * Following something never creates an alert: a reader has to save one, and each one names its channels. */
const {createHash} = require('node:crypto');
const C = require('../assets/js/home-views-core.js');
const DAY = 86400000, PERIOD = {day: DAY - 3600000, hours: 3 * 3600000};
const plain = v => !!v && typeof v === 'object' && !Array.isArray(v);
/** Valid alerts from notificationPreferences.homeAlerts. Anything unclear is treated as off. */
function read(value) {
  const out = []; if (!plain(value)) return out;
  for (const [id, a] of Object.entries(value).slice(0, 80)) {
    if (!plain(a) || !/^[A-Za-z0-9._-]{1,160}$/.test(id) || !PERIOD[a.every] || !Number.isFinite(a.at)) continue;
    const channels = ['email', 'push'].filter(c => a[c] === true); if (channels.length) out.push({id, every: a.every, at: a.at, channels});
  }
  return out;
}
/** The rules behind an alert, from the reader's current choices. An unfollowed interest or deleted timeline has none. */
function rulesFor(alert, home) {
  if (alert.id.startsWith('timeline-')) return Object.entries(home.timelines[alert.id.slice(9)]?.rules || {}).map(([id, rule]) => ({id, rule, pinned: false}));
  const f = home.follows[alert.id]; return f ? [{id: alert.id, rule: f.rule, pinned: false}] : [];
}
/** Digests due now. `items` are published reports; `sent` is {last: {alertId: time}, stories: [ids]}. */
function due({prefs, home: saved, items, sent = {}, now, ctx}) {
  const home = C.read(saved), used = new Set(sent.stories || []), out = [];
  if (!prefs || prefs.breakingNews === false) return out;
  for (const alert of read(prefs.homeAlerts)) {
    const rules = rulesFor(alert, home), last = Math.max(alert.at, sent.last?.[alert.id] || 0); if (!rules.length || now - (sent.last?.[alert.id] || 0) < PERIOD[alert.every]) continue;
    const rows = C.select({rules, items, state: home, strict: true, ctx, now, limit: 20}).filter(r => Date.parse(r.item.publishedAt) > last && !used.has(r.item.id)); if (!rows.length) continue;
    // One story appears in one digest, even when several alerts match it.
    rows.forEach(r => used.add(r.item.id)); const name = alert.id.startsWith('timeline-') ? home.timelines[alert.id.slice(9)].name : C.label(rules[0].rule, ctx);
    out.push({alert: alert.id, stories: rows.map(r => r.item.id), channels: alert.channels, title: `${rows.length} new ${rows.length === 1 ? 'story' : 'stories'}: ${name}`.slice(0, 120), message: rows.slice(0, 3).map(r => `${r.item.title} (${r.item.source})`).join('\n').slice(0, 600), sourceUrl: rows[0].item.url});
  }
  return out;
}
const key = (uid, d, now) => createHash('sha256').update([uid, d.alert, Math.floor(now / 3600000)].join('|')).digest('hex');
/** Writes due digests for one reader. Both writes are atomic, and the id repeats within the hour, so a retry cannot send twice. */
async function run({db, uid, items, ctx, now = Date.now()}) {
  const user = db.collection('users').doc(uid), log = db.collection('fynxWebUsers').doc(uid).collection('internal').doc('homeAlerts');
  return db.runTransaction(async tx => {
    const [p, h, s] = await Promise.all([tx.get(user.collection('account').doc('notificationPreferences')), tx.get(user.collection('account').doc('preferences')), tx.get(log)]);
    const sent = s.data() || {}, list = due({prefs: p.data(), home: h.data()?.homeViews, items, sent, now, ctx}); if (!list.length) return 0;
    for (const d of list) tx.set(user.collection('notifications').doc(key(uid, d, now)), {userId: uid, category: 'breaking_news', kind: 'home-alert', title: d.title, message: d.message, sourceUrl: d.sourceUrl, deliveryChannels: d.channels, createdAt: now, read: false});
    tx.set(log, {last: {...(sent.last || {}), ...Object.fromEntries(list.map(d => [d.alert, now]))}, stories: [...list.flatMap(d => d.stories), ...(sent.stories || [])].slice(0, 400)}); return list.length;
  });
}
module.exports = {read, due, run};
