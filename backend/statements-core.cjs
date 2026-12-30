'use strict';
/* FYNX statements, filing search and private-round parsing. Pure functions, no network and no DOM (backend/research-data.cjs
 * does the fetching, backend/statements.test.cjs the checks).
 *
 * statements     SEC EDGAR XBRL company facts → income statement, balance sheet and cash flow, by fiscal year and by quarter.
 *                Companies report cash flow year-to-date and never file a separate fourth quarter, so a missing quarter is
 *                derived by subtracting two year-to-date figures that share the same start date AND the same XBRL tag.
 *                Derived cells are marked. A value that cannot be derived stays missing; it is never estimated.
 * fullText       EDGAR full-text search response → filings with a link to the exact document that matched.
 * formD          One Form D notice (a private securities offering) → amounts, investors, industry. The people named in the
 *                notice are deliberately not read. */
const DAY = 86400000;
const finite = v => typeof v === 'number' && Number.isFinite(v);
const isDay = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && Number.isFinite(Date.parse(s));
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

// [id, label, statement, unit, instant, XBRL tags in order of preference]
const ITEMS = [
  // Total revenue first: banks, landlords and utilities also tag the smaller part that comes from customer contracts.
  ['revenue', 'Revenue', 'is', 'USD', 0, ['RevenuesNetOfInterestExpense', 'Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueNet']],
  ['costOfRevenue', 'Cost of revenue', 'is', 'USD', 0, ['CostOfRevenue', 'CostOfGoodsAndServicesSold', 'CostOfGoodsSold']],
  ['grossProfit', 'Gross profit', 'is', 'USD', 0, ['GrossProfit']],
  ['rnd', 'Research and development', 'is', 'USD', 0, ['ResearchAndDevelopmentExpense', 'ResearchAndDevelopmentExpenseExcludingAcquiredInProcessCost']],
  ['sga', 'Selling, general and admin', 'is', 'USD', 0, ['SellingGeneralAndAdministrativeExpense']],
  ['operatingIncome', 'Operating income', 'is', 'USD', 0, ['OperatingIncomeLoss']],
  ['interestExpense', 'Interest expense', 'is', 'USD', 0, ['InterestExpense', 'InterestExpenseNonoperating', 'InterestExpenseDebt', 'InterestAndDebtExpense']],
  ['pretax', 'Income before tax', 'is', 'USD', 0, ['IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest', 'IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments', 'IncomeLossFromContinuingOperationsBeforeIncomeTaxes']],
  ['tax', 'Income tax', 'is', 'USD', 0, ['IncomeTaxExpenseBenefit']],
  ['netIncome', 'Net income', 'is', 'USD', 0, ['NetIncomeLoss', 'ProfitLoss']],
  ['eps', 'Diluted EPS', 'is', 'USD/shares', 0, ['EarningsPerShareDiluted', 'EarningsPerShareBasicAndDiluted']],
  ['shares', 'Diluted shares', 'is', 'shares', 0, ['WeightedAverageNumberOfDilutedSharesOutstanding', 'WeightedAverageNumberOfShareOutstandingBasicAndDiluted']],
  ['cash', 'Cash and equivalents', 'bs', 'USD', 1, ['CashAndCashEquivalentsAtCarryingValue', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents']],
  ['shortInvestments', 'Short-term investments', 'bs', 'USD', 1, ['MarketableSecuritiesCurrent', 'ShortTermInvestments', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent']],
  ['receivables', 'Receivables', 'bs', 'USD', 1, ['AccountsReceivableNetCurrent', 'ReceivablesNetCurrent']],
  ['inventory', 'Inventory', 'bs', 'USD', 1, ['InventoryNet']],
  ['currentAssets', 'Current assets', 'bs', 'USD', 1, ['AssetsCurrent']],
  ['ppe', 'Property, plant and equipment', 'bs', 'USD', 1, ['PropertyPlantAndEquipmentNet', 'PropertyPlantAndEquipmentAndFinanceLeaseRightOfUseAssetAfterAccumulatedDepreciationAndAmortization']],
  ['goodwill', 'Goodwill', 'bs', 'USD', 1, ['Goodwill']],
  ['assets', 'Total assets', 'bs', 'USD', 1, ['Assets']],
  ['payables', 'Accounts payable', 'bs', 'USD', 1, ['AccountsPayableCurrent', 'AccountsPayableAndAccruedLiabilitiesCurrent']],
  ['currentDebt', 'Debt due within a year', 'bs', 'USD', 1, ['DebtCurrent', 'LongTermDebtCurrent', 'LongTermDebtAndCapitalLeaseObligationsCurrent']],
  ['currentLiabilities', 'Current liabilities', 'bs', 'USD', 1, ['LiabilitiesCurrent']],
  ['longTermDebt', 'Long-term debt', 'bs', 'USD', 1, ['LongTermDebtNoncurrent', 'LongTermDebtAndCapitalLeaseObligations']],
  ['liabilities', 'Total liabilities', 'bs', 'USD', 1, ['Liabilities']],
  ['retainedEarnings', 'Retained earnings', 'bs', 'USD', 1, ['RetainedEarningsAccumulatedDeficit']],
  ['equity', 'Shareholders’ equity', 'bs', 'USD', 1, ['StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest']],
  ['operatingCash', 'Operating cash flow', 'cf', 'USD', 0, ['NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations']],
  ['depreciation', 'Depreciation and amortization', 'cf', 'USD', 0, ['DepreciationDepletionAndAmortization', 'DepreciationAmortizationAndAccretionNet', 'DepreciationAndAmortization', 'Depreciation']],
  ['sbc', 'Stock-based compensation', 'cf', 'USD', 0, ['ShareBasedCompensation']],
  ['capex', 'Capital expenditure', 'cf', 'USD', 0, ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets']],
  ['acquisitions', 'Acquisitions', 'cf', 'USD', 0, ['PaymentsToAcquireBusinessesNetOfCashAcquired']],
  ['dividends', 'Dividends paid', 'cf', 'USD', 0, ['PaymentsOfDividendsCommonStock', 'PaymentsOfDividends']],
  ['buybacks', 'Share buybacks', 'cf', 'USD', 0, ['PaymentsForRepurchaseOfCommonStock']]
].map(([id, label, statement, unit, instant, tags]) => ({id, label, statement, unit, instant: Boolean(instant), tags}));
const FORMS = new Set(['10-K', '10-K/A', '10-KT', '10-Q', '10-Q/A', '10-QT', '20-F', '20-F/A', '40-F']);
// Averages and per-share amounts do not add up across quarters, so they are never derived by subtraction.
const NOT_ADDITIVE = new Set(['shares', 'eps']);

/* One tag's facts: key → {v, filed, first, accn}. `filed` is the filing the value comes from (the latest one, so later
 * restatements win), `first` is when the period was first reported (what an investor could have known at the time). */
function factMap(rows, instant, now) {
  const out = new Map();
  for (const r of rows || []) {
    if (!FORMS.has(r.form) || !isDay(r.end) || !isDay(r.filed) || !finite(r.val) || !/^\d{10}-\d{2}-\d{6}$/.test(r.accn || '')) continue;
    if (Date.parse(r.end) > now || Date.parse(r.filed) > now + DAY || r.filed < r.end) continue;
    if (instant ? r.start != null : !isDay(r.start)) continue;
    const key = instant ? r.end : r.start + '|' + r.end, old = out.get(key);
    if (!old) out.set(key, {v: r.val, filed: r.filed, first: r.filed, accn: r.accn});
    else {
      if (r.filed < old.first) old.first = r.filed;
      if (r.filed + r.accn > old.filed + old.accn) Object.assign(old, {v: r.val, filed: r.filed, accn: r.accn});
    }
  }
  return out;
}
const isYear = n => n >= 330 && n <= 400, isQuarter = n => n >= 75 && n <= 105;

function quartersOf(facts, additive) {
  const out = new Map(), byStart = new Map();
  for (const [key, f] of facts) {
    const [start, end] = key.split('|'), n = days(start, end);
    if (isQuarter(n)) out.set(end, {...f});
    if (n <= 400) { if (!byStart.has(start)) byStart.set(start, []); byStart.get(start).push({end, n, f}); }
  }
  if (additive) for (const list of byStart.values()) {
    list.sort((a, b) => a.n - b.n);
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1], b = list[i];
      if (out.has(b.end) || !isQuarter(b.n - a.n)) continue;
      out.set(b.end, {v: b.f.v - a.f.v, filed: b.f.filed, first: b.f.first, accn: b.f.accn, derived: true});
    }
  }
  return out;
}

function statements(data, cik, now = Date.now(), {years = 11, quarters = 44} = {}) {
  const gaap = data?.facts?.['us-gaap'];
  if (Number(data?.cik) !== Number(cik) || typeof data.entityName !== 'string' || !gaap) throw Object.assign(Error('No US-GAAP statements are available for this company. Foreign filers that use IFRS are not covered.'), {status: 400});
  const annual = {}, quarterly = {};
  for (const it of ITEMS) {
    const A = annual[it.id] = new Map(), Q = quarterly[it.id] = new Map();
    for (const tag of it.tags) {
      const facts = factMap(gaap[tag]?.units?.[it.unit], it.instant, now); if (!facts.size) continue;
      if (it.instant) { for (const [end, f] of facts) { if (!A.has(end)) A.set(end, f); if (!Q.has(end)) Q.set(end, f); } continue; }
      for (const [key, f] of facts) { const [start, end] = key.split('|'); if (isYear(days(start, end)) && !A.has(end)) A.set(end, f); }
      for (const [end, f] of quartersOf(facts, !NOT_ADDITIVE.has(it.id))) if (!Q.has(end)) Q.set(end, f);
    }
  }
  const anchors = ['revenue', 'netIncome', 'operatingCash', 'eps'];
  const pick = (src, limit) => [...new Set(anchors.flatMap(id => [...src[id].keys()]))].sort().slice(-limit);
  const table = (src, ends) => {
    const cells = {};
    for (const it of ITEMS) {
      const row = ends.map(e => { const f = src[it.id].get(e); return f ? [f.v, f.filed, f.first, f.accn, f.derived ? 1 : 0] : null; });
      if (row.some(Boolean)) cells[it.id] = row;
    }
    return {ends, cells};
  };
  // Repayments of principal, not maturities of assets held as investments.
  // Never combine buckets reported on different dates or in different filings.
  const maturityTags = ['InNextTwelveMonths','InYearTwo','InYearThree','InYearFour','InYearFive','AfterYearFive'];
  const maturities = new Map();
  for (const [i, suffix] of maturityTags.entries()) {
    const facts = gaap['LongTermDebtMaturitiesRepaymentsOfPrincipal' + suffix]?.units?.USD;
    for (const x of Array.isArray(facts) ? facts : []) {
      if (!/^10-K(\/A)?$/.test(x.form) || !isDay(x.end) || !isDay(x.filed) || x.end > x.filed ||
          Date.parse(x.filed) > now || !finite(x.val) || x.val < 0 || !/^\d{10}-\d{2}-\d{6}$/.test(x.accn)) continue;
      const key = x.end + '/' + x.accn;
      const row = maturities.get(key) || {end:x.end, filed:x.filed, accession:x.accn, buckets:Array(6).fill(null)};
      row.buckets[i] = x.val;
      maturities.set(key, row);
    }
  }
  const cover = (data.facts.dei?.EntityCommonStockSharesOutstanding?.units?.shares || []).filter(r => finite(r.val) && r.val > 0 && isDay(r.end) && isDay(r.filed)).sort((a, b) => (a.filed + a.end).localeCompare(b.filed + b.end)).at(-1);
  const out = {version: 1, cik: Number(cik), name: data.entityName.slice(0, 160), items: ITEMS.map(({id, label, statement, unit}) => ({id, label, statement, unit})), annual: table(annual, pick(annual, years)), quarterly: table(quarterly, pick(quarterly, quarters)),
    maturities: [...maturities.values()].sort((a,b) => (a.end+a.filed).localeCompare(b.end+b.filed)).at(-1) || null,
    coverShares: cover ? {value: cover.val, asOf: cover.end, filed: cover.filed} : null, source: 'SEC EDGAR XBRL company facts', fetchedAt: new Date(now).toISOString()};
  if (!out.annual.ends.length && !out.quarterly.ends.length) throw Object.assign(Error('No US-GAAP statements are available for this company.'), {status: 400});
  return out;
}

/* ------------------------------------------- full-text search ------------------------------------------- */
const FORM_RE = /^[A-Z0-9][A-Z0-9 \-/]{0,14}$/;
function fullTextURL({q, forms, from, to, offset = 0, cik}) {
  const text = String(q || '').replace(/\s+/g, ' ').trim();
  if (text.length < 2 || text.length > 160) throw Object.assign(Error('Search for 2 to 160 characters.'), {status: 400});
  const list = String(forms || '').split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
  if (list.length > 12 || !list.every(f => FORM_RE.test(f))) throw Object.assign(Error('Choose valid form types.'), {status: 400});
  if ((from && !isDay(from)) || (to && !isDay(to))) throw Object.assign(Error('Choose valid dates.'), {status: 400});
  const u = new URL('https://efts.sec.gov/LATEST/search-index');
  u.searchParams.set('q', text);
  if (list.length) u.searchParams.set('forms', list.join(','));
  if (from || to) { u.searchParams.set('dateRange', 'custom'); u.searchParams.set('startdt', from || '2001-01-01'); u.searchParams.set('enddt', to || new Date().toISOString().slice(0, 10)); }
  if (/^\d{1,10}$/.test(String(cik || ''))) u.searchParams.set('ciks', String(cik).padStart(10, '0'));
  const n = Number(offset); if (Number.isInteger(n) && n > 0 && n <= 900) u.searchParams.set('from', String(n));
  return u.href;
}
// "Aqua Metals, Inc. (AQMS) (CIK 0001621832)" → name, tickers
function entity(text) {
  const m = /^(.*?)\s*(?:\(([^()]*)\)\s*)?\(CIK (\d{1,10})\)\s*$/.exec(String(text || ''));
  if (!m) return {name: String(text || '').slice(0, 160), tickers: [], cik: null};
  return {name: m[1].trim().slice(0, 160), tickers: (m[2] || '').split(/\s*,\s*/).filter(t => /^[A-Z][A-Z0-9.\-]{0,9}$/.test(t)), cik: Number(m[3])};
}
function fullText(data) {
  const total = data?.hits?.total; if (!Array.isArray(data?.hits?.hits) || !finite(total?.value)) throw Error('SEC full-text search returned an unexpected response.');
  const seen = new Set(), hits = [];
  for (const h of data.hits.hits) {
    const s = h._source || {}, m = /^(\d{10}-\d{2}-\d{6}):([\w.\-]+)$/.exec(h._id || ''); if (!m || !isDay(s.file_date) || seen.has(h._id)) continue;
    seen.add(h._id);
    const who = (s.display_names || []).map(entity), first = who.find(x => x.tickers.length) || who[0] || {name: '', tickers: [], cik: null}, cik = first.cik || Number(s.ciks?.[0]);
    if (!cik) continue;
    hits.push({name: first.name, tickers: first.tickers, cik, parties: who.length > 1 ? who.slice(0, 4).map(x => x.name) : undefined, form: String(s.form || '').slice(0, 20), doc: String(s.file_type || '').slice(0, 20), date: s.file_date, period: isDay(s.period_ending) ? s.period_ending : null,
      items: Array.isArray(s.items) ? s.items.filter(x => /^\d\.\d{2}$/.test(x)) : [], sic: /^\d{4}$/.test(s.sics?.[0] || '') ? s.sics[0] : null, accession: m[1], url: `https://www.sec.gov/Archives/edgar/data/${cik}/${m[1].replace(/-/g, '')}/${m[2]}`});
  }
  const bucket = k => (data.aggregations?.[k]?.buckets || []).slice(0, 12).map(b => [String(b.key), b.doc_count]);
  return {total: total.value, capped: total.relation === 'gte', hits, forms: bucket('form_filter'), companies: bucket('entity_filter').map(([k, n]) => [entity(k), n])};
}

/* ----------------------------------------------- Form D ----------------------------------------------- */
const unescapeXml = s => s.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/gi, (m, e) => ({amp: '&', lt: '<', gt: '>', quot: '"', apos: "'"})[e.toLowerCase()] ?? (e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : m));
const tag = (xml, name) => { const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`).exec(xml); return m ? unescapeXml(m[1]).trim() : null; };
const block = (xml, name) => { const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`).exec(xml); return m ? m[1] : ''; };
const dollars = t => t !== null && /^\d{1,15}(\.\d+)?$/.test(t) ? Number(t) : null; // "Indefinite" → null
function formD(xml) {
  const type = tag(xml, 'submissionType'), issuer = block(xml, 'primaryIssuer'), offer = block(xml, 'offeringData');
  if (!/^D(\/A)?$/.test(type || '') || !issuer || !offer) return null;
  const cik = Number(tag(issuer, 'cik')), name = tag(issuer, 'entityName'); if (!cik || !name) return null;
  const amounts = block(offer, 'offeringSalesAmounts'), kinds = block(offer, 'typesOfSecuritiesOffered'), group = block(offer, 'industryGroup'), sale = tag(block(offer, 'dateOfFirstSale'), 'value'), yr = tag(block(issuer, 'yearOfInc'), 'value');
  const yes = n => tag(kinds, n) === 'true', fund = tag(group, 'industryGroupType') === 'Pooled Investment Fund' || yes('isPooledInvestmentFundType');
  const investors = tag(block(offer, 'investors'), 'totalNumberAlreadyInvested');
  return {cik, name: name.slice(0, 160), amendment: type === 'D/A', state: tag(block(issuer, 'issuerAddress'), 'stateOrCountry'), entity: tag(issuer, 'entityType'), founded: /^\d{4}$/.test(yr || '') ? Number(yr) : null,
    industry: tag(group, 'industryGroupType'), fund, fundType: fund ? tag(block(group, 'investmentFundInfo'), 'investmentFundType') : null, revenue: tag(block(offer, 'issuerSize'), 'revenueRange'),
    security: [yes('isEquityType') && 'Equity', yes('isDebtType') && 'Debt', yes('isOptionToAcquireType') && 'Warrants or options', yes('isSecurityToBeAcquiredType') && 'Convertible', fund && 'Fund interests'].filter(Boolean),
    offered: dollars(tag(amounts, 'totalOfferingAmount')), indefinite: /^indefinite$/i.test(tag(amounts, 'totalOfferingAmount') || ''), sold: dollars(tag(amounts, 'totalAmountSold')), investors: /^\d{1,7}$/.test(investors || '') ? Number(investors) : null, minimum: dollars(tag(offer, 'minimumInvestmentAccepted')),
    merger: tag(block(offer, 'businessCombinationTransaction'), 'isBusinessCombinationTransaction') === 'true', firstSale: isDay(sale) ? sale : null};
}
const formDURL = (cik, accession) => `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${accession.replace(/-/g, '')}/primary_doc.xml`;

module.exports = {ITEMS, statements, quartersOf, factMap, fullTextURL, fullText, entity, formD, formDURL};
