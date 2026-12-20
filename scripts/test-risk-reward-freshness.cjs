'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'tools', 'risk-reward.html'), 'utf8');
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(match => match[1]);
const controller = scripts.find(code => code.includes('function calculate(){') && code.includes('const el = {'));
assert.ok(controller, 'tests must execute the production Risk/Reward controller');

function boot({ capture = async () => { throw new Error('not exercised'); } } = {}) {
  const nodes = new Map();
  const downloads = [];
  const document = {
    getElementById(id) {
      if (!nodes.has(id)) {
        nodes.set(id, {
          value: '',
          textContent: '',
          style: { display: '' },
          listeners: {},
          addEventListener(eventName, handler) {
            (this.listeners[eventName] ||= []).push(handler);
          },
          focus() { document.activeElement = this; },
          blur() { if (document.activeElement === this) document.activeElement = null; },
          closest() { return null; }
        });
      }
      return nodes.get(id);
    },
    createElement(tag) {
      assert.equal(tag, 'a');
      return { click() { downloads.push({ filename: this.download, href: this.href }); } };
    },
    activeElement: { blur() {} }
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/js/calculator-decimal-input.js'), 'utf8') + '\n' + controller, {
    document,
    window: {},
    navigator: {},
    setTimeout: () => 0,
    clearTimeout: () => {},
    html2canvas: capture
  }, { timeout: 1000 });
  function fire(id, eventName, event = {}) {
    const listeners = document.getElementById(id).listeners[eventName] || [];
    assert.ok(listeners.length, id + ' must listen for ' + eventName);
    return listeners.map(handler => handler({
      key: 'Enter',
      preventDefault() {},
      target: document.getElementById(id),
      ...event
    }));
  }
  const el = id => document.getElementById(id);
  function calculate(entry = '100', stop = '98', target = '106') {
    el('entry').value = entry;
    el('sl').value = stop;
    el('tp').value = target;
    fire('calcBtn', 'click');
  }
  return { document, el, fire, calculate, downloads };
}

test('initial result is empty and does not show stale share controls', () => {
  const { el } = boot();
  assert.equal(el('rrOut').textContent, '—');
  assert.equal(el('resultsBox').style.display, 'none');
});

test('valid long result preserves 3:1 and 25% break-even calculations', () => {
  const { el, calculate } = boot();
  calculate();
  assert.equal(el('rrOut').textContent, '3.00');
  assert.equal(el('riskOut').textContent, '2.0000');
  assert.equal(el('rewardOut').textContent, '6.0000');
  assert.equal(el('beOut').textContent, '25.0%');
  assert.match(el('noteOut').textContent, /Long/);
  assert.equal(el('resultsBox').style.display, 'flex');
});

test('valid short still produces the correct directional result', () => {
  const { el, calculate } = boot();
  calculate('100', '102', '94');
  assert.equal(el('rrOut').textContent, '3.00');
  assert.match(el('noteOut').textContent, /Short/);
});

for (const field of ['entry', 'sl', 'tp']) {
  for (const eventName of ['input', 'change']) {
    test('changing ' + field + ' via ' + eventName + ' immediately clears previously calculated values', () => {
      const { el, fire, calculate } = boot();
      calculate();
      el(field).value = String(Number(el(field).value) + 0.5);
      fire(field, eventName);
      assert.equal(el('resultsBox').style.display, 'none');
      assert.equal(el('rrOut').textContent, '—');
      assert.equal(el('riskOut').textContent, '—');
      assert.equal(el('rewardOut').textContent, '—');
      assert.equal(el('beOut').textContent, '—');
      assert.match(el('emptyHint').textContent, /Calculate again/);
      assert.match(el('resultStatus').textContent, /Calculate again/);
    });
  }
}

test('recalculation uses the updated price inputs and becomes visible again', () => {
  const { el, fire, calculate } = boot();
  calculate();
  el('tp').value = '108';
  fire('tp', 'input');
  fire('calcBtn', 'click');
  assert.equal(el('rrOut').textContent, '4.00');
  assert.equal(el('beOut').textContent, '20.0%');
  assert.equal(el('resultsBox').style.display, 'flex');
  assert.match(el('resultStatus').textContent, /calculated for the current inputs/);
});

test('invalid directional inputs cannot retain an earlier valid trade result', () => {
  const { el, fire, calculate } = boot();
  calculate();
  el('tp').value = '90';
  fire('tp', 'input');
  fire('calcBtn', 'click');
  assert.equal(el('resultsBox').style.display, 'none');
  assert.equal(el('rrOut').textContent, '—');
  assert.match(el('error').textContent, /opposite sides/);
});

test('editing a validation error clears it and permits recovery', () => {
  const { el, fire, calculate } = boot();
  calculate('100', '98', '90');
  assert.ok(el('error').textContent);
  el('tp').value = '106';
  fire('tp', 'input');
  assert.equal(el('error').textContent, '');
  fire('calcBtn', 'click');
  assert.equal(el('rrOut').textContent, '3.00');
});

