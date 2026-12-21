/* Public research score page (/tools/research-score): the static methodology table matches the engine's published
 * breakpoints, the page scores a company from stubbed SEC/price responses with SEC links and the disclaimer, withholds
 * the score with reasons when data is thin, handles non-filers and outages, and never writes the ticker into the URL. */
'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), {JSDOM} = require('jsdom');
const root = path.join(__dirname, '..');
const R = require('../assets/js/terminal/ratings-core.js');
const html = fs.readFileSync(path.join(root, 'tools/research-score.html'), 'utf8');
const pageScript = fs.readFileSync(path.join(root, 'assets/js/research-score.js'), 'utf8');

const NOW = Date.now(), day = n => new Date(NOW - n * 86400000).toISOString().slice(0, 10);
function fin(years) {
  const annual = {}, periods = [];
  for (let i = 0; i < years; i++) {
    const end = day(90 + 365 * i), start = day(90 + 365 * i + 364), filed = day(60 + 365 * i), accession = `0000320193-2${i}-00000${i}`, g = 1 / 1.06 ** i;
    const f = (value, tag, inst) => ({value, start: inst ? null : start, end, filed, accession, tag, unit: 'USD'});
    annual[end] = {revenue: f(400e9 * g, 'Revenues'), income: f(100e9 * g, 'NetIncomeLoss'), eps: f(6.5 * g, 'EarningsPerShareDiluted'), operatingCash: f(120e9 * g, 'OCF'), capex: f(11e9 * g, 'CAPEX'),
      cash: f(30e9, 'Cash', 1), assets: f(350e9, 'Assets', 1), equity: f(65e9, 'Equity', 1), longTermDebt: f(90e9, 'LTD', 1), currentDebt: f(10e9, 'CD', 1)};
    periods.push(end);
  }
  return {version: 1, cik: 320193, name: 'Apple Inc.', periods, annual, fetchedAt: new Date(NOW).toISOString()};
}
function closes() { const dates = [], a = [], b = []; let p = 180, q = 500; for (let i = 540; i >= 1; i--) { const d = new Date(NOW - i * 86400000); if (d.getUTCDay() % 6 === 0) continue; p *= 1.0005 + 0.008 * Math.sin(i); q *= 1.0003 + 0.006 * Math.sin(i * 1.3); dates.push(d.toISOString().slice(0, 10)); a.push(p); b.push(q); } return {dates, series: {AAPL: a, SPY: b}}; }

async function open({search = '', years = 5, down = false, history = null} = {}) {
  const dom = new JSDOM(html, {url: 'https://www.fynxfinanceworld.com/tools/research-score' + search, runScripts: 'outside-only'});
  const w = dom.window, calls = [], urlWrites = [];
  const json = (body, status = 200) => ({ok: status < 400, status, headers: {get: () => 'application/json'}, json: async () => body});
  w.fetch = async url => {
    calls.push(String(url));
    if (down) throw new TypeError('Failed to fetch');
    if (/action=directory/.test(url)) return json({companies: [{cik: 320193, symbol: 'AAPL', name: 'Apple Inc.'}]});
    if (/action=financials/.test(url)) return json(fin(years));
    if (/op=closes/.test(url)) return json(closes());
    if (/ratings\.json/.test(url)) return history ? json(history) : json({}, 404);
    return json({error: 'unexpected'}, 404);
  };
  w.AbortSignal.timeout = () => undefined;
  for (const k of ['pushState', 'replaceState']) { const orig = w.history[k].bind(w.history); w.history[k] = (...a) => { urlWrites.push(a); return orig(...a); }; }
  w.eval(fs.readFileSync(path.join(root, 'assets/js/terminal/ratings-core.js'), 'utf8'));
  w.eval(pageScript);
  const doc = w.document;
  const settle = async () => { for (let i = 0; i < 50 && (doc.querySelector('#score-output').getAttribute('aria-busy') === 'true' || !doc.querySelector('#score-status').textContent.match(/out of 100|no overall score|not a US-listed|unavailable|could not/i)); i++) await new Promise(r => setTimeout(r, 10)); };
  return {w, doc, calls, urlWrites, settle};
}

