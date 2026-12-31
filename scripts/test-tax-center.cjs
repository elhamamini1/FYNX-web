'use strict';
// Tax Center: tax year 2026 figures (IRS Rev. Proc. 2025-32, SSA), calculator maths and the pre-rendered page.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const root = path.join(__dirname, '..');
const T = require('../assets/js/tax-engine.js');

test('2026 rate schedules match Rev. Proc. 2025-32 at every bracket edge', () => {
  // Tax at the top of each bracket, computed from the published rates and thresholds.
  assert.equal(T.ordinaryTax(12400, 'single'), 1240);
  assert.equal(T.ordinaryTax(50400, 'single'), 5800);
  assert.equal(T.ordinaryTax(640600, 'single'), 192979.25);
  assert.equal(T.ordinaryTax(24800, 'mfj'), 2480);
  assert.equal(T.ordinaryTax(100800, 'mfj'), 11600);
  assert.equal(T.ordinaryTax(17700, 'hoh'), 1770);
  assert.equal(Math.round((T.ordinaryTax(384350, 'mfs') - T.ordinaryTax(384349, 'mfs')) * 100), 35);
  assert.equal(Math.round((T.ordinaryTax(384351, 'mfs') - T.ordinaryTax(384350, 'mfs')) * 100), 37);
  assert.equal(T.marginalRate(800000, 'mfj'), .37);
  assert.deepEqual(T.Y2026.standard, {single:16100, mfj:32200, mfs:16100, hoh:24150});
});

test('Worked examples', () => {
  const single = T.estimate({status:'single', wages:85000, withholding:9000});
  assert.equal(single.taxableIncome, 68900);
  assert.equal(single.incomeTax, 9870);
  assert.equal(single.balance, -870);
  const couple = T.estimate({status:'mfj', wages:120000, age65:2});
  assert.equal(couple.deduction.standard, 35500, '$32,200 + 2 x $1,650');
  assert.equal(couple.deduction.senior, 12000);
  // Senior deduction phases out at 6% of MAGI over $75,000 for a single filer.
  assert.equal(T.estimate({status:'single', wages:100000, age65:1}).deduction.senior, 4500);
  assert.equal(T.estimate({status:'mfs', wages:50000, age65:1}).deduction.senior, 0);
});

test('Capital gains use the 0/15/20% breakpoints and the loss limit', () => {
  assert.deepEqual(T.taxWithPreferential(60000, 20000, 'single'), {tax:6134.5, atZero:9450, atFifteen:10550, atTwenty:0});
  const loss = T.estimate({status:'single', wages:60000, shortTermGains:-10000});
  assert.equal(loss.agi, 57000, 'only $3,000 of net loss offsets other income');
  assert.deepEqual(T.saleGain({proceeds:1500, costBasis:1000, fees:10, acquired:'2025-01-10', sold:'2026-01-10'}), {gain:490, term:'short'});
  assert.equal(T.saleGain({proceeds:1500, costBasis:1000, acquired:'2025-01-10', sold:'2026-01-11'}).term, 'long');
  const nii = T.estimate({status:'single', wages:250000, longTermGains:100000});
  assert.equal(nii.netInvestmentIncomeTax, 3800, '3.8% on $100,000 of gains above the $200,000 threshold');
});

test('Self-employment and payroll taxes follow the 2026 wage base', () => {
  assert.deepEqual(T.selfEmploymentTax(100000), {earnings:92350, socialSecurity:11451.4, medicare:2678.15, total:14129.55, deduction:7064.78});
  assert.equal(T.selfEmploymentTax(300).total, 0, 'no tax under $400 of net earnings');
  assert.equal(T.selfEmploymentTax(100000, 184500).socialSecurity, 0, 'wage base already used by W-2 wages');
  assert.equal(T.payrollTax(200000).socialSecurity, 11439, '6.2% of $184,500');
});

test('Estimated tax safe harbors', () => {
  const r = T.estimatedPayments({projectedTax:18000, priorYearTax:15000, priorYearAgi:110000, withholding:4000});
  assert.equal(r.required, 11000, 'smaller of 90% x 18,000 and 100% x 15,000, less withholding');
  assert.equal(r.perQuarter, 2750);
  assert.equal(T.estimatedPayments({projectedTax:18000, priorYearTax:15000, priorYearAgi:200000}).required, 16200, '110% rule');
  assert.deepEqual([...T.DUE_2026], ['2026-04-15', '2026-06-15', '2026-09-15', '2027-01-15']);
});

