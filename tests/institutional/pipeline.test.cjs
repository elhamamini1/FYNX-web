'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const C = require('../../scripts/institutional/calendar.cjs'), F = require('../../scripts/institutional/facts.cjs'), S = require('../../scripts/institutional/signals.cjs'), Live = require('../../scripts/institutional/live.cjs');
const {compose} = require('../../scripts/institutional/compose.cjs'), {verify} = require('../../scripts/institutional/verify.cjs'), Cli = require('../../scripts/institutional/cli.cjs'), {gather} = require('../../scripts/institutional/gather.cjs');
const {snapshots, write, repo} = require('./fixture.cjs');
const config = require('../../content/institutional/config.json'), PRODUCTS = require('../../content/institutional/products.cjs');
const T = {'morning-note': ['2026-12-29', '2026-12-29T10:45:00Z', '2026-12-28'], 'midday-brief': ['2026-12-28', '2026-12-28T16:50:00Z', '2026-12-28'], 'closing-note': ['2026-12-28', '2026-12-28T21:25:00Z', '2026-12-28'], 'weekly-outlook': ['2027-01-03', '2027-01-03T20:45:00Z', '2026-12-31'], 'monthly-strategy': ['2027-01-04', '2027-01-04T12:45:00Z', '2026-12-31']};
const make = (product, options = {}) => { const [date, at, session] = T[product], now = Date.parse(at), data = snapshots({session, now, ...options}); if (options.edit) options.edit(data); const facts = F.collect(data, now, {config}), signals = S.all(facts), draft = compose({product, date, facts, signals, now, trigger: options.trigger}); return {date, now, facts, signals, draft, check: verify(draft, {product, date, facts, now, previous: options.previous})}; };
const words = d => [d.headline, ...d.summary, ...d.sections.flatMap(s => s.blocks.flatMap(b => [b, ...(b.items || [])]))].map(x => x.text || '').join(' ');

