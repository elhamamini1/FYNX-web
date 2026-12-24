'use strict';
/* INSIDERS: the rules in assets/js/terminal/insiders.js, then the real Terminal in Chromium with fixture filings.
 * No request leaves the machine. Screenshots go to $FYNX_SHOTS when set; $FYNX_INSIDERS points the pages at another data file.
 * Run: node --test scripts/test-terminal-insiders.cjs */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..');
require('../assets/js/terminal/insiders.js');
const C = globalThis.FynxInsidersCore;
const NOW = Date.parse('2026-12-24T14:00:00Z'), RUN = '2026-12-24T12:00:00Z', OLD = '2026-12-23T12:00:00Z';
const SEC = 'https://www.sec.gov/Archives/edgar/data/';
const T = (id, who, ticker, usd, price, date, more = {}) => ({id, src: 'sec', who, role: 'Director', buyers: [who], ticker, company: ticker + ' Inc', cik: 1, usd, price, shares: usd / price, date, filed: date, lines: 1, indirect: false, plan: false, amended: false, url: SEC + '1/' + id + '-index.htm', added: RUN, ...more});
const trades = [T('a1', 'Lourenco Goncalves', 'CLF', 1113000, 11.13, '2026-12-10', {role: 'Chairman and CEO, Director'}), T('a2', 'Celso L Goncalves Jr', 'CLF', 1104000, 11.04, '2026-12-10'), T('a3', 'Keith Koci', 'CLF', 99591, 11.19, '2026-12-10', {role: 'EVP & President, CC Services'}),
  T('d1', 'BERKSHIRE HATHAWAY INC', 'DAL', 196570000, 81.57, '2026-12-18', {role: '10% owner', lines: 3}), T('s1', 'Small Buyer', 'KO', 5000, 70, '2026-12-17'), T('o1', 'Last Month', 'KO', 900000, 70, '2026-11-01'),
  T('bad', 'No Link', 'KO', 900000, 70, '2026-12-17', {url: 'https://example.com/x'}), T('x1', '<img src=x onerror=alert(1)>', 'BRK.B', 300000, 500, '2026-12-16'),
  {id: 'H1:0', src: 'house', who: 'Rep. Test Member (IL01)', role: 'House member, joint account', ticker: 'C', company: 'Citigroup', usdMin: 100001, usdMax: 250000, price: null, date: '2026-12-01', filed: '2026-12-15', url: 'https://disclosures-clerk.house.gov/public_disc/ptr-pdfs/2026/1.pdf', added: OLD}];
const DATA = {version: 1, generatedAt: RUN, asOf: '2026-12-23', window: 30, clusterSize: 3, clusterMinUsd: 1000, trades, clusters: [{ticker: 'CLF', company: 'CLEVELAND-CLIFFS INC.', cik: 1, buyers: 3, usd: 2316591, first: '2026-12-10', last: '2026-12-10', who: ['Lourenco Goncalves', 'Celso L Goncalves Jr', 'Keith Koci'], ids: ['a1', 'a2', 'a3']}], sec: {unread: 0}, house: {enabled: true, scanned: 1, unread: 0}};
const pos = (ticker, value, change) => ({ticker, name: ticker + ' INC', value, was: value / 2, shares: 10, sharesWas: 5, change, weight: 12.3, traded: 5});
const FUNDS = {version: 1, generatedAt: RUN, funds: [['Berkshire Hathaway', 1067983], ['Citadel Advisors', 1423053], ['Duquesne Family Office', 1536411]].map(([name, cik]) => ({name, filer: name, cik, accession: 'x', period: '2026-09-30', priorPeriod: '2026-06-30', filed: '2026-11-16', url: SEC + cik + '/x-index.htm', value: 3e11, valueWas: 2.9e11, positions: 41, top: [pos('AAPL', 6e10, 0), pos('KO', 3e10, -4.2)], new: [pos('NEW', 1e9, null)], added: [pos('OXY', 1e10, 12)], cut: [], exited: [{...pos('OLD', 0, -100), was: 5e8}]}))};

