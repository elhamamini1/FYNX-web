'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), {JSDOM} = require('jsdom');
const read = file => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));
const sample = {
  'scanner.json': {stocks: {rows: [['AAA', 'AAA Inc', 50, 1, 1e6, 5e9, 'Industrials', 'Tools', 'United States']]}},
  'quality.json': {companies: {AAA: {year: 2025, revenue: [4e6], netIncome: [4e5], shares: [1e5]}}}
};
function page(t, file, snapshot, hash = '') {
  const dom = new JSDOM(read(file), {runScripts: 'outside-only', url: 'https://www.fynxfinanceworld.com/' + file.slice(0, -5) + hash});
  const w = dom.window;
  t.after(() => w.close());
  w.matchMedia = () => ({matches: true});
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.eval(read('assets/js/desk/common.js'));
  w.FynxDesk.snapshot = snapshot;
  w.eval(read('assets/js/desk/investing-core.js'));
  if (file === 'tools/fair-value.html') {
    w.eval(read('assets/js/desk/valuation.js'));
    w.eval(read('assets/js/desk/model.js'));
  }
  w.eval(read('assets/js/desk/investing-pages.js'));
  return selector => w.document.querySelector(selector);
}

test('choosing a screen during loading keeps the selection and reports missing input data separately from zero matches', async t => {
  let ready, cached = false;
  const wait = new Promise(resolve => { ready = resolve; });
  const q = page(t, 'markets/stock-ideas.html', async (branch, file) => {
    await wait;
    if (file === 'dividends.json' && !cached) return {companies: {}};
    return sample[file] || {companies: {AAA: [2025, 1]}};
  });
  q('[data-idea="raisers"]').click();
  assert.match(q('#ideas-output').textContent, /Loading/);
  ready();
  await settle();
  assert.match(q('[data-idea="raisers"]').textContent, /Data unavailable/);
  assert.match(q('#ideas-status').textContent, /dividend history/);
  cached = true;
  q('#ideas-output button').click();
  await settle();
  assert.match(q('#ideas-output').textContent, /No matches/);
  assert.equal(q('#ideas-sector').options.length, 2);
});

async function ideas(t, asOf, hasMatches = true, hash = '#daily') {
  // Only Cash machines and High quality match. Dividend and price histories are absent.
  const quality = {companies: {AAA: {...sample['quality.json'].companies.AAA,
    netIncome: [4e5, 4e5, 4e5, 4e5, 4e5], gross: [2e6], cashFlow: [5e5], capex: [1e5], equity: [18e5], debt: [3e5]}}};
  const q = page(t, 'markets/stock-ideas.html', async (branch, file) => {
    if (file === 'scanner.json') return {stocks: {...sample[file].stocks, asOf}};
    if (file === 'quality.json') return hasMatches ? quality : sample[file];
    throw new Error('History unavailable');
  }, hash);
  await settle();
  return q;
}

test('daily screen uses only the snapshot day and screens with matches, preserving the exact rule and filters', async t => {
  const q = await ideas(t, '2026-12-28T00:01:00Z');
  const later = await ideas(t, '2026-12-28T23:59:59Z');
  const next = await ideas(t, '2026-12-29T00:00:00Z');
  const selected = find => find('#ideas-line a').hash;
  assert.equal(selected(q), selected(later));
  assert.deepEqual([selected(q), selected(next)].sort(), ['#cash', '#quality']);
  assert.match(q('#ideas-group').textContent, /DAILY SCREEN.*2026/);
  assert.match(q('#ideas-output').textContent, /AAA Inc/);
  assert.equal(q('[data-daily-screen]').getAttribute('aria-pressed'), 'true');
  assert.match(q('[data-idea="raisers"]').textContent, /Data unavailable/);
  const id = selected(q), title = q('#ideas-title').textContent, rule = q('#ideas-rule').textContent;
  const size = q('#ideas-size'), w = size.ownerDocument.defaultView;
  size.value = '10000000000';
  size.dispatchEvent(new w.Event('change'));
  assert.match(q('#ideas-output').textContent, /No matches/);
  assert.equal(selected(q), id);
  const follow = async action => {
    const done = new Promise(resolve => w.addEventListener('hashchange', resolve, {once: true}));
    action();
    await done;
  };
  await follow(() => q('#ideas-line a').click());
  assert.equal(w.location.hash, id);
  assert.equal(q('[data-idea][aria-pressed=true]').dataset.idea, id.slice(1));
  assert.equal(q('#ideas-rule').textContent, rule);
  assert.equal(q('#ideas-title').textContent, title);
  await follow(() => { w.location.hash = '#daily'; });
  assert.equal(selected(q), id);
  assert.match(q('#ideas-output').textContent, /AAA Inc/);
  q('[data-idea="raisers"]').click();
  assert.equal(w.location.hash, '#raisers');
  assert.match(q('#ideas-status').textContent, /dividend history/);
  q('[data-daily-screen]').click();
  assert.equal(w.location.hash, '#daily');
  assert.equal(selected(q), id);
});

