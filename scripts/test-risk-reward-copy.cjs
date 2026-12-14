'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const htmlPath = process.env.RISK_REWARD_HTML || path.join(__dirname, '../tools/risk-reward.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const controller = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)]
  .map(match => match[1]).find(code => code.includes('function copyResult(') && code.includes('const el = {'));
assert.ok(controller);

function boot({ writeText, fallback, share, moveFocus = false } = {}) {
  let attempted, temporary;
  const nodes = new Map();
  const doc = {
    getElementById(id) {
      if (!nodes.has(id)) nodes.set(id, {
        id, value: '', textContent: '', style: {}, listeners: {},
        addEventListener(event, run) { this.listeners[event] = run; },
        focus() { doc.activeElement = this; },
      });
      return nodes.get(id);
    },
    createElement(tag) {
      assert.equal(tag, 'textarea');
      return temporary = {
        style: {},
        focus() { doc.activeElement = this; },
        select() {},
        remove() { this.removed = true; if (doc.activeElement === this) doc.activeElement = null; }
      };
    },
    body: {
      appendChild() {},
      removeChild(node) { node.remove(); }
    },
    execCommand(action) {
      assert.equal(action, 'copy');
      attempted = temporary.value;
      if (moveFocus) doc.getElementById('entry').focus();
      return fallback();
    }
  };
  const decimal = fs.readFileSync(path.join(__dirname, '../assets/js/calculator-decimal-input.js'), 'utf8');
  vm.runInNewContext(decimal + '\n' + controller, {
    document: doc, window: {}, navigator: { clipboard: writeText && { writeText }, share },
    setTimeout: () => 0, clearTimeout() {}
  }, { timeout: 1000 });
  const el = id => doc.getElementById(id);
  function calculate() {
    el('entry').value = '100';
    el('sl').value = '98';
    el('tp').value = '106';
    el('calcBtn').listeners.click();
  }
  async function activate(id) {
    el(id).focus();
    await el(id).listeners.click();
  }
  calculate();
  return { doc, el, calculate, activate, get attempted() { return attempted; }, get temporary() { return temporary; } };
}

test('copy result has its own persistent, initially empty live status', () => {
  assert.match(html, /<p[^>]+id="copyFeedback"[^>]+role="status"[^>]*><\/p>/);
});
test('successful Clipboard API reports copy without calling fallback or shifting focus', async () => {
  let copied;
  const a = boot({ writeText: async text => { copied = text; } });
  await a.activate('copyBtn');
  assert.match(copied, /3\.00/);
  assert.equal(a.temporary, undefined);
  assert.equal(a.el('copyFeedback').textContent, 'Result copied.');
  assert.equal(a.doc.activeElement.id, 'copyBtn');
});
for (const [label, fallback, expected] of [
  ['true', () => true, 'Result copied.'],
  ['false', () => false, 'Couldn’t copy the result.'],
  ['exception', () => { throw Error('copy denied'); }, 'Couldn’t copy the result.']
]) {
  test('clipboard fallback ' + label + ' cleans up and reports the real result', async () => {
    const a = boot({ writeText: async () => { throw Error('not permitted'); }, fallback });
    await a.activate('copyBtn');
    assert.match(a.attempted, /3\.00/);
    assert.equal(a.temporary.removed, true);
    assert.equal(a.doc.activeElement.id, 'copyBtn');
    assert.equal(a.el('copyFeedback').textContent, expected);
  });
}
test('share fallback only says copied on confirmed success', async () => {
  for (const copied of [true, false]) {
    const a = boot({ fallback: () => copied });
    await a.activate('shareBtn');
    assert.equal(a.el('copyFeedback').textContent, copied
      ? 'Sharing isn’t available. Result copied instead.'
      : 'Sharing isn’t available, and the result couldn’t be copied.');
    assert.equal(a.doc.activeElement.id, 'shareBtn');
  }
});
test('fallback does not reclaim focus if it moved to another input', async () => {
  const a = boot({ fallback: () => true, moveFocus: true });
  await a.activate('copyBtn');
  assert.equal(a.doc.activeElement.id, 'entry');
});
test('old copy completion does not announce against a newly calculated setup', async () => {
  let finish;
  const a = boot({ writeText: () => new Promise(resolve => { finish = resolve; }) });
  const operation = a.activate('copyBtn');
  a.calculate();
  finish();
  await operation;
  assert.equal(a.el('copyFeedback').textContent, '');
});

test('copied long results carry detected direction and the calculation basis', async () => {
  let copied;
  const a = boot({ writeText: async text => { copied = text; } });
  await a.activate('copyBtn');
  assert.match(copied, /Detected: Long \(SL < Entry < TP\)\./);
  assert.match(copied, /Basis: Excludes additional trading costs; assumes exact stop and target fills\./);
  assert.match(copied, /R:R = 3\.00\n/);
});
test('native share and clipboard fallback carry the current short setup context', async () => {
  let shared;
  const a = boot({ share: async payload => { shared = payload.text; } });
  const b = boot({ fallback: () => true });
  for (const fixture of [a, b]) {
    fixture.el('sl').value = '102';
    fixture.el('tp').value = '94';
    fixture.el('calcBtn').listeners.click();
    await fixture.activate('shareBtn');
  }
  for (const payload of [shared, b.attempted]) {
    assert.match(payload, /Detected: Short \(TP < Entry < SL\)\./);
    assert.match(payload, /Basis: Excludes additional trading costs; assumes exact stop and target fills\./);
    assert.match(payload, /R:R = 3\.00\n/);
  }
});
