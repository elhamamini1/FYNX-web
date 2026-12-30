'use strict';
// The homepage shows plan prices and identifies the publisher in the footer.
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
const source = file => fs.readFileSync(path.join(root, file), 'utf8');
test('the homepage identifies the publisher without a profile, audience counter or tour', () => {
  const doc = new JSDOM(html).window.document;
  assert.match(doc.querySelector('footer .copyright').textContent, /FYNX Finance World Inc\. · United States/);
  assert.doesNotMatch(doc.querySelector('#faqs').textContent, /who (runs|publishes) FYNX/i);
  assert.doesNotMatch(doc.querySelector('#faqs').textContent, /smarter trades|better decisions|improve overall performance|avoid emotional/i);
  assert.equal(doc.querySelectorAll('#plans').length, 1);
  assert.ok(doc.querySelector('#faqs a[href="#plans"]'));
  assert.ok(doc.querySelector('footer a[href="/about"]'));
  assert.ok(doc.querySelector('a[href="/briefings#daily-brief"]'));
  assert.equal(doc.querySelector('#daily-brief, .ft-featured'),null);
  assert.ok(doc.querySelector('#home a[href="home"]'));
  assert.ok(doc.querySelector('footer a[href="/intelligence/method#m2"]'));
  assert.ok(doc.querySelector('footer a[href="/affiliate-disclosure"]'));
  assert.equal(doc.querySelector('main a[href*="founder"], #who-runs-fynx, [href="#who-runs-fynx"], .ft-who, .ft-facts, #account-count, #product-tour, [data-tour]'), null);
  assert.doesNotMatch(html, /who runs FYNX|enabled FYNX accounts|is operated by|verified accounts|product tour|individual in Idaho|founder#person/i);
});
test('company pages and search metadata use the publisher identity', () => {
  for (const page of ['index','home','about','founder','contact','careers','press','help','privacy','terms']) {
    const body = source(page + '.html');
    assert.match(body, /FYNX Finance World Inc\./, page);
    assert.doesNotMatch(body, /as an individual|an individual, not a company|founder#person|founder profile|initial-seal|profile-byline|linkedin\.com\/in\//i, page);
    for (const [, data] of body.matchAll(/<!-- search-identity:start --><script[^>]*>([^<]+)<\/script>/g)) {
      const graph = JSON.parse(data)['@graph'];
      assert.equal(graph.find(node => node['@id'].endsWith('/#organization')).legalName, 'FYNX Finance World Inc.');
      assert.ok(!graph.some(node => node['@type'] === 'Person'));
    }
  }
});
test('commercial offers have separate labels and an editorial policy', () => {
  const disclosure = new JSDOM(source('affiliate-disclosure.html')).window.document.querySelector('#commercial').closest('section');
  assert.match(disclosure.textContent, /simulated trading evaluations/);
  assert.match(disclosure.textContent, /commissions/);
  assert.ok(disclosure.querySelector('a[href="/partners"]'));
  assert.ok(disclosure.querySelector('a[href="https://www.fynxfunded.com/"]'));
  const offers = new JSDOM(source('partners.html')).window.document.querySelectorAll('a.partner-cta');
  assert.ok(offers.length > 0);
  for (const a of offers) assert.ok(a.relList.contains('sponsored'));
  const generated = require('./intelligence/render.cjs').methodPage({assets: ''});
  for (const page of [source('intelligence/method.html'), generated]) {
    assert.match(page, /referral commissions cannot determine topic selection/);
  }
});

test('shared menus omit evaluation and partner links on editorial routes, including localized lessons', () => {
  const story = source('intelligence/story.html');
  assert.ok(story.includes('site-theme-init.js') && story.indexOf('site-theme-init.js') < story.indexOf('company-products.js'));
  for (const page of ['/learn', '/es/learn/forex-howto.html', '/research/studies', '/intelligence/story', '/intelligence/method', '/news', '/trading-quizzes', '/']) {
    const dom = new JSDOM('<body><div id="fynx-products-launch"><a data-company-products-open href="/products">Products</a></div><footer></footer></body>', {
      runScripts: 'outside-only', url: 'https://fynxnews.com' + page
    });
    try {
      const w = dom.window;
      w.HTMLDialogElement.prototype.showModal = function () {};
      for (const script of ['site-theme-init', 'company-products-data', 'company-products']) w.eval(source('assets/js/' + script + '.js'));
      w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
      assert.ok(w.document.querySelector('#fynx-products-dialog a[href="/terminal"]'), page);
      assert.ok(w.document.querySelector('#fynx-footer a[href="/affiliate-disclosure"]'), page);
      for (const selector of ['#fynx-products-dialog a[href*="fynxfunded.com"]', '#fynx-footer a[href*="fynxfunded.com"]', '#fynx-footer a[href="/partners"]']) {
        assert.equal(!!w.document.querySelector(selector), page === '/', page + ' ' + selector);
      }
    } finally { dom.window.close(); }
  }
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
