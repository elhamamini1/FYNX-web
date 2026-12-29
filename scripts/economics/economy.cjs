'use strict';

// Source files stay on the refresh runner. Only the selected observations and
// their provenance are returned. No API keys or third-party data aggregators.
const { execFileSync } = require('node:child_process');
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const BLS = 'https://api.bls.gov/publicAPI/v1/timeseries/data/';
const BEA = 'https://apps.bea.gov/national/Release/TXT/NipaData';
const DOL = 'https://oui.doleta.gov/unemploy/';
const CENSUS = 'https://www.census.gov/econ_getzippedfile/?programCode=';
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');

async function download(url, options = {}, maxBytes = 4 * 1024 * 1024) {
  const response = await fetch(url, {
    ...options, signal: AbortSignal.timeout(45000),
    headers: { 'User-Agent': 'FYNXFinanceWorld/1.0 (+https://www.fynxfinanceworld.com/)', ...options.headers }
  });
  if (!response.ok) throw Error('HTTP ' + response.status);
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.byteLength;
    if (bytes > maxBytes) throw Error('Unexpected file size');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, bytes);
}

function series(id, name, group, unit, frequency, source, url, description, points) {
  return { id, name, group, unit, frequency, source, url, description, points };
}

function sorted(rows) {
  return [...new Map(rows)].sort(([a], [b]) => a.localeCompare(b));
}

function monthIndex(date) {
  return Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
}

function difference(points, annual) {
  // Calendar lookups avoid treating two non-consecutive reports as adjacent.
  const values = new Map(points.map(([d, v]) => [monthIndex(d), v]));
  return points.flatMap(([date, current]) => {
    const base = values.get(monthIndex(date) - (annual ? 12 : 1));
    if (base === undefined || (annual && base <= 0)) return [];
    return [[date, annual ? +(100 * (current / base - 1)).toFixed(2) : current - base]];
  });
}

function sahmEstimate(points) {
  // Revised, seasonally adjusted data, not historical real-time vintages.
  // October 2025 was not surveyed. Never substitute an estimate for a month.
  const values = new Map(points.map(([d, v]) => [monthIndex(d), v]));
  const averages = new Map(), gaps = [];
  let count = 0;
  for (const [date, v] of points) {
    const t = monthIndex(date);
    if (!values.has(t - 1) || !values.has(t - 2)) continue;
    const mean = (v + values.get(t - 1) + values.get(t - 2)) / 3;
    averages.set(t, mean);
    if (t - monthIndex(points[0][0]) < 14) continue;
    const prior = Array.from({ length: 12 }, (_, i) => averages.get(t - i - 1)).filter(Number.isFinite);
    if (prior.length < 9) continue;
    count = prior.length;
    gaps.push([date, +(mean - Math.min(...prior)).toFixed(2)]);
  }
  return { gaps, count };
}

function parseBls(responses) {
  if (responses.some(r => r.status !== 'REQUEST_SUCCEEDED' || !Array.isArray(r.Results?.series))) {
    throw Error('BLS request was not fulfilled');
  }
  function observations(code) {
    return sorted(responses.flatMap(r => r.Results.series.find(s => s.seriesID === code)?.data ?? [])
      .filter(d => /^\d{4}$/.test(d.year) && /^M(0[1-9]|1[0-2])$/.test(d.period) && /^\d+(?:\.\d+)?$/.test(d.value))
      .map(d => [d.year + '-' + d.period.slice(1) + '-01', Number(d.value)]));
  }
  const unemployment = observations('LNS14000000');
  const { gaps, count } = sahmEstimate(unemployment);
  const source = 'U.S. Bureau of Labor Statistics';
  const calculated = source + ' · FYNX calculation';
  const link = code => 'https://data.bls.gov/timeseries/' + code;
  return [
    series('unemployment', 'Unemployment rate', 'Labor', '%', 'Monthly', source, link('LNS14000000'),
      'Unemployed share of the U.S. civilian labor force aged 16 and older. Seasonally adjusted.', unemployment),
    series('sahm-gap', 'Sahm-style estimate', 'Labor', 'pp', 'Monthly', calculated, link('LNS14000000'),
      'Three-month average unemployment minus the lowest such average in the previous 12 months. Uses revised data and skips incomplete windows. Requires at least 9 prior averages. Latest estimate uses ' + count + ' of 12. A 0.50 pp gap is a warning signal, not a recession call.', gaps),
    series('payrolls', 'Nonfarm payroll change', 'Labor', 'thousand', 'Monthly', calculated, link('CES0000000001'),
      'Monthly change in seasonally adjusted nonfarm payroll jobs, in thousands. Estimates may be revised.', difference(observations('CES0000000001'), false)),
    series('cpi-yoy', 'CPI inflation · YoY', 'Prices', '%', 'Monthly', calculated, link('CUUR0000SA0'),
      'Twelve-month change in the all-items consumer price index for urban consumers, before seasonal adjustment.', difference(observations('CUUR0000SA0'), true)),
    series('core-cpi-yoy', 'Core CPI inflation · YoY', 'Prices', '%', 'Monthly', calculated, link('CUUR0000SA0L1E'),
      'Twelve-month change in urban consumer prices excluding food and energy, before seasonal adjustment.', difference(observations('CUUR0000SA0L1E'), true))
  ];
}

