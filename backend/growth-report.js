'use strict';
const functions = require('firebase-functions/v1'), logger = require('firebase-functions/logger'), admin = require('firebase-admin'), Stripe = require('stripe');
const {isOwnerRecord} = require('./owner-access.cjs'), {mergeCounts, dayOf} = require('./growth-core.cjs');
const {accountStats, subscriptionStats, revenueHistory, paymentStats, visitStats, insights, DAY} = require('./growth-report-core.cjs');
const fail = (code, message) => { throw new functions.https.HttpsError(code, message); };
const reports = () => admin.firestore().collection('fynxGrowthReports');
async function pages(list, params, max = 50) { const all = []; let after; for (let i = 0; i < max; i++) { const page = await list({...params, limit: 100, ...(after ? {starting_after: after} : {})}); all.push(...page.data); if (!page.has_more) return all; after = page.data.at(-1)?.id; if (!after) break; } throw Error('Incomplete list'); }
async function allUsers() { const all = []; let token; do { const page = await admin.auth().listUsers(1000, token); all.push(...page.users); token = page.pageToken; } while (token && all.length < 200000); if (token) throw Error('Incomplete list'); return all; }
function stripeClient() { const key = (process.env.FYNX_CONSUMER_STRIPE_SECRET_KEY || '').trim(); if (!/^(sk|rk)_live_/.test(key)) throw Error('Not configured'); return new Stripe(key, {maxNetworkRetries: 2, timeout: 20000}); }
async function billing(now) {
  const s = stripeClient(), since = Math.floor((now - 30 * DAY) / 1000), subs = await pages(p => s.subscriptions.list(p), {status: 'all'}), mine = subs.filter(x => x.metadata?.product === 'fynx_consumer_live'), customers = mine.map(x => typeof x.customer === 'string' ? x.customer : x.customer?.id);
  const [invoices, refunds] = await Promise.all([pages(p => s.invoices.list(p), {created: {gte: since}}), pages(p => s.refunds.list(p), {created: {gte: since}, expand: ['data.charge']})]);
  return {members: {...subscriptionStats(subs, now), history: revenueHistory(subs, now)}, payments: paymentStats(invoices, refunds, customers)};
}
// Optional. Needs a Cloudflare token that can only read analytics, plus the two zone IDs.
async function cloudflare(now, fetcher = fetch, env = process.env) {
  const zones = String(env.FYNX_CLOUDFLARE_ZONES || '').split(',').map(z => z.trim()).filter(z => /^[a-f0-9]{32}$/.test(z)), token = env.CLOUDFLARE_ANALYTICS_TOKEN;
  if (!token || !zones.length) return {connected: false};
  const query = 'query($zones:[string!],$from:Date!){viewer{zones(filter:{zoneTag_in:$zones}){httpRequests1dGroups(limit:60,filter:{date_geq:$from},orderBy:[date_ASC]){dimensions{date} sum{pageViews requests} uniq{uniques}}}}}';
  const response = await fetcher('https://api.cloudflare.com/client/v4/graphql', {method: 'POST', headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'}, body: JSON.stringify({query, variables: {zones, from: dayOf(now - 30 * DAY)}}), signal: AbortSignal.timeout(20000)}), data = await response.json();
  if (!response.ok || data.errors?.length || !Array.isArray(data.data?.viewer?.zones)) throw Error('Cloudflare did not answer');
  const daily = {}; for (const zone of data.data.viewer.zones) for (const row of zone.httpRequests1dGroups) { const d = daily[row.dimensions.date] ||= {pageviews: 0, requests: 0}; d.pageviews += row.sum.pageViews; d.requests += row.sum.requests; }
  const list = Object.entries(daily).sort().map(([day, d]) => ({day, ...d})); return {connected: true, daily: list, pageviews: list.reduce((n, d) => n + d.pageviews, 0), requests: list.reduce((n, d) => n + d.requests, 0)};
}
async function collect(now = Date.now(), sources = {billing, cloudflare, users: allUsers}) {
  const part = async (name, work) => { try { return {...await work(), at: now}; } catch (error) { logger.warn('FYNX growth report part unavailable', {name}); return {unavailable: true, at: now}; } };
  // Prepared without the Stripe secret, the report says so instead of trying and failing.
  const [accounts, money, traffic] = await Promise.all([part('accounts', async () => accountStats(await sources.users(), now)), process.env.FYNX_DASHBOARD_BILLING === 'off' ? {off: true} : part('billing', () => sources.billing(now)), part('traffic', () => sources.cloudflare(now))]);
  const report = {accounts, members: money.off ? {connected: false} : money.unavailable ? {unavailable: true, at: now} : {...money.members, at: now}, payments: money.off ? {connected: false} : money.unavailable ? {unavailable: true, at: now} : {...money.payments, at: now}, traffic, at: now};
  await reports().doc(dayOf(now)).set(report); return report;
}
async function visits(days, now) {
  const list = Array.from({length: days}, (_, i) => dayOf(now - (days - 1 - i) * DAY)), db = admin.firestore();
  const read = async from => visitStats(await Promise.all(from.map(async day => ({day, counts: mergeCounts((await db.collection('fynxGrowthDaily').doc(day).collection('shards').get()).docs.map(d => d.data().counts))}))));
  const before = list.map(d => dayOf(Date.parse(d) - days * DAY)); return [await read(list), await read(before)];
}
async function handler(data, context) {
  if (!context.auth) fail('unauthenticated', 'Sign in with the owner account.');
  // The account record decides, on every request. A claim, a link or browser storage cannot.
  let user; try { user = await admin.auth().getUser(context.auth.uid); } catch { fail('permission-denied', 'Owner access only.'); }
  if (!isOwnerRecord(user, process.env)) fail('permission-denied', 'Owner access only.');
  const signedIn = context.auth.token?.auth_time; if (!Number.isSafeInteger(signedIn) || Date.parse(user.tokensValidAfterTime || 0) > signedIn * 1000) fail('unauthenticated', 'Sign in again.');
  const days = [7, 30, 90].includes(data?.days) ? data.days : 30, now = Date.now(), snap = await reports().doc(dayOf(now)).get(); let report = snap.data();
  if (!report || data?.refresh === true && now - report.at > 10 * 60000) report = await collect(now);
  const [current, previous] = await visits(days, now), history = (await reports().orderBy('at', 'desc').limit(90).get()).docs.map(d => ({day: d.id, members: d.data().members?.members ?? null, mrrCents: d.data().members?.mrrCents ?? null, accounts: d.data().accounts?.total ?? null, pageviews: d.data().traffic?.daily?.at(-2)?.pageviews ?? null})).reverse();
  const joined = (await admin.firestore().collection('fynxGrowthTotals').doc('invites').get()).data() || null;
  return {days, at: report.at, ...report, invites: joined && {joined: joined.joined || 0, confirmed: joined.confirmed || 0}, visits: current, previous: {visits: previous.steps[0].count, signups: previous.steps[3].count, signupRate: previous.signupRate}, history, insights: insights({visits: current, accounts: report.accounts, members: report.members, traffic: report.traffic})};
}
const secrets = [...(process.env.FYNX_DASHBOARD_BILLING === 'off' ? [] : ['FYNX_CONSUMER_STRIPE_SECRET_KEY']), ...(process.env.FYNX_CLOUDFLARE_ZONES ? ['CLOUDFLARE_ANALYTICS_TOKEN'] : [])];
exports.webOwnerGrowth = functions.runWith({secrets, timeoutSeconds: 120, memory: '512MB', maxInstances: 1}).https.onCall(handler);
exports.growthReportDaily = functions.runWith({secrets, timeoutSeconds: 300, memory: '512MB', maxInstances: 1}).pubsub.schedule('50 23 * * *').timeZone('Etc/UTC').onRun(() => collect());
exports._test = {handler, collect, cloudflare, pages};
