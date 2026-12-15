'use strict';
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const vm = require('node:vm');

const html = readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const formMarkup = html.match(/<form class="fw-calc" id="fwCalc"[\s\S]*?<\/form>/)[0];
const script = html.match(/\/\* Landing position-size calculator:[\s\S]*?<\/script>/)[0].replace(/<\/script>$/, '');

function setup() {
  const fields = {};
  for (const m of formMarkup.matchAll(/<input\b[^>]*value="([^"]*)"[^>]*data-calc="([^"]*)"[^>]*>/g)) {
    fields[m[2]] = { value: m[1], defaultValue: m[1] };
  }
  const pair = formMarkup.match(/<select data-calc="pair"><option>([^<]+)<\/option>/)[1];
  fields.pair = { value: pair, defaultValue: pair };
  const outputs = Object.fromEntries(['lots','units','risk','loss','pip'].map(key => [key, { textContent: '' }]));
  const listeners = {};
  let resets = 0;
  const button = { disabled: true, addEventListener(event, callback) { listeners[event] = callback; } };
  const form = {
    querySelector(selector) {
      if (selector === '#fwCalcReset') return /id="fwCalcReset"/.test(formMarkup) ? button : null;
      const match = selector.match(/^\[data-(calc|out)="([^"]+)"\]$/);
      return (match[1] === 'calc' ? fields : outputs)[match[2]];
    },
    addEventListener(event, callback) { listeners[event] = callback; },
    reset() { resets++; for (const field of Object.values(fields)) field.value = field.defaultValue; }
  };
  vm.runInNewContext(script, { document: { getElementById: id => id === 'fwCalc' ? form : null } });
  return { fields, outputs, button, listeners, resetCount: () => resets };
}

test('restore example is a non-submitting button and full calculator link remains', () => {
  assert.match(formMarkup, /<button[^>]*id="fwCalcReset"[^>]*type="button"[^>]*disabled[^>]*>Restore example<\/button>/);
  assert.match(formMarkup, /href="tools\/position-size">Open the full calculator/);
});

test('restore resets all four inputs and immediately refreshes the five output fields', () => {
  const { fields, outputs, button, listeners, resetCount } = setup();
  assert.equal(button.disabled, false);
  const initial = Object.fromEntries(Object.entries(outputs).map(([key, field]) => [key, field.textContent]));
  assert.equal(initial.lots, '0.40 lots');
  assert.equal(initial.risk, '$100.00');
  fields.balance.value = '2500';
  fields.risk.value = '2';
  fields.stop.value = '50';
  fields.pair.value = 'GBP/USD';
  listeners.input();
  assert.equal(outputs.lots.textContent, '0.10 lots');
  assert.equal(outputs.risk.textContent, '$50.00');
  listeners.click();
  assert.equal(resetCount(), 1);
  assert.deepEqual(Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, field.value])), {
    balance: '10000', risk: '1', stop: '25', pair: 'EUR/USD'
  });
  assert.deepEqual(Object.fromEntries(Object.entries(outputs).map(([key, field]) => [key, field.textContent])), initial);
});

test('restore works after incomplete input, can be repeated, and live updates continue', () => {
  const { fields, outputs, listeners, resetCount } = setup();
  fields.stop.value = '';
  listeners.input();
  assert.equal(outputs.lots.textContent, '0.00 lots');
  listeners.click();
  assert.equal(outputs.lots.textContent, '0.40 lots');
  listeners.click();
  assert.equal(resetCount(), 2);
  fields.stop.value = '10';
  listeners.input();
  assert.equal(outputs.lots.textContent, '1.00 lots');
});
