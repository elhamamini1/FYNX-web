'use strict';
// Local News: city place rules (browser and collector), generated city pages, NWS weather and alerts,
// saved and default cities, location only on request, and topic filters.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {JSDOM} = require('jsdom');
const root = path.join(__dirname, '..');
const L = require('../assets/js/local-news.js');

const CASES = [
  // [title, url, city, expected]
  ['BART service resumes after systemwide outage', 'https://example.com/a', 'san-francisco', true],
  ['Belgian Prime Minister Bart de Wever resigns', 'https://example.com/a', 'san-francisco', false],
  ['Air pollution from data centers linked to premature deaths – The Oakland Press', 'https://www.theoaklandpress.com/a', 'san-francisco', false],
  ['San Francisco housing market remains pricey among US cities | Urban Development', 'https://www.sfexaminer.com/a', 'san-francisco', true],
  ['Rams at San Francisco 49ers: Who has the edge?', 'https://www.dailybreeze.com/a', 'san-francisco', true],
  ['Sixers host Pistons after NBA Cup elimination – NBC10 Philadelphia', 'https://www.nbcphiladelphia.com/a', 'philadelphia', true],
  ['Sixers host Pistons after NBA Cup elimination', 'https://www.espn.com/a', 'philadelphia', false],
  ['Beautiful December weekend on tap before Monday storm', 'https://www.nbcphiladelphia.com/a', 'philadelphia', true],
  ['Doechii sued by Gotye in $10M suit over sample – NBC Chicago', 'https://www.nbcchicago.com/a', 'chicago', false],
  ['Elgin office building shooting: Suspect in custody – NBC Chicago', 'https://www.nbcchicago.com/a', 'chicago', true],
  ['Chicago Public Schools faces budget gap', 'https://example.com/a', 'chicago', true],
  ['Fresno County fire grows to 2,000 acres', 'https://example.com/a', 'fresno', true],
  ['Whitney Houston estate sells catalog', 'https://example.com/a', 'houston', false],
  ['Houston weather: Storm Alert for most of Sunday', 'https://www.fox26houston.com/a', 'houston', true],
  ['Katy Perry announces tour', 'https://example.com/a', 'houston', false],
  ['LAX flights delayed by fog', 'https://example.com/a', 'los-angeles', true],
  ['Regulators criticise lax rules on lending', 'https://example.com/a', 'los-angeles', false],
  ['Quentin Tarantino reveals what he thinks Hollywood actors lack', 'https://example.com/a', 'los-angeles', false],
  ['Latest Hollywood Hills attempted break-in thwarted', 'https://example.com/a', 'los-angeles', true],
  ['New York Times reports on tariffs', 'https://example.com/a', 'new-york', false],
  ['NYPD officer injured in the Bronx', 'https://example.com/a', 'new-york', true],
  ['Subway sandwich chain sold to private equity', 'https://example.com/a', 'new-york', false],
  ['Thousands march for chef who died after Brooklyn subway beating', 'https://example.com/a', 'new-york', true],
  ['Durham University issues trigger warning for Shakespeare', 'https://example.com/a', 'raleigh', false],
  ['Durham, N.C. police investigate downtown shooting', 'https://example.com/a', 'raleigh', true],
  ['Sir Walter Raleigh portrait sold at auction', 'https://example.com/a', 'raleigh', false],
  ['Idaho lawmakers debate the state budget', 'https://www.idahostatesman.com/a', 'boise', true],
  ['Idaho lawmakers debate the state budget', 'https://www.example.com/a', 'boise', false],
  ['Boise council approves housing plan', 'https://example.com/a', 'boise', true]
];

test('Place rules accept local stories and reject name collisions, publisher tails and passing mentions', () => {
  for (const [title, url, city, expected] of CASES) assert.equal(L.accepts({title, url}, city), expected, `${city}: ${title}`);
  assert.equal(L.evaluate('Anything', 'atlantis').reason, 'unknown-city');
  assert.equal(L.headline('Op-Ed | Affordability matters for New Yorkers'), 'Op-Ed | Affordability matters for New Yorkers');
  assert.deepEqual(L.topicOf('Boise council approves housing plan'), ['housing']);
  assert.ok(L.topicOf('Police arrest suspect after downtown shooting').includes('safety'));
});

test('The news collector applies the same rules (Python twin)', () => {
  const script = `import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('cn',${JSON.stringify(path.join(root, 'scripts/collect-news.py'))})
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
print(json.dumps([c in m.local_cities(t,u) for t,u,c in json.loads(sys.stdin.read())]))`;
  const run = spawnSync('python3', ['-c', script], {input: JSON.stringify(CASES.map(([t, u, c]) => [t, u, c])), encoding: 'utf8'});
  if (run.error?.code === 'ENOENT') return;
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(JSON.parse(run.stdout), CASES.map(([t, u, c]) => L.accepts({title: t, url: u}, c)));
});

