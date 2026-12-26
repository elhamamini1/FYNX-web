'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), root = path.resolve(__dirname, '../..');
const pages = require('../../content/crypto-pages.cjs'), M = require('../../assets/js/crypto/metrics.js'), {quarters} = require('../../scripts/refresh-crypto-desk.cjs'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
test('each page is written, linked in the menu and handled by its script', () => {
  const {groups} = require('../../assets/js/public-sections.js'), menu = new Set(groups.flatMap(g => g.entries.map(e => e.path))), index = JSON.parse(read('assets/resource-index.json')), map = read('sitemap.xml');
  for (const p of pages) { const html = read(p.file), url = '/' + p.file.replace(/\.html$/, ''); assert.ok(html.includes(`data-crypto="${p.run}"`), p.file); assert.ok(html.includes(`<link rel="canonical" href="https://www.fynxfinanceworld.com${url}">`), p.file); assert.ok(menu.has(url), url); assert.ok(index.some(e => e.url === url)); assert.ok(map.includes(url + '</loc>'));
    const run = read(`assets/js/crypto/${p.app}.js`).split('const run = {')[1]; assert.ok(run.includes(p.run), `${p.app}.js does not start ${p.run}`); assert.ok(p.description.length >= 110 && p.description.length <= 160, `${p.file}: ${p.description.length}`); assert.ok(p.name.length <= 60, p.name); }
});
test('the number of charts in the copy is right', () => { assert.ok(pages.find(p => p.slug === 'on-chain').hint.startsWith(M.LIST.length + ' ')); });
test('scripts never build markup from data', () => { for (const f of fs.readdirSync(path.join(root, 'assets/js/crypto'))) assert.doesNotMatch(read('assets/js/crypto/' + f), /innerHTML|insertAdjacentHTML|document\.write/); });
test('quarters are the ones that have ended', () => { const q = quarters(6); assert.equal(q.length, 6); assert.ok(q.every(x => /^CY20\d\dQ[1-4]I$/.test(x))); assert.equal(new Set(q).size, 6); });
test('the sources are credited on the pages that use them', () => { for (const p of pages) { const html = read(p.file); assert.ok(/bitview\.space|hyperliquid|sec\.gov|coingecko/.test(html), p.file); if (html.includes('bitview.space')) assert.ok(html.includes('creativecommons.org/licenses/by/4.0'), p.file); } });
