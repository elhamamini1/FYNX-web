'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const C = require('../assets/js/compare.js');
const html = fs.readFileSync(require.resolve('../compare.html'), 'utf8');

test('comparison menu, calculators and direct provider sources agree', () => {
  const links = [...html.matchAll(/href="\?product=([a-z-]+)"/g)].map(m => m[1]);
  assert.equal(links.length, 31);
  assert.deepEqual(links.sort(), Object.keys(C.providers).sort());
  assert.deepEqual(links, Object.keys(C.guides).sort());
  const routes = new Set(Object.values(require('../assets/config/url-routes.json')));
  for (const key of links) {
    assert.ok(routes.has(C.guides[key][2].split('#')[0]), key + ' guide');
    assert.ok(C.modelFor(key)?.run);
    assert.ok(C.providers[key].length >= 2);
    assert.equal(new Set(C.providers[key].map(p => p.id)).size, C.providers[key].length);
    for (const p of C.providers[key]) {
      const u = new URL(p.url);
      assert.equal(u.protocol, 'https:');
      assert.equal(u.search, '');
      assert.ok(p.feature && p.check);
      assert.match(p.observed, /^\d{4}-\d\d-\d\d$/);
    }
  }
});

test('provider directory filters, sorts and leaves default scenarios in their original order', () => {
  const titles = Object.fromEntries([...html.matchAll(/href="\?product=([a-z-]+)">([^<]+)</g)].map(m => [m[1], m[2]]));
  assert.equal(C.profiles(titles).length, 71);
  assert.equal(C.profiles(titles, 'savings', 'high-yield').length, 5);
  assert.equal(C.profiles(titles, '', 'HYSA Marcus')[0].key, 'savings');
  assert.equal(C.profiles(titles, '', 'cryptocurrency').length, 4);
  assert.equal(C.profiles(titles, '', 'no-such-product').length, 0);
  assert.equal(C.profiles(titles, 'payments', 'stripe')[0].p.id, 'stripe');
  assert.equal(C.profiles(titles, 'payments', 'schwab').length, 0);
  const byDate = C.profiles(titles, '', '', 'date');
  assert.equal(byDate[0].p.observed, '2026-12-31');
  assert.equal(byDate.at(-1).p.observed, '2026-12-29');
  for (const sort of ['product', 'name']) {
    const names = C.profiles(titles, '', '', sort).map(row => sort === 'product' ? row.title : row.p.name);
    assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, 'en')));
  }
  assert.equal(C.providers.savings[0].id, 'marcus');
  assert.equal(C.profiles(titles, 'business-banking', 'business checking').length, 2);
  assert.equal(C.profiles(titles, 'robo', 'automated').length, 2);
  assert.equal(C.profiles(titles, 'ira', 'retirement').length, 2);
  assert.equal(C.providers.payments.find(p => p.id === 'stripe').url, 'https://stripe.com/us/pricing');
});

test('business banking, processing and software compare fixed and variable charges once', () => {
  const bank = C.modelFor('business-banking'), terms = {monthly: 15, charged: 5, included: 100, excess: 0.25, other: 10};
  assert.deepEqual(bank.run({transactions: 110}, terms), [115, ['Service fees', 75], ['Excess activity', 30], ['Other fees', 10]]);
  assert.equal(bank.run({transactions: 99}, {...terms, charged: 0})[0], 10);
  assert.equal(C.parse('13', bank.offer.charged), null);
  assert.equal(C.parse('0.1', bank.common.transactions), null);
  const quotes = [{rate: 3, fixed: 0.25, monthly: 5}, {rate: 2.5, fixed: 0.5, monthly: 0}];
  const result = C.comparison('payments', {sales: 10000, transactions: 100}, quotes);
  assert.equal(result.lead, 'B');
  assert.equal(result.difference, 30);
  assert.equal(result.values[1].at(-1)[1], 9700);
  assert.equal(C.modelFor('software').run({months: 6}, {monthly: 30, other: 15})[0], 195);
  assert.equal(C.modelFor('business'), C.models.loan);
});

test('crypto and management scenarios separate fixed, variable and one-time amounts', () => {
  const exchange = C.modelFor('exchanges');
  assert.deepEqual(exchange.run({trade: 1000, orders: 4}, {rate: 1, spread: 0.5, fixed: 2, monthly: 8}),
    [76, ['Trading and order fees', 48], ['Spread', 20], ['Other costs', 8]]);
  assert.equal(C.parse('0', exchange.common.trade), null);
  assert.equal(C.parse('-4', exchange.offer.spread), null);
  assert.equal(C.parse('101', exchange.offer.rate), null);
  assert.equal(C.modelFor('wallets').run({transfers: 8}, {network: 1, service: 0.5, setup: 45})[0], 189);
  for (const key of ['ira', 'robo', 'advisors', 'wealth']) {
    assert.equal(C.modelFor(key).run({balance: 100000}, {advisory: 0.25, funds: 0.1, other: 40})[0], 390);
  }
  assert.equal(C.modelFor('platforms'), C.models.brokers);
});

