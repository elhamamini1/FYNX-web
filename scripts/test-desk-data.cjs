'use strict';
// Desk reference data: parsers for each public source (fixtures in the sources' own formats), the hourly collector's
// refresh and fallback rules, the panels each desk shows, and where the build places them.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const D = require('./refresh-desk-data.cjs');
const root = path.join(__dirname, '..');

const NOW = Date.parse('2026-12-21T16:00:00Z');
const FIX = {
  ll2: {count: 2, results: [
    {id: 'a', slug: 'falcon-9-block-5-starlink-group-12-9', name: 'Falcon 9 Block 5 | Starlink Group 12-9', status: {name: 'Go for Launch', abbrev: 'Go'}, net: '2026-12-22T03:10:00Z', window_start: '2026-12-22T03:10:00Z', window_end: '2026-12-22T07:10:00Z', net_precision: {name: 'Minute'}, launch_service_provider: {name: 'SpaceX'}, rocket: {configuration: {name: 'Falcon 9', full_name: 'Falcon 9 Block 5'}}, mission: {name: 'Starlink Group 12-9', orbit: {name: 'Low Earth Orbit'}}, pad: {name: 'Space Launch Complex 40', location: {name: 'Cape Canaveral SFS, FL, USA'}}},
    {id: 'b', slug: 'tbd', name: 'Unscheduled | TBD', status: {name: 'To Be Determined'}, net: 'not a date'}]},
  kpObjects: [{time_tag: '2026-12-21T09:00:00', Kp: 2.33, a_running: 9, station_count: 8}, {time_tag: '2026-12-21T12:00:00', Kp: 4.67, a_running: 39, station_count: 8}],
  kpRows: [['time_tag', 'Kp', 'a_running', 'station_count'], ['2026-12-21 12:00:00.000', '4.67', '39', '8']],
  scales: {'0': {DateStamp: '2026-12-21', TimeStamp: '15:45:00', R: {Scale: '0', Text: 'none'}, S: {Scale: '0', Text: 'none'}, G: {Scale: '1', Text: 'minor'}}},
  alerts: [
    {product_id: 'K04W', issue_datetime: '2026-12-20 23:57:14.543', message: 'Space Weather Message Code: WARK04\r\nSerial Number: 5468\r\nIssue Time: 2026 Dec 20 2357 UTC\r\n\r\nWARNING: Geomagnetic K-index of 4 expected \nValid From: 2026 Dec 20 2350 UTC'},
    {product_id: 'K04W', issue_datetime: '2026-12-20 23:58:00.000', message: 'WARNING: Geomagnetic K-index of 4 expected '},
    {product_id: 'A20F', issue_datetime: '2026-12-01 10:00:00.000', message: 'ALERT: Old alert'}],
  co2: '# --------------------------------------------------------------------\n# USE OF NOAA GML DATA\nyear,month,decimal date,average,deseasonalized,ndays,sdev,unc\n' +
    Array.from({length: 30}, (_, i) => { const y = 2024 + Math.floor((i + 5) / 12), m = (i + 5) % 12 + 1; return `${y},${m},${y + m / 12},${(422 + i * 0.2).toFixed(2)},${(422 + i * 0.2).toFixed(2)},25,0.5,0.1`; }).join('\n') + '\n2026,12,2026.9,-99.99,-99.99,-1,-9.99,-9.99',
  giss: 'Land-Ocean: Global Means\nYear,Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec,J-D,D-N,DJF,MAM,JJA,SON\n' +
    Array.from({length: 46}, (_, i) => `${1980 + i},${Array(12).fill((0.2 + i * 0.02).toFixed(2)).join(',')},${(0.2 + i * 0.02).toFixed(2)},***,***,***,***,***`).join('\n') +
    '\n2026,1.20,1.25,1.31,1.22,1.18,1.10,1.15,1.19,1.21,1.24,1.26,***,***,***,***,***,***,***',
  nhc: {activeStorms: [{id: 'ep212026', name: 'Raymond', classification: 'HU', intensity: '85', pressure: '975', latitudeNumeric: 15.2, longitudeNumeric: -105.1, movementDir: 'WNW', movementSpeed: '12', lastUpdate: '2026-12-21T15:00:00.000Z', publicAdvisory: {url: 'https://www.nhc.noaa.gov/text/refresh/MIATCPEP1+shtml/211450.shtml'}}]},
  epmcPeer: {resultList: {result: [{id: '41234567', source: 'MED', title: 'Effect of a Mediterranean diet on cardiovascular events: a randomized controlled trial.', authorString: 'Smith A, Lee B.', journalTitle: 'N Engl J Med', firstPublicationDate: '2026-12-15', pubType: 'randomized controlled trial; research-article; journal article'}, {id: '41234568', source: 'MED', title: 'Exercise for depression: a systematic review and meta-analysis.', authorString: 'Doe C.', journalTitle: 'BMJ', firstPublicationDate: '2026-12-10', pubType: 'meta-analysis; systematic review; journal article'}]}},
  epmcPre: {resultList: {result: [{id: 'PPR123', source: 'PPR', title: 'Early results of a cohort of 2,000 patients', authorString: 'Roe D.', bookOrReportDetails: {publisher: 'medRxiv'}, firstPublicationDate: '2026-12-18', pubType: 'preprint'}]}},
  fda: {results: [{recall_number: 'D-0123-2027', reason_for_recall: 'Lack of sterility assurance.', product_description: 'Saline flush syringes, 10 mL', recalling_firm: 'Acme Medical Inc.', classification: 'Class I', status: 'Ongoing', report_date: '20261217', distribution_pattern: 'Nationwide'}, {recall_number: 'x', recalling_firm: '', report_date: '20261217'}]},
  aic: {config: {iiif_url: 'https://www.artic.edu/iiif/2'}, data: [{id: 27992, title: 'A Sunday on La Grande Jatte — 1884', artist_display: 'Georges Seurat\nFrench, 1859–1891', date_display: '1884–86', image_id: '2d484387-2509-5e8e-2c43-22f9981972eb', medium_display: 'Oil on canvas', is_public_domain: true, thumbnail: {alt_text: 'Painting of people in a park by a river.', width: 3000, height: 2000}}, {id: 1, title: 'No image', image_id: null}]},
  ol: {works: [{key: '/works/OL82563W', title: "Harry Potter and the Philosopher's Stone", author_name: ['J. K. Rowling'], first_publish_year: 1997, cover_i: 10521270}, {key: '/works/OL1W', title: 'No cover'}]},
  wikidata: {head: {vars: ['team', 'teamLabel']}, results: {bindings: [
    ...Array.from({length: 29}, (_, i) => ({team: {type: 'uri', value: `http://www.wikidata.org/entity/Q${1000 + i}`}, teamLabel: {value: `Team ${String(i).padStart(2, '0')}`}, founded: {value: '1946-01-01T00:00:00Z'}, venue: {value: `Arena ${i}`}, city: {value: `City ${i}`}, website: {type: 'uri', value: `http://team${i}.example.com/`}, wikipedia: {value: `https://en.wikipedia.org/wiki/Team_${i}`}})),
    {team: {value: 'http://www.wikidata.org/entity/Q131371'}, teamLabel: {value: 'Boston Celtics'}, founded: {value: '1946-01-01T00:00:00Z'}, venue: {value: 'TD Garden'}, city: {value: 'Boston'}, website: {value: 'http://www.celtics.com/'}, coach: {value: 'Joe Mazzulla'}, wikipedia: {value: 'https://en.wikipedia.org/wiki/Boston_Celtics'}},
    {team: {value: 'http://www.wikidata.org/entity/Q131371'}, teamLabel: {value: 'Boston Celtics'}, venue: {value: 'TD Garden'}},
    {team: {value: 'http://www.wikidata.org/entity/Q999'}, teamLabel: {value: 'St. Louis Stallions'}}]}},
  state: [{Title: 'Mexico - Level 2: Exercise Increased Caution', Link: 'https://travel.state.gov/content/travel/en/traveladvisories/traveladvisories/mexico-travel-advisory.html', Category: ['MX'], Summary: '<p>Exercise increased caution.</p>', id: '1', Published: '2026-01-02T00:00:00-05:00', Updated: '2026-12-19T10:00:00-05:00'}, {Title: 'Japan - Level 1: Exercise Normal Precautions', Link: 'https://travel.state.gov/japan', Updated: '2026-12-20T10:00:00-05:00'}, {Title: 'Garbage', Updated: 'never'}]
};