test('Clear resets inputs and all risk/reward outputs', () => {
  const { el, fire, calculate } = boot();
  calculate();
  fire('clearBtn', 'click');
  assert.equal(el('entry').value, '');
  assert.equal(el('sl').value, '');
  assert.equal(el('tp').value, '');
  assert.equal(el('rrOut').textContent, '—');
  assert.equal(el('resultsBox').style.display, 'none');
});

test('result status and validation errors have assistive technology announcements', () => {
  assert.match(html, /id="resultStatus"[^>]*role="status"[^>]*aria-live="polite"[^>]*aria-atomic="true"/);
  assert.match(html, /id="error"[^>]*role="alert"/);
});

// [site-qa] run 85: precision, target ladder and optional win-rate expectancy.
test('five-decimal FX prices are shown without rounding to four decimals', () => {
  const { el, calculate } = boot();
  calculate('1.26750', '1.26497', '1.27509');
  assert.equal(el('riskOut').textContent, '0.00253');
  assert.equal(el('rewardOut').textContent, '0.00759');
  assert.equal(el('rrOut').textContent, '3.00');
});

test('1R/2R/3R targets follow the trade direction', () => {
  const long = boot();
  long.calculate('100', '98', '106');
  assert.deepEqual(['r1Out', 'r2Out', 'r3Out'].map(id => long.el(id).textContent), ['102.0000', '104.0000', '106.0000']);
  const short = boot();
  short.calculate('100', '102', '94');
  assert.deepEqual(['r1Out', 'r2Out', 'r3Out'].map(id => short.el(id).textContent), ['98.0000', '96.0000', '94.0000']);
});

test('expectancy uses the optional win rate and stays blank without it', () => {
  const { el, fire, calculate } = boot();
  calculate();
  assert.equal(el('expOut').textContent, '—');
  assert.match(el('expNote').textContent, /Add your win rate/);
  el('winRate').value = '40';
  fire('winRate', 'input');
  assert.equal(el('resultsBox').style.display, 'none');
  fire('calcBtn', 'click');
  assert.equal(el('expOut').textContent, '+0.60R'); // 0.4 * 3 - 0.6
  el('winRate').value = '20';
  fire('calcBtn', 'click');
  assert.equal(el('expOut').textContent, '−0.20R'); // 0.2 * 3 - 0.8
  assert.match(el('expNote').textContent, /more than 25\.0% wins/);
  el('winRate').value = '25';
  fire('calcBtn', 'click');
  assert.equal(el('expOut').textContent, '0.00R');
});

test('out-of-range win rate is rejected without showing a result', () => {
  const { el, fire, calculate } = boot();
  for (const bad of ['0', '100', '150', '-5', 'abc']) {
    el('winRate').value = bad;
    calculate();
    assert.equal(el('resultsBox').style.display, 'none', bad);
    assert.match(el('error').textContent, /Win rate/, bad);
  }
  el('winRate').value = '55%';
  fire('winRate', 'input');
  fire('calcBtn', 'click');
  assert.equal(el('expOut').textContent, '+1.20R'); // 0.55 * 3 - 0.45
});

test('Clear also empties the win rate', () => {
  const { el, fire, calculate } = boot();
  el('winRate').value = '40';
  calculate();
  fire('clearBtn', 'click');
  assert.equal(el('winRate').value, '');
  assert.equal(el('expOut').textContent, '—');
});

test('losing streak to plan for matches an exact run-length calculation over 100 trades', () => {
  const { el, fire, calculate } = boot();
  calculate();
  assert.equal(el('streakOut').textContent, '—');
  // Reference values from an independent Python run-length DP (confirmed by simulation: 40% wins -> P(>=7) 0.689, P(>=8) 0.49).
  for (const [win, k, pct] of [['40', 7, 69], ['50', 6, 55], ['20', 15, 51], ['60', 4, 80], ['90', 2, 60]]) {
    el('winRate').value = win;
    fire('calcBtn', 'click');
    assert.equal(el('streakOut').textContent, `${k} in a row`, win);
    assert.match(el('streakNote').textContent, new RegExp(`about a ${pct}% chance of at least ${k} losses in a row`), win);
    assert.match(el('streakNote').textContent, new RegExp(`−${k}R`), win);
  }
  el('winRate').value = '';
  fire('calcBtn', 'click');
  assert.equal(el('streakOut').textContent, '—');
  assert.equal(el('streakNote').textContent, '');
});

test('Enter retains focus and a later unchanged change event does not discard the result', () => {
  const { document, el, fire } = boot();
  el('entry').value = '100';
  el('sl').value = '98';
  el('tp').focus();
  el('tp').value = '106';
  fire('tp', 'input');
  fire('tp', 'keydown', { isComposing: true });
  assert.equal(el('rrOut').textContent, '—', 'do not calculate while selecting text with an IME');
  fire('tp', 'keydown');
  assert.equal(el('rrOut').textContent, '3.00');
  assert.equal(document.activeElement, el('tp'));
  fire('tp', 'change');
  assert.equal(el('rrOut').textContent, '3.00');
  el('tp').value = '108';
  fire('tp', 'change');
  assert.equal(el('rrOut').textContent, '—', 'a genuine edit still clears the result');
});