test('snapshot dates are guarded and term-specific', () => {
  const start = Date.parse('2026-12-29T05:00:00Z'), last = start + 7 * 86400000 - 1;
  const bank = C.providers.cd[1];
  for (const t of [start - 1, last + 1, NaN]) assert.equal(C.rateFor('cd', bank, 18, t), undefined);
  for (const t of [start, last]) {
    assert.equal(C.rateFor('cd', bank, 18, t), 4.85);
    assert.equal(C.rateFor('cd', bank, 12, t), 4.65);
    assert.equal(C.rateFor('cd', bank, 2, t), undefined);
    assert.equal(C.nationalRate('cd', 18), undefined);
    assert.equal(C.nationalRate('cd', 24), 1.64);
    assert.equal(C.rateFor('savings', C.providers.savings.find(p => p.id === 'ally'), 12, t), undefined);
  }
});

test('deposit APY is an effective annual yield with separately paid fees', () => {
  const d = C.comparison('savings', {amount: 10000, months: 24}, [{apy: 5, fee: 3}, {apy: 4, fee: 0}]);
  assert.equal(d.values[0][0], 953);
  assert.equal(d.difference, 137);
  assert.equal(d.lead, 'A');
  const b = C.comparison('cd', {amount: 1000, months: 6}, [{apy: 0, fee: 1}, {apy: 0, fee: 0}]);
  assert.equal(b.values[0][0], -6);
  assert.equal(b.lead, 'B');
});

test('monthly fixed loan uses principal and interest, with fees counted once', () => {
  const d = C.comparison('mortgage', {amount: 100000, months: 360}, [{rate: 6, fee: 500}, {rate: 0, fee: 300}]);
  assert.deepEqual(d.values[0][1], ['Monthly payment', 599.55]);
  assert.equal(d.values[0][0], 116338.19);
  assert.equal(d.values[1][0], 300);
  assert.deepEqual(d.values[1][2], ['Total paid', 100300]);
  assert.equal(d.lead, 'B');
});

test('card rewards, checking reimbursements, per-contract and per-order costs', () => {
  const c = C.comparison('cards', {spend: 1000, diningSpend: 200}, [{base: 1.5, dining: 1.5, fee: 0}, {base: 1.5, dining: 3, fee: 15}]);
  assert.equal(c.difference, 21);
  assert.equal(c.lead, 'B');
  assert.equal(C.models.checking.run({withdrawals: 2}, {fee: 1, atm: 4, refund: 10})[0], 12);
  assert.equal(C.models.brokers.run({orders: 12, contracts: 30}, {stock: 0.5, contract: 0.65, other: 1})[0], 318);
});

test('auto insurance caps the deductible at covered loss and life insurance scales by term', () => {
  const d = C.comparison('insurance', {repair: 100}, [{premium: 800, deductible: 900}, {premium: 900, deductible: 0}]);
  assert.equal(d.values[0][0], 900);
  assert.equal(d.lead, '');
  assert.equal(C.models.life.run({years: 10, benefit: 200000}, {premium: 28})[0], 3360);
});

test('reject malformed, excessive and missing inputs without coercing a blank into zero', () => {
  const amount = C.models.deposit.common.amount;
  assert.equal(C.parse('1,200.40', amount), 1200.4);
  for (const value of ['0', '10e10', '', '   ', '$', '1.2.3', '1,2,3', 'Infinity', '1000000001', '-100', null])
    assert.equal(C.parse(value, amount), null);
  assert.equal(C.parse('1.2', C.models.loan.common.months), null);
  assert.equal(C.parse('0', C.models.deposit.offer.apy), 0);
});

test('My Money offers only eligible USD records, never sums overlapping goals or currencies', () => {
  const accounts = {assets: [{name: 'Savings', kind: 'cash', value: 1000}, {name: 'Property', kind: 'property', value: 8000}],
    goals: [{name: 'Trip', saved: 1000}], debts: [{name: 'Car', kind: 'auto', balance: 2000}, {name: 'Card', kind: 'card', balance: 100}]};
  const store = {settings: {currency: 'USD'}, list: name => accounts[name]};
  assert.deepEqual(C.balances('cd', store).map(row => row.amount), [1000, 1000]);
  assert.deepEqual(C.balances('auto', store), [{label: 'Amount owed · Car', amount: 2000}]);
  assert.deepEqual(C.balances('student', store), []);
  store.settings.currency = 'CAD';
  assert.deepEqual(C.balances('auto', store), []);
  assert.deepEqual(C.balances('savings', store), []);
});

