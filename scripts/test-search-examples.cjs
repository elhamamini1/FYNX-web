'use strict';
// The worked examples on the crypto, position-size and journal pages are static HTML, so searchers and crawlers
// can read them without JavaScript. These tests put the printed numbers through the page's own calculator code.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const inlineScript = (html, marker) => [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]).find(s => s.includes(marker));
const cells = table => [...table.querySelectorAll('tbody tr')].map(row => [...row.cells].map(cell => cell.textContent.trim()));
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

test('crypto fee table and its button match the crypto calculator', () => {
  const html = read('tools/crypto.html');
  const dom = new JSDOM(html, {url:'https://www.fynxfinanceworld.com/tools/crypto', runScripts:'outside-only'});
  const doc = dom.window.document;
  dom.window.Element.prototype.scrollIntoView = () => {};
  dom.window.eval(inlineScript(html, 'function calculateCryptoTrade()'));
  const stat = label => [...doc.querySelectorAll('.stat-card')].find(card => card.querySelector('.stat-label').textContent === label).querySelector('.stat-value').textContent;

  // Anything a visitor typed earlier must not leak into the example.
  for (const [id, value] of [['stopPrice','1'],['targetProfit','9'],['tradeType','short']]) doc.getElementById(id).value = value;
  doc.getElementById('loadFeeExample').click();
  assert.match(doc.querySelector('.big-result').textContent, /Net Profit: \$93\.90/);
  assert.equal(doc.getElementById('stopPrice').value, '');

  const rows = cells(doc.getElementById('feeExampleTable'));
  assert.equal(rows.length, 6);
  for (const [fee, buy, sell, net, breakEven] of rows) {
    doc.getElementById('feePercent').value = fee.replace('%', '');
    doc.getElementById('calculateBtn').click();
    assert.equal(stat('Entry Fee'), buy, fee);
    assert.equal(stat('Exit Fee'), sell, fee);
    assert.equal(stat('Break-even Price'), breakEven, fee);
    const heading = doc.querySelector('.big-result').textContent;
    assert.equal(heading, net.startsWith('−') ? 'Net Loss: ' + net.slice(1) : 'Net Profit: ' + net, fee);
  }
  dom.window.close();
});

