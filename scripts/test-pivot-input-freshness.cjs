'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(require('node:path').join(__dirname, '../tools/pivot.html'), 'utf8');
const script = html.match(/<script>\s*(const THEME_KEY[\s\S]*?)<\/script>/);
assert.ok(script, 'Pivot calculator inline controller must be present');

function element(id, value = '') {
  const listeners = new Map();
  const attrs = new Map();
  let markup = '';
  let text = '';
  return {
    id, value, hidden: id === "pivotInputError",
    setAttribute(name, value) { attrs.set(name, value); },
    removeAttribute(name) { attrs.delete(name); },
    getAttribute(name) { return attrs.get(name) ?? null; },
    className: '',
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    fire(type, extras = {}) {
      for (const fn of listeners.get(type) || []) fn({ type, ...extras });
    },
    get innerHTML() { return markup; },
    set innerHTML(value) { markup = String(value); text = markup.replace(/<[^>]*>/g, ''); },
    get textContent() { return text; },
    set textContent(value) { text = String(value); markup = ''; },
  };
}
function boot() {
  const controls = Object.fromEntries(
    ['high', 'low', 'close', 'method', 'calculateBtn', 'clearBtn', 'resultArea', 'pivotInputError']
      .map(id => [id, element(id)])
  );
  controls.method.value = 'classic';
  controls.resultArea.className = 'result-placeholder';
  controls.high.value = '110';
  controls.low.value = '100';
  controls.close.value = '105';
  const document = {
    getElementById(id) { assert.ok(controls[id], 'Missing controller binding: ' + id); return controls[id]; },
    body: { classList: { add() {}, remove() {} } },
  };
  const window = { FynxPreferences: { getItem() { return null; } }, addEventListener() {} };
  vm.runInNewContext(script[1], { document, window, console }, { filename: 'tools/pivot.html' });
  return controls;
}
const calculate = c => c.calculateBtn.fire('click');
const assertFresh = c => {
  assert.equal(c.resultArea.className, 'result-placeholder');
  assert.match(c.resultArea.textContent, /Inputs changed.*Calculate/);
  assert.doesNotMatch(c.resultArea.innerHTML, /PP:/);
};

test('successful calculation is removed immediately while editing High on iPhone', () => {
  const c = boot();
  calculate(c);
  assert.match(c.resultArea.innerHTML, /PP:\s*105/);
  c.high.value = '120';
  c.high.fire('input');
  assertFresh(c);
  calculate(c);
  assert.match(c.resultArea.innerHTML, /PP:\s*108\.33/);
});

test('Low and Close edits both invalidate previously calculated levels', () => {
  const c = boot();
  calculate(c);
  c.low.value = '99';
  c.low.fire('input');
  assertFresh(c);
  calculate(c);
  assert.match(c.resultArea.innerHTML, /PP:/);
  c.close.value = '104';
  c.close.fire('change');
  assertFresh(c);
});

test('changing pivot method hides old levels until Fibonacci recalculation', () => {
  const c = boot();
  calculate(c);
  assert.match(c.resultArea.innerHTML, /Method used:\s*<strong>Classic/);
  c.method.value = 'fibonacci';
  c.method.fire('change');
  assertFresh(c);
  calculate(c);
  assert.match(c.resultArea.innerHTML, /Method used:\s*<strong>Fibonacci/);
});

test('typing before the first calculation preserves the empty starting state', () => {
  const c = boot();
  c.high.value = '120';
  c.high.fire('input');
  assert.equal(c.resultArea.className, 'result-placeholder');
  assert.equal(c.resultArea.textContent, '');
});

test('editing a validation error replaces it with retry guidance', () => {
  const c = boot();
  c.close.value = '999';
  calculate(c);
  assert.match(c.resultArea.textContent, /Previous Close must be between/);
  c.close.value = '105';
  c.close.fire('input');
  assertFresh(c);
  calculate(c);
  assert.match(c.resultArea.innerHTML, /PP:/);
});

