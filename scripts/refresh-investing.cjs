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
// First listed tag that a company uses wins, for every year, so a change of tag never looks like growth.
const FLOWS = {
  revenue: ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'SalesRevenueNet', 'RevenuesNetOfInterestExpense'],
  netIncome: ['NetIncomeLoss'], operating: ['OperatingIncomeLoss'], gross: ['GrossProfit'],
  cashFlow: ['NetCashProvidedByUsedInOperatingActivities'], capex: ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets'],
  dividends: ['PaymentsOfDividendsCommonStock', 'PaymentsOfDividends'], buybacks: ['PaymentsForRepurchaseOfCommonStock']
};
const STOCKS = {
  assets: ['Assets'], current: ['AssetsCurrent'], currentDebts: ['LiabilitiesCurrent'], liabilities: ['Liabilities'], equity: ['StockholdersEquity'],
  retained: ['RetainedEarningsAccumulatedDeficit'], debt: ['LongTermDebtNoncurrent', 'LongTermDebt'], cash: ['CashAndCashEquivalentsAtCarryingValue'], plant: ['PropertyPlantAndEquipmentNet']
};
const LONG = new Set(['revenue', 'netIncome', 'cashFlow', 'capex']);          // kept for six years
const THREE = new Set(['operating', 'gross', 'assets', 'current', 'currentDebts', 'debt', 'equity']); // this year and last
const SERIES = {...FLOWS, ...STOCKS};
const values = payload => new Map((payload?.data || []).filter(r => Number.isInteger(r.cik) && finite(r.val)).map(r => [r.cik, r.val]));
const fiscalYear = now => { const d = new Date(now); return d.getUTCMonth() >= 3 ? d.getUTCFullYear() - 1 : d.getUTCFullYear() - 2; };
const symbolOf = t => { const s = String(t.ticker || '').toUpperCase(); return /^[A-Z][A-Z.\-]{0,9}$/.test(s) ? s.replace('-', '.') : null; };

/* frames: {key: [tag index → [year index → Map(cik → value)]]}. Amounts are published in thousands of dollars. */
function combineQuality(tickers, frames, shares) {
  const companies = {}, k = v => finite(v) ? Math.round(v / 1000) : null;
  for (const t of Object.values(tickers || {})) {
    const cik = Number(t.cik_str), symbol = symbolOf(t); if (!symbol || companies[symbol]) continue;
    const row = {cik};
    for (const [key, tags] of Object.entries(frames)) {
      const use = tags.find(years => years[0]?.has(cik)); if (!use) continue;
      const list = use.map(m => k(m.get(cik))); while (list.length && list.at(-1) === null) list.pop();
      if (list.length) row[key] = list;
    }
    const s = shares.map(m => m.get(cik)).map(v => finite(v) && v > 0 ? Math.round(v / 1000) : null); if (s[0]) row.shares = s;
    // A profit filed in the wrong unit is left out; same rule as assets/js/desk/screener-core.js.
    const ni = row.netIncome?.[0]; if (Math.abs(ni) > 1e7 && Math.abs(ni) > 5 * Math.max(row.revenue?.[0] || 0, Math.abs(row.equity?.[0] || 0))) delete row.netIncome;
    if (row.revenue || row.netIncome || row.equity) companies[symbol] = row;
  }
  return companies;
}
async function quality({get, now}) {
  const year = fiscalYear(now), base = 'https://data.sec.gov/api/xbrl/frames/us-gaap/';
  const load = async (tag, unit, period) => values(await get(`${base}${tag}/${unit}/${period}.json`, {ok404: true}));
  const tickers = await get('https://www.sec.gov/files/company_tickers.json'), frames = {};
  for (const [key, tags] of Object.entries(SERIES)) {
    const n = LONG.has(key) ? YEARS : THREE.has(key) ? 2 : 1; frames[key] = [];
    for (const tag of tags) { const years = []; for (let i = 0; i < n; i++) years.push(await load(tag, 'USD', key in STOCKS ? `CY${year - i}Q4I` : `CY${year - i}`)); frames[key].push(years); }
  }
  const shares = []; for (let i = 0; i < 2; i++) shares.push(await load('WeightedAverageNumberOfDilutedSharesOutstanding', 'shares', `CY${year - i}`));
  const companies = combineQuality(tickers, frames, shares);
  if (Object.keys(companies).length < 3000) throw Error('Too few companies: ' + Object.keys(companies).length);
  return {version: 1, year, unit: 'USD thousands', source: 'SEC EDGAR XBRL frames (annual reports)', companies};
}

