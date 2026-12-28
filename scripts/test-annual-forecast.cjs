'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), {JSDOM} = require('jsdom');
const P = require('../assets/js/puzzles.js');
const source = fs.readFileSync(path.join(__dirname, '../assets/js/puzzles.js'), 'utf8');
const monthly = (unit, points, extra = {}) => ({every: 'Monthly', unit, points, ...extra});
const feed = {generatedAt: '2027-02-01T11:00:00Z', series: {
  FEDFUNDS: monthly('%', [['2025-12-01', 4], ['2026-12-01', 3]]),
  UNRATE: monthly('%', [['2025-12-01', 4], ['2026-12-01', 4]]),
  RSXFS: monthly('USD millions', [['2025-12-01', 100], ['2026-12-01', 120]]),
  IPMAN: monthly('index', [['2025-12-01', 100], ['2026-11-01', 110]]),
  APU000072610: monthly('USD a kWh', [['2025-12-01', 0.21], ['2026-12-01', 0.2]], {stale: true})
}};
function page(t, date, storage, fetch = async () => ({ok: true, json: async () => feed})) {
  const dom = new JSDOM('<main data-world-feature="puzzles"></main>', {url: 'https://fynxnews.com/news/puzzles#forecast', runScripts: 'outside-only'});
  const win = dom.window, doc = win.document;
  t.after(() => win.close());
  win.eval(source);
  win.fetch = fetch;
  const start = () => win.FynxPuzzles.mount(doc.querySelector('main'), {now: () => date, storage});
  start();
  const fill = () => doc.querySelectorAll('.pz-forecast .pz-actions').forEach(group => group.children[0].click());
  const save = () => [...doc.querySelectorAll('button')].find(b => b.textContent === 'Save my forecast');
  return {win, doc, start, save, fill};
}
const loaded = () => new Promise(resolve => setImmediate(resolve));
test('December opens the next challenge and only completed Decembers can score', () => {
  assert.equal(P.targetYear(new Date(2026, 10, 30, 23)), 2026);
  assert.equal(P.targetYear(new Date(2026, 11, 1)), 2027);
  const before = P.forecastResults(feed.series, 2026, {}, new Date(2026, 11, 31));
  assert.ok(before.every(r => !r.direction && r.actual === undefined));
  const after = P.forecastResults(feed.series, 2026, {}, new Date(2027, 1, 1));
  assert.deepEqual(after.map(r => r.direction), ['Lower', 'Unchanged', 'Higher', null, null]);
  assert.equal(after[3].actual, undefined, 'November never replaces a missing December');
  assert.equal(after[3].latest[0], '2026-11-01');
});
test('incorrect frequency, changed units or missing figures never score', () => {
  const actuals = [['2025-12-01', 4], ['2026-12-01', 3]];
  for (const s of [monthly('%', actuals, {every: 'Daily'}), monthly('index', actuals), monthly('%', [[null], ['2026-12-01', 3]]), null]) {
    assert.equal(P.forecastResults({FEDFUNDS: s}, 2026, {}, new Date(2027, 1, 1))[0].direction, null);
  }
});
test('saved forecasts survive switching games and review shows partial results without changing the daily streak', async t => {
  const date = new Date(2026, 10, 10);
  const {win, doc, start, save, fill} = page(t, date);
  assert.match(doc.querySelector('.pz-stage h2').textContent, /2026 forecast/);
  assert.equal(save().disabled, true);
  fill();
  save().click();
  assert.match(doc.querySelector('.pz-progress').textContent, /Saved in this browser/);
  doc.querySelector('[data-game="daily"]').click();
  doc.querySelector('[data-game="forecast"]').click();
  assert.equal(doc.querySelectorAll('.pz-forecast [aria-pressed="true"]').length, 5);
  date.setFullYear(2027, 1, 1);
  start();
  await loaded();
  assert.match(doc.querySelector('.pz-stage').textContent, /1 correct out of 3 scored · 2 pending/);
  assert.match(doc.querySelector('.pz-stage').textContent, /Stale data · pending/);
  assert.equal(doc.querySelectorAll('.pz-forecast [aria-pressed="true"]').length, 0);
  assert.equal(win.localStorage.getItem('fynx.puzzles.v1'), null);
});
test('blocked storage and failed feeds are explicit, with a working retry', async t => {
  let calls = 0;
  const storage = {getItem() { throw Error(); }, setItem() { throw Error(); }};
  const {doc, save, fill} = page(t, new Date(2027, 1, 1), storage, async (url, options) => {
    assert.equal(options.credentials, 'omit');
    assert.ok(url.endsWith('/finance-data/us.json'));
    calls++;
    return {ok: calls > 1, json: async () => feed};
  });
  await loaded();
  assert.match(doc.querySelector('.pz-stage').textContent, /Figures unavailable/);
  fill();
  save().click();
  assert.match(doc.querySelector('.pz-progress').textContent, /have not been saved/);
  [...doc.querySelectorAll('button')].find(b => b.textContent === 'Retry figures').click();
  await loaded();
  assert.match(doc.querySelector('.pz-stage').textContent, /FYNX snapshot 2027-02-01/);
  assert.equal(doc.querySelectorAll('.pz-forecast [aria-pressed="true"]').length, 5);
});
