'use strict';
// Lists & Rankings, All topics, Apps and Member benefits (content/company-pages.cjs).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const {groups} = require('../assets/js/public-sections.js');
const page = key => new JSDOM(read(key + '.html')).window.document;

test('All topics lists every menu destination once', () => {
  const links = [...page('topics').querySelectorAll('#cp-topic-list a')].map(a => a.getAttribute('href').replace(/(.)\/$/, '$1'));
  const want = [...new Set(groups.flatMap(g => g.entries.map(e => e.path.replace(/(.)\/$/, '$1'))))].filter(p => p !== '/' && p !== '/topics');
  assert.deepEqual([...links].sort(), want.sort(), 'run: node scripts/build-company-pages.cjs');
});
test('Every ranking link opens a view that the rankings page knows', () => {
  const app = read('assets/js/desk/equities.js'), modes = [...app.match(/rankings:\[(.*?)\]\],/)[1].matchAll(/\['(\w+)'/g)].map(m => m[1]), venues = [...app.match(/const venues=\[([\s\S]*?)\n  \];/)[1].matchAll(/\['(\w+)'/g)].map(m => m[1]);
  const links = [...page('lists').querySelectorAll('a[href^="/markets/rankings?"]')]; assert.ok(links.length >= 25);
  for (const a of links) { const q = new URL(a.getAttribute('href'), 'https://fynxnews.com').searchParams; assert.ok(q.has('market') ? venues.includes(q.get('market')) : modes.includes(q.get('by')), a.href); }
});
test('Links on the new pages lead to pages that exist', () => {
  for (const key of ['lists', 'apps', 'member-benefits']) for (const a of page(key).querySelectorAll('main a[href^="/"]')) {
    const p = a.getAttribute('href').split(/[?#]/)[0].replace(/\/$/, ''); assert.ok(!p || ['.html', '/index.html'].some(x => fs.existsSync(path.join(root, p + x))), key + ' ' + p);
  }
});
test('Benefits match the limits on the plans page', () => {
  const text = page('member-benefits').querySelector('main').textContent, plans = read('pro.html');
  for (const n of ['25', '100', '500']) { assert.match(text, new RegExp(n + ' saved workspaces')); assert.match(plans, new RegExp(n + ' saved workspaces')); }
});
test('A profit filed in the wrong unit is left out, and real ones stay', () => {
  const S = require('../assets/js/desk/screener-core.js'), row = s => [s, s, 10, 0, 1, 5e10, '', '', '', null, []];
  const companies = {BAD: {revenue: 28432e6, netIncome: 1157e9, equity: 10737e6}, BIG: {revenue: 402836e6, netIncome: 132170e6, equity: 415265e6}, LOSS: {revenue: 5e6, netIncome: -30e6, equity: 1e6}};
  const [bad, big, loss] = S.stocks({stocks: {rows: ['BAD', 'BIG', 'LOSS'].map(row)}}, {companies});
  assert.equal(bad.facts.netIncome, null); assert.equal(bad.pe, null); assert.equal(bad.margin, null); assert.equal(bad.facts.revenue, 28432e6);
  assert.equal(big.facts.netIncome, 132170e6); assert.equal(loss.facts.netIncome, -30e6);
});