test('Space, climate and storm parsers read the agencies’ formats and drop unusable rows', () => {
  const l = D.launches(FIX.ll2);
  assert.equal(l.length, 1);
  assert.deepEqual([l[0].provider, l[0].rocket, l[0].location, l[0].orbit, l[0].status], ['SpaceX', 'Falcon 9 Block 5', 'Cape Canaveral SFS, FL, USA', 'Low Earth Orbit', 'Go for Launch']);
  assert.equal(l[0].url, 'https://spacelaunchnow.me/launch/falcon-9-block-5-starlink-group-12-9/');
  assert.deepEqual(D.kp(FIX.kpObjects).at(-1), ['2026-12-21T12:00:00Z', 4.67]);
  assert.deepEqual(D.kp(FIX.kpRows), [['2026-12-21T12:00:00Z', 4.67]], 'header row skipped, older row format');
  assert.deepEqual(D.scales(FIX.scales).geomagnetic, {scale: 1, text: 'minor'});
  const al = D.spaceAlerts(FIX.alerts, NOW);
  assert.deepEqual(al.map(a => a.headline), ['WARNING: Geomagnetic K-index of 4 expected'], 'deduplicated, older than 3 days dropped');
  const c = D.co2(FIX.co2);
  assert.equal(c.length, 30, 'missing month (-99.99) skipped');
  assert.deepEqual(c[0], ['2024-06', 422]);
  assert.throws(() => D.co2('year,month\n2026,1,1,420'), /too few/);
  const g = D.gistemp(FIX.giss);
  assert.equal(g.annual.length, 46);
  assert.deepEqual(g.annual.at(-1), [2025, 1.1]);
  assert.deepEqual(g.latestMonth, ['2026-11', 1.26], 'latest month read from the incomplete year');
  assert.throws(() => D.gistemp('nothing'), /header/);
  const s = D.storms(FIX.nhc);
  assert.deepEqual([s[0].name, s[0].classification, s[0].intensityKt, s[0].movement], ['Raymond', 'HU', 85, 'WNW at 12 mph']);
  assert.deepEqual(D.storms({activeStorms: []}), []);
});

