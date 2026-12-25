'use strict';
// Local News states and Country News countries and regions: registry, place rules (browser and collector),
// menu, generated pages, per-place data files, weather, videos and facts.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {JSDOM} = require('jsdom');
const root = path.join(__dirname, '..');
const L = require('../assets/js/local-news.js');
const {EDITIONS} = require('../assets/js/places.js');
const {groups} = require('../assets/js/public-sections.js');

const CASES = [
  // [title, url, place, expected]
  ['Idaho lawmakers debate the state budget', 'https://example.com/a', 'state-idaho', true],
  ['Flood warning issued for 3 Indiana counties', 'https://example.com/a', 'state-indiana', true],
  ['Indiana Jones ride reopens', 'https://example.com/a', 'state-indiana', false],
  ['Kansas City Chiefs win again', 'https://example.com/a', 'state-kansas', false],
  ['Kansas City Chiefs win again', 'https://example.com/a', 'state-missouri', true],
  ['West Virginia miners return to work', 'https://example.com/a', 'state-virginia', false],
  ['West Virginia miners return to work', 'https://example.com/a', 'state-west-virginia', true],
  ['EU warns Georgia could lose visa-free travel', 'https://example.com/a', 'state-georgia', false],
  ['Washington weighs new tariffs', 'https://example.com/a', 'state-washington', false],
  ['Spokane council approves housing plan', 'https://example.com/a', 'state-washington', true],
  ['Tornado, snow and dust storms hit Texas', 'https://www.seattletimes.com/a', 'state-washington', false],
  ['Winter storm closes mountain pass', 'https://www.seattletimes.com/a', 'state-washington', true],
  ['Wells Fargo cuts jobs', 'https://example.com/a', 'state-north-dakota', false],
  ['New York Times reports on tariffs', 'https://example.com/a', 'state-new-york', false],
  ['Bank of Japan raises rates', 'https://example.com/a', 'country-japan', true],
  ['Beijing responds to chip curbs', 'https://example.com/a', 'country-china', true],
  ['Lantern festival returns to Chinatown', 'https://example.com/a', 'country-china', false],
  ['Santa Fe, New Mexico, opens a museum', 'https://example.com/a', 'country-mexico', false],
  ['How to roast a turkey for Thanksgiving', 'https://example.com/a', 'country-turkey', false],
  ['Michael Jordan sells a stake in the team', 'https://example.com/a', 'country-jordan', false],
  ['Kentucky Wildcats: UK basketball falls to Duke', 'https://example.com/a', 'country-united-kingdom', false],
  ['UK inflation slows as energy costs ease', 'https://example.com/a', 'country-united-kingdom', true],
  ['Give us a break, say commuters', 'https://example.com/a', 'country-united-states', false],
  ['UK inflation slows as energy costs ease', 'https://example.com/a', 'region-europe', true],
  ['Bank of Japan raises rates', 'https://example.com/a', 'region-asia', true],
  ['Bank of Japan raises rates', 'https://example.com/a', 'region-europe', false]
];

test('Place rules accept stories about a place and reject name collisions', () => {
  for (const [title, url, place, expected] of CASES) assert.equal(L.accepts({title, url}, place), expected, `${place}: ${title}`);
  assert.equal(L.evaluateDesk({title: 'Idaho lawmakers debate the state budget'}, 'local-news').accepted, true);
  assert.equal(L.evaluateDesk({title: 'Bank of Japan raises rates'}, 'country-news').accepted, true);
  assert.equal(L.evaluateDesk({title: 'Bank of Japan raises rates'}, 'local-news').accepted, false);
});

test('The news collector applies the same rules (Python twin)', () => {
  const script = `import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('cn',${JSON.stringify(path.join(root, 'scripts/collect-news.py'))})
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
print(json.dumps([m.local_places(t,u) for t,u in json.loads(sys.stdin.read())]))`;
  const {reports} = require('./news-seed.json');
  const rows = [...CASES.map(([t, u]) => [t, u]), ...reports.filter((r, i) => r[3] === 'en' && i % 8 === 0).map(r => [r[1], r[2]])];
  const run = spawnSync('python3', ['-c', script], {input: JSON.stringify(rows), encoding: 'utf8', maxBuffer: 1e8});
  if (run.error?.code === 'ENOENT') return;
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(JSON.parse(run.stdout), rows.map(([title, url]) => L.PLACES.filter(p => L.accepts({title, url}, p.key)).map(p => p.key)));
});