test('The calculators render, validate input and never ask for identity numbers', async () => {
  const html = fs.readFileSync(path.join(root, 'content/sections/taxes.html'), 'utf8');
  assert.doesNotMatch(html, /social security number[^.]*\binput|type="password"/i);
  const dom = new JSDOM('<!doctype html><body>' + html + '</body>', {url:'https://www.fynxfinanceworld.com/news/taxes', runScripts:'outside-only', pretendToBeVisual:true});
  const w = dom.window;
  w.eval(fs.readFileSync(path.join(root, 'assets/js/tax-engine.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(root, 'assets/js/tax-center.js'), 'utf8'));
  const doc = w.document;
  assert.equal(doc.querySelectorAll('.tx-tab').length, 5);
  assert.match(doc.querySelector('.tx-headline').textContent, /Estimated amount owed\$870/);
  const wages = doc.querySelector('input[name=wages]');
  wages.value = '-5'; wages.dispatchEvent(new w.Event('input', {bubbles:true}));
  assert.match(doc.querySelector('.tx-error').textContent, /cannot be negative/);
  doc.querySelectorAll('.tx-tab')[1].click();
  assert.match(doc.querySelector('.tx-result').textContent, /Long term/);
  for (const name of ['ssn', 'social', 'itin', 'ein']) assert.equal(doc.querySelector('input[name*=' + name + ' i]'), null);
  assert.equal(doc.querySelectorAll('.tc-steps > li').length, 20, 'twenty filing steps');
  assert.equal(doc.querySelectorAll('.tc-forms tbody tr').length, 19, 'nineteen forms');
  w.close();
});

test('one sale uses IRS thresholds for its own tax year and refuses unsupported inputs', () => {
  const input = {jurisdiction: 'us-federal', year: 2025, status: 'single', wages: 64100,
    proceeds: 2000, costBasis: 1000, fees: 0, acquired: '2023-10-11', sold: '2025-06-01'};
  const run = changes => T.estimateSale({...input, ...changes});
  // $64,100 less the revised $15,750 deduction reaches the 2025 0% boundary exactly.
  assert.equal(run().impact.tax, 150);
  assert.equal(run({acquired: '2024-02-29', sold: '2025-02-28'}).sale.term, 'short');
  assert.equal(run({acquired: '2024-02-29', sold: '2025-03-01'}).sale.term, 'long');
  assert.equal(run({year: 2026, sold: '2026-06-01'}).impact.tax, 0);
  assert.equal(run({acquired: '2025-01-01'}).impact.tax, 207.5); // $125 at 12%, $875 at 22%.
  assert.equal(run({status: 'mfs', wages: 400000, costBasis: 8000}).impact.withGain.agi, 398500);
  for (const [status, deduction, lower, upper] of [
    ['single', 15750, 48350, 533400], ['mfj', 31500, 96700, 600050],
    ['mfs', 15750, 48350, 300000], ['hoh', 23625, 64750, 566700]
  ]) {
    assert.equal(run({status, wages: lower + deduction - 500}).impact.withGain.capitalGainsSplit.atZero, 500);
    assert.equal(run({status, wages: upper + deduction - 400}).impact.withGain.capitalGainsSplit.atTwenty, 600);
  }
  for (const changes of [{jurisdiction: 'other'}, {year: 2024}, {year: 2026}, {sold: '2025-02-30'},
    {acquired: '2025-07-01'}, {status: 'invalid'}, {fees: -1}, {wages: NaN}]) {
    const result = run(changes);
    assert.ok(result.error);
    assert.equal(result.impact, undefined);
  }
});

test('capital gains deep link clears stale amounts for a year mismatch, invalid jurisdiction or malformed amount', t => {
  const {window: w} = new JSDOM('<div data-tax-calculators></div>', {
    url: 'https://fynxnews.com/news/taxes#calc-gains', runScripts: 'outside-only'
  });
  t.after(() => w.close());
  for (const script of ['tax-engine', 'tax-center']) w.eval(fs.readFileSync(path.join(root, 'assets/js/' + script + '.js'), 'utf8'));
  const d = w.document, result = () => d.querySelector('.tx-headline')?.textContent;
  const set = (name, value) => {
    const input = d.querySelector('form').elements[name];
    input.value = value;
    input.dispatchEvent(new w.Event('input', {bubbles: true}));
  };
  assert.match(result(), /2026 US federal/);
  set('year', '2025');
  assert.equal(result(), undefined);
  assert.match(d.querySelector('.tx-error').textContent, /selected tax year/);
  set('sold', '2025-12-30');
  assert.match(result(), /2025 US federal/);
  assert.match(d.querySelector('.tx-note a').href, /rp-24-40/);
  set('jurisdiction', 'other');
  assert.equal(result(), undefined);
  set('jurisdiction', 'us-federal');
  for (const bad of ['', '20,00', '9.1.9', '0x20', '4.222']) {
    set('fees', bad);
    assert.equal(result(), undefined);
  }
  set('fees', '0');
  assert.match(result(), /2025 US federal/);
});