test('Health parsers keep peer-reviewed research apart from preprints and read FDA recalls', () => {
  const peer = D.research(FIX.epmcPeer, 'peer');
  assert.deepEqual(peer.map(r => r.type), ['Randomized controlled trial', 'Meta-analysis']);
  assert.equal(peer[0].title, 'Effect of a Mediterranean diet on cardiovascular events: a randomized controlled trial');
  assert.equal(peer[0].url, 'https://europepmc.org/article/MED/41234567');
  assert.ok(peer.every(r => r.peerReviewed));
  const pre = D.research(FIX.epmcPre, 'preprint');
  assert.deepEqual([pre[0].type, pre[0].venue, pre[0].peerReviewed], ['Preprint', 'medRxiv', false]);
  const r = D.recalls(FIX.fda, 'drug');
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].classification, r[0].date, r[0].firm], ['Class I', '2026-12-17', 'Acme Medical Inc.']);
});

test('Culture parsers: public-domain artworks with images, books with covers, dated travel advisories', () => {
  const a = D.artworks(FIX.aic);
  assert.equal(a.length, 1);
  assert.equal(a[0].image, 'https://www.artic.edu/iiif/2/2d484387-2509-5e8e-2c43-22f9981972eb/full/400,/0/default.jpg');
  assert.equal(a[0].url, 'https://www.artic.edu/artworks/27992');
  assert.equal(a[0].artist, 'Georges Seurat French, 1859–1891');
  const b = D.books(FIX.ol);
  assert.deepEqual([b.length, b[0].cover, b[0].url], [1, 'https://covers.openlibrary.org/b/id/10521270-M.jpg', 'https://openlibrary.org/works/OL82563W']);
  const t = D.advisories(FIX.state);
  assert.deepEqual(t.map(x => [x.country, x.level]), [['Japan', 1], ['Mexico', 2]], 'newest first, invalid rows dropped');
});

