#!/usr/bin/env node
'use strict';
/* Data for Stock Ideas, Fair Value, Dividends, Big Investors, IPO Watch and Market Valuation → the investing-data branch.
 *
 *   quality.json    six years of annual figures per company       SEC EDGAR XBRL frames
 *   dividends.json  yearly dividends per share                    SEC EDGAR XBRL frames
 *   investors.json  what well-known funds held and changed        SEC Form 13F-HR
 *   ipos.json       companies registering shares for the first time   SEC EDGAR index and company records
 *   gauges.json     market-wide valuation and liquidity           Federal Reserve (FRED), Yahoo Finance index history
 *
 * No key is needed. SEC asks for a declared User-Agent and at most 10 requests a second; this sends about 5.
 * Each file is made on its own. If a source fails, the last good copy of that file is published again with its old date.
 * Usage: node scripts/refresh-investing.cjs <output-dir> [previous-dir] [file ...] */
const fs = require('node:fs/promises'), path = require('node:path');
const AGENT = 'FYNX Finance World Research (+https://www.fynxfinanceworld.com/contact)';
const wait = ms => new Promise(r => setTimeout(r, ms)), finite = v => typeof v === 'number' && Number.isFinite(v);
const iso = t => new Date(t).toISOString().slice(0, 10), DAY = 86400000;

function client({request = fetch, sleep = wait, pause = 190} = {}) {
  return async function get(url, {type = 'json', ok404 = false, tries = 3, headers = {}} = {}) {
    let problem;
    for (let n = 0; n < tries; n++) {
      await sleep(n ? 4000 * n : pause);
      try {
        const r = await request(url, {headers: {'User-Agent': AGENT, ...headers}, signal: AbortSignal.timeout(120000)});
        if (r.status === 404 && ok404) return null;
        if (!r.ok) throw Object.assign(Error(`${new URL(url).hostname} HTTP ${r.status}`), {status: r.status});
        return type === 'json' ? await r.json() : await r.text();
      } catch (e) { problem = e; if (e.status === 404 || e.status === 403) break; }
    }
    throw problem;
  };
}

/* ---------------------------------------------------------------- annual figures */
const YEARS = 6;
// One tag is used for a company in every year, so a change of tag never looks like growth.
const FLOWS = {
  revenue: ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'SalesRevenueNet', 'RevenuesNetOfInterestExpense'],
  netIncome: ['NetIncomeLoss', 'ProfitLoss', 'NetIncomeLossAvailableToCommonStockholdersBasic'], operating: ['OperatingIncomeLoss'], gross: ['GrossProfit'],
  cashFlow: ['NetCashProvidedByUsedInOperatingActivities'], capex: ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets'],
  dividends: ['PaymentsOfDividendsCommonStock', 'PaymentsOfDividends', 'PaymentsOfOrdinaryDividends', 'DividendsCommonStockCash', 'DividendsCommonStock', 'DividendsCash'], buybacks: ['PaymentsForRepurchaseOfCommonStock']
};
const STOCKS = {
  assets: ['Assets'], current: ['AssetsCurrent'], currentDebts: ['LiabilitiesCurrent'], liabilities: ['Liabilities'], equity: ['StockholdersEquity'],
  retained: ['RetainedEarningsAccumulatedDeficit'], debt: ['LongTermDebtNoncurrent', 'LongTermDebtAndCapitalLeaseObligations', 'LongTermDebt', 'LongTermNotesPayable', 'ConvertibleLongTermNotesPayable', 'SeniorLongTermNotes', 'SeniorNotes'], debtNow: ['DebtCurrent', 'LongTermDebtCurrent', 'LongTermDebtAndCapitalLeaseObligationsCurrent', 'ShortTermBorrowings'], cash: ['CashAndCashEquivalentsAtCarryingValue'], plant: ['PropertyPlantAndEquipmentNet']
};
const LONG = new Set(['revenue', 'netIncome', 'cashFlow', 'capex']); // kept for six years
const THREE = new Set(['operating', 'gross', 'assets', 'current', 'currentDebts', 'debt', 'equity']); // this year and last
const values = payload => new Map((payload?.data || []).filter(r => Number.isInteger(r.cik) && finite(r.val)).map(r => [r.cik, r.val]));
const symbolOf = t => { const s = String(t.ticker || '').toUpperCase(); return /^[A-Z][A-Z.\-]{0,9}$/.test(s) ? s.replace('-', '.') : null; };
// A company that moved its legal home gets a new SEC number, and its older reports stay under the old one.
const PREDECESSOR = {XOM: 34088};
const LAG = 3; // newest annual report may carry the current calendar year, last year or the one before

/* The SEC files a fiscal year under the calendar year that holds most of it. Each company starts from its own newest one.
 * flows: {key: [tag → [year → Map]]}, newest year first. balances: {key: [tag → {quarter: [year → Map]}]}. Published in thousands. */
