'use strict';
/* Personal Finance: calculations against independent references, record rules, and where records are saved. */
const test = require('node:test'), assert = require('node:assert/strict');
const M = require('../../assets/js/money/core.js'), {Store, KEY, mergeItems} = require('../../assets/js/money/store.js'), Sync = require('../../assets/js/account-sync-core.js');
const near = (a, b, d = 0.01) => assert.ok(Math.abs(a - b) <= d, `${a} is not within ${d} of ${b}`);

test('dates keep the original day through short months and leap years', () => {
  assert.equal(M.addMonths('2026-01-31', 1), '2026-02-28'); assert.equal(M.addMonths('2028-01-31', 1), '2028-02-29');
  assert.equal(M.next('2026-02-28', 'month', 31), '2026-03-31'); assert.equal(M.next('2026-12-30', 'twoweeks'), '2027-01-13');
  assert.equal(M.addMonths('2026-03-31', -1), '2026-02-28'); assert.equal(M.shiftMonth('2026-01', -1), '2025-12');
  assert.equal(M.isDate('2026-02-29'), false); assert.equal(M.isDate('2028-02-29'), true); assert.equal(M.daysBetween('2026-03-01', '2026-04-01'), 31);
});
test('records reject bad input and drop unknown fields', () => {
  assert.deepEqual(M.clean('assets', {name: ' Home ', kind: 'property', value: '250,000.129', evil: 1}).value, {name: 'Home', kind: 'property', value: 250000.13});
  const bad = v => M.clean('tx', {date: '2026-01-01', type: 'out', cat: 'Travel', amount: v}).errors?.amount;
  for (const v of ['', '-5', '0', 'abc', 'Infinity', 1e13, NaN]) assert.ok(bad(v), String(v)); assert.equal(bad('12.5'), undefined);
  assert.ok(M.clean('assets', {name: 'x', kind: '__proto__', value: 1}).errors.kind); assert.throws(() => M.clean('constructor', {}));
  assert.ok(M.clean('debts', {name: 'x', kind: 'card', balance: 1, apr: 101, payment: 1}).errors.apr);
  assert.equal(M.clean('recurring', {name: 'Rent', type: 'out', amount: 1, cat: 'Housing', every: 'month', next: '2026-01-31'}).value.day, 31);
});
test('month totals, budgets and yearly limits', () => {
  const tx = [['2026-01-05', 'in', 3000, 'Salary'], ['2026-01-09', 'out', 0.1, 'Groceries'], ['2026-01-10', 'out', 0.2, 'Groceries'], ['2026-01-11', 'out', 1200, 'Housing'], ['2026-02-01', 'out', 500, 'Travel'], ['2025-12-31', 'out', 900, 'Travel']].map(([date, type, amount, cat], i) => ({id: String(i), date, type, amount, cat}));
  const m = M.month(tx, '2026-01'); assert.equal(m.spent, 1200.3); assert.equal(m.left, 1799.7); near(m.rate, 59.99);
  const b = M.budget([{cat: 'Travel', amount: 1200, per: 'year'}, {cat: 'Groceries', amount: 0.25, per: 'month'}], tx, '2026-02');
  assert.equal(b.rows.find(r => r.cat === 'Travel').used, 500, 'last year is not counted'); assert.equal(b.rows.find(r => r.cat === 'Groceries').used, 0); assert.equal(b.monthly, 100.25);
  assert.equal(M.budget([{cat: 'Groceries', amount: 0.25, per: 'month'}], tx, '2026-01').rows[0].left, -0.05);
  assert.deepEqual(M.typicalSpending(tx, '2026-02-10'), {months: 2, all: 1050.15, essential: 600.15});
  near(M.recurringMonthly([{type: 'in', amount: 1000, every: 'twoweeks'}]).income, 2166.67);
});
test('net worth counts each thing once', () => {
  const n = M.netWorth({assets: [{kind: 'property', value: 300000}], holdings: [{value: 5000}], deposits: [{kind: 'fixed', amount: 1000, apr: 0, comp: 'monthly', start: '2026-01-01', months: 12}], debts: [{kind: 'mortgage', balance: 200000}]}, '2026-06-01');
  assert.equal(n.assets, 306000); assert.equal(n.net, 106000); near(n.ratio, 65.36);
});
test('loan payments match published amortization results', () => {
  near(M.loan({amount: 200000, apr: 6, months: 360}).monthly, 1199.10); near(M.loan({amount: 200000, apr: 6, months: 360}).interest, 231676.38, 1);
  near(M.loan({amount: 12000, apr: 0, months: 24}).monthly, 500); const r = M.loan({amount: 200000, apr: 6, months: 360, extra: 200}); assert.ok(r.months < 360 && r.savedInterest > 0); near(r.rows.at(-1).balance, 0);
  near(M.effectiveRate(10000, M.loan({amount: 10000, apr: 9, months: 48}).monthly, 48), 9, 1e-6); assert.ok(M.effectiveRate(9500, M.loan({amount: 10000, apr: 9, months: 48}).monthly, 48) > 9);
  const f = M.refinance({balance: 200000, apr: 7, months: 360, newApr: 6, newMonths: 360, fees: 4000}); near(f.monthlySaving, 131.50, 0.02); assert.equal(f.breakEven, 31);
});
test('debt plans: one debt equals its loan, avalanche never costs more, stuck debts are named', () => {
  const one = M.debtPlan([{id: 'a', name: 'A', balance: 10000, apr: 12, payment: 332.14}], 0, 'avalanche'); assert.equal(one.months, 37); near(one.interest, 1957.2, 1);
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 200; i++) { const debts = Array.from({length: 2 + i % 4}, (_, k) => { const balance = 200 + rnd() * 9000, apr = rnd() * 30; return {id: 'd' + k, name: 'D' + k, balance, apr, payment: balance * apr / 1200 + 5 + rnd() * 200}; }), extra = rnd() * 300, [a, s, m] = ['avalanche', 'snowball', 'minimum'].map(x => M.debtPlan(debts, x === 'minimum' ? 0 : extra, x)); assert.ok(a.done && s.done); assert.ok(a.interest <= s.interest + 1, `case ${i}`); if (m.done) assert.ok(a.interest <= m.interest + 1); near(a.points.at(-1), 0); }
  const stuck = M.debtPlan([{id: 'a', name: 'Card', balance: 10000, apr: 24, payment: 100}], 0, 'avalanche'); assert.equal(stuck.done, false); assert.deepEqual(stuck.stuck, ['Card']);
  near(M.dti([{kind: 'mortgage', balance: 1, payment: 1500}, {kind: 'auto', balance: 1, payment: 300}, {kind: 'card', balance: 0, payment: 50}], 6000).total, 30); assert.equal(M.dti([], 0), null);
});
test('goals and deposits', () => {
  const g = M.goal({target: 12000, saved: 0, monthly: 900, apr: 0, by: '2027-12-24'}, '2026-12-24'); assert.equal(g.needed, 1000); assert.equal(g.months, 14); assert.equal(g.onTrack, false);
  near(M.goal({target: 10000, saved: 1000, monthly: 0, apr: 5, by: '2027-12-24'}, '2026-12-24').needed, 728.8, 0.5); assert.equal(M.goal({target: 100, saved: 0, monthly: 0}).months, null); assert.equal(M.goal({target: 100, saved: 100, monthly: 0}).months, 0);
  const cd = M.deposit({kind: 'fixed', amount: 10000, apr: 5, comp: 'monthly', months: 12}); near(cd.end, 10511.62); near(cd.apy, 5.116, 0.001); near(M.deposit({kind: 'fixed', amount: 10000, apr: 7, comp: 'quarterly', months: 60}).end, 14147.78);
  near(M.deposit({kind: 'fixed', amount: 1000, apr: 6, comp: 'maturity', months: 6}).interest, 30); const rd = M.deposit({kind: 'recurring', amount: 100, apr: 6, comp: 'monthly', months: 12}); near(rd.end, 1239.72); assert.equal(rd.paid, 1200);
  const own = {kind: 'fixed', amount: 1000, apr: 5, comp: 'monthly', start: '2026-01-01', months: 12}; assert.equal(M.deposit(own, '2025-12-01').now, 0); assert.equal(M.deposit(own, '2026-01-01').now, 1000); assert.equal(M.deposit(own, '2030-01-01').now, M.deposit(own).end);
});
test('insurance and investing', () => {
  assert.equal(M.lifeNeeds({income: 50000, years: 10, debts: 20000, education: 0, final: 10000, savings: 30000, cover: 100000}).gap, 400000); assert.equal(M.disability({spending: 1000, employer: 2000, other: 0, savings: 10}).months, null);
  // HealthCare.gov method: premiums, then the deductible, then a share, up to the limit.
  assert.equal(M.healthPlan({premium: 200, deductible: 1500, share: 20, limit: 5000}, 12000).total, 2400 + 1500 + 2100); assert.equal(M.healthPlan({premium: 200, deductible: 1500, share: 20, limit: 5000}, 1e6).own, 5000);
  const a = M.allocation([{name: 'S', kind: 'stocks', value: 8000, fee: 0.5}, {name: 'B', kind: 'bonds', value: 2000}], [{kind: 'stocks', pct: 60}, {kind: 'bonds', pct: 40}], 2000); assert.deepEqual(a.rows.map(r => [r.trade, r.add]), [[-800, 0], [2800, 2000]]); assert.equal(a.fees, 40); assert.ok(a.ready);
  near(M.feeCost({value: 100000, monthly: 0, growth: 4, fee: 1, years: 20}).without.at(-1), 219112.31, 0.5);
});
test('bank statements: formats, date order, signs and repeat imports', () => {
  const rows = M.parseCSV('\uFEFFDate;Description;Amount\r\n31/01/2026;"Café; ""Le Coin""";-12,50\r\n01/02/2026;Salary;2.500,00\r\nbad;x;1\r\n'), g = M.guessColumns(rows); assert.equal(g.order, 'dmy');
  const {items, bad} = M.fromStatement(rows, g); assert.deepEqual(bad, [4]); assert.deepEqual(items.map(t => [t.date, t.type, t.amount, t.note]), [['2026-01-31', 'out', 12.5, 'Café; "Le Coin"'], ['2026-02-01', 'in', 2500, 'Salary']]);
  assert.deepEqual(M.fromStatement(rows, g).items.map(t => t.id), items.map(t => t.id)); for (const [s, n] of [['(1,234.56)', -1234.56], ['$1,234', 1234], ['1.234,5', 1234.5], ['', null], ['—', null]]) assert.equal(M.amountOf(s), n, s);
  const split = M.parseCSV('Date,Details,Debit,Credit\n1/2/2026,Coffee,4.00,\n1/2/2026,Coffee,4.00,\n1/3/2026,Refund,,9'), out = M.fromStatement(split, M.guessColumns(split), [{date: '2025-01-01', type: 'out', note: 'coffee', cat: 'Eating out'}]).items;
  assert.equal(new Set(out.map(t => t.id)).size, 3, 'two equal purchases on one day are both kept'); assert.equal(out[0].cat, 'Eating out'); assert.equal(out[2].type, 'in'); for (const t of out) assert.ok(M.clean('tx', t).value);
});
test('OFX, QFX and QIF statements become the same rows as CSV', () => {
  const ofx = M.parseBankFile('OFXHEADER:100\nDATA:OFXSGML\n<OFX><BANKTRANLIST>\n<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20260131120000[-5:EST]<TRNAMT>-12.50<FITID>1<NAME>COFFEE &amp; CO<MEMO>Card 12\n</STMTTRN><STMTTRN><DTPOSTED>20260201<TRNAMT>2500.00<FITID>2<NAME>Salary</STMTTRN></BANKTRANLIST></OFX>'); assert.equal(ofx.kind, 'OFX');
  const got = M.fromStatement(ofx.rows, M.guessColumns(ofx.rows)); assert.deepEqual(got.bad, []); assert.deepEqual(got.items.map(t => [t.date, t.type, t.amount, t.note]), [['2026-01-31', 'out', 12.5, 'COFFEE & CO Card 12'], ['2026-02-01', 'in', 2500, 'Salary']]);
  const qif = M.parseBankFile("!Type:Bank\nD01/31'26\nT-12.50\nPCoffee\n^\nD2/ 1/2026\nT2,500.00\nPSalary\n^\n"), q = M.fromStatement(qif.rows, M.guessColumns(qif.rows)); assert.equal(qif.kind, 'QIF'); assert.deepEqual(q.items.map(t => [t.date, t.type, t.amount, t.note]), [['2026-01-31', 'out', 12.5, 'Coffee'], ['2026-02-01', 'in', 2500, 'Salary']]); assert.equal(M.parseBankFile('Date,Amount\n1/2/2026,4').kind, 'CSV');
});
test('calendar file is valid and never skips short months', () => {
  const ics = M.calendar([{id: 'a', date: '2026-01-31', what: 'Rent, flat; 2', every: 'month', day: 31}, {id: 'b', date: '2026-05-01', what: 'Policy', every: null}], new Date(0));
  assert.match(ics, /RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1\r\n/); assert.match(ics, /SUMMARY:Rent\\, flat\\; 2/); assert.equal((ics.match(/RRULE/g) || []).length, 1); assert.ok(ics.split('\r\n').every(l => Buffer.byteLength(l) <= 75));
});

