#!/usr/bin/env node
'use strict';
/* Records FYNX research scores for the tracked list (the Terminal catalog's US stocks) into the public, append-only
 * history file read by the Terminal RATE page.
 *
 *   node scripts/refresh-ratings.cjs [output=assets/data/research/ratings.json]
 *
 * Uses the same read-only research service as the Terminal (SEC EDGAR company facts, adjusted Yahoo closes), so no key,
 * account or paid API is involved. A snapshot is appended only when a score, factor or filing changes, or weekly.
 * Existing entries are never edited or removed; the script refuses to write a file that would lose any entry.
 * A failed company keeps its history and records the error; the run fails only if every company fails. */
const fs = require('node:fs');
const path = require('node:path');
const R = require('../assets/js/terminal/ratings-core.js');
const C = require('../backend/research-core.cjs');
const {createResearchService} = require('../backend/research-data.cjs');

const OUT = path.resolve(process.argv[2] || path.join(__dirname, '..', 'assets/data/research/ratings.json'));
const UNIVERSE = C.catalog.filter(c => c.group === 'Stocks').map(c => c.symbol);

function readExisting(file) {
  if (!fs.existsSync(file)) return {ratings: {}};
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!data || typeof data.ratings !== 'object' || Array.isArray(data.ratings)) throw new Error(`${file} is not a ratings history file.`);
  return data;
}
const bars = d => (d?.bars || []).map(b => ({date: b.date, close: b.close}));
const secTicker = s => s.replace('-', '.');

function assertAppendOnly(before, after) {
  for (const [sym, v] of Object.entries(before.ratings || {})) {
    const a = v.history || [], b = after.ratings?.[sym]?.history || [];
    if (b.length < a.length || a.some((e, i) => JSON.stringify(e) !== JSON.stringify(b[i]))) throw new Error(`Refusing to write: history for ${sym} would change or lose entries.`);
  }
}

async function main({service = createResearchService(), now = Date.now(), out = OUT, log = console.log} = {}) {
  const before = readExisting(out), next = JSON.parse(JSON.stringify(before));
  next.ratings = next.ratings || {};
  const dir = (await service.query({action: 'directory'})).companies;
  let spy = []; try { spy = bars(await service.query({action: 'history', symbol: 'SPY'})); } catch (e) { log(`SPY history unavailable: ${e.message}`); }
  let ok = 0, appended = 0;
  for (const sym of UNIVERSE) {
    const entry = next.ratings[sym] || (next.ratings[sym] = {history: []});
    try {
      const co = dir.find(c => String(c.symbol).split(/\s*,\s*/).includes(secTicker(sym)) || String(c.symbol).split(/\s*,\s*/).includes(sym));
      if (!co) throw new Error('Not found in the SEC company directory');
      const [fin, hist] = await Promise.all([service.query({action: 'financials', cik: co.cik}), service.query({action: 'history', symbol: sym}).catch(() => null)]);
      const r = R.rate({fin, closes: bars(hist), spy, symbol: sym, now});
      const res = R.appendHistory(entry.history, R.snapshot(r));
      Object.assign(entry, {name: r.name, cik: r.cik, lastChecked: new Date(now).toISOString(), lastError: undefined, history: res.history});
      ok++; if (res.added) appended++;
      log(`${sym.padEnd(6)} ${r.overall ?? 'withheld'}${res.added ? '  (recorded)' : ''}`);
    } catch (e) {
      Object.assign(entry, {lastChecked: new Date(now).toISOString(), lastError: String(e.message || e).slice(0, 200)});
      log(`${sym.padEnd(6)} error: ${entry.lastError}`);
    }
  }
  if (!ok) throw new Error('No company could be rated; history left unchanged.');
  Object.assign(next, {schema: 1, generatedAt: new Date(now).toISOString(), methodology: R.VERSION, universe: UNIVERSE,
    note: 'FYNX research score history. Append-only: entries are never edited or removed. Educational research, not investment advice.'});
  assertAppendOnly(before, next);
  fs.mkdirSync(path.dirname(out), {recursive: true});
  fs.writeFileSync(out, JSON.stringify(next, null, 1) + '\n');
  log(`Rated ${ok}/${UNIVERSE.length}; ${appended} new history entr${appended === 1 ? 'y' : 'ies'} → ${path.relative(process.cwd(), out)}`);
  return {ok, appended};
}

if (require.main === module) main().catch(e => { console.error(e.message || e); process.exit(1); });
module.exports = {main, assertAppendOnly, UNIVERSE};
