'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), {JSDOM} = require('jsdom');
const root = path.resolve(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), code = read('assets/js/growth.js');
const {countsFor, GROUPS, SOURCES} = require('../backend/growth-core.cjs');
function open(url = 'https://fynxnews.com/tools/crypto', {referrer = 'https://www.google.com/', stored = {}, gpc = false, tests} = {}) {
  const dom = new JSDOM('<!doctype html><html lang="en"><body><a id="join" href="/auth/signup?returnTo=%2F">Join</a><a id="up" href="/pro?plan=plus#plans">Plans</a></body></html>', {url, referrer, runScripts: 'outside-only', pretendToBeVisual: true});
  const {window} = dom, sent = []; window.__FYNX_GROWTH_TEST__ = true; if (tests) window.__FYNX_GROWTH_TESTS__ = tests;
  if (gpc) Object.defineProperty(window.navigator, 'globalPrivacyControl', {value: true});
  window.innerWidth = 390; window.innerHeight = 844; window.matchMedia = () => ({matches: true}); window.fetch = async (to, options) => { sent.push(JSON.parse(options.body)); return {}; };
  window.document.addEventListener('click', e => e.preventDefault());
  for (const [k, v] of Object.entries(stored)) window.localStorage.setItem(k, v);
  const timers = []; window.setTimeout = (fn, ms) => { timers.push([ms, fn]); return timers.length; }; window.clearTimeout = () => {};
  window.eval(code); return {window, doc: window.document, sent, ask: () => timers.find(t => t[0] === 6000)[1](), growth: window.FynxGrowth, close: () => window.close()};
}
const YES = {'fynx.measure.choice': 'yes'};
test('nothing is sent or remembered before a yes, and a no stays a no', () => {
  const p = open(); p.growth.track('visit'); p.growth.flush();
  assert.equal(p.sent.length, 0); assert.deepEqual(Object.keys(p.window.localStorage), []); assert.deepEqual(Object.keys(p.window.sessionStorage), []);
  p.ask(); const bar = p.doc.getElementById('fx-measure'), buttons = [...bar.querySelectorAll('button')];
  assert.deepEqual(buttons.map(b => b.textContent), ['No', 'Yes'], 'both answers are equally easy');
  buttons[0].click(); assert.equal(p.doc.getElementById('fx-measure'), null); p.growth.track('page'); p.growth.flush(); assert.equal(p.sent.length, 0);
  p.ask(); assert.equal(p.doc.getElementById('fx-measure'), null, 'not asked again'); p.close();
});
test('a yes sends one valid batch of fixed words', () => {
  const p = open('https://fynxnews.com/tools/crypto?fee=0.1&balance=9000#x'); p.ask(); p.doc.querySelectorAll('#fx-measure button')[1].click();
  p.doc.getElementById('join').click(); p.doc.getElementById('up').click(); p.growth.flush();
  assert.equal(p.sent.length, 1); const counts = countsFor(p.sent[0], {country: 'US'}); assert(counts, 'the server accepts the batch');
  for (const key of ['event|visit', 'event|day', 'source|visit|google', 'device|visit|phone', 'page|tools/crypto', 'from|signup_open|tools/crypto', 'tier|upgrade_click|plus']) assert.equal(counts[key], 1, key);
  assert(!/9000|0\.1|balance|returnTo/.test(JSON.stringify(p.sent))); p.close();
});
test('Global Privacy Control is a no even after an earlier yes', () => {
  const p = open(undefined, {stored: YES, gpc: true}); p.ask(); p.growth.flush(); assert.equal(p.growth.choice(), 'no'); assert.equal(p.sent.length, 0); assert.equal(p.doc.getElementById('fx-measure'), null); p.close();
});
test('taking back a yes removes everything except the answer', () => {
  const p = open(undefined, {stored: YES, tests: {'signup-line': ['a', 'b']}}); p.growth.variant('signup-line'); p.growth.choose('no'); p.growth.flush();
  assert.equal(p.sent.length, 0); assert.deepEqual(Object.keys(p.window.localStorage), ['fynx.measure.choice']); assert.equal(p.window.sessionStorage.length, 0); p.close();
});
test('sign-in, checkout and account pages never show the question', () => {
  for (const url of ['https://fynxnews.com/auth/signup', 'https://fynxnews.com/welcome', 'https://fynxnews.com/pro?checkout=complete', 'https://fynxnews.com/owner']) { const p = open(url); p.ask(); assert.equal(p.doc.getElementById('fx-measure'), null, url); p.close(); }
});
test('page and source names match the server lists', () => {
  const p = open(); for (const [url, name] of [['/', 'home'], ['/home', 'dashboard'], ['/es/calendar', 'calendar'], ['/news/article', 'news'], ['/learn/lessons/forex/x', 'learn'], ['/personal-finance/budgeting', 'money'], ['/tools/pip.html', 'tools/pip'], ['/profile', 'other']]) { assert.equal(p.growth._page(url), name, url); assert(GROUPS.has(name) || name.startsWith('tools/')); }
  for (const [ref, search, name] of [['', '', 'direct'], ['https://www.google.co.uk/', '', 'google'], ['https://chatgpt.com/', '', 'ai'], ['https://t.co/x', '', 'x'], ['https://www.fynxfinanceworld.com/api/', '', 'direct'], ['https://example.org/', '', 'referral'], ['', '?utm_source=newsletter', 'email'], ['https://notgoogle.com.evil.example/', '', 'referral'], ['', '?invite=ABC', 'invite']]) { assert.equal(p.growth._source(ref, search), name, ref + search); assert(SOURCES.has(name)); } p.close();
});
test('tests show the current version without a yes and stay put with one', () => {
  const tests = {'signup-line': ['a', 'b']}, none = open(undefined, {tests}); for (let i = 0; i < 20; i++) assert.equal(none.growth.variant('signup-line'), 'a'); assert.equal(none.growth.variant('unknown'), null); none.close();
  const p = open(undefined, {tests, stored: YES}), first = p.growth.variant('signup-line'); for (let i = 0; i < 20; i++) assert.equal(p.growth.variant('signup-line'), first); p.doc.getElementById('join').click(); p.growth.flush();
  assert.equal(countsFor(p.sent[0])[`test|signup-line|${first}|signup_open`], 1); p.close();
});
test('counting is off until the endpoint is deployed, and the cookie page describes it', () => {
  const init = read('assets/js/site-theme-init.js'); assert.match(init, /FYNX_GROWTH = Object\.freeze\(\{visits: (?:true|false)/); assert.match(init, /if \(GROWTH\.visits && \['fynxnews\.com', 'www\.fynxfinanceworld\.com'\]/);
  const cookie = read('cookie-policy.html'); assert.match(cookie, /id="visit-counts"/); assert.match(cookie, /data-measure="no"/); assert.doesNotMatch(cookie, /measure a site<\/td><td data-label="On FYNX">No</);
  assert.match(read('privacy.html'), /cookie-policy#visit-counts/);
});