async function labor(year) {
  // BLS v1 accepts up to ten years per request, 25 requests per day unkeyed.
  const responses = [];
  for (let end = year; end > year - 30; end -= 10) {
    const payload = { seriesid: ['LNS14000000', 'CES0000000001', 'CUUR0000SA0', 'CUUR0000SA0L1E'],
      startyear: String(end - 9), endyear: String(end) };
    const result = JSON.parse(await download(BLS, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }));
    if (result.status !== 'REQUEST_SUCCEEDED') throw Error('BLS data unavailable');
    responses.push(result);
  }
  return parseBls(responses);
}

function parseNipa(text, frequency) {
  // NIPA flat files quote values in millions, including thousands separators.
  // Series definitions: https://apps.bea.gov/national/Release/TXT/SeriesRegister.txt
  const source = 'U.S. Bureau of Economic Analysis';
  const calculated = source + ' · FYNX calculation';
  const income = 'https://www.bea.gov/data/income-saving/personal-income';
  const spending = 'https://www.bea.gov/data/consumer-spending/main';
  const gdp = 'https://www.bea.gov/data/gdp/gross-domestic-product';
  const data = { A191RL: [], A191RC: [], A011RL: [], DPCERG: [], DPCCRG: [], DPCERC: [], A072RC: [] };
  const rows = /^(A191RL|A191RC|A011RL|DPCERG|DPCCRG|DPCERC|A072RC),(\d{4})(M|Q)(\d{1,2}),"(-?\d+(?:,\d{3})*(?:\.\d+)?)"$/gm;
  for (const [, code, year, kind, period, raw] of text.matchAll(rows)) {
    if (kind !== frequency || +period < 1 || +period > (kind === 'Q' ? 4 : 12)) continue;
    const month = kind === 'Q' ? 1 + 3 * (period - 1) : +period;
    const value = Number(raw.replaceAll(',', ''));
    data[code].push([year + '-' + String(month).padStart(2, '0') + '-01', ['A191RC', 'DPCERC'].includes(code) ? value / 1000 : value]);
  }
  for (const key of Object.keys(data)) data[key] = sorted(data[key]);
  if (frequency === 'Q') return [
    series('gdp-growth', 'Real GDP growth', 'Activity', '%', 'Quarterly', source, gdp,
      'Annualized quarterly change in inflation-adjusted U.S. output. Seasonally adjusted. NIPA table 1.1.1, line 1.', data.A191RL),
    series('gdp', 'Nominal GDP', 'Activity', 'USD bn', 'Quarterly', source, gdp,
      'Current-dollar U.S. output at a seasonally adjusted annual rate. NIPA table 1.1.5, line 1.', data.A191RC),
    series('housing-investment', 'Real residential investment growth', 'Housing', '%', 'Quarterly', source, gdp,
      'Annualized quarterly change in real private residential fixed investment. Seasonally adjusted. NIPA table 1.1.1, line 13.', data.A011RL)
  ];
  return [
    series('pce-yoy', 'PCE inflation · YoY', 'Prices', '%', 'Monthly', calculated, 'https://www.bea.gov/data/personal-consumption-expenditures-price-index',
      'Twelve-month change in the price index for personal consumption expenditures. NIPA table 2.8.4, line 1.', difference(data.DPCERG, true)),
    series('core-pce-yoy', 'Core PCE inflation · YoY', 'Prices', '%', 'Monthly', calculated, 'https://www.bea.gov/data/personal-consumption-expenditures-price-index-excluding-food-and-energy',
      'Twelve-month change in the PCE price index excluding food and energy. NIPA table 2.8.4, line 25.', difference(data.DPCCRG, true)),
    series('spending', 'Consumer spending', 'Activity', 'USD bn', 'Monthly', source, spending,
      'Personal consumption expenditures in current dollars, at a seasonally adjusted annual rate. NIPA table 2.8.5, line 1.', data.DPCERC),
    series('saving-rate', 'Personal saving rate', 'Activity', '%', 'Monthly', source, income,
      'Personal saving as a share of disposable personal income. Seasonally adjusted. NIPA table 2.6, line 35.', data.A072RC)
  ];
}

function parseClaims(xml) {
  const initial = [], continued = [];
  for (const [, week] of xml.matchAll(/<week>([\s\S]*?)<\/week>/g)) {
    const match = week.match(/<weekEnded>(\d\d)\/(\d\d)\/(\d{4})<\/weekEnded>/);
    if (!match) continue;
    const date = match[3] + '-' + match[1] + '-' + match[2];
    if (!Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) continue;
    for (const [, kind, item] of week.matchAll(/<(InitialClaims|ContinuedClaims)>([\s\S]*?)<\/\1>/g)) {
      const sa = item.match(/<SA>(\d+(?:,\d{3})*)<\/SA>/);
      if (sa) (kind === 'InitialClaims' ? initial : continued).push([date, Number(sa[1].replaceAll(',', ''))]);
    }
  }
  const source = 'U.S. Department of Labor', url = DOL + 'claims.asp';
  return [
    series('initial-claims', 'Initial jobless claims', 'Labor', 'claims', 'Weekly', source, url,
      'Seasonally adjusted new unemployment insurance claims by week ending. The historical claims file can lag weekly advance reports.', sorted(initial)),
    series('continued-claims', 'Continuing jobless claims', 'Labor', 'claims', 'Weekly', source, url,
      'Seasonally adjusted continuing unemployment insurance claims by week ending. The historical claims file can lag weekly advance reports.', sorted(continued))
  ];
}

