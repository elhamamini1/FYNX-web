#!/usr/bin/env node
'use strict';
/* Data for /public-finance and /financial-system. No key, no paid plan.
 * us.json: series published by US government agencies and the Federal Reserve, from FRED CSV downloads.
 * world-<page>.json: World Bank indicators (CC BY 4.0) for every country since 1980, because the World Bank service can take over ten seconds.
 * A series that fails keeps its last good copy, marked stale. Nothing is estimated.
 * Usage: node scripts/refresh-finance-data.cjs <output folder> [previous folder]   (add --titles to print each FRED title for review) */
const fs = require('node:fs');
const path = require('node:path');
const {parseCsv} = require('./refresh-housing.cjs'), sets = require('../content/country-data.cjs');
// id: [name, unit, how often, publisher, years kept]
const SERIES = {
  GFDEBTN: ['Federal debt', 'USD millions', 'Quarterly', 'US Treasury', 40], GFDEGDQ188S: ['Federal debt, share of GDP', '%', 'Quarterly', 'OMB and St. Louis Fed', 40], MTSDS133FMS: ['Monthly surplus or deficit', 'USD millions', 'Monthly', 'US Treasury', 15], MTSR133FMS: ['Federal receipts', 'USD millions', 'Monthly', 'US Treasury', 15], MTSO133FMS: ['Federal outlays', 'USD millions', 'Monthly', 'US Treasury', 15], A091RC1Q027SBEA: ['Federal interest payments', 'USD billions a year', 'Quarterly', 'Bureau of Economic Analysis', 40], FYFSGDA188S: ['Yearly surplus or deficit, share of GDP', '%', 'Yearly', 'OMB and St. Louis Fed', 60],
  WALCL: ['Federal Reserve total assets', 'USD millions', 'Weekly', 'Federal Reserve', 20], RRPONTSYD: ['Overnight reverse repo', 'USD billions', 'Daily', 'New York Fed', 8], M1SL: ['Money supply M1', 'USD billions', 'Monthly', 'Federal Reserve', 40], M2SL: ['Money supply M2', 'USD billions', 'Monthly', 'Federal Reserve', 40], BOGMBASE: ['Monetary base', 'USD billions', 'Monthly', 'Federal Reserve', 40], FEDFUNDS: ['Federal funds rate, monthly average', '%', 'Monthly', 'Federal Reserve', 60], IORB: ['Interest on reserve balances', '%', 'Daily', 'Federal Reserve', 6], DPRIME: ['Bank prime loan rate', '%', 'Daily', 'Federal Reserve', 15], DTB3: ['3-month Treasury bill', '%', 'Daily', 'Federal Reserve', 15], DCPF3M: ['3-month financial commercial paper', '%', 'Daily', 'Federal Reserve', 15],
  DPSACBW027SBOG: ['Deposits at commercial banks', 'USD billions', 'Weekly', 'Federal Reserve', 25], TOTLL: ['Loans at commercial banks', 'USD billions', 'Weekly', 'Federal Reserve', 25], TLAACBW027SBOG: ['Assets of commercial banks', 'USD billions', 'Weekly', 'Federal Reserve', 25], DRALACBS: ['Late payments, all loans', '%', 'Quarterly', 'Federal Reserve', 40], DRCCLACBS: ['Late payments, credit cards', '%', 'Quarterly', 'Federal Reserve', 40], CORCCACBS: ['Credit card balances written off', '%', 'Quarterly', 'Federal Reserve', 40], TERMCBCCALLNS: ['Credit card interest rate', '%', 'Quarterly', 'Federal Reserve', 40],
  DCOILWTICO: ['Crude oil, WTI', 'USD a barrel', 'Daily', 'Energy Information Administration', 20], DCOILBRENTEU: ['Crude oil, Brent', 'USD a barrel', 'Daily', 'Energy Information Administration', 20], DHHNGSP: ['Natural gas, Henry Hub', 'USD per million BTU', 'Daily', 'Energy Information Administration', 20], GASREGW: ['Gasoline, US average', 'USD a gallon', 'Weekly', 'Energy Information Administration', 25], GASDESW: ['Diesel, US average', 'USD a gallon', 'Weekly', 'Energy Information Administration', 25], DJFUELUSGULF: ['Jet fuel, Gulf Coast', 'USD a gallon', 'Daily', 'Energy Information Administration', 20], DPROPANEMBTX: ['Propane, Mont Belvieu', 'USD a gallon', 'Daily', 'Energy Information Administration', 20], APU000072610: ['Electricity, US city average', 'USD a kWh', 'Monthly', 'Bureau of Labor Statistics', 40],
  WPU051: ['Coal', 'index', 'Monthly', 'Bureau of Labor Statistics', 30], WPU0121: ['Wheat', 'index', 'Monthly', 'Bureau of Labor Statistics', 40], WPU012202: ['Corn', 'index', 'Monthly', 'Bureau of Labor Statistics', 40], WPU0131: ['Cattle', 'index', 'Monthly', 'Bureau of Labor Statistics', 40], WPU101: ['Iron and steel', 'index', 'Monthly', 'Bureau of Labor Statistics', 40], WPU102: ['Nonferrous metals', 'index', 'Monthly', 'Bureau of Labor Statistics', 40], WPU081: ['Lumber', 'index', 'Monthly', 'Bureau of Labor Statistics', 40]
};
const wait = ms => new Promise(r => setTimeout(r, ms)), agent = 'FYNXNews/1.0 (+https://fynxnews.com/contact)';
/* Older daily and weekly points are thinned to one a month, so the file stays small. The last two years keep every point. */
function thin(points, now = Date.now()) { const cut = new Date(now - 2 * 365.25 * 864e5).toISOString().slice(0, 10), out = []; for (let i = 0; i < points.length; i++) { const [d] = points[i], next = points[i + 1]; if (d >= cut || !next || next[0].slice(0, 7) !== d.slice(0, 7)) out.push(points[i]); } return out; }
async function collect(previous, {request = fetch, sleep = wait, now = Date.now()} = {}) {
  const series = {}; let good = 0;
  for (const [id, [name, unit, every, publisher, years]] of Object.entries(SERIES)) {
    const old = previous?.series?.[id], start = `${new Date(now).getUTCFullYear() - years}-01-01`; let points = null, problem = '';
    for (let n = 0; n < 3 && !points; n++) { await sleep(n ? 8000 : 1500); try { const r = await request(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=${start}`, {headers: {Accept: 'text/csv', 'User-Agent': agent}, signal: AbortSignal.timeout(25000)}); if (!r.ok) throw Error('HTTP ' + r.status); points = thin(parseCsv(await r.text(), id), now); } catch (e) { problem = e.message; } }
    // Never replace a good series with an older or much shorter one.
    if (points && old && (points.at(-1)[0] < old.points.at(-1)[0] || points.length < old.points.length * .7)) { problem = 'shorter than the copy already published'; points = null; }
    if (points) { good++; series[id] = {name, unit, every, publisher, url: 'https://fred.stlouisfed.org/series/' + id, retrieved: new Date(now).toISOString(), points}; }
    else if (old) { series[id] = {...old, stale: true}; console.warn(`::warning::${id}: ${problem}. Keeping the copy from ${old.retrieved}.`); }
    else console.warn(`::warning::${id}: ${problem}. Not available.`);
  }
  if (good < Object.keys(SERIES).length / 2) throw Error(`Only ${good} series could be read. Nothing was published.`);
  return {version: 1, generatedAt: new Date(now).toISOString(), source: 'FRED, Federal Reserve Bank of St. Louis', series};
}
/* One value for each country and year, in year order. null means the country reported nothing. */
const FROM = 1980;
async function world(previous, {request = fetch, sleep = wait, now = Date.now()} = {}) {
  const get = async url => { let problem; for (let n = 0; n < 3; n++) { await sleep(n ? 6000 : 400); try { const r = await request('https://api.worldbank.org/v2/' + url, {headers: {'User-Agent': agent}, signal: AbortSignal.timeout(90000)}); if (!r.ok) throw Error('HTTP ' + r.status); const d = await r.json(); if (!Array.isArray(d[1]) || d[0].pages > 1) throw Error('incomplete answer'); return d; } catch (e) { problem = e; } } throw problem; };
  const year = new Date(now).getUTCFullYear(), places = Object.fromEntries((await get('country?format=json&per_page=400'))[1].filter(c => c.region?.id && c.region.id !== 'NA').map(c => [c.id, c.name])); if (Object.keys(places).length < 180) throw Error('Short country list');
  const done = {}, out = {};
  for (const [name, set] of Object.entries(sets)) {
    const series = {}; for (const code of [...Object.keys(set.series), ...(set.parts || []).flatMap(p => Object.keys(p[1]))]) {
      const old = previous?.[name]?.series?.[code]; let fresh = done[code];
      if (!fresh) try { const [meta, rows] = await get(`country/all/indicator/${code}?format=json&source=2&date=${FROM}:${year}&per_page=20000`), values = {}; let n = 0; for (const r of rows) if (places[r.countryiso3code] && Number.isFinite(r.value)) { (values[r.countryiso3code] ||= Array(year - FROM + 1).fill(null))[+r.date - FROM] = +r.value.toPrecision(5); n++; } if (n < 300 || (old && n < old.count * .7)) throw Error(`only ${n} values`); fresh = {updated: meta.lastupdated || null, retrieved: new Date(now).toISOString(), count: n, values}; }
      catch (e) { if (old) { fresh = {...old, stale: true}; console.warn(`::warning::${code}: ${e.message}. Keeping the last copy.`); } else console.warn(`::warning::${code}: ${e.message}. Not available.`); }
      if (fresh) series[code] = done[code] = fresh;
    }
    if (!series[set.pick]) throw Error(`${name}: the main series is missing`); out[name] = {version: 1, from: FROM, source: 'World Bank Open Data, CC BY 4.0', places, series};
  }
  return out;
}
async function titles() { for (const [id, [name]] of Object.entries(SERIES)) { await wait(1200); try { const h = await (await fetch('https://fred.stlouisfed.org/series/' + id, {headers: {'User-Agent': agent}})).text(); console.log(`${id} | ${name} | ${(h.match(/<title>([^<]*)/) || [])[1]?.trim()} | ${(h.match(/series-meta-value-units[^>]*>([^<]*)/) || [])[1]?.trim() || ''}`); } catch (e) { console.log(id, e.message); } } }
if (require.main === module) (async () => {
  const [dir, before] = process.argv.slice(2).filter(a => a !== '--titles'), old = f => { try { return JSON.parse(fs.readFileSync(path.join(before, f), 'utf8')); } catch (_) { return null; } }, save = (f, v) => { fs.writeFileSync(path.join(dir, f), JSON.stringify(v)); console.log(f, Math.round(fs.statSync(path.join(dir, f)).size / 1024) + ' KB'); }; fs.mkdirSync(dir, {recursive: true}); let failed = 0;
  // The two sources are independent: if one is down, the other is still published and the last copy stays.
  try { const all = await world(Object.fromEntries(Object.keys(sets).map(n => [n, old(`world-${n}.json`)]))); for (const [n, v] of Object.entries(all)) { save(`world-${n}.json`, v); for (const [c, s] of Object.entries(v.series)) console.log('  ', c, Object.keys(s.values).length, 'places', s.count, 'values', s.updated, s.stale ? 'STALE' : ''); } } catch (e) { failed++; console.warn('::warning::World Bank: ' + e.message); for (const n of Object.keys(sets)) { const o = old(`world-${n}.json`); if (o) save(`world-${n}.json`, o); } }
  try { const out = await collect(old('us.json')); save('us.json', out); for (const [id, s] of Object.entries(out.series)) console.log(id, s.points.length, s.points.at(-1).join(' '), s.stale ? 'STALE' : ''); } catch (e) { failed++; console.warn('::warning::FRED: ' + e.message); const o = old('us.json'); if (o) save('us.json', o); }
  if (failed === 2) throw Error('Neither source could be read.'); if (process.argv.includes('--titles')) await titles();
})().catch(e => { console.error(e.message); process.exit(1); });
module.exports = {SERIES, collect, thin, world};
