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