function combineQuality(tickers, flows, balances, shares, year) {
  const companies = {}, k = v => finite(v) ? Math.round(v / 1000) : null;
  for (const t of Object.values(tickers || {})) {
    const symbol = symbolOf(t); if (!symbol || companies[symbol]) continue; let cik = Number(t.cik_str);
    const newest = id => { for (let i = 0; i < LAG; i++) if (['netIncome', 'revenue'].some(key => flows[key].some(years => years[i]?.has(id)))) return i; return -1; };
    let at = newest(cik); if (PREDECESSOR[symbol] && newest(PREDECESSOR[symbol]) >= 0 && at < 0) { cik = PREDECESSOR[symbol]; at = newest(cik); } if (at < 0) continue;
    const row = {cik: Number(t.cik_str), year: year - at};
    for (const [key, tags] of Object.entries(flows)) {
      const n = LONG.has(key) ? YEARS : THREE.has(key) ? 2 : 1; let use = tags.filter(years => years[at]?.has(cik)); if (!use.length) continue;
      // "Revenues" is the whole; "revenue from contracts" can be a small part of it at banks and insurers.
      if (key === 'revenue') use = use.sort((a, b) => b[at].get(cik) - a[at].get(cik));
      const list = use[0].slice(at, at + n).map(m => k(m.get(cik))); while (list.length && list.at(-1) === null) list.pop(); if (list.length) row[key] = list;
    }
    // Balance sheet: the year-end one for a finished calendar year, otherwise the newest quarter on file. Compared with the same quarter a year before.
    const asked = at === 0 ? ['Q3', 'Q2'] : ['Q4', 'Q3', 'Q2'], q = asked.find(x => balances.assets.some(tag => tag[x][at]?.has(cik)));
    if (q) for (const [key, tags] of Object.entries(balances)) { const use = tags.find(tag => tag[q][at]?.has(cik)); if (!use) continue; const list = use[q].slice(at, at + (THREE.has(key) ? 2 : 1)).map(m => k(m.get(cik))); while (list.length && list.at(-1) === null) list.pop(); if (list.length) row[key] = list; }
    // A share count under 100,000 at a large company was filed in millions.
    const count = shares.slice(at, at + 2).map(m => m.get(cik)).map(v => !finite(v) || v <= 0 ? null : Math.round((v < 1e5 && (row.revenue?.[0] || 0) > 1e6 ? v * 1e6 : v) / 1000)); if (count[0]) row.shares = count[1] ? count : [count[0]];
    // A profit filed in the wrong unit is left out; same rule as assets/js/desk/screener-core.js.
    const ni = row.netIncome?.[0]; if (Math.abs(ni) > 1e7 && Math.abs(ni) > 5 * Math.max(row.revenue?.[0] || 0, Math.abs(row.equity?.[0] || 0))) delete row.netIncome;
    if (row.revenue || row.netIncome || row.equity) companies[symbol] = row;
  }
  return companies;
}
async function quality({get, now}) {
  const year = new Date(now).getUTCFullYear(), base = 'https://data.sec.gov/api/xbrl/frames/us-gaap/';
  const load = async (tag, unit, period) => values(await get(`${base}${tag}/${unit}/${period}.json`, {ok404: true}));
  const tickers = await get('https://www.sec.gov/files/company_tickers.json'), flows = {}, balances = {}, shares = [];
  for (const [key, tags] of Object.entries(FLOWS)) { flows[key] = []; const n = LAG - 1 + (LONG.has(key) ? YEARS : THREE.has(key) ? 2 : 1); for (const tag of tags) { const years = []; for (let i = 0; i < n; i++) years.push(await load(tag, 'USD', `CY${year - i}`)); flows[key].push(years); } }
  for (const [key, tags] of Object.entries(STOCKS)) { balances[key] = []; const n = LAG - 1 + (THREE.has(key) ? 2 : 1); for (const tag of tags) { const set = {}; for (const q of ['Q4', 'Q3', 'Q2']) { set[q] = []; for (let i = 0; i < n; i++) set[q].push(q === 'Q4' && i === 0 ? new Map() : await load(tag, 'USD', `CY${year - i}${q}I`)); } balances[key].push(set); } }
  for (let i = 0; i < LAG + 1; i++) shares.push(await load('WeightedAverageNumberOfDilutedSharesOutstanding', 'shares', `CY${year - i}`));
  const companies = combineQuality(tickers, flows, balances, shares, year);
  if (Object.keys(companies).length < 3000) throw Error('Too few companies: ' + Object.keys(companies).length);
  return {version: 1, year, unit: 'USD thousands', source: 'SEC EDGAR XBRL frames (annual reports)', companies};
}

/* ---------------------------------------------------------------- dividends per share */
const DPS_YEARS = 17;
/* Older amounts are restated for a share split only when the share count jumped by the same multiple in the same year.
 * Without that proof a lower dividend is treated as what it looks like: a cut. */
