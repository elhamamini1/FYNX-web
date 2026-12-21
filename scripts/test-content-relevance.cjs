'use strict';
// Regression tests for the shared content relevance system (assets/js/content-relevance.js):
// the exact mismatches reported on the Sports desks, the image fallback policy, the Python twin in
// scripts/collect-news.py and the build step that loads the rules on news pages.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.join(__dirname, '..');
const R = require('../assets/js/content-relevance.js');

const SPORT_DESKS = R.FAMILIES.sports;
const FINANCE_HEADLINES = [
  'Nasdaq climbs as chip stocks rally on AI optimism',
  'Wall Street closes higher as Dow Jones hits record',
  'Shares rose 4% after quarterly earnings beat estimates',
  'Treasury yields slide as inflation data cools'
];

test('Basketball rejects the National Biodiversity Authority headline that appeared on the desk', () => {
  const title = 'NBA disburses Rs 13.97 crore under benefit-sharing mechanism for biodiversity conservation';
  assert.equal(R.accepts(title, 'basketball'), false);
  assert.equal(R.accepts(title, 'sports'), false);
  assert.equal(R.accepts('Ex-Oyo NBA chair’s wife to spend Christmas in prison', 'basketball'), false, 'Nigerian Bar Association');
  for (const ok of ['NBA roundup: Cooper Flagg pours in 48 points, Mavs handle Bulls', 'Report: Seattle’s NBA expansion bid unlikely to be finalized until 2027', 'Lakers beat Celtics 112-108 behind LeBron James', 'Celtics, Pistons could have holes to fill at center in matchup'])
    assert.equal(R.accepts(ok, 'basketball'), true, ok);
});

test('Every Sports desk rejects unrelated financial stories', () => {
  for (const desk of SPORT_DESKS) for (const title of FINANCE_HEADLINES)
    assert.equal(R.accepts(title, desk), false, `${desk}: ${title}`);
});

test('UFC & MMA, Cricket and College Sports reject the stories behind the reported images', () => {
  assert.equal(R.accepts('Container cranes at the Port of Oakland handle record volumes', 'mma'), false);
  assert.equal(R.accepts('Maine Maritime Academy cadets unload shipping containers', 'mma'), false);
  assert.equal(R.accepts('NASDAQ opens higher as tech shares jump', 'cricket'), false);
  assert.equal(R.accepts('Make disaster risk core of development planning: ODI Global CEO', 'cricket'), false);
  assert.equal(R.accepts('Why is Duterte facing trial at the ICC?', 'international-sports'), false);
  assert.equal(R.accepts('SEC charges hedge fund over insider trading', 'college-sports'), false);
  assert.equal(R.accepts('FIA tracks down suspect wanted in work visa scam', 'formula-1'), false);
  assert.equal(R.accepts('Indian Oil (IOC) Q3 results: profit jumps', 'olympics'), false);
  assert.equal(R.accepts('Percy Jackson and the Olympians season 3 finale explained', 'olympics'), false);
  assert.equal(R.accepts('Trump signing executive order on tariffs', 'transfers'), false);
  for (const [desk, title] of [['mma', 'UFC 310 fight card: Pantoja vs Asakura'], ['cricket', 'Pakistan level T20I series 1-1 after three-run win'], ['college-sports', 'Ohio State beats Michigan in Big Ten opener'], ['formula-1', 'Verstappen wins Abu Dhabi Grand Prix'], ['soccer', 'Enzo Maresca aims dig at Chelsea tactics after Man City draw']])
    assert.equal(R.accepts(title, desk), true, `${desk}: ${title}`);
});

test('Culture, health and science desks keep finance-only headlines out but accept their own subjects', () => {
  assert.equal(R.accepts('Netflix shares jump after earnings beat', 'movies'), false);
  assert.equal(R.accepts('Spotify stock rises on subscriber growth', 'music'), false);
  assert.equal(R.accepts('Christopher Nolan’s new film tops the box office', 'movies'), true);
  assert.equal(R.accepts('Roth IRA contribution limits rise for 2027', 'retirement'), true);
  assert.equal(R.accepts('IRA ceasefire anniversary marked in Belfast', 'retirement'), false);
  // Finance desks are untouched.
  assert.equal(R.accepts('Nasdaq climbs as chip stocks rally', 'markets'), true);
});