// ---- Storage
const memory = () => { const m = new Map(); return {getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k), m}; };
let clock = 1000; const make = storage => new Store({storage, now: () => ++clock, uuid: () => crypto.randomUUID()});
const spend = (amount, note, date = '2026-01-05') => ({kind: 'tx', data: {date, type: 'out', amount, cat: 'Travel', note}});
test('records in this browser: save, edit, delete, two tabs, unreadable data', async () => {
  const storage = memory(), a = make(storage), b = make(storage); const [id] = await a.save([spend(5, 'one')]); await b.save([spend(6, 'two')]); a.readDevice(); assert.equal(a.list('tx').length, 2, 'neither tab overwrites the other');
  await a.save([{kind: 'tx', id, data: {...a.get('tx', id), amount: 7, date: '2026-03-01'}}]); assert.equal(a.list('tx').filter(t => t.id === id).length, 1, 'changing the month does not copy the entry'); assert.equal(a.get('tx', id).amount, 7);
  await a.save([{kind: 'tx', id, remove: true}]); assert.equal(make(storage).list('tx').length, 1);
  await assert.rejects(a.save([spend(1, 'ok'), spend(-1, 'bad')])); assert.equal(a.list('tx').length, 1, 'nothing is saved when one record is wrong');
  storage.setItem(KEY, '{broken'); const c = make(storage); assert.ok(c.unreadable); await assert.rejects(c.save([spend(1)])); assert.equal(storage.getItem(KEY), '{broken', 'unreadable data is never overwritten');
  storage.setItem = () => { throw Error('quota'); }; storage.removeItem(KEY); await assert.rejects(make(storage).save([spend(1)]), /would not save/);
});
test('backup and restore', async () => {
  const a = make(memory()); await a.save([spend(5, 'one'), {kind: 'assets', data: {name: 'Car', kind: 'vehicle', value: 9}}]); const copy = JSON.stringify(a.export()), b = make(memory()); assert.equal(await b.import(copy), 2); assert.equal(b.list('assets')[0].name, 'Car');
  await assert.rejects(b.import('{}'), /not a FYNX Money backup/); await assert.rejects(b.import('nope')); await b.deleteAll(); assert.ok(b.empty);
  await assert.rejects(b.import(JSON.stringify({app: 'FYNX Money', version: 1, records: {'money.assets': [{id: 'x', name: 'x', kind: 'nope', value: 1}], 'other.key': [{id: 'y'}]}})), /no records/);
});
/* The real sync client against a small copy of the server's rules: revisions, conflicts and one account per person. */
function server() {
  const users = new Map(); let revision = 0; return {users, offline: false, call(uid) { return async p => {
    if (this.offline) throw Error('offline'); assert.equal(p.expectedUid, uid); if (!users.has(uid)) users.set(uid, new Map()); const rows = users.get(uid), at = r => rows.get(r.domain + '\n' + r.id), copy = x => JSON.parse(JSON.stringify(x));
    if (p.action === 'read') return {records: copy([...rows.values()])}; const bad = p.mutations.filter(m => (at(m)?.revision || 0) !== m.expectedRevision); if (bad.length) throw Object.assign(Error('conflict'), {details: {conflicts: bad.map(m => ({domain: m.domain, id: m.id, current: copy(at(m) || null)}))}});
    const records = p.mutations.map(m => { const row = {domain: m.domain, id: m.id, revision: ++revision, updatedAt: revision, deleted: !!m.deleted, data: m.deleted ? null : {...(at(m)?.data || {}), ...m.data}}; rows.set(m.domain + '\n' + m.id, row); return copy(row); }); return {records, applied: p.mutations.map(m => m.mutationId)}; }; }};
}
async function device(srv, uid, storage = memory()) {
  const fns = new Set(), sync = new Sync.Store({storage, call: srv.call(uid), uuid: () => crypto.randomUUID(), changed: () => fns.forEach(f => f())}), s = make(storage);
  s.connect({sync, subscribe: f => { fns.add(f); f(); }, saveMany: c => sync.saveMany(c), requireSync: async () => sync}); await sync.switchUser(uid, 'scope.' + uid); return {s, sync, storage};
}
test('account records: only after a choice, merged between devices, private to one person', async () => {
  const srv = server(), one = await device(srv, 'amy'); await one.s.save([spend(5, 'before')]); assert.equal(one.s.mode, 'device'); assert.equal(srv.users.get('amy').size, 0, 'signing in uploads nothing');
  assert.equal(await one.s.moveToAccount(), true); assert.equal(one.s.mode, 'account'); assert.equal(one.storage.getItem(KEY), null); assert.equal(one.s.list('tx').length, 1);
  const two = await device(srv, 'amy'); assert.equal(two.s.list('tx')[0].note, 'before');
  await one.s.save([spend(6, 'from one')]); await two.s.save([spend(7, 'from two')]); // Two has not seen the change from one.
  assert.deepEqual(two.s.list('tx').map(t => t.note).sort(), ['before', 'from one', 'from two']); await one.sync.refresh(); assert.equal(one.s.list('tx').length, 3);
  const id = one.s.list('tx').find(t => t.note === 'before').id; await one.s.save([{kind: 'tx', id, remove: true}]); await two.s.save([spend(8, 'later')]); assert.ok(!two.s.list('tx').some(t => t.id === id), 'a deleted entry does not come back');
  const other = await device(srv, 'bob'); assert.ok(other.s.empty); assert.equal(other.s.mode, 'device');
  await one.sync.refresh(); const copy = JSON.stringify(one.s.export()); await one.s.deleteAll(); assert.ok(one.s.empty); assert.equal(one.s.mode, 'device'); assert.ok([...srv.users.get('amy').values()].every(r => r.deleted)); await one.s.import(copy); assert.equal(one.s.mode, 'device'); assert.equal(await one.s.moveToAccount(), true); assert.equal(one.s.list('tx').length, 3);
});
test('account records: offline changes wait, switching accounts stops a save', async () => {
  const srv = server(), one = await device(srv, 'amy'); await one.s.save([spend(5, 'a')]); await one.s.moveToAccount(); srv.offline = true; await one.s.save([spend(6, 'offline')]); assert.equal(one.s.list('tx').length, 2);
  srv.offline = false; await one.sync.refresh(); assert.equal((await device(srv, 'amy')).s.list('tx').length, 2);
  const late = one.s.save([spend(9, 'mine')]); one.sync.switchUser(null, null); await assert.rejects(late); assert.equal(one.s.mode, 'device'); assert.ok(one.s.empty, 'signing out hides account records');
  srv.offline = true; const three = make(memory()); await three.save([spend(1, 'keep')]); assert.equal(three.list('tx').length, 1);
});
test('a failed move keeps the copy in this browser', async () => {
  const srv = server(), one = await device(srv, 'amy'); await one.s.save([spend(5, 'a')]); srv.offline = true; await one.s.moveToAccount().catch(() => {}); assert.ok(one.storage.getItem(KEY)); });