function fakeFetch(fail = new Set()) {
  const calls = [];
  const body = url => {
    if (/thespacedevs/.test(url)) return FIX.ll2;
    if (/k-index/.test(url)) return FIX.kpObjects;
    if (/noaa-scales/.test(url)) return FIX.scales;
    if (/alerts\.json/.test(url)) return FIX.alerts;
    if (/co2_mm_mlo/.test(url)) return FIX.co2;
    if (/gistemp/.test(url)) return FIX.giss;
    if (/CurrentStorms/.test(url)) return FIX.nhc;
    if (/europepmc/.test(url)) return /SRC%3APPR/.test(url) ? FIX.epmcPre : FIX.epmcPeer;
    if (/api\.fda\.gov/.test(url)) return FIX.fda;
    if (/artic\.edu/.test(url)) return FIX.aic;
    if (/openlibrary/.test(url)) return FIX.ol;
    if (/state\.gov/.test(url)) return FIX.state;
    if (/wikidata/.test(url)) return FIX.wikidata;
    return null;
  };
  const fn = async url => {
    calls.push(url);
    const host = new URL(url).hostname;
    if (fail.has(host)) return {ok: false, status: 503};
    const b = body(url);
    return {ok: b != null, status: b == null ? 404 : 200, json: async () => b, text: async () => (typeof b === 'string' ? b : JSON.stringify(b))};
  };
  fn.calls = calls;
  return fn;
}

test('Team profiles: current league members from Wikidata, one row per team, proposals without a venue or site dropped', () => {
  const t = D.teams(FIX.wikidata);
  assert.equal(t.length, 30);
  const celtics = t.find(x => x.id === 'Q131371');
  assert.deepEqual(celtics, {id: 'Q131371', name: 'Boston Celtics', founded: 1946, venue: 'TD Garden', city: 'Boston', website: 'https://www.celtics.com/', coach: 'Joe Mazzulla', wikipedia: 'https://en.wikipedia.org/wiki/Boston_Celtics'});
  assert.ok(!t.some(x => x.name === 'St. Louis Stallions'));
  const q = D.TEAM_QUERY(D.LEAGUES.nba);
  assert.match(q, /wd:Q155223/);
  for (const guard of ['FILTER NOT EXISTS { ?st pq:P582 ?end }', 'FILTER NOT EXISTS { ?team wdt:P576 ?dissolved }', 'wd:Q12973014', 'FILTER NOT EXISTS { ?hs pq:P582 ?hend }', 'FILTER NOT EXISTS { ?vs pq:P582 ?vend }']) assert.ok(q.includes(guard), guard);
});

