'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict');
const S = require('./statements-core.cjs'), {createResearchService} = require('./research-data.cjs'), {parseActions} = require('../fn/market.js');
const NOW = Date.parse('2026-12-26T00:00:00Z');
const accn = n => '0000000001-26-' + String(n).padStart(6, '0');
const dur = (start, end, val, filed, form = '10-Q', n = 1) => ({start, end, val, filed, form, accn: accn(n)});
const at = (end, val, filed, form = '10-Q', n = 1) => ({end, val, filed, form, accn: accn(n)});
const company = gaap => ({cik: 1, entityName: 'Example Corp', facts: {'us-gaap': Object.fromEntries(Object.entries(gaap).map(([k, rows]) => [k, {units: {[/PerShare/.test(k) ? 'USD/shares' : /NumberOf/.test(k) ? 'shares' : 'USD']: rows}}]))}});
const cell = (t, id, end) => t.cells[id]?.[t.ends.indexOf(end)];

test('fourth quarter and year-to-date cash flow are derived from the same start date, and marked', () => {
  const d = company({
    Revenues: [dur('2025-01-01', '2025-03-31', 100, '2025-05-01'), dur('2025-04-01', '2025-06-30', 110, '2025-08-01'), dur('2025-01-01', '2025-06-30', 210, '2025-08-01'), dur('2025-07-01', '2025-09-30', 120, '2025-11-01'), dur('2025-01-01', '2025-09-30', 330, '2025-11-01'), dur('2025-01-01', '2025-12-31', 470, '2026-02-15', '10-K')],
    NetCashProvidedByUsedInOperatingActivities: [dur('2025-01-01', '2025-03-31', 10, '2025-05-01'), dur('2025-01-01', '2025-06-30', 25, '2025-08-01'), dur('2025-01-01', '2025-09-30', 45, '2025-11-01'), dur('2025-01-01', '2025-12-31', 70, '2026-02-15', '10-K')],
    EarningsPerShareDiluted: [dur('2025-01-01', '2025-09-30', 3, '2025-11-01'), dur('2025-01-01', '2025-12-31', 4.2, '2026-02-15', '10-K')],
    Assets: [at('2025-12-31', 900, '2026-02-15', '10-K')]
  });
  const r = S.statements(d, 1, NOW), q = r.quarterly;
  assert.deepEqual(q.ends, ['2025-03-31', '2025-06-30', '2025-09-30', '2025-12-31']);
  assert.deepEqual(q.cells.revenue.map(c => c[0]), [100, 110, 120, 140]);
  assert.deepEqual(q.cells.revenue.map(c => c[4]), [0, 0, 0, 1], 'only the fourth quarter is derived');
  assert.deepEqual(q.cells.operatingCash.map(c => c[0]), [10, 15, 20, 25]);
  assert.equal(cell(q, 'operatingCash', '2025-12-31')[2], '2026-02-15', 'a derived quarter is only known when the 10-K is filed');
  assert.equal(q.cells.eps, undefined, 'per-share figures are never derived by subtraction');
  assert.deepEqual(r.annual.ends, ['2025-12-31']);
  assert.equal(cell(r.annual, 'eps', '2025-12-31')[0], 4.2);
  assert.equal(cell(r.annual, 'assets', '2025-12-31')[0], 900);
});

test('two different XBRL tags are never subtracted from each other; the preferred tag wins per period', () => {
  const d = company({
    RevenueFromContractWithCustomerExcludingAssessedTax: [dur('2025-01-01', '2025-09-30', 330, '2025-11-01')],
    Revenues: [dur('2025-01-01', '2025-12-31', 999, '2026-02-15', '10-K')], NetIncomeLoss: [dur('2025-10-01', '2025-12-31', 5, '2026-02-15', '10-K')]
  });
  const r = S.statements(d, 1, NOW);
  assert.equal(r.quarterly.cells.revenue, undefined);
  assert.equal(cell(r.annual, 'revenue', '2025-12-31')[0], 999);
});

test('a restatement replaces the value but keeps the date the period was first reported; bad rows are ignored', () => {
  const d = company({NetIncomeLoss: [dur('2024-01-01', '2024-12-31', 50, '2025-02-10', '10-K', 1), dur('2024-01-01', '2024-12-31', 47, '2026-02-10', '10-K', 2), dur('2024-01-01', '2024-12-31', 1, '2024-06-01', '10-K', 3), dur('2024-01-01', '2024-12-31', 2, '2026-03-01', '8-K', 4)]});
  assert.deepEqual(cell(S.statements(d, 1, NOW).annual, 'netIncome', '2024-12-31'), [47, '2026-02-10', '2025-02-10', accn(2), 0]);
  assert.throws(() => S.statements({cik: 1, entityName: 'X', facts: {'ifrs-full': {}}}, 1, NOW), /IFRS/);
  assert.throws(() => S.statements(d, 2, NOW));
});

