'use strict';
/* Bank, credit union, hedge fund and emissions data for /financial-system and /tools/carbon-and-esg.
 * All four sources are US government services that need no key: FDIC, NCUA, the Office of Financial Research and the EPA.
 * Each collector returns the whole file to publish, or throws. scripts/refresh-finance-data.cjs then keeps the last good copy. */
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), {execFileSync} = require('node:child_process');
const agent = 'FYNXNews/1.0 (+https://fynxnews.com/contact)', wait = ms => new Promise(r => setTimeout(r, ms));
async function open(url, {request = fetch, sleep = wait, type = 'json', tries = 3, ok404 = false} = {}) {
  let problem; for (let n = 0; n < tries; n++) { await sleep(n ? 8000 : 300); try { const r = await request(url, {headers: {'User-Agent': agent}, signal: AbortSignal.timeout(170000)}); if (r.status === 404 && ok404) return null; if (!r.ok) throw Error('HTTP ' + r.status); return type === 'json' ? await r.json() : type === 'text' ? await r.text() : Buffer.from(await r.arrayBuffer()); } catch (e) { problem = Error(`${new URL(url).hostname}: ${e.message}`); } } throw problem;
}
const near = (v, digits = 4) => Number.isFinite(v) ? +v.toPrecision(digits) : null, two = v => Number.isFinite(v) ? +v.toFixed(2) : null;
const isoDate = s => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;