test('Clear restores empty inputs and does not reintroduce stale results', () => {
  const c = boot();
  calculate(c);
  c.clearBtn.fire('click');
  assert.equal(c.high.value, '');
  assert.equal(c.low.value, '');
  assert.equal(c.close.value, '');
  assert.equal(c.resultArea.className, 'result-placeholder');
  assert.match(c.resultArea.textContent, /Your pivot levels will appear/);
  c.high.fire('input');
  assert.match(c.resultArea.textContent, /Your pivot levels will appear/);
});

test('Enter key still calculates after input invalidation', () => {
  const c = boot();
  calculate(c);
  c.high.value = '111';
  c.high.fire('input');
  assertFresh(c);
  c.high.fire('keydown', { key: 'Enter' });
  assert.match(c.resultArea.innerHTML, /PP:/);
});

test('result area announces changes politely to assistive technology', () => {
  assert.match(html, /id="resultArea"[^>]*aria-live="polite"/);
});

function assertInputError(c, ids, message) {
  assert.equal(c.pivotInputError.hidden, false);
  assert.match(c.pivotInputError.textContent, message);
  assert.equal(c.resultArea.textContent, c.pivotInputError.textContent);
  for (const id of ['high', 'low', 'close']) {
    assert.equal(c[id].getAttribute('aria-invalid'), ids.includes(id) ? 'true' : null);
    assert.equal(c[id].getAttribute('aria-describedby'), ids.includes(id) ? 'pivotInputError' : null);
  }
}

test('one missing input identifies only the field to correct; edit removes stale feedback', () => {
  const c = boot();
  c.low.value = '';
  calculate(c);
  assertInputError(c, ['low'], /number for: Previous Low\./);
  c.low.value = '100'; c.low.fire('input');
  assert.equal(c.pivotInputError.hidden, true);
  assert.equal(c.low.getAttribute('aria-invalid'), null);
  assert.equal(c.low.getAttribute('aria-describedby'), null);
  assertFresh(c);
  calculate(c);
  assert.match(c.resultArea.innerHTML, /PP:\s*105/);
});

test('inverted range describes both boundaries; a close outside marks only Close', () => {
  const c = boot();
  c.high.value = '99';
  calculate(c);
  assertInputError(c, ['high', 'low'], /Previous Low cannot be greater/);
  c.high.value = '110'; c.close.value = '112';
  calculate(c);
  assertInputError(c, ['close'], /Previous Close must be between/);
  c.clearBtn.fire('click');
  assert.equal(c.pivotInputError.hidden, true);
  assert.equal(c.close.getAttribute('aria-describedby'), null);
});

test('no displayed results when the modeled range overflows', () => {
  const c = boot();
  c.high.value = '1e308'; c.low.value = '-1e308'; c.close.value = '1';
  calculate(c);
  assertInputError(c, ['high', 'low', 'close'], /exceed the supported calculation range/);
  assert.doesNotMatch(c.resultArea.innerHTML, /PP:/);
});

test('native change after keyboard calculation keeps the new result, not an old one', () => {
  const c = boot();
  calculate(c);
  c.low.value = '99';
  c.low.fire('input');
  assertFresh(c);
  c.low.fire('keydown', { key: 'Enter' });
  assert.match(c.resultArea.innerHTML, /PP:\s*104\.67/);
  c.low.fire('change');
  assert.match(c.resultArea.innerHTML, /PP:\s*104\.67/);
  c.low.value = '98'; c.low.fire('change');
  assertFresh(c);
});