test('one line per purchase, and no line without a filing link', () => {
  const ids = C.select(DATA, {now: NOW}).map(t => t.id);
  assert.ok(!ids.includes('bad'), 'a line without an SEC or House link never shows'); assert.ok(!ids.includes('o1'), 'older than 30 days');
  assert.equal(C.line(trades[0]), 'Lourenco Goncalves | CLF | $1.11M | $11.13');
  assert.equal(C.line(trades.at(-1)), 'Rep. Test Member (IL01) | C | $100K–$250K | price not reported');
  assert.equal(C.big(999600), '$1.00M'); assert.equal(C.big(999.6e6), '$1.00B');
  assert.deepEqual(C.select(DATA, {now: NOW, only: ['BRK-B']}).map(t => t.id), ['x1'], 'share classes match however they are written');
  assert.deepEqual(C.select(DATA, {now: NOW, src: 'house', minUsd: 250000}), [], 'a House range is compared by its low end');
});
test('settings are cleaned and tickers parsed', () => {
  assert.deepEqual(C.parseTickers('aapl, NVDA;oxy  brk-b $$ TOOLONGX aapl'), ['AAPL', 'NVDA', 'OXY', 'BRK.B']);
  const p = C.clean({on: 'yes', scope: 'hack', minUsd: 7, seen: 'never', tickers: 'x'}); assert.deepEqual(p, {...C.DEFAULTS, tickers: []}); assert.equal(p.on, false);
});
test('alerts: new since last time, this member\'s choices only, clusters first, capped', () => {
  const on = {on: true, seen: OLD, scope: 'all', minUsd: 25000};
  assert.deepEqual(C.pending(DATA, {...on, on: false}, [], NOW), []); assert.deepEqual(C.pending(DATA, {...on, seen: null}, [], NOW), [], 'never a backlog');
  assert.deepEqual(C.pending(DATA, {...on, seen: RUN}, [], NOW), [], 'already told');
  const all = C.pending(DATA, on, [], NOW).map(t => t.id); assert.deepEqual(all.slice(0, 4), ['a1', 'a2', 'a3', 'd1']); assert.ok(!all.includes('H1:0'), 'told yesterday'); assert.ok(!all.includes('s1'), 'below the minimum');
  assert.deepEqual(C.pending(DATA, {...on, clustersOnly: true}, [], NOW).map(t => t.id), ['a1', 'a2', 'a3']);
  assert.deepEqual(C.pending(DATA, {...on, scope: 'list', tickers: ['DAL']}, [], NOW).map(t => t.id), ['d1']);
  assert.deepEqual(C.pending(DATA, {...on, scope: 'followed'}, ['BRK-B'], NOW).map(t => t.id), ['x1']); assert.deepEqual(C.pending(DATA, {...on, scope: 'followed'}, [], NOW), []);
  assert.deepEqual(C.pending(DATA, on, [], NOW + 6 * 86400000), [], 'nothing stale after a break');
  const many = Array.from({length: 20}, (_, i) => ({...trades[0], id: 'm' + i, cluster: null})), m = C.messages(many, RUN);
  assert.equal(m.length, C.PER_RUN + 1); assert.match(m.at(-1).title, /^12 more/); assert.equal(m[0].metadata.filingUrl, trades[0].url); assert.equal(new Set(m.map(x => x.dedupeKey)).size, m.length);
});
test('the account service accepts and returns the saved settings', async () => {
  const {FakeDB} = require('../backend/test-support/account-sync-fake-db.cjs'), {createService} = require('../backend/account-sync-service.cjs');
  const s = createService({db: new FakeDB(), now: () => NOW}), auth = {auth: {uid: 'u1', token: {email_verified: true, firebase: {sign_in_provider: 'password'}}}};
  const data = {marketAlerts: true, insiderAlerts: C.clean({on: true, scope: 'list', tickers: ['CLF'], seen: RUN})};
  await s.handle({action: 'mutate', expectedUid: 'u1', mutations: [{domain: 'notificationPreferences', id: 'default', expectedRevision: 0, mutationId: '3b241101-e2bb-4255-8caf-4136c566a962', data}]}, auth);
  const r = await s.handle({action: 'read', expectedUid: 'u1', domains: ['notificationPreferences']}, auth);
  assert.deepEqual(r.records[0].data.insiderAlerts, data.insiderAlerts);
});

