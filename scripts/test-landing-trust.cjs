'use strict';
// The homepage shows the plan prices on sale, who runs FYNX, and no performance promises.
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