function positionPage({rate = 1.1, search = ''} = {}) {
  const html = read('tools/position-size.html');
  const dom = new JSDOM(html, {url:'https://www.fynxfinanceworld.com/tools/position-size' + search, runScripts:'outside-only'});
  const {window} = dom;
  window.Element.prototype.scrollIntoView = () => {};
  window.AbortSignal.timeout ||= () => undefined;
  window.setInterval = () => 0;
  window.fetch = async () => {
    if (rate === null) throw new Error('offline');
    return {ok:true, json:async () => ({date:new Date().toISOString().slice(0, 10), rates:{USD:rate, CAD:rate, JPY:rate}})};
  };
  window.eval(read('assets/vendor/decimal.js'));
  window.eval(read('assets/js/calculator-decimal-input.js'));
  // Account presets load through a dynamic import that jsdom cannot run and these cases do not use.
  window.eval(inlineScript(html, 'function positionSizeLots(').replace(/import\('\/assets\/js\/account-sync\.js[^\n]*/, ''));
  return {dom, window, doc:window.document, text:id => window.document.getElementById(id).textContent.trim()};
}
const settle = async () => { for (let i = 0; i < 12; i++) await tick(); };

test('position size opens on EUR/USD with a finished result', async () => {
  const {dom, doc, text} = positionPage();
  await settle();
  assert.equal(doc.getElementById('pair').value, 'EUR/USD');
  // $1,000 x 1% = $10. $10 / (25 pips x $10) = 0.04 lots.
  assert.equal(text('lotsOut'), '0.04');
  assert.equal(text('unitsOut'), '4,000');
  assert.equal(doc.getElementById('stopsBox').hidden, false);
  dom.window.close();
});

test('the starting result never overrides an edit, and a failed rate asks for a manual price', async () => {
  const edited = positionPage();
  const stop = edited.doc.getElementById('stopPips');
  stop.value = '5'; stop.dispatchEvent(new edited.window.Event('input', {bubbles:true}));
  await settle();
  assert.equal(edited.text('lotsOut'), '—', 'an edited form waits for Calculate');
  edited.dom.window.close();
  const offline = positionPage({rate:null});
  await settle();
  assert.equal(offline.text('lotsOut'), '—');
  assert.match(offline.text('message'), /Enter a current manual price/);
  offline.dom.window.close();
});

test('a shared scenario still opens with its own inputs', async () => {
  const {dom, doc, text, window} = positionPage({search:'?pair=EUR%2FUSD&mode=pct&balance=5000&riskPercent=2&stopPips=40&utm_source=x'});
  await settle();
  assert.equal(doc.getElementById('balance').value, '5000');
  assert.equal(text('lotsOut'), '0.25'); // $100 / (40 x $10)
  assert.equal(window.location.search, '?utm_source=x', 'private inputs leave the address; attribution stays');
  dom.window.close();
});

test('stop-distance table and its button match the position-size calculator', async () => {
  const {dom, doc, text} = positionPage();
  await settle();
  doc.getElementById('loadStopExample').click();
  await settle();
  assert.equal(doc.getElementById('balance').value, '10000');
  assert.equal(text('lotsOut'), '0.33');
  assert.equal(text('unitsOut'), '33,000');
  const live = Object.fromEntries(cells(doc.getElementById('stopsBox').querySelector('table')).map(([stop, lots, loss]) => [stop.replace(/\D/g, ''), [lots, loss]]));
  const rows = cells(doc.getElementById('stopExampleTable'));
  assert.equal(rows.length, 6);
  for (const [stop, lots, units, loss] of rows) {
    assert.deepEqual(live[stop.replace(/\D/g, '')], [lots, loss], stop);
    assert.equal(Number(units.replace(/,/g, '')), Math.round(Number(lots) * 100000), stop);
  }
  dom.window.close();
});

test('journal sample is readable without JavaScript and agrees with the live Journal form', () => {
  const html = read('tools/trading-journal.html');
  const dom = new JSDOM(html, {url:'https://www.fynxfinanceworld.com/tools/trading-journal', runScripts:'outside-only'});
  const {window} = dom, doc = window.document, output = doc.getElementById('journal-sample-result');
  const printed = output.textContent;
  let requests = 0, writes = 0;
  window.fetch = () => { requests++; };
  window.Storage.prototype.setItem = () => { writes++; };
  window.eval(read('assets/js/journal-sample.js'));
  assert.equal(output.textContent, printed, 'script and static text agree');

  // Reuse the ratio code from the real entry form.
  const journal = read('journal.html');
  const start = journal.indexOf('    const fEntry = document.getElementById("fEntry");'), end = journal.indexOf('[fEntry,fSL,fTP].forEach', start);
  assert(start > 0 && end > start);
  const form = new JSDOM('<input id="fEntry"><input id="fSL"><input id="fTP"><span id="qRisk"></span><span id="qReward"></span><span id="qRR"></span>', {runScripts:'outside-only'});
  const field = name => doc.getElementById('sample-' + name).value;
  for (const [id, name] of [['fEntry','entry'],['fSL','stop'],['fTP','target']]) form.window.document.getElementById(id).value = field(name);
  form.window.eval(journal.slice(start, end) + '\ncalcStats();');
  const ratio = form.window.document.getElementById('qRR').textContent.replace('R:R ', '');
  assert.match(printed, new RegExp('aimed for ' + ratio.replace('.', '\\.') + ' times the risk'));

  const set = (name, value) => { const input = doc.getElementById('sample-' + name); input.value = value; input.dispatchEvent(new window.Event('input', {bubbles:true})); return output.textContent; };
  assert.match(set('result', '-25'), /−\$25\.00, which is a loss of 0\.50 times/);
  assert.match(set('planned', ''), /You recorded −\$25\.00\.$/);
  assert.match(set('result', ''), /Enter the realized result/);
  assert.match(set('stop', '1.09'), /For a short trade, the target goes below the entry/);
  assert.match(set('stop', '1.08'), /stop must differ/);
  assert.match(set('entry', ''), /above 0/);
  assert.equal(requests + writes, 0, 'sample numbers stay in the page');
  dom.window.close(); form.window.close();
});

test('journal summary uses the dashboard formulas on the printed trades', () => {
  const doc = new JSDOM(read('tools/trading-journal.html')).window.document;
  const trades = cells(doc.getElementById('journalSampleTrades')).map(row => ({session:row[2], pl:Number(row[3].replace('−', '-').replace(/[+$,]/g, ''))}));
  const sum = list => list.reduce((total, trade) => total + trade.pl, 0), wins = trades.filter(t => t.pl > 0), losses = trades.filter(t => t.pl <= 0);
  const money = value => (value < 0 ? '−' : '+') + '$' + Math.abs(value).toFixed(2), text = doc.getElementById('journalSampleSummary').textContent;
  for (const expected of [trades.length + ' trades', (wins.length / trades.length * 100).toFixed(1) + '% win rate', money(sum(trades)) + ' total P/L',
    'profit factor of ' + (sum(wins) / -sum(losses)).toFixed(2), 'average trade of ' + money(sum(trades) / trades.length),
    'London made ' + money(sum(trades.filter(t => t.session === 'London'))), 'New York ' + money(sum(trades.filter(t => t.session === 'New York')))]) assert(text.includes(expected), expected);
  assert.match(read('journal.html'), /grossWin\/grossLoss/);
});

test('the three pages open with distinct, specific search titles', () => {
  const {products} = require('../content/product-seo.cjs');
  const title = file => products.find(p => p.file === file).title;
  assert.equal(title('tools/crypto.html'), 'Crypto Profit Calculator with Fees | FYNX');
  assert.equal(title('tools/position-size.html'), 'Forex Lot Size Calculator: Position Size by Stop Loss | FYNX');
  assert.equal(title('tools/trading-journal.html'), 'Free Trading Journal: Try a Sample Entry First | FYNX');
  for (const p of products) assert(p.description.length <= 170 || !['tools/crypto.html','tools/position-size.html','tools/trading-journal.html'].includes(p.file), p.file);
});
