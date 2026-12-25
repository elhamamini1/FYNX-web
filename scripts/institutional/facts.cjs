'use strict';
/* Reads the published FYNX data snapshots, checks every value and returns one dated set of facts.
 * Nothing is filled in. A missing, impossible or out-of-date value becomes a gap that the report prints. */
const fs = require('node:fs'), path = require('node:path');
const C = require('./calendar.cjs');
const SOURCES = require('../../content/institutional/sources.json');
const BANKS = require('../../assets/data/macro/central-banks.json');
const DAY = 864e5, finite = v => typeof v === 'number' && Number.isFinite(v);
// file on disk -> [data branch, path in the branch, source ids that supply it]
const FILES = Object.freeze({
  markets: ['terminal-data', 'markets.json', ['yahoo']], equities: ['terminal-data', 'equities.json', ['yahoo']], sentiment: ['terminal-data', 'sentiment.json', ['yahoo']],
  cot: ['terminal-data', 'cot.json', ['cftc']], options: ['terminal-data', 'options.json', ['cboe']], earnings: ['terminal-data', 'earnings.json', ['nasdaq']],
  policy: ['terminal-data', 'policy.json', ['bis']], scanner: ['terminal-data', 'scanner.json', ['nasdaq']], desk: ['macro-data', 'desk.json', ['treasury', 'nyfed', 'ecb', 'mof', 'boe']],
  economy: ['market-discovery-data', 'economy.json', ['bls', 'treasury', 'nyfed']], filings: ['market-discovery-data', 'filings.json', ['sec']], history: ['market-discovery-data', 'history.json', ['yahoo']], fundamentals: ['fundamentals-data', 'fundamentals.json', ['sec']],
  us: ['finance-data', 'us.json', ['fred']], calendar: ['research-data', 'assets/data/research/calendar.json', ['forexfactory']], releases: ['research-data', 'assets/data/research/events.json', ['forexfactory']],
  memory: ['institutional-data', 'memory.json', ['fynx']]
});
const REQUIRED = ['markets', 'equities', 'desk'];
// Yields are quoted in percent, so their moves are basis points. Volatility indices move in points.
const kindOf = q => q.group === 'Yields' ? 'yield' : q.group === 'Volatility' ? 'points' : 'percent';
const LIMITS = {yield: [0, 25], points: [1, 400], percent: [0, 1e7]};

