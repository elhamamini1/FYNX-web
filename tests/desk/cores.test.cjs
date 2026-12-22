'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), {JSDOM} = require('jsdom');
const root = path.join(__dirname, '../..'), at = f => path.join(root, f), read = f => fs.readFileSync(at(f), 'utf8');
const S = require('../../assets/js/desk/screener-core.js'), P = require('../../assets/js/desk/paper-core.js'), T = require('../../assets/js/desk/sessions-core.js'), W = require('../../assets/js/desk/world-core.js'), R = require('../../assets/js/desk/retirement-core.js'), C = require('../../assets/js/desk/cme-core.js'), L = require('../../assets/js/desk/learn-paths-data.js'), I = require('../../backend/insiders-core.cjs'), F = require('../../scripts/refresh-fundamentals.cjs');
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);

test('screener: ratios, missing figures never pass, sorting keeps blanks last', () => {
  const r = S.ratios({revenue: 120, revenuePrior: 100, netIncome: 12, equity: 60, debt: 30, dividends: 6}, 240);
  near(r.growth, 20); near(r.margin, 10); near(r.pe, 20); near(r.debtEquity, .5); near(r.yield, 2.5);
  const bad = S.ratios({revenue: 100, revenuePrior: null, netIncome: -5, equity: -1, debt: 3, dividends: null}, 50);
  assert.deepEqual([bad.growth, bad.pe, bad.debtEquity, bad.yield], [null, null, null, null]); near(bad.margin, -5);
  const scan = {stocks: {rows: [['AAA', 'Alpha Inc', 10, 1, 5, 3e11, 'Technology', '', '', 0, ['ai']], ['BBB', 'Beta Inc', 20, -2, 5, null, '', '', '', 0, []], ['CCC', 'Gamma', 5, null, 5, 1e9, 'Energy', '', '', 0, []]]}, etfs: {rows: [['SPY', 'S&P', 700, 1, 9, []]]}};
  const rows = S.stocks(scan, {companies: {AAA: {revenue: 1e10, revenuePrior: 8e9, netIncome: 1e9, equity: 1e9, debt: 0, dividends: 0}}});
  assert.deepEqual(S.filter(rows, {cap: 'mega'}).map(x => x.symbol), ['AAA']); assert.deepEqual(S.filter(rows, {marginMin: -99}).map(x => x.symbol), ['AAA']); assert.deepEqual(S.filter(rows, {changeMax: 0}).map(x => x.symbol), ['BBB']);
  assert.deepEqual(S.filter(rows, {q: 'beta'}).map(x => x.symbol), ['BBB']); assert.equal(rows[1].sector, 'Not classified');
  for (const dir of [1, -1]) assert.equal(S.sort(rows, 'cap', dir).at(-1).symbol, 'BBB'); assert.equal(S.etfs(scan)[0].year, 9);
});

test('SEC figures: same revenue tag in both years, partial data is never published', async () => {
  const m = o => new Map(Object.entries(o).map(([k, v]) => [Number(k), v])), none = new Map();
  const c = F.combine({tickers: {0: {cik_str: 1, ticker: 'BRK-B'}, 1: {cik_str: 2, ticker: 'ZZZ'}}, revenue: [m({1: 10}), m({1: 99})], revenuePrior: [none, m({1: 98})], netIncome: m({1: 2}), equity: none, debtLong: m({1: 5}), debtCurrent: m({1: 1}), debtTotal: m({1: 50}), dividends: [none, m({1: 3})]});
  assert.deepEqual(Object.keys(c).sort(), ['BRK-B', 'BRK.B']); assert.equal(c['BRK.B'].revenue, 10); assert.equal(c['BRK.B'].revenuePrior, null, 'a different tag is not used for the prior year'); assert.equal(c['BRK.B'].debt, 6); assert.equal(c['BRK.B'].dividends, 3);
  const urls = [], reply = fail => async url => { urls.push(url); if (fail && /NetIncomeLoss/.test(url)) return {ok: false, status: 503}; if (/Sales/.test(url)) return {ok: false, status: 404}; return {ok: true, json: async () => /tickers/.test(url) ? Object.fromEntries(Array.from({length: 1200}, (_, i) => [i, {cik_str: i + 1, ticker: 'A' + String.fromCharCode(65 + i % 26, 65 + Math.floor(i / 26) % 26, 65 + Math.floor(i / 676))}])) : {data: Array.from({length: 1200}, (_, i) => ({cik: i + 1, val: 100}))}}; };
  const out = await F.build(reply(false), Date.UTC(2026, 11, 22), 0); assert.equal(out.year, 2025); assert.ok(urls.some(u => u.endsWith('/NetIncomeLoss/USD/CY2025.json')) && urls.some(u => u.endsWith('/StockholdersEquity/USD/CY2025Q4I.json')));
  assert.equal((await F.build(reply(false), Date.UTC(2027, 1, 1), 0)).year, 2025, 'before April the newest full year is not in yet'); await assert.rejects(F.build(reply(true), Date.UTC(2026, 11, 22), 0), /503/);
});

