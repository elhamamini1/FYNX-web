'use strict';
// The proposed prices are not on sale. These tests rehearse the switch on a temporary copy and compare every claim with
// the server's own rules, so approval is the only thing left.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), {JSDOM} = require('jsdom');
const root = path.resolve(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), {PROPOSED, active, sellable} = require('../backend/consumer-catalog.cjs'), {PLANS} = require('../backend/consumer-core.cjs'), {access} = require('../backend/web-access.cjs'), {render, saving} = require('../content/plans-section.cjs');
const waiting = !sellable(PROPOSED), IDS = {'starter.month': 'price_rehearsal1', 'starter.year': 'price_rehearsal2', 'plus.year': 'price_rehearsal3'};
test('the table claims only what the server gives each plan', () => {
  const doc = new JSDOM(render(PROPOSED)).window.document, row = n => [...doc.querySelector(`[data-row="${n}"]`).querySelectorAll('td')].map(c => c.textContent), order = [null, 'starter', 'plus'], yes = f => order.map(t => f(t) ? 'Yes' : 'No');
  assert.deepEqual(row('price'), ['$0', '$5.99', '$9.99']); assert.deepEqual(row('year'), ['$0', '$59.99', '$99.99']); assert.deepEqual(row('reading'), yes(t => access({tier: t}).reading)); assert.deepEqual(row('portfolio'), yes(t => t && PLANS[t].products.includes('portfolio'))); assert.deepEqual(row('analytics'), yes(t => t && PLANS[t].products.includes('analytics') && PLANS[t].products.includes('export')));
  assert.deepEqual(row('tools').slice(1), ['starter', 'plus'].map(t => String(PLANS[t].products.length))); assert.deepEqual(row('saved').slice(1), ['starter', 'plus'].map(t => String(PLANS[t].saved))); assert.equal(access({tier: 'plus'}).terminal, 'markets'); assert.match(row('terminal')[2], /^Markets desk/); assert.equal(access({tier: 'starter'}).terminal, null); assert.deepEqual(row('terminal').slice(0,2), ['Historical market replay','Historical market replay']);
});
test('yearly savings are exact and yearly is never preselected', () => {
  assert.equal(saving(PROPOSED, 'starter'), 1189); assert.equal(saving(PROPOSED, 'plus'), 1989); const doc = new JSDOM(render(PROPOSED)).window.document;
  assert.match(doc.body.textContent, /\$11\.89 less than 12 monthly payments/); assert.equal(doc.querySelector('[data-period="month"]').getAttribute('aria-pressed'), 'true'); for (const x of doc.querySelectorAll('[data-price="year"]')) assert.equal(x.hidden, true); assert.doesNotMatch(doc.body.textContent, /free for|trial/i, 'no trial is advertised while it is off');
  assert.match(render(PROPOSED, {trialDays: 7}), /charged when the trial ends unless you cancel/);
});
test('choosing yearly changes the prices shown and what the button orders', () => {
  const dom = new JSDOM(`<body>${render(PROPOSED)}</body>`, {url: 'https://fynxnews.com/pro?tool=risk', runScripts: 'outside-only'}), {window} = dom, d = window.document; window.eval(read('assets/js/plan-period.js')); const plus = d.querySelector('[data-plan="plus"]'); assert.equal(plus.dataset.interval, 'month');
  d.querySelector('[data-period="year"]').click(); assert.equal(plus.dataset.interval, 'year'); assert.equal(d.querySelector('[data-plan="pro"]').dataset.interval, 'month', 'Professional has no yearly price'); assert.equal(window.location.search, '?tool=risk&billing=year'); assert.equal([...d.querySelectorAll('h3[data-price]')].filter(x => !x.hidden).map(x => x.textContent).join(), '$59.99/ year,$99.99/ year'); window.close();
});
test('the live page still shows the live prices', {skip: !waiting}, () => { assert(read('pro.html').includes(`data-web-catalog="${active.id}"`)); assert.equal(active.id, 'web-202612'); assert.match(read('pro.html'), /\$2\.99 weekly/); assert(!read('pro.html').includes('data-period-choice')); });
test('the switch needs approval and every price, then changes page, script and server together', {skip: !waiting}, () => {
  const {activate} = require('../ops/activate-consumer-catalog.cjs'), copy = fs.mkdtempSync(path.join(os.tmpdir(), 'plans-'));
  try {
    for (const f of ['pro.html', 'assets/js/fynx-plan.js', 'backend/consumer-catalog.cjs', 'backend/consumer-core.cjs', 'content/plans-section.cjs', 'backend/consumer-offers.cjs', ...fs.readdirSync(path.join(root, 'scripts/release-asset-overrides')).map(x => 'scripts/release-asset-overrides/' + x)]) { fs.mkdirSync(path.dirname(path.join(copy, f)), {recursive: true}); fs.copyFileSync(path.join(root, f), path.join(copy, f)); }
    fs.writeFileSync(path.join(copy, 'package.json'), '{}'); fs.symlinkSync(path.join(root, 'backend/node_modules'), path.join(copy, 'backend/node_modules'));
    assert.throws(() => activate(copy, {'starter.month': IDS['starter.month']}, {version: 'x-1'}), /Every new price/); assert.throws(() => activate(copy, {...IDS, 'starter.month': 'sk_live_oops'}, {version: 'x-1'}), /Not a Stripe price ID/);
    const next = activate(copy, IDS, {version: '20270101-prices-1'}); delete require.cache[require.resolve(path.join(copy, 'backend/consumer-core.cjs'))]; const page = fs.readFileSync(path.join(copy, 'pro.html'), 'utf8'), js = fs.readFileSync(path.join(copy, 'assets/js/fynx-plan.js'), 'utf8'), core = require(path.join(copy, 'backend/consumer-core.cjs'));
    assert.equal(next.id, 'web-202701'); assert(page.includes('data-web-catalog="web-202701"')); assert(page.includes('/assets/js/plan-period.js')); assert.doesNotMatch(page, /\$2\.99|\/ week/); assert.match(js, /CATALOG = 'web-202701', PRICES = \{starter: '\$5\.99', plus: '\$9\.99', pro: '\$20\.99'\}/); assert.deepEqual([core.PLANS.starter.cents, core.PLANS.starter.interval], [599, 'month']);
    const doc = new JSDOM(page).window.document; assert.equal(doc.querySelectorAll('#plans').length, 1); assert(doc.querySelector('#plans .fxm-faq'), 'the questions stay on the page'); assert.equal(doc.querySelector('.fxm-trial'), null, 'no trial is offered while it is off'); assert.deepEqual([...doc.querySelectorAll('[data-plan]')].map(b => b.dataset.plan), ['starter', 'plus', 'pro']); assert.throws(() => activate(copy, IDS, {version: 'x-2'}), /already approved/);
  } finally { fs.rmSync(copy, {recursive: true, force: true}); }
});
test('price creation is repeatable and refuses a mismatch', async () => {
  const {createPrices} = require('../ops/create-consumer-prices.cjs'), made = []; const stripe = {prices: {list: async ({lookup_keys}) => ({data: made.filter(p => p.lookup_key === lookup_keys[0])}), create: async p => { const x = {...p, id: 'price_made' + made.length + 'abcde', livemode: false}; made.push(x); return x; }}, products: {create: async () => ({id: 'prod_1'})}};
  const a = await createPrices(stripe, {live: false}); if (waiting) assert.deepEqual(Object.keys(a), ['starter.month', 'starter.year', 'plus.year']); assert.deepEqual(await createPrices(stripe, {live: false}), a); if (waiting) await assert.rejects(createPrices(stripe, {live: true}), /different price/);
});