function dividendLine(cik, main, spare, shares) {
  const at = main.findIndex((m, i) => m.get(cik) > 0 || spare[i].get(cik) > 0); if (at < 0 || at > 2) return null; const out = []; let scale = 1;
  for (let i = at; i < main.length; i++) {
    const v = main[i].get(cik) > 0 ? main[i].get(cik) : spare[i].get(cik); if (!(v > 0 && v < 1000)) break;
    if (out.length) { const last = out.at(-1), drop = v * scale / last; if (drop > 1.45) { const n = [2, 3, 4, 5, 6, 7, 8, 10, 15, 20, 25, 30, 50].find(x => Math.abs(shares[i - 1]?.get(cik) / shares[i]?.get(cik) / x - 1) < .2 && drop / x > .7 && drop / x < 1.1); if (n) scale /= n; } }
    out.push(+(v * scale).toFixed(4));
  }
  return {at, list: out};
}
function combineDividends(tickers, declared, paid, shares, year) {
  const companies = {};
  for (const t of Object.values(tickers || {})) {
    const cik = Number(t.cik_str), symbol = symbolOf(t); if (!symbol || companies[symbol]) continue;
    const count = maps => maps.filter(m => m.get(cik) > 0).length, r = count(paid) > count(declared) ? dividendLine(cik, paid, declared, shares) : dividendLine(cik, declared, paid, shares);
    if (r?.list.length) companies[symbol] = [year - r.at, ...r.list];
  }
  return companies;
}
async function dividends({get, now}) {
  const year = new Date(now).getUTCFullYear(), base = 'https://data.sec.gov/api/xbrl/frames/us-gaap/', load = async (tag, unit, y) => values(await get(`${base}${tag}/${unit}/CY${y}.json`, {ok404: true}));
  const tickers = await get('https://www.sec.gov/files/company_tickers.json'), declared = [], paid = [], shares = [];
  for (let i = 0; i < DPS_YEARS; i++) { declared.push(await load('CommonStockDividendsPerShareDeclared', 'USD-per-shares', year - i)); paid.push(await load('CommonStockDividendsPerShareCashPaid', 'USD-per-shares', year - i)); shares.push(await load('WeightedAverageNumberOfDilutedSharesOutstanding', 'shares', year - i)); }
  const companies = combineDividends(tickers, declared, paid, shares, year);
  if (Object.keys(companies).length < 600) throw Error('Too few dividend payers: ' + Object.keys(companies).length);
  return {version: 1, year, format: '[fiscal year of the first amount, newest dividend per share, year before, …]', source: 'SEC EDGAR XBRL frames, dividends per share in annual reports', companies};
}

