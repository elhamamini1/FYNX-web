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
function page(t, file, snapshot) {
  const dom = new JSDOM(read(file), {runScripts: 'outside-only', url: 'https://www.fynxfinanceworld.com/' + file.slice(0, -5)});
  const w = dom.window;
  t.after(() => w.close());
  w.matchMedia = () => ({matches: true});
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.eval(read('assets/js/desk/common.js'));
  w.FynxDesk.snapshot = snapshot;
  w.eval(read('assets/js/desk/investing-core.js'));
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
