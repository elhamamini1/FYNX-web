'use strict';
// Owner growth figures. Every group says where it comes from. A figure that cannot be known is null, never a guess.
const {PLANS} = require('./consumer-core.cjs'), {PRODUCT, priceMatches} = require('./consumer-live-policy.cjs'), {compareRates} = require('./growth-core.cjs');
const DAY = 86400000, TIERS = ['starter', 'plus', 'pro'], WEEKS_PER_MONTH = 365.25 / 7 / 12;
const dayOf = t => new Date(t).toISOString().slice(0, 10), rate = (a, b) => Number.isFinite(a) && b > 0 ? a / b : null, round = n => Math.round(n);

// Accounts, from Firebase Authentication. Activity is the last time a browser or app renewed its sign-in.
function accountStats(users, now = Date.now()) {
  const people = users.filter(u => (u.providerData || []).length || u.email).map(u => ({made: Date.parse(u.metadata?.creationTime || ''), seen: Date.parse(u.metadata?.lastRefreshTime || u.metadata?.lastSignInTime || ''), verified: u.emailVerified === true, provider: (u.providerData || [])[0]?.providerId || 'other'})).filter(p => Number.isFinite(p.made));
  const within = days => people.filter(p => Number.isFinite(p.seen) && now - p.seen < days * DAY).length, created = {}, providers = {};
  for (const p of people) { if (now - p.made < 180 * DAY) created[dayOf(p.made)] = (created[dayOf(p.made)] || 0) + 1; const name = {'google.com': 'Google', 'apple.com': 'Apple', password: 'Email'}[p.provider] || 'Other'; providers[name] = (providers[name] || 0) + 1; }
  // Of the people who joined at least N days ago (and at most N + 60), how many came back N days or more after joining.
  const kept = days => { const group = people.filter(p => now - p.made >= days * DAY && now - p.made < (days + 60) * DAY), back = group.filter(p => p.seen - p.made >= days * DAY).length; return {joined: group.length, returned: back, rate: group.length >= 20 ? back / group.length : null}; };
  return {total: people.length, verified: people.filter(p => p.verified).length, active1: within(1), active7: within(7), active30: within(30), created, providers, kept7: kept(7), kept30: kept(30)};
}
const monthly = price => price.recurring.interval === 'week' ? price.unit_amount * WEEKS_PER_MONTH : price.recurring.interval === 'year' ? price.unit_amount / 12 : price.unit_amount;
// Web memberships, from Stripe. Weekly plans are turned into a month. Trials bring no revenue until they are paid.
function subscriptionStats(subs, now = Date.now()) {
  const mine = subs.filter(s => s?.livemode === true && s.metadata?.product === PRODUCT && TIERS.includes(s.metadata.tier) && s.items?.data?.length === 1), active = {starter: 0, plus: 0, pro: 0}, out = {active, trialing: 0, problem: 0, ending: 0, mrrCents: 0, revenueByPlan: {starter: 0, plus: 0, pro: 0}, unrecognized: 0};
  const at = t => Number(t) * 1000; let start = 0, lost = 0, gained = 0;
  for (const s of mine) {
    const tier = s.metadata.tier, price = s.items.data[0].price, live = ['active', 'past_due'].includes(s.status), ended = at(s.ended_at || 0), made = at(s.start_date || s.created);
    if (made < now - 30 * DAY && (!ended || ended > now - 30 * DAY)) { start++; if (ended && ended > now - 30 * DAY) lost++; } if (made >= now - 30 * DAY) gained++;
    if (s.status === 'trialing') out.trialing++; if (['past_due', 'unpaid', 'incomplete'].includes(s.status)) out.problem++; if (!live) continue;
    if (s.status === 'active') { active[tier]++; if (s.cancel_at_period_end) out.ending++; if (priceMatches(price, tier) || priceMatches(price, tier, true)) { const m = monthly(price); out.mrrCents += m; out.revenueByPlan[tier] += m; } else out.unrecognized++; }
  }
  const members = active.starter + active.plus + active.pro, churn = start >= 20 ? lost / start : null;
  return {...out, members, new30: gained, lost30: lost, churn30: churn, mrrCents: round(out.mrrCents), arrCents: round(out.mrrCents * 12), revenueByPlan: Object.fromEntries(TIERS.map(t => [t, round(out.revenueByPlan[t])])),
    // Average monthly value divided by monthly loss. Meaningless for a handful of members, so it waits for enough.
    lifetimeCents: churn > 0 && members >= 30 ? round(out.mrrCents / members / churn) : null};
}
// Monthly revenue on each past day, rebuilt from when memberships started, ended and last renewed.
function revenueHistory(subs, now = Date.now(), days = 90) {
  const lines = subs.filter(s => s?.livemode === true && s.metadata?.product === PRODUCT && TIERS.includes(s.metadata.tier) && s.items?.data?.length === 1 && !['incomplete', 'incomplete_expired', 'trialing'].includes(s.status)).map(s => {
    const item = s.items.data[0], known = priceMatches(item.price, s.metadata.tier) || priceMatches(item.price, s.metadata.tier, true), stopped = s.ended_at || (s.status === 'active' ? 0 : item.current_period_start || s.current_period_start || 0);
    return known && {from: Math.max(s.start_date || s.created, s.trial_end || 0) * 1000, to: stopped ? stopped * 1000 : Infinity, cents: monthly(item.price)}; }).filter(Boolean);
  return Array.from({length: days}, (_, i) => { const at = i === days - 1 ? now : Date.parse(dayOf(now - (days - 1 - i) * DAY)) + DAY - 1, on = lines.filter(l => l.from <= at && l.to > at); return {day: dayOf(at), members: on.length, mrrCents: round(on.reduce((n, l) => n + l.cents, 0))}; });
}
function paymentStats(invoices, refunds, customers) {
  const own = new Set(customers), mine = invoices.filter(i => own.has(typeof i.customer === 'string' ? i.customer : i.customer?.id) && i.livemode === true), paid = mine.filter(i => i.status === 'paid' && i.amount_paid > 0);
  const back = refunds.filter(r => r.status === 'succeeded' && own.has(typeof r.charge?.customer === 'string' ? r.charge.customer : r.charge?.customer?.id));
  return {payments: paid.length, paidCents: paid.reduce((n, i) => n + i.amount_paid, 0), failed: mine.filter(i => i.status === 'open' && i.attempt_count > 0).length, refunds: back.length, refundedCents: back.reduce((n, r) => n + r.amount, 0)};
}
// Consented visits, from growth-events. A sample of real people, never the total.
function visitStats(days) {
  const sum = {}, daily = days.map(({day, counts}) => { for (const [k, n] of Object.entries(counts || {})) sum[k] = (sum[k] || 0) + n; return {day, visits: counts?.['event|visit'] || 0, signups: counts?.['event|signup_done'] || 0}; });
  const event = name => sum['event|' + name] || 0, group = (prefix, limit = 12) => Object.entries(sum).filter(([k]) => k.startsWith(prefix)).map(([k, n]) => ({name: k.slice(prefix.length), count: n})).sort((a, b) => b.count - a.count).slice(0, limit);
  const tests = {}; for (const [k, n] of Object.entries(sum)) { const [kind, id, version, name] = k.split('|'); if (kind === 'test') ((tests[id] ||= {})[version] ||= {})[name] = n; }
  const cell = x => ({visits: x?.visit || 0, conversions: x?.signup_done || 0}), verdicts = Object.fromEntries(Object.entries(tests).map(([id, v]) => [id, compareRates(cell(v.a), cell(v.b))]));
  const steps = [['Visits', 'visit'], ['Stayed and did something', 'engaged'], ['Opened sign-up', 'signup_open'], ['Created an account', 'signup_done'], ['Saw the plans', 'pro_view'], ['Opened checkout', 'checkout_start'], ['Came back from checkout', 'checkout_return']].map(([label, id]) => ({label, count: event(id)}));
  return {collected: daily.some(d => d.visits), daily, steps, signupRate: rate(event('signup_done'), event('visit')), browsersPerDay: days.length ? event('day') / days.length : null, upgradeClicks: event('upgrade_click'), proViews: event('pro_view'), checkouts: event('checkout_start'),
    sources: group('source|visit|'), signupSources: group('source|signup_done|'), devices: group('device|visit|'), countries: group('country|visit|'), pages: group('page|', 15), signupPages: group('from|signup_open|'), promotions: group('promo|', 30), tests, verdicts};
}
// Short, checkable observations. Each needs enough data behind it.
function insights({visits, accounts, members, traffic}) {
  const list = [];
  if (visits?.collected) {
    const step = name => visits.steps.find(s => s.label === name).count, open = step('Opened sign-up'), done = step('Created an account');
    if (open >= 50 && done / open < .4) list.push(`Only ${done} of ${open} people who opened sign-up finished it. Test the sign-up form first.`);
    const top = visits.signupPages[0]; if (top?.count >= 20) list.push(`Most sign-ups start on ${top.name}. Similar pages are a good place for the same invitation.`);
    if (visits.proViews >= 100 && visits.checkouts / visits.proViews < .02) list.push(`${visits.checkouts} of ${visits.proViews} plan-page views opened checkout. Look at the plans page and prices.`);
  }
  if (accounts?.total >= 50 && accounts.verified / accounts.total < .7) list.push(`${accounts.total - accounts.verified} accounts never confirmed their email address, so they cannot save work.`);
  if (members?.problem) list.push(`${members.problem} ${members.problem === 1 ? 'membership has' : 'memberships have'} a payment problem. Check Stripe’s failed-payment emails and retries.`);
  if (members?.ending) list.push(`${members.ending} ${members.ending === 1 ? 'member has' : 'members have'} turned off renewal.`);
  if (traffic?.connected && visits?.collected && traffic.pageviews) list.push('Cloudflare counts every request, including bots. Use the consented visits below for behavior and Cloudflare for direction only.');
  return list;
}
module.exports = {accountStats, subscriptionStats, revenueHistory, paymentStats, visitStats, insights, monthly, dayOf, rate, DAY, WEEKS_PER_MONTH, PLANS};
