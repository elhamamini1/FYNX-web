'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const C = require('../../assets/js/desk/offering-book-core.js');
const fragment = require('../../content/offering-book.cjs');
const raw = {offered: 10, existing: 90, fee: 5, fixed: '1.25', low: 9, high: 15, price: 10,
  book: 'A01, 7, 10\nB02\t6\t12.50\nC03 2 14.50\nD04, 5, 9'};

test('tracks exact demand and gross to net for both sides of each price threshold', () => {
  const book = C.parse(raw);
  assert.deepEqual(C.ladder(book).map(p => [p.price, p.demand]), [[900, 20], [1000, 15], [1250, 8], [1450, 2], [1500, 0]]);
  assert.deepEqual(C.scenario(book, 1000), {price: 1000, count: 3, demand: 15, sold: 10, coverage: 1.5, excess: 5, unsold: 0,
    gross: 10000, variable: 500, net: 9375, dilution: 10});
  const under = C.scenario(book, 1250);
  assert.equal(under.sold, 8);
  assert.equal(under.unsold, 2);
  assert.equal(under.dilution, 8 / 98 * 100);
  assert.equal(C.scenario(book, 1500).net, -125);
  assert.deepEqual(C.allocate(book, 1500).map(o => o.allocated), [0, 0, 0, 0]);
  assert.deepEqual(C.allocate(book, 1250).map(o => o.allocated), [0, 6, 2, 0]);
  assert.throws(() => C.scenario(book, 899), /range/);
});

test('largest-remainder pro rata caps every order and uses row order to resolve ties', () => {
  assert.deepEqual(C.allocate(C.parse(raw), 1000).map(o => o.allocated), [5, 4, 1, 0]);
  const ties = C.parse({...raw, offered: 2, book: 'Z9 4 10\nA1 4 10\nX6 4 10'});
  assert.deepEqual(C.allocate(ties, 1000).map(o => o.allocated), [1, 1, 0]);
  const huge = C.parse({...raw, offered: 999999999, book: 'A1 1000000000 15\nB2 999999998 15\nC3 999999999 15'});
  assert.deepEqual(C.allocate(huge, 1000).map(o => o.allocated), [333333333, 333333333, 333333333]);
  const rounded = C.parse({...raw, offered: 1, low: '.01', price: '.10'});
  assert.equal(C.scenario(rounded, 10).variable, 1);
});

test('all eligible shares reconcile across large quantities, limits and partial demand', () => {
  const book = C.parse({...raw, low: 1, high: 300, offered: 1000000000,
    book: Array.from({length: 300}, (_, i) => 'A' + i + ' ' + (i + 1) * 100000 + ' ' + (i + 1)).join('\n')});
  for (const s of C.ladder(book)) {
    const rows = C.allocate(book, s.price);
    assert.equal(rows.reduce((total, o) => total + o.allocated, 0), s.sold);
    assert.ok(rows.every(o => Number.isInteger(o.allocated) && o.allocated >= 0 && o.allocated <= o.shares && (o.eligible || !o.allocated)));
  }
});

test('rejects duplicate identifiers, invalid limits, malformed IDs, missing charges and unsafe quantities', () => {
  for (const patch of [{book: ''}, {book: 'A01 1 10\na01 2 10'}, {book: '=SUM 100 10'}, {book: 'someone@example.com 5 10'},
    {book: 'A1 2 10.001'}, {book: 'A1 2.5 10'}, {book: 'A2 1000000001 12'}, {book: 'A2 500 0'},
    {fixed: ''}, {offered: -1}, {existing: 0}, {fee: '100.01'}, {low: 16}, {price: 21}, {high: '1e3'}]) {
    assert.throws(() => C.parse({...raw, ...patch}), Error);
  }
});

test('browser exercise runs locally, changes price, exports the selected scenario, invalidates stale results and clears', t => {
  const {window} = new JSDOM('<main>' + fragment + '</main>', {url: 'https://fynxnews.com/research/offering-book', runScripts: 'outside-only'});
  t.after(() => window.close());
  const run = file => window.eval(fs.readFileSync(require.resolve('../../assets/js/desk/' + file + '.js'), 'utf8'));
  window.HTMLElement.prototype.scrollIntoView = () => {};
  const events = [], downloads = [];
  window.fetch = url => events.push(url);
  run('common');
  window.FynxDesk.download = (file, text) => downloads.push(text);
  run('offering-book-core');
  run('offering-book');
  const $ = selector => window.document.querySelector(selector);
  $('#ob-run').click();
  assert.match($('#ob-status').textContent, /Shares offered/);
  $('#ob-example').click();
  assert.match($('#ob-status').textContent, /Oversubscribed/);
  assert.match($('.md-stats').textContent, /112,700.00/);
  assert.match($('.ob-reliance').textContent, /44.44%.*0.75×.*2,500/);
  $('.ob-prices tbody tr:last-child button').click();
  assert.match($('#ob-status').textContent, /Undersubscribed/);
  assert.equal($('#ob-price').value, '14.00');
  $('#ob-export').click();
  assert.match(downloads[0], /A01,14.00,6000,Yes,6000,100,84000.00/);
  $('#ob-book').value = 'A1, 100, 14\na1, 200, 15';
  $('#ob-book').dispatchEvent(new window.Event('input'));
  assert.equal($('#ob-export').disabled, true);
  assert.equal($('#ob-output').textContent, '');
  $('#ob-run').click();
  assert.match($('#ob-status').textContent, /Line 2 repeats/);
  $('#ob-reset').click();
  assert.equal($('#ob-book').value, '');
  assert.equal($('#ob-offered').value, '');
  assert.equal($('#ob-example').disabled, false);
  assert.equal(window.localStorage.length, 0);
  assert.deepEqual(events, []);
});