test('All 50 states and every news edition are in the menu, and the menu matches the registry', () => {
  assert.equal(L.STATES.length, 50);
  assert.equal(new Set(L.STATES.map(s => s.state)).size, 50);
  assert.equal(new Set(L.PLACES.map(p => p.key)).size, L.PLACES.length);
  for (const p of L.PLACES) {
    assert.ok(p.cities.length && p.cities.every(([name, lat, lon, tz]) => name && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && new Intl.DateTimeFormat('en', {timeZone: tz})), p.key + ' cities');
    if (p.kind === 'state') assert.ok(p.publishers.length >= 5, p.key + ' publishers');
  }
  for (const c of L.COUNTRIES) for (const r of c.regions) assert.ok(L.REGIONS.some(x => x.id === r), c.key + ' region');
  const group = title => groups.find(g => g.title === title).entries;
  assert.deepEqual(group('Local News').filter(e => !e.searchOnly).map(e => e.label), ['All states', ...L.STATES.map(s => s.name)]);
  const country = group('Country News');
  assert.deepEqual(country.slice(1, 1 + EDITIONS.length).map(e => e.slug), EDITIONS.map(([, key]) => key));
  assert.deepEqual(country.map(e => e.slug).sort(), ['country-news', ...L.COUNTRIES.map(c => c.key), ...L.REGIONS.map(r => r.key)].sort());
  for (const e of country.slice(1)) assert.equal(e.label, L.find(e.slug).name);
  assert.equal(groups.findIndex(g => g.title === 'Country News'), groups.findIndex(g => g.title === 'Local News') + 1);
  const editions = [...fs.readFileSync(path.join(root, 'assets/js/newsroom-editions.js'), 'utf8').split('const sections')[0].matchAll(/\['([a-z-]+)','([^']+)'\]/g)].map(m => m[2]).filter(x => x !== 'Global');
  assert.deepEqual(EDITIONS.map(([label]) => label), editions, 'each edition of the site has a Country News page');
});

test('A menu change reaches every page: the header is versioned with the menu it loads', () => {
  // Most pages get the menu as terminal-header.js -> public-menu.js -> public-sections.js. Browsers keep each file for
  // hours under its version, so a newer list under an older header version would show the old menu on those pages.
  const versions = require('./release-asset-overrides.cjs').loadOverrides(), day = f => Number(versions[`assets/js/${f}.js`].slice(0, 8));
  assert.ok(day('public-menu') >= day('public-sections'), 'bump public-menu.js with public-sections.js');
  assert.ok(day('terminal-header') >= day('public-menu'), 'bump terminal-header.js with public-menu.js');
});

test('The build writes both hubs and one page per place', () => {
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'fynx-places-'));
  for (const dir of ['assets/js', 'news']) fs.mkdirSync(path.join(tmp, dir), {recursive: true});
  for (const f of ['public-sections', 'local-news', 'places']) fs.copyFileSync(path.join(root, `assets/js/${f}.js`), path.join(tmp, `assets/js/${f}.js`));
  fs.copyFileSync(path.join(root, 'news/economics.html'), path.join(tmp, 'news/economics.html'));
  require('./build-sections.cjs').build(tmp);
  const read = slug => fs.readFileSync(path.join(tmp, `news/${slug}.html`), 'utf8');
  const states = read('local-news'), world = read('country-news');
  for (const s of L.STATES) assert.ok(states.includes(`href="/news/${s.key}"`), s.key);
  for (const p of [...L.COUNTRIES, ...L.REGIONS]) assert.ok(world.includes(`href="/news/${p.key}"`), p.key);
  for (const p of L.PLACES) {
    const html = read(p.key);
    assert.ok(html.includes(`data-local-news="${p.key}"`) && html.includes(`<h1>${p.name}</h1>`), p.key);
    assert.ok(html.indexOf('/places.js') > 0 && html.indexOf('/places.js') < html.indexOf('/local-news.js'), 'registry loads first');
  }
  assert.ok(read('state-california').includes('href="/news/local-fresno"'), 'a state links its city pages');
  assert.ok(read('country-japan').includes('href="/news/region-asia"'));
  fs.rmSync(tmp, {recursive: true, force: true});
});

test('Per-place data files keep only headlines about the place', () => {
  const {placeFiles} = require('./refresh-world-data.cjs');
  const at = '2026-12-25T00:00:00.000Z', item = title => ({title, url: 'https://news.google.com/x', source: 'Example', publishedAt: at});
  const files = placeFiles({JP: {iso2: 'JP', data: {population: {value: 123, year: 2025}}, news: {items: [item('Bank of Japan raises rates'), item('Oil prices steady')], source: 'Google News'}},
    TR: {iso2: 'TR', data: {}, news: {items: [item('Turkey raises interest rates'), item('Turkey recipes for the holidays')]}}}, {generatedAt: at, indicatorsAt: at});
  assert.equal(Object.keys(files).length, L.COUNTRIES.length + L.REGIONS.length);
  assert.deepEqual(files['country-japan.json'].news.items.map(i => i.title), ['Bank of Japan raises rates']);
  assert.deepEqual(files['country-turkey.json'].news.items.map(i => i.title), ['Turkey raises interest rates']);
  assert.equal(files['region-asia.json'].members.JP.population, 123);
  assert.equal(files['region-asia.json'].news.items.length, 1);
  assert.equal(files['country-taiwan.json'].news, null, 'missing data stays missing');
});