test('The hourly collector runs end to end and writes city desks next to the topic desks', () => {
  // Regression: a name clash in collect-news.py once crashed the collector on its first record, so the
  // world-data job kept republishing an old index. Run the whole collector on a small GDELT GKG archive.
  const os = require('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fynx-gkg-'));
  const stamp = new Date(Date.now() - 3600e3).toISOString().replace(/\D/g, '').slice(0, 14);
  const rows = [
    ['https://www.nbcchicago.com/news/local/council-budget/1/', 'nbcchicago.com', 'Chicago City Council approves 2027 budget after long debate'],
    ['https://www.idahostatesman.com/news/local/article1.html', 'idahostatesman.com', 'Idaho lawmakers debate the state budget for schools and roads'],
    ['https://www.reuters.com/markets/us/fed-holds-rates/', 'reuters.com', 'Fed holds rates steady as inflation cools and markets rally']
  ].map(([url, domain, title]) => { const c = Array(27).fill(''); c[2] = '1'; c[3] = domain; c[4] = url; c[26] = `<PAGE_TITLE>${title}</PAGE_TITLE><PAGE_PRECISEPUBTIMESTAMP>${stamp}</PAGE_PRECISEPUBTIMESTAMP>`; return c.join('\t'); });
  const script = `import sys,zipfile
with zipfile.ZipFile(sys.argv[1],'w') as z: z.writestr(sys.argv[2],sys.stdin.read())`;
  const zip = spawnSync('python3', ['-c', script, path.join(dir, stamp + '.gkg.csv.zip'), stamp + '.gkg.csv'], {input: rows.join('\n') + '\n', encoding: 'utf8'});
  if (zip.error?.code === 'ENOENT') return;
  assert.equal(zip.status, 0, zip.stderr);
  const out = path.join(dir, 'out');
  const run = spawnSync('python3', [path.join(root, 'scripts/collect-news.py'), out, '--source', dir], {encoding: 'utf8', timeout: 120000});
  assert.equal(run.status, 0, run.stderr.slice(-1500));
  const desk = name => JSON.parse(fs.readFileSync(path.join(out, `news-${name}.json`), 'utf8')).reports.map(r => r[1]);
  assert.ok(desk('local-chicago').includes('Chicago City Council approves 2027 budget after long debate'));
  assert.ok(desk('local-boise').includes('Idaho lawmakers debate the state budget for schools and roads'));
  assert.ok(!desk('local-chicago').some(t => /Fed holds rates/.test(t)));
  assert.equal(desk('local-news').filter(t => /Chicago City Council|Idaho lawmakers/.test(t)).length, 2);
  assert.ok(desk('economics').some(t => /Fed holds rates/.test(t)), 'topic desks still classify');
  fs.rmSync(dir, {recursive: true, force: true});
});

test('City registry, exported rules, Sections menu and content relevance stay in sync', () => {
  const exported = JSON.parse(fs.readFileSync(path.join(root, 'assets/data/local-cities.json'), 'utf8'));
  assert.deepEqual(exported, JSON.parse(JSON.stringify(L.rules())), 'run node scripts/build-content-relevance.cjs');
  assert.deepEqual(L.CITIES.map(c => c.id), ['san-francisco', 'philadelphia', 'chicago', 'fresno', 'houston', 'los-angeles', 'new-york', 'raleigh', 'boise']);
  for (const c of L.CITIES) {
    assert.ok(c.publishers.length >= 5, c.id + ' local publishers');
    assert.ok(Number.isFinite(c.lat) && Number.isFinite(c.lon) && c.tz, c.id + ' coordinates');
  }
  const {groups} = require('../assets/js/public-sections.js');
  const local = groups.find(g => g.title === 'Local News');
  assert.ok(local, 'Local News group in the Sections menu');
  // States are listed; city pages stay in the group for the build and for menu search.
  assert.deepEqual(local.entries.map(e => e.slug), ['local-news', ...L.STATES.map(s => s.key), ...L.CITIES.map(c => 'local-' + c.id)]);
  assert.deepEqual(local.entries.filter(e => e.searchOnly).map(e => e.slug), L.CITIES.map(c => 'local-' + c.id));
  const source = fs.readFileSync(path.join(root, 'assets/js/public-sections.js'), 'utf8');
  for (const c of L.CITIES) assert.ok(source.includes(`'local-${c.id}'`), `Sections menu lists ${c.name}`);
  assert.ok(source.includes("['Local News', ["));

  const R = require('../assets/js/content-relevance.js');
  // The relevance module defers city desks to FynxLocal when it is on the page.
  globalThis.FynxLocal = L;
  try {
    assert.equal(R.accepts({title: 'Boise council approves housing plan', url: 'https://example.com'}, 'local-boise'), true);
    assert.equal(R.accepts({title: 'Whitney Houston estate sells catalog', url: 'https://example.com'}, 'local-houston'), false);
    assert.equal(R.accepts({title: 'NYPD officer injured in the Bronx', url: 'https://example.com'}, 'local-news'), true);
    assert.equal(R.accepts({title: 'Stocks rally on rate-cut hopes', url: 'https://example.com'}, 'local-news'), false);
  } finally { delete globalThis.FynxLocal; }
});