const mk = (o = {}) => ({key: 'stock:X', symbol: 'X', name: 'X Inc', kind: 'stock', side: 'buy', type: 'market', qty: 10, ...o});
test('paper trading: cash, average cost, partial sale and profit', () => {
  let a = P.create(0); let r = P.place(a, mk(), 100, 1); assert.equal(r.filled, true); a = r.account; assert.equal(a.cash, 99000); a = P.place(a, mk(), 110, 2).account; assert.equal(a.positions['stock:X'].cost, 2100);
  a = P.place(a, mk({side: 'sell', qty: 5}), 120, 3).account; assert.equal(a.closed[0].profit, 75); assert.equal(a.closed[0].entry, 105); assert.equal(a.cash, 98500);
  const s = P.summary(a, {'stock:X': {price: 120}}); assert.equal(s.value, 100300); assert.equal(s.profit, 300); assert.equal(s.winRate, 100);
  assert.equal(P.summary(a, {}).missing, 1); assert.equal(P.summary(a, {}).value, 98500 + 1575, 'no price: valued at cost, and flagged');
});
test('paper trading: rejects impossible orders and leaves the account alone', () => {
  const a = P.create(0); const no = (o, p, re) => { const r = P.place(a, mk(o), p, 1); assert.match(r.error, re); assert.equal(r.account, a); };
  no({qty: 0}, 10, /above zero/); no({qty: 1.5}, 10, /whole shares/); no({qty: 1e6}, 10, /Not enough cash/); no({side: 'sell'}, 10, /only sell what you hold/); no({}, null, /no price/); no({type: 'limit', trigger: 12}, 10, /fill at once/); no({type: 'stop', trigger: 9}, 10, /above the current price/); no({type: 'limit'}, 10, /limit price/);
  assert.equal(P.place(a, mk({kind: 'crypto', qty: .25}), 1000, 1).account.cash, 99750);
});
test('paper trading: waiting orders need a newer price; a stop can fill below its trigger; one position is never sold twice', () => {
  let a = P.place(P.create(0), mk(), 100, 10).account; a = P.place(a, mk({side: 'sell', type: 'stop', trigger: 95}), 100, 20).account; a = P.place(a, mk({side: 'sell', type: 'limit', trigger: 110}), 100, 21).account; assert.equal(P.summary(a, {'stock:X': {price: 100}}).positions[0].protected, true);
  assert.match(P.place(a, mk({side: 'sell', type: 'stop', trigger: 90, qty: 1}), 100, 22).error, /only sell/);
  assert.equal(P.update(a, {'stock:X': {price: 90, asOf: 15}}, 30).events.length, 0, 'older snapshot is ignored'); assert.equal(P.update(a, {'stock:X': {price: 97, asOf: 40}}, 40).events.length, 0);
  const u = P.update(a, {'stock:X': {price: 90, asOf: 50}}, 50); assert.equal(u.account.closed[0].exit, 90); assert.equal(u.account.closed[0].profit, -100); assert.deepEqual(u.account.orders, []); assert.deepEqual(u.account.positions, {}); assert.deepEqual(P.cancel(a, a.orders[0].id).done, ['first', 'stop', 'limit'], 'challenges stay done after a cancel'); assert.equal(P.cancel(a, a.orders[0].id).orders.length, 1);
});
test('paper trading: the download is read correctly by the existing Journal importer', () => {
  let a = P.place(P.create(0), mk(), 100, Date.UTC(2026, 11, 21, 15)).account; a = P.place(a, mk({side: 'sell'}), 90, Date.UTC(2026, 11, 22, 16)).account;
  const dom = new JSDOM('<div></div>', {runScripts: 'outside-only', url: 'https://www.fynxfinanceworld.com/journal'}); dom.window.eval(read('assets/js/desk/common.js')); dom.window.eval(read('assets/js/journal-mt5.js'));
  const api = Object.values(dom.window).find(v => v && typeof v.parseReport === 'function'); assert.ok(api, 'journal importer found'); const got = api.parseReport(dom.window.FynxDesk.csv(P.journalRows(a)), 'fynx-paper-trades.csv').positions;
  assert.equal(got.length, 1); assert.equal(got[0].profit, -100); assert.equal(got[0].symbol, 'X'); assert.equal(got[0].openPrice, 100); assert.equal(got[0].closePrice, 90); assert.equal(got[0].closeTime.toISOString(), '2026-12-22T16:00:00.000Z');
  assert.equal(dom.window.FynxDesk.csvCell('=cmd()'), "'=cmd()"); assert.equal(dom.window.FynxDesk.csvCell('-12.5'), '-12.5');
});

