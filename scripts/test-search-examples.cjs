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

test('US holiday tables match the holiday dataset and the overnight desk calendar', () => {
  const html = read('tools/market-holidays.html'), doc = new JSDOM(html).window.document;
  const context = require('node:vm').createContext({window:{}});
  const run = code => require('node:vm').runInContext(code, context);
  run(read('assets/js/exchange-holidays.js'));
  run(html.slice(html.indexOf('    const MS_DAY'), html.indexOf('    /* ------------------------------ UI helpers')));
  const sessions = require('../assets/js/desk/sessions-core.js');
  const iso = d => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  for (const [id, status, reviewed] of [['usHolidayTable','closed',sessions.CLOSED], ['usEarlyCloseTable','early',sessions.EARLY]]) {
    const rows = cells(doc.getElementById(id));
    [2026, 2027, 2028].forEach((year, i) => {
      const printed = rows.map(row => row[i + 1]).filter(text => text !== '—').map(text => {
        const date = new Date(text.replace(/^\w+, /, '') + ', ' + year);
        assert.equal(new Intl.DateTimeFormat('en-US', {weekday:'short', month:'short', day:'numeric'}).format(date), text, 'weekday matches the date');
        return iso(date);
      }).sort();
      assert.deepEqual(printed, Array.from(context.buildUSHolidays(year)).filter(h => h.status === status).map(h => iso(h.date)).sort(), `${year} ${status}`);
      for (const date of printed.filter(date => date >= '2026-11-26')) assert(reviewed.includes(date), date);
    });
  }
  // The live sentence uses New York's date, whatever the reader's clock says.
  run(html.slice(html.indexOf('    function describeUSMarketDay'), html.indexOf('    function renderUSMarketToday')));
  const say = time => context.describeUSMarketDay(new Date(time));
  assert.match(say('2026-12-24T20:00:00Z'), /Thursday, December 24, the NYSE and Nasdaq are scheduled to close early.*Next full closure: Friday, December 25 \(Christmas Day\)/);
  assert.match(say('2026-12-25T03:00:00Z'), /Today, Thursday, December 24/);
  assert.match(say('2026-12-25T18:00:00Z'), /are closed for Christmas Day.*Next full closure: Friday, January 1/);
  assert.match(say('2026-12-26T18:00:00Z'), /closed for the weekend/);
  assert.match(say('2026-12-28T18:00:00Z'), /scheduled for regular hours/);
  assert.match(say('2028-11-24T18:00:00Z'), /the NYSE is scheduled to close early/);
  assert.equal(say('2029-01-02T18:00:00Z'), '', 'no claim outside the published calendar');
});

test('market hours tables match the page sessions and the overnight desk', () => {
  const html = read('tools/market-hours.html'), doc = new JSDOM(html).window.document;
  const minutes = text => { const [, h, m, half] = text.match(/^(\d+):(\d\d) ([ap])\.m\.$/); return h % 12 * 60 + Number(m) + (half === 'p' ? 720 : 0); };
  const session = id => { const block = html.slice(html.indexOf(`id:"${id}"`)); return ['open', 'close'].map(key => { const [, h, m] = block.match(new RegExp(key + ':\\{h:(\\d+), m:(\\d+)\\}')); return h * 60 + Number(m); }); };
  const zones = cells(doc.getElementById('usZoneHours'));
  zones.forEach(([zone, open, close], hoursBehind) => assert.deepEqual([minutes(open), minutes(close)].map(m => m + hoursBehind * 60), session('nyse'), zone));
  const world = cells(doc.getElementById('worldHours'));
  ['lse', 'hkex'].forEach((id, i) => assert.deepEqual(world[i].slice(1).map(minutes), session(id), id));
  const {sessionAt} = require('../assets/js/desk/sessions-core.js');
  const extended = cells(doc.getElementById('extendedHours'));
  // Tuesday to Wednesday, 12 to 13 January 2027: two ordinary trading days.
  ['night', 'pre', 'regular', 'post'].forEach((name, i) => {
    const [start, end] = extended[i].slice(1).map(minutes);
    assert.equal(sessionAt('2027-01-12', start), name);
    assert.notEqual(sessionAt('2027-01-12', start - 1), name);
    assert.notEqual(sessionAt('2027-01-12', end), name);
    assert.equal(sessionAt('2027-01-12', end - 1), name);
  });
});

test('extra payment table matches the debt payoff calculator', () => {
  const html = read('tools/debt-payoff.html');
  const dom = new JSDOM(html, {url:'https://www.fynxfinanceworld.com/tools/debt-payoff', runScripts:'outside-only'});
  const doc = dom.window.document, text = id => doc.getElementById(id).textContent.trim();
  dom.window.eval(inlineScript(html, 'function calculatePayoff()'));
  const money = value => Number(value.replace(/[$,]/g, ''));
  let base;
  for (const [extra, months, interest, saved] of cells(doc.getElementById('extraPaymentTable'))) {
    doc.getElementById('extraPayment').value = money(extra) || '';
    doc.getElementById('calculateBtn').click();
    assert.match(text('monthsValue'), new RegExp('^' + parseInt(months, 10) + '\\b'), extra);
    assert.equal(text('interestValue'), interest, extra);
    base ??= money(interest);
    if (money(extra)) assert(Math.abs(base - money(interest) - money(saved)) < 0.011, extra);
  }
  dom.window.close();
});