test('named desks require subject evidence and Opinion needs relevant analysis', () => {
  for(const [title,desk,expected] of [
    ['Tom Hayes column: Charminster Library re-opens to the public','opinion',false],
    ['Opinion: Arsenal must build on Manchester United victory','opinion',false],
    ['Why does Nvidia matter? It is a pillar of the AI industry','opinion',true],
    ['Student loan discount deadline approaches. Here’s how to get it','opinion',false],
    ['How central banks affect mortgage rates','opinion',true],
    ['What bond yields tell investors about interest rates','opinion',true],
    ['Power outage interrupts a speech','energy',false],
    ['Power outage leaves thousands of households without service','energy',true],
    ['Government seeks to use Bank of Korea profits for low-income support','politics',true],
    ['Nasdaq rises on tech rebound','politics',false],
    ['Interest rates hold steady','technology',false],
    ['Factories boost manufacturing output','industries',true],
    ['Oil futures end little changed','energy',true],
    ['Gold rises ahead of US inflation data','economics',true],
    ['Banks review mortgage lending','finance',true]
  ])assert.equal(R.matchesTopic({title},desk),expected,title);
});

test('Without a verified publisher photo, a sports card shows the section tile instead of a stock photo', () => {
  const {JSDOM} = require('jsdom');
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', {url:'https://www.fynxfinanceworld.com/news/mma'});
  const tile = R.sectionTile(dom.window.document, 'mma', {title:'UFC 310 fight card'});
  assert.equal(tile.dataset.sectionTile, 'mma');
  assert.match(tile.textContent, /Mma|UFC|MMA/i);
  assert.match(tile.getAttribute('aria-label'), /no publisher photo/);
  assert.ok(dom.window.document.getElementById('fx-section-tile-style'));
});

test('The Python news collector applies the same decisions as the browser', () => {
  const cases = [
    ['NBA disburses Rs 13.97 crore under benefit-sharing mechanism for biodiversity conservation', 'basketball'],
    ['Lakers beat Celtics 112-108 behind LeBron James', 'basketball'],
    ['FIA tracks down suspect wanted in work visa scam', 'formula-1'],
    ['Verstappen wins Abu Dhabi Grand Prix', 'formula-1'],
    ['Why is Duterte facing trial at the ICC?', 'international-sports'],
    ['Pakistan level T20I series 1-1 after three-run win', 'cricket'],
    ['Nasdaq climbs as chip stocks rally', 'cricket'],
    ['Nasdaq climbs as chip stocks rally', 'markets'],
    ['Enzo Maresca aims dig at Chelsea tactics after Man City draw', 'soccer'],
    ['Seahawks elevate CB Michael Dansby from practice squad', 'teams-players'],
    ['Trump signing executive order on tariffs', 'transfers'],
    ['Roth IRA contribution limits rise for 2027', 'retirement'],
    ['Netflix shares jump after earnings beat', 'movies'],
    ['Lakers beat Celtics 112-108 behind LeBron James', 'sports']
  ];
  const script = `import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('cn',${JSON.stringify(path.join(root, 'scripts/collect-news.py'))})
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
print(json.dumps([m.relevant(t,d) for t,d in json.loads(sys.stdin.read())]))`;
  const run = spawnSync('python3', ['-c', script], {input:JSON.stringify(cases), encoding:'utf8'});
  if (run.error?.code === 'ENOENT') return; // Python is not installed on this runner; the browser rules still apply.
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(JSON.parse(run.stdout), cases.map(([t, d]) => R.accepts(t, d)));
});

test('The exported JSON rules match the browser module, and the build loads them before news scripts', () => {
  const exported = JSON.parse(fs.readFileSync(path.join(root, 'assets/data/content-relevance.json'), 'utf8'));
  assert.deepEqual(exported, JSON.parse(JSON.stringify(R.rules())), 'run node scripts/build-content-relevance.cjs');
  const {inject, TAG} = require('./build-content-relevance.cjs');
  const page = '<head><script src="/assets/js/newsroom-media.js?v=1" defer></script><script src="/assets/js/coverage.js?v=1" defer></script></head>';
  const out = inject(page);
  assert.ok(out.indexOf(TAG) >= 0 && out.indexOf(TAG) < out.indexOf('newsroom-media.js'));
  assert.equal(inject(out), out, 'idempotent');
  assert.equal(inject('<head><script src="/x.js"></script></head>'), '<head><script src="/x.js"></script></head>', 'pages without news scripts are untouched');
});