test('home goals cover all categories without persistence, and the same rates retire in place', () => {
  const vm = require('node:vm');
  class Element {
    children = [];
    dataset = {};
    append(...nodes) { this.children.push(...nodes); }
    replaceChildren(...nodes) { this.children = [...nodes]; }
    addEventListener(name, fn) { this[name] = fn; }
    setAttribute() {}
  }
  const root = new Element();
  let now = Date.parse('2026-12-30T00:00:00Z'), tick;
  const env = vm.createContext({
    Date: class extends Date { static now() { return now; } },
    document: {getElementById: () => root, createElement: () => new Element(), addEventListener() {}},
    Option: class { constructor(text) { this.value = text; } },
    addEventListener() {},
    setTimeout(fn, ms) { tick = () => { now += ms; fn(); }; }
  });
  env.window = env;
  for (const file of ['compare-rates', 'home-compare']) {
    vm.runInContext(fs.readFileSync(require.resolve('../assets/js/' + file + '.js'), 'utf8'), env);
  }
  const [main, links, date, extras] = root.children, chooser = main.children[1];
  const text = () => links.children.flatMap(a => a.children.map(n => n.textContent)).join(' ');
  assert.match(text(), /4.10% APY.*4.70% APY.*3.70% APY/);
  assert.match(date.textContent, /Dec 29/);
  const destinations = new Set();
  for (const opt of chooser.children) {
    chooser.value = opt.value;
    chooser.change();
    assert.equal(links.children.length, 3);
    for (const a of links.children) destinations.add(a.href);
    if (!extras.hidden) for (const a of extras.children.slice(1)) destinations.add(a.href);
  }
  for (const key of Object.keys(C.providers)) assert.ok(destinations.has('/compare?product=' + key));
  assert.ok(destinations.has('https://www.fynxfunded.com/trade/demo'));
  chooser.value = chooser.children[0].value;
  chooser.change();
  tick();
  assert.doesNotMatch(text(), /% APY/);
  assert.doesNotMatch(date.textContent, /observed/);
});

test('debt plans include monthly and one-time agency fees and reject incomplete repayment', () => {
  const plan = {payment: 280, months: 36, fee: 16, setup: 49}, shared = {balance: 9600};
  const debt = C.modelFor('debt');
  assert.match(debt.check(shared, {...plan, months: 30}), /fall short/);
  assert.equal(debt.check(shared, plan), '');
  assert.deepEqual(debt.run(shared, plan), [10705, ['Monthly outlay', 296], ['Agency fees', 625], ['Above principal', 1105]]);
});

test('credit access and filing fees can compare free access with paid tiers for the same need', () => {
  assert.equal(C.modelFor('credit').run({months: 3}, {monthly: 15, other: 5})[0], 50);
  assert.equal(C.modelFor('credit').run({months: 3}, {monthly: 0, other: 0})[0], 0);
  assert.equal(C.modelFor('tax').run({states: 2}, {state: 15, federal: 40, support: 19})[0], 89);
  assert.equal(C.modelFor('tax').run({states: 0}, {state: 15, federal: 0, support: 0})[0], 0);
});

test('property, pet and cancellation claims use caps and deductibles consistently with My Money', () => {
  const {quote} = require('../assets/js/money/comparisons.js');
  for (const id of ['home','renters','pet','travel']) {
    for (const [loss, rate, limit] of [[90, 80, 100], [800, 65, 200], [2000, 80, 10000], [1500, 0, 10000]]) {
      const paidRate = ['pet','travel'].includes(id) ? rate : 100;
      const ref = quote(id, {loss: loss * 100}, {price: 5000, frequency: id === 'pet' ? 12 : 1, fee: 12000, rate: paidRate, limit: limit * 100});
      const run = C.modelFor(id).run({loss, bills: loss}, {premium: 50, deductible: 120, rate, limit});
      assert.equal(run[0], ref.total / 100);
      assert.equal(run[2][1], ref.paid / 100);
    }
  }
});

test('warranty covers only the allowed portion of a repair and counts every billed visit', () => {
  const run = C.modelFor('warranty').run;
  assert.equal(run({calls: 2, repair: 1500}, {price: 400, visit: 80, limit: 900})[0], 1160);
  assert.equal(run({calls: 1, repair: 1500}, {price: 400, visit: 80, limit: 0})[0], 1980);
  assert.equal(run({calls: 0, repair: 0}, {price: 400, visit: 80, limit: 900})[0], 400);
});
