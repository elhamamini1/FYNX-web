'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), {JSDOM} = require('jsdom');
const root = path.resolve(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), code = read('assets/js/growth.js'), consent = read('assets/js/consent.js');
const {countsFor, GROUPS, SOURCES} = require('../backend/growth-core.cjs');
function open(url = 'https://fynxnews.com/tools/crypto', {referrer = 'https://www.google.com/', stored = {}, gpc = false, tests} = {}) {
  const dom = new JSDOM('<!doctype html><html lang="en"><body><a id="join" href="/auth/signup?returnTo=%2F">Join</a><a id="up" href="/pro?plan=plus#plans">Plans</a></body></html>', {url, referrer, runScripts: 'outside-only', pretendToBeVisual: true});
  const {window} = dom, sent = []; window.__FYNX_GROWTH_TEST__ = true; if (tests) window.__FYNX_GROWTH_TESTS__ = tests;
  if (gpc) Object.defineProperty(window.navigator, 'globalPrivacyControl', {value: true});
  window.innerWidth = 390; window.innerHeight = 844; window.matchMedia = () => ({matches: true}); window.fetch = async (to, options) => { sent.push(JSON.parse(options.body)); return {}; };
  window.document.addEventListener('click', e => e.preventDefault());
  for (const [k, v] of Object.entries(stored)) window.localStorage.setItem(k, v);
  const timers = []; window.setTimeout = (fn, ms) => { timers.push([ms, fn]); return timers.length; }; window.clearTimeout = () => {};
  window.eval(consent); const load = () => { if (!window.FynxGrowth && window.document.querySelector('script[data-fynx-growth]')) window.eval(code); return window.FynxGrowth; }; load();
  return {window, doc: window.document, sent, load, get growth() { return window.FynxGrowth; }, consent: window.FynxConsent, close: () => window.close()};
}
const YES = {'fynx.consent.v1': JSON.stringify({v: 1, at: new Date().toISOString(), analytics: true, personalization: false})};
test('visit counting is not even loaded before a yes, or after a no', () => {
  const p = open(); assert.equal(p.growth, undefined); assert.deepEqual(Object.keys(p.window.localStorage), []); assert.deepEqual(Object.keys(p.window.sessionStorage), []);
  p.consent.choose({}, 'reject'); assert.equal(p.load(), undefined); assert.equal(p.sent.length, 0); assert.deepEqual(Object.keys(p.window.localStorage), ['fynx.consent.v1']); p.close();
});
test('a yes sends one valid batch of fixed words', () => {
  const p = open('https://fynxnews.com/tools/crypto?fee=0.1&balance=9000#x'); p.consent.choose({analytics: true}); p.load();
  p.doc.getElementById('join').click(); p.doc.getElementById('up').click(); p.growth.flush();
  assert.equal(p.sent.length, 1); const counts = countsFor(p.sent[0], {country: 'US'}); assert(counts, 'the server accepts the batch');
  for (const key of ['event|visit', 'event|day', 'source|visit|google', 'device|visit|phone', 'page|tools/crypto', 'from|signup_open|tools/crypto', 'tier|upgrade_click|plus']) assert.equal(counts[key], 1, key);
  assert(!/9000|0\.1|balance|returnTo/.test(JSON.stringify(p.sent))); p.close();
});
test('personalization alone does not start visit counts', () => {
  const p = open(); p.consent.choose({personalization: true}); assert.equal(p.load(), undefined); p.close();
});
test('Global Privacy Control is a no even after an earlier yes', () => {
  const p = open(undefined, {stored: YES, gpc: true}); assert.equal(p.growth, undefined); assert.equal(p.consent.allows('analytics'), false); assert.equal(p.sent.length, 0); p.close();
});
test('taking back a yes drops what was waiting and removes everything except the answer', () => {
  const p = open(undefined, {stored: YES, tests: {'signup-line': ['a', 'b']}}); p.growth.variant('signup-line'); assert(p.window.sessionStorage.length > 0); p.consent.choose({}); assert.equal(p.growth.track('page'), false); p.growth.flush();
  assert.equal(p.sent.length, 0); assert.deepEqual(Object.keys(p.window.localStorage), ['fynx.consent.v1']); assert.equal(p.window.sessionStorage.length, 0); p.close();
});
test('page and source names match the server lists', () => {
  const p = open(undefined, {stored: YES}); for (const [url, name] of [['/', 'home'], ['/home', 'dashboard'], ['/es/calendar', 'calendar'], ['/news/article', 'news'], ['/learn/lessons/forex/x', 'learn'], ['/personal-finance/budgeting', 'money'], ['/tools/pip.html', 'tools/pip'], ['/profile', 'other']]) { assert.equal(p.growth._page(url), name, url); assert(GROUPS.has(name) || name.startsWith('tools/')); }
  for (const [ref, search, name] of [['', '', 'direct'], ['https://www.google.co.uk/', '', 'google'], ['https://chatgpt.com/', '', 'ai'], ['https://t.co/x', '', 'x'], ['https://www.fynxfinanceworld.com/api/', '', 'direct'], ['https://example.org/', '', 'referral'], ['', '?utm_source=newsletter', 'email'], ['https://notgoogle.com.evil.example/', '', 'referral'], ['', '?invite=ABC', 'invite']]) { assert.equal(p.growth._source(ref, search), name, ref + search); assert(SOURCES.has(name)); } p.close();
});
test('tests show the current version without a yes and stay put with one', () => {
  const tests = {'signup-line': ['a', 'b']}, none = open(undefined, {tests, stored: YES}); none.consent.choose({}); for (let i = 0; i < 20; i++) assert.equal(none.growth.variant('signup-line'), 'a'); assert.equal(none.growth.variant('unknown'), null); none.close();
  const p = open(undefined, {tests, stored: YES}), first = p.growth.variant('signup-line'); for (let i = 0; i < 20; i++) assert.equal(p.growth.variant('signup-line'), first); p.doc.getElementById('join').click(); p.growth.flush();
  assert.equal(countsFor(p.sent[0])[`test|signup-line|${first}|signup_open`], 1); p.close();
});
test('the policy pages describe what is counted and where to change it', () => {
  assert.match(read('assets/js/site-theme-init.js'), /FYNX_GROWTH = Object\.freeze\(\{visits: (?:true|false)/);
  const cookie = read('cookie-policy.html'); assert.match(cookie, /id="visit-counts"/); assert.match(cookie, /id="cookie-settings"/); assert.match(cookie, /data-cookie-settings/); assert.doesNotMatch(cookie, /fynx\.measure\.choice/);
  assert.match(read('privacy.html'), /cookie-policy#visit-counts/); assert.match(read('privacy.html'), /cookie-policy#cookie-settings/);
});
