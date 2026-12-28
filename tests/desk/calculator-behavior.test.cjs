'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const M = require('../../assets/js/money/core.js');
const read = file => fs.readFileSync(path.resolve(__dirname, '../..', file), 'utf8');

function page(t, name) {
  const {window} = new JSDOM('<div data-money="' + name + '"></div>', {
    url: 'https://fynxnews.com/personal-finance', runScripts: 'outside-only', pretendToBeVisual: true
  });
  t.after(() => window.close());
  const load = src => window.eval(read('assets/js/' + src + '.js'));
  ['property-calc', 'desk/common', 'money/core', 'money/store', 'money/ui', 'finance/core'].forEach(load);
  const query = selector => window.document.querySelector(selector);
  const set = (key, value) => {
    const input = query('[name="' + key + '"]');
    input.value = value;
    input.dispatchEvent(new window.Event('input', {bubbles: true}));
  };
  return {window, query, set, load, ui: window.FynxMoneyUI};
}

test('financial input rejects malformed currency and grouping without merging unrelated digits', () => {
  for (const raw of ['$', '₹', '1,2,3', '4 7', '0x20', 'Infinity', '--1', '3$4', '1.2.3', ',']) {
    assert.ok(Number.isNaN(M.numeric(raw)), raw);
  }
  for (const raw of ['$1,250.50', '1250.5', '1 250,50', '1.250,50', '1250,50']) assert.equal(M.numeric(raw), 1250.5);
  assert.equal(M.numeric('1,250'), 1250);
  assert.equal(M.numeric('−1'), -1);
  assert.equal(M.numeric('₹2,50,000'), 250000);
  assert.equal(M.numeric('-1'), -1);
});

test('zero-interest bank offers remain visible while an empty optional bank is omitted', t => {
  const {load, set, query} = page(t, 'deposits');
  load('money/pages');
  const rows = () => query('[aria-label="Deposit offers, best first"] tbody').rows;
  for (const name of ['rA', 'rB', 'rC']) set(name, '0');
  assert.equal(rows().length, 3);
  assert.match(rows()[0].textContent, /0.00%/);
  set('rC', '');
  assert.equal(rows().length, 2);
  set('rA', '$');
  assert.equal(query('[aria-label="Deposit offers, best first"]'), null);
  assert.equal(query('[name=rA]').getAttribute('aria-invalid'), 'true');
});

test('extra loan payment is capped at payoff, matching the first schedule row', t => {
  const {load, set, query} = page(t, 'loans');
  load('money/pages');
  set('amount', '100'); set('apr', '0'); set('months', '10'); set('extra', '1000');
  assert.equal(query('.is-main dd').textContent, '$100.00');
  assert.equal(query('[aria-label="Payment schedule"] tbody tr').cells[1].textContent, '$100.00');
  set('amount', '1,2,3');
  assert.equal(query('[aria-label="Payment schedule"]'), null);
  set('aFees', '20000');
  assert.match(query('[name=aFees]').closest('section').textContent, /Fees for each offer/);
});

test('a diverging snowball plan does not crash or leave old payoff dates and exports', async t => {
  const {load, ui, query, set, window} = page(t, 'debts');
  await ui.store.save([
    {kind: 'debts', id: 'example-card', data: {name: 'Card', kind: 'card', balance: 5000, apr: 24, payment: 50}},
    {kind: 'debts', id: 'example-auto', data: {name: 'Auto', kind: 'auto', balance: 2600, apr: 0, payment: 20}}
  ]);
  load('money/pages');
  const table = () => query('[aria-label="Payoff plans"] tbody');
  set('extra', '60');
  assert.match(table().rows[0].textContent, /10 years 3 months/);
  assert.match(table().rows[1].textContent, /Beyond projection/);
  assert.equal(query('[aria-label="Order in which each debt is cleared"] tbody tr').cells[2].textContent, '—');
  let csv;
  window.FynxDesk.download = (_, text) => { csv = text; };
  [...window.document.querySelectorAll('button')].find(b => /Download the plan/.test(b.textContent)).click();
  assert.ok(csv.includes('Snowball balance'));
  set('extra', '100');
  assert.doesNotMatch(table().rows[1].textContent, /Beyond projection/);
});

test('an invalid edit clears the result, cancels pending scenario save and disables export', t => {
  const {load, ui, query, set, window} = page(t, '');
  load('finance/workspace');
  const tool = window.FynxWorkspace.tool('qa', {key: 'sample', title: 'Amount',
    fields: {quantity: ui.field('Quantity', '2', {over: true, whole: true})},
    compute: v => ({answer: v.quantity}), view: r => ui.note(String(r.answer)),
    csv: r => [[r.answer]], summary: r => [['Value', String(r.answer)]]});
  window.document.body.append(tool.node);
  tool.run();
  const save = query('.mn-tool>.actions button'), csv = query('.mn-tool>.actions button:nth-child(2)');
  save.click();
  assert.ok(query('.mn-save input'));
  set('quantity', '1.5');
  assert.equal(tool.now, null);
  assert.equal(tool.form.parse({quantity: '0'}), null);
  assert.equal(tool.form.parse({quantity: '1.5'}), null);
  assert.equal(query('.mn-save input'), null);
  assert.ok(save.disabled && csv.disabled);
  set('quantity', '5');
  assert.ok(!save.disabled && !csv.disabled);
  assert.equal(tool.now.result.answer, 5);
});

test('position size rounds down, retains exact USD-base boundaries and restores cross-rate presets', async t => {
  const {window} = new JSDOM(read('tools/position-size.html'), {url: 'https://fynxnews.com/tools/position-size', runScripts: 'outside-only'});
  t.after(() => window.close());
  window.setInterval = () => 0;
  window.fetch = async () => { throw Error('offline'); };
  window.eval(read('assets/vendor/decimal.js'));
  window.eval(read('assets/js/calculator-decimal-input.js'));
  const script = [...window.document.scripts].find(s => s.textContent.includes('function positionSizeLots('));
  window.eval(script.textContent + '\nwindow.size=positionSizeLots;');
  const tick = () => new Promise(resolve => setImmediate(resolve));
  await tick();
  assert.equal(window.size(9.9999999999, 100, 10), 0);
  assert.equal(window.size(10, 100, 10), .01);
  assert.equal(window.size(100, 15, 1000 / 150, 'USD/JPY', 150), 1);
  const field = id => window.document.getElementById(id);
  const edit = (id, value) => {
    field(id).value = value;
    field(id).dispatchEvent(new window.Event(id === 'pair' ? 'change' : 'input', {bubbles: true}));
  };
  edit('pair', 'EUR/JPY');
  field('manualModeBtn').click();
  edit('manualPrice', '151'); edit('quoteUsdRate', '0.008'); edit('presetName', 'Cross test');
  field('savePresetBtn').click();
  edit('pair', 'EUR/USD');
  window.document.querySelector('[aria-label="Load preset Cross test"]').click();
  assert.equal(field('quoteUsdRate').value, '0.008');
  assert.equal(field('manualPrice').value, '151');
  assert.match(field('pair-market').href, /EURJPY/);
  field('calcBtn').click();
  await tick();
  assert.equal(field('lotsOut').textContent, '0.05');
  edit('quoteUsdRate', '0.007');
  assert.equal(field('lotsOut').textContent, '—');
  assert.ok(field('stopsExport').disabled);
});