test('free tools invite visitors to an account, paid and signed-in views do not', () => {
  const {accountInvite} = require('./product-seo-content.cjs'), {products} = require('../content/product-seo.cjs');
  assert.match(accountInvite(products.find(p => p.file === 'tools/debt-payoff.html')), /href="\/auth\/signup\?returnTo=%2Ftools%2Fdebt-payoff"/);
  const holidays = new JSDOM(read('tools/market-holidays.html')).window.document;
  assert.equal(holidays.querySelectorAll('[data-account-invite]').length, 1, 'the long holidays page has one copy, beside the dates');
  for (const p of products) if (p.availability !== 'free' || !p.file.startsWith('tools/')) assert.equal(accountInvite(p), '', p.file);
  const code = read('assets/js/company-products.js');
  const start = code.indexOf('/* The free-account line'), end = code.indexOf('/* Publishing pages share one directory.');
  const dom = new JSDOM('<aside data-account-invite></aside>', {runScripts:'outside-only'}), {window} = dom, line = window.document.querySelector('aside');
  window.eval(code.slice(start, end));
  assert.equal(line.hidden, false);
  window.FynxIdentity = {uid:'reader'}; window.dispatchEvent(new window.Event('fynx:identity'));
  assert.equal(line.hidden, true);
  window.FynxIdentity = {uid:null}; window.dispatchEvent(new window.Event('fynx:identity'));
  assert.equal(line.hidden, false);
  window.document.documentElement.lang = 'es'; window.dispatchEvent(new window.Event('fynx:identity'));
  assert.equal(line.hidden, true, 'not shown untranslated on a language edition');
  dom.window.close();
});

test('every calculator example matches its own calculator', () => {
  const {examples, section} = require('./build-calculator-examples.cjs');
  for (const slug of Object.keys(examples)) { const html = read(`tools/${slug}.html`), block = section(slug); assert(html.includes(block), `${slug}: run node scripts/build-calculator-examples.cjs`); assert.equal(html.split('calculator-example:start').length, 2, slug); }
});

test('example numbers also hold when worked out by hand', () => {
  const table = slug => { const doc = new JSDOM(read(`tools/${slug}.html`)).window.document; return cells(doc.querySelector(`[aria-labelledby="example-${slug}"].worked-example table`)); }, n = s => Number(s.replace(/[$,%x]/g, '').replace('−', '-'));
  for (const [lev, mini, lot] of table('margin')) { const x = Number(lev.split(':')[0]); assert(Math.abs(n(mini) - 11000 / x) < .006); assert(Math.abs(n(lot) - 110000 / x) < .006); }
  for (const [target, reward, ratio, win] of table('risk-reward')) { const r = (n(target) - 100) / 2; assert.equal(n(reward), r * 2); assert.equal(Number(ratio.slice(2)), r); assert(Math.abs(n(win) - 100 / (1 + r)) < .051); }
  for (const [years, paid, growth, total] of table('compound')) { const m = parseInt(years, 10) * 12, i = .05 / 12, value = 1000 * (1 + i) ** m + 200 * ((1 + i) ** m - 1) / i; assert.equal(n(paid), 1000 + 200 * m); assert(Math.abs(n(total) - value) < .01, years); assert(Math.abs(n(paid) + n(growth) - n(total)) < .011); }
  const pivots = Object.fromEntries(table('pivot').map(r => [r[0], r.slice(1).map(Number)])), P = 317 / 3; assert.deepEqual(pivots.PP, [105.67, 105.67, 106, 105.67]); assert(Math.abs(pivots.R1[0] - (2 * P - 100)) < .006 && Math.abs(pivots.S1[1] - (P - 3.82)) < .006 && Math.abs(pivots.R3[3] - (107 + 11 / 4)) < .006);
  for (const [level, up, down] of table('fibonacci')) { const x = parseFloat(level) / 100; assert(Math.abs(Number(up) - (/ext/.test(level) ? 100 + 20 * x : 120 - 20 * x)) < .006, level); assert(Math.abs(Number(down) - (/ext/.test(level) ? 120 - 20 * x : 100 + 20 * x)) < .006, level); }
  for (const [lots, ...values] of table('pip')) [1, 10, 50, 100].forEach((p, i) => assert(Math.abs(n(values[i]) - parseFloat(lots) * 10 * p) < .001));
  for (const [stop, risk, shares, cost, loss] of table('stock')) { assert.equal(n(risk), 50 - n(stop)); assert.equal(n(shares), Math.floor(100 / n(risk))); assert.equal(n(cost), n(shares) * 50); assert(n(loss) <= 100); }
  for (const [at, call, put] of table('options')) { assert.equal(n(call), Math.max(n(at) - 100, 0) * 100 - 300); assert.equal(n(put), Math.max(100 - n(at), 0) * 100 - 300); }
  for (const [lev, size, price, fall] of table('liquidation-guard')) { const x = n(lev), move = 100 / x - .5; assert.equal(n(size), 250 * x); assert(Math.abs(n(fall) - move) < .006); assert(Math.abs(n(price) - (100 - move)) < .006); }
});

test('search titles are short, unique and lead with the page topic', () => {
  const meta = JSON.parse(read('scripts/site-page-metadata.json')), {metadataFor} = require('./build-site-metadata.cjs'), files = [...Object.keys(meta).filter(f => meta[f].title), ...['margin', 'risk-reward', 'compound', 'pivot', 'fibonacci', 'pip', 'stock', 'options', 'liquidation-guard', 'forex'].map(t => `tools/${t}.html`)], seen = new Set();
  assert.equal(metadataFor('tools/bond-calculator.html', read('tools/bond-calculator.html')).title, 'Bond Yield Calculator: Price, YTM and Duration | FYNX');
  for (const file of files) { const {title} = metadataFor(file, read(file)); assert.match(title, / \| FYNX$/, file); assert(title.length <= 65, title); assert(!seen.has(title), title); seen.add(title); }
});