test('an empty or undated snapshot leaves the daily screen unavailable and named screens usable', async t => {
  const empty = await ideas(t, '2026-12-28', false);
  assert.match(empty('#ideas-status').textContent, /No screens have matches/);
  const invalid = await ideas(t, '2026-02-30');
  assert.match(invalid('#ideas-status').textContent, /no valid date/);
  assert.equal(invalid('#ideas-output table'), null);
  invalid('[data-idea="cash"]').click();
  assert.match(invalid('#ideas-output').textContent, /AAA Inc/);
  const named = await ideas(t, '2026-12-29', true, '#cash');
  assert.equal(named('#ideas-title').textContent, 'Cash machines');
  assert.equal(named('#ideas-line a'), null);
});

test('fair value clears stale results on invalid assumptions and an empty ticker', async t => {
  const q = page(t, 'tools/fair-value.html', async (branch, file) => sample[file] || {});
  const ticker = q('#value-form input');
  ticker.value = 'AAA';
  q('#value-form').requestSubmit();
  await settle();
  assert.match(q('#value-output').textContent, /Delayed price/);
  q('#value-assume [name=discount]').value = '2';
  q('#value-assume').requestSubmit();
  assert.equal(q('#value-output').textContent, '');
  assert.equal(q('#value-more').textContent, '');
  q('#value-reset').click();
  assert.match(q('#value-output').textContent, /AAA Inc/);
  ticker.value = '';
  q('#value-form').requestSubmit();
  assert.equal(q('#value-output').textContent, '');
  assert.equal(q('#value-assume').hidden, true);
});

test('fair value preserves a manual scenario when lookup fails and reports snapshot changes through retry and recalculation', async t => {
  let offline = true;
  const q = page(t, 'tools/fair-value.html', async (branch, file) => {
    if (file !== 'scanner.json') return sample[file] || {};
    if (offline) throw Error('Offline');
    return {stocks: {...sample[file].stocks, asOf:'2026-12-29T12:00:00Z'}};
  }, '?symbol=AAA&asof=2026-12-28T12:00:00Z#model');
  await settle();
  assert.match(q('#value-status').textContent, /AAA.*unavailable/);
  q('#model button').click();
  const revenue = q('#model input[data-field=revenue]');
  const w = revenue.ownerDocument.defaultView;
  revenue.value = '1234';
  revenue.dispatchEvent(new w.Event('input'));
  q('#value-status button').click();
  await settle();
  assert.equal(q('#model input[data-field=revenue]').value, '1234');
  assert.match(q('#model').textContent, /Unsaved edits/);
  offline = false;
  q('#value-status button').click();
  await settle();
  assert.match(q('#value-status').textContent, /different price snapshot.*AAA Inc.*Delayed Nasdaq stocks/);
  assert.match(q('#model h3').textContent, /AAA Inc/);
  q('#value-assume [name=discount]').value = '2';
  q('#value-assume').requestSubmit();
  assert.equal(q('#value-output').textContent, '');
  assert.match(q('#value-status').textContent, /different price snapshot/);
  q('#value-reset').click();
  assert.match(q('#value-status').textContent, /different price snapshot/);
  assert.match(q('#value-output').textContent, /AAA Inc/);
  q('#value-form input').value = 'ZZZZ';
  q('#value-form').requestSubmit();
  assert.doesNotMatch(q('#model').textContent, /AAA Inc/);
  await settle();
  assert.match(q('#value-status').textContent, /ZZZZ was not found/);
  assert.doesNotMatch(q('#value-status').textContent, /different price snapshot/);
  assert.equal(q('#value-output').textContent, '');
});

test('only the latest ticker result appears and matching linked snapshots have no mismatch warning', async t => {
  const asOf = '2026-12-29T12:00:00Z';
  let release;
  const pending = new Promise(resolve=>{release=resolve;});
  const q = page(t, 'tools/fair-value.html', async (branch, file) => {
    if (file !== 'scanner.json') return sample[file] || {};
    await pending;
    return {stocks:{...sample[file].stocks,asOf}};
  }, '?symbol=AAA&asof='+asOf);
  q('#value-form input').value = 'ZZZZ';
  q('#value-form').requestSubmit();
  release();
  await settle();
  assert.match(q('#value-status').textContent, /ZZZZ was not found/);
  assert.equal(q('#value-output').textContent, '');
  const matched = page(t, 'tools/fair-value.html', async (branch, file) =>
    file === 'scanner.json' ? {stocks:{...sample[file].stocks,asOf}} : sample[file] || {},
    '?symbol=AAA&asof='+asOf);
  await settle();
  assert.match(matched('#value-status').textContent, /AAA Inc/);
  assert.doesNotMatch(matched('#value-status').textContent, /linked screen/);
});
