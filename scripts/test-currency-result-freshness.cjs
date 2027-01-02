const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const page = fs.readFileSync(path.join(__dirname, '../tools/currency.html'), 'utf8');
const scripts = [...page.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(match => match[1]);
const controller = scripts.find(script => script.includes('function calculateConversion()'));

assert.ok(controller, 'test must execute the shipped currency-converter controller');
assert.match(page, /id="conversionStatus"[^>]*role="status"[^>]*aria-live="polite"/);
assert.doesNotMatch(page, /id="resultArea"[^>]*(role="status"|aria-live=)/);

function setup() {
  const dom = new JSDOM(`<!doctype html><html><body>
    <input id="amount" type="number">
    <select id="fromCurrency"></select><select id="toCurrency"></select>
    <div id="currency-rate-direction" role="status"></div>
    <input id="customRate" type="number">
    <input id="referenceRate" type="number">
    <button id="calculateBtn">Calculate</button>
    <button id="clearBtn">Clear</button>
    <button id="swapBtn">Swap</button>
    <div id="conversionStatus" role="status"></div>
    <div id="resultArea" class="result-placeholder"></div>
  </body></html>`, { url: 'https://www.fynxfinanceworld.com/tools/currency.html', runScripts: 'outside-only' });
  dom.window.eval(controller);
  const el = id => dom.window.document.getElementById(id);
  const change = (id, value, type = 'input') => {
    el(id).value = value;
    el(id).dispatchEvent(new dom.window.Event(type, { bubbles: true }));
  };
  return { dom, el, change, calculate: () => el('calculateBtn').click() };
}

test('amount editing removes a previously calculated conversion until recalculation', () => {
  const { dom, el, change, calculate } = setup();
  change('amount', '100');
  change('customRate', '0.92');
  calculate();
  assert.match(el('resultArea').textContent, /100\.00 USD = 92\.00 EUR/);
  change('amount', '200');
  assert.equal(el('resultArea').className, 'result-placeholder');
  assert.match(el('resultArea').textContent, /Inputs changed.*Calculate again/);
  assert.doesNotMatch(el('resultArea').textContent, /92\.00 EUR/);
  calculate();
  assert.match(el('resultArea').textContent, /200\.00 USD = 184\.00 EUR/);
  dom.window.close();
});

test('manual exchange-rate edits invalidate stale results and allow new calculations', () => {
  const { dom, el, change, calculate } = setup();
  change('amount', '100');
  change('customRate', '0.8');
  calculate();
  assert.match(el('resultArea').textContent, /80\.00 EUR/);
  change('customRate', '0.9', 'change');
  assert.match(el('resultArea').textContent, /Calculate again/);
  assert.doesNotMatch(el('resultArea').textContent, /80\.00 EUR/);
  calculate();
  assert.match(el('resultArea').textContent, /90\.00 EUR/);
  dom.window.close();
});

test('changing pair removes previous quote and requires a newly supplied rate', () => {
  const { dom, el, change, calculate } = setup();
  change('amount', '100');
  change('customRate', '0.8');
  calculate();
  change('toCurrency', 'GBP', 'change');
  assert.equal(el('customRate').value, '');
  assert.equal(el('resultArea').className, 'result-placeholder');
  assert.match(el('resultArea').textContent, /Enter the exchange rate/);
  calculate();
  assert.match(el('resultArea').textContent, /No rate is supplied automatically/);
  dom.window.close();
});

test('reversing a calculated currency pair preserves existing recalculation behavior', () => {
  const { dom, el, change, calculate } = setup();
  change('amount', '100');
  change('customRate', '0.8');
  calculate();
  el('swapBtn').click();
  assert.equal(el('fromCurrency').value, 'EUR');
  assert.equal(el('toCurrency').value, 'USD');
  assert.equal(Number(el('customRate').value), 1.25);
  assert.match(el('resultArea').textContent, /100\.00 EUR = 125\.00 USD/);
  dom.window.close();
});

test('old validation errors clear when amount or rate is corrected; Clear still resets', () => {
  const { dom, el, change, calculate } = setup();
  change('amount', '0');
  change('customRate', '0.8');
  calculate();
  assert.match(el('resultArea').textContent, /Error:/);
  change('amount', '25');
  assert.match(el('resultArea').textContent, /Calculate again/);
  calculate();
  assert.match(el('resultArea').textContent, /25\.00 USD = 20\.00 EUR/);
  el('clearBtn').click();
  assert.equal(el('amount').value, '');
  assert.equal(el('customRate').value, '');
  assert.equal(el('resultArea').className, 'result-placeholder');
  dom.window.close();
});

test('quick conversion table is a named keyboard stop only while numeric results exist', () => {
  const {dom, el, change, calculate} = setup();
  try {
    dom.window.eval(fs.readFileSync(path.join(__dirname,'../assets/js/currency-check.js'),'utf8'));
    const result = el('resultArea');
    assert.equal(result.querySelector('.cx-table-wrap'), null);
    change('amount','250'); change('customRate','0.92'); calculate();
    const wrapper = result.querySelector('.cx-table-wrap'), title = el(wrapper.getAttribute('aria-labelledby'));
    assert.equal(wrapper.getAttribute('tabindex'),'0');
    assert.equal(wrapper.getAttribute('role'),'region');
    assert.equal(title.textContent,'Quick amounts at this rate');
    assert.deepEqual([...wrapper.querySelectorAll('th')].map(el=>el.textContent), ['Amount','USD to EUR','EUR to USD']);
    wrapper.focus();
    assert.equal(dom.window.document.activeElement,wrapper);
    change('amount','200');
    assert.equal(result.querySelector('.cx-table-wrap'),null);
    calculate();
    assert.ok(result.querySelector('.cx-table-wrap[tabindex="0"]'));
    change('toCurrency','USD','change');
    calculate();
    assert.equal(result.querySelector('.cx-table-wrap'),null,'same-currency results do not need the reciprocal table');
  } finally {dom.window.close();}
});


test('both rate fields point to the live rate direction on the real page', () => {
  const dom = new JSDOM(page), document = dom.window.document;
  try {
    const description = document.getElementById('currency-rate-direction');
    assert.equal(description.getAttribute('role'), 'status');
    for (const id of ['customRate', 'referenceRate']) {
      assert.ok(document.getElementById(id).getAttribute('aria-describedby').split(/\s+/).includes(description.id));
    }
  } finally { dom.window.close(); }
});

test('rate direction follows default, pair change, swap, clear and same-currency selection', () => {
  const {dom, el, change} = setup();
  const direction = () => el('currency-rate-direction').textContent;
  try {
    assert.equal(direction(), 'Rates: EUR per 1 USD.');
    change('toCurrency', 'JPY', 'change');
    assert.equal(direction(), 'Rates: JPY per 1 USD.');
    el('swapBtn').click();
    assert.equal(direction(), 'Rates: USD per 1 JPY.');
    change('toCurrency', 'JPY', 'change');
    assert.equal(direction(), 'Same currency (JPY): no exchange rate is needed.');
    el('clearBtn').click();
    assert.equal(direction(), 'Rates: EUR per 1 USD.');
  } finally { dom.window.close(); }
});

test('a scenario that sets the fields directly updates units on calculation', () => {
  const {dom, el, calculate} = setup();
  try {
    for (const [id, value] of Object.entries({fromCurrency:'GBP', toCurrency:'JPY', amount:'100', customRate:'185'})) el(id).value=value;
    calculate();
    assert.equal(el('currency-rate-direction').textContent, 'Rates: JPY per 1 GBP.');
    assert.match(el('resultArea').textContent, /18,500\.00 JPY/);
  } finally { dom.window.close(); }
});

test('local CSV identifies both directions and exports the original amounts at the entered manual rate',async()=>{
  const {dom,el,change,calculate}=setup();
  const w=dom.window;
  try {
    w.eval(fs.readFileSync(path.join(__dirname,'../assets/js/currency-check.js'),'utf8'));
    let captured,filename;
    w.URL.createObjectURL=blob=>{captured=blob;return 'blob:https://fixture.invalid/currency';};
    w.URL.revokeObjectURL=()=>{};
    w.HTMLAnchorElement.prototype.click=function(){filename=this.download;};
    change('amount','250');change('customRate','0.92');change('referenceRate','0.95');calculate();
    const button=()=>el('resultArea').querySelector('[data-currency-quick-csv]');
    const csv=async()=>{
      button().click();
      return await new Promise((resolve,reject)=>{const reader=new w.FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsText(captured);});
    };
    const details=(await csv()).trim().split('\r\n').map(row=>row.split(','));
    assert.equal(filename,'fynx-manual-currency-usd-eur.csv');
    assert.equal(details[0][2],'target_per_source');
    const row=details.find(entry=>entry[7]==='yes');
    assert.deepEqual(row,['USD','EUR','0.92',String(1/.92),'250','230',String(250/.92),'yes','manual_not_live']);
    assert.equal(details.filter(entry=>entry[7]==='yes').length,1);
    el('swapBtn').click();
    const swapped=(await csv()).trim().split('\r\n').map(row=>row.split(',')).find(entry=>entry[7]==='yes');
    assert.deepEqual(swapped.slice(0,5),['EUR','USD',String(1/.92),'0.92','250']);
    assert.equal(filename,'fynx-manual-currency-eur-usd.csv');
    const old=button();change('amount','999');assert.equal(button(),null);
    captured=null;old.click();assert.equal(captured,null,'detached controls cannot export stale values');
    calculate();assert.ok(button());el('clearBtn').click();assert.equal(button(),null);
  } finally {w.close();}
});

test('same-currency or numerically unavailable quick tables have no export',()=>{
  const {dom,el,change,calculate}=setup();
  try {
    dom.window.eval(fs.readFileSync(path.join(__dirname,'../assets/js/currency-check.js'),'utf8'));
    const button=()=>el('resultArea').querySelector('[data-currency-quick-csv]');
    change('amount','1');change('customRate','1e307');calculate();assert.equal(button(),null);
    change('toCurrency','USD','change');calculate();assert.equal(button(),null);
    assert.match(el('resultArea').textContent,/Same currency/);
  } finally {dom.window.close();}
});

test('announces a concise conversion without repeating table, provider or download copy',()=>{
  const {dom,el,change,calculate}=setup();
  try {
    dom.window.eval(fs.readFileSync(path.join(__dirname,'../assets/js/currency-check.js'),'utf8'));
    const live=el('conversionStatus'),result=el('resultArea');
    assert.equal(live.textContent,'');
    change('amount','100');change('customRate','0.92');change('referenceRate','0.95');calculate();
    assert.equal(live.textContent,'100.00 USD equals 92.00 EUR. Calculated at your manual rate.');
    assert.match(result.textContent,/Cost of your rate/);
    const table=result.querySelector('table'),csv=result.querySelector('[data-currency-quick-csv-status]');
    assert.ok(table);assert.equal(result.contains(live),false);assert.equal(csv.getAttribute('role'),'status');
    change('amount','0');
    assert.equal(live.textContent,'Inputs changed. Calculate again to update the conversion.');
    calculate();assert.equal(live.textContent,'Error: Enter a valid amount greater than 0.');
    change('toCurrency','JPY','change');
    assert.equal(live.textContent,'Enter the exchange rate for the selected currency pair.');
    change('amount','100');calculate();assert.match(live.textContent,/No rate is supplied automatically/);
    change('toCurrency','USD','change');calculate();
    assert.equal(live.textContent,'100.00 USD equals 100.00 USD. Same currency; no exchange rate needed.');
    el('clearBtn').click();assert.equal(live.textContent,'Conversion cleared.');
  } finally {dom.window.close();}
});


test('a delayed number-field change after Enter preserves the evaluated conversion', () => {
  for (const id of ['amount', 'customRate', 'referenceRate']) {
    const {dom, el, change} = setup();
    try {
      change('amount', '100');
      change('customRate', '0.92');
      change('referenceRate', '0.95');
      el(id).dispatchEvent(new dom.window.KeyboardEvent('keydown', {key:'Enter', bubbles:true}));
      const result = el('resultArea').innerHTML;
      const status = el('conversionStatus').textContent;
      assert.match(status, /100\.00 USD equals 92\.00 EUR/);
      change(id, el(id).value, 'change');
      assert.equal(el('resultArea').innerHTML, result, id);
      assert.equal(el('conversionStatus').textContent, status, id);
      change(id, id === 'amount' ? '200' : '0.85', 'change');
      assert.equal(el('resultArea').className, 'result-placeholder', id);
      assert.match(el('conversionStatus').textContent, /Inputs changed/, id);
    } finally { dom.window.close(); }
  }
});

test('a delayed unchanged event preserves a current validation error', () => {
  const {dom, el, change} = setup();
  try {
    change('amount', '0');
    change('customRate', '0.92');
    el('amount').dispatchEvent(new dom.window.KeyboardEvent('keydown', {key:'Enter', bubbles:true}));
    const status = el('conversionStatus').textContent;
    assert.match(status, /Error:/);
    change('amount', '0', 'change');
    assert.equal(el('conversionStatus').textContent, status);
    change('amount', '100', 'input');
    assert.match(el('conversionStatus').textContent, /Inputs changed/);
  } finally { dom.window.close(); }
});

test('a small nonzero reference-rate difference does not render as zero percent', () => {
  const {dom, el, change, calculate} = setup();
  try {
    dom.window.eval(fs.readFileSync(path.join(__dirname,'../assets/js/currency-check.js'),'utf8'));
    change('amount', '100000');
    change('referenceRate', '1');
    for (const [rate, expected] of [
      ['0.99999', /0\.001% markup/], ['1.00001', /0\.001% better/],
      ['0.99999999', /0\.000001% markup/], ['0.99', /1% markup/],
      ['1', /matches the reference/]
    ]) {
      change('customRate', rate); calculate();
      assert.match(el('resultArea').textContent, expected);
    }
  } finally {
    dom.window.close();
  }
});

// The ECB daily rate: loaded only on request, checked, dated and never mistaken for the user's own rate.
function setupEcb(reply) {
  const dom = new JSDOM(page.replace(/<script[\s\S]*?<\/script>/g, ''), { url: 'https://www.fynxfinanceworld.com/tools/currency.html', runScripts: 'outside-only' }), w = dom.window;
  const calls = [];
  w.AbortSignal.timeout ??= () => undefined;
  w.fetch = async url => { calls.push(url); return { ok: true, json: async () => reply(new URL(url).searchParams) }; };
  w.eval(fs.readFileSync(path.join(__dirname, '../assets/js/currency-check.js'), 'utf8')); w.eval(controller);
  const el = id => w.document.getElementById(id);
  return { dom, el, calls, load: async () => { el('ecbRateBtn').click(); await new Promise(r => setTimeout(r, 10)); } };
}
const today = () => new Date(Date.now() - 86400000).toISOString().slice(0, 10);

test('ECB rate fills an empty rate, is labelled with its date and keeps that label after a swap', async () => {
  const { dom, el, calls, load } = setupEcb(q => ({ base: q.get('base'), date: today(), rates: { [q.get('symbols')]: 0.9 } }));
  assert.equal(calls.length, 0);
  await load();
  assert.equal(el('customRate').value, '0.9');
  assert.match(el('resultArea').textContent, /Enter an amount/);
  el('amount').value = '200'; el('calculateBtn').click();
  assert.match(el('resultArea').textContent, /200\.00 USD = 180\.00 EUR/);
  assert.ok(el('resultArea').textContent.includes(`ECB daily reference rate, observed ${today()}`));
  el('swapBtn').click();
  assert.ok(el('resultArea').textContent.includes('ECB daily reference rate, observed'));
  el('customRate').value = '0.8'; el('calculateBtn').click();
  assert.match(el('resultArea').textContent, /Your manually entered rate/);
  dom.window.close();
});

test('ECB rate goes beside a rate the user typed, never over it', async () => {
  const { dom, el, load } = setupEcb(q => ({ base: q.get('base'), date: today(), rates: { [q.get('symbols')]: 0.9 } }));
  el('amount').value = '100'; el('customRate').value = '0.81';
  await load();
  assert.equal(el('customRate').value, '0.81'); assert.equal(el('referenceRate').value, '0.9');
  assert.match(el('resultArea').textContent, /10% markup/);
  dom.window.close();
});

test('ECB replies that are old, future-dated, for another currency or unsupported are not used', async () => {
  const day = 86400000, at = ms => new Date(Date.now() + ms).toISOString().slice(0, 10);
  for (const reply of [{ base: 'USD', date: at(-9 * day), rates: { EUR: 0.9 } }, { base: 'USD', date: at(3 * day), rates: { EUR: 0.9 } },
    { base: 'GBP', date: today(), rates: { EUR: 0.9 } }, { base: 'USD', date: today(), rates: { EUR: '0.9' } }, { base: 'USD', date: today(), rates: {} }]) {
    const { dom, el, load } = setupEcb(() => reply);
    await load();
    assert.equal(el('customRate').value, '', JSON.stringify(reply));
    assert.match(el('ecbRateStatus').textContent, /Couldn’t load/);
    dom.window.close();
  }
  const { dom, el, calls, load } = setupEcb(() => ({}));
  el('toCurrency').value = 'AED'; await load();
  assert.equal(calls.length, 0); assert.match(el('ecbRateStatus').textContent, /does not publish a daily rate for AED/);
  dom.window.close();
});
