'use strict';
// The homepage shows the plan prices on sale without an account count or operator profile.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const {JSDOM} = require('jsdom');
const root = path.join(__dirname, '..'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const plans = require('./build-landing-plans.cjs'), study = require('../assets/js/research/studies-core.js');

test('the release never embeds saved prices in the hero or the quote table', () => {
  const {window}=new JSDOM(html);
  try {
    const doc=window.document;
    assert.ok(doc.getElementById('landingQuoteRows'));
    assert.equal(doc.querySelectorAll('#landingQuoteRows time, #landingQuoteRows [data-fynx-static]').length,0);
    assert.doesNotMatch(doc.querySelector('.hero').textContent,/Saved ETF prices|(?:QQQ|DIA) \$[0-9]/);
    assert.doesNotMatch(require('../package.json').scripts['vercel-build'],/build-landing-quotes/);
    assert.ok(doc.querySelector('#fw-lead a[href]'));
  } finally {window.close();}
});

test('homepage plan prices are the ones on sale', () => {
  assert.equal(plans.build(html), html, 'run node scripts/build-landing-plans.cjs');
  const section = html.match(/<!-- landing-plans:start -->[\s\S]*<!-- landing-plans:end -->/)[0], pro = fs.readFileSync(path.join(root, 'pro.html'), 'utf8');
  assert.doesNotMatch(section + pro, /demo only/i);
  assert.match(section, /in development for FYNX Trade/);
  assert.match(section, /Guests enter an email/);
  assert.match(section, /\$35\.60 less/);
  assert.ok(section.includes(require('../content/plans-section.cjs').terminalGuide));
  const prices = [...new JSDOM(section).window.document.querySelectorAll('.ft-price')];
  assert.deepEqual(prices.map(p => p.querySelector('strong').textContent), ['$0','$155.48','$119.88','$251.88']);
  assert.deepEqual(prices.slice(1).map(p => p.querySelector('b').textContent), ['Billed $2.99 weekly','Billed $9.99 monthly','Billed $20.99 monthly']);
  assert.equal((section.match(/href="\/terminal\?demo=1"/g)||[]).length,1);
  assert.match(section,/Markets desk · 4 panels/);
  assert.match(section,/href="\/pro#billing-help"/);
  for (const p of require('../backend/consumer-catalog.cjs').active.prices) for (const page of [section, pro]) assert.ok(page.includes(plans.usd(p.cents)), plans.usd(p.cents));
});
test('homepage keeps company information on its own pages and omits audience figures', () => {
  const doc = new JSDOM(html).window.document;
  assert.equal(doc.querySelector('#who-runs-fynx, .ft-who, .ft-facts, #account-count, [href="#who-runs-fynx"]'),null);
  assert.doesNotMatch(html,/who runs FYNX|verified accounts|enabled FYNX accounts|is operated by|founder#person/i);
  assert.doesNotMatch(doc.querySelector('#faqs').textContent,/smarter trades|better decisions|improve overall performance|avoid emotional/i);
  assert.equal(doc.querySelectorAll('#plans').length,1);
  assert.ok(doc.querySelector('#faqs a[href="#plans"]'));
  assert.ok(doc.querySelector('footer a[href="/about"]'));
  assert.ok(doc.querySelector('a[href="/briefings#daily-brief"]'));
  assert.equal(doc.querySelector('#daily-brief, .ft-featured'),null);
});
test('the 95% range matches the Wilson score formula', () => {
  const near = (a, b) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 0.05, a + ' vs ' + b));
  near(study.interval(4, 193), [0.81, 5.21]); near(study.interval(0, 10), [0, 27.75]); near(study.interval(10, 10), [72.25, 100]);
});

test('the homepage keeps the market desk and briefing first, with studies and product availability below', () => {
  const doc = new JSDOM(html).window.document;
  assert.deepEqual([...doc.querySelectorAll('#learn .fn-grid article')].map(el => el.dataset.fn), ['fed','claims']);
  assert.ok(doc.querySelector('#home .fw-terminal [role=tablist]'));
  assert.ok(doc.querySelector('#home .hero-content .discovery-search'));
  assert.ok(doc.querySelector('#home ~ #briefing ~ #learn ~ #plans ~ #availability'));
  assert.equal(doc.querySelector('#home [data-fn]'), null);
  const statuses = [...doc.querySelectorAll('#availability a .fw-status')];
  assert.deepEqual(statuses.map(s => s.textContent), ['Waitlist','Waitlist','Preview','Purchases paused']);
  for (const a of doc.querySelectorAll('a[href="https://fynxfunded.com"],a[href="https://www.fynxfunded.com/"]'))
    assert.equal(a.querySelector('.fw-status').textContent, 'Purchases paused');
  assert.ok(doc.querySelector('a[href="https://www.fynxfunded.com/trade/demo"]:not(:has(.paused))'));
});