/* ---------------------------------------------------------------- dividends per share */
const DPS_YEARS = 16;
function combineDividends(tickers, declared, paid) {
  const companies = {};
  for (const t of Object.values(tickers || {})) {
    const cik = Number(t.cik_str), symbol = symbolOf(t); if (!symbol || companies[symbol]) continue;
    // Use one tag for a company throughout, whichever reaches further back without a gap.
    const run = maps => { const out = []; for (const m of maps) { const v = m.get(cik); if (!(v > 0 && v < 1000)) break; out.push(+v.toFixed(4)); } return out; };
    const a = run(declared), b = run(paid), best = b.length > a.length ? b : a;
    if (best.length) companies[symbol] = best;
  }
  return companies;
}
async function dividends({get, now}) {
  const year = fiscalYear(now), base = 'https://data.sec.gov/api/xbrl/frames/us-gaap/', load = async (tag, y) => values(await get(`${base}${tag}/USD-per-shares/CY${y}.json`, {ok404: true}));
  const tickers = await get('https://www.sec.gov/files/company_tickers.json'), declared = [], paid = [];
  for (let i = 0; i < DPS_YEARS; i++) { declared.push(await load('CommonStockDividendsPerShareDeclared', year - i)); paid.push(await load('CommonStockDividendsPerShareCashPaid', year - i)); }
  const companies = combineDividends(tickers, declared, paid);
  if (Object.keys(companies).length < 600) throw Error('Too few dividend payers: ' + Object.keys(companies).length);
  return {version: 1, year, source: 'SEC EDGAR XBRL frames, dividends per share in annual reports', companies};
}