/* Every bank and savings institution insured by the FDIC. Amounts in USD thousands. */
const BANK_COLUMNS = ['id', 'name', 'city', 'state', 'kind', 'site', 'assets', 'deposits', 'uninsured', 'loans', 'income', 'roa', 'roe', 'margin', 'efficiency', 'capital', 'riskCapital', 'badLoans', 'chargeOffs', 'offices', 'staff'];
async function banks(o = {}) {
  const base = 'https://api.fdic.gov/banks/', latest = (await open(base + 'financials?fields=REPDTE&sort_by=REPDTE&sort_order=DESC&limit=1&format=json', o)).data[0].data.REPDTE;
  const F = ['CERT', 'NAME', 'CITY', 'STALP', 'SPECGRP', 'ASSET', 'DEP', 'DEPUNA', 'LNLSNET', 'NETINC', 'ROA', 'ROE', 'NIMY', 'EEFFR', 'RBC1AAJ', 'RBCRWAJ', 'NCLNLSR', 'NTLNLSR', 'OFFTOT', 'NUMEMP'];
  const [money, names, failed] = [await open(`${base}financials?filters=REPDTE:${latest}&fields=${F}&sort_by=ASSET&sort_order=DESC&limit=10000&format=json`, o), await open(`${base}institutions?filters=ACTIVE:1&fields=CERT,NAME,CITY,WEBADDR&limit=10000&format=json`, o), await open(`${base}failures?fields=NAME,CERT,FAILDATE,QBFASSET,COST,CITYST&sort_by=FAILDATE&sort_order=DESC&limit=40&format=json`, o)];
  if (money.meta.total !== money.data.length) throw Error(`FDIC: ${money.data.length} of ${money.meta.total} banks`);
  const known = new Map(names.data.map(r => [r.data.CERT, r.data]));
  const rows = money.data.map(({data: d}) => { const n = known.get(d.CERT); return [d.CERT, n?.NAME || d.NAME, n?.CITY || d.CITY, d.STALP, d.SPECGRP, (n?.WEBADDR || '').replace(/^https?:\/\//i, '').replace(/\/$/, '').toLowerCase(), d.ASSET, d.DEP, d.DEPUNA ?? null, d.LNLSNET, d.NETINC, two(d.ROA), two(d.ROE), two(d.NIMY), two(d.EEFFR), two(d.RBC1AAJ), two(d.RBCRWAJ), two(d.NCLNLSR), two(d.NTLNLSR), d.OFFTOT, d.NUMEMP]; });
  // The failure list comes back in the order of the search index, so it is sorted by date here.
  const failures = failed.data.map(({data: d}) => { const [m, day, y] = d.FAILDATE.split('/'); return [`${y}-${m.padStart(2, '0')}-${day.padStart(2, '0')}`, title(d.NAME), title(d.CITYST).replace(/, (\w\w)$/, (_, x) => ', ' + x.toUpperCase()), d.QBFASSET, d.COST ?? null]; }).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 25);
  if (rows.length < 3000) throw Error(`FDIC: only ${rows.length} banks`); return {version: 1, asOf: isoDate(latest), source: 'FDIC BankFind Suite', columns: BANK_COLUMNS, rows, failures};
}

/* Every federally insured credit union, from the quarterly call report file. Amounts in USD. */
const UNION_COLUMNS = ['id', 'name', 'city', 'state', 'assets', 'deposits', 'loans', 'members', 'income', 'roa', 'capital', 'badLoans'];
function csv(text) { const out = []; let row = [], cell = '', quoted = false; for (let i = 0; i < text.length; i++) { const c = text[i]; if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; } else if (c === '"') quoted = true; else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell.replace(/\r$/, '')); out.push(row); row = []; cell = ''; } else cell += c; } if (cell || row.length) { row.push(cell); out.push(row); } return out; }
const records = text => { const [head, ...rows] = csv(text), keys = head.map(h => h.trim().toUpperCase()); return rows.filter(r => r.length === keys.length).map(r => Object.fromEntries(keys.map((k, i) => [k, r[i].trim()]))); };
const title = s => s.toLowerCase().replace(/(^|[\s\-/&.(])([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/\b(Of|And|The|For|In|At)\b/g, (w, _, i) => i ? w.toLowerCase() : w).replace(/\b(Fcu|Cu|Usa|Us|Ibew|Afl-Cio|Tva|Usps|Nasa|Uaw|Aes|Dte|Ii|Iii)\b/gi, w => w.toUpperCase()).replace(/\b[b-df-hj-np-tv-xz]{2,4}\b/gi, w => /^(ltd|st|ft|dr|mt|mfg|mgmt|bros|sch|schl|nd|rd|th|s)$/i.test(w) ? w : w.toUpperCase());
function unionRows(profile, first, second, quarter) {
  const a = new Map(first.map(r => [r.CU_NUMBER, r])), b = new Map(second.map(r => [r.CU_NUMBER, r])), n = v => v === '' || v == null ? null : +v;
  return profile.map(p => { const x = a.get(p.CU_NUMBER), y = b.get(p.CU_NUMBER); if (!x || !y) return null; const assets = n(x.ACCT_010), loans = n(x.ACCT_025B), income = n(y.ACCT_661A), worth = n(y.ACCT_997); if (!assets) return null; return [+p.CU_NUMBER, title(p.CU_NAME), title(p.CITY), p.STATE, assets, n(x.ACCT_018), loans, n(x.ACCT_083), income, income === null ? null : two(income * 4 / quarter / assets * 100), worth === null ? null : two(worth / assets * 100), loans ? two((n(x.ACCT_041B) || 0) / loans * 100) : null]; }).filter(Boolean).sort((x, y) => y[4] - x[4]);
}
async function unions(o = {}) {
  const now = new Date(o.now || Date.now()); let q = Math.floor(now.getUTCMonth() / 3), y = now.getUTCFullYear(), file = null, tag; if (!q) { q = 4; y--; }
  for (let k = 0; k < 4 && !file; k++) { tag = `${y}-${String(q * 3).padStart(2, '0')}`; file = await open(`https://ncua.gov/files/publications/analysis/call-report-data-${tag}.zip`, {...o, type: 'file', ok404: true}); if (!file) { q--; if (!q) { q = 4; y--; } } }
  if (!file) throw Error('NCUA: no call report file found');
  const zip = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ncua-')), 'report.zip'); fs.writeFileSync(zip, file); const read = f => records(execFileSync('unzip', ['-p', zip, f], {maxBuffer: 1 << 28}).toString('latin1'));
  const rows = unionRows(read('FOICU.txt'), read('FS220.txt'), read('FS220A.txt'), q); if (rows.length < 3000) throw Error(`NCUA: only ${rows.length} credit unions`);
  return {version: 1, asOf: new Date(Date.UTC(y, q * 3, 0)).toISOString().slice(0, 10), source: 'NCUA quarterly call reports', columns: UNION_COLUMNS, rows};
}

/* Hedge funds in total and by strategy, from the reports large funds file with the SEC (Form PF). No single fund is identified. */
const STRATEGIES = {EQUITY: 'Equity', CREDIT: 'Credit', MACRO: 'Macro', MULTI: 'Multi-strategy', EVENT: 'Event-driven', RV: 'Relative value', FUTURES: 'Managed futures', FOF: 'Fund of funds', OTHER: 'Other'};
const HEDGE = {ALLQHF_COUNT: 'count', ALLQHF_GAV_SUM: 'gross', ALLQHF_NAV_SUM: 'net', ALLQHF_GNE_SUM: 'notional', ALLQHF_GAVN10_LEVERAGERATIO_AVERAGE: 'top10', ALLQHF_GAVN11TO50_LEVERAGERATIO_AVERAGE: 'next40', ALLQHF_GAVN51_LEVERAGERATIO_AVERAGE: 'rest', ALLQHF_GAVN10_GAV_SHARE: 'top10share', ALLQHF_PORTFOLIOLIQUIDITYLE7_SUM: 'sell7', ALLQHF_INVESTORLIQUIDITYLE7_SUM: 'redeem7', ALLQHF_FINANCINGLIQUIDITYLE7_SUM: 'loan7'};
async function hedge(o = {}) {
  const base = 'https://data.financialresearch.gov/hf/v1/', all = new Map((await open(base + 'metadata/mnemonics?dataset=fpf', o)).map(x => [x.mnemonic, x.series_name])), want = Object.keys(HEDGE).map(k => 'FPF-' + k);
  const strategies = Object.keys(STRATEGIES).filter(s => all.has(`FPF-STRATEGY_${s}_GAV_SUM`)); for (const s of strategies) want.push(...['COUNT', 'GAV_SUM', 'NAV_SUM', 'LEVERAGERATIO_GAVWMEAN'].map(x => `FPF-STRATEGY_${s}_${x}`));
  const list = want.filter(m => all.has(m)), got = {}; for (let i = 0; i < list.length; i += 12) Object.assign(got, await open(`${base}series/multifull?mnemonics=${list.slice(i, i + 12)}`, o));
  const points = m => (got[m]?.timeseries?.aggregation || []).filter(p => Number.isFinite(p[1])).map(([d, v]) => [d, near(v, 5)]), total = {}; for (const [k, name] of Object.entries(HEDGE)) { const p = points('FPF-' + k); if (p.length) total[name] = p; }
  if (!(total.gross?.length > 20 && total.net?.length > 20)) throw Error('OFR: the main hedge fund series are missing');
  return {version: 1, asOf: total.gross.at(-1)[0], source: 'Office of Financial Research, Hedge Fund Monitor (SEC Form PF)', total, strategies: Object.fromEntries(strategies.map(s => [STRATEGIES[s], {count: points(`FPF-STRATEGY_${s}_COUNT`), gross: points(`FPF-STRATEGY_${s}_GAV_SUM`), net: points(`FPF-STRATEGY_${s}_NAV_SUM`), leverage: points(`FPF-STRATEGY_${s}_LEVERAGERATIO_GAVWMEAN`)}]))};
}

/* Greenhouse gases released by large US facilities, added up by parent company and its share of ownership. Metric tons of CO2 equivalent.
 * Counts only what facilities release themselves. Fuel suppliers and CO2 from burning wood and other biomass are left out, as in EPA totals. */
const owners = text => String(text || '').split(';').map(s => s.trim()).filter(Boolean).map(s => { const m = s.match(/^(.*?)\s*\(\s*([\d.]*)\s*%\s*\)$/); return m ? {name: m[1].trim(), share: m[2] ? Math.min(1, m[2] / 100) : null} : {name: s, share: null}; });
const keyOf = name => name.toUpperCase().replace(/&/g, ' AND ').replace(/[.,'’]/g, '').replace(/\b(THE|INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|COS|COMPANIES|LLC|LP|LTD|PLC)\b/g, ' ').replace(/[^A-Z0-9]+/g, ' ').trim() || name.toUpperCase();
function companies(years, sectors, skipGas) {
  const all = new Map(), last = Math.max(...Object.keys(years).map(Number)), totals = {}, bySector = {}; let unnamed = 0;
  for (const [year, {facilities, facts}] of Object.entries(years)) {
    const own = new Map(); for (const f of facts) { if (!sectors[f.sector_id] || skipGas.has(f.gas_id) || !Number.isFinite(f.co2e_emission)) continue; const x = own.get(f.facility_id) || {total: 0, sectors: {}}; x.total += f.co2e_emission; x.sectors[f.sector_id] = (x.sectors[f.sector_id] || 0) + f.co2e_emission; own.set(f.facility_id, x); totals[year] = (totals[year] || 0) + f.co2e_emission; if (+year === last) bySector[f.sector_id] = (bySector[f.sector_id] || 0) + f.co2e_emission; }
    for (const f of facilities) { const x = own.get(f.facility_id); if (!x || x.total <= 0) continue; const list = owners(f.parent_company); if (!list.length) { unnamed += +year === last ? x.total : 0; continue; } const known = list.reduce((s, p) => s + (p.share ?? 0), 0), blank = list.filter(p => p.share === null).length;
      for (const p of list) { const share = p.share ?? Math.max(0, 1 - known) / blank; if (!share) continue; const k = keyOf(p.name), c = all.get(k) || {name: p.name, years: {}, sectors: {}, sites: []}; c.years[year] = (c.years[year] || 0) + x.total * share; if (+year === last) { c.name = p.name; c.sites.push([f.facility_name, f.state, Math.round(x.total * share)]); for (const [s, v] of Object.entries(x.sectors)) c.sectors[s] = (c.sectors[s] || 0) + v * share; } all.set(k, c); } }
  }
  const list = Object.keys(years).map(Number).sort(), rows = [...all.values()].filter(c => c.years[last] >= 1).sort((a, b) => b.years[last] - a.years[last]).map(c => [/[a-z]/.test(c.name) ? c.name : title(c.name), list.map(y => c.years[y] ? Math.round(c.years[y]) : null), c.sites.length, Object.entries(c.sectors).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([s, v]) => [+s, Math.round(v)]), c.sites.sort((a, b) => b[2] - a[2]).slice(0, 3)]);
  return {years: list, totals: Object.fromEntries(Object.entries(totals).map(([y, v]) => [y, Math.round(v)])), sectors: Object.fromEntries(Object.entries(bySector).map(([s, v]) => [s, [sectors[s], Math.round(v)]])), unnamed: Math.round(unnamed), rows};
}
async function emissions(o = {}) {
  const get = p => open('https://data.epa.gov/efservice/' + p + '/JSON', o), count = async y => (await get(`PUB_DIM_FACILITY/YEAR/${y}/COUNT`))[0].TOTALQUERYRESULTS; let last = new Date(o.now || Date.now()).getUTCFullYear() - 1; for (let k = 0; k < 6 && !await count(last); k++) last--;
  const sectors = Object.fromEntries((await get('PUB_DIM_SECTOR')).filter(s => s.sector_type === 'E').map(s => [s.sector_id, s.sector_name])), gases = await get('PUB_DIM_GHG'), skip = new Set(gases.filter(g => /biogenic/i.test(`${g.gas_name} ${g.gas_label} ${g.gas_code}`) || /BIOCO2/i.test(g.gas_code)).map(g => g.gas_id)); if (!skip.size) throw Error('EPA: the biogenic CO2 code was not found');
  const years = {}; for (let y = last - 4; y <= last; y++) { const [facilities, facts] = [await get(`PUB_DIM_FACILITY/YEAR/${y}`), await get(`PUB_FACTS_SECTOR_GHG_EMISSION/YEAR/${y}`)]; if (facilities.length < 5000 || facts.length < 15000) throw Error(`EPA: short answer for ${y}`); years[y] = {facilities, facts}; }
  return {version: 1, asOf: String(last), source: 'EPA Greenhouse Gas Reporting Program, Envirofacts', ...companies(years, sectors, skip)};
}
module.exports = {banks, unions, hedge, emissions, unionRows, records, companies, owners, keyOf, title, BANK_COLUMNS, UNION_COLUMNS};
