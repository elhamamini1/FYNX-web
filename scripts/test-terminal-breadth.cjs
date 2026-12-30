'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {JSDOM} = require('jsdom');
const discovery = require('../assets/js/desk/discovery-core.js');
const source = fs.readFileSync(require.resolve('../assets/js/terminal/breadth.js'), 'utf8');
const start = Date.UTC(2025, 0, 1), day = 86400000;
const dates = Array.from({length: 250}, (_, i) => new Date(start + i * day).toISOString().slice(0, 10));
const values = n => dates.map(() => n);
const last = (n, x) => [...values(n).slice(1), x];
const snapshot = () => ({
  version: 1, generatedAt: dates.at(-1) + 'T22:00:00Z', dates,
  indices: {sp500: ['AAA','BBB','CCC','DDD','EEE','FFF'], ndx: ['AAA','CCC'], dow: ['BBB']},
  prices: {AAA: last(100, 120), BBB: last(100, 80), CCC: values(100), DDD: last(100, null),
    EEE: [...values(null).slice(0, 228), ...values(100).slice(0, 21), 110],
    FFF: [...values(100).slice(0, 240), null, ...values(100).slice(0, 8), 120]}});
const scan = {stocks: {fields: ['name', 'symbol', 'sector', 'country', 'marketCap'], rows: [
  ['Apple', 'AAA', 'Tech', 'US', 2e11], ['B', 'BBB', 'Retail', 'US', 1e9], ['C', 'CCC', 'Tech', 'France', 5e9], ['E', 'EEE', 'Tech', 'US', 1e10]
]}};