const hour = i => new Date(Math.floor(Date.now() / 36e5) * 36e5 + i * 36e5).toISOString();
async function page(key, {answers = {}, load} = {}) {
  const dom = new JSDOM(`<!doctype html><main data-newsroom-page="${key}"><div class="ln-app" data-local-news="${key}"></div><h2 class="newsroom-section-label" id="latest">Latest</h2>
    <div class="newsroom-layout"><div data-newsroom-stories></div><aside class="newsroom-rail"></aside></div></main>`, {url: 'https://fynxnews.com/news/' + key, runScripts: 'outside-only', pretendToBeVisual: true});
  const w = dom.window, calls = [];
  w.fetch = async url => { calls.push(String(url)); const hit = Object.entries(answers).find(([part]) => String(url).includes(part)); return {ok: !!hit, json: async () => hit[1]}; };
  w.FynxCoverage = {load: load || (async () => { throw new Error('offline'); })};
  for (const f of ['places', 'local-news']) w.eval(fs.readFileSync(path.join(root, `assets/js/${f}.js`), 'utf8'));
  await new Promise(r => setTimeout(r, 60));
  return {w, doc: w.document, calls};
}
const video = (id, title) => ({id, title, show: 'Reuters', publisher: 'Reuters', publishedAt: hour(-20), approx: true});

test('A country page shows its forecast by city, matching videos, headlines and facts', async () => {
  const asked = [];
  const {doc, w, calls} = await page('country-japan', {
    load: async q => { asked.push(q); return {updated: hour(-1), hours: Array.from({length: 60}, (_, i) => ({time: hour(i), temp: 10, wind: 5, icon: 'lightrain', rain: 40}))}; },
    answers: {'kind=watch': {items: [video('aaaaaaaaaaa', 'Bank of Japan raises rates'), video('bbbbbbbbbbb', 'Oil prices steady')]},
      'country-japan.json': {data: {population: {value: 123366734, year: 2025}}, news: {source: 'Google News', items: [{title: 'Tokyo inflation rises', url: 'https://example.com/a', source: 'Reuters', publishedAt: hour(-2)}, {title: 'Bad link', url: 'javascript:alert(1)', publishedAt: hour(-2)}]}}}});
  assert.match(doc.querySelector('.ln-now').textContent, /10°C 50°F · Tokyo · Light rain · wind 18 km\/h/);
  assert.match(doc.querySelector('.ln-weather').textContent, /Source: MET Norway/);
  [...doc.querySelectorAll('.ln-spot')].find(b => b.textContent === 'Osaka').click();
  await new Promise(r => setTimeout(r, 30));
  assert.match(doc.querySelector('.ln-now').textContent, /Osaka/);
  assert.equal(asked.length, 2);
  assert.ok(!calls.some(u => u.includes('weather.gov')), 'the US service is not used abroad');
  assert.deepEqual([...doc.querySelectorAll('.ln-videos h3')].map(n => n.textContent), ['Bank of Japan raises rates']);
  assert.equal(doc.querySelector('iframe'), null, 'YouTube loads only after a click');
  doc.querySelector('.ln-play').click();
  assert.match(doc.querySelector('iframe').src, /^https:\/\/www\.youtube-nocookie\.com\/embed\/aaaaaaaaaaa/);
  assert.deepEqual([...doc.querySelectorAll('.ln-wire a')].map(n => n.textContent), ['Tokyo inflation rises']);
  assert.match(doc.querySelector('#ln-info').textContent, /Capital.*Tokyo.*123\.37M/);
  assert.ok(![...doc.querySelectorAll('.ln-btn')].some(b => /location/.test(b.textContent)));
  w.close();
});

test('A state page groups statewide alerts and shows state facts', async () => {
  const alert = (event, severity, areaDesc) => ({properties: {event, severity, areaDesc, ends: hour(5)}});
  const {doc, w, calls} = await page('state-idaho', {answers: {
    'alerts/active': {features: [alert('Wind Advisory', 'Moderate', 'Ada'), alert('Winter Storm Warning', 'Severe', 'Blaine'), alert('Winter Storm Warning', 'Severe', 'Custer')]},
    'states.json': {generatedAt: hour(-1), states: {ID: {unemployment: [{date: '2025-11', value: 3.6}, {date: '2026-11', value: 3.7}], disasters: []}}}}});
  assert.ok(calls.includes('https://api.weather.gov/alerts/active?area=ID'));
  const alerts = [...doc.querySelectorAll('.ln-alerts summary')].map(n => n.textContent);
  assert.equal(alerts.length, 2);
  assert.match(alerts[0], /^Winter Storm Warning · Severe .* · 2 notices$/);
  assert.match(doc.querySelector('#ln-info').textContent, /Boise.*3\.7% Nov 2026, 3\.6% a year earlier.*None in the last 120 days/);
  assert.ok(doc.querySelector('.ln-chips a[href="/news/local-boise"]'));
  w.close();
});

test('When every source is down, a page says so and invents nothing', async () => {
  const {doc, w} = await page('country-france');
  assert.match(doc.querySelector('.ln-weather').textContent, /forecast is unavailable/);
  assert.match(doc.querySelector('#ln-videos').textContent, /unavailable right now/);
  assert.match(doc.querySelector('#ln-wire').textContent, /unavailable right now/);
  assert.match(doc.querySelector('#ln-info').textContent, /Country statistics are unavailable/);
  w.close();
});
