#!/usr/bin/env node
'use strict';
/* Publishes private.json (SEC Form D funding rounds, last 30 days) and ipos.json (Nasdaq IPO calendar) for the Terminal's
 * PRIVATE and IPOCAL pages. Usage: node scripts/refresh-private-markets.cjs <out-dir> [previous-dir]
 *
 * Form D: the filing index that Market Discovery already publishes lists each notice; this job reads the notice itself, a
 * few per second as SEC asks, and keeps what it has read, so a normal day adds only new notices. The people named in a
 * notice are never stored. A good snapshot is never replaced by an empty or much smaller one. */
const fs = require('node:fs/promises'), path = require('node:path');
const {formD, formDURL} = require('../backend/statements-core.cjs');
const DAY = 86400000, KEEP = 30, MAX = 700, AGENT = 'FYNX Finance World Research (+https://www.fynxfinanceworld.com/contact)';
const INDEX = 'https://raw.githubusercontent.com/elhamamini1/FYNX-web/market-discovery-data/filings.json';
const FIELDS = ['cik', 'accession', 'filed', 'name', 'state', 'founded', 'industry', 'fund', 'security', 'offered', 'indefinite', 'sold', 'investors', 'firstSale'];
const wait = ms => new Promise(r => setTimeout(r, ms)), iso = t => new Date(t).toISOString().slice(0, 10), finite = v => typeof v === 'number' && Number.isFinite(v);
async function get(url, headers = {}) { const r = await fetch(url, {signal: AbortSignal.timeout(20000), headers: {'User-Agent': AGENT, ...headers}}); if (!r.ok) throw Object.assign(Error(new URL(url).hostname + ' HTTP ' + r.status), {status: r.status}); return r; }