function load(dir) {
  const raw = {}, errors = [];
  for (const name of Object.keys(FILES)) {
    const file = path.join(dir, name + '.json');
    if (!fs.existsSync(file)) { errors.push(name); continue; }
    try { raw[name] = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { errors.push(name); }
  }
  raw.missing = errors;
  return raw;
}

/* Which session a price belongs to, by its own time stamp in New York. */
function quote(q, now, session) {
  const kind = kindOf(q), [low, high] = LIMITS[kind], time = Date.parse(q.asOf), problems = [];
  if (!finite(q.price) || q.price <= low && !(kind === 'yield' && q.price > -2) || q.price > high) return {error: 'no usable price'};
  if (!Number.isFinite(time) || time > now + 6e5) return {error: 'no valid observation time'};
  const history = (Array.isArray(q.history) ? q.history : []).filter(r => Array.isArray(r) && /^\d{4}-\d\d-\d\d$/.test(r[0]) && finite(r[1]) && r[1] > 0);
  const date = C.eastern(time).date, crypto = q.group === 'Crypto', fx = /^FX/.test(q.group);
  const us = /^(?:Equity funds|Sector funds|Thematic funds|Factor funds|Bond funds|Commodity funds|International funds|Stocks|Yields|Volatility)$/.test(q.group) || ['^GSPC', '^DJI', '^IXIC', '^NDX', '^RUT'].includes(q.symbol);
  // The close before this observation. The provider's own previous close is used only when the dated history has none.
  const last = history.at(-1), before = last && (Math.abs(last[1] / q.price - 1) < 1e-9 || last[0] >= (crypto || fx ? new Date(time).toISOString().slice(0, 10) : date)) ? history.at(-2) : last;
  const previous = before ? before[1] : q.previousClose;
  // A dated history can miss a day. The change then covers more than one session, and the report says since when.
  const american = us || /futures|Energy|Metals|Agriculture/.test(q.group) || q.symbol === 'DX-Y.NYB', shut = d => C.weekday(d) % 6 === 0 || (american ? !C.isTradingDay(d) : /-(?:12-25|01-01)$/.test(d)), back = d => { do d = C.addDays(d, -1); while (!crypto && shut(d)); return d; }, seen = crypto || fx ? new Date(time).toISOString().slice(0, 10) : date;
  const since = before && before[0] < back(last[0] > seen ? seen : last[0] === before[0] ? seen : last[0]) ? before[0] : null;
  let change = null;
  if (finite(previous) && previous > 0) change = kind === 'yield' ? (q.price - previous) * 100 : kind === 'points' ? q.price - previous : (q.price / previous - 1) * 100;
  if (kind === 'percent' && finite(change) && finite(q.changePercent) && Math.abs(change - q.changePercent) > .35) problems.push(`provider change ${q.changePercent}% differs from the dated closes`);
  if (kind === 'percent' && finite(change) && Math.abs(change) > (crypto ? 60 : 25)) return {error: 'move is outside the accepted range'};
  // A day-old quote on a day when that market traded is stale. Weekends and holidays are not.
  const age = now - time, limit = crypto ? 6 * 36e5 : fx ? 3 * DAY : 5 * DAY;
  const stale = age > limit || (us && date < session);
  const close = (n, series = history) => { const row = series.at(-1 - n); return row ? row[1] : null; };
  const over = n => { const base = close(n); return finite(base) ? kind === 'yield' ? (q.price - base) * 100 : kind === 'points' ? q.price - base : (q.price / base - 1) * 100 : null; };
  const values = history.map(r => r[1]), mean = n => values.length >= n ? values.slice(-n).reduce((s, v) => s + v, 0) / n : null;
  const year = history.filter(r => r[0] < date.slice(0, 4) + '-01-01').at(-1);
  return {symbol: q.symbol, name: q.name, group: q.group, kind, price: q.price, previous, change, w1: over(5), m1: over(21), m3: over(63), ytd: year ? kind === 'yield' ? (q.price - year[1]) * 100 : kind === 'points' ? q.price - year[1] : (q.price / year[1] - 1) * 100 : null,
    ma20: mean(20), ma50: mean(50), ma200: mean(200), high20: values.length >= 20 ? Math.max(...values.slice(-20)) : null, low20: values.length >= 20 ? Math.min(...values.slice(-20)) : null,
    high52: values.length > 200 ? Math.max(...values) : null, low52: values.length > 200 ? Math.min(...values) : null, dayHigh: finite(q.dayHigh) ? q.dayHigh : null, dayLow: finite(q.dayLow) ? q.dayLow : null,
    volume: finite(q.volume) && q.volume > 0 ? q.volume : null, history, at: new Date(time).toISOString(), date, since, stale, problems, src: 'yahoo'};
}

const SURPRISES = [
  // calendar title, series id, how to turn the series into the published figure, unit, decimals
  ['CPI m/m', 'CPIAUCSL', 'mom', '%', 1], ['Core CPI m/m', 'CPILFESL', 'mom', '%', 1], ['CPI y/y', 'CPIAUCSL', 'yoy', '%', 1], ['Core CPI y/y', 'CPILFESL', 'yoy', '%', 1],
  ['Unemployment Rate', 'UNRATE', 'level', '%', 1], ['Non-Farm Employment Change', 'PAYEMS', 'diff', 'K', 0], ['JOLTS Job Openings', 'JTSJOL', 'millions', 'M', 2]
];
const amount = text => { const m = /^(-?[\d.,]+)\s*([%KMBT]?)$/.exec(String(text || '').trim()); return m ? Number(m[1].replace(/,/g, '')) : null; };
/* Actual results come from the BLS series. The forecast is the one the calendar showed before the release. */
function surprises(raw) {
  const series = raw.economy?.series || {}, out = [], seen = new Set();
  const events = [...(raw.releases?.releases?.events || []), ...(raw.calendar?.all || []), ...(raw.memory?.releases || [])].filter(e => e.currency === 'USD');
  for (const e of events) {
    const spec = SURPRISES.find(s => s[0].toLowerCase() === String(e.title).toLowerCase()); if (!spec) continue;
    const [title, id, how, unit, digits] = spec, forecast = amount(e.forecast), day = String(e.time).slice(0, 10), rows = series[id]?.data; if (forecast === null || !rows) continue;
    const lag = id === 'JTSJOL' ? 2 : 1, month = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1 - lag, 1)).toISOString().slice(0, 10), i = rows.findIndex(r => r[0] === month);
    if (i < 12 || Date.parse(series[id].retrieved) < Date.parse(e.time) || seen.has(title + month)) continue;
    const now = rows[i][1], prior = rows[i - 1][1], year = rows[i - 12][1], actual = Number((how === 'mom' ? (now / prior - 1) * 100 : how === 'yoy' ? (now / year - 1) * 100 : how === 'diff' ? now - prior : how === 'millions' ? now / 1000 : now).toFixed(digits));
    if (!finite(actual)) continue; seen.add(title + month);
    out.push({title, day, month: month.slice(0, 7), actual, forecast, gap: Number((actual - forecast).toFixed(digits)), unit, digits});
  }
  return out.sort((a, b) => b.day.localeCompare(a.day));
}