function parseCensus(csv, program) {
  // Resolve category, type, geography and month indices from the file itself.
  const tables = new Map();
  for (const block of csv.replaceAll('\r', '').split(/\n{2,}/)) {
    const [name, header, ...rows] = block.split('\n');
    tables.set(name, { header, rows });
  }
  const data = tables.get('DATA');
  if (data?.header !== 'per_idx,cat_idx,dt_idx,et_idx,geo_idx,is_adj,val') throw Error('Unknown Census file format');
  function index(name, code, unit) {
    const row = tables.get(name)?.rows.find(line => line.split(',')[1] === code && (!unit || line.endsWith(',' + unit)));
    if (!row) throw Error('Missing Census definition for ' + code);
    return row.split(',')[0];
  }
  const geo = index('GEO LEVELS', 'US'), dates = new Map();
  for (const row of tables.get('TIME PERIODS').rows) {
    const m = /^(\d+),([A-Z][a-z]{2})-(\d{4})$/.exec(row);
    if (m && MONTHS.includes(m[2])) dates.set(m[1], m[3] + '-' + String(MONTHS.indexOf(m[2]) + 1).padStart(2, '0') + '-01');
  }
  function values(category, type, unit) {
    const cat = index('CATEGORIES', category), dt = index('DATA TYPES', type, unit);
    const result = [];
    for (const line of data.rows) {
      const [month, c, d, error, g, adjusted, val] = line.split(',');
      if (c === cat && d === dt && g === geo && error === '0' && adjusted === '1' && dates.has(month) && /^\d+(?:\.\d+)?$/.test(val)) {
        result.push([dates.get(month), unit === 'MLN$' ? Number(val) / 1000 : Number(val)]);
      }
    }
    return sorted(result);
  }
  const source = 'U.S. Census Bureau', url = 'https://www.census.gov/econ_datasets/';
  if (program === 'MARTS') return [
    series('retail-sales', 'Retail and food services sales', 'Activity', 'USD bn', 'Monthly', source, url,
      'U.S. monthly retail and food services sales in current dollars, seasonally adjusted. The latest MARTS estimate is preliminary.', values('44X72', 'SM', 'MLN$'))
  ];
  return [
    series('housing-starts', 'Housing starts', 'Housing', 'thousand', 'Monthly', source, url,
      'Privately owned housing units started at a seasonally adjusted annual rate. New Residential Construction survey.', values('ASTARTS', 'TOTAL', 'K')),
    series('building-permits', 'Building permits', 'Housing', 'thousand', 'Monthly', source, url,
      'Privately owned housing units authorized by building permits at a seasonally adjusted annual rate. New Residential Construction survey.', values('APERMITS', 'TOTAL', 'K'))
  ];
}

async function census(program) {
  const bytes = await download(CENSUS + program);
  const dir = mkdtempSync(join(tmpdir(), 'fynx-census-'));
  try {
    const path = join(dir, 'release.zip');
    writeFileSync(path, bytes);
    // Read the one named member on stdout. No archive paths reach disk.
    const csv = execFileSync('unzip', ['-p', path, program + '-mf.csv'], {
      encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, timeout: 8000
    });
    return parseCensus(csv, program);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function collect() {
  const year = new Date().getUTCFullYear();
  const body = new URLSearchParams({ level: 'us', strtdate: String(year - 29), enddate: String(year), filetype: 'xml', submit: 'Submit' });
  const loaders = {
    BLS: () => labor(year),
    'BEA monthly': async () => parseNipa((await download(BEA + 'M.txt', {}, 64 * 1024 * 1024)).toString(), 'M'),
    'BEA quarterly': async () => parseNipa((await download(BEA + 'Q.txt', {}, 64 * 1024 * 1024)).toString(), 'Q'),
    'DOL claims': async () => parseClaims((await download(DOL + 'wkclaims/report.asp', { method: 'POST', body })).toString()),
    'Census retail': () => census('MARTS'),
    'Census housing': () => census('RESCONST')
  };
  const results = await Promise.all(Object.entries(loaders).map(async ([label, load]) => {
    try {
      const rows = (await load()).filter(row => row.points.length > 0);
      if (!rows.length) throw Error('No observations');
      return rows;
    } catch (err) {
      console.warn(label + ' unavailable:', err.message.split('\n')[0]);
      return [];
    }
  }));
  return results.flat();
}

module.exports = { collect, parseBls, parseNipa, parseClaims, parseCensus, sahmEstimate, difference };