test('Collector writes earth, health and culture files, refreshes on schedule and keeps old values on failure', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fynx-desk-'));
  const out1 = path.join(dir, 'a'), out2 = path.join(dir, 'b'), out3 = path.join(dir, 'c');
  for (const d of [out1, out2, out3]) fs.mkdirSync(d);
  const f1 = fakeFetch();
  const r1 = await D.refresh(out1, null, f1, NOW);
  assert.ok(Object.values(r1).every(v => v === 'fresh'), JSON.stringify(r1));
  const earth = JSON.parse(fs.readFileSync(path.join(out1, 'earth.json'), 'utf8'));
  assert.equal(earth.launches.data.length, 1);
  assert.equal(earth.co2.data.unit, 'ppm');
  assert.equal(earth.temperature.source, 'NASA GISS Surface Temperature Analysis (GISTEMP v4)');
  const health = JSON.parse(fs.readFileSync(path.join(out1, 'health.json'), 'utf8'));
  assert.deepEqual(Object.keys(health.research.data), ['general', 'nutrition', 'fitness', 'mental']);
  assert.equal(health.research.data.nutrition.preprints[0].type, 'Preprint');
  assert.deepEqual(Object.keys(health.recalls.data), ['drug', 'food', 'device']);
  const culture = JSON.parse(fs.readFileSync(path.join(out1, 'culture.json'), 'utf8'));
  assert.deepEqual(Object.keys(culture.artworks.data), ['arts', 'architecture', 'design', 'textiles']);
  assert.ok(f1.calls.every(u => u.startsWith('https://')));
  // One hour later: hourly sections refresh, daily ones are kept; NOAA SWPC down keeps its last values.
  const f2 = fakeFetch(new Set(['services.swpc.noaa.gov']));
  const r2 = await D.refresh(out2, out1, f2, NOW + 3600e3 + 1);
  assert.equal(r2['earth.co2'], 'kept');
  assert.equal(r2['earth.storms'], 'fresh');
  assert.match(r2['earth.spaceWeather'], /^failed/);
  const earth2 = JSON.parse(fs.readFileSync(path.join(out2, 'earth.json'), 'utf8'));
  assert.equal(earth2.spaceWeather.stale, true);
  assert.equal(earth2.spaceWeather.fetchedAt, earth.spaceWeather.fetchedAt);
  // No previous values and the source fails: the section is left out (the page says it is unavailable).
  const r3 = await D.refresh(out3, null, fakeFetch(new Set(['openlibrary.org'])), NOW);
  assert.match(r3['culture.books'], /^failed/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(out3, 'culture.json'), 'utf8')).books, undefined);
  fs.rmSync(dir, {recursive: true, force: true});
});

async function render(desk, files) {
  const dom = new JSDOM(`<!doctype html><body><div class="dm" data-desk-module="${desk}"></div></body>`, {url: 'https://fynxnews.com/news/' + desk, runScripts: 'outside-only'});
  const w = dom.window;
  w.fetch = async url => { const name = String(url).split('/').pop().replace('.json', ''); const body = files[name]; return {ok: !!body, json: async () => body}; };
  w.eval(fs.readFileSync(path.join(root, 'assets/js/desk-modules.js'), 'utf8'));
  const host = w.document.querySelector('[data-desk-module]');
  for (let i = 0; i < 50 && !host.children.length; i++) await new Promise(r => setTimeout(r, 10));
  return {w, host};
}