function harness(t, load = async () => snapshot(), scanner = scan) {
  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
  t.after(() => dom.window.close());
  const {window} = dom, {document} = window, host = document.body, nav = [], files = [];
  let page, view = {}, now = start + 251 * day;
  class Clock extends Date { static now() {return now;} }
  window.FynxDiscoveryCore = discovery;
  vm.runInNewContext(source, {window, document, Date: Clock}, {filename:'breadth.js'});
  const el = (tag, cls, text) => {
    const e = document.createElement(tag); e.className = cls || ''; e.textContent = text ?? ''; return e;
  };
  const btn = (text, cls, action, title) => {
    const b = el('button', cls, text);
    if (title) b.setAttribute('aria-label', title);
    b.addEventListener('click', action); return b;
  };
  const T = {PAGE_NAMES: [], el, btn, tone: () => 'tone', signed: (v, d, unit) => Number.isFinite(v) ? v.toFixed(d) + unit : '—',
    getJSON: load, loadScanner: async () => scanner, report: () => {}, exportSignalRows: (rows, cols) => files.push({rows, cols}),
    openPage: (name, arg) => nav.push({name, arg})};
  const PG = {pageState: () => view, setHead: () => {}, add: (name, label, fn) => { page = fn; },
    go: (name, key, arg) => btn(name, '', () => T.openPage(key, arg))};
  window.FynxTerminalPlugins[0](T, PG);
  const select = (i, value) => {
    const s = host.querySelectorAll('select')[i]; s.value = value;
    assert.equal(s.value, value); s.dispatchEvent(new window.Event('change'));
  };
  const stocks = () => [...host.querySelectorAll('.tsg-name')].map(n => n.textContent);
  const show = (arg, alive = () => true) => { host.replaceChildren(); view = {}; return page(host, arg, alive); };
  const click = text => [...host.querySelectorAll('button')].find(b => b.textContent === text).click();
  return {T, host, files, nav, select, stocks, show, click, elapse: time => {now += time;}};
}
test('same read for charts and signals, no date rollback, no bad prices, stale fallback and retry', async t => {
  let n = 0;
  const {T, elapse} = harness(t, async () => {
    const h = snapshot(); n++;
    h.prices.X = [1,2]; h.prices.Y = last(100, -20); h.prices['@BAD'] = last(100, 30);
    if (n === 2) h.dates = [...h.dates.slice(0,-1), '2025-01-01'];
    if (n === 3) h.generatedAt = dates.at(-1) + 'T20:00:00Z';
    return h;
  });
  const [a, b] = await Promise.all([T.loadDiscoveryHistory(), T.loadDiscoveryHistory()]);
  assert.equal(a,b); assert.equal(n,1); assert.equal(Object.keys(a.prices).length, 6);
  assert.equal(await T.loadDiscoveryHistory(),a);
  for (const ms of [601000,61000]) { elapse(ms); assert.equal((await T.loadDiscoveryHistory()).stale,true); }
  elapse(61000); assert.equal((await T.loadDiscoveryHistory()).stale,undefined); assert.equal(n,4);
});
test('insufficient dates are excluded, strict extremes, cross directions, trend and RSI are drillable', async t => {
  const {show, host, select, stocks, files, click} = harness(t);
  await show('sp500:high');
  assert.match(host.textContent,/5 of 6 priced/);
  assert.match(host.textContent,/2 matches · 4 of 5 with enough history/);
  assert.deepEqual(stocks(), ['AAA','EEE']);
  select(1,'below50'); assert.deepEqual(stocks(), ['BBB']);
  for (const [rule, result] of [['yearHigh',['AAA']], ['yearLow',['BBB']], ['gold',['AAA']], ['death',['BBB']],
    ['over',['AAA','EEE']], ['under',['BBB']], ['up50',['AAA']], ['dn200',['BBB']], ['jump',[]]]) {
    select(1,rule); assert.deepEqual(stocks(), result, rule);
  }
  select(1,'all'); select(2,'over'); click('Export matches CSV');
  assert.equal(files[0].rows.length,2); assert.equal(files[0].rows[0].last,120); assert.equal(files[0].rows[0].date,dates.at(-1));
  assert.equal(files[0].rows[0].rsi,100); assert.equal(files[0].rows[0].z,null);
  assert.equal(files[0].rows[1].ma50,null);
  select(1,'volatile'); assert.equal(files[0].rows[0].vol > 0,true);
});
test('group proportions count only measured stocks, drill-down restores rules, filtering leaves search local', async t => {
  const {show, host, select, stocks, click, nav} = harness(t);
  await show('sp500:high');
  select(3,'sector'); assert.deepEqual(stocks(), ['Tech']);
  assert.match(host.textContent,/66.7%/);
  click('Tech'); assert.equal(nav[0].name,'signals');
  await show(nav[0].arg); assert.deepEqual(stocks(),['AAA','EEE']);
  click('AAA'); assert.deepEqual(nav[1], {name:'des',arg:'AAA'});
  click('Tech ×');
  const input = host.querySelector('input');
  input.value = 'Apple'; input.dispatchEvent(new host.ownerDocument.defaultView.Event('input'));
  click('Tech'); assert.deepEqual(stocks(), ['AAA']); assert.equal(nav.length,2);
  click('Index charts'); assert.deepEqual(nav.at(-1), {name:'browse',arg:'sp500'});
});
test('compact bar uses selected universe, no extra scanner request and safe fallback without metadata', async t => {
  const {T, host, nav, show, stocks} = harness(t, async () => snapshot(), null);
  await T.mountSignals(host, () => true, {index:'ndx',compact:true});
  host.querySelector('[aria-label^="Above SMA 50"]').click();
  assert.deepEqual(nav[0],{name:'signals',arg:'ndx:above50'});
  await show(nav[0].arg); assert.deepEqual(stocks(), ['AAA']);
  assert.match(host.textContent,/classifications|group data unavailable/);
  await show('ndx', () => false); assert.equal(host.querySelector('.tsg-table'), null);
});
test('failure can recover immediately and unavailable history is never counted as zero', async t => {
  let fail = true;
  const {show, host} = harness(t, async () => { if (fail) throw Error('offline'); return snapshot(); });
  await show(); assert.match(host.textContent,/Retry signals/);
  fail = false; await show(); assert.match(host.textContent,/5 of 6 priced/);
  const broken = snapshot(); broken.prices = {AAA:last(100,null)};
  assert.equal(await harness(t, async () => broken).T.loadDiscoveryHistory(), null);
});
test('prior returns only for daily surprises, retests require an excursion and a prior extreme', async t => {
  const doc = snapshot();
  doc.prices.AAA = dates.map((d,i) => i === 249 ? 120 : 100 + i % 2);
  doc.prices.BBB = dates.map((d,i) => i === 249 ? 80 : 100 + i % 2);
  doc.prices.CCC = dates.map((d,i) => i === 225 ? 110 : i === 249 ? 109.5 : 100);
  doc.prices.EEE = dates.map((d,i) => i === 225 ? 90 : i === 249 ? 90.5 : 100);
  const {show, select, stocks} = harness(t, async () => doc);
  await show('jump'); assert.ok(stocks().includes('AAA'));
  select(1,'drop'); assert.ok(stocks().includes('BBB'));
  select(1,'resistance'); assert.deepEqual(stocks(), ['CCC']);
  select(1,'support'); assert.deepEqual(stocks(), ['EEE']);
});
test('classification failure cannot widen a group link to the entire index', async t => {
  const {show, stocks, host, click} = harness(t, async () => snapshot(), null);
  await show('sp500:high||sector|Tech');
  assert.deepEqual(stocks(), []);
  assert.match(host.textContent, /Group data is unavailable/);
  click('Tech ×'); assert.deepEqual(stocks(), ['AAA','EEE']);
});
test('flat decimal prices stay neutral across moving averages', async t => {
  const doc = snapshot();
  doc.prices.CCC = values(.1);
  const {show, stocks} = harness(t, async () => doc);
  await show('ndx:above200'); assert.deepEqual(stocks(), ['AAA']);
  await show('ndx:below200'); assert.deepEqual(stocks(), []);
});