test('52/53-week fiscal quarters are recognised', () => {
  const d = company({Revenues: [dur('2025-09-28', '2025-12-27', 124, '2026-01-30'), dur('2025-12-28', '2026-03-28', 95, '2026-05-01'), dur('2025-09-28', '2026-03-28', 219, '2026-05-01')]});
  assert.deepEqual(S.statements(d, 1, NOW).quarterly.cells.revenue.map(c => c[0]), [124, 95]);
});

test('full-text search: request is validated and built, response links to the matching document', () => {
  const u = new URL(S.fullTextURL({q: ' "definitive   merger agreement" ', forms: '8-k', from: '2026-12-15', to: '2026-12-23', offset: '100'}));
  assert.equal(u.hostname, 'efts.sec.gov'); assert.equal(u.searchParams.get('q'), '"definitive merger agreement"'); assert.equal(u.searchParams.get('forms'), '8-K');
  assert.equal(u.searchParams.get('startdt'), '2026-12-15'); assert.equal(u.searchParams.get('from'), '100');
  for (const bad of [{q: 'x'}, {q: 'tariff', forms: '8-K;rm'}, {q: 'tariff', from: '2026-13-40'}, {q: 'a'.repeat(161)}]) assert.throws(() => S.fullTextURL(bad), e => e.status === 400);
  // Shape recorded from efts.sec.gov on 2026-12-26.
  const r = S.fullText({hits: {total: {value: 14, relation: 'eq'}, hits: [{_id: '0001437749-26-040093:aqms20261216_8k.htm', _source: {ciks: ['0001621832'], period_ending: '2026-12-16', display_names: ['Aqua Metals, Inc.  (AQMS)  (CIK 0001621832)'], root_forms: ['8-K'], file_date: '2026-12-17', sics: ['3341'], form: '8-K', adsh: '0001437749-26-040093', file_type: '8-K', items: ['1.01', '2.03', '9.01']}}, {_id: 'javascript:alert(1)', _source: {file_date: '2026-12-17'}}]},
    aggregations: {form_filter: {buckets: [{key: '8-K', doc_count: 14}]}, entity_filter: {buckets: [{key: 'Aqua Metals, Inc. (AQMS) (CIK 0001621832)', doc_count: 2}]}}});
  assert.equal(r.hits.length, 1, 'a malformed id is dropped');
  assert.deepEqual([r.total, r.hits[0].name, r.hits[0].tickers, r.hits[0].items], [14, 'Aqua Metals, Inc.', ['AQMS'], ['1.01', '2.03', '9.01']]);
  assert.equal(r.hits[0].url, 'https://www.sec.gov/Archives/edgar/data/1621832/000143774926040093/aqms20261216_8k.htm');
  assert.deepEqual(S.entity('CHERRY HILL MORTGAGE INVESTMENT CORP (CHMI, CHMI-PA) (CIK 0001571776)').tickers, ['CHMI', 'CHMI-PA']);
  assert.deepEqual(S.entity('Private Holdings (Delaware) (CIK 0000000009)').tickers, [], 'words in brackets are not tickers');
});

// Structure recorded from a live notice on 2026-12-26; names and figures replaced.
const FORM_D = ({offered = '350000', kind = 'Other Technology', extra = ''} = {}) => `<?xml version="1.0"?><edgarSubmission><submissionType>D</submissionType><primaryIssuer><cik>0002057524</cik><entityName>Example &amp; Sons, Inc.</entityName><issuerAddress><street1>1 Main St</street1><stateOrCountry>OR</stateOrCountry></issuerAddress><entityType>Corporation</entityType><yearOfInc><withinFiveYears>true</withinFiveYears><value>2024</value></yearOfInc></primaryIssuer>
<relatedPersonsList><relatedPersonInfo><relatedPersonName><firstName>Private</firstName><lastName>Person</lastName></relatedPersonName></relatedPersonInfo></relatedPersonsList>
<offeringData><industryGroup><industryGroupType>${kind}</industryGroupType>${extra}</industryGroup><issuerSize><revenueRange>Decline to Disclose</revenueRange></issuerSize><typeOfFiling><dateOfFirstSale><value>2026-12-17</value></dateOfFirstSale></typeOfFiling><typesOfSecuritiesOffered><isDebtType>true</isDebtType><isSecurityToBeAcquiredType>true</isSecurityToBeAcquiredType></typesOfSecuritiesOffered><businessCombinationTransaction><isBusinessCombinationTransaction>false</isBusinessCombinationTransaction></businessCombinationTransaction><minimumInvestmentAccepted>0</minimumInvestmentAccepted>
<offeringSalesAmounts><totalOfferingAmount>${offered}</totalOfferingAmount><totalAmountSold>200000</totalAmountSold></offeringSalesAmounts><investors><totalNumberAlreadyInvested>3</totalNumberAlreadyInvested></investors></offeringData></edgarSubmission>`;
test('Form D: amounts, investors and security types are read; people are not', () => {
  const r = S.formD(FORM_D());
  assert.deepEqual([r.name, r.cik, r.state, r.founded, r.offered, r.sold, r.investors, r.firstSale, r.fund], ['Example & Sons, Inc.', 2057524, 'OR', 2024, 350000, 200000, 3, '2026-12-17', false]);
  assert.deepEqual(r.security, ['Debt', 'Convertible']);
  assert.ok(!/Person/.test(JSON.stringify(r)), 'related persons are never returned');
  const f = S.formD(FORM_D({offered: 'Indefinite', kind: 'Pooled Investment Fund', extra: '<investmentFundInfo><investmentFundType>Venture Capital Fund</investmentFundType></investmentFundInfo>'}));
  assert.deepEqual([f.offered, f.indefinite, f.fund, f.fundType], [null, true, true, 'Venture Capital Fund']);
  assert.equal(S.formD('<html>Not found</html>'), null);
});