function collect(raw, now, {config = {blockedSources: []}, stories = []} = {}) {
  const gaps = [], freshness = [], blocked = new Set(config.blockedSources || []);
  const gap = (what, why) => gaps.push({what, why});
  const use = name => {
    const ids = FILES[name][2];
    if (ids.some(id => blocked.has(id))) { if (raw[name]) gap(SOURCES[ids[0]].name, 'turned off in the source settings'); return null; }
    return raw[name] || null;
  };
  const data = Object.fromEntries(Object.keys(FILES).map(n => [n, use(n)]));
  for (const name of Object.keys(FILES)) {
    const time = raw[name]?.generatedAt || raw[name]?.updatedAt; if (name === 'memory') continue;
    freshness.push({name, at: time || null, hours: time ? Number(((now - Date.parse(time)) / 36e5).toFixed(1)) : null, sources: FILES[name][2]});
  }
  for (const name of REQUIRED) if (!data[name]) throw Error(`The ${name} snapshot is missing or switched off. No report can be written without it.`);
  const today = C.eastern(now), afterOpen = C.isTradingDay(today.date) && today.minutes >= 570;
  // The session these prices should describe: today once the market has opened, otherwise the last trading day.
  const expected = afterOpen ? today.date : C.previousTradingDay(C.isTradingDay(today.date) && today.minutes >= 570 ? C.addDays(today.date, 1) : today.date);
  const spxRaw = data.markets.quotes?.['^GSPC'], spxDate = spxRaw && C.eastern(Date.parse(spxRaw.asOf)).date;
  const session = spxDate && spxDate <= expected ? spxDate : expected;
  if (session < expected) gap('US stock prices', `the newest close available is from ${C.longDate(session)}`);
  const quotes = {}, rejected = [];
  for (const q of Object.values(data.markets.quotes || {})) {
    const r = quote(q, now, session);
    if (r.error) { rejected.push(q.symbol); gap(q.name, r.error); } else { quotes[q.symbol] = r; if (r.stale) gap(q.name, `last observed ${C.stamp(Date.parse(r.at))}`); if (r.problems.length) gap(q.name, r.problems.join('; ')); }
  }
  // After the close the Treasury's own 10-year yield replaces the delayed Cboe index, so a report shows one figure.
  const official = data.economy?.series?.DGS10?.data;
  if (official?.at(-1)?.[0] === session && !blocked.has('treasury')) {
    const history = official.slice(-260), q = quote({symbol: '^TNX', name: 'US 10-year yield', group: 'Yields', price: history.at(-1)[1], asOf: session + 'T20:30:00Z', history}, Math.max(now, Date.parse(session + 'T20:30:00Z')), session);
    if (!q.error) quotes['^TNX'] = {...q, at: session, src: 'treasury'};
  }
  if (!quotes['^GSPC'] || !quotes['^TNX'] && !data.desk.curves?.US) throw Error('The S&P 500 or the Treasury curve is not available. No report can be written.');

  // Index members: only closes from the session described.
  const members = [];
  for (const s of data.equities.indices?.sp500 || []) {
    const c = data.equities.closes?.[s], info = data.equities.info?.[s];
    if (!c || c.t !== session || !finite(c.p) || !finite(c.c) || Math.abs(c.c) > 60) continue;
    members.push({symbol: s, name: info?.n || s, sector: info?.sec || 'Unclassified', price: c.p, change: c.c, d: c.d});
  }
  const total = (data.equities.indices?.sp500 || []).length;
  if (members.length < total * .9) gap('S&P 500 members', `${members.length} of ${total} have a close for this session`);

  const curves = {};
  for (const [area, curve] of Object.entries(data.desk.curves || {})) {
    const src = {US: 'treasury', EA: 'ecb', JP: 'mof', GB: 'boe'}[area]; if (blocked.has(src) || !curve.history?.length) continue;
    const rows = curve.history, last = rows.at(-1), before = n => rows.at(-1 - n);
    curves[area] = {src, date: last.date, values: last.values, previous: before(1)?.values || {}, week: before(5)?.values || {}, month: before(21)?.values || {}, rows};
    if (now - Date.parse(last.date + 'T21:00:00Z') > 5 * DAY) gap({US: 'US Treasury curve', EA: 'Euro area curve', JP: 'Japan curve', GB: 'UK curve'}[area], `latest published day is ${C.shortDate(last.date)}`);
  }
  const fed = data.desk.fed && !blocked.has('nyfed') ? data.desk.fed : null;
  if (!fed?.odds) gap('Fed funds futures', 'prices were not available');

  const horizon = now + 45 * DAY, calendar = [];
  for (const e of [...(data.calendar?.all || []), ...(data.calendar?.nextWeek || [])]) {
    const t = Date.parse(e.time); if (!Number.isFinite(t) || e.impact === 'holiday' || calendar.some(x => x.id === e.id)) continue;
    calendar.push({id: e.id, t, title: String(e.title).slice(0, 120), currency: e.currency, impact: e.impact, forecast: e.forecast || null, previous: e.previous || null, src: 'forexfactory'});
  }
  calendar.sort((a, b) => a.t - b.t);
  const calendarTo = data.calendar?.nextWeek?.length ? null : data.calendar?.to || null;
  const banks = [];
  for (const b of BANKS.banks) for (const d of b.decisions) if (Date.parse(d + 'T23:59:59Z') >= now - DAY && Date.parse(d) < now + 100 * DAY) banks.push({bank: b.name, short: b.short, area: b.area, date: d, src: 'centralbanks'});
  banks.sort((a, b) => a.date.localeCompare(b.date));
  const earnings = (data.earnings?.events || []).filter(e => e.symbol && /^\d{4}-/.test(e.date)).map(e => ({...e, src: 'nasdaq'}));

  // SEC filings: counted by form for S&P 500 companies. A count says that a form was filed, not what it contains.
  let filings = null;
  if (data.filings?.days) {
    const inIndex = new Set(data.equities.indices?.sp500 || []), days = Object.keys(data.filings.days).sort(), insider = {}, stakes = [], events = {};
    for (const day of days) for (const [cik, company, form, , accession] of data.filings.days[day]) {
      const ticker = (data.filings.tickers?.[cik] || []).find(t => inIndex.has(t)); if (!ticker) continue;
      if (form === '4') insider[ticker] = (insider[ticker] || 0) + 1;
      if (/^SCHEDULE 13[DG]/.test(form)) stakes.push({ticker, company, form, day, cik, accession});
      if (form === '8-K') (events[ticker] ||= []).push(day);
    }
    filings = {from: days[0], to: days.at(-1), days: days.length, insider: Object.entries(insider).map(([ticker, count]) => ({ticker, count})).sort((a, b) => b.count - a.count || a.ticker.localeCompare(b.ticker)), stakes: stakes.sort((a, b) => b.day.localeCompare(a.day)), events};
  }
  const recent = stories.filter(s => { const t = Date.parse(s.publishedAt); return Number.isFinite(t) && t <= now && now - t <= 36 * 36e5 && s.sources?.length; }).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  if (!recent.length) gap('Reported news', 'no FYNX Intelligence brief was published in the past 36 hours');
  return {now, collectedAt: data.markets.generatedAt, session, expected, quotes, members, membersTotal: total, info: data.equities.info || {}, weekly: data.equities.macro || null, curves, fed, sentiment: data.sentiment, cot: data.cot, options: data.options, policy: data.policy,
    economy: data.economy?.series || {}, us: data.us?.series || {}, history: data.history, fundamentals: data.fundamentals, scanner: data.scanner, calendar, calendarTo, banks, earnings, earningsTo: data.earnings?.to || null, filings, surprises: surprises(raw), stories: recent, memory: raw.memory || null, gaps, freshness, rejected, missing: raw.missing || []};
}
module.exports = {FILES, SOURCES, load, collect, quote, surprises, amount, kindOf};
