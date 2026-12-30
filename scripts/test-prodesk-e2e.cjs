'use strict';
/* Pro Desk in the real Terminal, in Chromium, on fixtures: every page renders on a computer and a phone with no script error,
 * no bad value and nothing past the screen edge; command suggestions, downloads, failure messages and the desk work. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), {open, F} = require('./prodesk-browser.cjs');
const SECT = ['Information Technology', 'Financials', 'Energy', 'Health Care'], stocks = Array.from({length: 440}, (_, i) => ['T' + String.fromCharCode(65 + (i / 26 | 0), 65 + i % 26), i]); stocks.unshift(['EXMP', 900], ['BANK', 901]);
const scanner = {version: 1, generatedAt: new Date(F.NOW).toISOString(), sources: {}, themes: [], etfThemes: [], cryptoCategories: [], stocks: {asOf: new Date(F.NOW).toISOString(), fields: ['symbol', 'name', 'price', 'changePct', 'volume', 'marketCap', 'sector', 'industry', 'country', 'ipoYear', 'themes'], rows: stocks.map(([s, i]) => [s, s + ' Inc.', 20 + i % 90, (i % 7) - 3, 1e6, 3e9 + i * 2e8, 'Technology', 'Software', 'United States', i % 50 ? 2001 : 2026, []])}, etfs: {fields: ['symbol', 'name', 'price', 'changePct', 'oneYearPct', 'themes'], rows: []}, crypto: {fields: ['id'], rows: [], categories: {members: {}}}};
const equities = {version: 1, generatedAt: scanner.generatedAt, indices: {sp500: stocks.map(s => s[0]), ndx: ['EXMP', 'TAA', 'TAB'], dow: []}, sources: {}, info: Object.fromEntries(stocks.map(([s, i]) => [s, {n: s + ' Inc.', sec: s === 'BANK' ? 'Financials' : SECT[i % 4], ind: 'Industry ' + i % 9}])), closes: Object.fromEntries(stocks.map(([s, i]) => { const p = 20 + i % 90, a = k => p * (1 - 0.001 * ((i * 7) % 60 - 25) * k); return [s, {p, c: 1, t: '2026-12-24', d: Array.from({length: 23}, (_, k) => a(1 - k / 23)), w: Array.from({length: 53}, (_, k) => a(3 - k / 18)), y0: a(3)}]; }))};
const fundamentals = {version: 1, year: 2025, companies: Object.fromEntries(stocks.map(([s, i]) => [s, {cik: 9000000 + i, revenue: 1e9 + i * 1e8, revenuePrior: 9e8 + i * 9.3e7, netIncome: 1e8 + i * 9e6, equity: 6e8 + i * 5e7, debt: 2e8, dividends: 3e7}]))};
const filings = {version: 1, days: {'2026-12-23': [[9000900, 'Example Industries, Inc.', 'DEFM14A', 'proxy', '0009000900-26-000001'], [77, 'Robot Co', 'S-1', 'registration', '0000000077-26-000001'], [78, 'Zenflow, Inc.', 'D', 'other', '0000000078-26-000001']]}, tickers: {9000900: ['EXMP']}};
const samples = {'terminal-data/scanner.json': scanner, 'terminal-data/equities.json': equities, 'fundamentals-data/fundamentals.json': fundamentals, 'market-discovery-data/filings.json': filings};
const market = {closes: q => F.closes10y([...new Set([...q.symbols.split(','), 'SPY'])]), actions: q => F.actions(q.symbol)};
const filing = {name: 'Example Industries, Inc.', tickers: ['EXMP'], cik: 9000900, form: '8-K', doc: '8-K',
  accession: '0009000900-26-000002', date: '2026-12-17', period: '2026-12-16', items: ['1.01'],
  url: 'https://www.sec.gov/Archives/edgar/data/9000900/000900090026000002/example.htm'};
function fulltext({q}) {
  // The merger search may return both a filing and its exhibit. They share one SEC accession.
  const hits = q === '"Agreement and Plan of Merger"'
    ? [filing, {...filing, doc: 'EX-2.1', url: filing.url.replace('example.htm', 'exhibit.htm')}]
    : [filing];
  return {total: hits.length, capped: false, source: 'SEC', forms: [], companies: [], hits};
}
const research = {directory: () => ({companies: stocks.slice(0, 40).map(([s, i]) => ({cik: 9000000 + i, symbol: s, name: s}))}), statements: q => F.statements(+q.cik, {bank: +q.cik === 9000901}), formd: () => ({round: {sold: 2e5, offered: 3.5e5, investors: 3, industry: 'Other Technology', state: 'OR', security: ['Debt'], firstSale: '2026-12-17'}, url: 'x'}), fulltext};
const PAGES = [['stmt', 'EXMP', /Free cash flow|Revenue/], ['fchart', 'EXMP TAA', /TRAILING/], ['bands', 'EXMP', /looks (expensive|cheap|close|above|below)/], ['dvd', 'EXMP', /RAISES IN A ROW\s+21 yrs/], ['credit', 'EXMP', /9 of 9/], ['report', 'EXMP', /Financial strength/], ['scatter', undefined, /best fit/], ['relval', 'EXMP', /POSITION IN THE SECTOR/], ['deals', 'open', /Shareholder vote set/], ['deals', 'new', /8-K MERGER UPDATES[\s\S]*8-K · 0009000900-26-000002/], ['deals', 'spread', /DEAL SPREAD/], ['ipocal', undefined, /CLASS OF 2026/], ['private', undefined, /Zenflow/], ['fsearch', 'tariffs', /1 MATCHING DOCUMENT/], ['stress', undefined, /Covid crash/], ['attrib', undefined, /SECTOR BY SECTOR/], ['menu', undefined, /FILINGS, DEALS/]];
const clock = `{const D=Date,t=${F.NOW},s=D.now();const N=()=>t+(D.now()-s);window.Date=class extends D{constructor(...a){a.length?super(...a):super(N())}static now(){return N()}}}`;
for (const v of [{width: 1440, height: 900}, {width: 390, height: 844, touch: true}]) test(`every page at ${v.width}px`, {timeout: 240000}, async () => {
  const t = await open({...v, samples, market, research, before: clock}); try {
    for (const [name, arg, want] of PAGES) { await t.go(name, arg); await t.page.waitForFunction(r => new RegExp(r).test(document.getElementById('fx-page-body').innerText), want.source, {timeout: 20000}).catch(() => {}); await t.page.waitForTimeout(250); const text = await t.text(), sp = await t.spill(), id = name + ' ' + (arg || ''); assert.match(text, want, id); assert.doesNotMatch(text, /\b(undefined|NaN|\[object|Infinity|could not load)/, id); assert.deepEqual([sp.doc, sp.bad], [0, []], id + ' stays inside the screen');
      if (name === 'deals' && arg === 'new') {
        const row = t.page.locator('#fx-page-body .pd-item');
        assert.match(text, /Searched 2 of 2 matching documents/);
        assert.equal(await row.count(), 1, 'one row per filing even when an exhibit also matches');
        assert.match(await row.innerText(), /Example Industries, Inc\.[\s\S]*Material agreement[\s\S]*EXMP/);
        assert.equal(await row.locator('a').getAttribute('href'),
          'https://www.sec.gov/Archives/edgar/data/9000900/000900090026000002/0009000900-26-000002-index.htm');
      }
    }
    assert.deepEqual(t.errors, []); assert.deepEqual(await t.page.evaluate(() => window.__fynxPanelCollisions), []);
  } finally { await t.browser.close(); }
});
test('interaction: suggestions, plain Enter, downloads, banks, failures, desk', {timeout: 240000}, async () => {
  const t = await open({samples, market, research, before: clock}), p = t.page, code = () => p.evaluate(() => document.getElementById('fx-page').hidden ? '' : document.getElementById('fx-page-code').textContent); try {
    await p.fill('#fx-command', 'crash'); await p.waitForSelector('.pd-sug li'); assert.match(await p.textContent('.pd-sug'), /STRESS/); await p.keyboard.press('Escape'); assert.equal(await p.isHidden('.pd-sug'), true); await p.fill('#fx-command', 'stress'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await p.waitForTimeout(500); assert.equal(await code(), 'STRESS');
    await p.fill('#fx-command', 'STMT EXMP'); await p.keyboard.press('Enter'); await p.waitForSelector('.pd-tbl'); assert.equal(await code(), 'STMT'); const [d] = await Promise.all([p.waitForEvent('download'), p.click('text=Download CSV')]), csv = fs.readFileSync(await d.path(), 'utf8'); assert.match(csv, /"Revenue",\d{9,}/); await p.click('.pg-tabs >> text=Quarterly'); assert.ok(await p.locator('.pd-tbl .der').count() > 5, 'derived quarters are marked');
    await t.go('report', 'EXMP', '.pd-paper'); const [r] = await Promise.all([p.waitForEvent('download'), p.click('text=Download as a web page')]), html = fs.readFileSync(await r.path(), 'utf8'); assert.match(html, /^<!doctype html>/); assert.match(html, /\.pd-paper/); assert.doesNotMatch(html, /<script/i); assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.pd-paper h1')).color), 'rgb(11, 15, 14)', 'headings are readable on white');
    await t.go('credit', 'BANK'); await p.waitForFunction(() => /not apply to them/.test(document.getElementById('fx-page-body').innerText)); assert.doesNotMatch(await t.text(), /AAA/); await t.go('stmt', 'ZZZZ'); await p.waitForTimeout(400); assert.match(await t.text(), /not a US-listed company with SEC filings/);
    market.actions = () => null; await t.go('dvd', 'TAC'); await p.waitForTimeout(500); assert.match(await t.text(), /unavailable right now/); market.actions = q => F.actions(q.symbol);
    await p.evaluate(() => { window.__T.PG.closeAll(); window.__T.setDesk('dealflow'); }); await p.waitForFunction(() => /Shareholder vote set/.test(document.getElementById('b-pddeal')?.innerText || '')); assert.match(await p.textContent('#b-pdpriv'), /Zenflow/); assert.ok(await p.locator('#b-pdmap circle').count() > 100); assert.deepEqual(t.errors, []);
  } finally { await t.browser.close(); }
});
