'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const C = require('../../assets/js/desk/trade-flows-core.js');
const data = require('../../assets/data/trade-flows.json');
const fragment = require('../../content/trade-flows.cjs');

test('Census snapshot reconciles to both world totals for each code, with separate direction codebooks', () => {
  assert.equal(C.valid(data), true);
  assert.equal(data.imports.products['00000'].name, 'Green coffee');
  assert.equal(data.exports.products['00000'].name, 'Wheat');
  for (const direction of ['imports', 'exports']) {
    const series = data[direction];
    assert.ok(Object.keys(series.partners).length >= 200);
    assert.ok(Object.keys(series.products).length >= 100);
    assert.match(series.source, /^https:\/\/www\.census\.gov\//);
    assert.match(series.sha256, /^[0-9a-f]{64}$/);
    for (const [end, p] of Object.entries(series.products)) {
      const scope = C.profile(series, end);
      assert.equal(scope.prior, p.world[0]);
      assert.equal(scope.total, p.world[1]);
      assert.ok(scope.hhi > 0 && scope.hhi <= 10000);
      assert.ok(Math.abs(scope.rows.reduce((v, r) => v + r.share, 0) - 100) < 1e-8);
    }
  }
  if (data.snapshot === '2026-12-28') {
    assert.deepEqual(data.imports.years, [2024, 2025]);
    assert.equal(C.profile(data.imports).total, 3414510592814);
    assert.equal(C.profile(data.exports).total, 2179891445119);
    const chips = C.profile(data.imports, '21320');
    assert.equal(chips.total, 76045636881);
    assert.equal(chips.rows[0].name, 'Taiwan');
    assert.equal(chips.rows[0].value, 17723734448);
    assert.equal(Math.round(chips.hhi), 1192);
  }
});

test('rejects incomplete, duplicated, negative and inconsistent data before presentation', () => {
  const sample = structuredClone(data);
  const p = sample.imports.products['00000'];
  const saved = p.rows.pop();
  assert.equal(C.valid(sample), false);
  p.rows.push(saved, saved);
  assert.equal(C.valid(sample), false);
  p.rows.pop();
  const original = saved[1];
  saved[1] = -1;
  assert.equal(C.valid(sample), false);
  saved[1] = original;
  sample.exports.years[1]--;
  assert.equal(C.valid(sample), false);
  assert.equal(C.valid({}), false);
});

test('concentration, case-insensitive search, ranking and hypothetical disruption keep full denominators', () => {
  const sample = {partners: {1000: 'A', 2000: 'B', 3000: 'C', 4000: 'D'}, products: {
    '10000': {name: 'Product 1', world: [100, 200], rows: [['1000', 50, 100], ['2000', 20, 60], ['3000', 0, 40], ['4000', 30, 0]]},
    '20000': {name: 'Product 2', world: [10, 10], rows: [['1000', 10, 10]]}
  }};
  const scope = C.profile(sample, '1');
  assert.equal(scope.change, 100);
  assert.equal(scope.hhi, 3800);
  assert.equal(scope.topThree, 100);
  assert.equal(scope.rows[2].change, null);
  assert.equal(scope.rows[3].change, -100);
  assert.equal(C.filter(scope.rows, '', 'loss')[0].name, 'D');
  assert.equal(C.filter(scope.rows, '  b ', 'gain')[0].share, 30);
  assert.equal(C.filter(scope.rows, '2000', 'name')[0].share, 30);
  assert.equal(scope.rows[0].name, 'A');
  assert.deepEqual(C.disruption(scope.rows[1], 50), {share: 15, exposed: 30});
  for (const invalid of [-1, 100.1, Infinity, NaN, null]) assert.equal(C.disruption(scope.rows[0], invalid), null);
});

test('tariff scenarios apply each percentage only to customs value and preserve fixed logistics costs', () => {
  const input = {customs: 1000, logistics: 75, units: 10, before: 5, after: 15};
  const result = C.tariff(input);
  assert.deepEqual(result.base, {duty: 50, total: 1125, unit: 112.5});
  assert.deepEqual(result.scenario, {duty: 150, total: 1225, unit: 122.5});
  assert.equal(result.delta, 100);
  assert.equal(result.perUnit, 10);
  assert.equal(C.tariff({...input, after: 0}).delta, -50);
  for (const bad of [{units: 0}, {units: 1.2}, {before: -1}, {after: 1001}, {customs: null}, {logistics: NaN}]) {
    assert.equal(C.tariff({...input, ...bad}), null);
  }
});

async function render(t, fail = false) {
  const {window} = new JSDOM('<main>' + fragment + '</main>', {runScripts: 'outside-only', url: 'https://fynxnews.com/research/trade-flows'});
  t.after(() => window.close());
  const run = file => window.eval(fs.readFileSync(require.resolve('../../assets/js/desk/' + file + '.js'), 'utf8'));
  run('common');
  run('trade-flows-core');
  const downloads = [];
  window.FynxDesk.download = (name, text) => downloads.push({name, text});
  window.FynxDesk.getJSON = async () => fail ? null : data;
  window.HTMLElement.prototype.scrollIntoView = () => {};
  run('trade-flows');
  await new Promise(resolve => setImmediate(resolve));
  const $ = q => window.document.querySelector(q);
  const edit = (selector, value) => {
    const field = $(selector);
    field.value = String(value);
    field.dispatchEvent(new window.Event(field.tagName === 'SELECT' ? 'change' : 'input', {bubbles: true}));
  };
  return {$, window, edit, downloads};
}

test('UI paginates, exports all hits, filters without changing HHI and resets product on direction changes', async t => {
  const {$, window, edit, downloads} = await render(t);
  assert.equal(window.document.querySelectorAll('#tf-table tbody tr').length, 10);
  const first = $('#tf-table button').textContent;
  $('.md-pager button:last-child').click();
  assert.notEqual($('#tf-table button').textContent, first);
  $('#tf-export').click();
  assert.equal(downloads[0].text.trim().split('\r\n').length, C.profile(data.imports).rows.length + 1);
  edit('#tf-product', '21320');
  const summary = $('#tf-summary').textContent;
  edit('#tf-search', 'Taiwan');
  assert.equal($('#tf-summary').textContent, summary);
  assert.equal($('#tf-table button').textContent, 'Taiwan');
  edit('#tf-cut', 50);
  assert.match($('#tf-loss').textContent, /exposed/);
  edit('#tf-cut', 101);
  assert.doesNotMatch($('#tf-loss').textContent, /exposed/);
  $('#tf-export').click();
  assert.equal(downloads[1].text.trim().split('\r\n').length, 2);
  assert.match(downloads[1].text, /Semiconductors.*21320.*Taiwan/);
  edit('#tf-flow', 'exports');
  assert.equal($('#tf-product').value, '');
  $('.tf-mix button').click();
  assert.equal($('#tf-product').value.length, 5);
  assert.equal($('#tf-detail h3').textContent, 'Taiwan');
  edit('#tf-search', 'No match');
  assert.equal($('#tf-export').disabled, true);
  assert.equal($('#tf-detail').textContent, '');
  $('#tf-table button').click();
  assert.equal($('#tf-search').value, '');
});

test('unavailable data never blocks independent cost calculations, clear or retry', async t => {
  const {$, window, edit, downloads} = await render(t, true);
  assert.match($('#tf-report').textContent, /unavailable/);
  for (const [key, value] of Object.entries({customs: 1000, logistics: 75, units: 10, before: 5, after: 15})) {
    edit('#tf-form [name=' + key + ']', value);
  }
  $('#tf-form button').click();
  assert.match($('#tf-costs').textContent, /1,225\.00/);
  $('#tf-costs button').click();
  assert.match(downloads[0].text, /Scenario,1000,75,10,15,150,1225,122.5/);
  edit('[name=units]', 0);
  assert.equal($('#tf-costs button'), null);
  assert.equal($('#tf-costs').textContent, '');
  $('#tf-form button[type=reset]').click();
  assert.equal($('[name=customs]').value, '');
  assert.equal(window.localStorage.length, 0);
  window.FynxDesk.getJSON = async () => data;
  $('#tf-report button').click();
  await new Promise(resolve => setImmediate(resolve));
  assert.ok($('#tf-product'));
});
