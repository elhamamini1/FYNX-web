'use strict';
// Market boards, company pages, the Markets and Work & Life sections, and the header search.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), {pathToFileURL} = require('node:url');
const root = path.join(__dirname, '../..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const C = require('../../assets/js/desk/board-core.js'), {UNIVERSE} = require('../../scripts/refresh-terminal-markets.cjs');
const boards = require('../../scripts/build-market-boards.cjs').pages, company = require('../../scripts/build-company-pages.cjs').pages;
const {groups} = require('../../assets/js/public-sections.js'), R = require('../../assets/js/content-relevance.js');

const days = n => Array.from({length: n}, (_, i) => new Date(Date.UTC(2025, 11, 1 + i)).toISOString().slice(0, 10));
test('a row keeps published figures, leaves gaps empty and never treats zero as a price', () => {
  const history = days(40).map((d, i) => [d, 100 + i]), row = C.summary({symbol: 'X', name: 'X', group: 'Stocks', price: 139, previousClose: 138, changePercent: .72, dayLow: 0, low52: 0, high52: 150, history});
  assert.equal(row.dayLow, null); assert.equal(row.low52, null); assert.equal(C.position(row), null);
  assert.equal(row.week, +((139 / 134 - 1) * 100).toFixed(2)); assert.equal(row.ytd, +((139 / 130 - 1) * 100).toFixed(2)); assert.equal(row.spark.length, 30);
  const short = C.summary({symbol: 'Y', price: 5, history: history.slice(0, 3)}); assert.deepEqual([short.week, short.month, short.ytd, short.changePercent], [null, null, null, null]);
  assert.equal(C.summary({symbol: 'Z', price: 0}), null); assert.equal(C.summary(null), null);
});
test('yields move in basis points', () => {
  const row = C.summary({symbol: '^TNX', group: 'Yields', price: 4.25, previousClose: 4, changePercent: 6.25, history: days(8).map((d, i) => [d, 4 + i * .01])});
  assert.deepEqual(C.move(row), {value: 25, unit: 'bp'}); assert.equal(row.week, 5);
});
test('every board shows instruments that the data job really collects', () => {
  const rows = C.snapshot(Object.fromEntries(UNIVERSE.map(([symbol, name, group]) => [symbol, {symbol, name, group, price: 1}])));
  for (const [key, parts] of Object.entries(C.BOARDS)) { const got = C.sections(key, rows); assert.equal(got.length, parts.length, key); for (const [i, p] of parts.entries()) if (p.symbols) assert.equal(got[i].rows.length, p.symbols.length, key + ' ' + p.title); }
  for (const p of boards) assert(C.BOARDS[p.board], p.key);
});
test('sorting puts missing values last in both directions', () => { const rows = [{name: 'a', week: null}, {name: 'b', week: 1}, {name: 'c', week: 3}]; for (const dir of [1, -1]) assert.equal(C.sort(rows, 'week', dir).at(-1).name, 'a'); });

test('every new page exists, is in the menu, and links only to pages that exist', () => {
  const menu = new Set(groups.flatMap(g => g.entries.map(e => e.path))), routes = new Set(Object.values(JSON.parse(read('assets/config/url-routes.json')))), sitemap = read('sitemap.xml');
  for (const p of [...boards, ...company]) {
    const url = '/' + p.file.replace('.html', ''), html = read(p.file), main = html.match(/<main[\s\S]*<\/main>/)[0]; assert(menu.has(url), url); assert(sitemap.includes('<loc>https://www.fynxfinanceworld.com' + url + '</loc>'), url); assert.equal((main.match(/<h1/g) || []).length, 1, url);
    for (const [, href] of main.matchAll(/href="(\/[^"#?]*)/g)) { const clean = href.replace(/\/$/, ''); assert(routes.has(href) || routes.has(clean) || routes.has(clean + '/') || /^\/finance-map\//.test(href) /* checked by test-public-links after a build */, url + ' → ' + href); }
  }
});
test('company pages do not claim jobs, events or phone lines that do not exist', () => {
  const all = company.map(p => p.body).join(' '); assert.doesNotMatch(all, /tel:|\+\d[\d ()-]{7,}/); assert.match(company.find(p => p.key === 'careers').lead, /no open positions/i); assert.match(company.find(p => p.key === 'events').body, /no live Q&amp;A session/);
});
test('new sections accept their subject and refuse the usual look-alikes', () => {
  const yes = {deals: 'Lakeland Dairies and Tirlán explore potential merger', 'fixed-income': 'Treasury yields inch lower as investors weigh the economy', etfs: 'Bitcoin ETFs post $274 million in net outflows for the week', 'private-markets': 'Blackstone raises new private credit fund', 'management-work': 'Oracle layoffs: how many jobs could be at risk', cities: 'Sacramento plans new bike lanes along Bell Street', equality: 'Gender pay gap widens at large banks', law: 'Judge orders restoration of California clean energy grants', wealth: 'Wealth managers court the next generation', investigations: 'Founder sentenced for $2M Ponzi scheme'};
  const no = {deals: 'New Frieren spinoff is finally available for fans', 'fixed-income': 'Judge sets bail, bond hearing set at noon', cities: 'Manchester City win at home', equality: 'Private equity is cashing in on autism therapy', wealth: 'A wealth of experience on the bench', 'private-markets': 'Apollo 11 anniversary marked in Houston'};
  for (const [desk, title] of Object.entries(yes)) assert(R.matchesTopic({title}, desk), desk); for (const [desk, title] of Object.entries(no)) assert(!R.matchesTopic({title}, desk), desk);
});
test('header search finds a subject by the start of a word and sends news subjects to the news', async () => {
  globalThis.window = {FynxSections: {groups}};
  const S = await import(pathToFileURL(path.join(root, 'assets/js/header-search.js')).href), library = JSON.parse(read('assets/resource-index.json'));
  assert(S.matches('Interest rates today', 'rat')); assert(!S.matches('Strategy', 'rat')); assert(!S.matches('anything', '  '));
  assert.equal(S.findSections('fixed')[0].href, '/news/fixed-income'); assert(S.findSections('careers').some(s => s.href === '/careers'));
  assert.equal(S.findTools(library, 'tesla').length, 0); assert(S.findTools(library, 'margin').length); assert.equal(S.findTools(library, 'position size')[0].href, '/tools/position-size');
  const rows = [['2026-12-25', 'Tesla sells a car', 'https://a.example/1', 'en', 'markets'], ['2026-12-25', 'Tesla sells a car', 'https://b.example/1', 'en', 'markets'], ['2026-12-25', 'Tesla vende', 'https://c.example/1', 'es', 'markets']]; assert.equal(S.findHeadlines(rows, 'tesla').length, 1);
});