test('scenario links round-trip the agreement view and accept only available widths', () => {
  const shareMarkup = html.match(/<button\b[^>]*\bid="shareScenarioBtn"[^>]*>/)[0];
  const attrs = Object.fromEntries([...shareMarkup.matchAll(/(data-[\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k, v]));
  const menu = html.match(/<select\b[^>]*\bid="pivotAgreement"[^>]*>([\s\S]*?)<\/select>/)[1];
  const options = [...menu.matchAll(/<option value="([^"]+)"/g)].map(x => ({value:x[1]}));
  const defaultWidth = menu.match(/<option value="([^"]+)" selected/)[1];
  const helper = fs.readFileSync(require('node:path').join(__dirname, '../assets/js/scenario-link.js'), 'utf8');
  function bridge(search) {
    const state = {};
    function control(value, values) {
      return {value, tagName:values ? 'SELECT' : 'INPUT', options:values, click(){state.calculated = {...valuesRead()};}};
    }
    const controls = {high:control(''), low:control(''), close:control(''), price:control(''), method:control('classic',[{value:'classic'},{value:'woodie'}]),
      pivotAgreement:control(defaultWidth,options), calculateBtn:control('')};
    Object.entries(controls).forEach(([id, el]) => { el.id = id; });
    const valuesRead = () => Object.fromEntries(Object.entries(controls).map(([k,v])=>[k,v.value]));
    const button = {getAttribute:k=>attrs[k]??null,parentElement:{parentNode:{insertBefore() {}}},
      addEventListener:(name,fn)=>{state.share=fn;}};
    vm.runInNewContext(helper,{URLSearchParams,
      navigator:{clipboard:{writeText:link=>{state.link=link;return Promise.resolve();}}},
      window:{location:{search,origin:'https://www.fynxfinanceworld.com',pathname:'/tools/pivot'}},
      document:{readyState:'complete',querySelectorAll:()=>[button], getElementById:id=>controls[id],
        createElement:()=>({setAttribute(){}})}});
    return {state,controls};
  }
  const sender = bridge('');
  Object.entries({high:'110', low:'100', close:'104', price:'106', method:'woodie', pivotAgreement:'10'})
    .forEach(([k,v])=>{sender.controls[k].value=v;});
  sender.state.share();
  const link = new URL(sender.state.link);
  assert.equal(link.pathname,'/tools/pivot');
  assert.equal(link.searchParams.get('pivotAgreement'),'10');
  const recipient = bridge(link.search);
  for (const field of ['high','low','close','price','method','pivotAgreement'])
    assert.equal(recipient.state.calculated[field],sender.controls[field].value,field);
  link.searchParams.delete('price');
  link.searchParams.delete('pivotAgreement');
  const older = bridge(link.search);
  assert.equal(older.state.calculated.pivotAgreement,'5');
  assert.equal(older.state.calculated.price,'');
  link.searchParams.set('pivotAgreement','99');
  assert.equal(bridge(link.search).state.calculated.pivotAgreement,'5');
});

test('all four Pivot price fields request decimal entry and the optional help stays visible', () => {
  for (const id of ['high', 'low', 'close', 'price']) {
    const field = html.match(new RegExp(`<input\\s+id="${id}"[^>]*>`))?.[0];
    assert.ok(field, `Missing ${id}`);
    assert.match(field, /type="number"/);
    assert.match(field, /step="any"/);
    assert.match(field, /inputmode="decimal"/);
  }
  assert.match(html, /id="price"[^>]+aria-describedby="pivotPriceHint"/);
  assert.match(html, /<p class="pivot-field-hint" id="pivotPriceHint">See where the current price sits among the calculated levels\.<\/p>/);
  assert.doesNotMatch(html.match(/<input\s+id="price"[^>]*>/)[0], /among the levels/);
});

test('scientific price inputs produce the same levels as equivalent decimals', () => {
  for (const method of ['classic','fibonacci','woodie','camarilla']) {
    const c = boot(); c.method.value = method;
    [c.high.value,c.low.value,c.close.value] = ['0.00125','0.00105','0.00115'];
    calculate(c); const decimal = c.resultArea.innerHTML;
    assert.match(decimal,/0\.00115/);
    [c.high.value,c.low.value,c.close.value] = ['1.25e-3','105E-5','.115e-2'];
    calculate(c); assert.equal(c.resultArea.innerHTML, decimal, method);
  }
});

test('positive exponents retain the fractional digits remaining after scaling', () => {
  const c = boot();
  [c.high.value,c.low.value,c.close.value] = ['1.1011e2','1.0011E+2','1.0511e2'];
  calculate(c); assert.match(c.resultArea.innerHTML,/PP:\s*105\.11/);
  [c.high.value,c.low.value,c.close.value] = ['1.10001e2','1.00001E+2','1.05001e2'];
  calculate(c); assert.match(c.resultArea.innerHTML,/PP:\s*105\.001/);
});
