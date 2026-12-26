'use strict';
// Desk data for Earth & Science, Health and Lifestyle & Culture pages, published hourly by the world-data job.
// Every source is free, public and keyless. Each section refreshes on its own schedule; a section that cannot be
// fetched keeps its previous values (marked stale) so a page never shows invented or silently old numbers.
//   earth.json   launches (The Space Devs), space weather (NOAA SWPC), CO2 (NOAA GML), global temperature
//                (NASA GISS), active tropical storms (NOAA NHC)
//   health.json  research (Europe PMC: peer-reviewed trials and reviews, and preprints kept apart), recalls (openFDA)
//   teams.json   current NBA, NFL, MLB and NHL teams with venue, city, founding year and head coach (Wikidata)
//   culture.json public-domain artworks (Art Institute of Chicago), trending books (Open Library),
//                travel advisories (U.S. Department of State)
const fs = require('node:fs');
const path = require('node:path');

const HOUR = 3600e3, DAY = 24 * HOUR;
const UA = 'FYNXNews/1.0 (+https://fynxnews.com; fynxteam5@gmail.com)';
const day = t => new Date(t).toISOString().slice(0, 10);
const num = v => { const n = Number(v); return Number.isFinite(n) ? n : null; };
const text = (v, max = 300) => String(v ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().slice(0, max);

/* ---------------- parsers (pure, tested) ---------------- */
function launches(json) {
  return (json?.results || []).map(l => ({
    name: text(l.name, 160), status: text(l.status?.name, 60), statusCode: text(l.status?.abbrev, 20),
    net: l.net || null, windowStart: l.window_start || null, windowEnd: l.window_end || null, precision: text(l.net_precision?.name, 20) || null,
    provider: text(l.launch_service_provider?.name, 80), rocket: text(l.rocket?.configuration?.full_name || l.rocket?.configuration?.name, 80),
    mission: text(l.mission?.name, 120) || null, orbit: text(l.mission?.orbit?.name, 60) || null,
    pad: text(l.pad?.name, 100), location: text(l.pad?.location?.name, 120),
    url: l.slug ? `https://spacelaunchnow.me/launch/${encodeURIComponent(l.slug)}/` : null
  })).filter(l => l.name && l.net && Number.isFinite(Date.parse(l.net)));
}
function kp(json) {
  const rows = Array.isArray(json) ? json : [];
  // SWPC has served this product both as objects and as rows with a header row.
  const out = rows.map(r => Array.isArray(r) ? [r[0], num(r[1])] : [r?.time_tag, num(r?.Kp ?? r?.kp_index)])
    .filter(([t, v]) => typeof t === 'string' && /^\d{4}-\d\d-\d\d/.test(t) && v != null)
    .map(([t, v]) => [t.replace(' ', 'T').replace(/(\.\d+)?$/, '') + (/[Z+]/.test(t.slice(10)) ? '' : 'Z'), v]);
  return out.slice(-24);
}
function scales(json) {
  const now = json?.['0'];
  if (!now) return null;
  const pick = k => ({scale: num(now[k]?.Scale) ?? 0, text: text(now[k]?.Text, 40) || 'none'});
  return {time: `${now.DateStamp}T${now.TimeStamp}Z`, radio: pick('R'), solar: pick('S'), geomagnetic: pick('G')};
}
function spaceAlerts(json, now = Date.now()) {
  const seen = new Set();
  return (Array.isArray(json) ? json : []).map(a => {
    const lines = String(a?.message || '').split(/\r?\n/).map(s => s.trim());
    const headline = lines.find(s => /^(WARNING|ALERT|WATCH|SUMMARY|EXTENDED WARNING|CANCEL[A-Z ]*):/.test(s));
    const issued = Date.parse(String(a?.issue_datetime || '').replace(' ', 'T') + 'Z');
    return headline && Number.isFinite(issued) ? {headline: text(headline, 160), issued: new Date(issued).toISOString(), id: text(a.product_id, 12)} : null;
  }).filter(a => a && now - Date.parse(a.issued) < 3 * DAY && !seen.has(a.headline) && seen.add(a.headline))
    .sort((x, y) => Date.parse(y.issued) - Date.parse(x.issued)).slice(0, 6);
}
function co2(csv) {
  const rows = [];
  for (const line of String(csv).split(/\r?\n/)) {
    if (!line || line.startsWith('#') || /^year/i.test(line)) continue;
    const c = line.split(',');
    const y = num(c[0]), m = num(c[1]), v = num(c[3]);
    if (y && m && v != null && v > 0) rows.push([`${y}-${String(m).padStart(2, '0')}`, v]);
  }
  if (rows.length < 24) throw Error('CO2: too few months');
  return rows.slice(-180);
}
function gistemp(csv) {
  const lines = String(csv).split(/\r?\n/);
  const header = lines.findIndex(l => /^Year,Jan,/.test(l));
  if (header < 0) throw Error('GISTEMP: header not found');
  const cols = lines[header].split(',');
  const jd = cols.indexOf('J-D');
  const annual = [];
  let latestMonth = null;
  for (const line of lines.slice(header + 1)) {
    const c = line.split(',');
    const y = num(c[0]);
    if (!y) continue;
    const v = num(c[jd]);
    if (v != null && y >= 1980) annual.push([y, v]);
    for (let m = 12; m >= 1; m--) { const mv = num(c[m]); if (mv != null) { latestMonth = [`${y}-${String(m).padStart(2, '0')}`, mv]; break; } }
  }
  if (annual.length < 10) throw Error('GISTEMP: too few years');
  return {annual, latestMonth};
}
function storms(json) {
  return (json?.activeStorms || []).map(s => ({
    name: text(s.name, 60), classification: text(s.classification, 10), intensityKt: num(s.intensity), pressureMb: num(s.pressure),
    lat: num(s.latitudeNumeric), lon: num(s.longitudeNumeric), movement: [text(s.movementDir, 10), s.movementSpeed ? `${text(s.movementSpeed, 10)} mph` : ''].filter(Boolean).join(' at ') || null,
    updated: s.lastUpdate || null, url: s.publicAdvisory?.url || `https://www.nhc.noaa.gov/`
  })).filter(s => s.name);
}
function research(json, kind) {
  return (json?.resultList?.result || []).map(r => ({
    title: text(r.title, 260).replace(/\.$/, ''), authors: text(r.authorString, 140),
    venue: kind === 'preprint' ? text(r.bookOrReportDetails?.publisher || r.journalTitle || 'Preprint server', 80) : text(r.journalTitle, 100),
    date: r.firstPublicationDate || null, type: kind === 'preprint' ? 'Preprint' : (/meta-analysis/i.test(r.pubType) ? 'Meta-analysis' : /systematic review/i.test(r.pubType) ? 'Systematic review' : /randomi[sz]ed controlled trial/i.test(r.pubType) ? 'Randomized controlled trial' : 'Study'),
    peerReviewed: kind !== 'preprint',
    url: `https://europepmc.org/article/${encodeURIComponent(r.source)}/${encodeURIComponent(r.id)}`
  })).filter(r => r.title && r.date).slice(0, 8);
}
function recalls(json, category) {
  return (json?.results || []).map(r => ({
    category, classification: text(r.classification, 12), status: text(r.status, 30), firm: text(r.recalling_firm, 100),
    product: text(r.product_description, 200), reason: text(r.reason_for_recall, 240), number: text(r.recall_number, 30),
    date: /^\d{8}$/.test(r.report_date || '') ? `${r.report_date.slice(0, 4)}-${r.report_date.slice(4, 6)}-${r.report_date.slice(6)}` : null,
    distribution: text(r.distribution_pattern, 120)
  })).filter(r => r.firm && r.date).slice(0, 8);
}
function artworks(json) {
  const base = json?.config?.iiif_url || 'https://www.artic.edu/iiif/2';
  return (json?.data || []).filter(a => a.image_id && a.is_public_domain !== false).map(a => ({
    title: text(a.title, 160), artist: text(a.artist_display, 140), date: text(a.date_display, 60), medium: text(a.medium_display, 120),
    image: `${base}/${a.image_id}/full/400,/0/default.jpg`, alt: text(a.thumbnail?.alt_text || a.title, 200),
    width: num(a.thumbnail?.width), height: num(a.thumbnail?.height), url: `https://www.artic.edu/artworks/${a.id}`
  })).filter(a => a.title).slice(0, 8);
}
function books(json) {
  return (json?.works || []).filter(w => w.cover_i && w.title).map(w => ({
    title: text(w.title, 140), author: text((w.author_name || []).join(', '), 120), year: num(w.first_publish_year),
    cover: `https://covers.openlibrary.org/b/id/${w.cover_i}-M.jpg`, url: `https://openlibrary.org${w.key}`
  })).slice(0, 10);
}
function teams(json) {
  const seen = new Set();
  return (json?.results?.bindings || []).map(b => ({
    id: (b.team?.value || '').split('/').pop(), name: text(b.teamLabel?.value, 80),
    founded: num(String(b.founded?.value || '').slice(0, 4)), venue: text(b.venue?.value, 80) || null, city: text(b.city?.value, 60) || null,
    website: /^https?:\/\//.test(b.website?.value || '') ? b.website.value.replace(/^http:/, 'https:') : null,
    coach: text(b.coach?.value, 60) || null, wikipedia: b.wikipedia?.value || null
  })).filter(t => /^Q\d+$/.test(t.id) && t.name && (t.venue || t.website) && !seen.has(t.id) && seen.add(t.id))
    .sort((a, b) => a.name.localeCompare(b.name));
}
// Current members of a league (league statement without an end date), not dissolved, typed as a sports team; venue and
// head coach only from statements without an end date.
const TEAM_QUERY = league => `SELECT ?team ?teamLabel (SAMPLE(?inception) AS ?founded) (SAMPLE(?venueLabel) AS ?venue) (SAMPLE(?cityLabel) AS ?city) (SAMPLE(?site) AS ?website) (SAMPLE(?coachLabel) AS ?coach) (SAMPLE(?article) AS ?wikipedia) WHERE {
  ?team p:P118 ?st . ?st ps:P118 wd:${league} . FILTER NOT EXISTS { ?st pq:P582 ?end }
  FILTER NOT EXISTS { ?team wdt:P576 ?dissolved }
  ?team wdt:P31/wdt:P279* wd:Q12973014 .
  OPTIONAL { ?team wdt:P571 ?inception }
  OPTIONAL { ?team p:P115 ?vs . ?vs ps:P115 ?v . FILTER NOT EXISTS { ?vs pq:P582 ?vend } ?v rdfs:label ?venueLabel . FILTER(LANG(?venueLabel) = "en") }
  OPTIONAL { ?team wdt:P159 ?c . ?c rdfs:label ?cityLabel . FILTER(LANG(?cityLabel) = "en") }
  OPTIONAL { ?team wdt:P856 ?site }
  OPTIONAL { ?team p:P286 ?hs . ?hs ps:P286 ?h . FILTER NOT EXISTS { ?hs pq:P582 ?hend } ?h rdfs:label ?coachLabel . FILTER(LANG(?coachLabel) = "en") }
  OPTIONAL { ?article schema:about ?team ; schema:isPartOf <https://en.wikipedia.org/> }
  ?team rdfs:label ?teamLabel . FILTER(LANG(?teamLabel) = "en")
} GROUP BY ?team ?teamLabel`;
const LEAGUES = {nba: 'Q155223', nfl: 'Q1215884', mlb: 'Q1163715', nhl: 'Q1215892'};
function advisories(json) {
  return (Array.isArray(json) ? json : []).map(a => {
    const title = text(a.Title, 160), level = num((/Level (\d)/i.exec(title) || [])[1]);
    return {country: title.replace(/\s*[-–]\s*Level.*$/i, ''), level, title, updated: a.Updated || a.Published || null, url: text(a.Link, 300)};
  }).filter(a => a.country && a.level && Number.isFinite(Date.parse(a.updated)))
    .sort((x, y) => Date.parse(y.updated) - Date.parse(x.updated)).slice(0, 12);
}

/* ---------------- sources ---------------- */
const RESEARCH_TOPICS = {
  general: '',
  nutrition: ' AND (TITLE:diet* OR TITLE:nutrition* OR TITLE:food*)',
  fitness: ' AND (TITLE:exercise OR TITLE:"physical activity" OR TITLE:fitness OR TITLE:training)',
  mental: ' AND (TITLE:depress* OR TITLE:anxiety OR TITLE:"mental health" OR TITLE:psychiatric*)'
};
const ART_TOPICS = {arts: 'painting', architecture: 'architecture', design: 'design', textiles: 'textile'};
const epmc = q => `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(q)}&format=json&resultType=lite&pageSize=12&sort=${encodeURIComponent('P_PDATE_D desc')}`;
const SECTIONS = {
  earth: {
    launches: {every: 3 * HOUR, source: 'The Space Devs Launch Library 2', link: 'https://thespacedevs.com/llapi',
      run: async get => launches(await get('https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=12&mode=normal&hide_recent_previous=true'))},
    spaceWeather: {every: HOUR, source: 'NOAA Space Weather Prediction Center', link: 'https://www.swpc.noaa.gov/',
      run: async (get, _getText, now) => {
        const [k, s, a] = await Promise.allSettled([get('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json'), get('https://services.swpc.noaa.gov/products/noaa-scales.json'), get('https://services.swpc.noaa.gov/products/alerts.json')]);
        if (k.status === 'rejected' && s.status === 'rejected') throw k.reason;
        return {kp: k.status === 'fulfilled' ? kp(k.value) : [], scales: s.status === 'fulfilled' ? scales(s.value) : null, alerts: a.status === 'fulfilled' ? spaceAlerts(a.value, now) : []};
      }},
    co2: {every: DAY, source: 'NOAA Global Monitoring Laboratory, Mauna Loa Observatory', link: 'https://gml.noaa.gov/ccgg/trends/',
      run: async (get, getText) => ({unit: 'ppm', monthly: co2(await getText('https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_mm_mlo.csv'))})},
    temperature: {every: DAY, source: 'NASA GISS Surface Temperature Analysis (GISTEMP v4)', link: 'https://data.giss.nasa.gov/gistemp/',
      run: async (get, getText) => ({unit: '°C vs 1951–1980', ...gistemp(await getText('https://data.giss.nasa.gov/gistemp/tabledata_v4/GLB.Ts+dSST.csv'))})},
    storms: {every: HOUR, source: 'NOAA National Hurricane Center (Atlantic, eastern and central Pacific)', link: 'https://www.nhc.noaa.gov/',
      run: async get => storms(await get('https://www.nhc.noaa.gov/CurrentStorms.json'))}
  },
  health: {
    research: {every: 12 * HOUR, source: 'Europe PMC', link: 'https://europepmc.org/',
      run: async get => {
        const to = day(Date.now()), from = day(Date.now() - 60 * DAY), out = {};
        for (const [topic, extra] of Object.entries(RESEARCH_TOPICS)) {
          const peer = await get(epmc(`(PUB_TYPE:"Randomized Controlled Trial" OR PUB_TYPE:"Meta-Analysis" OR PUB_TYPE:"Systematic Review") AND SRC:MED AND FIRST_PDATE:[${from} TO ${to}]${extra}`));
          const pre = await get(epmc(`SRC:PPR AND FIRST_PDATE:[${from} TO ${to}]${extra || ' AND (TITLE:trial OR TITLE:cohort OR TITLE:patients)'}`));
          out[topic] = {peerReviewed: research(peer, 'peer'), preprints: research(pre, 'preprint')};
        }
        return out;
      }},
    recalls: {every: 6 * HOUR, source: 'U.S. Food and Drug Administration (openFDA enforcement reports)', link: 'https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts',
      run: async get => {
        const out = {};
        for (const c of ['drug', 'food', 'device']) out[c] = recalls(await get(`https://api.fda.gov/${c}/enforcement.json?sort=report_date:desc&limit=10`), c);
        return out;
      }}
  },
  teams: {
    leagues: {every: 7 * DAY, source: 'Wikidata (community-maintained, CC0)', link: 'https://www.wikidata.org/',
      run: async get => {
        const out = {};
        for (const [k, q] of Object.entries(LEAGUES)) {
          const list = teams(await get('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(TEAM_QUERY(q))));
          if (list.length < 20) throw Error(`Wikidata: only ${list.length} ${k} teams`);
          out[k] = list;
        }
        return out;
      }}
  },
  culture: {
    artworks: {every: DAY, source: 'Art Institute of Chicago (public-domain works, CC0)', link: 'https://www.artic.edu/open-access/open-access-images',
      run: async get => {
        const page = 1 + Math.floor(Date.now() / DAY) % 10, out = {};
        const fields = 'id,title,artist_display,date_display,image_id,medium_display,is_public_domain,thumbnail';
        for (const [k, q] of Object.entries(ART_TOPICS)) out[k] = artworks(await get(`https://api.artic.edu/api/v1/artworks/search?q=${encodeURIComponent(q)}&query%5Bterm%5D%5Bis_public_domain%5D=true&limit=8&page=${page}&fields=${fields}`));
        return out;
      }},
    books: {every: 6 * HOUR, source: 'Open Library trending (Internet Archive)', link: 'https://openlibrary.org/trending/daily',
      run: async get => books(await get('https://openlibrary.org/trending/daily.json?limit=20'))},
    travel: {every: 6 * HOUR, source: 'U.S. Department of State travel advisories', link: 'https://travel.state.gov/content/travel/en/traveladvisories/traveladvisories.html',
      run: async get => advisories(await get('https://cadataapi.state.gov/api/TravelAdvisories'))}
  }
};

function readJSON(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } }
async function refresh(outDir, prevDir, request = fetch, now = Date.now()) {
  const call = async (url, as) => {
    const res = await request(url, {headers: {Accept: as === 'json' ? 'application/json' : 'text/plain', 'User-Agent': UA, 'AIC-User-Agent': UA}, signal: AbortSignal.timeout(25000)});
    if (!res.ok) throw Error(`${new URL(url).hostname}: HTTP ${res.status}`);
    return as === 'json' ? res.json() : res.text();
  };
  const get = url => call(url, 'json'), getText = url => call(url, 'text');
  const report = {};
  for (const [file, sections] of Object.entries(SECTIONS)) {
    const prev = (prevDir && readJSON(path.join(prevDir, file + '.json'))) || {};
    const out = {version: 1, generatedAt: new Date(now).toISOString()};
    for (const [key, s] of Object.entries(sections)) {
      const old = prev[key];
      if (old?.data && now - Date.parse(old.fetchedAt) < s.every) { out[key] = old; report[`${file}.${key}`] = 'kept'; continue; }
      try {
        out[key] = {source: s.source, link: s.link, fetchedAt: new Date(now).toISOString(), data: await s.run(get, getText, now)};
        report[`${file}.${key}`] = 'fresh';
      } catch (e) {
        if (old?.data) out[key] = {...old, stale: true};
        report[`${file}.${key}`] = 'failed: ' + e.message;
        console.warn(`::warning::${file}.${key}: ${e.message}${old?.data ? ' (kept previous values)' : ''}`);
      }
    }
    fs.writeFileSync(path.join(outDir, file + '.json'), JSON.stringify(out) + '\n');
  }
  return report;
}

module.exports = {launches, kp, scales, spaceAlerts, co2, gistemp, storms, research, recalls, artworks, books, advisories, teams, TEAM_QUERY, LEAGUES, refresh, SECTIONS};
if (require.main === module) {
  const [outDir, prevDir] = process.argv.slice(2);
  refresh(outDir, prevDir).then(r => console.log('desk data', JSON.stringify(r))).catch(e => { console.error(e.message); process.exit(1); });
}