/* ---------------------------------------------------------------- 13F: what large investors hold */
// [name shown, person, CIK, text the SEC's registrant name must contain]. A row whose name does not match is dropped, never guessed.
const INVESTORS = [
  ['Berkshire Hathaway', 'Warren Buffett’s company', 1067983, 'BERKSHIRE'], ['Pershing Square', 'Bill Ackman', 1336528, 'PERSHING'], ['Scion', 'Michael Burry', 1649339, 'SCION'],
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
const issuer = s => String(s).toUpperCase().replace(/&/g, ' AND ').replace(/\/[A-Z]{2,3}\/?$/, '').replace(/[.,'’()\-\/]/g, ' ').replace(/\b(THE|INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|COS|LTD|LIMITED|PLC|LLC|LP|NV|SA|AG|SE|HLDGS?|HOLDINGS?|GROUP|GRP|NEW|DEL|COM|CL|CLASS|ADR|SPONSORED|TR|TRUST)\b/g, ' ')
  .replace(/\bINTL\b/g, 'INTERNATIONAL').replace(/\bFINL\b/g, 'FINANCIAL').replace(/\bPETE\b/g, 'PETROLEUM').replace(/\bAMER\b/g, 'AMERICA').replace(/\bTECH\b|\bTECHS\b/g, 'TECHNOLOGIES').replace(/\bPHARMACEUTICALS?\b/g, 'PHARMA').replace(/\bCOMMUNICATIONS?\b/g, 'COMM').replace(/\s+/g, ' ').trim();
/* Filings name a company but not its ticker. A ticker is shown only when the cleaned name matches exactly one SEC registrant. */
function tickerBook(tickers) {
  const byName = new Map();
  for (const t of Object.values(tickers || {})) { const s = symbolOf(t), key = issuer(t.title); if (!s || !key) continue; const e = byName.get(key); if (!e) byName.set(key, {cik: t.cik_str, list: [s]}); else if (e.cik === t.cik_str) e.list.push(s); else e.clash = true; }
  return (name, kind = '') => {
    const e = byName.get(issuer(name)); if (!e || e.clash) return null;
    if (/\b(PFD|PREF|WT|WARRANT|UNIT|NOTE|RIGHT|RT)\b/i.test(kind)) return null;
    if (e.list.length > 1) { const cls = (kind.match(/\b(?:CL|CLASS|CAP STK CL|SER)\s*([A-C])\b/i) || [])[1]?.toUpperCase(); if (cls) { const m = e.list.find(s => s.endsWith('.' + cls)); if (m) return m; if (e.list.includes('GOOGL')) return cls === 'A' ? 'GOOGL' : 'GOOG'; } }
    return e.list[0];
  };
}
/* Compare two quarter ends. The change is in shares, so a price move alone is never shown as buying. */
function compare(now, before, ticker) {
  const was = new Map(before.map(r => [r.cusip, r])), total = now.reduce((a, r) => a + r.value, 0);
  const rows = now.map(r => { const p = was.get(r.cusip); return {t: ticker(r.name, r.kind), n: r.name, v: Math.round(r.value), w: total ? +(r.value / total * 100).toFixed(2) : 0, s: r.shares, c: p && p.shares > 0 ? +((r.shares / p.shares - 1) * 100).toFixed(1) : null}; }).sort((a, b) => b.v - a.v);
  const held = new Set(now.map(r => r.cusip)), sold = before.filter(r => !held.has(r.cusip)).map(r => ({t: ticker(r.name, r.kind), n: r.name, v: Math.round(r.value)})).sort((a, b) => b.v - a.v);
  return {total: Math.round(total), rows, sold};
}
async function holdings(get, cik, accession) {
  const dir = `https://www.sec.gov/Archives/edgar/data/${cik}/${accession.replace(/-/g, '')}/`, list = (await get(dir + 'index.json')).directory.item.map(i => i.name).filter(n => /\.xml$/i.test(n) && !/primary_doc/i.test(n));
  for (const name of list) { const xml = await get(dir + name, {type: 'text'}); if (/infoTable>/i.test(xml)) return parseHoldings(xml); }
  throw Error('No holdings table in ' + accession);
}
async function investors({get, prev, now}) {
  const tickers = await get('https://www.sec.gov/files/company_tickers.json'), ticker = tickerBook(tickers), funds = [], owned = new Map();
  const note = (r, fund, field) => { const key = r.t || r.n, e = owned.get(key) || {t: r.t, n: r.n, v: 0, held: 0, bought: 0, sold: 0, by: []}; e[field]++; if (field === 'held') { e.v += r.v; e.by.push([fund, r.w]); } owned.set(key, e); };
  for (const [name, person, cik, must] of INVESTORS) {
    try {
      const sub = await get(`https://data.sec.gov/submissions/CIK${String(cik).padStart(10, '0')}.json`); if (!sub.name.toUpperCase().includes(must)) throw Error(`registrant is ${sub.name}`);
      const r = sub.filings.recent, list = r.form.map((form, i) => ({form, acc: r.accessionNumber[i], filed: r.filingDate[i], period: r.reportDate[i]})).filter(x => x.form === '13F-HR');
      const latest = list[0], prior = list.find(x => x.period < latest?.period); if (!latest) throw Error('no 13F-HR on file');
      if (now - Date.parse(latest.period) > 230 * DAY) throw Error('last 13F covers ' + latest.period);
      const a = await holdings(get, cik, latest.acc), b = prior ? await holdings(get, cik, prior.acc) : {rows: []}, c = compare(a.rows, b.rows, ticker);
      const moves = c.rows.filter(x => !prior || x.c === null || Math.abs(x.c) >= 1);
      funds.push({id: cik, name, person, period: latest.period, before: prior?.period || null, filed: latest.filed, url: `https://www.sec.gov/Archives/edgar/data/${cik}/${latest.acc.replace(/-/g, '')}/${latest.acc}-index.htm`,
        value: c.total, was: Math.round(b.rows.reduce((s, x) => s + x.value, 0)), count: c.rows.length, options: a.options, top: c.rows.slice(0, 40),
        opened: prior ? c.rows.filter(x => x.c === null).slice(0, 25) : [], added: moves.filter(x => x.c > 0).sort((x, y) => y.v - x.v).slice(0, 25), cut: moves.filter(x => x.c !== null && x.c < 0).sort((x, y) => y.v - x.v).slice(0, 25), sold: prior ? c.sold.slice(0, 25) : []});
      // Funds with hundreds of small positions would drown the shared list, so a holding counts from 0.5% of a fund.
      for (const x of c.rows) if (x.w >= .5) { note(x, name, 'held'); if (prior && (x.c === null || x.c >= 5)) note(x, name, 'bought'); else if (prior && x.c <= -5) note(x, name, 'sold'); }
      for (const x of c.sold) if (b.rows.length && x.v / b.rows.reduce((s, y) => s + y.value, 0) >= .005) note(x, name, 'sold');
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
const FRED = {equities: 'NCBEILQ027S', gdp: 'GDP', profits: 'CP', real10: 'DFII10', cpi: 'CPIAUCSL', highYield: 'BAMLH0A0HYM2', vix: 'VIXCLS', nfci: 'NFCI', sentiment: 'UMCSENT'};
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
    const d = await get('https://query1.finance.yahoo.com/v8/finance/chart/%5EGSPC?period1=-1325635200&period2=' + Math.floor(now / 1000) + '&interval=1mo', {headers: {'User-Agent': 'Mozilla/5.0 (compatible; ' + AGENT + ')'}}), r = d.chart.result[0], c = r.indicators.quote[0].close;
    cycle = electionCycle(r.timestamp.map((t, i) => [iso(t * 1000 + 5 * 3600000), c[i]]).filter(x => finite(x[1]))).filter(x => x[0] < new Date(now).getUTCFullYear());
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
    let next = prev; const now = Date.now();
    try { next = {...await job({get, prev, now}), generatedAt: new Date(now).toISOString()}; good++; } catch (e) { console.warn(`::warning::${name} was not refreshed: ${e.message}`); }
    if (next) { const text = JSON.stringify(next) + '\n'; await fs.writeFile(path.join(out, name + '.json'), text); console.log('[investing]', name, Math.round(text.length / 1024) + ' KB', next === prev ? 'kept last copy' : 'refreshed', Math.round((Date.now() - now) / 1000) + 's'); }
  }
  if (!good) process.exitCode = 1;
}
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = {client, combineQuality, combineDividends, parseHoldings, tickerBook, issuer, compare, parseMaster, ipoRow, parseFred, electionCycle, thin, INVESTORS, JOBS};
