'use strict';
const { InputError } = require('./developer-engine.cjs');
const { createResearchService } = require('./research-data.cjs');
const quotes = ['USD', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD'];
const fxURL = 'https://data-api.ecb.europa.eu/service/data/EXR/D.' + quotes.join('+') +
  '.EUR.SP00.A?lastNObservations=65&format=csvdata&detail=dataonly';
const archiveURL = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml';
const groups = ['annual', 'quarterly', 'current', 'proxy', 'insider', 'ownership', 'registration', 'other'];
const routes = ['fx', 'companies', 'filings', 'financials', 'revenue'];
const invalid = message => { throw new InputError(message); };

function validate(resource, input) {
  const allowed = {
    fx: ['quote', 'limit'], companies: ['query', 'limit'], filings: ['cik', 'group', 'limit'],
    financials: ['cik', 'limit'], revenue: ['cik', 'limit']
  };
  if (!routes.includes(resource) || !input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(key => !allowed[resource].includes(key))) invalid('Unsupported reference data parameter.');
  const max = {fx:65, companies:25, filings:100, financials:10, revenue:20}[resource];
  const limit = input.limit === undefined ? Math.min(max, 10) : input.limit;
  if (!Number.isInteger(limit) || limit < 1 || limit > max) invalid('Limit must be between 1 and ' + max + '.');
  if (resource === 'fx') {
    if (!quotes.includes(input.quote)) invalid('Choose one of ' + quotes.join(', ') + '.');
  } else if (resource === 'companies') {
    if (typeof input.query !== 'string' || !input.query.trim() || input.query.length > 80) invalid('Use 1–80 characters for the company name or ticker.');
  } else {
    if (!Number.isSafeInteger(input.cik) || input.cik < 1 || input.cik > 9999999999) invalid('Use a numeric SEC company ID (CIK).');
    if (input.group !== undefined && !groups.includes(input.group)) invalid('Unknown filing group.');
  }
  return limit;
}

// The ECB data-only series contains fixed codes, dates and decimal observations.
function parseRates(text) {
  const [head, ...lines] = text.trim().split(/\r?\n/);
  if (head !== 'KEY,FREQ,CURRENCY,CURRENCY_DENOM,EXR_TYPE,EXR_SUFFIX,TIME_PERIOD,OBS_VALUE') throw Error('Unexpected rates format');
  const data = Object.fromEntries(quotes.map(code => [code, []]));
  for (const line of lines) {
    const [key, freq, code, base, type, suffix, date, rate] = line.split(',');
    if (!quotes.includes(code) || key !== 'EXR.D.' + code + '.EUR.SP00.A' || freq !== 'D' ||
        base !== 'EUR' || type !== 'SP00' || suffix !== 'A' || !/^\d{4}-\d\d-\d\d$/.test(date) ||
        new Date(date).toISOString().slice(0,10) !== date ||
        !/^\d+(\.\d+)?$/.test(rate) || !(Number(rate) > 0 && Number.isFinite(Number(rate)))) throw Error('Invalid ECB observation');
    data[code].push({date, rate});
  }
  for (const rows of Object.values(data)) {
    rows.sort((a,b) => a.date.localeCompare(b.date));
    if (rows.length < 2 || rows.length > 65 || new Set(rows.map(row => row.date)).size !== rows.length) throw Error('Incomplete ECB series');
  }
  return data;
}

// The ECB also publishes the last 90 calendar days as a compact XML file.
// Extract just dated observations, then apply the same validation as the CSV.
function parseArchive(text) {
  if (text.length > 500000 || !text.trimEnd().endsWith('</gesmes:Envelope>')) throw Error('Invalid ECB archive');
  const records=['KEY,FREQ,CURRENCY,CURRENCY_DENOM,EXR_TYPE,EXR_SUFFIX,TIME_PERIOD,OBS_VALUE'];
  for (const [, date, group] of text.matchAll(/<Cube time=["']([\d-]+)["']>([\s\S]*?)<\/Cube>/g)) {
    const values = new Map();
    for (const [, code, rate] of group.matchAll(/<Cube currency=["']([A-Z]{3})["'] rate=["']([\d.]+)["']\s*\/>/g)) {
      if (values.has(code)) throw Error('Duplicate ECB observation');
      values.set(code,rate);
    }
    for (const code of quotes) records.push('EXR.D.'+code+'.EUR.SP00.A,D,'+code+',EUR,SP00,A,'+date+','+values.get(code));
  }
  return parseRates(records.join('\n'));
}

function createReader({request=fetch, now=Date.now, research=createResearchService({now})}={}) {
  let rates, pending;
  async function getRates() {
    if (rates && now() - rates.time < 900000) return {...rates, cached:true};
    if (!pending) pending = (async () => {
      for (const [url, parse] of [[archiveURL, parseArchive], [fxURL, parseRates]]) {
        try {
          const response = await request(url, {signal:AbortSignal.timeout(url===archiveURL?5000:12000), redirect:'error'});
          if (!response.ok) continue;
          const data = parse(await response.text());
          rates = {data, time:now(), cached:false, url};
          return rates;
        } catch (error) {
          if (url===fxURL) throw error;
        }
      }
      throw Error('ECB unavailable');
    })().finally(() => { pending = null; });
    return pending;
  }
  return async function read(resource, input) {
    const limit = validate(resource, input);
    if (resource === 'fx') {
      const {data, time, cached, url} = await getRates();
      return {dataset:'fx', source:'European Central Bank', source_url:url,
        retrieved_at:new Date(time).toISOString(), cached, base:'EUR', quote:input.quote,
        frequency:'daily reference rates', rows:data[input.quote].slice(-limit)};
    }
    // Only these four EDGAR-only actions are exposed. Never accept a URL or
    // a research service action from a caller.
    const action = {companies:'directory', filings:'filings', financials:'financials', revenue:'quarters'}[resource];
    const result = await research.query({action, cik:input.cik});
    const meta = {dataset:resource, source:result.source, retrieved_at:result.fetchedAt};
    if (resource === 'companies') {
      const q = input.query.trim().toUpperCase();
      const matches = result.companies.filter(c => c.symbol.includes(q) || c.name.toUpperCase().includes(q));
      matches.sort((a,b) => Number(b.symbol === q) - Number(a.symbol === q));
      return {...meta, source_url:'https://www.sec.gov/files/company_tickers.json', matches:matches.length, rows:matches.slice(0,limit)};
    }
    const cik = String(input.cik).padStart(10,'0');
    const path = resource === 'filings' ? 'submissions' : 'api/xbrl/companyfacts';
    const company = {...meta, cik:input.cik, name:result.name, source_url:'https://data.sec.gov/'+path+'/CIK'+cik+'.json'};
    if (resource === 'filings') {
      const rows = result.filings.filter(row => !input.group || row.group === input.group);
      return {...company, tickers:result.tickers, exchanges:result.exchanges, industry:result.industry, rows:rows.slice(0,limit)};
    }
    if (resource === 'financials') {
      return {...company, rows:result.periods.slice(0,limit).map(end => ({end, metrics:result.annual[end]}))};
    }
    return {...company, unit:'USD', frequency:'quarterly', rows:result.revenue.slice(-limit)};
  };
}
module.exports = {read:createReader(), createReader, validate, parseRates, fxURL, archiveURL, routes, quotes, groups};
