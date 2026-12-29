'use strict';

// Download Board release archives and the FHFA national mortgage aggregates.
// Release-specific Board URLs survive retirement of the older DDP package builder.
const {spawn} = require('node:child_process');
const {createWriteStream, promises: fs} = require('node:fs');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {pipeline} = require('node:stream/promises');

const board = 'https://www.federalreserve.gov/releases/';
const mortgageFile = 'nmdb-outstanding-mortgage-statistics-national-census-areas-quarterly';
const releases = {
  h41: ['H.4.1', 'Liquidity', 'Weekly', {
    'RESPPA_N.WW': ['fed-assets', 'Federal Reserve assets', 'USD bn', 'Total assets on the consolidated Federal Reserve balance sheet, measured each Wednesday.'],
    'RESH4R_N.WW': ['reserves', 'Bank reserve balances', 'USD bn', 'Wednesday balances held by depository institutions at Federal Reserve Banks.'],
    'RESPPLLDT_N.WW': ['tga', 'Treasury General Account', 'USD bn', 'The U.S. Treasury’s operating cash at the Federal Reserve each Wednesday.'],
    'RESPPLLR_N.WW': ['reverse-repo', 'Fed reverse repos', 'USD bn', 'All outstanding reverse repurchase agreements on Wednesdays, including foreign official accounts and domestic counterparties.']
  }],
  h6: ['H.6', 'Liquidity', 'Monthly', {
    'M2.M': ['m2', 'M2 money supply', 'USD bn', 'Seasonally adjusted U.S. money stock including liquid deposits, small time deposits and retail money market funds.']
  }],
  h8: ['H.8', 'Liquidity', 'Weekly', {
    B1001NCBA: ['bank-credit', 'Commercial bank credit', 'USD bn', 'Securities, loans and leases at all U.S. commercial banks, seasonally adjusted.'],
    B1058NCBA: ['deposits', 'Commercial bank deposits', 'USD bn', 'Deposits held at all U.S. commercial banks, seasonally adjusted.']
  }],
  h15: ['H.15', 'Rates', 'Daily', {
    'RIFSPFF_N.B': ['fed-funds', 'Effective federal funds rate', '%', 'Annualized overnight borrowing rate in the federal funds market. The New York Fed calculates this rate from reported transactions.'],
    'RIFLGFCY10_N.B': ['treasury-10y', '10-year Treasury yield', '%', 'U.S. Treasury nominal yield at a constant maturity of ten years.'],
    'RIFLGFCY02_N.B': ['treasury-2y', '2-year Treasury yield', '%', 'U.S. Treasury nominal yield at a constant maturity of two years.'],
    // Inputs to the short-term credit spread. Both use annualized discount rates.
    'RIFSPPNAAD90_N.B': ['paper', null, '%'],
    'RIFSGFSM03_N.B': ['bill', null, '%']
  }],
  g17: ['G.17', 'Activity', 'Monthly', {
    'IP.B50001.S': ['industrial-production', 'Industrial production', 'Index', 'Seasonally adjusted U.S. output of manufacturing, mining and utilities.'],
    'IP.B00004.S': ['manufacturing', 'Manufacturing output', 'Index', 'Seasonally adjusted production in U.S. manufacturing under the SIC industry classification.'],
    'CAPUTL.B50001.S': ['capacity-utilization', 'Capacity utilization', '%', 'Seasonally adjusted share of industrial production capacity in use in the United States.']
  }]
};

// Keep the compressed archive in a private temporary directory. Stream only
// the named member to stdout, with no archive paths extracted to disk.
async function download(key) {
  const url = key === 'fhfa' ? 'https://www.fhfa.gov/document/d/nmdb/' + mortgageFile + '.zip'
    : board + key + '/data/FRB_' + key + '_xml.zip';
  const filename = key === 'fhfa' ? mortgageFile + '.csv' : key.toUpperCase() + '_data.xml';
  const folder = await fs.mkdtemp(join(tmpdir(), 'fynx-frb-'));
  try {
    const file = join(folder, 'release.zip');
    const response = await fetch(url, {
      signal: AbortSignal.timeout(30000), redirect: 'error',
      headers: {'User-Agent': 'FYNX Finance World Research (+https://www.fynxfinanceworld.com/contact)'}
    });
    if (!response.ok) throw Error('HTTP ' + response.status);
    await pipeline(response.body, async function* limit(input) {
      let bytes = 0;
      for await (const chunk of input) {
        if ((bytes += chunk.length) > 20e6) throw Error('Release ZIP exceeds limit');
        yield chunk;
      }
    }, createWriteStream(file));
    const child = spawn('unzip', ['-p', file, filename], {
      timeout: 30000, stdio: ['ignore', 'pipe', 'ignore']
    });
    const closed = new Promise(resolve => {
      child.on('error', err => resolve(err.message));
      child.on('close', code => resolve(code === 0 ? null : 'Invalid ZIP or missing data member'));
    });
    try {
      const rows = await (key === 'fhfa' ? parseMortgages(child.stdout) : parseRelease(key, child.stdout));
      const failure = await closed;
      if (failure) throw Error(failure);
      return rows;
    } finally {
      if (child.exitCode === null) child.kill();
      await closed;
    }
  } finally { await fs.rm(folder, {force: true, recursive: true}); }
}