/* ---------- the page in the real Terminal ---------- */
let chromium; try { ({chromium} = require('playwright')); } catch { ({chromium} = require('playwright-core')); }
const executablePath = process.env.FYNX_CHROMIUM_PATH || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const ORIGIN = 'https://www.fynxfinanceworld.com', TYPES = {'.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json'};
const html = fs.readFileSync(path.join(root, 'terminal.html'), 'utf8').replace(/<!-- terminal-gate:start -->[\s\S]*?<!-- terminal-gate:end -->/, '').replace(/<!-- FYNX ADSENSE VERIFICATION START -->[\s\S]*?<!-- FYNX ADSENSE VERIFICATION END -->/, '').replace(/<script type="module"[^>]*><\/script>/g, '');
const VIEW = process.env.FYNX_INSIDERS ? JSON.parse(fs.readFileSync(process.env.FYNX_INSIDERS, 'utf8')) : DATA;
let browser;
test.before(async () => { browser = await chromium.launch({executablePath, args: ['--no-sandbox']}); });
test.after(async () => { await browser?.close(); });
function bridge(cfg) {
  const st = window.__b = {user: cfg.user ? {uid: 'u1'} : null, prefs: cfg.prefs || {}, followed: cfg.followed || [], emits: [], items: [], fail: false}, a = [], n = [], s = () => ({followed: st.followed, rules: [], prefs: st.user ? st.prefs : null});
  window.__opened = []; window.open = u => { window.__opened.push(u); return null; };
  window.FynxNotifyBridge = {onUser: cb => cb(st.user), onNotifications: cb => { n.push(cb); cb(st.items); }, onAccount: cb => { a.push(cb); cb(s()); }, markRead: async () => {}, markAllRead: async () => {}, terminalList: () => st.followed, saveTerminalList: async () => {}, requestDesktop: async () => ({permission: 'granted'}),
    emit: async p => { if (st.fail) throw Error('offline'); st.emits.push(p); st.items = [{id: 'n' + st.emits.length, ...p, read: false, timestamp: new Date().toISOString()}, ...st.items]; n.forEach(cb => cb(st.items)); return {created: true}; }, savePrefs: async p => { if (st.fail) throw Error('offline'); Object.assign(st.prefs, p); a.forEach(cb => cb(s())); }};
}
async function boot({hash = '', phone = false, width = phone ? 390 : 1440, height = phone ? 844 : 950, down = false, data = VIEW, cfg = {user: true}} = {}) {
  const ctx = await browser.newContext(phone ? {viewport: {width, height}, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'} : {viewport: {width, height}}), page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog'); d.dismiss(); });
  await page.clock.install({time: new Date(NOW)}); await page.addInitScript(bridge, cfg); await page.routeWebSocket('**/*', w => w.close());
  await page.route('**/*', r => {
    const u = new URL(r.request().url()), json = b => r.fulfill({contentType: 'application/json', body: JSON.stringify(b)});
    if (u.pathname.endsWith('/insider-data/insiders.json')) return down ? r.fulfill({status: 404, body: ''}) : json(data);
    if (u.pathname.endsWith('/insider-data/funds.json')) return down ? r.fulfill({status: 404, body: ''}) : json(FUNDS);
    if (u.origin !== ORIGIN) return r.fulfill({status: 404, contentType: 'application/json', body: '{}'});
    if (u.pathname === '/terminal') return r.fulfill({contentType: 'text/html', body: html});
    const f = path.join(root, decodeURIComponent(u.pathname));
    return f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f)}) : r.fulfill({status: 404, body: ''});
  });
  await page.goto(ORIGIN + '/terminal' + hash); await page.clock.runFor(2500); await page.waitForFunction(() => document.querySelector('#fx-main')?.getAttribute('aria-busy') === 'false', null, {timeout: 20000}); await page.clock.runFor(500);
  return {ctx, page, errors};
}
const shot = (page, name) => process.env.FYNX_SHOTS ? page.screenshot({path: path.join(process.env.FYNX_SHOTS, name)}) : null;
const fits = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#fx-page-body .pg-scroll')].every(s => s.scrollWidth <= s.clientWidth + 1));

