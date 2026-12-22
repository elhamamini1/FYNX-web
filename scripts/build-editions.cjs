'use strict';
// Daily and Weekly Edition snapshots for /news/daily-edition and /news/weekly-edition.
// Runs in the hourly world-data job after the news collector. Each run rebuilds today's Daily Edition from the
// desk feeds it just wrote; earlier days are carried forward unchanged from the previous editions.json, so a
// past edition reads the same whenever it is opened. Weekly Editions are assembled from that week's dailies.
//
// Stories: for each desk, the day's English reports are grouped when their headlines share three or more significant words,
// and the stories reported by the most publishers come first (newer first on a tie). Nothing is written for a
// desk that had no reports that day.
// Rates: official daily series from FRED (Treasury yields, effective fed funds rate, Federal Reserve H.10
// exchange rates, EIA oil price), each with its own observation date.
// Events: the economic calendar the site's Calendar page already uses (Forex Factory via FYNX research).
const fs = require('node:fs');
const path = require('node:path');
const {parseCsv} = require('./refresh-housing.cjs');

const ZONE = 'America/New_York';
const DESKS = [
  ['world', 'World'], ['politics', 'Politics & Policy'], ['business', 'Business'], ['markets', 'Markets'],
  ['economics', 'Economics'], ['technology', 'Technology'], ['science', 'Science'], ['climate', 'Climate'],
  ['health', 'Health'], ['sports', 'Sports'], ['culture', 'Culture']
];
const PER_DESK = 3;
// A desk's feed is matched on broad terms, so an edition pick must also name the desk's subject in its headline.
// ("stock up on roses" is not a markets story; "Discover the cosy café" is not science.)
const TOPIC = {
  politics: /\b(president|presidential|senat\w*|congress\w*|parliament\w*|election\w*|vot(e|es|ers|ing)|minister\w*|governor|lawmakers?|legislat\w*|government|campaign|party|democrat\w*|republican\w*|supreme court|white house|cabinet|policy|bill|law|sanction\w*|diplomat\w*|prime minister)\b/i,
  business: /\b(compan(y|ies)|firm|acquir\w*|acquisition|merger|deal|ceo|chief executive|earnings|revenue|profit\w*|sales|business\w*|startup|investors?|shares|layoffs?|retail\w*|bank\w*|asset manager|ipo|brand|stake|lawsuit|bankrupt\w*)\b/i,
  markets: /\b(stocks|stock (market|exchange|index|price)s?|shares|equit(y|ies)|index|indices|nasdaq|dow|s&p|ftse|nikkei|sensex|nifty|hang seng|bonds?|yields?|treasur(y|ies)|dollar|currenc(y|ies)|forex|crude|oil prices?|gold|bitcoin|crypto\w*|markets?|investors?|traders?|trading|rall(y|ies|ied)|sell-?off|futures|ipo)\b/i,
  economics: /\b(econom\w*|inflation|gdp|tariffs?|trade|jobs|employment|unemployment|wages?|interest rates?|central bank|federal reserve|fed|recession|growth|budget|deficit|debt|tax(es)?|spending|prices|consumer|exports?|imports?)\b/i,
  technology: /\b(tech\w*|ai|artificial intelligence|openai|anthropic|google|apple|microsoft|meta|amazon|nvidia|chips?|semiconductor\w*|software|apps?|cyber\w*|data|robot\w*|digital|internet|smartphones?|computer\w*|algorithm\w*|models?)\b/i,
  science: /\b(scien\w*|research\w*|study|studies|physic\w*|chemi\w*|biolog\w*|astronom\w*|space|nasa|planet\w*|species|fossils?|genom\w*|genes?|quantum|telescope|experiment\w*|laborator\w*|university|archaeolog\w*|dinosaur\w*|evolution|methane|molecul\w*)\b/i,
  climate: /\b(climate|emissions?|carbon|warming|renewable\w*|solar|wind (power|farm|energy)|drought|floods?|wildfires?|heatwave|environment\w*|pollution|methane|net[- ]zero|clean energy|electric vehicles?|evs?|zero[- ]emission|weather|storms?|conservation)\b/i,
  health: /\b(health\w*|hospital\w*|medic\w*|disease\w*|virus\w*|outbreak|ebola|covid|flu|influenza|vaccin\w*|cancer|drugs?|fda|who|patients?|doctors?|nurses?|mental|nutrition|surgery|clinic\w*|pandemic|infection\w*|measles|diabetes|dementia|obesity|treatment)\b/i,
  sports: /\b(match\w*|game|league|cup|championship\w*|season|coach\w*|players?|team|wins?|beat|score\w*|goals?|nba|nfl|mlb|nhl|f1|formula 1|football|soccer|basketball|baseball|hockey|tennis|golf|cricket|olympic\w*|transfer|race|tournament|champions?|quarterback|striker|manager)\b/i,
  culture: /\b(films?|movies?|music\w*|singer|songs?|album|books?|novels?|author|art|artist\w*|museum|theat\w*|tv|series|actor|actress|box office|festival|concert|celebrit\w*|awards?|oscars?|grammy|exhibit\w*|dies|died|director|broadway|opera|ballet)\b/i
};
let relevance = null;
try { relevance = require('../assets/js/content-relevance.js'); } catch { /* keep topic rules only */ }
const onTopic = (title, desk) => (!TOPIC[desk] || TOPIC[desk].test(title)) && (!relevance || relevance.evaluate(title, desk).accepted);
const RATES = [
  {id: 'DGS10', label: '10-year Treasury yield', unit: 'percent', source: 'U.S. Treasury via FRED'},
  {id: 'DGS2', label: '2-year Treasury yield', unit: 'percent', source: 'U.S. Treasury via FRED'},
  {id: 'DFF', label: 'Effective federal funds rate', unit: 'percent', source: 'Federal Reserve Bank of New York via FRED'},
  {id: 'DEXUSEU', label: 'Euro (USD per EUR)', unit: 'fx', source: 'Federal Reserve H.10 via FRED'},
  {id: 'DEXJPUS', label: 'Japanese yen (JPY per USD)', unit: 'fx', source: 'Federal Reserve H.10 via FRED'},
  {id: 'DCOILWTICO', label: 'WTI crude oil (USD per barrel)', unit: 'usd', source: 'U.S. Energy Information Administration via FRED'}
];
const CALENDAR = 'https://raw.githubusercontent.com/EA-LA/FYNX-web/research-data/assets/data/research/calendar.json';
const KEEP_DAYS = 45, KEEP_WEEKS = 16;
const RATES_MAX_AGE = 6 * 3600e3;
const STOP = new Set(('a an the of to in on for and or but at by with from as is are was were be been it its this that these those ' +
  'after over into about amid says say said new will has have had not no up out more than vs how why what who when where ' +
  'can could would should may might his her their our your you we they he she them us just')
  .split(' '));