// Only the public national aggregates for all outstanding mortgages. VALUE1
// weights by loan count, whereas VALUE2 weights by dollar amount.
async function parseMortgages(chunks) {
  const fields = {
    AVE_INTRATE: ['mortgage-rate', 'Outstanding mortgage rates', '%', 'Average original contract rate of outstanding U.S. residential mortgages of all terms. New loan offers can differ.'],
    AVE_PAYMENT: ['mortgage-payment', 'Monthly mortgage payment', 'USD', 'Average payment on active U.S. residential mortgages in the last month of the quarter, including principal, interest and applicable escrow.'],
    TOT_UPB: ['mortgage-balance', 'Mortgage debt outstanding', 'USD bn', 'Total unpaid principal on active first-lien closed-end U.S. residential mortgages.']
  };
  const data = new Map(Object.keys(fields).map(code => [code, new Map()]));
  let tail = '', bytes = 0, header = true;
  function read(line) {
    if (header) {
      if (line !== 'SOURCE,FREQUENCY,GEOLEVEL,GEOID,GEONAME,MARKET,PERIOD,YEAR,QUARTER,MONTH,SUPPRESSED,SERIESID,VALUE1,VALUE2')
        throw Error('Unknown FHFA columns');
      header = false;
      return;
    }
    if (!line.startsWith('NMDB,Quarterly,National,USA,United States,All Mortgages,')) return;
    const [period, year, q, month, suppressed, code, value] = line.split(',').slice(6);
    if (!data.has(code) || suppressed !== '0' || !/^20\d\d$/.test(year) || !/^[1-4]$/.test(q) ||
        period !== year + 'Q' + q || +month !== +q * 3 || !/^\d+(?:\.\d+)?$/.test(value) || !Number.isFinite(+value)) return;
    data.get(code).set(year + '-' + String(+month - 2).padStart(2, '0') + '-01', +value);
  }
  for await (const chunk of chunks) {
    if ((bytes += chunk.length) > 40e6) throw Error('FHFA CSV exceeds limit');
    const lines = (tail + chunk.toString('latin1')).split(/\r?\n/);
    tail = lines.pop();
    if (tail.length > 4096) throw Error('Invalid FHFA record');
    lines.forEach(read);
  }
  if (tail) read(tail);
  return [...data].filter(([, points]) => points.size).map(([code, points]) => {
    const [id, name, unit, description] = fields[code];
    return {id, name, unit, description, frequency: 'Quarterly', group: 'Housing',
      source: 'FHFA · National Mortgage Database', url: 'https://www.fhfa.gov/data/nmdb',
      points: [...points].sort(([a], [b]) => a.localeCompare(b))};
  });
}

