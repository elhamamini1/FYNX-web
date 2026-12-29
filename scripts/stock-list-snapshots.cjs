'use strict';
// Additional observations in the existing Market Discovery daily price file.
// Each feed can fail separately. Never advance a failed feed's timestamp.
const {writeFile} = require('node:fs/promises');
const {join} = require('node:path');
const {revisionSeries} = require('../assets/js/desk/stock-lists-core.js');
const yahoo = 'https://query1.finance.yahoo.com/';
const terminal = 'https://raw.githubusercontent.com/EA-LA/FYNX-web/terminal-data/';
const symbolOK = s => typeof s === 'string' && /^[A-Z]{1,5}([.-][A-Z])?$/.test(s);
const stamp = ms => new Date(ms).toISOString();

async function request(url) {
  const response = await fetch(url, {
    headers: {'User-Agent':'Mozilla/5.0 (compatible; FYNX Finance World Research +https://fynxnews.com/contact)', Accept:'application/json'},
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw Error('HTTP ' + response.status);
  return response.json();
}

function shortList(doc, now) {
  const screen = doc?.finance?.result?.[0], order = screen?.criteriaMeta;
  if (screen?.canonicalName !== 'MOST_SHORTED_STOCKS' ||
      order?.sortField !== 'short_percentage_of_shares_outstanding.value' ||
      order.sortType !== 'DESC') throw Error('Unrecognized short interest screen');
  // Yahoo returns the rank order, but no underlying percentages or settlement date.
  const rows = screen.quotes.slice(0, 100).flatMap(({symbol, quoteType}, i) =>
    quoteType === 'EQUITY' && symbolOK(symbol) ? [{symbol:symbol.replace('-', '.'), rank:i + 1}] : []);
  if (rows.length < 50) throw Error('Incomplete short interest screen');
  return {source:'Yahoo Finance · Most Shorted Stocks', asOf:stamp(now), rows};
}

// A 5m timestamp is the start of a bar. Use each listing's own trading
// periods, including holiday schedules, and never substitute a regular quote.
function extended(doc, now, selectedAt) {
  const out = {};
  for (const {symbol, response} of doc.spark.result) {
    const q = response?.[0], periods = q?.meta?.tradingPeriods;
    if (!periods?.regular || !symbolOK(symbol) || q.meta.symbol !== symbol ||
        q.meta.currency !== 'USD' || q.meta.exchangeTimezoneName !== 'America/New_York') continue;
    const times = q.timestamp, prices = q.indicators?.quote?.[0]?.close;
    if (!Array.isArray(times) || !Array.isArray(prices)) continue;
    const last = period => {
      if (!Number.isFinite(period?.start) || !Number.isFinite(period.end)) return;
      for (let i = times.length - 1; i >= 0; i--) {
        const t = times[i], price = prices[i];
        if (Number.isFinite(t) && t >= period.start && t < period.end && t * 1000 <= now &&
            Number.isFinite(price) && price > 0) return {t, price};
      }
    };
    for (const kind of ['pre','post']) {
      const regular = periods.regular;
      for (let i = regular.length - 1; i >= (kind === 'pre' ? 1 : 0); i--) {
        const session = periods[kind]?.[i]?.[0], day = regular[i]?.[0];
        const anchor = regular[kind === 'pre' ? i-1 : i]?.[0];
        if (!anchor || !day || !session || (kind === 'pre' ? session.end !== day.start : session.start !== day.end)) continue;
        const bar = last(session), base = last(anchor);
        if (!bar || !base || base.t < anchor.end - 300 || anchor.end > bar.t) continue;
        const date = stamp(day.start * 1000).slice(0,10);
        if (!out[kind] || out[kind].date < date) out[kind] = {date, asOf:stamp(now), selectedAt,
          source:'Yahoo Finance · 5-minute bars', rows:[]};
        if (out[kind].date === date) out[kind].rows.push({symbol:symbol.replace('-', '.'),
          at:stamp(bar.t * 1000), price:bar.price, base:base.price});
        break;
      }
    }
  }
  return out;
}

function forecasts(doc, previous) {
  if (doc.stale || !Number.isFinite(Date.parse(doc.generatedAt)) || !Array.isArray(doc.events) ||
      Date.parse(previous?.asOf) > Date.parse(doc.generatedAt)) throw Error('No new earnings snapshot');
  // Compare exactly the same fiscal period across snapshots. Never treat EPS
  // a year ago or another quarter's forecast as a revision.
  const key = r => r.symbol + ':' + r.fiscalQuarter.toUpperCase();
  // A successful calendar request may omit individual days or EPS values.
  // Keep a missing baseline for 30 days after its last observation, separate
  // from the current rows. The first publication also reads the bundled rows.
  const cutoff = Date.parse(doc.generatedAt) - 30 * 86400000;
  const old = new Map();
  for (const r of [...(previous?.pending || []), ...(previous?.rows || [])]) {
    const lastSeen = r.lastSeen || previous.asOf;
    if (Date.parse(lastSeen) >= cutoff && Date.parse(r.firstSeen) <= Date.parse(lastSeen) && Number.isFinite(r.initial)) {
      old.set(key(r), {symbol:r.symbol, fiscalQuarter:r.fiscalQuarter, initial:r.initial, firstSeen:r.firstSeen, lastSeen,
        observations:revisionSeries(r,lastSeen)});
    }
  }
  const current = new Map();
  for (const r of [...doc.events, ...(doc.otherForecasts || [])]) {
    if (!symbolOK(r?.symbol) || !Number.isFinite(r.epsForecast) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(r.date) || !/^[A-Za-z]{3}\/\d{4}$/.test(r.fiscalQuarter)) continue;
    const k = key(r), seen = current.get(k);
    // Conflicting rows for the same period cannot establish one observation.
    if (current.has(k) && (seen?.epsForecast !== r.epsForecast || seen.date !== r.date || seen.estimates !== r.estimates)) current.set(k,null);
    else current.set(k,r);
  }
  const rows = [...current.values()].filter(Boolean).map(({symbol,date,fiscalQuarter,epsForecast,estimates}) => {
    const prior = old.get(key({symbol, fiscalQuarter}));
    const row = {symbol, date, fiscalQuarter, epsForecast, estimates,
      initial:prior?.initial ?? epsForecast, firstSeen:prior?.firstSeen || doc.generatedAt};
    row.observations = revisionSeries({...row, observations:prior?.observations}, doc.generatedAt);
    return row;
  });
  for (const r of rows) old.delete(key(r));
  const pending = [...old.values()].sort((a,b) => b.lastSeen.localeCompare(a.lastSeen)).slice(0, 3000);
  return {asOf:doc.generatedAt, source:'Nasdaq earnings calendar', rows, pending,
    expanded:Array.isArray(doc.otherForecasts), missingDays:doc.missingDays || []};
}

async function stockLists(scan, previous = {}, now = Date.now(), load = request) {
  const out = {};
  for (const [k, v] of Object.entries(previous)) if (v) out[k] = {...v, stale:true};
  const jobs = {
    async extended() {
      const symbols = scan.stocks.rows.filter(r => symbolOK(r[0]) && Number.isFinite(r[5]) && r[5] > 0)
        .sort((a,b) => b[5] - a[5]).slice(0,20).map(r => r[0].replace('.', '-'));
      if (symbols.length !== 20) return;
      const doc = await load(yahoo + 'v7/finance/spark?symbols=' + symbols.join(',') + '&range=5d&interval=5m&includePrePost=true');
      const current = extended(doc, now, scan.stocks.asOf);
      for (const k of ['pre','post']) {
        const x = current[k];
        if (x && x.rows.length >= 5 && (!out[k] || x.date >= out[k].date)) out[k] = x;
      }
    },
    async short() {
      const doc = await load(yahoo + 'v1/finance/screener/predefined/saved?scrIds=most_shorted_stocks&count=100&formatted=false');
      out.short = shortList(doc, now);
    },
    async revisions() {
      out.revisions = forecasts(await load(terminal + 'earnings.json'), previous.revisions);
    }
  };
  await Promise.all(Object.entries(jobs).map(async ([key, run]) => {
    try { await run(); } catch (err) { console.warn('Stock list', key, err.message); }
  }));
  return out;
}

// Rebuild the small, dated first-release fallback without publishing anything.
if (require.main === module) (async () => {
  const data = await stockLists(await request(terminal + 'scanner.json'));
  for (const name of ['pre','post','short','revisions']) {
    if (!data[name]) throw Error('No ' + name + ' snapshot');
    console.log(name, data[name].asOf, data[name].rows.length);
  }
  await writeFile(join(__dirname, '../assets/data/stock-lists.json'), JSON.stringify(data) + '\n');
})().catch(err => { console.error(err.message); process.exitCode = 1; });

module.exports = {stockLists, shortList, extended, forecasts};
