'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), R = require('./refresh-private-markets.cjs');
const NOW = Date.parse('2026-12-26T06:20:00Z'), acc = n => `0000000001-26-${String(n).padStart(6, '0')}`;
const xml = (cik, sold, type = 'D') => `<edgarSubmission><submissionType>${type}</submissionType><primaryIssuer><cik>${cik}</cik><entityName>Co ${cik}</entityName></primaryIssuer><relatedPersonsList><relatedPersonInfo><firstName>Secret</firstName></relatedPersonInfo></relatedPersonsList><offeringData><industryGroup><industryGroupType>Biotechnology</industryGroupType></industryGroup><offeringSalesAmounts><totalOfferingAmount>9000000</totalOfferingAmount><totalAmountSold>${sold}</totalAmountSold></offeringSalesAmounts></offeringData></edgarSubmission>`;
const index = {days: {'2026-12-23': [[1, 'A', 'D', 'x', acc(1)], [2, 'B', 'D/A', 'x', acc(2)], [3, 'C', '4', 'x', acc(3)]], '2026-12-22': [[4, 'D', 'D', 'x', acc(4)]]}};
test('reads only new first notices, keeps earlier ones for 30 days, never stores people', async () => {
  const seen = [], read = async u => { seen.push(u); return xml(u.includes('/1/') ? 1 : 4, 5e6); }, a = await R.rounds(index, null, NOW, read, 0); assert.equal(seen.length, 2); assert.equal(a.rounds.length, 2); assert.ok(!/Secret/.test(JSON.stringify(a))); assert.equal(a.from, '2026-12-22');
  const o = Object.fromEntries(a.fields.map((k, i) => [k, a.rounds[0][i]])); assert.deepEqual([o.cik, o.filed, o.industry, o.sold, o.offered], [1, '2026-12-23', 'Biotechnology', 5e6, 9e6]);
  const old = [...a.rounds, a.rounds[0].map((v, i) => i === 1 ? acc(9) : i === 2 ? '2026-10-01' : v)], b = await R.rounds(index, {...a, rounds: old}, NOW, async () => { throw Error('should not read'); }, 0); assert.equal(b.rounds.length, 2, 'nothing re-read, expired row dropped');
});
test('stops when SEC refuses, and never publishes an empty file', async () => { let n = 0; await assert.rejects(R.rounds(index, null, NOW, async () => { n++; throw Object.assign(Error('no'), {status: 429}); }, 0), /No Form D/); assert.equal(n, 1); });
// Rows recorded from api.nasdaq.com on 2026-12-26.
const cal = {data: {priced: {rows: [{dealID: '1-1', proposedTickerSymbol: 'LIS', companyName: 'LIS Technologies Inc', proposedExchange: 'NASDAQ Capital', proposedSharePrice: '6.00', pricedDate: '12/16/2026', dollarValueOfSharesOffered: '$18,600,000'}]}, upcoming: {upcomingTable: {rows: null}}, filed: {rows: [{dealID: '1-1', proposedTickerSymbol: 'LIS', companyName: 'LIS Technologies Inc', filedDate: '12/01/2026', dollarValueOfSharesOffered: ''}, {dealID: '2-2', proposedTickerSymbol: null, companyName: 'Neksai Inc.', filedDate: '12/18/2026', dollarValueOfSharesOffered: ''}]}}};
test('IPO calendar: amounts, dates, null tables, and a priced deal leaves the filed list', async () => {
  const d = await R.ipos(NOW, async () => JSON.stringify(cal)); assert.deepEqual([d.priced[0].amount, d.priced[0].date, d.priced[0].price], [18600000, '2026-12-16', '6.00']); assert.deepEqual(d.filed.map(x => [x.name, x.symbol, x.amount]), [['Neksai Inc.', null, null]]); assert.deepEqual(d.upcoming, []); assert.equal(d.from, '2026-10-01');
  await assert.rejects(R.ipos(NOW, async () => '{"data":null}'), /unavailable/);
});
test('co-issuers share the same accession, across fresh reads and previously duplicated snapshots', async () => {
  const multi = {days: {'2026-12-23': [[1, 'A', 'D', '', acc(1)], [2, 'B', 'D', '', acc(1)], [1, 'A', 'D', '', acc(2)]]}};
  let reads = 0;
  const first = await R.rounds(multi, null, NOW, async () => { reads++; return xml(1, 1000); }, 0);
  assert.equal(reads, 2);
  assert.equal(first.rounds.length, 2, 'different same-day notices survive');
  const prev = {...first, rounds: [...first.rounds, first.rounds[0]]};
  const next = await R.rounds(multi, prev, NOW, async () => { throw Error('Already read'); }, 0);
  assert.deepEqual(next.rounds, first.rounds);
  assert.equal(next.stale, false);
  const partial = await R.rounds(index, prev, NOW, async () => { throw Object.assign(Error('unavailable'), {status: 429}); }, 0);
  assert.equal(partial.stale, true, 'last known data is flagged if SEC refused the pending request');
  assert.deepEqual(partial.rounds, first.rounds);
});
