'use strict';
// US housing indicators for the Real Estate pages, from FRED's public CSV download (no API key). FRED does not
// allow cross-origin browser requests, so the hourly world-data job publishes them as housing.json.
// Each series refreshes at most every 12 hours; a series that cannot be fetched keeps its previous values.
const fs = require('node:fs');
const path = require('node:path');

const SERIES = [
  {id: 'MORTGAGE30US', label: '30-year fixed mortgage rate', unit: 'percent', frequency: 'Weekly', source: 'Freddie Mac Primary Mortgage Market Survey'},
  {id: 'MORTGAGE15US', label: '15-year fixed mortgage rate', unit: 'percent', frequency: 'Weekly', source: 'Freddie Mac Primary Mortgage Market Survey'},
  {id: 'MSPUS', label: 'Median sales price of houses sold', unit: 'usd', frequency: 'Quarterly', source: 'U.S. Census Bureau and HUD'},
  {id: 'USSTHPI', label: 'House price index (all transactions)', unit: 'index', frequency: 'Quarterly', source: 'Federal Housing Finance Agency', base: '1980 Q1 = 100'},
  {id: 'HOUST', label: 'Housing starts', unit: 'thousand-saar', frequency: 'Monthly', source: 'U.S. Census Bureau and HUD'},
  {id: 'PERMIT', label: 'Building permits', unit: 'thousand-saar', frequency: 'Monthly', source: 'U.S. Census Bureau and HUD'},
  {id: 'MSACSR', label: 'Months’ supply of new houses', unit: 'months', frequency: 'Monthly', source: 'U.S. Census Bureau and HUD'},
  {id: 'RRVRUSQ156N', label: 'Rental vacancy rate', unit: 'percent', frequency: 'Quarterly', source: 'U.S. Census Bureau'},
  {id: 'CUSR0000SEHA', label: 'Rent of primary residence (CPI)', unit: 'index', frequency: 'Monthly', source: 'U.S. Bureau of Labor Statistics', base: '1982–84 = 100'}
];
const START = '2016-01-01';
const MAX_AGE = 12 * 3600e3;

function parseCsv(text, id) {
  const lines = String(text).trim().split(/\r?\n/);
  if (!/^observation_date,|^DATE,/i.test(lines[0] || '') || !lines[0].includes(id)) throw Error(id + ': unexpected CSV header');
  const points = [];
  for (const line of lines.slice(1)) {
    const [date, raw] = line.split(',');
    const value = Number(raw);
    // FRED marks missing observations with "." or an empty cell.
    if (/^\d{4}-\d\d-\d\d$/.test(date) && raw !== '' && raw !== '.' && Number.isFinite(value)) points.push([date, value]);
  }
  if (points.length < 4) throw Error(id + ': too few observations');
  return points;
}

function readPrevious(file) {
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (data && data.series && typeof data.series === 'object') return data;
  } catch { /* first run or missing branch file */ }
  return null;
}

async function refresh(target, previousFile, request = fetch, sleep = ms => new Promise(r => setTimeout(r, ms))) {
  const previous = readPrevious(previousFile) || readPrevious(path.join(__dirname, '../assets/world/housing.json')) || {series: {}};
  const out = {source: 'FRED, Federal Reserve Bank of St. Louis', location: 'United States', fetchedAt: new Date().toISOString(), series: {}};
  let fetched = 0, kept = 0;
  for (const s of SERIES) {
    const old = previous.series[s.id];
    if (old && old.points?.length && Date.now() - Date.parse(old.fetchedAt || 0) < MAX_AGE) { out.series[s.id] = old; kept++; continue; }
    let points = null, error = null;
    for (let attempt = 0; attempt < 3 && !points; attempt++) {
      if (fetched + attempt) await sleep(attempt ? 8000 : 2500); // FRED rate-limits bursts
      try {
        const res = await request(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${s.id}&cosd=${START}`, {
          headers: {Accept: 'text/csv', 'User-Agent': 'FYNXNews/1.0 (+https://fynxnews.com/news/real-estate)'}, signal: AbortSignal.timeout(20000)});
        if (!res.ok) throw Error(s.id + ': HTTP ' + res.status);
        points = parseCsv(await res.text(), s.id);
      } catch (e) { error = e; }
    }
    fetched++;
    if (points) out.series[s.id] = {...s, url: 'https://fred.stlouisfed.org/series/' + s.id, fetchedAt: new Date().toISOString(), points};
    else if (old) { out.series[s.id] = {...old, stale: true}; kept++; console.warn(`::warning::${error.message}. Keeping ${s.id} from ${old.fetchedAt}`); }
    else console.warn(`::warning::${error.message}. ${s.id} is not available yet`);
  }
  if (!Object.keys(out.series).length) throw Error('No housing series available');
  fs.writeFileSync(target, JSON.stringify(out) + '\n');
  return {fetched, kept, series: Object.keys(out.series).length};
}

module.exports = {SERIES, parseCsv, refresh};
if (require.main === module) {
  const [target, previous] = process.argv.slice(2);
  refresh(target, previous).then(r => console.log('housing', JSON.stringify(r))).catch(e => { console.error(e.message); process.exit(1); });
}