const attributes = tag => Object.fromEntries(Array.from(tag.matchAll(/\b([A-Z_]+)="([^"]*)"/g), m => [m[1], m[2]]));
const freqCode = {Daily: '9', Weekly: '19', Monthly: '129'};

function readSeries(xml, frequency, definitions, results) {
  const series = attributes(xml.match(/<kf:Series\s[^>]*>/)?.[0] || '');
  if (!Object.hasOwn(definitions, series.SERIES_NAME) || series.FREQ !== freqCode[frequency]) return;
  const [id, name, unit, description] = definitions[series.SERIES_NAME];
  const scale = Number(series.UNIT_MULT);
  const indexYear = /^Index:_(\d{4})_100$/.exec(series.UNIT)?.[1];
  if (unit === 'USD bn') {
    if (series.CURRENCY !== 'USD' || series.UNIT !== 'Currency' || ![1e6, 1e9].includes(scale)) return;
  } else if (scale !== 1 || (unit === 'Index' ? !indexYear : !/^Percent(?:age|:_Per_Year)?$/.test(series.UNIT))) return;

  const monthly = frequency === 'Monthly', points = new Map();
  for (const [tag] of xml.matchAll(/<frb:Obs\s[^>]*\/>/g)) {
    const {OBS_STATUS: status, TIME_PERIOD: date, OBS_VALUE: raw} = attributes(tag);
    if (status !== 'A' || !/^-?\d+(?:\.\d+)?$/.test(raw) || !Number.isFinite(+raw) || +raw === -9999) continue;
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || date < (monthly ? '1970' : '2000') ||
        !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) continue;
    // Month labels align with other providers. They represent periods, not release dates.
    const day = monthly ? date.slice(0, 7) + '-01' : date;
    points.set(day, scale === 1e6 ? +(+raw / 1000).toFixed(6) : +raw);
  }
  // G.17 repeats the total index across tables.
  if (points.size > (results.get(id)?.points.length || 0)) results.set(id, {
    id, name, unit, description: indexYear ? description + ' Base year ' + indexYear + ' = 100.' : description,
    points: [...points].sort(([a], [b]) => a.localeCompare(b))
  });
}

// Series blocks are contiguous in the Board's compact SDMX feed. Never buffer
// the entire uncompressed release (H.4.1 alone exceeds 120 MB).
async function parseRelease(key, chunks) {
  const [label, group, frequency, definitions] = releases[key];
  const results = new Map(), end = '</kf:Series>';
  let tail = '', bytes = 0;
  for await (const chunk of chunks) {
    if ((bytes += chunk.length) > 200e6) throw Error('Board XML exceeds limit');
    const blocks = (tail + chunk.toString('latin1')).split(end);
    tail = blocks.pop();
    if (tail.length > 5e6) throw Error('Invalid SDMX series');
    for (const block of blocks) readSeries(block, frequency, definitions, results);
  }
  if (tail.includes('<kf:Series ') || !tail.includes('</message:MessageGroup>')) throw Error('Incomplete Board XML');

  function derive(id, name, unit, description, getPoints) {
    const points = getPoints();
    if (points.length) results.set(id, {id, name, unit, description, points, derived: true});
  }
  const series = id => results.get(id)?.points || [];
  function difference(long, short) {
    const base = new Map(series(short));
    return series(long).filter(([d]) => base.has(d)).map(([d, v]) => [d, +(v - base.get(d)).toFixed(4)]);
  }
  if (key === 'h15') {
    derive('yield-spread', '10Y minus 2Y Treasury spread', 'pp',
      '10-year minus 2-year nominal Treasury yields on the same date. A negative spread indicates an inverted curve.',
      () => difference('treasury-10y', 'treasury-2y'));
    derive('credit-spread', 'Commercial paper credit spread', 'pp',
      '90-day AA nonfinancial commercial paper minus the 3-month Treasury bill rate on matching dates. Both use the discount basis. This measures short-term funding conditions.',
      () => difference('paper', 'bill'));
  }
  if (key === 'h8') {
    const credit = new Map(series('bank-credit'));
    derive('credit-growth', 'Bank credit growth', '%',
      'Percentage change in seasonally adjusted commercial bank credit over exactly 52 weeks.',
      () => series('bank-credit').flatMap(([day, value]) => {
        const prior = credit.get(new Date(Date.parse(day) - 364 * 86400000).toISOString().slice(0, 10));
        return prior > 0 ? [[day, +((value / prior - 1) * 100).toFixed(4)]] : [];
      }));
  }
  return [...results.values()].filter(row => row.name).map(({derived, ...row}) => ({
    ...row, frequency, group, url: board + key + '/',
    source: 'Federal Reserve Board ' + label + (derived ? ' · FYNX calculation' : '')
  }));
}

async function collect(load = download) {
  const series = [];
  for (const key of [...Object.keys(releases), 'fhfa']) {
    try {
      const rows = (await load(key)).filter(row => row.points.length >= 24);
      if (!rows.length) throw Error('No usable series');
      series.push(...rows);
    } catch (err) { console.warn('Economic data release', key, err.message); }
  }
  return series;
}
module.exports = {collect, parseRelease, parseMortgages};