test('publication times follow New York through daylight saving, holidays and short days', () => {
  assert.equal(new Date(C.at('2027-01-04', '06:00')).toISOString(), '2027-01-04T11:00:00.000Z'); assert.equal(new Date(C.at('2027-07-06', '06:00')).toISOString(), '2027-07-06T10:00:00.000Z');
  assert.equal(C.isTradingDay('2026-12-25'), false); assert.equal(C.isTradingDay('2027-01-01'), false); assert.equal(C.nextTradingDay('2026-12-24'), '2026-12-28'); assert.equal(C.firstTradingDayOfMonth('2027-01-20'), '2027-01-04');
  const day = C.slots(config, C.at('2027-11-26', '00:00'), C.at('2027-11-26', '23:59')); assert.deepEqual(day.map(s => [s.product, s.time]), [['morning-note', '06:00'], ['midday-brief', '12:00'], ['closing-note', '13:30']]);
  assert.deepEqual(C.slots(config, C.at('2026-12-25', '00:00'), C.at('2026-12-26', '23:59')), []); assert.equal(C.slots(config, C.at('2026-12-27', '00:00'), C.at('2026-12-27', '23:59'))[0].product, 'weekly-outlook');
  assert.throws(() => C.isTradingDay('2029-01-03'), /ends on/);
});
test('a report is due once, is marked late after its time and is missed after its cut-off', () => {
  const at = t => C.at('2026-12-28', t), none = () => false; assert.deepEqual(C.dueNow(config, at('05:30'), none), []); assert.deepEqual(C.dueNow(config, at('05:45'), none).map(d => [d.product, d.late]), [['morning-note', false]]);
  assert.equal(C.dueNow(config, at('08:10'), none)[0].late, true); assert.deepEqual(C.dueNow(config, at('11:20'), none), []); assert.deepEqual(C.dueNow(config, at('05:45'), () => true), []); assert.deepEqual(C.dueNow({...config, paused: true}, at('05:45'), none), []);
  assert.ok(C.missed(config, at('12:30'), none, 1).some(m => m.product === 'morning-note' && m.date === '2026-12-28'));
});
test('bad values are left out and named, never repaired', () => {
  const now = Date.parse('2026-12-28T21:25:00Z'), d = snapshots({now}); d.markets.quotes['GC=F'].price = -4; d.markets.quotes['CL=F'].asOf = '2027-03-01T00:00:00Z'; d.markets.quotes['^HSI'].price *= 2; d.markets.quotes['EURUSD=X'].asOf = '2026-12-01T00:00:00Z';
  const b = d.markets.quotes['BTC-USD']; b.history.splice(-2, 1); const f = F.collect(d, now, {config}); for (const s of ['GC=F', 'CL=F', '^HSI']) assert.equal(f.quotes[s], undefined, s); assert.equal(f.quotes['EURUSD=X'].stale, true); assert.equal(f.quotes['BTC-USD'].since, '2026-12-26');
  for (const n of ['Gold', 'WTI crude oil', 'Hang Seng', 'EUR/USD']) assert.ok(f.gaps.some(g => g.what === n), n);
  delete d.markets; assert.throws(() => F.collect(d, now, {config}), /missing or switched off/);
});
test('a source that is switched off disappears from the facts', () => {
  const now = Date.parse('2026-12-28T21:25:00Z'), f = F.collect(snapshots({now}), now, {config: {blockedSources: ['cftc', 'forexfactory']}}); assert.equal(f.cot, null); assert.equal(f.calendar.length, 0); assert.ok(f.gaps.some(g => /turned off/.test(g.why)));
});
test('economic surprises compare the published figure with the earlier forecast', () => {
  const now = Date.parse('2026-12-28T21:25:00Z'), f = F.collect(snapshots({now}), now, {config}), x = f.surprises.find(e => e.title === 'CPI m/m'); assert.deepEqual([x.actual, x.forecast, x.gap, x.month], [.3, .2, .1, '2026-11']); assert.equal(F.amount('1,250K'), 1250); assert.equal(F.amount(''), null);
});
test('measures match hand-checked cases', () => {
  const up = Array.from({length: 260}, (_, i) => 100 + i); assert.equal(S.trendAt(up, 259).state, 'up'); assert.equal(S.trendAt([...up].reverse(), 259).state, 'down'); assert.equal(S.trendAt(up, 100), null);
  assert.deepEqual([S.volState(14, .8), S.volState(20, .8), S.volState(14, .97), S.volState(14, 1.02), S.volState(30, .8)], ['calm', 'elevated', 'elevated', 'stressed', 'stressed']);
  const a = Array.from({length: 30}, (_, i) => i % 7); assert.ok(Math.abs(S.correlation(a, a.map(x => -2 * x + 3)) + 1) < 1e-9); assert.equal(S.correlation([1, 2], [1, 2]), null); assert.equal(S.expiry('2027-01'), '2027-01-15'); assert.equal(S.expiry('2027-03'), '2027-03-19'); assert.equal(S.quantile([1, 2, 3, 4], .5), 2.5);
  const {signals: s, facts: f} = make('closing-note'); assert.equal(s.breadth.up + s.breadth.down + s.breadth.flat, 500); const r = s.sectors.rows[0], spy = f.quotes.SPY, q = f.quotes[r.symbol]; assert.equal(r.state, q.m3 - spy.m3 >= 0 ? q.m1 - spy.m1 >= 0 ? 'Leading' : 'Weakening' : q.m1 - spy.m1 >= 0 ? 'Improving' : 'Lagging'); assert.equal(s.policy.odds.lead, 'cut'); assert.ok(Math.abs(s.valuation.pe - 25) < 1e-9);
});
for (const product of Object.keys(T)) test(`${PRODUCTS[product].name}: every number is sourced and the report passes its checks`, () => {
  const {draft, check} = make(product); assert.deepEqual(check.errors, []); assert.deepEqual(check.warnings, []); assert.ok(check.checked > 150); assert.ok(check.cross.length >= 3 && check.cross.every(c => c.ok)); assert.ok(draft.sections.some(s => s.tier === 'free') && draft.sections.some(s => s.tier === 'pro'));
  assert.deepEqual(make(product).draft, draft, 'the same data gives the same report'); const text = words(draft); assert.doesNotMatch(text, /institutions? (?:are|were) (?:buying|selling)|smart money|NaN|undefined/i);
  for (const s of draft.sections) for (const b of s.blocks) if (['p', 'risks', 'scenarios', 'list'].includes(b.k)) assert.ok(['fact', 'analysis', 'scenario'].includes(b.label), s.id);
});
test('a changed number, an unsourced number, a forbidden promise or an old session stops publication', () => {
  const x = make('closing-note'), again = d => verify(d, {product: 'closing-note', date: x.date, facts: x.facts, now: x.now}), copy = () => structuredClone(x.draft); let d = copy(); d.summary[0].text = d.summary[0].text.replace('5,000', '5,100'); assert.match(again(d).errors[0], /5,100\.00 has no source/);
  d = copy(); d.summary[0].refs[0].s = '9.9%'; assert.equal(again(d).ok, false); d = copy(); d.summary[1].text += ' Stocks will rise.'; assert.match(again(d).errors.join(), /not allowed/); d = copy(); d.sections[1].blocks[0].text = 'You should buy now.'; d.sections[1].blocks[0].k = 'p'; d.sections[1].blocks[0].refs = []; assert.match(again(d).errors.join(), /not allowed/);
  const t = copy().sections[0].blocks[0]; d = copy(); d.sections[0].blocks[0].rows[0][1] = {x: '123.45'}; assert.match(again(d).errors.join(), /no source/); assert.ok(t);
  assert.match(verify(x.draft, {product: 'closing-note', date: '2026-12-29', facts: x.facts, now: x.now + 864e5}).errors.join(), /not available yet/); assert.match(make('morning-note', {es: '2026-12-29T01:00:00.000Z'}).check.errors.join(), /four hours old/);
  assert.match(make('closing-note', {previous: {session: '2026-12-28', headline: 'x'}}).check.errors.join(), /already covered/); assert.match(make('closing-note', {move: {'^GSPC': .6, SPY: 2.4}}).check.errors.join(), /cross-check/);
});
test('special reports need a written rule and appear once for each event', () => {
  const now = Date.parse('2026-12-28T21:25:00Z'), kinds = move => { const f = F.collect(snapshots({now, move}), now, {config}); return S.triggers(f, {fedDecision: '2026-12-09'}).map(t => t.kind); }; assert.deepEqual(kinds({}), []); assert.deepEqual(kinds({'^GSPC': -3.4, SPY: -3.4}), ['stocks']); assert.deepEqual(kinds({'^TNX': .24}), ['rates']);
  const r = make('closing-note', {move: {'^GSPC': -3.4, SPY: -3.4}}), t = S.triggers(r.facts, {fedDecision: '2026-12-09'})[0], d = compose({product: 'special-reports', date: r.date, facts: r.facts, signals: r.signals, trigger: t, now: r.now}); assert.match(d.headline.text, /^S&P 500 drops 3\.4%/); assert.deepEqual(verify(d, {product: 'special-reports', date: r.date, facts: r.facts, now: r.now}).errors, []);
  const f = F.collect(snapshots({session: '2026-12-10', now: Date.parse('2026-12-11T21:25:00Z')}), Date.parse('2026-12-11T21:25:00Z'), {config}); f.fed.effr.date = '2026-12-10'; assert.equal(S.triggers(f, {}).find(x => x.kind === 'fed').decision, '2026-12-09');
});