const dayIn = (iso, zone = ZONE) => new Intl.DateTimeFormat('en-CA', {timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date(iso));
function addDays(day, n) { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
// ISO week (Monday start) of a calendar day.
function weekOf(day) {
  const d = new Date(day + 'T12:00:00Z');
  const monday = addDays(day, -((d.getUTCDay() + 6) % 7));
  const thursday = new Date(addDays(monday, 3) + 'T12:00:00Z');
  const jan4 = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round(((thursday - jan4) / 864e5 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
  return {id: thursday.getUTCFullYear() + '-W' + String(week).padStart(2, '0'), from: monday, to: addDays(monday, 6)};
}

function cleanTitle(title) {
  // Syndicated copies append the outlet's name ("… | Echo News", "… - Reuters"); compare without it.
  return String(title || '').replace(/\s+[|–—-]\s+[^|–—-]{2,60}$/, '').replace(/\s+/g, ' ').trim();
}
function words(title) {
  return new Set(cleanTitle(title).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ')
    .split(' ').filter(w => w.length > 2 && !STOP.has(w)));
}
const host = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };

// Group a day's reports into stories and rank them by how many different publishers carried each one.
// Two headlines describe the same story when they share three or more significant words, or most of them.
function sameStory(a, b) {
  let n = 0;
  a.forEach(w => { if (b.has(w)) n++; });
  return n >= 3 || (n >= 2 && n / Math.min(a.size, b.size) >= 0.6);
}
function topStories(reports, limit = PER_DESK, taken = [], desk = '') {
  const base = taken.length;
  const rows = [];
  const seenUrl = new Set();
  for (const r of reports) {
    if (!Array.isArray(r) || r.length < 3) continue;
    const [at, title, url, lang] = r;
    if (lang && lang !== 'en') continue;
    if (!/^https:\/\//.test(url || '') || seenUrl.has(url) || !title || cleanTitle(title).length < 12) continue;
    if (desk && !onTopic(cleanTitle(title), desk)) continue;
    seenUrl.add(url);
    const w = words(title);
    if (w.size < 3) continue;
    rows.push({at, title: cleanTitle(title), url, source: host(url), words: w});
  }
  const index = new Map();
  rows.forEach((row, i) => row.words.forEach(w => { if (!index.has(w)) index.set(w, []); index.get(w).push(i); }));
  const cluster = rows.map(() => -1);
  const stories = [];
  rows.forEach((row, i) => {
    if (cluster[i] >= 0) return;
    const shared = new Map();
    row.words.forEach(w => index.get(w).forEach(j => { if (j > i && cluster[j] < 0) shared.set(j, (shared.get(j) || 0) + 1); }));
    const members = [i];
    for (const [j, n] of shared) {
      const union = row.words.size + rows[j].words.size - n;
      if (n >= 3 && n / union >= 0.34) members.push(j);
    }
    members.forEach(j => { cluster[j] = stories.length; });
    stories.push(members.map(j => rows[j]));
  });
  return stories
    .map(group => {
      group.sort((a, b) => String(a.at).localeCompare(String(b.at)));
      const lead = group[0];
      const publishers = new Set(group.map(r => r.source)).size;
      // Syndicated copies repeat one headline across a network's sites; independent coverage words it differently.
      const wordings = new Set(group.map(r => r.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim())).size;
      return {title: lead.title, url: lead.url, source: lead.source, at: lead.at, publishers, wordings, words: lead.words, latest: group[group.length - 1].at};
    })
    .sort((a, b) => b.wordings - a.wordings || b.publishers - a.publishers || String(b.latest).localeCompare(String(a.latest)))
    .filter(s => {
      if (taken.length >= base + limit || taken.some(w => sameStory(w, s.words))) return false;
      taken.push(s.words);
      return true;
    })
    .map(({latest, wordings, words, ...s}) => s);
}

function readJson(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } }

function deskStories(newsDir, day) {
  const taken = [];
  const desks = [];
  for (const [id, title] of DESKS) {
    const feed = readJson(path.join(newsDir, `news-${id}.json`));
    const reports = (feed?.reports || []).filter(r => Array.isArray(r) && r[0] && dayIn(r[0]) === day);
    const stories = topStories(reports, PER_DESK, taken, id);
    if (stories.length) desks.push({id, title, stories});
  }
  return desks;
}

function calendarEvents(calendar, from, to) {
  const list = Array.isArray(calendar?.all) && calendar.all.length ? calendar.all : Array.isArray(calendar?.events) ? calendar.events : [];
  return list
    .filter(e => e && e.time && ['high', 'medium'].includes(e.impact) && dayIn(e.time) >= from && dayIn(e.time) <= to)
    .sort((a, b) => String(a.time).localeCompare(String(b.time)))
    .map(e => ({time: e.time, title: String(e.title || e.name || '').slice(0, 120), currency: e.currency || '', impact: e.impact,
      ...(e.actual ? {actual: String(e.actual)} : {}), ...(e.forecast ? {forecast: String(e.forecast)} : {}), ...(e.previous ? {previous: String(e.previous)} : {})}))
    .filter(e => e.title)
    .slice(0, 40);
}

// Latest observation on or before `day`, with the change from the observation before it.
function rateOn(points, day) {
  const upTo = points.filter(([d]) => d <= day);
  if (!upTo.length) return null;
  const [date, value] = upTo[upTo.length - 1];
  const prior = upTo.length > 1 ? upTo[upTo.length - 2] : null;
  return {date, value, ...(prior ? {priorDate: prior[0], prior: prior[1]} : {})};
}
// Change across a week: last observation before the week against the latest one inside it.
function rateOverWeek(points, from, to) {
  const before = points.filter(([d]) => d < from), inside = points.filter(([d]) => d >= from && d <= to);
  if (!inside.length) return null;
  const [date, value] = inside[inside.length - 1];
  const start = before.length ? before[before.length - 1] : null;
  return {date, value, ...(start ? {priorDate: start[0], prior: start[1]} : {})};
}

async function fetchRates(previous, request, sleep) {
  const old = previous?.rates;
  if (old && Date.now() - Date.parse(old.fetchedAt || 0) < RATES_MAX_AGE) return old;
  const out = {fetchedAt: new Date().toISOString(), series: {}};
  const start = addDays(dayIn(new Date().toISOString()), -120);
  let n = 0;
  for (const s of RATES) {
    let points = null;
    for (let attempt = 0; attempt < 2 && !points; attempt++) {
      if (n++) await sleep(attempt ? 8000 : 2500);
      try {
        const res = await request(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${s.id}&cosd=${start}`, {
          headers: {Accept: 'text/csv', 'User-Agent': 'FYNXNews/1.0 (+https://fynxnews.com/news/daily-edition)'}, signal: AbortSignal.timeout(20000)});
        if (!res.ok) throw Error(s.id + ': HTTP ' + res.status);
        points = parseCsv(await res.text(), s.id).slice(-80);
      } catch (e) { if (attempt) console.warn(`::warning::${e.message}`); }
    }
    if (points) out.series[s.id] = points;
    else if (old?.series?.[s.id]) out.series[s.id] = old.series[s.id];
  }
  return out;
}

function ratesFor(rates, pick) {
  return RATES.map(s => {
    const points = rates?.series?.[s.id];
    const obs = points?.length ? pick(points) : null;
    return obs ? {id: s.id, label: s.label, unit: s.unit, source: s.source, ...obs} : null;
  }).filter(Boolean);
}

async function build({newsDir, previousFile, target, now = new Date(), request = fetch, sleep = ms => new Promise(r => setTimeout(r, ms))}) {
  const previous = readJson(previousFile);
  const today = dayIn(now.toISOString());
  const rates = await fetchRates(previous, request, sleep);
  let calendar = null;
  try {
    const res = await request(CALENDAR, {signal: AbortSignal.timeout(20000)});
    if (res.ok) calendar = await res.json();
  } catch (e) { console.warn('::warning::calendar: ' + e.message); }

  const daily = new Map((previous?.daily || []).filter(d => d && /^\d{4}-\d\d-\d\d$/.test(d.date)).map(d => [d.date, d]));
  const desks = deskStories(newsDir, today);
  const prior = daily.get(today);
  const events = calendar ? calendarEvents(calendar, today, today) : prior?.events || [];
  if (desks.length || prior) {
    daily.set(today, {
      date: today,
      updatedAt: now.toISOString(),
      desks: desks.length ? desks : prior.desks,
      events,
      // The next scheduled releases after today, so a quiet day still shows what is coming.
      next: calendar ? calendarEvents(calendar, addDays(today, 1), addDays(today, 14)).slice(0, 5) : prior?.next || [],
      rates: ratesFor(rates, points => rateOn(points, today))
    });
  }
  const days = [...daily.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, KEEP_DAYS);

  // Weekly: rebuild the current week; earlier weeks are carried forward.
  const weekly = new Map((previous?.weekly || []).filter(w => w && /^\d{4}-W\d\d$/.test(w.id)).map(w => [w.id, w]));
  const week = weekOf(today);
  const inWeek = days.filter(d => d.date >= week.from && d.date <= week.to);
  if (inWeek.length) {
    const byDesk = new Map();
    for (const d of [...inWeek].reverse()) for (const desk of d.desks || []) {
      if (!byDesk.has(desk.id)) byDesk.set(desk.id, {id: desk.id, title: desk.title, stories: []});
      byDesk.get(desk.id).stories.push(...desk.stories);
    }
    const desksWeek = DESKS.map(([id]) => byDesk.get(id)).filter(Boolean).map(desk => ({
      ...desk,
      stories: desk.stories.filter((s, i, all) => all.findIndex(x => x.url === s.url || x.title === s.title) === i)
        .sort((a, b) => b.publishers - a.publishers || String(b.at).localeCompare(String(a.at))).slice(0, 5)
    }));
    const next = weekOf(addDays(week.to, 1));
    weekly.set(week.id, {
      id: week.id, from: week.from, to: week.to, updatedAt: now.toISOString(),
      days: inWeek.map(d => d.date).sort(),
      desks: desksWeek,
      rates: ratesFor(rates, points => rateOverWeek(points, week.from, week.to)),
      events: calendar ? calendarEvents(calendar, week.from, week.to) : weekly.get(week.id)?.events || [],
      // The calendar file covers the current week; next week's schedule appears once the source publishes it.
      upcoming: calendar ? calendarEvents(calendar, next.from, next.to) : []
    });
  }
  const weeks = [...weekly.values()].sort((a, b) => b.id.localeCompare(a.id)).slice(0, KEEP_WEEKS);

  const out = {
    source: 'FYNX editions from publisher headlines (GDELT index), FRED and the FYNX economic calendar',
    calendarSource: calendar ? {name: 'Forex Factory via FYNX research', url: 'https://www.fynxfinanceworld.com/tools/economic-calendar'} : null,
    zone: ZONE,
    fetchedAt: now.toISOString(),
    rates: {fetchedAt: rates.fetchedAt, series: rates.series},
    daily: days,
    weekly: weeks
  };
  if (!out.daily.length) throw Error('No edition could be built');
  fs.writeFileSync(target, JSON.stringify(out) + '\n');
  return {days: days.length, weeks: weeks.length, desks: desks.length, events: events.length, rates: Object.keys(rates.series).length};
}

module.exports = {DESKS, RATES, topStories, cleanTitle, weekOf, dayIn, calendarEvents, rateOn, rateOverWeek, build};
if (require.main === module) {
  const [newsDir, previousFile, target] = process.argv.slice(2);
  build({newsDir, previousFile, target}).then(r => console.log('editions', JSON.stringify(r))).catch(e => { console.error(e.message); process.exit(1); });
}