for (const phone of [false, true]) test(`buys, clusters, funds and alerts ${phone ? 'on a phone' : 'on a desktop'}`, async () => {
  const k = phone ? 'phone' : 'desktop', {ctx, page, errors} = await boot({hash: '#insiders', phone});
  await page.waitForSelector('.ins-table'); assert.deepEqual(await page.$$eval('.ins-table tr:first-child th', h => h.map(x => x.textContent)), ['WHO', 'TICKER', '$', 'PRICE', 'FILING']);
  const n = await page.$$eval('.ins-table tr', r => r.length - 1), links = await page.$$eval('.ins-table .ins-link', a => a.map(x => x.href)); assert.equal(links.length, n); assert.ok(links.every(l => C.FILING.test(l)), 'every line links to its filing');
  assert.ok(await fits(page), 'nothing runs off the side'); await shot(page, `${k}-buys.png`);
  await page.click('.pg-tabs >> text=Clusters'); await page.waitForSelector('.ins-card'); assert.match(await page.textContent('.ins-clg'), /CLF/); assert.ok(await fits(page)); await shot(page, `${k}-clusters.png`);
  await page.click('.pg-tabs >> text=Funds 13F'); await page.waitForSelector('text=LARGEST HOLDINGS'); assert.match(await page.textContent('#fx-page-body'), /Q3 2026.*Duquesne|Duquesne[\s\S]*Q3 2026/); assert.ok(await fits(page)); await shot(page, `${k}-funds.png`);
  await page.click('.pg-tabs >> text=Alerts'); await page.waitForSelector('.ins-form'); await page.click('text=My list'); await page.fill('.ins-in', 'clf, dal'); await shot(page, `${k}-alerts.png`);
  await page.click('.ins-go'); await page.waitForSelector('text=Saved. Alerts are on.');
  const p = await page.evaluate(() => window.__b.prefs.insiderAlerts); assert.deepEqual([p.on, p.scope, p.tickers, p.seen], [true, 'list', ['CLF', 'DAL'], VIEW.generatedAt]); assert.ok(!('text' in p));
  assert.deepEqual(errors, []); await ctx.close();
});
test('small phones, a link to one purchase, and hostile text', async () => {
  const {ctx, page, errors} = await boot({hash: '#insiders/' + encodeURIComponent('t:x1'), phone: true, width: 320, height: 568, data: DATA});
  await page.waitForSelector('.ins-mark'); assert.match(await page.textContent('.ins-mark'), /<img src=x/); assert.equal(await page.$('.ins-mark img'), null); assert.ok(await fits(page)); assert.deepEqual(errors, []); await ctx.close();
});
test('the morning alert reaches the bell once and opens the filing', async () => {
  const seen = '2026-12-23T12:00:00Z', prefs = {insiderAlerts: {on: true, scope: 'list', tickers: ['CLF'], minUsd: 100000, seen}}, {ctx, page, errors} = await boot({data: DATA, cfg: {user: true, prefs}});
  await page.waitForFunction(() => window.__b.emits.length === 2); await page.clock.runFor(11 * 60000);
  assert.deepEqual(await page.evaluate(() => window.__b.emits.map(e => e.title)), ['Celso L Goncalves Jr | CLF | $1.10M | $11.04', 'Lourenco Goncalves | CLF | $1.11M | $11.13'], 'the largest ends up on top of the bell');
  assert.equal(await page.evaluate(() => window.__b.prefs.insiderAlerts.seen), RUN, 'remembered in the account, so another device does not repeat it');
  await page.click('.fx-bell'); await page.waitForSelector('.fx-bellitem'); assert.match(await page.textContent('.fx-belllist'), /INSIDER[\s\S]*CLUSTER: 3 insiders/); await shot(page, 'desktop-bell.png');
  await page.locator('.fx-bellitem').first().click(); assert.deepEqual(await page.evaluate(() => window.__opened), [trades[0].url]); assert.deepEqual(errors, []); await ctx.close();
});
test('off, muted, signed out, offline and no data are handled', async () => {
  for (const prefs of [{}, {marketAlerts: false, insiderAlerts: {on: true, seen: OLD}}]) { const {ctx, page} = await boot({data: DATA, cfg: {user: true, prefs}}); await page.clock.runFor(11 * 60000); assert.equal(await page.evaluate(() => window.__b.emits.filter(e => e.type === 'market.insider').length), 0); await ctx.close(); }
  const out = await boot({hash: '#insiders/alerts', data: DATA, cfg: {user: false}}); assert.match(await out.page.textContent('.ins-al'), /Sign in/); await out.ctx.close();
  const bad = await boot({hash: '#insiders/alerts', data: DATA}); await bad.page.waitForSelector('.ins-go'); await bad.page.evaluate(() => { window.__b.fail = true; }); await bad.page.click('.ins-go'); await bad.page.waitForSelector('text=Could not save'); await bad.ctx.close();
  const none = await boot({hash: '#insiders', down: true}); await none.page.waitForSelector('#fx-page-body >> text=insider filings are not available right now'); assert.deepEqual(none.errors, []); await none.ctx.close();
});
