#!/usr/bin/env node
'use strict';
/* Annual company figures for the public Screener → fundamentals.json (fundamentals-data branch).
 * Source: SEC EDGAR XBRL frames, one request per reported concept and year for all filers. No key is needed. SEC asks for
 * a declared User-Agent and at most 10 requests a second; this sends about 1 a second, once a day.
 * Figures are as reported. Anything a company did not report in a standard US-GAAP tag stays missing.
 * Usage: node scripts/refresh-fundamentals.cjs <output-dir> [previous-dir] */
const fs = require('node:fs/promises'), path = require('node:path');
const AGENT = 'FYNX Finance World Research https://www.fynxfinanceworld.com/contact.html';
const MAX_AGE = 22 * 3600000;
const finite = v => typeof v === 'number' && Number.isFinite(v);
const frame = payload => new Map((payload?.data || []).filter(r => Number.isInteger(r.cik) && finite(r.val)).map(r => [r.cik, r.val]));
// First listed tag wins, so a company is never double counted across alternative tags.
const REVENUE = ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'SalesRevenueNet'];
const DIVIDENDS = ['PaymentsOfDividendsCommonStock', 'PaymentsOfDividends'];
const first = (maps, cik) => { for (const m of maps) if (m.has(cik)) return m.get(cik); return null; };

function combine({tickers, revenue, revenuePrior, netIncome, equity, debtLong, debtCurrent, debtTotal, dividends}) {
  const companies = {};
  for (const t of Object.values(tickers || {})) {
    const cik = Number(t.cik_str), symbol = String(t.ticker || '').toUpperCase();
    if (!/^[A-Z][A-Z.\-]{0,9}$/.test(symbol)) continue;
    // Use the same revenue tag in both years; a tag change would look like growth.
    const i = revenue.findIndex(m => m.has(cik)), now = i < 0 ? null : revenue[i].get(cik), prior = i < 0 ? null : revenuePrior[i].get(cik) ?? null;
    const long = debtLong.get(cik), debt = finite(long) ? long + (debtCurrent.get(cik) || 0) : debtTotal.get(cik) ?? null;
    const row = {cik, revenue: now, revenuePrior: prior, netIncome: netIncome.get(cik) ?? null, equity: equity.get(cik) ?? null, debt, dividends: first(dividends, cik)};
    // A profit filed in the wrong unit is left out; same rule as assets/js/desk/screener-core.js.
    if (Math.abs(row.netIncome) > 1e10 && Math.abs(row.netIncome) > 5 * Math.max(row.revenue || 0, Math.abs(row.equity || 0))) row.netIncome = null;
    if ([row.revenue, row.netIncome, row.equity].some(finite)) companies[symbol.replace('-', '.')] = companies[symbol] = row;
  }
  return companies;
}
async function build(fetcher = fetch, now = Date.now(), pause = 900) {
  const d = new Date(now), year = d.getUTCMonth() >= 3 ? d.getUTCFullYear() - 1 : d.getUTCFullYear() - 2; // most 10-Ks are in by April
  const get = async url => { const r = await fetcher(url, {headers: {'User-Agent': AGENT, Accept: 'application/json'}, signal: AbortSignal.timeout(60000)}); if (!r.ok) throw Object.assign(new Error('SEC HTTP ' + r.status), {status: r.status}); await new Promise(f => setTimeout(f, pause)); return r.json(); };
  // 404 means nobody used that tag in the period. Any other failure stops the run, so partial data is never published.
  const load = async (tag, period) => { try { return frame(await get(`https://data.sec.gov/api/xbrl/frames/us-gaap/${tag}/USD/${period}.json`)); } catch (e) { if (e.status === 404) return new Map(); throw e; } };
  const all = async (tags, period) => { const out = []; for (const t of tags) out.push(await load(t, period)); return out; };
  const y = `CY${year}`, end = `CY${year}Q4I`;
  const companies = combine({tickers: await get('https://www.sec.gov/files/company_tickers.json'), revenue: await all(REVENUE, y), revenuePrior: await all(REVENUE, `CY${year - 1}`),
    netIncome: await load('NetIncomeLoss', y), equity: await load('StockholdersEquity', end), debtLong: await load('LongTermDebtNoncurrent', end), debtCurrent: await load('LongTermDebtCurrent', end), debtTotal: await load('LongTermDebt', end), dividends: await all(DIVIDENDS, y)});
  if (Object.keys(companies).length < 1000) throw new Error('Too few companies returned; keeping the previous file');
  return {version: 1, generatedAt: new Date(now).toISOString(), year, source: 'SEC EDGAR XBRL frames (annual reports)', sourceURL: 'https://www.sec.gov/search-filings/edgar-application-programming-interfaces', companies};
}
async function main() {
  const [outDir, prevDir] = process.argv.slice(2); if (!outDir) throw new Error('Usage: refresh-fundamentals.cjs <output-dir> [previous-dir]');
  await fs.mkdir(outDir, {recursive: true});
  let prev = null; try { prev = JSON.parse(await fs.readFile(path.join(prevDir, 'fundamentals.json'), 'utf8')); } catch (_) {}
  let next = prev;
  if (!prev || Date.now() - Date.parse(prev.generatedAt) > MAX_AGE) try { next = await build(); } catch (e) { console.warn('[fundamentals]', e.message); }
  if (next) await fs.writeFile(path.join(outDir, 'fundamentals.json'), JSON.stringify(next) + '\n');
  console.log('[fundamentals]', next ? Object.keys(next.companies).length : 0, 'companies');
}
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = {combine, frame, build};