test('newer edits win a merge', () => { assert.deepEqual(mergeItems([{id: 'a', u: 2, v: 1}], [{id: 'a', u: 1, v: 0}, {id: 'b', u: 1}]).map(x => [x.id, x.v]), [['a', 1], ['b', undefined]]); });

// ---- Pages
const fs = require('node:fs'), path = require('node:path'), root = path.resolve(__dirname, '../..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const {pages, url} = require('../../scripts/build-money-pages.cjs'), {load} = require('../../scripts/finance-terms.cjs'), topics = require('../../content/topic-products.cjs');
test('every page is registered, has its own title and is served by the page code', () => {
  const routes = JSON.parse(read('assets/config/url-routes.json')), index = JSON.parse(read('assets/resource-index.json')), sitemap = read('sitemap.xml'), code = read('assets/js/money/pages.js');
  for (const p of pages) { const u = url(p), html = read(p.file); assert.equal(routes['/' + p.file], u); assert.ok(index.some(e => e.url === u)); assert.ok(sitemap.includes(`${u}</loc>`)); assert.equal((html.match(/<h1/g) || []).length, 1); assert.match(html, /aria-current="page"/); assert.equal(JSON.parse(html.match(/ld\+json">(.*?)<\/script>/)[1])['@graph'][1].name, p.h1); if (p.money) assert.ok(code.includes(`pages.${p.money} = `), p.money); assert.ok(p.description.length <= 160 && p.description.length >= 110, `${p.file} ${p.description.length}`); assert.ok(p.name.length <= 58, p.name); }
  assert.equal(new Set(pages.map(p => p.name)).size, pages.length); assert.equal(new Set(pages.map(p => p.h1)).size, pages.length);
});
test('every topic has a tool, every button leads to a real page and section', () => {
  const {terms} = load(), index = new Set(JSON.parse(read('assets/resource-index.json')).map(e => e.url));
  for (const l of topics.live) for (const t of l.terms) if (!t.endsWith('.')) assert.ok(terms.has(t), `unknown topic ${t}`);
  for (const {url: u} of topics.live) { const file = u.split(/[#?]/)[0]; assert.ok(index.has(file) || fs.existsSync(path.join(root, file.slice(1) + '.html')) || /^\/news\/(taxes|real-estate)$/.test(file), file); }
  assert.deepEqual([...terms.values()].filter(t => topics.coverage(t).status !== 'live').map(t => t.slug), []); assert.equal(read('docs/FINANCE-COVERAGE.md'), require('../../scripts/build-coverage.cjs').report(), 'run npm run build:money');
});
test('record text never reaches the page as markup', () => { for (const f of ['ui.js', 'pages.js', 'store.js']) assert.doesNotMatch(read('assets/js/money/' + f), /innerHTML|insertAdjacentHTML|outerHTML|document\.write|eval\(/); });
test('My workspace leaves money records alone', () => { assert.match(read('assets/js/shared-workspace.js'), /startsWith\('money\.'\)/); });

test('each public calculator has crawlable guides that lead back to the same tool', () => {
  const {terms} = load();
  for (const p of pages) {
    const html = read(p.file);
    const nav = html.match(/<nav class="mn-guides"[^>]*>(.*?)<\/nav>/)?.[1];
    assert.ok(nav, p.file);
    const slugs = [...nav.matchAll(/href="\/finance-map\/([a-z0-9-]+)"/g)].map(m => m[1]);
    assert.ok(slugs.length && slugs.length <= 3, p.file);
    for (const slug of slugs) {
      assert.ok(terms.has(slug), slug);
      assert.equal(topics.product(slug).url.split('#')[0], url(p), slug);
    }
    assert.ok(html.includes('href="#money-help"') && html.includes('id="money-help"'), p.file);
  }
});

function moneyPage(t, page, blocked = false) {
  const {JSDOM} = require('jsdom');
  const {window} = new JSDOM(`<div class="mn" data-money="${page}"></div>`, {
    url: 'https://www.fynxfinanceworld.com/personal-finance', runScripts: 'outside-only', pretendToBeVisual: true
  });
  t.after(() => window.close());
  if (blocked) Object.defineProperty(window, 'localStorage', {get() { throw new Error('Storage disabled'); }});
  for (const file of ['property-calc', 'desk/common', 'money/core', 'money/store', 'money/ui', 'finance/core', 'money/pages']) window.eval(read('assets/js/' + file + '.js'));
  return window;
}

test('a loan can still be calculated when the browser blocks site storage', async t => {
  const w = moneyPage(t, 'loans', true), form = w.document.querySelector('form');
  const {store} = w.FynxMoneyUI;
  assert.equal(store.storageBlocked, true);
  await assert.rejects(store.save([{kind: 'settings', id: 'default', data: {currency: 'USD'}}]), /blocks storage/);
  form.elements.amount.value = '1200';
  form.elements.apr.value = '0';
  form.elements.months.value = '12';
  form.run();
  assert.equal(w.document.querySelector('.mn-figures dd').textContent, '$100.00');
});

for (const [page, kind, category, amount, first, second, third] of [
  ['budgeting', 'budgets', 'cat', 'amount', 'Housing', 'Utilities', 'Travel'],
  ['investments', 'targets', 'kind', 'pct', 'stocks', 'bonds', 'gold']
]) test(kind + ' prevent duplicate categories and move an edited record safely', async t => {
  const w = moneyPage(t, page), {store} = w.FynxMoneyUI;
  const block = [...w.document.querySelectorAll('form')].find(f => f.elements[category] && f.elements[amount] && !f.elements.type).closest('section');
  const submit = async (cat, value) => {
    const form = block.querySelector('form');
    form.elements[category].value = cat;
    form.elements[amount].value = value;
    form.dispatchEvent(new w.Event('submit', {cancelable: true}));
    await store.queue;
    await new Promise(resolve => w.requestAnimationFrame(resolve));
  };
  await submit(first, '40');
  await submit(second, '60');
  await submit(first, '20');
  assert.equal(store.list(kind).length, 2);
  assert.equal(store.list(kind).find(r => r[category] === first)[amount], 40);
  assert.ok(block.querySelector('[aria-invalid=true]'));
  block.querySelector('button[aria-label^="Edit "]').click();
  await submit(second, '50');
  assert.ok(block.querySelector('[aria-invalid=true]'));
  await submit(third, '30');
  assert.equal(store.list(kind).length, 2);
  assert.equal(store.list(kind).find(r => r[category] === third)[amount], 30);
  assert.equal(store.list(kind).find(r => r[category] === second)[amount], 60);
  assert.ok(!store.list(kind).some(r => r[category] === first));
});