test('Each desk shows its panels with sources and retrieval times, and says when data is unavailable', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fynx-desk-ui-'));
  await D.refresh(dir, null, fakeFetch(), Date.now());
  const files = Object.fromEntries(['earth', 'health', 'culture', 'teams'].map(f => [f, JSON.parse(fs.readFileSync(path.join(dir, f + '.json'), 'utf8'))]));
  files.hazards = {generatedAt: '2026-12-21T15:00:00Z', quakes: [{mag: 7.1, place: 'East of Hokkaido, Japan', time: '2026-12-18T12:54:45.853Z', depth: 80, tsunami: true, url: 'https://earthquake.usgs.gov/earthquakes/eventpage/us7000u727'}], alerts: [{src: 'GDACS', type: 'flood', title: 'Flood in Italy', level: 'low', from: '2026-12-17T01:00:00.000Z', url: 'https://www.gdacs.org/report.aspx?eventid=1104328'}]};
  // Launch times in the fixture are in the past for a real clock; give the panel one ahead.
  files.earth.launches.data[0].net = new Date(Date.now() + 86400e3).toISOString();
  const expect = {
    earth: [/Earthquakes and disaster alerts now/, /M7\.1/, /tsunami flag/, /Global surface temperature/, /Atmospheric carbon dioxide/],
    space: [/Upcoming rocket launches/, /SpaceX · Cape Canaveral SFS, FL, USA · Low Earth Orbit · Go for Launch/, /Space weather/, /G1minor/, /WARNING: Geomagnetic K-index of 4 expected/],
    'natural-disasters': [/Active tropical storms/, /Raymond/],
    nutrition: [/New nutrition research/, /Preprints: not peer reviewed/, /Food recalls/, /Class I/],
    'mental-health': [/If you need help now/, /988/, /New mental health research/],
    health: [/FDA recalls/, /Drugs/, /Medical devices/],
    arts: [/From a public-domain collection/, /A Sunday on La Grande Jatte/],
    books: [/Trending books today/, /Harry Potter/],
    travel: [/Latest U\.S\. travel advisory changes/, /Level 1/, /Japan/],
    basketball: [/NBA teams/, /30 current teams/, /Boston Celtics/, /head coach Joe Mazzulla/, /Wikidata/]
  };
  for (const [desk, patterns] of Object.entries(expect)) {
    const {w, host} = await render(desk, files);
    const text = host.textContent;
    for (const re of patterns) assert.match(text, re, desk);
    assert.doesNotMatch(text, /NaN|undefined|Invalid Date/, desk);
    for (const p of host.querySelectorAll('.dm-panel')) if (!/help now/.test(p.textContent)) assert.match(p.textContent, /Source/, desk + ' panel cites its source');
    for (const img of host.querySelectorAll('img')) assert.ok(img.alt && img.width && img.height && img.loading === 'lazy', desk + ' image has alt text and size');
    w.close();
  }
  const team = await render('teams-players', files);
  assert.equal(team.host.querySelectorAll('.dm-panel').length, 4);
  const input = team.host.querySelector('.dm-filter input');
  input.value = 'celtics'; input.dispatchEvent(new team.w.Event('input'));
  assert.deepEqual([...team.host.querySelectorAll('.dm-panel')[0].querySelectorAll('.dm-teams li')].filter(li => !li.hidden).map(li => li.querySelector('a,strong').textContent), ['Boston Celtics']);
  team.w.close();
  const {w, host} = await render('space', {});
  assert.equal(host.querySelectorAll('.dm-panel').length, 2);
  assert.match(host.textContent, /unavailable right now/);
  w.close();
  fs.rmSync(dir, {recursive: true, force: true});
});

test('The build places panels under the stories on the mapped desks only', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fynx-dm-'));
  for (const d of ['assets/js', 'news', 'content/sections']) fs.mkdirSync(path.join(tmp, d), {recursive: true});
  for (const f of ['assets/js/public-sections.js', 'assets/js/local-news.js', 'assets/js/places.js']) fs.copyFileSync(path.join(root, f), path.join(tmp, f));
  for (const f of fs.readdirSync(path.join(root, 'content/sections'))) fs.copyFileSync(path.join(root, 'content/sections', f), path.join(tmp, 'content/sections', f));
  fs.copyFileSync(path.join(root, 'news/economics.html'), path.join(tmp, 'news/economics.html'));
  require('./build-sections.cjs').build(tmp);
  const {DESKS} = (() => { const w = {}; new Function('window', 'globalThis', fs.readFileSync(path.join(root, 'assets/js/desk-modules.js'), 'utf8'))(w, w); return w.FynxDeskModules; })();
  for (const desk of Object.keys(DESKS)) {
    const html = fs.readFileSync(path.join(tmp, `news/${desk}.html`), 'utf8');
    assert.ok(html.indexOf('data-desk-module="' + desk + '"') > html.indexOf('class="newsroom-layout"'), desk + ' panel under the stories');
    assert.match(html, /desk-modules\.js\?v=/);
  }
  for (const other of ['markets', 'taxes', 'wildlife', 'tennis']) {
    const f = path.join(tmp, `news/${other}.html`);
    if (fs.existsSync(f)) assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /data-desk-module/, other);
  }
  fs.rmSync(tmp, {recursive: true, force: true});
});