test('service: new actions call SEC with a declared agent, validate input and never pass through a bad id', async () => {
  const calls = [], reply = t => ({ok: true, status: 200, headers: {get: () => null}, text: async () => t});
  const service = createResearchService({now: () => NOW, fetcher: async (url, o) => { calls.push([url, o.headers['User-Agent']]); return reply(/primary_doc/.test(url) ? FORM_D() : /efts/.test(url) ? '{"hits":{"total":{"value":0,"relation":"eq"},"hits":[]}}' : JSON.stringify(company({NetIncomeLoss: [dur('2024-01-01', '2024-12-31', 50, '2025-02-10', '10-K')]}))); }});
  assert.equal((await service.query({action: 'statements', cik: '1'})).annual.ends[0], '2024-12-31');
  assert.equal((await service.query({action: 'fulltext', q: 'tariff exposure'})).total, 0);
  assert.equal((await service.query({action: 'formd', cik: '2057524', accession: '0002057524-26-000004'})).round.sold, 200000);
  assert.ok(calls.every(c => /FYNX/.test(c[1])));
  assert.equal(calls.at(-1)[0], 'https://www.sec.gov/Archives/edgar/data/2057524/000205752426000004/primary_doc.xml');
  for (const bad of [{action: 'statements', cik: '1;2'}, {action: 'formd', cik: '1', accession: '../../x'}, {action: 'fulltext', q: ''}]) await assert.rejects(service.query(bad), e => e.status === 400);
  assert.equal(calls.length, 3);
});

test('market actions: closes are not dividend-adjusted, dividends and splits are merged once', () => {
  const base = {meta: {symbol: 'KO', currency: 'USD', gmtoffset: -18000, regularMarketPrice: 94.07, regularMarketTime: 1798135202}};
  const week = {chart: {result: [{...base, timestamp: [1797829200, 1798135202], events: {dividends: {1796101200: {amount: 0.53, date: 1796135400}}}, indicators: {quote: [{close: [93.5, 94.07]}], adjclose: [{adjclose: [90, 94.07]}]}}]}};
  const all = {chart: {result: [{...base, timestamp: [], events: {dividends: {1788235200: {amount: 0.53, date: 1789479000}, 1796101200: {amount: 0.53, date: 1796135400}}, splits: {1344864600: {date: 1344864600, numerator: 2, denominator: 1}}}, indicators: {}}]}};
  const r = parseActions('KO', week, all);
  assert.deepEqual(r.closes, [93.5, 94.07]); assert.deepEqual(r.dividends, [{date: '2026-09-15', amount: 0.53}, {date: '2026-12-01', amount: 0.53}]);
  assert.deepEqual(r.splits, [{date: '2012-08-13', ratio: 2}]);
  assert.throws(() => parseActions('X', {chart: {result: []}}, all), e => e.status === 404);
});

test('debt maturities stay within a single dated annual filing, ignoring future disclosures and missing buckets', () => {
  const data = company({
    Revenues: [dur('2025-01-01', '2025-12-31', 460, '2026-02-15', '10-K')],
    LongTermDebtMaturitiesRepaymentsOfPrincipalInNextTwelveMonths: [
      at('2025-12-31', 30, '2026-02-15', '10-K'), at('2026-12-31', 99, '2027-02-15', '10-K', 3)
    ],
    LongTermDebtMaturitiesRepaymentsOfPrincipalInYearTwo: [at('2024-12-31', 58, '2025-02-10', '10-K', 2)],
    LongTermDebtMaturitiesRepaymentsOfPrincipalInYearThree: [at('2025-12-31', 0, '2026-02-15', '10-K')],
    LongTermDebtMaturitiesRepaymentsOfPrincipalAfterYearFive: [at('2025-12-31', 250, '2026-02-15', '10-K')]
  });
  const m = S.statements(data, 1, NOW).maturities;
  assert.deepEqual(m, {accession:accn(1),end:'2025-12-31',filed:'2026-02-15',buckets:[30,null,0,null,null,250]});
});
