'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), {JSDOM} = require('jsdom');
const root = path.resolve(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), P = require('../assets/js/promotions.js');
const {PLANS} = require('../backend/consumer-core.cjs'), {access} = require('../backend/web-access.cjs'), DAY = 86400000, NOW = Date.parse('2027-01-10T12:00:00Z');
test('every suggestion points at a real page and picture and names the plan that includes it', () => {
  for (const p of P.LIST) {
    const [page, hash] = p.href.split('#'); assert(fs.existsSync(path.join(root, page.slice(1) + '.html')), p.href); assert(fs.existsSync(path.join(root, 'assets/img/previews', p.image + '.webp')), p.image);
    if (hash) assert.equal(access({tier: p.plan}).terminal, 'full', p.id + ' needs the full Terminal');
    const tool = {'/tools/journal-analytics': 'analytics', '/tools/scenario-comparison': 'scenarios', '/tools/portfolio-stress-test': 'portfolio', '/tools/drawdown-simulator': 'simulation'}[page];
    if (tool) assert.equal(Object.keys(PLANS).find(k => PLANS[k].products.includes(tool)), p.plan, p.id + ' names the lowest plan');
    assert.match(p.id, /^[a-z0-9][a-z0-9-]{0,31}$/); assert(!/!|hurry|today only|limited|guarantee/i.test(p.title + p.text));
  }
});
test('limits: not on a first page, once a day, quiet after closing, never for members who have it', () => {
  const path = '/tools/position-size', m = {pages: 5, last: 0, seen: {}}, pick = (tier, memory, now = NOW) => P.choose(path, tier, memory, now)?.id || null;
  assert.equal(pick('guest', m), 'risk-scenarios'); assert.equal(pick('free', m), 'risk-scenarios'); for (const tier of ['starter', 'plus', 'pro', null, 'owner']) assert.equal(pick(tier, m), null, String(tier));
  assert.equal(pick('guest', {...m, pages: 1}), null); assert.equal(pick('guest', {...m, last: NOW - DAY / 2}), null); assert.equal(pick('guest', {...m, last: NOW - DAY - 1}), 'risk-scenarios');
  assert.equal(pick('guest', {...m, seen: {'risk-scenarios': {closed: NOW - 59 * DAY}}}), null); assert.equal(pick('guest', {...m, seen: {'risk-scenarios': {closed: NOW - 61 * DAY}}}), 'risk-scenarios');
  assert.equal(pick('guest', {...m, seen: {'risk-scenarios': {clicked: NOW - DAY}}}), null); assert.equal(pick('guest', {...m, seen: {'risk-scenarios': {shown: 4, at: NOW - 2 * DAY}}}), null);
  assert.equal(P.choose('/news', 'guest', m, NOW), null); assert.equal(P.choose(path, 'guest', 'broken', NOW), null);
});
async function open({memory = {pages: 5, last: 0, seen: {}}, plan, member = false, lang = 'en', consent = true} = {}) {
  const dom = new JSDOM(`<!doctype html><html lang="${lang}"><body><main><h1>Tool</h1><section class="resource-related"></section></main></body></html>`, {url: 'https://fynxnews.com/tools/position-size', runScripts: 'outside-only'}), {window} = dom;
  window.localStorage.setItem(P.KEY, JSON.stringify(memory)); if (member) window.localStorage.setItem('fynx_auth_email', 'reader@example.test'); if (plan) window.FYNXPlan = {ready: async () => plan};
  await new Promise(r => window.document.readyState === 'complete' ? r() : window.addEventListener('load', r)); window.FynxConsent = {allows: name => name === 'personalization' && consent}; window.eval(read('assets/js/promotions.js')); await new Promise(r => setTimeout(r, 20)); return {window, doc: window.document, box: () => window.document.querySelector('.fx-promo'), memory: () => JSON.parse(window.localStorage.getItem(P.KEY))};
}
test('the card sits before the related links, can be closed for good, and remembers a click', async () => {
  const p = await open(), box = p.box(); assert(box.nextElementSibling.classList.contains('resource-related')); assert.equal(box.querySelector('button').getAttribute('aria-label'), 'Hide this suggestion'); assert.equal(p.memory().seen['risk-scenarios'].shown, 1);
  assert.equal(box.querySelectorAll('a')[1].getAttribute('href'), '/pro?plan=starter#plans'); box.querySelector('button').click(); assert.equal(p.box(), null); assert(p.memory().seen['risk-scenarios'].closed);
});
test('without a yes to personalization, nothing is shown or remembered', async () => {
  const memory = {pages: 5, last: 0, seen: {}}, p = await open({memory, consent: false}); assert.equal(p.box(), null); assert.deepEqual(p.memory(), memory);
});
test('nothing shows while a membership is unknown, for members, or on language editions', async () => {
  for (const plan of [{tier: 'free', signedIn: true, verified: false}, {tier: 'plus', signedIn: true, verified: true}, {tier: 'free', signedIn: true, verified: true, billingIssue: {}}, {tier: 'free', signedIn: true, verified: true, tester: true}]) assert.equal((await open({member: true, plan})).box(), null, JSON.stringify(plan));
  assert((await open({member: true, plan: {tier: 'free', signedIn: true, verified: true}})).box()); assert.equal((await open({lang: 'es'})).box(), null); assert.equal((await open({memory: {pages: 0, last: 0, seen: {}}})).box(), null);
});
// After the switch to monthly and yearly prices, scripts/test-plans-proposal.cjs checks the new table instead.
test('the plan table matches what the server gives each plan', {skip: read('pro.html').includes('data-period-choice') && 'three-plan table'}, () => {
  const doc = new JSDOM(read('pro.html')).window.document, row = name => [...doc.querySelector(`[data-row="${name}"]`).querySelectorAll('td')].map(c => c.textContent), order = [null, 'starter', 'plus', 'pro'];
  const each = f => order.map(t => t ? f(PLANS[t], t) : null), money = p => '$' + (p.cents / 100).toFixed(2) + ' / ' + p.interval;
  assert.deepEqual(row('price').slice(1), each(money).slice(1)); assert.deepEqual(row('tools').slice(1), each(p => String(p.products.length)).slice(1)); assert.deepEqual(row('saved').slice(1), each(p => String(p.saved)).slice(1));
  for (const tool of ['portfolio', 'simulation']) assert.deepEqual(row(tool), order.map(t => t && PLANS[t].products.includes(tool) ? 'Yes' : 'No'));
  assert.deepEqual(row('reading'), order.map(t => access({tier: t}).reading ? 'Yes' : 'No')); assert.deepEqual(row('terminal'), order.map(t => ({markets: require('../content/plans-section.cjs').markets, full: 'Every desk'})[access({tier: t}).terminal] || 'Historical market replay'));
});
