'use strict';
// Options calculator "Payoff at expiration" table, run against the real inline script.
// Expected values were computed independently in Python (intrinsic - premium) x shares.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { JSDOM } = require('jsdom');

const inputs = require('../assets/js/options-inputs.js');
const Decimal = require('../assets/vendor/decimal.js');
const page = readFileSync(join(__dirname, '..', 'tools', 'options.html'), 'utf8');
const inline = [...page.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
  .map(match => match[1])
  .find(source => source.includes('function calculateOptionPL()'));
assert.ok(inline, 'The options calculator script must exist');

function run(values, configure) {
  const dom = new JSDOM(page, { url: 'https://www.fynxfinanceworld.com/tools/options.html', runScripts: 'outside-only' });
  dom.window.FynxOptionsInputs = inputs;
  dom.window.Decimal = Decimal;
  configure?.(dom.window);
  dom.window.eval(inline);
  const doc = dom.window.document;
  for (const [id, value] of Object.entries(values)) doc.getElementById(id).value = value;
  doc.getElementById('calculateBtn').click();
  const rows = [...doc.querySelectorAll('#payoffTable tbody tr')].map(tr => {
    const first = tr.cells[0].cloneNode(true);
    const tag = first.querySelector('.mv-tag');
    const label = tag ? tag.textContent.trim() : '';
    if (tag) tag.remove();
    return { price: first.textContent.trim(), label, pnl: tr.cells[1].textContent.trim(), pct: tr.cells[2].textContent.trim(), cls: tr.className };
  });
  const note = doc.querySelector('.move-note')?.textContent || '';
  const result = doc.getElementById('resultArea');
  const state = { rows, note, resultClass: result.className, text: result.textContent };
  return { doc, dom, state };
}

const byPrice = rows => Object.fromEntries(rows.map(r => [r.price, r]));

test('long call 100 strike, $3 premium, 1 contract', () => {
  const { dom, state } = run({ optionType: 'call', positionType: 'long', strikePrice: '100', premium: '3', stockPrice: '110', contracts: '1' });
  const rows = byPrice(state.rows);
  assert.equal(state.rows.length, 10);
  assert.deepEqual(state.rows.map(r => r.price), ['$70.00', '$80.00', '$90.00', '$95.00', '$100.00', '$103.00', '$105.00', '$110.00', '$120.00', '$130.00']);
  assert.deepEqual([rows['$70.00'].label, rows['$70.00'].pnl, rows['$70.00'].pct], ['−30%', '−$300.00', '−100%']);
  assert.deepEqual([rows['$100.00'].label, rows['$100.00'].pnl], ['Strike', '−$300.00']);
  assert.deepEqual([rows['$103.00'].label, rows['$103.00'].pnl, rows['$103.00'].pct, rows['$103.00'].cls], ['Break-even', '$0.00', '0%', 'is-be']);
  assert.deepEqual([rows['$105.00'].pnl, rows['$105.00'].pct], ['+$200.00', '+66.7%']);
  assert.deepEqual([rows['$110.00'].label, rows['$110.00'].pnl, rows['$110.00'].pct, rows['$110.00'].cls], ['+10% · Your price', '+$700.00', '+233.3%', 'is-yours']);
  assert.deepEqual([rows['$130.00'].pnl, rows['$130.00'].pct], ['+$2,700.00', '+900%']);
  assert.match(state.note, /100 shares/);
  assert.match(state.note, /\$300\.00 premium paid/);
  dom.window.close();
});

test('long put merges break-even with the −5% row and sorts your price in', () => {
  const { dom, state } = run({ optionType: 'put', positionType: 'long', strikePrice: '50', premium: '2.5', stockPrice: '44', contracts: '3' });
  const rows = byPrice(state.rows);
  assert.equal(state.rows.length, 10);
  assert.deepEqual([rows['$35.00'].pnl, rows['$35.00'].pct], ['+$3,750.00', '+500%']);
  assert.deepEqual([rows['$44.00'].label, rows['$44.00'].pnl, rows['$44.00'].pct], ['Your price', '+$1,050.00', '+140%']);
  assert.deepEqual([rows['$47.50'].label, rows['$47.50'].pnl, rows['$47.50'].cls], ['−5% · Break-even', '$0.00', 'is-be']);
  assert.deepEqual([rows['$65.00'].pnl, rows['$65.00'].pct], ['−$750.00', '−100%']);
  dom.window.close();
});

test('short put on an index: premium received, losses below break-even', () => {
  const { dom, state } = run({ optionType: 'put', positionType: 'short', strikePrice: '4500', premium: '125.5', stockPrice: '4380', contracts: '10' });
  const rows = byPrice(state.rows);
  assert.equal(state.rows.length, 11);
  assert.deepEqual([rows['$3,150.00'].pnl, rows['$3,150.00'].pct], ['−$1,224,500.00', '−975.7%']);
  assert.deepEqual([rows['$4,374.50'].label, rows['$4,374.50'].pnl], ['Break-even', '$0.00']);
  assert.deepEqual([rows['$4,380.00'].pnl, rows['$4,380.00'].pct], ['+$5,500.00', '+4.4%']);
  assert.deepEqual([rows['$5,850.00'].pnl, rows['$5,850.00'].pct], ['+$125,500.00', '+100%']);
  assert.match(state.note, /premium received/);
  dom.window.close();
});

test('short call, zero premium shows a dash, and the table goes away when inputs change', () => {
  let { dom, state } = run({ optionType: 'call', positionType: 'short', strikePrice: '20', premium: '1.25', stockPrice: '23', contracts: '2' });
  let rows = byPrice(state.rows);
  assert.deepEqual([rows['$21.00'].pnl, rows['$21.00'].pct], ['+$50.00', '+20%']);
  assert.deepEqual([rows['$23.00'].pnl, rows['$23.00'].pct], ['−$350.00', '−140%']);
  assert.deepEqual([rows['$26.00'].pnl, rows['$26.00'].pct], ['−$950.00', '−380%']);
  dom.window.document.getElementById('premium').value = '2';
  dom.window.document.getElementById('premium').dispatchEvent(new dom.window.Event('input'));
  assert.equal(dom.window.document.getElementById('payoffTable'), null);
  dom.window.close();

  ({ dom, state } = run({ optionType: 'call', positionType: 'long', strikePrice: '10', premium: '0', stockPrice: '12', contracts: '1' }));
  rows = byPrice(state.rows);
  assert.deepEqual([rows['$12.00'].pnl, rows['$12.00'].pct], ['+$200.00', '—']);
  dom.window.close();
});

test('invalid input shows the error and no table', () => {
  const { dom, state } = run({ strikePrice: '100', premium: '', stockPrice: '110', contracts: '1' });
  assert.equal(state.rows.length, 0);
  assert.match(state.text, /Please enter valid values/);
  dom.window.close();
});

const typicalCall = {optionType:'call', positionType:'long', strikePrice:'100', premium:'3', stockPrice:'110', contracts:'1'};
test('whole contracts are never silently truncated', () => {
  for (const contracts of ['1e2', '1.5', '1.0000000000000001', '0', '1000000001']) {
    const { dom, state } = run({...typicalCall, contracts});
    assert.match(state.text, /whole number of contracts/);
    assert.equal(state.rows.length, 0);
    dom.window.close();
  }
  for (const [contracts, profit] of [['100', '$70,000.00'], ['2.00', '$1,400.00']]) {
    const { dom, state } = run({...typicalCall, contracts});
    assert.ok(state.text.includes('Profit: ' + profit));
    assert.ok(state.rows.length);
    dom.window.close();
  }
});

test('payoff validates dollar amounts without changing ordinary decimals', () => {
  for (const [field, value] of [
    ['strikePrice','1e2'], ['premium','3e0'], ['stockPrice','1.1e2'],
    ['strikePrice','-1'], ['strikePrice','1000000000000.00000001']
  ]) {
    const { dom, state } = run({...typicalCall, [field]:value});
    assert.match(state.text, /without scientific notation/);
    assert.equal(state.rows.length, 0);
    dom.window.close();
  }
  const { dom, state } = run({...typicalCall, premium:'.5', stockPrice:'110.25'});
  assert.match(state.text, /Profit: \$975\.00/);
  dom.window.close();
});

test('valid copied scenarios keep their payoff; invalid legacy values on replay are not coerced', async () => {
  const base = 'https://www.fynxfinanceworld.com/tools/options.html';
  const scenario = readFileSync(join(__dirname, '../assets/js/scenario-link.js'), 'utf8');
  function scenarioPage(url) {
    const dom = new JSDOM(page, { url, runScripts: 'outside-only' });
    dom.window.FynxOptionsInputs = inputs;
  dom.window.Decimal = Decimal;
    dom.window.eval(inline);
    return dom;
  }

  const source = scenarioPage(base);
  const doc = source.window.document;
  for (const [id,value] of Object.entries({...typicalCall, contracts:'100', optionProfitTarget:'500'})) {
    doc.getElementById(id).value = value;
  }
  source.window.eval(scenario);
  await new Promise(resolve => doc.addEventListener('DOMContentLoaded', resolve, { once:true }));
  doc.getElementById('shareScenarioBtn').click();
  const link = new URL(doc.querySelector('.scenario-link-box').value);
  assert.equal(link.searchParams.get('contracts'), '100');
  assert.equal(link.searchParams.has('optionProfitTarget'), false);
  assert.equal(source.window.location.href, base);
  source.window.close();

  async function replay(url, expected, tableAppears) {
    const dom = scenarioPage(url.href);
    const replayDoc = dom.window.document;
    dom.window.eval(scenario);
    await new Promise(resolve => replayDoc.addEventListener('DOMContentLoaded', resolve, { once:true }));
    assert.match(replayDoc.getElementById('resultArea').textContent, expected);
    assert.equal(Boolean(replayDoc.getElementById('payoffTable')), tableAppears);
    dom.window.close();
  }
  await replay(link, /Profit: \$70,000\.00/, true);
  for (const invalid of ['1e2', '1.5']) {
    link.searchParams.set('contracts', invalid);
    await replay(link, /whole number of contracts/, false);
  }
  link.searchParams.set('contracts', '1');
  link.searchParams.set('strikePrice', '1e2');
  await replay(link, /without scientific notation/, false);
});

test('the option result announces a short summary and keeps the scenario table navigable', () => {
  const { doc, dom } = run({ optionType: 'call', positionType: 'long', strikePrice: '100', premium: '3', stockPrice: '110', contracts: '1' });
  try {
    const live = doc.getElementById('optionPayoffAnnouncement');
    const table = doc.querySelector('#payoffTable');
    const scroll = table.closest('.move-scroll');
    assert.equal(live.getAttribute('role'), 'status');
    assert.equal(live.textContent, 'Expiration profit: $700.00. Break-even: $103.00. Payoff table available.');
    assert.equal(table.closest('[aria-live], [role=status]'), null, 'the full table must not be read as one live update');
    assert.equal(scroll.getAttribute('role'), 'region');
    assert.equal(scroll.tabIndex, 0);
    assert.equal(scroll.getAttribute('aria-label'), 'Scroll payoff scenarios');
    assert.equal(doc.getElementById(table.getAttribute('aria-labelledby')).textContent, 'Payoff at expiration');
    doc.getElementById('stockPrice').dispatchEvent(new dom.window.Event('input'));
    assert.match(live.textContent, /Inputs changed/);
    assert.equal(doc.querySelector('#payoffTable'), null);
    doc.getElementById('contracts').value = '1.5';
    doc.getElementById('calculateBtn').click();
    assert.match(live.textContent, /whole number of contracts/);
    doc.getElementById('clearBtn').click();
    assert.match(live.textContent, /result will appear here/);
  } finally { dom.window.close(); }
});

test('put premium above strike has no break-even, even at a zero stock price', () => {
  for (const positionType of ['long', 'short']) {
    const { dom, doc, state } = run({ optionType:'put', positionType, strikePrice:'5', premium:'6', stockPrice:'0', contracts:'2' });
    try {
      assert.match(state.text, /Break-even Price:\s*None \(premium exceeds the strike\)/);
      assert.match(state.note, /No break-even price exists/);
      assert.doesNotMatch(state.text, /\$-1\.00|\$-200\.00/);
      assert.ok(state.rows.every(row => !row.label.includes('Break-even')));
      const long = positionType === 'long';
      assert.match(state.text, long ? /Min Loss \(at \$0\)\s*\$200\.00/ : /Min Profit \(at \$0\)\s*\$200\.00/);
      assert.match(state.text, long ? /Max Loss\s*\$1,200\.00/ : /Max Profit\s*\$1,200\.00/);
      assert.equal(byPrice(state.rows)['$0.00'].pnl, long ? '−$200.00' : '+$200.00');
      assert.match(doc.getElementById('optionPayoffAnnouncement').textContent, /No break-even price exists/);
    } finally { dom.window.close(); }
  }
});

test('put premium equal to a positive strike can break even at a zero stock price', () => {
  for (const positionType of ['long', 'short']) {
    const { dom, state } = run({ optionType:'put', positionType, strikePrice:'5', premium:'5', stockPrice:'0', contracts:'1' });
    try {
      assert.match(state.text, /Break-even Price:\s*\$0\.00/);
      assert.doesNotMatch(state.text, /Min (Loss|Profit)/);
      assert.match(byPrice(state.rows)['$0.00'].label, /Break-even/);
      assert.equal(byPrice(state.rows)['$0.00'].pnl, '$0.00');
    } finally { dom.window.close(); }
  }
});

test('same-cent prices cannot share the strike, break-even and entered-price labels', () => {
 const {dom,state}=run({...typicalCall,strikePrice:'1',premium:'0.001',stockPrice:'1.004',contracts:'1'});
 try {
  const rows=byPrice(state.rows);
  assert.equal(rows['$1.00'].label,'Strike');
  assert.deepEqual([rows['$1.001'].label,rows['$1.001'].pnl],['Break-even','$0.00']);
  assert.deepEqual([rows['$1.004'].label,rows['$1.004'].pnl],['Your price','+$0.30']);
  assert.match(state.text,/Profit: \$0\.30/);
  assert.match(state.text,/Break-even Price:\s*\$1\.001\b/);
 }finally{dom.window.close();}
});

test('large same-floating-point prices retain exact profit or loss', () => {
 const {dom,state}=run({...typicalCall,optionType:'put',strikePrice:'999999999999.000001',premium:'0.000002',stockPrice:'999999999999',contracts:'1000000000'});
 try {
  const rows=byPrice(state.rows);
  assert.deepEqual([rows['$999,999,999,998.999999'].label,rows['$999,999,999,998.999999'].pnl],['Break-even','$0.00']);
  assert.deepEqual([rows['$999,999,999,999.00'].label,rows['$999,999,999,999.00'].pnl],['Your price','−$100,000.00']);
  assert.equal(rows['$999,999,999,999.000001'].label,'Strike');
  assert.match(state.text,/Loss: \$100,000\.00/);
 }finally{dom.window.close();}
});

test('the payoff scroll cue is shown and described only while its columns are clipped', () => {
  let onResize;
  const observed = new Set();
  const { dom, doc } = run({ optionType:'call', positionType:'long', strikePrice:'100', premium:'3', stockPrice:'110', contracts:'1' },
    window => { window.ResizeObserver = class {
      constructor(callback) { onResize = callback; }
      observe(element) { observed.add(element); }
      disconnect() { observed.clear(); }
    }; });
  try {
    const hint = doc.getElementById('option-payoff-scroll-hint');
    const table = doc.getElementById('payoffTable');
    const region = table.closest('.move-scroll');
    assert.equal(hint.hidden, true);
    assert.equal(region.hasAttribute('aria-describedby'), false);
    assert.deepEqual([...observed], [region, table]);
    let layoutWidth = 500;
    Object.defineProperties(region, {
      clientWidth: { get: () => layoutWidth },
      scrollWidth: { get: () => 500 }
    });
    layoutWidth = 259; onResize();
    assert.equal(hint.hidden, false);
    assert.equal(region.getAttribute('aria-describedby'), hint.id);
    assert.match(hint.textContent, /arrow keys/);
    layoutWidth = 500; onResize();
    assert.equal(hint.hidden, true);
    assert.equal(region.hasAttribute('aria-describedby'), false);
    doc.getElementById('clearBtn').click();
    assert.equal(observed.size, 0);
    assert.equal(doc.getElementById(hint.id), null);
    onResize(); // A queued observer update after clearing is harmless.
  } finally { dom.window.close(); }
});

test('zero premium shows the full zero-payoff range for calls and puts, long or short', () => {
  for (const positionType of ['long','short']) for (const [optionType, stockPrice, expected, other] of [
    ['call','80','\$0.00 to \$100.00','$110.00'],
    ['put','120','\$100.00 or higher','$90.00']
  ]) {
    const {dom,doc,state}=run({optionType,positionType,strikePrice:'100',premium:'0',stockPrice,contracts:'1'});
    try {
      assert.ok(state.text.includes('Break-even Prices: '+expected));
      assert.equal(doc.querySelector('.big-result').textContent,'Break-even: $0.00');
      assert.ok(doc.getElementById('optionPayoffAnnouncement').textContent.includes('Break-even: '+expected));
      assert.match(state.note,/price in the stated break-even range has zero payoff/);
      const rows=byPrice(state.rows);
      assert.match(rows['$100.00'].label,/Break-even boundary/);
      assert.equal(rows['$'+stockPrice+'.00'].pnl,'$0.00');
      assert.notEqual(rows[other].pnl,'$0.00');
    } finally {dom.window.close();}
  }
});

test('zero strike and premium leave one break-even price for a call and all nonnegative prices for a put', () => {
  for (const [optionType,expected,label] of [
    ['call','Break-even Price: $0.00','Break-even'],
    ['put','Break-even Prices: All nonnegative prices','Break-even example']
  ]) {
    const {dom,state}=run({optionType,positionType:'long',strikePrice:'0',premium:'0',stockPrice:'1',contracts:'1'});
    try {
      assert.ok(state.text.includes(expected));
      assert.ok(byPrice(state.rows)['$0.00'].label.endsWith(label));
    } finally {dom.window.close();}
  }
});
