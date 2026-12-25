'use strict';
// Conversion counts for the website. Only fixed words and small numbers are accepted, and only daily totals are kept:
// no account ID, address, cookie, page query, search text or money amount can reach storage.
const TOOLS = new Set(require('./growth-tools.json'));
const GROUPS = new Set(['home', 'dashboard', 'pro', 'welcome', 'terminal', 'news', 'intelligence', 'learn', 'markets', 'finance-map', 'money', 'research', 'calendar', 'calculator', 'signup', 'login', 'journal', 'invite', 'other']);
const EVENTS = new Set(['visit', 'day', 'engaged', 'page', 'signup_open', 'signup_done', 'onboarding_done', 'onboarding_skip', 'pro_view', 'upgrade_click', 'checkout_start', 'checkout_cancel', 'checkout_return', 'promo_view', 'promo_click', 'promo_close']);
const SOURCES = new Set(['direct', 'google', 'bing', 'search', 'ai', 'x', 'facebook', 'instagram', 'reddit', 'linkedin', 'youtube', 'tiktok', 'email', 'app', 'invite', 'referral']);
const DEVICES = new Set(['phone', 'tablet', 'computer']);
const TIERS = new Set(['starter', 'plus', 'pro']);
const WORD = /^[a-z0-9][a-z0-9-]{0,31}$/;
const MAX_EVENTS = 20;
// Declared automation only. A crawler that hides is not caught here; the dashboard labels the figures accordingly.
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|monitor|curl|wget|python|java\/|okhttp|axios|node-fetch|scrapy|phantom|puppeteer|playwright|facebookexternalhit|embedly/i;

const isBot = agent => typeof agent !== 'string' || agent.length < 20 || BOT.test(agent);
// A tool published after the last deployment is counted as tools/other until the list is refreshed.
const pageKey = value => typeof value !== 'string' ? null : GROUPS.has(value) ? value : /^tools\/[a-z0-9-]{1,60}$/.test(value) ? TOOLS.has(value.slice(6)) ? value : 'tools/other' : null;

// Turns one browser batch into counter names. Returns null when anything outside the lists is sent.
function countsFor(body, {country} = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || body.v !== 1) return null;
  if (!SOURCES.has(body.source) || !DEVICES.has(body.device) || !Array.isArray(body.events) || !body.events.length || body.events.length > MAX_EVENTS) return null;
  const place = /^[A-Z]{2}$/.test(country || '') && country !== 'ZZ' ? country : 'unknown', counts = {};
  const add = key => { counts[key] = (counts[key] || 0) + 1; };
  for (const item of body.events) {
    if (!item || typeof item !== 'object' || !EVENTS.has(item.e)) return null;
    const page = pageKey(item.p); if (!page) return null;
    if (item.t !== undefined && !TIERS.has(item.t)) return null;
    if (item.k !== undefined && !(typeof item.k === 'string' && WORD.test(item.k))) return null;
    if (item.x !== undefined && !(Array.isArray(item.x) && item.x.length === 2 && item.x.every(w => typeof w === 'string' && WORD.test(w)))) return null;
    add('event|' + item.e);
    if (item.e === 'page') add('page|' + page);
    if (['visit', 'signup_done', 'checkout_start'].includes(item.e)) { add(`source|${item.e}|${body.source}`); add(`device|${item.e}|${body.device}`); add(`country|${item.e}|${place}`); }
    if (['signup_open', 'signup_done', 'upgrade_click'].includes(item.e)) add(`from|${item.e}|${page}`);
    if (item.t) add(`tier|${item.e}|${item.t}`);
    if (item.k && item.e.startsWith('promo_')) add(`promo|${item.k}|${item.e.slice(6)}`);
    if (item.x) add(`test|${item.x[0]}|${item.x[1]}|${item.e}`);
  }
  return counts;
}

const dayOf = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
function mergeCounts(list) { const out = {}; for (const counts of list) for (const [key, n] of Object.entries(counts || {})) if (Number.isSafeInteger(n) && n > 0) out[key] = (out[key] || 0) + n; return out; }

// Two-sided test for a difference between two conversion rates. It never names a winner from a small sample.
function compareRates(a, b, minimum = 1000) {
  const valid = x => Number.isSafeInteger(x?.visits) && Number.isSafeInteger(x?.conversions) && x.visits > 0 && x.conversions >= 0 && x.conversions <= x.visits;
  if (!valid(a) || !valid(b)) return {status: 'no-data'};
  const ra = a.conversions / a.visits, rb = b.conversions / b.visits, difference = rb - ra;
  if (a.visits < minimum || b.visits < minimum || Math.min(a.conversions, b.conversions, a.visits - a.conversions, b.visits - b.conversions) < 10) return {status: 'too-early', rateA: ra, rateB: rb, difference};
  const pooled = (a.conversions + b.conversions) / (a.visits + b.visits), z = difference / Math.sqrt(pooled * (1 - pooled) * (1 / a.visits + 1 / b.visits));
  const margin = 1.96 * Math.sqrt(ra * (1 - ra) / a.visits + rb * (1 - rb) / b.visits);
  return {status: Math.abs(z) >= 1.96 ? 'difference' : 'no-clear-difference', rateA: ra, rateB: rb, difference, low: difference - margin, high: difference + margin};
}
module.exports = {countsFor, mergeCounts, compareRates, isBot, pageKey, dayOf, GROUPS, EVENTS, SOURCES, DEVICES, TOOLS, MAX_EVENTS};