/* ---------------------------------------------------------------- 13F: what large investors hold */
// [name shown, person, CIK, text the SEC's registrant name must contain]. A row whose name does not match is dropped, never guessed.
const INVESTORS = [
  ['Berkshire Hathaway', 'Warren Buffett’s company', 1067983, 'BERKSHIRE'], ['Pershing Square', 'Bill Ackman', 1336528, 'PERSHING SQUARE'],
  ['Baupost Group', 'Seth Klarman', 1061768, 'BAUPOST'], ['Appaloosa', 'David Tepper', 1656456, 'APPALOOSA'], ['Third Point', 'Daniel Loeb', 1040273, 'THIRD POINT'],
  ['Greenlight / DME', 'David Einhorn', 1489933, 'DME'], ['Duquesne Family Office', 'Stanley Druckenmiller', 1536411, 'DUQUESNE'], ['Icahn Enterprises', 'Carl Icahn', 921669, 'ICAHN'],
  ['Tiger Global', 'Chase Coleman', 1167483, 'TIGER GLOBAL'], ['Coatue', 'Philippe Laffont', 1135730, 'COATUE'], ['Lone Pine', 'Stephen Mandel’s firm', 1061165, 'LONE PINE'],
  ['Viking Global', 'Andreas Halvorsen', 1103804, 'VIKING'], ['Akre Capital', 'Founded by Chuck Akre', 1112520, 'AKRE'], ['Markel', 'Tom Gayner', 1096343, 'MARKEL'],
  ['Himalaya Capital', 'Li Lu', 1709323, 'HIMALAYA'], ['Dalal Street', 'Mohnish Pabrai', 1549575, 'DALAL'], ['Bridgewater', 'Founded by Ray Dalio', 1350694, 'BRIDGEWATER'],
  ['Renaissance Technologies', 'Founded by Jim Simons', 1037389, 'RENAISSANCE'], ['Soros Fund Management', 'Founded by George Soros', 1029160, 'SOROS'], ['Gates Foundation Trust', 'Gates Foundation endowment', 1166559, 'GATES'],
  ['ValueAct', 'Mason Morfit', 1418814, 'VALUEACT'], ['Elliott', 'Paul Singer', 1791786, 'ELLIOTT'], ['Trian', 'Nelson Peltz', 1345471, 'TRIAN'],
  ['TCI Fund', 'Chris Hohn', 1647251, 'TCI'], ['Fundsmith', 'Terry Smith', 1569205, 'FUNDSMITH'], ['Gotham', 'Joel Greenblatt', 1510387, 'GOTHAM'], ['Citadel', 'Ken Griffin', 1423053, 'CITADEL']
];
const decode = s => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&').trim();
/* One line per security. Options are counted apart, because a put is a bet against the stock. */
function parseHoldings(xml) {
  const tag = (block, name) => decode((block.match(new RegExp(`<(?:\\w+:)?${name}>([\\s\\S]*?)</(?:\\w+:)?${name}>`, 'i')) || [])[1]), out = new Map(); let options = 0;
  for (const [, block] of xml.matchAll(/<(?:\w+:)?infoTable>([\s\S]*?)<\/(?:\w+:)?infoTable>/gi)) {
    const cusip = tag(block, 'cusip').toUpperCase().padStart(9, '0'), value = Number(tag(block, 'value').replace(/,/g, '')), shares = Number(tag(block, 'sshPrnamt').replace(/,/g, ''));
    if (!/^[0-9A-Z*@#]{9}$/.test(cusip) || !finite(value) || !finite(shares)) continue;
    if (tag(block, 'putCall')) { options++; continue; }
    if (/^PRN$/i.test(tag(block, 'sshPrnamtType'))) continue; // bonds, reported by face value
    const row = out.get(cusip) || {cusip, name: tag(block, 'nameOfIssuer'), kind: tag(block, 'titleOfClass'), value: 0, shares: 0}; row.value += value; row.shares += shares; out.set(cusip, row);
  }
  return {rows: [...out.values()], options};
}
const SHORT = {INTL: 'INTERNATIONAL', FINL: 'FINANCIAL', PETE: 'PETROLEUM', AMER: 'AMERICA', TECH: 'TECHNOLOGIES', TECHS: 'TECHNOLOGIES', TECHN: 'TECHNOLOGIES', TECHNOLOGY: 'TECHNOLOGIES', PHARMACEUTICAL: 'PHARMA', PHARMACEUTICALS: 'PHARMA', COMMUNICATION: 'COMM', COMMUNICATIONS: 'COMM', SEMICONDUCTORS: 'SEMICONDUCTOR', SYS: 'SYSTEMS', SVCS: 'SERVICES', RES: 'RESOURCES', PPTYS: 'PROPERTIES', PPTY: 'PROPERTY', INDS: 'INDUSTRIES', INDL: 'INDUSTRIAL', NATL: 'NATIONAL', MATLS: 'MATERIALS', RLTY: 'REALTY', INSTRS: 'INSTRUMENTS', MTRS: 'MOTORS', LABS: 'LABORATORIES', MKTS: 'MARKETS', MGMT: 'MANAGEMENT', AIRLS: 'AIRLINES', SOUTHN: 'SOUTHERN', PAC: 'PACIFIC', RY: 'RAILWAY', PWR: 'POWER', ELEC: 'ELECTRIC', GEN: 'GENERAL', BK: 'BANK', BKG: 'BANKING', MNG: 'MINING', MFG: 'MANUFACTURING', CMNTYS: 'COMMUNITIES', APT: 'APARTMENT', UTILS: 'UTILITIES', PRODS: 'PRODUCTS', TRANSN: 'TRANSPORTATION', RESH: 'RESEARCH', RIV: 'RIVER', CTZNS: 'CITIZENS', NEV: 'NEVADA', ALUM: 'ALUMINUM', INS: 'INSURANCE', ENTMT: 'ENTERTAINMENT', HLTH: 'HEALTH'};
const issuer = s => String(s).toUpperCase().replace(/&/g, ' AND ').replace(/\/[A-Z]{2,3}\/?$/, '').replace(/[.'’]/g, '').replace(/[,()\-\/]/g, ' ').replace(/\b(L P|N V|S A|A G)\b/g, ' ').replace(/\b(THE|INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|COS|COMPANIES|LTD|LIMITED|PLC|LLC|LP|NV|SA|AG|SE|HLDGS?|HOLDINGS?|GROUP|GRP|NEW|DEL|COM|CL|CLASS|ADR|SPONSORED|TR|TRUST)\b/g, ' ').replace(/[A-Z]+/g, w => SHORT[w] || w).replace(/\s+/g, ' ').trim();
const shuffled = key => key.split(' ').sort().join(' '); // some forms write DISNEY WALT CO
const ALIAS = {'GE AEROSPACE': 'GE', 'EXXON MOBIL': 'XOM'};
const pretty = s => /[a-z]/.test(s) ? s : s.toLowerCase().replace(/(^|[\s\-&.(\/])([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/\b(Sk|Plc|Llc|Lp|Nv|Sa|Ag|Se|Usa|Us|Etf|Spdr|Adr|Ii|Iii|Kkr|Ibm|Cvs|Tjx|Msci|Asml|Sap|Ubs|Bp|Crh|Cnh|Hca|Amc|Nrg|Slm|Rtx|Pnc|Kla|Ptc|Ppg|Cme|Csx|Cdw|Eqt|Adt)\b/g, w => w.toUpperCase()).replace(/\b(Of|And|The|For|In|De|Del)\b/g, (w, _, i) => i ? w.toLowerCase() : w).replace('Jpmorgan', 'JPMorgan').replace('Siriusxm', 'SiriusXM');
/* Filings name a company but not its ticker. A ticker is shown only when the cleaned name matches exactly one SEC registrant. */
function tickerBook(tickers) {
  const byName = new Map();
  for (const t of Object.values(tickers || {})) { const s = symbolOf(t), key = issuer(t.title); if (!s || !key) continue; const e = byName.get(key); if (!e) byName.set(key, {cik: t.cik_str, list: [s]}); else if (e.cik === t.cik_str) e.list.push(s); else e.clash = true; }
  const turned = new Map(); for (const [key, e] of byName) { const k = shuffled(key); turned.set(k, turned.has(k) ? null : e); }
  const names = [...byName.keys()], titles = new Map(Object.values(tickers || {}).map(t => [symbolOf(t), pretty(String(t.title).replace(/\s*\/[A-Z]{2,3}\/?$/, '').trim())]));
  const find = (name, kind = '') => {
    const key = issuer(name); if (ALIAS[key] && !/\b(PFD|WT|NOTE|UNIT)\b/i.test(kind)) return ALIAS[key]; let e = byName.get(key) || turned.get(shuffled(key));
    // The form cuts long names off. A cut-off name counts only when it is the start of exactly one registrant's name.
    if (!e && String(name).length >= 26 && key.length >= 12) { const m = names.filter(n => n.startsWith(key) || key.startsWith(n + ' ') && n.length >= 14); if (m.length === 1) e = byName.get(m[0]); }
    if (!e || e.clash || /\b(ETF|ETFS|SPDR|ISHARES|VANGUARD|INVESCO QQQ)\b/i.test(name)) return null;
    if (/\b(PFD|PREF|WT|WARRANT|UNIT|NOTE|RIGHT|RT)\b/i.test(kind)) return null;
    if (e.list.length > 1) { const cls = (kind.match(/\b(?:CL|CLASS|CAP STK CL|SER)\s*([A-C])\b/i) || [])[1]?.toUpperCase(); if (cls) { const m = e.list.find(s => s.endsWith('.' + cls)); if (m) return m; if (e.list.includes('GOOGL')) return cls === 'A' ? 'GOOGL' : 'GOOG'; } }
    // A class that cannot be identified must not be attached to a sibling ticker.
    return e.list.length===1 ? e.list[0] : null;
  };
  // The form shortens names (CAPITAL ONE FINL CORP), so a matched company is shown by its registered name.
  find.nameOf = (symbol, name) => symbol && titles.get(symbol) || pretty(name);
  return find;
}
const named = (r, ticker) => { const t = ticker(r.name, r.kind); return {t, n: ticker.nameOf ? ticker.nameOf(t, r.name) : pretty(r.name)}; };
/* Compare two quarter ends. The change is in shares, so a price move alone is never shown as buying. */
function compare(now, before, ticker) {
  const was = new Map(before.map(r => [r.cusip, r])), total = now.reduce((a, r) => a + r.value, 0);
  const rows = now.map(r => { const p = was.get(r.cusip); return {...named(r, ticker), v: Math.round(r.value), w: total ? +(r.value / total * 100).toFixed(2) : 0, s: r.shares, c: p && p.shares > 0 ? +((r.shares / p.shares - 1) * 100).toFixed(1) : null}; }).sort((a, b) => b.v - a.v);
  const held = new Set(now.map(r => r.cusip)), sold = before.filter(r => !held.has(r.cusip)).map(r => ({...named(r, ticker), v: Math.round(r.value)})).sort((a, b) => b.v - a.v);
  return {total: Math.round(total), rows, sold};
}
async function holdings(get, cik, accession) {
  const dir = `https://www.sec.gov/Archives/edgar/data/${cik}/${accession.replace(/-/g, '')}/`, list = (await get(dir + 'index.json')).directory.item.map(i => i.name).filter(n => /\.xml$/i.test(n) && !/primary_doc/i.test(n));
  for (const name of list) { const xml = await get(dir + name, {type: 'text'}); if (/infoTable>/i.test(xml)) return parseHoldings(xml); }
  throw Error('No holdings table in ' + accession);
}
async function registrants13F(get, now) {
  const out = new Map(), d = new Date(now); let y = d.getUTCFullYear(), q = Math.floor(d.getUTCMonth() / 3) + 1;
  for (let i = 0; i < 2; i++) { const text = await get(`https://www.sec.gov/Archives/edgar/full-index/${y}/QTR${q}/master.idx`, {type: 'text', ok404: true}); for (const l of (text || '').split(/\r?\n/)) { const p = l.split('|'); if (p[2] === '13F-HR') out.set(+p[0], p[1]); } if (--q === 0) { q = 4; y--; } }
  return out;
}
async function investors({get, prev, now}) {
  const tickers = await get('https://www.sec.gov/files/company_tickers.json'), ticker = tickerBook(tickers), funds = [], owned = new Map();
  // Two share classes of one company count as one holding. Index funds are left out of the shared lists.
  const merge = rows => { const m = new Map(); for (const r of rows) { if (/\b(ETF|SPDR|ISHARES|VANGUARD|INVESCO QQQ|INDEX)\b/i.test(r.n + ' ')) continue; const key = issuer(r.n), e = m.get(key); if (!e) m.set(key, {...r, key, was: r.c === null ? 0 : r.s / (1 + r.c / 100)}); else { e.v += r.v; e.w += r.w || 0; e.s += r.s; e.was += r.c === null ? 0 : r.s / (1 + r.c / 100); } } for (const e of m.values()) e.c = e.was > 0 ? (e.s / e.was - 1) * 100 : null; return [...m.values()]; };
  const recent = await registrants13F(get, now);
  const note = (r, fund, field) => { const key = r.key || issuer(r.n), e = owned.get(key) || {t: r.t, n: r.n, v: 0, held: 0, bought: 0, sold: 0, by: []}; e[field]++; if (field === 'held') { e.v += r.v; e.by.push([fund, r.w]); } owned.set(key, e); };
  for (const [name, person, cik, must] of INVESTORS) {
    try {
      const reports = async id => { const sub = await get(`https://data.sec.gov/submissions/CIK${String(id).padStart(10, '0')}.json`); if (!sub.name.toUpperCase().includes(must)) throw Error(`registrant is ${sub.name}`); const r = sub.filings.recent; return r.form.map((form, i) => ({form, id, acc: r.accessionNumber[i], filed: r.filingDate[i], period: r.reportDate[i]})).filter(x => x.form === '13F-HR'); };
      let list = await reports(cik);
      // Some managers start to file under a new company. Follow only when one recent filer carries the name.
      if (!(now - Date.parse(list[0]?.period) <= 230 * DAY)) { const next = [...recent].filter(([id, n]) => id !== cik && n.toUpperCase().includes(must)); if (next.length === 1) { console.log('[13F]', name, 'now files as', next[0].join(' ')); list = [...await reports(next[0][0]), ...list].sort((a, b) => b.period.localeCompare(a.period)); } }
      const latest = list[0], prior = list.find(x => x.period < latest?.period); if (!latest) throw Error('no 13F-HR on file');
      if (now - Date.parse(latest.period) > 230 * DAY) throw Error('last 13F covers ' + latest.period);
      const a = await holdings(get, latest.id, latest.acc), b = prior ? await holdings(get, prior.id, prior.acc) : {rows: []}, c = compare(a.rows, b.rows, ticker);
      // An issuer lookup must reach beyond each manager's top 40. Emit one
      // compact row per matched ticker, skipping ambiguous security mappings.
      const matches = new Map();
      for (const r of c.rows) if (r.t) matches.set(r.t,matches.has(r.t)?null:[r.t,r.s,r.v,r.w,r.c]);
      const positions=[...matches.values()].filter(Boolean);
      const moves = c.rows.filter(x => !prior || x.c === null || Math.abs(x.c) >= 1);
      funds.push({id: cik, name, person, period: latest.period, before: prior?.period || null, filed: latest.filed, url: `https://www.sec.gov/Archives/edgar/data/${latest.id}/${latest.acc.replace(/-/g, '')}/${latest.acc}-index.htm`,
        value: c.total, was: Math.round(b.rows.reduce((s, x) => s + x.value, 0)), count: c.rows.length, positions, options: a.options, top: c.rows.slice(0, 40),
        opened: prior ? c.rows.filter(x => x.c === null).slice(0, 25) : [], added: moves.filter(x => x.c > 0).sort((x, y) => y.v - x.v).slice(0, 25), cut: moves.filter(x => x.c !== null && x.c < 0).sort((x, y) => y.v - x.v).slice(0, 25), sold: prior ? c.sold.slice(0, 25) : []});
      // Funds with hundreds of small positions would drown the shared list, so a holding counts from 0.5% of a fund.
      const all = merge(c.rows), kept = new Set(all.map(x => x.key)), before = b.rows.reduce((s, y) => s + y.value, 0);
      for (const x of all) if (x.w >= .5) { note(x, name, 'held'); if (prior && (x.c === null || x.c >= 5)) note(x, name, 'bought'); else if (prior && x.c <= -5) note(x, name, 'sold'); }
      for (const x of merge(c.sold.map(y => ({...y, w: 0, s: 0, c: null})))) if (!kept.has(x.key) && before && x.v / before >= .005) note(x, name, 'sold');
      console.log('[13F]', name, latest.period, c.rows.length, 'matched', c.rows.filter(x => x.t).length);
    } catch (e) { const old = prev?.funds?.find(f => f.id === cik); console.warn('[13F]', name, e.message, old ? '(kept last copy)' : '(left out)'); if (old && now - Date.parse(old.period) <= 230 * DAY) funds.push({...old, kept: true}); }
  }
  if (funds.length < 12) throw Error('Only ' + funds.length + ' investors');
  const all = [...owned.values()].map(e => ({...e, by: e.by.sort((a, b) => b[1] - a[1]).slice(0, 6)}));
  return {version: 1, source: 'SEC Form 13F-HR', funds, popular: all.filter(e => e.held > 1).sort((a, b) => b.held - a.held || b.v - a.v).slice(0, 40),
    bought: all.filter(e => e.bought > 1).sort((a, b) => b.bought - b.sold - (a.bought - a.sold) || b.v - a.v).slice(0, 25), sold: all.filter(e => e.sold > 1).sort((a, b) => b.sold - b.bought - (a.sold - a.bought) || b.v - a.v).slice(0, 25)};
}

/* ---------------------------------------------------------------- IPO Watch */
const REG = /^(S-1|F-1)$/, REG_ANY = /^(S-1|F-1)(\/A|MEF)?$/, PRICED = /^424B[14]$/, OLD = /^(10-K|10-Q|20-F|40-F|10-KT|6-K|8-K|N-CSR|15-12[BG])/;
function parseMaster(text) {
  const out = []; for (const line of text.split(/\r?\n/)) { const p = line.split('|'); if (p.length !== 5 || !/^\d+$/.test(p[0])) continue; const form = p[2].trim(); if (REG_ANY.test(form) || PRICED.test(form) || form === 'RW') out.push({cik: +p[0], name: p[1].trim(), form, date: /^\d{8}$/.test(p[3]) ? p[3].replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3') : p[3], acc: (p[4].match(/(\d{10}-\d\d-\d{6})/) || [])[1]}); }
  return out;
}
const KIND = sic => sic === '6770' ? 'Blank check' : sic === '6221' || sic === '6726' ? 'Fund or trust' : 'Company';
/* A first-time registrant has filed no regular company report before its first registration. */
function ipoRow(list, sub) {
  const events = [...list].sort((a, b) => a.date.localeCompare(b.date)), first = events.find(e => REG.test(e.form)); if (!first) return null;
  const r = sub?.filings?.recent; if (!r) return null;
  if (sub.filings.files?.length) return null; // more than 1,000 filings: an established company
  if (r.form.some((f, i) => OLD.test(f) && r.filingDate[i] < first.date)) return null;
  const start = r.form.map((f, i) => [f, r.filingDate[i]]).filter(([f]) => REG.test(f)).map(x => x[1]).sort()[0]; if (start && start < first.date && Date.parse(first.date) - Date.parse(start) > 720 * DAY) return null;
  const priced = events.find(e => PRICED.test(e.form) && e.date >= first.date), gone = events.find(e => e.form === 'RW'), last = events.at(-1), status = priced ? 'Priced' : gone ? 'Withdrawn' : events.some(e => /\/A$/.test(e.form)) ? 'Updated' : 'Filed';
  const show = priced || gone || [...events].reverse().find(e => REG_ANY.test(e.form)) || last;
  return {cik: first.cik, name: sub.name || first.name, form: first.form, kind: KIND(String(sub.sic || '')), industry: sub.sicDescription || '', place: sub.addresses?.business?.stateOrCountryDescription || '', ticker: symbolOf({ticker: sub.tickers?.[0]}) || null, exchange: sub.exchanges?.[0] || null,
    filed: start && start < first.date ? start : first.date, updated: last.date, updates: events.filter(e => /\/A$/.test(e.form)).length, status, priced: priced?.date || null, url: `https://www.sec.gov/Archives/edgar/data/${first.cik}/${show.acc.replace(/-/g, '')}/${show.acc}-index.htm`};
}
async function ipos({get, prev, now}) {
  const events = [], d = new Date(now); let y = d.getUTCFullYear(), q = Math.floor(d.getUTCMonth() / 3) + 1;
  for (let i = 0; i < 3; i++) { const text = await get(`https://www.sec.gov/Archives/edgar/full-index/${y}/QTR${q}/master.idx`, {type: 'text', ok404: i === 0}); if (text) events.push(...parseMaster(text)); if (--q === 0) { q = 4; y--; } }
  const from = iso(now - 200 * DAY), by = new Map(); for (const e of events) if (e.date >= from && e.acc) (by.get(e.cik) || by.set(e.cik, []).get(e.cik)).push(e);
  const skip = new Map((prev?.notNew || []).filter(x => x[1] >= from)), rows = [], notNew = []; let asked = 0, failed = 0;
  for (const [cik, list] of by) {
    if (!list.some(e => REG.test(e.form))) continue; const firstDate = list.map(e => e.date).sort()[0];
    if (skip.has(cik)) { notNew.push([cik, firstDate]); continue; }
    try { asked++; const row = ipoRow(list, await get(`https://data.sec.gov/submissions/CIK${String(cik).padStart(10, '0')}.json`)); if (row) rows.push(row); else notNew.push([cik, firstDate]); } catch (e) { failed++; console.warn('[ipo]', cik, e.message); }
  }
  console.log('[ipo] registrants', by.size, 'asked', asked, 'first-time', rows.length, 'failed', failed);
  if (rows.length < 20 || failed > asked * .1) throw Error(`IPO list incomplete: ${rows.length} rows, ${failed} failed`);
  return {version: 1, asOf: events.map(e => e.date).sort().at(-1), from, source: 'SEC EDGAR registration statements', rows: rows.sort((a, b) => b.updated.localeCompare(a.updated)), notNew};
}

/* ---------------------------------------------------------------- market gauges */
const FRED = {equities: 'NCBEILQ027S', gdp: 'GDP', profits: 'CP', real10: 'DFII10', cpi: 'CPIAUCSL', credit: 'BAA10Y', vix: 'VIXCLS', nfci: 'NFCI', sentiment: 'UMCSENT'};
const parseFred = text => text.trim().split(/\r?\n/).slice(1).map(l => l.split(',')).filter(p => /^\d{4}-\d\d-\d\d$/.test(p[0]) && p[1] !== '' && p[1] !== '.' && finite(Number(p[1]))).map(p => [p[0], Number(p[1])]);
const thin = rows => { const m = new Map(); for (const [d, v] of rows) m.set(d.slice(0, 7), [d, v]); return [...m.values()]; }; // last reading of each month
function electionCycle(rows) {
  // rows: [date, close] month ends. Presidential terms start in January of a year divisible by four, plus one.
  const ends = new Map(); for (const [d, v] of rows) if (d.slice(5, 7) === '12') ends.set(+d.slice(0, 4), v);
  const years = [...ends.keys()].sort().filter(y => ends.has(y - 1)).map(y => [y, +((ends.get(y) / ends.get(y - 1) - 1) * 100).toFixed(1), (y - 1) % 4 + 1]);
  return years;
}
async function gauges({get, now}) {
  const series = {};
  for (const [key, id] of Object.entries(FRED)) try { const rows = parseFred(await get(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}`, {type: 'text'})); if (rows.length < 12) throw Error('short series'); series[key] = {id, rows: thin(rows).filter(r => r[0] >= '1950')}; } catch (e) { console.warn('[gauges]', id, e.message); }
  if (!series.equities || !series.gdp) throw Error('Market value or GDP is missing');
  let cycle = [];
  try {
    const d = await get('https://query1.finance.yahoo.com/v8/finance/chart/%5EGSPC?period1=-1325635200&period2=' + Math.floor(now / 1000) + '&interval=1d', {headers: {'User-Agent': 'Mozilla/5.0 (compatible; ' + AGENT + ')'}}), r = d.chart.result[0], c = r.indicators.quote[0].close;
    cycle = electionCycle(thin(r.timestamp.map((t, i) => [iso(t * 1000 + 5 * 3600000), c[i]]).filter(x => finite(x[1])))).filter(x => x[0] < new Date(now).getUTCFullYear());
  } catch (e) { console.warn('[gauges] index history', e.message); }
  return {version: 1, source: 'Federal Reserve Bank of St. Louis (FRED); S&P 500 price history from Yahoo Finance', series, cycle};
}

const JOBS = {quality, dividends, investors, ipos, gauges};
async function main() {
  const [out, prevDir, ...only] = process.argv.slice(2); if (!out) throw Error('Usage: refresh-investing.cjs <output-dir> [previous-dir] [file ...]');
  await fs.mkdir(out, {recursive: true}); const get = client(); let good = 0;
  for (const [name, job] of Object.entries(JOBS)) {
    if (only.length && !only.includes(name)) continue;
    let prev = null; try { prev = JSON.parse(await fs.readFile(path.join(prevDir, name + '.json'), 'utf8')); } catch (_) {}
    let next = prev && {...prev, stale:true}; const now = Date.now();
    try { next = {...await job({get, prev, now}), generatedAt: new Date(now).toISOString()}; good++; } catch (e) { console.warn(`::warning::${name} was not refreshed: ${e.message}`); }
    if (next) { const text = JSON.stringify(next) + '\n'; await fs.writeFile(path.join(out, name + '.json'), text); console.log('[investing]', name, Math.round(text.length / 1024) + ' KB', next.stale ? 'kept last copy' : 'refreshed', Math.round((Date.now() - now) / 1000) + 's'); }
  }
  if (!good) process.exitCode = 1;
}
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = {client, combineQuality, combineDividends, parseHoldings, tickerBook, issuer, compare, parseMaster, ipoRow, parseFred, electionCycle, thin, dividendLine, INVESTORS, JOBS};
