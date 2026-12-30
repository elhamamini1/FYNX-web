'use strict';
// The homepage shows real dated prices, the plan prices on sale, who runs FYNX, and no performance promises.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const {JSDOM} = require('jsdom');
const root = path.join(__dirname, '..'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const quotes = require('./build-landing-quotes.cjs'), plans = require('./build-landing-plans.cjs'), study = require('../assets/js/research/studies-core.js');
const now = Date.parse('2026-12-27T12:00:00Z');
const snapshot = (price = 10, asOf = '2026-12-26T15:00:00Z') => ({quotes: Object.fromEntries(quotes.ROWS.map(([s]) => [s, {price, changePercent: -0.5, currency: 'USD', asOf}]))});

test('the price table matches the saved quotes and rejects unusable ones', () => {
  assert.equal(quotes.build(html, require('./landing-quotes.json')), html, 'run node scripts/build-landing-quotes.cjs');
  assert.match(quotes.rows(quotes.pick(snapshot(), now)), /10\.0000[\s\S]*Dec 26, 2026, 10:00 AM ET[\s\S]*▼ 0\.50%/);
  for (const bad of [{}, snapshot(0), snapshot(NaN), snapshot(10, 'x'), snapshot(10, '2026-12-28T15:00:00Z')]) assert.throws(() => quotes.pick(bad, now));
});
test('a failed or older snapshot keeps the saved prices', async () => {
  const saved = quotes.pick(snapshot(), now), reply = body => async () => ({ok: true, json: async () => body});
  assert.equal(await quotes.refresh(saved, async () => { throw Error('offline'); }, now), saved);
  assert.equal(await quotes.refresh(saved, async () => ({ok: false, status: 404}), now), saved);
  assert.equal(await quotes.refresh(saved, reply(snapshot(9, '2026-12-20T15:00:00Z')), now), saved);
  assert.equal((await quotes.refresh(saved, reply(snapshot(11, '2026-12-27T10:00:00Z')), now)).quotes.SPY.price, 11);
});
test('newer crypto data cannot replace a more recent closing price with an older one', async () => {
  const saved = quotes.pick(snapshot(10), now);
  const mixed = snapshot(11, '2026-12-27T10:00:00Z');
  mixed.quotes.SPY.asOf = '2026-12-22T10:00:00Z';
  const result = await quotes.refresh(saved, async () => ({ok:true, json:async () => mixed}), now);
  assert.deepEqual(result.quotes.SPY, saved.quotes.SPY);
  assert.equal(result.quotes['BTC-USD'].price, 11);
  assert.equal(saved.quotes['BTC-USD'].price, 10);
});
test('one missing live quote keeps its last dated row', async () => {
  const dom = new JSDOM('<body><div id="landingLiveNews"></div><p id="landingNewsStatus"></p><table><tbody id="landingQuoteRows">' + quotes.rows(quotes.pick(snapshot(), now)) + '</tbody></table><p id="landingQuoteStatus"></p></body>', {runScripts: 'outside-only', url: 'https://fynxnews.com/'}), w = dom.window;
  try {
    w.setInterval = () => 0;
    const {instruments} = require('../assets/js/terminal-market-data.js').createTerminalData?.(w) || {};
    w.FynxTerminalData = {instruments: instruments || quotes.ROWS.map(([symbol, shortName, name]) => ({symbol, shortName, name})), loadBriefing: async () => ({items: []}),
      loadQuotes: async () => ({quotes: {SPY: {symbol: 'SPY', price: 740.23, currency: 'USD', source: 'Feed', sourceURL: 'https://example.com/', asOf: '2026-12-27T11:00:00Z', changePercent: 1, basis: 'Previous close'}}})};
    w.eval(fs.readFileSync(path.join(root, 'assets/js/terminal-landing-live.js'), 'utf8'));
    await new Promise(r => setTimeout(r, 30));
    const rows = [...w.document.querySelectorAll('#landingQuoteRows tr')];
    assert.deepEqual(rows.map(r => r.dataset.symbol), quotes.ROWS.map(r => r[0]));
    assert.match(rows[0].textContent, /740\.23/);
    assert.match(rows[1].textContent, /10\.00.*Dec 26, 2026/);
    assert.match(w.document.getElementById('landingQuoteStatus').textContent, /not for placing orders/);
  } finally { w.close(); }
});
test('homepage plan prices are the ones on sale', () => {
  assert.equal(plans.build(html), html, 'run node scripts/build-landing-plans.cjs');
  const section = html.match(/<!-- landing-plans:start -->[\s\S]*<!-- landing-plans:end -->/)[0], pro = fs.readFileSync(path.join(root, 'pro.html'), 'utf8');
  assert.equal((section.match(/Demo only/g)||[]).length,2);
  assert.equal((section.match(/href="\/terminal\?demo=1"/g)||[]).length,2);
  assert.match(section,/Markets desk · 4 panels/);
  assert.match(section,/href="\/pro#billing-help"/);
  for (const p of require('../backend/consumer-catalog.cjs').active.prices) for (const page of [section, pro]) assert.ok(page.includes(plans.usd(p.cents)), plans.usd(p.cents));
});
test('the homepage names its operator and promises no results', () => {
  const doc = new JSDOM(html).window.document, who = doc.getElementById('who-runs-fynx').textContent, faq = doc.getElementById('faqs').textContent;
  assert.match(who, /Elham Amini/); assert.match(who, /individual in Idaho, USA/); assert.match(who, /How FYNX earns money/);
  assert.doesNotMatch(faq, /smarter trades|better decisions|improve overall performance|avoid emotional/i);
  for (const id of ['plans', 'who-runs-fynx']) { assert.equal(doc.querySelectorAll('#' + id).length, 1); assert.ok(doc.querySelector(`#faqs a[href="#${id}"]`)); }
});
test('the 95% range matches the Wilson score formula', () => {
  const near = (a, b) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 0.05, a + ' vs ' + b));
  near(study.interval(4, 193), [0.81, 5.21]); near(study.interval(0, 10), [0, 27.75]); near(study.interval(10, 10), [72.25, 100]);
});

test('saved home lead is dated, sourced and never combines different observations',()=>{
  const saved = require('./landing-quotes.json');
  const snippet = data => quotes.build(html,data).match(/<div id="fw-lead">([\s\S]*?)<\/div>/)[1];
  const copy = quotes.pick(snapshot(123.45),now);
  assert.match(snippet(copy),/Saved ETF prices.*Dec 26, 2026.*Yahoo Finance.*QQQ \$123.45.*DIA \$123.45/);
  copy.quotes.QQQ.asOf='2026-12-25T15:00:00Z';
  assert.doesNotMatch(snippet(copy),/Saved ETF|123.45/);
  assert.match(snippet(copy),/href="\/intelligence\/"/);
  assert.equal(quotes.build(quotes.build(html,saved),saved),html);
  assert.ok(html.indexOf('class="cta-buttons"')<html.indexOf('class="fw-summary"'));
});