test('The build writes a hub and one page per city with the app, styles and SEO metadata', () => {
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'fynx-local-'));
  for (const dir of ['assets/js', 'news', 'content/sections']) fs.mkdirSync(path.join(tmp, dir), {recursive: true});
  for (const file of ['assets/js/public-sections.js', 'assets/js/local-news.js', 'assets/js/places.js']) fs.copyFileSync(path.join(root, file), path.join(tmp, file));
  if (fs.existsSync(path.join(root, 'content/sections'))) for (const f of fs.readdirSync(path.join(root, 'content/sections'))) fs.copyFileSync(path.join(root, 'content/sections', f), path.join(tmp, 'content/sections', f));
  fs.copyFileSync(path.join(root, 'news/economics.html'), path.join(tmp, 'news/economics.html'));
  require('./build-sections.cjs').build(tmp);
  const hub = fs.readFileSync(path.join(tmp, 'news/local-news.html'), 'utf8');
  assert.match(hub, /<title>Local News for All 50 US States/);
  assert.match(hub, /data-local-hub/);
  for (const c of L.CITIES) {
    assert.ok(hub.includes(`href="/news/local-${c.id}"`), 'hub links ' + c.id);
    const page = fs.readFileSync(path.join(tmp, `news/local-${c.id}.html`), 'utf8');
    assert.ok(page.includes(`<title>${c.name} News Today: Local Headlines &amp; Weather | FYNX Finance World</title>`), c.id + ' title');
    assert.ok(page.includes(`data-local-news="${c.id}"`));
    assert.match(page, /\/assets\/css\/local-news\.css\?v=/);
    assert.match(page, /\/assets\/js\/local-news\.js\?v=/);
    assert.match(page, /"category":"local-/);
  }
  fs.rmSync(tmp, {recursive: true, force: true});
});

function nws() {
  const hours = Array.from({length: 14}, (_, i) => ({startTime: new Date(Date.UTC(2026, 11, 20, 18 + i)).toISOString(), temperature: 40 + i, temperatureUnit: 'F', shortForecast: 'Cloudy', windSpeed: '5 mph', windDirection: 'NW', probabilityOfPrecipitation: {value: 10}}));
  const days = ['Today', 'Tonight', 'Monday', 'Monday Night', 'Tuesday', 'Tuesday Night'].map((name, i) => ({name, isDaytime: i % 2 === 0, temperature: 45 - i, shortForecast: 'Chance Snow'}));
  return {
    'https://api.weather.gov/points/43.615,-116.2023': {properties: {forecast: 'https://api.weather.gov/gridpoints/BOI/132,86/forecast', forecastHourly: 'https://api.weather.gov/gridpoints/BOI/132,86/forecast/hourly'}},
    'https://api.weather.gov/gridpoints/BOI/132,86/forecast': {properties: {updateTime: '2026-12-20T17:05:00+00:00', periods: days}},
    'https://api.weather.gov/gridpoints/BOI/132,86/forecast/hourly': {properties: {periods: hours}},
    'https://api.weather.gov/alerts/active?point=43.615,-116.2023': {features: [{properties: {event: 'Winter Weather Advisory', severity: 'Moderate', headline: 'Winter Weather Advisory issued December 20 by NWS Boise ID', instruction: 'Slow down and use caution while traveling.', ends: '2026-12-21T17:00:00+00:00'}}]}
  };
}

async function page({responses = nws(), storage = {}, wide = false} = {}) {
  const html = `<!doctype html><main data-newsroom-page="local-boise"><div class="ln-app" data-local-news="boise"></div>
    <div class="newsroom-layout"><div data-newsroom-stories><article><h2><a>Boise council approves housing plan</a></h2></article><article><h3><a>Boise State wins bowl game in overtime</a></h3></article></div>
    <aside class="newsroom-rail"><section>More in Local News</section></aside></div></main>`;
  const dom = new JSDOM(html, {url: 'https://fynxnews.com/news/local-boise', runScripts: 'outside-only', pretendToBeVisual: true});
  const w = dom.window;
  w.matchMedia = query => ({matches: wide && /min-width: 801px/.test(query)});
  for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, v);
  const calls = [];
  w.fetch = async url => { calls.push(String(url)); const body = responses[String(url)]; return {ok: !!body, status: body ? 200 : 503, json: async () => body}; };
  let located = 0;
  Object.defineProperty(w.navigator, 'geolocation', {value: {getCurrentPosition: (ok) => { located++; ok({coords: {latitude: 43.6, longitude: -116.3}}); }}});
  w.eval(fs.readFileSync(path.join(root, 'assets/js/local-news.js'), 'utf8'));
  for (let i = 0; i < 20 && !w.document.querySelector('.ln-days'); i++) await new Promise(r => setTimeout(r, 10));
  return {w, doc: w.document, calls, located: () => located, dom};
}