const bars = (sym, latest, baseline = 100) => ({
  symbol: sym, range: '3mo', rows: dates.slice(-25).map((date,i) => ({date, volume: i === 24 ? latest : i < 4 ? 9999 : baseline}))
});
const settle = () => new Promise(resolve => setImmediate(resolve));
test('volume scan is explicit, 12 symbols at most with 3 lanes, ranks by prior mean, filters, opens the chart and expires', async t => {
  const doc = snapshot(), symbols = Array.from({length: 15}, (_,i) => 'V' + String(i).padStart(2, '0'));
  doc.indices.sp500 = symbols; doc.prices = Object.fromEntries(symbols.map(sym => [sym, last(100,105)]));
  const {T, host, select, click, show, nav, elapse} = harness(t, async () => doc);
  let active = 0, peak = 0;
  const requests = [];
  T.fnMarket = async ({op, symbol, range}) => {
    requests.push([op,symbol,range]); active++; peak = Math.max(active,peak);
    await settle(); active--;
    return bars(symbol, symbol === 'V10' ? 400 : symbol === 'V09' ? 200 : 100);
  };
  await show('high'); assert.equal(requests.length,0);
  click('Unusual volume · first 12');
  for (let n=0;n<6;n++) await settle();
  assert.equal(peak,3); assert.equal(requests.length,12);
  assert.ok(requests.every(([op,s,r]) => op === 'chart' && r === '3mo' && symbols.slice(0,12).includes(s)));
  const names = () => [...host.querySelectorAll('.tsg-volume-row .tsg-name')].map(b => b.textContent);
  assert.equal(names().length,12); assert.equal(names()[0], 'V10 ↗');
  assert.match(host.querySelector('.tsg-volume').textContent,/12\/12 checked · 12 shown · 2 at 2×/);
  assert.match(host.querySelector('.tsg-volume-row').textContent,/4.00×.*400 shares \/ 100 avg/);
  select(4,'2'); assert.deepEqual(names(), ['V10 ↗','V09 ↗']);
  select(5,'sym'); assert.deepEqual(names(), ['V09 ↗','V10 ↗']);
  click('V10 ↗'); assert.deepEqual(nav[0], {name:'chart',arg:'V10'});
  click('Close'); click('Unusual volume · first 12'); await settle();
  assert.equal(requests.length,12);
  elapse(181000); click('Unusual volume · first 12');
  for (let n=0;n<6;n++) await settle();
  assert.equal(requests.length,24);
});
test('missing, old, wrong-symbol, zero-baseline, and reversed daily bars are unavailable, zero today is valid', async t => {
  const {T, show, host, click} = harness(t);
  T.fnMarket = async ({symbol}) => {
    const d = bars(symbol, 0);
    if (symbol === 'AAA') d.rows.at(-3).volume = null;
    if (symbol === 'BBB') return bars('AAA',100);
    if (symbol === 'EEE') d.rows.reverse();
    if (symbol === 'FFF') return bars(symbol, 20, 0);
    return d;
  };
  await show('sp500:all'); click('Unusual volume · first 5'); await settle();
  assert.match(host.querySelector('.tsg-volume').textContent,/5\/5 checked · 1 shown · 0 at 2× or higher · 4 unavailable/);
  assert.match(host.querySelector('.tsg-volume-row').textContent,/CCC.*0.00×/);
  T.fnMarket = async ({symbol}) => {
    if (symbol === 'EEE') throw new Error('Provider outage');
    const d = bars(symbol,10); d.rows.pop(); return d;
  };
  await show('high'); click('Unusual volume · first 2'); await settle();
  assert.match(host.querySelector('.tsg-volume').textContent,/No comparable/);
});
test('filter changes and navigation stop the volume queue and suppress stale UI', async t => {
  const {T, show, host, select, click} = harness(t);
  const pending = [];
  T.fnMarket = ({symbol}) => new Promise(resolve => pending.push(() => resolve(bars(symbol,100))));
  await show('sp500:all'); click('Unusual volume · first 5'); await settle();
  assert.equal(pending.length,3);
  select(1, 'low'); for (const resolve of pending) resolve(); await settle();
  assert.equal(pending.length,3); assert.equal(host.querySelector('.tsg-volume-row'),null);
  let active = true;
  await show('sp500:all', () => active); click('Unusual volume · first 5'); await settle();
  active = false;
  const text = host.textContent; for (const resolve of pending.slice(3)) resolve(); await settle();
  assert.equal(host.textContent,text);
});