const pack = (r, row) => { const o = {...r, ...row, fund: r.fund ? 1 : 0, indefinite: r.indefinite ? 1 : 0, security: r.security.join(', ')}; return FIELDS.map(k => o[k] ?? null); };
/* Amendments repeat a round, so only first notices (form D) are read. index = {days: {date: [[cik, name, form, group, accession]]}} */
function pending(index, have, limit = MAX) {
  const out = [], seen = new Set(have);
  for (const day of Object.keys(index.days || {}).sort().reverse()) {
    for (const [cik, name, form, , accession] of index.days[day]) {
      if (form !== 'D' || seen.has(accession) || !/^\d{10}-\d{2}-\d{6}$/.test(accession)) continue;
      seen.add(accession);
      out.push({cik, name, accession, filed: day});
    }
  }
  return out.slice(0, limit);
}
async function rounds(index, prev, now, read, pause = 220) {
  const since = iso(now - KEEP * DAY), prior = prev?.fields?.join() === FIELDS.join() ? prev.rounds : [];
  const kept = [...new Map(prior.filter(r => r[2] >= since).map(r => [r[1], r])).values()];
  const todo = pending(index, kept.map(r => r[1])), added = [];
  let failed = 0, streak = 0;
  for (const t of todo) { try { const r = formD(await read(formDURL(t.cik, t.accession))); if (r && !r.amendment && !r.merger) added.push(pack(r, {cik: r.cik, accession: t.accession, filed: t.filed})); streak = 0; } catch (e) { failed++; if (++streak >= 5 || e.status === 403 || e.status === 429) { console.warn('SEC stopped answering:', e.message); break; } } await wait(pause); }
  const list = [...kept, ...added].sort((a, b) => b[2].localeCompare(a[2]) || (b[11] || 0) - (a[11] || 0)); if (!list.length) throw Error('No Form D notices were read');
  console.log(`Form D: ${added.length} new, ${kept.length} kept, ${failed} failed, ${todo.length} waiting`);
  return {version: 1, generatedAt: new Date(now).toISOString(), stale: Boolean(failed), from: list.at(-1)[2], fields: FIELDS, rounds: list, source: 'SEC EDGAR Form D notices'};
}
const money = t => { const n = Number(String(t ?? '').replace(/[$,]/g, '')); return t && finite(n) && n > 0 ? n : null; };
const usDay = t => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t || ''); return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : null; };
function ipoMonth(data) {
  const d = data?.data; if (!d || !('priced' in d)) throw Error('Unexpected IPO calendar');
  const row = (r, k) => ({id: String(r.dealID || ''), symbol: /^[A-Z.]{1,8}$/.test(r.proposedTickerSymbol || '') ? r.proposedTickerSymbol : null, name: String(r.companyName || '').slice(0, 120), exchange: r.proposedExchange ? String(r.proposedExchange).slice(0, 40) : null, price: /^[\d.\-]{1,15}$/.test(r.proposedSharePrice || '') ? r.proposedSharePrice : null, date: usDay(r[k]), amount: money(r.dollarValueOfSharesOffered)});
  const take = (rows, k) => (rows || []).map(r => row(r, k)).filter(r => r.name && r.date);
  return {priced: take(d.priced?.rows, 'pricedDate'), upcoming: take(d.upcoming?.upcomingTable?.rows, 'expectedPriceDate'), filed: take(d.filed?.rows, 'filedDate')};
}
async function ipos(now, read) {
  const months = [-2, -1, 0, 1].map(k => { const d = new Date(now); return iso(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + k, 1)).slice(0, 7); }), all = {priced: new Map(), upcoming: new Map(), filed: new Map()}; let ok = 0;
  for (const m of months) { try { const r = ipoMonth(JSON.parse(await read('https://api.nasdaq.com/api/ipo/calendar?date=' + m, {Accept: 'application/json, text/plain, */*', Origin: 'https://www.nasdaq.com', Referer: 'https://www.nasdaq.com/'}))); ok++; for (const k in all) r[k].forEach(x => all[k].set(x.id || x.name, x)); } catch (e) { console.warn('IPO calendar', m, e.message); } }
  if (!ok) throw Error('IPO calendar unavailable'); const today = iso(now); all.priced.forEach((_, id) => { all.filed.delete(id); all.upcoming.delete(id); });
  const down = (a, b) => b.date.localeCompare(a.date); return {version: 1, generatedAt: new Date(now).toISOString(), from: months[0] + '-01', priced: [...all.priced.values()].sort(down), upcoming: [...all.upcoming.values()].filter(x => x.date >= today).sort((a, b) => a.date.localeCompare(b.date)), filed: [...all.filed.values()].sort(down), source: 'Nasdaq IPO calendar'};
}
module.exports = {FIELDS, pending, rounds, ipoMonth, ipos, pack};
if (require.main === module) (async () => {
  const [out, prevDir] = process.argv.slice(2); if (!out) throw Error('Give an output folder'); await fs.mkdir(out, {recursive: true}); const now = Date.now(), text = async (u, h) => (await get(u, h)).text();
  const old = async f => { try { return JSON.parse(await fs.readFile(path.join(prevDir, f), 'utf8')); } catch (_) { return null; } }; let wrote = 0;
  const step = async (file, make, size) => { const prev = prevDir ? await old(file) : null; try { const next = await make(prev); if (prev && size(next) < size(prev) * 0.5) throw Error('Much smaller than the last good snapshot'); await fs.writeFile(path.join(out, file), JSON.stringify(next)); wrote++; } catch (e) { console.warn(file, e.message); if (prev) { await fs.writeFile(path.join(out, file), JSON.stringify({...prev, stale: true})); } } };
  await step('private.json', async prev => rounds(JSON.parse(await text(INDEX)), prev, now, text), d => d.rounds.length);
  await step('ipos.json', () => ipos(now, text), d => d.priced.length + d.filed.length);
  if (!wrote) { console.error('No source answered'); process.exitCode = 1; }
})().catch(e => { console.error(e); process.exit(1); });