test('control clicks keep focus, while a tap on blank space can dismiss a text input', () => {
  const { document, el, fire, calculate } = boot();
  calculate();
  el('calcBtn').focus();
  fire('calcBtn', 'click');
  fire('tapDismiss', 'click', { target: el('calcBtn'), detail: 0 });
  assert.equal(document.activeElement, el('calcBtn'));
  fire('clearBtn', 'click');
  fire('tapDismiss', 'click', { target: { closest: () => el('clearBtn') }, detail: 1 });
  assert.equal(document.activeElement, el('entry'), 'Clear still returns focus to the first field');
  fire('tapDismiss', 'click', { detail: 1 });
  assert.equal(document.activeElement, null);
});


test('losing streak reports no qualifying run when even one loss is below 50%', () => {
  const { el, calculate } = boot();
  for (const [win, chance] of [['99.9', 'about 10%'], ['99.5', 'about 39%'], ['99.999', 'less than 1%'], ['99.31', 'less than 50%']]) {
    el('winRate').value = win;
    calculate();
    assert.equal(el('streakOut').textContent, 'No run reaches 50%', win);
    assert.ok(el('streakNote').textContent.includes(chance), win);
    assert.match(el('streakNote').textContent, /losses remain possible/);
  }
  el('winRate').value = '99.3';
  calculate();
  assert.equal(el('streakOut').textContent, '1 in a row');
  assert.match(el('streakNote').textContent, /at least 1 losses/);
});

test('PNG download uses the current result and preserves the failure message', async () => {
  const png = 'data:image/png;base64,AA';
  const valid = boot({ capture: async () => ({ toDataURL: type => {
    assert.equal(type, 'image/png');
    return png;
  } }) });
  valid.calculate();
  await Promise.all(valid.fire('downloadBtn', 'click'));
  assert.deepEqual(valid.downloads, [{ filename: 'fynx-risk-reward.png', href: png }]);
  const failed = boot({ capture: async () => { throw new Error('capture failed'); } });
  failed.calculate();
  await Promise.all(failed.fire('downloadBtn', 'click'));
  assert.equal(failed.downloads.length, 0);
  assert.equal(failed.el('toast').textContent, 'Download failed');
});

test('PNG download never starts without a valid displayed result', async () => {
  let captures = 0;
  const app = boot({ capture: async () => { captures++; return { toDataURL: () => 'data:image/png;base64,AA' }; } });
  await Promise.all(app.fire('downloadBtn', 'click'));
  app.calculate('100', '98', '90');
  await Promise.all(app.fire('downloadBtn', 'click'));
  assert.equal(captures, 0);
  assert.equal(app.downloads.length, 0);
});

for (const [name, change] of [
  ['price edit', app => { app.el('tp').value = '108'; app.fire('tp', 'input'); }],
  ['win-rate edit', app => { app.el('winRate').value = '40'; app.fire('winRate', 'change'); }],
  ['new result', app => app.calculate('100', '98', '108')],
  ['same-value recalculation', app => app.calculate()],
  ['Clear', app => app.fire('clearBtn', 'click')],
  ['invalid calculation', app => app.calculate('100', '98', '90')],
  ['programmatic input change', app => { app.el('tp').value = '108'; }]
]) {
  test('pending PNG capture is discarded after ' + name, async () => {
    let resolve;
    const app = boot({ capture: () => new Promise(done => { resolve = done; }) });
    app.calculate();
    const pending = Promise.all(app.fire('downloadBtn', 'click'));
    change(app);
    resolve({ toDataURL: () => 'data:image/png;base64,AA' });
    await pending;
    assert.equal(app.downloads.length, 0);
    assert.equal(app.el('toast').textContent, '');
  });
}

test('obsolete capture failure does not report a failure on the new result', async () => {
  let reject;
  const app = boot({ capture: () => new Promise((_, fail) => { reject = fail; }) });
  app.calculate();
  const pending = Promise.all(app.fire('downloadBtn', 'click'));
  app.calculate('100', '98', '108');
  reject(new Error('old capture failed'));
  await pending;
  assert.equal(app.downloads.length, 0);
  assert.equal(app.el('toast').textContent, '');
  assert.equal(app.el('rrOut').textContent, '4.00');
});

test('price differences below machine epsilon retain their ratio and do not display as zero', () => {
  for (const [stop, target] of [
    ['0.000000000000000011', '0.000000000000000023'],
    ['0.000000000000000023', '0.000000000000000011']
  ]) {
    const { el, calculate } = boot();
    calculate('0.000000000000000020', stop, target);
    const short = Number(stop) > Number(target);
    assert.equal(el('rrOut').textContent, short ? '3.00' : '0.33');
    assert.equal(el('beOut').textContent, short ? '25.0%' : '75.0%');
    assert.ok(Number(el('riskOut').textContent) > 0);
    assert.ok(Number(el('rewardOut').textContent) > 0);
    assert.ok(Number(el('entryOut').textContent) > 0);
  }
});