test('City page shows NWS conditions, hourly, 7-day forecast and active alerts with source and time', async () => {
  const {doc, calls, located, w} = await page();
  const box = doc.querySelector('.ln-weather');
  assert.match(box.textContent, /Boise weather/);
  assert.match(box.querySelector('.ln-alerts summary').textContent, /Winter Weather Advisory · Moderate · until/);
  assert.match(box.querySelector('.ln-alerts').textContent, /use caution/);
  assert.match(box.querySelector('.ln-now').textContent, /40°F Cloudy · wind 5 mph NW/);
  assert.equal(box.querySelectorAll('.ln-hours li').length, 12);
  assert.equal(box.querySelectorAll('.ln-days li').length, 3, 'daytime periods only');
  assert.match(box.lastElementChild.textContent, /Source: National Weather Service · updated Dec 20/);
  assert.ok(calls.every(u => u.startsWith('https://api.weather.gov/')));
  assert.equal(located(), 0, 'location is never requested on load');
  w.close();
});

test('When NWS is unavailable the page says so instead of showing stale or invented weather', async () => {
  const {doc, w} = await page({responses: {}});
  for (let i = 0; i < 20 && /Loading/.test(doc.querySelector('.ln-weather').textContent); i++) await new Promise(r => setTimeout(r, 10));
  assert.match(doc.querySelector('.ln-weather').textContent, /forecast is unavailable right now/);
  assert.equal(doc.querySelector('.ln-alerts'), null);
  assert.equal(doc.querySelector('.ln-ok'), null, 'no "no alerts" claim when the alerts feed failed');
  w.close();
});

test('Readers save cities and choose a default; topics filter the story list; location runs only on click', async () => {
  const {doc, w, located} = await page();
  const button = text => [...doc.querySelectorAll('.ln-btn')].find(b => b.textContent.includes(text));
  button('Save city').click();
  assert.deepEqual(JSON.parse(w.localStorage.getItem('fynx.localNews.v1')).saved, ['boise']);
  assert.equal(button('Saved').getAttribute('aria-pressed'), 'true');
  button('Make default').click();
  assert.equal(JSON.parse(w.localStorage.getItem('fynx.localNews.v1')).home, 'boise');
  assert.match(doc.querySelector('.ln-chips').textContent, /Boise ⌂/);
  const topic = k => doc.querySelector(`.ln-topic[data-topic="${k}"]`);
  topic('housing').click();
  const arts = [...doc.querySelectorAll('[data-newsroom-stories] article')];
  assert.deepEqual(arts.map(a => a.hidden), [false, true]);
  topic('transport').click();
  assert.equal(doc.querySelector('.ln-empty').hidden, false);
  assert.match(doc.querySelector('.ln-empty').textContent, /No Boise stories about transportation/);
  topic('all').click();
  assert.deepEqual(arts.map(a => a.hidden), [false, false]);
  let went = '';
  w.FynxLocal.go = url => { went = url; };
  button('Use my location').click();
  assert.equal(located(), 1);
  assert.equal(went, '/news/local-boise', 'nearest covered city');
  w.close();
});

test('Weather loads in the side rail on wide screens and in place with reserved space on phones (no layout shift)', async () => {
  let {doc, w} = await page({wide: true});
  assert.equal(doc.querySelector('.newsroom-rail').firstElementChild, doc.querySelector('.ln-weather'));
  assert.ok(doc.querySelector('.ln-weather').classList.contains('ln-weather-rail'));
  assert.equal(doc.querySelector('.ln-app .ln-weather'), null);
  w.close();
  ({doc, w} = await page({responses: {}}));
  const box = doc.querySelector('.ln-app .ln-weather');
  assert.ok(box, 'phones keep weather with the city tools');
  for (let i = 0; i < 20 && box.classList.contains('is-loading'); i++) await new Promise(r => setTimeout(r, 10));
  assert.equal(box.classList.contains('is-loading'), false, 'reserved height is released once NWS answers');
  const css = fs.readFileSync(path.join(root, 'assets/css/local-news.css'), 'utf8');
  assert.match(css, /\.ln-app:not\(:has\(\.ln-bar\)\)\{min-height:150px\}/);
  assert.match(css, /\.ln-weather\.is-loading:not\(\.ln-weather-rail\)\{min-height:\d+px\}/);
  w.close();
});
