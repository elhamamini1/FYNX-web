'use strict';
// Chart of the Week (assets/js/company-pages.js): real series only, readable values, keyboard use and a clear failure.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const {JSDOM} = require('jsdom');
const root = path.join(__dirname, '..'), code = fs.readFileSync(path.join(root, 'assets/js/company-pages.js'), 'utf8');
const {SERIES} = require('./refresh-finance-data.cjs');
const charts = [...code.split('const CHARTS = [')[1].split('\n  ];')[0].matchAll(/\['([A-Z0-9]+)', '([^']+)', '([^']+)', '([^']+)', '([^']+)'\]/g)].map(m => m.slice(1));
const month = i => new Date(Date.UTC(2010, i, 1)).toISOString().slice(0, 10);
async function open(body, search = '') {
  const {window: w} = new JSDOM('<body><main data-company-page="chart-of-the-week"><nav class="md-nav"></nav><section id="cp-chart"></section><nav id="cp-chart-list"></nav></main>', {url: 'https://fynxnews.com/chart-of-the-week' + search, runScripts: 'outside-only'});
  w.fetch = async () => ({ok: !!body, status: 500, json: async () => body}); w.AbortSignal.timeout ??= () => undefined;
  w.ResizeObserver = class { observe() {} }; w.matchMedia = () => ({matches: true}); w.HTMLElement.prototype.scrollIntoView = () => {};
  Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', {get: () => 360});
  w.eval(code); await new Promise(r => setTimeout(r, 40)); return w;
}
const series = Object.fromEntries(charts.map(([id], n) => { const [name, unit, every, publisher] = SERIES[id] || []; return [id, {name, unit, every, publisher, url: 'https://fred.stlouisfed.org/series/' + id, retrieved: '2026-12-25T16:45:07Z', points: Array.from({length: 200}, (_, i) => [month(i), 100 + n + Math.sin(i / 9) * 20])}]; }));

test('Every chart uses a collected series and leads to a page that exists', () => {
  assert.ok(charts.length >= 20); assert.equal(new Set(charts.map(c => c[0])).size, charts.length);
  const menu = new Set(require('../assets/js/public-sections.js').groups.flatMap(g => g.entries.map(e => e.path)));
  for (const [id, title, note, href] of charts) { assert.ok(SERIES[id], id); assert.ok(title.endsWith('?') && note.length > 40, id); assert.ok(menu.has(href) || fs.existsSync(path.join(root, href + '.html')), href); }
});
test('Each chart draws a line, says the latest value and lists the numbers', async () => {
  for (const [id, title] of charts) {
    const w = await open({series}, '?chart=' + id), d = w.document, host = d.getElementById('cp-chart');
    assert.equal(host.querySelector('h2').textContent, title);
    assert.match(host.querySelector('.line').getAttribute('d'), /^M[\d.]+ [\d.]+(?:L[\d.]+ [\d.]+){50,}$/, id);
    assert.ok(host.querySelector('.cp-chart-now strong').textContent.length > 1);
    assert.equal(host.querySelectorAll('tbody tr').length, 17);
    assert.doesNotMatch(host.textContent, /NaN|undefined|Invalid|Infinity/, id);
    assert.equal(d.querySelectorAll('#cp-chart-list a').length, charts.length);
    assert.equal(d.querySelectorAll('#cp-chart-list a[aria-current]').length, 1);
    w.close();
  }
});
test('Values can be read with the keyboard, and the period can be changed', async () => {
  const w = await open({series}, '?chart=UNRATE'), d = w.document, count = () => d.querySelector('.line').getAttribute('d').split('L').length, before = count();
  d.querySelector('#cp-chart svg').dispatchEvent(new w.KeyboardEvent('keydown', {key: 'ArrowLeft'}));
  assert.equal(d.querySelector('.cp-chart-tip').hidden, false); assert.match(d.querySelector('.cp-chart-tip').textContent, /%July 2026/);
  [...d.querySelectorAll('.cp-chart-range button')].at(-1).click(); assert.ok(count() > before); assert.equal(count(), 200); w.close();
});
test('Large and small units read naturally, and missing data is said plainly', async () => {
  const one = (id, last) => ({series: {[id]: {...series[id], points: Array.from({length: 30}, (_, i) => [month(i), i === 29 ? last : last * .9])}}});
  for (const [id, last, text] of [['WALCL', 6749679, '$6.75 trillion'], ['JTSJOL', 7739, '7.74 million'], ['GASREGW', 3.324, '$3.32 a gallon'], ['UNRATE', 4, '4.0%'], ['DEXJPUS', 161.67, '161.67'], ['BABATOTALSAUS', 513508, '513,508'], ['A091RC1Q027SBEA', 1328.827, '$1.33 trillion']]) {
    const w = await open(one(id, last)); assert.equal(w.document.querySelector('.cp-chart-now strong').textContent, text, id); w.close();
  }
  const w = await open(null); assert.match(w.document.getElementById('cp-chart').textContent, /could not be loaded/); w.close();
});

test('a failed chart request can recover without a page reload', async () => {
  const w = await open(null);
  try {
    const host = w.document.getElementById('cp-chart');
    w.fetch = async () => ({ok:true, json:async () => ({series})});
    host.querySelector('button').click();
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(host.querySelector('svg'));
    assert.equal(w.document.querySelectorAll('#cp-chart-list [aria-current="true"]').length, 1);
  } finally { w.close(); }
});