const run = (o, r, now) => Cli.run({out: fs.mkdtempSync(path.join(os.tmpdir(), 'ir-out-')), ...o}, {...r, now: Date.parse(now)});
test('the publisher writes each report once, keeps review editions apart and never replaces a failure', () => {
  const r = repo(), now = '2026-12-28T21:25:00Z', data = write(snapshots({now: Date.parse(now)})), first = run({data}, r, now); assert.deepEqual(first.done.map(d => d.id), ['closing-note/2026-12-28']); assert.equal(first.done[0].late, false); assert.deepEqual(run({data}, r, now).done, []);
  const file = path.join(r.root, 'research/closing-note/2026-12-28.html'), html = fs.readFileSync(file, 'utf8'); assert.match(html, /<h1>/); assert.ok(fs.existsSync(path.join(r.root, 'research.html')) && fs.existsSync(path.join(r.root, 'research/feed.xml')));
  // The 16:25 ET run already wrote today's 16:30 edition during its lead time.
  assert.match(fs.readFileSync(path.join(r.root, 'research/closing-note.html'), 'utf8'), /Next: <time datetime="2026-12-29T21:30:00.000Z"/);
  const q = repo({products: {'closing-note': {...config.products['closing-note'], mode: 'review'}}}); assert.deepEqual(run({data}, q, now).done, []); assert.equal(run({data, mode: 'review'}, q, now).done.length, 1);
  const bad = snapshots({now: Date.parse(now), move: {'^GSPC': .6, SPY: 2.4}}), z = repo(), failed = run({data: write(bad)}, z, now); assert.equal(failed.done.length, 0); assert.match(failed.failed[0].error, /cross-check/); assert.equal(fs.existsSync(path.join(z.root, 'research/closing-note/2026-12-28.html')), false);
  const late = run({data: write(snapshots({now: Date.parse('2026-12-28T23:40:00Z')}))}, repo(), '2026-12-28T23:40:00Z'); assert.equal(late.done[0].late, true);
});
test('a missing input stops the run with a status the owner can read', () => {
  const d = snapshots(); delete d.equities; const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ir-out-')), r = run({data: write(d), out}, repo(), '2026-12-28T21:25:00Z'); assert.equal(r.done.length, 0); assert.equal(r.failed[0].id, 'closing-note/2026-12-28'); assert.equal(JSON.parse(fs.readFileSync(path.join(out, 'status.json'))).ok, false);
});
test('corrections keep the earlier version, and a withdrawn report leaves search', () => {
  const r = repo(), now = '2026-12-28T21:25:00Z', id = 'closing-note/2026-12-28'; run({data: write(snapshots({now: Date.parse(now)}))}, r, now); const ctx = {...r, now: Date.parse('2026-12-29T15:00:00Z')}; assert.throws(() => Cli.change({id, note: 'short'}, ctx, 'correct'), /15 to 600/); assert.throws(() => Cli.change({id: '../x', note: 'A long enough note here.'}, ctx, 'correct'), /No such report/);
  assert.equal(Cli.change({id, note: 'The oil price in the first table used the wrong contract.'}, ctx, 'correct').edition, 2); const page = path.join(r.root, 'research/closing-note/2026-12-28.html'); let html = fs.readFileSync(page, 'utf8'); assert.match(html, /wrong contract/); assert.match(html, /Edition 2/); assert.ok(fs.existsSync(path.join(r.root, 'research/data/versions/closing-note/2026-12-28.v1.json')));
  Cli.change({id, note: 'Withdrawn while the source prices are checked again.'}, ctx, 'withdraw'); html = fs.readFileSync(page, 'utf8'); assert.match(html, /content="noindex/); assert.doesNotMatch(html, /Executive summary/); assert.doesNotMatch(fs.readFileSync(path.join(r.root, 'research/feed.xml'), 'utf8'), /closing-note\/2026-12-28/);
});
test('a later revision of a published close is added to the report', () => {
  const r = repo(), now = '2026-12-28T21:25:00Z'; run({data: write(snapshots({now: Date.parse(now)}))}, r, now); const next = snapshots({session: '2026-12-29', now: Date.parse('2026-12-29T21:25:00Z')}); next.markets.quotes['^GSPC'].history.at(-2)[1] = 4960; next.markets.quotes['^GSPC'].changePercent = Number(((5000 / 4960 - 1) * 100).toFixed(3)); next.markets.quotes.SPY.history.at(-2)[1] = 496; next.markets.quotes.SPY.changePercent = next.markets.quotes['^GSPC'].changePercent;
  const out = run({data: write(next)}, r, '2026-12-29T21:25:00Z'); assert.deepEqual(out.revised, ['closing-note/2026-12-28']); assert.match(fs.readFileSync(path.join(r.root, 'research/closing-note/2026-12-28.html'), 'utf8'), /now lists the S&amp;P 500 close for Dec 28 as 4,960\.00/);
});
test('the running record collects volume, forecasts and earnings dates before they are needed', () => {
  const now = Date.parse('2026-12-28T21:30:00Z'), f = F.collect(snapshots({now}), now, {config}), m = Cli.remember(null, f, S.all(f), {run: {at: 'x', done: [], failed: []}, closed: true}); assert.equal(m.volumes.length, 1); assert.equal(m.releases[0].title, 'CPI y/y'); assert.equal(m.earnings[0].symbol, 'SAA'); assert.equal(Cli.remember(m, f, S.all(f), {run: {}, closed: true}).volumes.length, 1);
  const g = F.collect({...snapshots({now}), memory: {volumes: Array.from({length: 12}, (_, i) => ({day: `2026-12-${String(i + 1).padStart(2, '0')}`, v: {SAA: 2e5}}))}}, now, {config}), u = S.liquidity(g).unusual; assert.equal(u[0].symbol, 'SAA'); assert.equal(Math.round(u[0].ratio), 5);
});
test('the newest copy of each input wins', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ir-g-')), put = (p, at) => { fs.mkdirSync(path.dirname(path.join(dir, p)), {recursive: true}); fs.writeFileSync(path.join(dir, p), JSON.stringify({generatedAt: at, p})); }; put('fresh/markets.json', '2026-12-28T10:00:00Z'); put('branches/terminal-data/markets.json', '2026-12-28T09:00:00Z'); put('fresh/desk.json', '2026-12-27T10:00:00Z'); put('branches/macro-data/desk.json', '2026-12-28T09:00:00Z');
  gather(path.join(dir, 'out'), path.join(dir, 'fresh'), path.join(dir, 'branches')); const got = n => JSON.parse(fs.readFileSync(path.join(dir, 'out', n + '.json'))).p; assert.equal(got('markets'), 'fresh/markets.json'); assert.equal(got('desk'), 'branches/macro-data/desk.json'); assert.equal(fs.existsSync(path.join(dir, 'out/cot.json')), false);
});
test('dashboard and My Note data carry their own times and only dated events', () => { const x = make('closing-note'), d = Live.dashboard(x.facts, x.signals, config, x.now), p = Live.personal(x.facts, x.signals, x.now); assert.ok(Date.parse(d.collectedAt) < x.now); assert.equal(d.sectors.length, 11); assert.ok(d.catalysts.every(e => /^\d{4}-/.test(e.day))); assert.ok(p.assets.SAA.beta > .5 && p.assets.SAA.er.date === '2026-12-30' && p.assets.SAA.f4 === 1); });