test('page metadata, landmarks and the static methodology match the engine', () => {
  const doc = new JSDOM(html).window.document;
  assert.equal(doc.querySelector('link[rel=canonical]').href, 'https://www.fynxfinanceworld.com/tools/research-score');
  assert.equal(doc.querySelectorAll('h1').length, 1);
  assert.ok(doc.querySelector('label[for=score-symbol]') && doc.getElementById('score-symbol'));
  assert.equal(doc.getElementById('score-status').getAttribute('role'), 'status');
  assert.ok(doc.querySelector('#desk-nav a[href="/tools/research-score"][aria-current=page]'));
  assert.ok(doc.querySelector('.tool-explainer') && doc.querySelector('a[href="/explore"]'));
  const cells = Object.fromEntries([...doc.querySelectorAll('[data-breakpoints]')].map(td => [td.dataset.breakpoints, td.textContent]));
  for (const f of R.METHOD.factors) for (const m of f.metrics) assert.equal(cells[m.id], m.breakpoints, 'static breakpoints out of date for ' + m.id + ' (regenerate tools/research-score.html)');
  assert.match(doc.getElementById('score-method').textContent, new RegExp('METHODOLOGY v' + R.VERSION.replace(/\./g, '\\.')));
  for (const s of R.METHOD.steps) assert.ok(doc.getElementById('score-method').textContent.includes(s), 'methodology step missing');
  assert.match(doc.body.textContent, /not a recommendation to buy, sell or hold/);
});

test('a ticker from a link is scored with SEC links, history and a Terminal hand-off; the URL is never rewritten', async () => {
  const history = {ratings: {AAPL: {history: [{date: day(20), overall: 70, band: 'Above average', fiscalYearEnd: day(455), changes: ['First rating on record.']}]}}};
  const {doc, w, urlWrites, settle} = await open({search: '?symbol=aapl', history});
  await settle();
  assert.match(doc.getElementById('score-status').textContent, /Apple Inc\.: \d{1,3} out of 100/);
  assert.equal(doc.querySelectorAll('.rs-factor').length, 12);
  assert.ok(doc.querySelectorAll('#score-output a[href^="https://www.sec.gov/Archives/edgar/data/320193/"]').length >= 8);
  assert.ok([...doc.querySelectorAll('#score-output a[target=_blank]')].every(a => a.rel === 'noopener'));
  assert.equal(doc.querySelector('#score-output a[href^="/terminal"]').getAttribute('href'), '/terminal?page=rate&arg=AAPL');
  assert.match(doc.querySelector('.rs-history').textContent, /First rating on record/);
  assert.match(doc.getElementById('score-output').textContent, /not a recommendation/);
  assert.equal(urlWrites.length, 0); assert.equal(w.location.search, '?symbol=aapl');
});

test('thin data withholds the score with reasons; non-filers and outages get clear messages', async () => {
  let p = await open({years: 1}); p.doc.getElementById('score-symbol').value = 'aapl';
  p.doc.getElementById('score-form').dispatchEvent(new p.w.Event('submit', {cancelable: true})); await p.settle();
  assert.match(p.doc.getElementById('score-status').textContent, /no overall score/);
  assert.match(p.doc.querySelector('.rs-score').textContent, /Withheld/);
  p = await open(); p.doc.getElementById('score-symbol').value = 'SPY';
  p.doc.getElementById('score-form').dispatchEvent(new p.w.Event('submit', {cancelable: true})); await p.settle();
  assert.match(p.doc.getElementById('score-status').textContent, /not a US-listed company with SEC filings/);
  assert.equal(p.doc.querySelectorAll('.rs-factor').length, 0);
  p = await open({down: true}); p.doc.querySelector('[data-score-example="MSFT"]').click(); await p.settle();
  assert.match(p.doc.getElementById('score-status').textContent, /unavailable right now/);
  p = await open(); p.doc.getElementById('score-symbol').value = '<script>';
  p.doc.getElementById('score-form').dispatchEvent(new p.w.Event('submit', {cancelable: true}));
  assert.match(p.doc.getElementById('score-status').textContent, /Enter a US stock ticker/); assert.equal(p.calls.length, 0);
});

test('the page is registered like its sibling research tools', () => {
  const read = f => fs.readFileSync(path.join(root, f), 'utf8');
  assert.ok(JSON.parse(read('assets/config/url-routes.json'))['/tools/research-score.html'] === '/tools/research-score');
  assert.ok(read('sitemap.xml').includes('https://www.fynxfinanceworld.com/tools/research-score</loc>'));
  assert.ok(JSON.parse(read('assets/resource-index.json')).some(r => r.url === '/tools/research-score'));
  for (const f of ['calculator.html', 'explore.html', 'directory.html']) assert.ok(read(f).includes('href="/tools/research-score"'), f);
  for (const f of ['company-financials', 'company-screener', 'research-desk', 'research-heatmap', 'financial-research-assistant', 'strategy-backtester', 'portfolio-tracker', 'price-alerts'])
    assert.ok(read(`tools/${f}.html`).includes('<a href="/tools/research-score" data-panel="score">'), 'research sidebar link: ' + f);
  assert.ok(fs.existsSync(path.join(root, 'assets/img/previews/tools-research-score.webp')));
  assert.match(read('assets/js/terminal/app.js'), /page === 'rate'/);
});
