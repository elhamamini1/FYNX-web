/* Ratings history recorder: rates the tracked list through the research service, appends only on change or weekly,
 * keeps history when a company fails, refuses to write a file that would lose entries, and fails if nothing rates. */
'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {main, assertAppendOnly, UNIVERSE} = require('./refresh-ratings.cjs');

const DAY = 86400000, T0 = Date.parse('2026-12-18T22:00:00Z');
function fin(cik, ageDays, now) {
  const annual = {}, periods = [];
  for (let i = 0; i < 5; i++) {
    const end = new Date(now - (ageDays + 365 * i) * DAY).toISOString().slice(0, 10), filed = new Date(now - (ageDays + 365 * i - 30) * DAY).toISOString().slice(0, 10);
    const start = new Date(now - (ageDays + 365 * i + 364) * DAY).toISOString().slice(0, 10), accession = `${String(cik).padStart(10, '0')}-2${i}-00000${i}`, g = 1 / 1.07 ** i;
    const f = (value, tag, instant) => ({value, start: instant ? null : start, end, filed, accession, tag, unit: 'USD'});
    annual[end] = {revenue: f(50e9 * g, 'Revenues'), income: f(8e9 * g, 'NetIncomeLoss'), eps: f(4 * g, 'EarningsPerShareDiluted'), operatingCash: f(11e9 * g, 'X'), capex: f(2e9 * g, 'Y'),
      cash: f(9e9, 'C', 1), assets: f(90e9, 'A', 1), equity: f(40e9, 'E', 1), longTermDebt: f(20e9, 'L', 1), currentDebt: f(2e9, 'D', 1)};
    periods.push(end);
  }
  return {version: 1, cik, name: 'Co ' + cik, periods, annual, fetchedAt: new Date(now).toISOString(), source: 'SEC EDGAR'};
}
function closes(now, start, drift) { const out = []; let p = start; for (let i = 520; i >= 1; i--) { const d = new Date(now - i * DAY); if (d.getUTCDay() % 6 === 0) continue; p *= 1 + drift + 0.006 * Math.sin(i); out.push({date: d.toISOString().slice(0, 10), close: p}); } return out; }
function service(now, {failing = new Set(), price = 1, dataAt = now} = {}) {
  const dir = UNIVERSE.map((s, i) => ({cik: 1000 + i, symbol: s.replace('-', '.'), name: s}));
  return {query: async q => {
    if (q.action === 'directory') return {companies: dir};
    if (q.action === 'financials') { const sym = dir.find(c => c.cik === q.cik).name; if (failing.has(sym)) throw new Error('SEC data is temporarily unavailable.'); return fin(q.cik, 80, dataAt); }
    if (q.action === 'history') return {bars: closes(dataAt, q.symbol === 'SPY' ? 500 : 100 * price, q.symbol === 'SPY' ? 0.0003 : 0.0005)};
    throw new Error('unexpected ' + q.action);
  }};
}
const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fynx-ratings-')), 'ratings.json');
const quiet = () => {};

test('first run records every company with a reason; an unchanged rerun adds nothing', async () => {
  const out = tmp();
  let r = await main({service: service(T0), now: T0, out, log: quiet});
  assert.equal(r.ok, UNIVERSE.length); assert.equal(r.appended, UNIVERSE.length);
  const a = JSON.parse(fs.readFileSync(out, 'utf8'));
  assert.equal(a.methodology, '1.0.0'); assert.deepEqual(a.universe, UNIVERSE);
  for (const s of UNIVERSE) { const h = a.ratings[s].history; assert.equal(h.length, 1); assert.deepEqual(h[0].changes, ['First rating on record.']); assert.ok(Number.isInteger(h[0].overall)); }
  // Two days later with the same filings and closes: nothing material changed.
  r = await main({service: service(T0 + 2 * DAY, {dataAt: T0}), now: T0 + 2 * DAY, out, log: quiet});
  assert.equal(r.appended, 0);
});

test('a weekly check appends, earlier entries stay byte-identical', async () => {
  const out = tmp();
  await main({service: service(T0), now: T0, out, log: quiet});
  const first = JSON.parse(fs.readFileSync(out, 'utf8'));
  await main({service: service(T0 + 8 * DAY, {price: 1.2}), now: T0 + 8 * DAY, out, log: quiet});
  const second = JSON.parse(fs.readFileSync(out, 'utf8'));
  for (const s of UNIVERSE) { assert.equal(second.ratings[s].history.length, 2); assert.deepEqual(second.ratings[s].history[0], first.ratings[s].history[0]); }
});

test('a failing company keeps its history and records the error', async () => {
  const out = tmp();
  await main({service: service(T0), now: T0, out, log: quiet});
  await main({service: service(T0 + 8 * DAY, {failing: new Set(['AAPL'])}), now: T0 + 8 * DAY, out, log: quiet});
  const d = JSON.parse(fs.readFileSync(out, 'utf8'));
  assert.equal(d.ratings.AAPL.history.length, 1); assert.match(d.ratings.AAPL.lastError, /temporarily unavailable/);
  assert.equal(d.ratings.MSFT.history.length, 2); assert.equal(d.ratings.MSFT.lastError, undefined);
});

test('nothing rated: the run fails and the file is untouched', async () => {
  const out = tmp();
  await main({service: service(T0), now: T0, out, log: quiet});
  const before = fs.readFileSync(out, 'utf8');
  await assert.rejects(main({service: service(T0 + 8 * DAY, {failing: new Set(UNIVERSE)}), now: T0 + 8 * DAY, out, log: quiet}), /No company could be rated/);
  assert.equal(fs.readFileSync(out, 'utf8'), before);
});

test('the append-only guard rejects edited or dropped entries', () => {
  const before = {ratings: {A: {history: [{date: '2026-01-01', overall: 60}, {date: '2026-02-01', overall: 62}]}}};
  assert.doesNotThrow(() => assertAppendOnly(before, {ratings: {A: {history: [...before.ratings.A.history, {date: '2026-03-01', overall: 40}]}}}));
  assert.throws(() => assertAppendOnly(before, {ratings: {A: {history: [before.ratings.A.history[0]]}}}), /would change or lose/);
  assert.throws(() => assertAppendOnly(before, {ratings: {A: {history: [{date: '2026-01-01', overall: 75}, before.ratings.A.history[1]]}}}), /would change or lose/);
  assert.throws(() => assertAppendOnly(before, {ratings: {}}), /would change or lose/);
});
