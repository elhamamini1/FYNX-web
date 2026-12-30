'use strict';
// Quick Subscribe (assets/js/quick-plans.js): the Products page bar and the plan window opened from the menus.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const source = read('assets/js/quick-plans.js').replace(/^export async function (\w+)/gm, 'window.quick = window.quick || {}; window.quick.$1 = $1; async function $1');
const wait = (ms = 0) => new Promise(done => setTimeout(done, ms));

function page({tier = 'guest', signedIn = tier !== 'guest', verified = signedIn, email = signedIn, narrow = false, checkout = async () => {}, ...state} = {}) {
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', {url: 'https://fynxnews.com/tools/pip', runScripts: 'outside-only', pretendToBeVisual: true}), w = dom.window, calls = [];
  w.matchMedia = () => ({matches: narrow}); w.innerHeight = 900; w.ResizeObserver = class { observe() {} disconnect() {} };
  if (email) w.localStorage.setItem('fynx_auth_email', 'a@example.com');
  w.FYNXPlan = {tier, owner: !!state.owner, NAMES: {starter: 'Essential', plus: 'Plus', pro: 'Professional'}, PRICES: {starter: '$2.99', plus: '$9.99', pro: '$20.99'}, PERIODS: {starter: 'week', plus: 'month', pro: 'month'},
    yearlyCost: tier => ({starter:{total:'$155.48',count:52},plus:{total:'$119.88',count:12},pro:{total:'$251.88',count:12}})[tier],
    ready: async () => { calls.push('ready'); return {tier, signedIn, verified, ...state}; }, paywall: o => calls.push(['paywall', o]), checkout: async t => { calls.push(['checkout', t]); return checkout(t); }};
  w.eval(source); return {w, calls, bar: () => w.document.querySelector('.fq-bar')};
}

test('Every price in the bar comes from the plan catalog, with renewal terms for the chosen plan', async () => {
  assert.doesNotMatch(read('assets/js/quick-plans.js'), /\$\d/);
  const {w, calls, bar} = page(); await w.quick.bar();
  assert.ok(bar()); assert.deepEqual(calls, [], 'a guest is not made to wait for an account check');
  assert.match(bar().textContent, /Compare yearly costs/); assert.match(bar().querySelector('.fq-fine').textContent, /^\$9\.99 in USD, charged every month until you cancel/);
  assert.deepEqual([...bar().querySelectorAll('label span')].map(el => el.textContent), ['$119.88 over a year','$251.88 over a year','$155.48 over a year']);
  const essential = bar().querySelector('input[value=starter]'); essential.checked = true; essential.dispatchEvent(new w.Event('change', {bubbles: true}));
  assert.match(bar().querySelector('.fq-fine').textContent, /^\$2\.99 in USD, charged every week/);
  bar().querySelector('form').dispatchEvent(new w.Event('submit', {cancelable: true})); await wait();
  assert.deepEqual(calls, [['checkout', 'starter']]);
});

test('Members, testers, owners and accounts that could not be checked never see the bar', async () => {
  for (const who of [{tier: 'starter'}, {tier: 'plus'}, {tier: 'pro'}, {tier: 'free', tester: true}, {tier: 'pro', owner: true}, {tier: 'free', verified: false}, {tier: 'free', billingIssue: {reason: 'past_due'}}]) {
    const {w, bar} = page(who); await w.quick.bar(); assert.equal(bar(), null, JSON.stringify(who));
  }
  const {w, bar} = page({tier: 'free'}); await w.quick.bar(); assert.ok(bar());
});

test('It folds on phones, closes for the visit and gives way to the cookie question', async () => {
  const {w, bar} = page({narrow: true}); await w.quick.bar();
  const toggle = bar().querySelector('.fq-toggle'), form = bar().querySelector('form');
  assert.equal(form.hidden, true); assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  toggle.click(); assert.equal(form.hidden, false); assert.equal(toggle.textContent, 'Hide plans');
  const host = w.document.createElement('div'); host.id = 'fynx-consent'; host.attachShadow({mode: 'open'}).innerHTML = '<div class="bar"></div>'; w.document.body.append(host);
  w.dispatchEvent(new w.Event('fynx:consent-banner')); assert.equal(bar().hidden, true); assert.ok(!w.document.documentElement.classList.contains('fq-on'));
  host.remove(); w.dispatchEvent(new w.Event('fynx:consent-banner')); assert.equal(bar().hidden, false);
  bar().querySelector('.fq-close').click(); assert.equal(bar(), null); await w.quick.bar(); assert.equal(bar(), null, 'stays closed for the visit');
});

test('A failed checkout says why and lets the visitor try again', async () => {
  const {w, bar} = page({checkout: async () => { throw Error('Refresh your membership.'); }}); await w.quick.bar();
  bar().querySelector('form').dispatchEvent(new w.Event('submit', {cancelable: true})); await wait();
  assert.equal(bar().querySelector('[role=alert]').textContent, 'Refresh your membership.'); assert.equal(bar().querySelector('.fq-go').disabled, false);
});

test('Quick Subscribe opens the plan window, and both menus and the Products page load it', async () => {
  const {w, calls} = page(); await w.quick.open();
  assert.equal(calls[0][0], 'paywall'); assert.equal(calls[0][1].reason, 'plans');
  for (const f of ['assets/js/public-menu.js', 'assets/js/iphone-navigation.js']) { assert.match(read(f), /\+ Quick Subscribe/); assert.match(read(f), /quick-plans\.js/); }
  assert.match(read('products.html'), /<script type="module" src="\/assets\/js\/quick-plans\.js/); assert.match(read('scripts/build-company-products.cjs'), /quick-plans\.js/);
});