test('sessions: 23/5 schedule, weekends, holidays, early close and trade date', () => {
  const at = (iso) => T.now(Date.parse(iso)); // December is UTC-5 in New York
  assert.equal(at('2026-12-22T03:06:00Z').session, 'night'); assert.equal(at('2026-12-22T03:06:00Z').tradeDate, '2026-12-22'); assert.equal(at('2026-12-22T01:30:00Z').session, 'closed', 'daily pause 8–9 PM'); assert.equal(at('2026-12-22T01:30:00Z').minutesLeft, 30);
  assert.equal(at('2026-12-22T12:00:00Z').session, 'pre'); assert.equal(at('2026-12-22T14:30:00Z').session, 'regular'); assert.equal(at('2026-12-22T21:00:00Z').session, 'post');
  assert.equal(at('2026-12-19T02:30:00Z').session, 'closed', 'Friday night'); assert.equal(at('2026-12-21T02:00:00Z').session, 'night', 'Sunday 9 PM');
  assert.equal(at('2026-12-24T18:30:00Z').session, 'post'); assert.equal(at('2026-12-24T22:30:00Z').session, 'closed'); assert.equal(at('2026-12-25T03:00:00Z').session, 'closed', 'no night session into Christmas'); assert.equal(at('2027-01-19T02:30:00Z').session, 'night', 'holiday Monday evening opens Tuesday'); assert.equal(at('2026-12-01T15:00:00Z').session, 'unknown');
  const page = read('tools/market-hours.html'), block = page.slice(page.indexOf('NYSE_CORE_EXCEPTIONS = {'), page.indexOf('const DAY_MS')); const days = [...block.matchAll(/'(\d{4}-\d\d-\d\d)': \{(endHour)?/g)];
  assert.deepEqual(days.filter(d => !d[2]).map(d => d[1]), T.CLOSED, 'same holidays as Market Hours'); assert.deepEqual(days.filter(d => d[2]).map(d => d[1]), T.EARLY);
});

test('world: euro members share the ECB rate, bins and missing data', () => {
  const m = W.merge({countries: {DE: {name: 'Germany', data: {growth: {value: 1, year: 2025}}}, US: {name: 'United States', data: {}}, AF: {name: 'Afghanistan', data: {}}}}, {areas: {XM: {bank: 'European Central Bank', history: [['2026-10', 2.25], ['2026-11', 2.5]]}, US: {bank: 'Federal Reserve', history: [['2026-11', 3.875]]}}});
  assert.deepEqual(m.DE.data.rate, {value: 2.5, year: '2026-11'}); assert.equal(m.DE.currency, 'Euro'); assert.equal(m.US.bank, 'Federal Reserve'); assert.equal(m.AF.data.rate, undefined); assert.equal(W.merge({countries: {DE: {name: 'Germany', data: {}}}}, null).DE.bank, null);
  assert.deepEqual([-1, 0, 2, 5, 9, null].map(v => W.bin('growth', v)), [0, 1, 2, 3, 4, null]); for (const k of Object.keys(W.INDICATORS)) assert.equal(W.legend(k).length, 5);
});

const base = {age: 60, retireAge: 62, endAge: 65, savings: 1000, monthly: 10, raise: 0, growth: 0, growthLater: 0, inflation: 0, spending: 400, income: 0, incomeAge: 70};
test('retirement: known values', () => {
  const r = R.project(base); assert.equal(r.atRetirement.nominal, 1240); near(r.withdrawalRate, 400 / 1240 * 100, 1e-9); assert.equal(r.lastsUntil, null); assert.equal(r.left.nominal, 40);
  // Annuity check: 30 years of $1,200 at 6%, end of year = 1200 × ((1.06^30 − 1) / 0.06)
  const g = R.project({...base, age: 30, retireAge: 60, endAge: 61, savings: 0, monthly: 100, growth: 6, spending: 0}); near(g.atRetirement.nominal, 94869.8234, .001);
  const inf = R.project({...base, age: 40, retireAge: 60, endAge: 61, savings: 100, monthly: 0, growth: 3, inflation: 3}); near(inf.atRetirement.real, 100, 1e-9); near(inf.atRetirement.nominal, 180.611123, 1e-5);
  // $100,000 at 5%, paying 10,000 at the start of each year, lasts 13 full payments.
  const pay = R.project({...base, age: 65, retireAge: 65, endAge: 95, savings: 100000, monthly: 0, spending: 10000, growthLater: 5}); assert.equal(pay.lastsUntil, 78);
  const ss = R.project({...base, retireAge: 60, savings: 800, monthly: 0, income: 400, incomeAge: 62}); assert.equal(ss.lastsUntil, null); assert.equal(ss.left.nominal, 0); near(R.project({...base, retireAge: 60, savings: 700, monthly: 0}).shortfallToday, 1300);
  assert.equal(R.project({...base, monthly: .1, savings: .2, spending: 0}).atRetirement.nominal, 2.6, 'decimal arithmetic');
});
test('retirement: rejects impossible inputs and lists scenarios', () => {
  assert.match(R.project({...base, retireAge: 50}).error, /cannot be below/); assert.match(R.project({...base, endAge: 62}).error, /after retirement/); assert.match(R.project({...base, savings: NaN}).error, /enter a number/); assert.match(R.project({...base, age: 60.5}).error, /whole years/); assert.equal(R.scenarios({...base, endAge: 90}).length, 5);
});

test('CME check: every condition must hold and unsure is never a pass', () => {
  const ok = Object.fromEntries(C.QUESTIONS.map(q => [q.id, q.pass])); assert.equal(C.evaluate(ok).status, 'nonprofessional'); assert.equal(C.evaluate({...ok, job: 'unsure'}).status, 'unclear');
  for (const q of C.QUESTIONS) assert.equal(C.evaluate({...ok, [q.id]: q.pass === 'yes' ? 'no' : 'yes'}).status, 'professional'); assert.equal(C.evaluate({...ok, job: 'unsure', share: 'yes'}).status, 'professional'); assert.deepEqual(C.evaluate({}).missing.length, 7);
});

test('learn paths: every link exists, quizzes are valid, grading and progress', () => {
  for (const p of L.PATHS) {
    assert.equal(new Set(p.steps.map(s => s.id)).size, p.steps.length);
    for (const s of p.steps) { assert.ok(s.href || s.body?.length); if (s.href) assert.ok(fs.existsSync(at(s.href.slice(1) + '.html')) || require('../../assets/js/public-sections.js').groups.some(g => g.entries.some(e => e.build && e.path === s.href)), s.href); }
    for (const x of p.quiz) assert.ok(x.options[x.answer] && x.why && new Set(x.options).size === x.options.length);
    const right = p.quiz.map(x => x.answer); assert.equal(L.grade(p, right).passed, true); assert.equal(L.grade(p, right.map((v, i) => i < 1 ? (v + 1) % 3 : v)).passed, true); assert.equal(L.grade(p, right.map((v, i) => i < 2 ? (v + 1) % 3 : v)).passed, false);
    assert.equal(L.progress(p, {}).percent, 0); assert.equal(L.progress(p, {[p.id]: {steps: p.steps.map(s => s.id), passed: true}}).complete, true); assert.equal(L.progress(p, {[p.id]: {steps: ['removed-step'], passed: true}}).complete, false);
  }
  near(100 * 1.03 ** 20, 181, 1);
});

const XML = `<?xml version="1.0"?><ownershipDocument><schemaVersion>X0508</schemaVersion><documentType>4</documentType><issuer><issuerCik>0000320193</issuerCik><issuerName>Apple Inc.</issuerName><issuerTradingSymbol>AAPL</issuerTradingSymbol></issuer><reportingOwner><reportingOwnerId><rptOwnerCik>1</rptOwnerCik><rptOwnerName>DOE &amp; JANE</rptOwnerName></reportingOwnerId><reportingOwnerRelationship><isDirector>0</isDirector><isOfficer>1</isOfficer><officerTitle>CFO</officerTitle></reportingOwnerRelationship></reportingOwner><aff10b5One>1</aff10b5One><nonDerivativeTable>
<nonDerivativeTransaction><securityTitle><value>Common Stock</value></securityTitle><transactionDate><value>2026-12-10</value></transactionDate><transactionCoding><transactionFormType>4</transactionFormType><transactionCode>S</transactionCode></transactionCoding><transactionAmounts><transactionShares><value>1000</value></transactionShares><transactionPricePerShare><value>250.5</value><footnoteId id="F1"/></transactionPricePerShare><transactionAcquiredDisposedCode><value>D</value></transactionAcquiredDisposedCode></transactionAmounts><postTransactionAmounts><sharesOwnedFollowingTransaction><value>5000</value></sharesOwnedFollowingTransaction></postTransactionAmounts><ownershipNature><directOrIndirectOwnership><value>D</value></directOrIndirectOwnership></ownershipNature></nonDerivativeTransaction>
<nonDerivativeTransaction><securityTitle><value>Common Stock</value></securityTitle><transactionDate><value>2026-12-09</value></transactionDate><transactionCoding><transactionCode>A</transactionCode></transactionCoding><transactionAmounts><transactionShares><value>200</value></transactionShares><transactionPricePerShare><footnoteId id="F2"/></transactionPricePerShare><transactionAcquiredDisposedCode><value>A</value></transactionAcquiredDisposedCode></transactionAmounts></nonDerivativeTransaction></nonDerivativeTable></ownershipDocument>`;
const SUB = {cik: '320193', name: 'Apple Inc.', filings: {recent: {form: ['10-K', '4', '4/A', '4'], accessionNumber: ['0000320193-26-000105', '0001140361-26-000001', '0001140361-26-000002', 'bad'], filingDate: ['2026-10-31', '2026-12-11', '2026-12-10', '2026-12-09'], primaryDocument: ['a.htm', 'xslF345X05/form4.xml', '../../etc.xml', 'form4.xml']}}};
test('Form 4: parses people, codes, prices, plan flag and safe links', () => {
  const d = I.parseForm4(XML); assert.equal(d.issuerCik, 320193); assert.deepEqual(d.owners, [{name: 'DOE & JANE', role: 'CFO'}]); assert.equal(d.planned, true); assert.equal(d.trades.length, 2);
  assert.deepEqual(d.trades[0], {date: '2026-12-10', code: 'S', meaning: 'Sold on the open market', security: 'Common Stock', shares: 1000, price: 250.5, value: 250500, acquired: false, after: 5000, indirect: false}); assert.equal(d.trades[1].price, null); assert.equal(d.trades[1].value, null);
  const list = I.form4List(SUB, 320193); assert.equal(list.length, 1); assert.equal(list[0].xml, 'https://www.sec.gov/Archives/edgar/data/320193/000114036126000001/form4.xml'); assert.equal(I.parseForm4('<html>nope</html>'), null);
});
test('insiders action: validates the company, reports unread filings, fails when nothing can be read', async () => {
  const {createResearchService} = require('../../backend/research-data.cjs'); const ok = async u => new Response(/submissions/.test(u) ? JSON.stringify(SUB) : XML, {status: 200});
  const d = await createResearchService({fetcher: ok}).query({action: 'insiders', cik: '320193'}); assert.equal(d.forms.length, 1); assert.equal(d.unread, 0); assert.equal(d.forms[0].xml, undefined);
  await assert.rejects(createResearchService({fetcher: ok}).query({action: 'insiders', cik: 'x'}), /valid SEC company/); await assert.rejects(createResearchService({fetcher: async u => /submissions/.test(u) ? ok(u) : new Response('', {status: 404})}).query({action: 'insiders', cik: '320193'}), /unavailable/);
  const need = [...read('backend/research-data.cjs').matchAll(/require\('\.\/([\w-]+\.cjs)'\)/g)].map(m => 'backend/' + m[1]), shipped = JSON.parse(read('vercel.json')).builds.find(b => b.src === 'fn/research.js').config.includeFiles; for (const f of need) assert.ok(shipped.includes(f), f + ' must ship with the function');
});
