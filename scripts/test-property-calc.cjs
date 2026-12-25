'use strict';
// Real Estate tools: calculator formulas against hand-checked values, input validation, the calculator UI,
// FRED housing indicators (collector and panel) and the Real Estate page build.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const root = path.join(__dirname, '..');
const P = require('../assets/js/property-calc.js');
const near = (a, b, tol = 0.01, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} expected ${b}, got ${a}`);

test('Loan math: payment, present value, balance and amortization agree with standard formulas', () => {
  near(P.payment(200000, 6, 30), 1199.10, 0.005, '200k at 6% for 30 years');
  near(P.payment(100000, 0, 10), 833.33, 0.005, 'zero-rate loan');
  near(P.loanFor(P.payment(250000, 7.125, 15), 7.125, 15), 250000, 0.01, 'loanFor inverts payment');
  // Closed-form balance after k payments: B = P(1+r)^k − pmt((1+r)^k − 1)/r
  const r = 0.06 / 12, pmt = 200000 * r / (1 - Math.pow(1 + r, -360));
  const closed = 200000 * Math.pow(1 + r, 12) - pmt * (Math.pow(1 + r, 12) - 1) / r;
  near(P.balanceAfter(200000, 6, 30, 12), closed, 0.01, 'balance after one year');
  assert.equal(P.balanceAfter(200000, 6, 30, 360), 0);
  const plan = P.amortize({principal: 200000, apr: 6, years: 30});
  assert.equal(plan.months, 360);
  near(plan.totalInterest, 1199.101050 * 360 - 200000, 1, 'total interest');
  near(plan.rows[11].balance, closed, 0.01, 'schedule matches closed form');
  near(plan.years.reduce((s, y) => s + y.principal, 0), 200000, 0.01, 'principal repaid in full');
  const extra = P.calc.amortization({price: 250000, down: 50000, apr: 6, years: 30, extra: 200});
  assert.ok(extra.months < 360 && extra.savedMonths === 360 - extra.months && extra.savedInterest > 50000);
});

test('Each calculator returns hand-checked results', () => {
  const m = P.calc.mortgage({price: 400000, down: 80000, apr: 6.5, years: 30, tax: 4800, insurance: 1800, hoa: 0, pmi: 0});
  near(m.principalInterest, 2022.62, 0.01); near(m.escrow, 550, 1e-9); near(m.monthly, 2572.62, 0.01); assert.equal(m.loan, 320000);
  const a = P.calc.affordability({income: 9000, debt: 600, front: 28, back: 36, costs: 600, down: 60000, apr: 6.5, years: 30});
  assert.equal(a.housing, 2520); assert.equal(a.loanBudget, 1920); assert.equal(a.limitedBy, 'housing');
  near(a.loan, P.loanFor(1920, 6.5, 30), 1e-6); near(a.price, a.loan + 60000, 1e-6);
  assert.equal(P.calc.affordability({income: 9000, debt: 2000, front: 28, back: 36, costs: 600, down: 0, apr: 6.5, years: 30}).limitedBy, 'total debt');
  assert.ok(P.calc.affordability({income: 3000, debt: 2000, front: 28, back: 36, costs: 600, down: 0, apr: 6.5, years: 30}).error);
  assert.deepEqual(P.calc.downPayment({price: 400000, percent: 10, closing: 12000}), {amount: 40000, loan: 360000, ltv: 90, cash: 52000, pmiLikely: true});
  const rvb = P.calc.rentVsBuy({price: 100000, down: 100000, apr: 5, years: 30, costs: 0, setup: 0, horizon: 1, sale: 100000, rent: 1000, rentGrowth: 0});
  assert.equal(rvb.buy, 0); assert.equal(rvb.rent, 12000); assert.equal(rvb.cheaper, 'buying');
  const growth = P.calc.rentVsBuy({price: 100000, down: 100000, apr: 5, years: 30, costs: 0, setup: 0, horizon: 2, sale: 100000, rent: 1000, rentGrowth: 10});
  near(growth.rent, 12000 + 13200, 1e-6, 'rent rises after each 12 months');
  const cf = P.calc.cashFlow({price: 200000, down: 200000, apr: 6, years: 30, rent: 2000, vacancy: 10, tax: 2400, insurance: 1200, hoa: 0, management: 10, maintenance: 5, other: 0});
  near(cf.effective, 1800, 1e-9); near(cf.operating, 200 + 100 + 180 + 100, 1e-9); near(cf.monthly, 1220, 1e-9); assert.equal(cf.dscr, null);
  const roi = P.calc.rentalROI({price: 300000, down: 75000, closing: 9000, rehab: 10000, apr: 7, years: 30, rent: 2600, vacancy: 5, tax: 3600, insurance: 1500, hoa: 0, management: 8, maintenance: 5, other: 50, appreciation: 0});
  near(roi.cashOnCash, 100 * roi.annual / 94000, 1e-9); near(roi.capRate, 100 * 12 * roi.noi / 310000, 1e-9);
  near(roi.paydown, 225000 - P.balanceAfter(225000, 7, 30, 12), 1e-6);
  const y = P.calc.rentalYield({price: 300000, rent: 2600, expenses: 9000}); near(y.gross, 10.4, 1e-9); near(y.net, 7.4, 1e-9);
  const cap = P.calc.capRate({income: 120000, expenses: 45000, value: 1100000, target: 6.5});
  assert.equal(cap.noi, 75000); near(cap.capRate, 6.8182, 0.0001); near(cap.valueAtTarget, 1153846.15, 0.01);
  const tax = P.calc.propertyTax({value: 400000, assessment: 50, exemption: 10000, rate: 2});
  assert.equal(tax.taxable, 190000); assert.equal(tax.annual, 3800); near(tax.effective, 0.95, 1e-9);
  const refi = P.calc.refinance({balance: 300000, rate: 7.25, remaining: 27, newRate: 6.25, newTerm: 27, costs: 6000, rollCosts: false});
  near(refi.savings, P.payment(300000, 7.25, 27) - P.payment(300000, 6.25, 27), 1e-9);
  assert.equal(refi.breakEven, Math.ceil(6000 / refi.savings)); assert.ok(refi.interestChange < 0); assert.equal(refi.upfront, 6000);
  const rolled = P.calc.refinance({balance: 300000, rate: 6, remaining: 27, newRate: 6.5, newTerm: 30, costs: 6000, rollCosts: true});
  assert.equal(rolled.upfront, 0); near(rolled.next, P.payment(306000, 6.5, 30), 1e-9);
  assert.equal(P.calc.refinance({balance: 300000, rate: 5, remaining: 27, newRate: 7, newTerm: 27, costs: 6000}).breakEven, null);
  const cc = P.calc.closingCosts({price: 400000, loan: 320000, lender: 1500, points: 1, appraisal: 1100, title: 2500, transfer: 0.5, prepaids: 3000, other: 0});
  assert.equal(cc.total, 1500 + 3200 + 1100 + 2500 + 2000 + 3000); near(cc.percent, 100 * 13300 / 400000, 1e-9);
  const dti = P.calc.dti({income: 9000, housing: 2600, debts: 600}); near(dti.front, 28.889, 0.001); near(dti.back, 35.556, 0.001);
  const inv = P.calc.investmentReturn({capital: 90000, flow: 24000, net: 140000, years: 7});
  assert.equal(inv.gain, 74000); near(inv.total, 82.222, 0.001); near(inv.annualized, 100 * (Math.pow(164000 / 90000, 1 / 7) - 1), 1e-9);
  assert.equal(P.calc.investmentReturn({capital: 90000, flow: 0, net: 100000, years: 0}).annualized, null);
});

test('Fourteen calculators, each with explanation, assumptions, known fields and working example inputs', () => {
  const ids = P.CALCULATORS.map(c => c.id);
  assert.equal(ids.length, 14);
  assert.deepEqual(ids, ['mortgage', 'affordability', 'downPayment', 'amortization', 'rentVsBuy', 'rentalROI', 'rentalYield', 'capRate', 'cashFlow', 'propertyTax', 'refinance', 'closingCosts', 'dti', 'investmentReturn']);
  const win = new JSDOM('<!doctype html><body></body>', {runScripts: 'outside-only', url: 'https://fynxnews.com/news/real-estate'}).window;
  win.eval(fs.readFileSync(path.join(root, 'assets/js/property-calc.js'), 'utf8'));
  win.eval(fs.readFileSync(path.join(root, 'assets/js/property-tools.js'), 'utf8'));
  for (const c of P.CALCULATORS) {
    assert.ok(c.explain.length > 40 && c.assume.length > 20, c.id);
    for (const f of c.fields) assert.ok(P.field(c.id, f)?.label, c.id + '.' + f);
    const ex = win.FynxPropertyTools.EXAMPLES[c.id];
    assert.deepEqual(Object.keys(ex).sort(), [...c.fields].sort(), c.id + ' example covers its fields');
    const out = P.calculate(c.id, Object.fromEntries(Object.entries(ex).map(([k, v]) => [k, String(v)])));
    assert.ok(!out.errors, c.id + ' ' + JSON.stringify(out.errors));
    const rows = win.FynxPropertyTools.rows(c.id, out.result, out.values);
    assert.ok(rows.length >= 2 && rows.every(([, v]) => !/NaN|Infinity|undefined/.test(v)), c.id + ' ' + JSON.stringify(rows));
  }
  win.close();
});

test('Validation explains each problem instead of computing nonsense', () => {
  assert.deepEqual(P.validate('mortgage', {price: '', down: '1', apr: '6', years: '30'}).errors, {price: 'Enter a number.'});
  assert.equal(P.validate('mortgage', {price: '100', down: '200', apr: '6', years: '30'}).errors.down, 'Cannot exceed the price.');
  assert.equal(P.validate('mortgage', {price: '100000', down: '-1', apr: '6', years: '30'}).errors.down, 'Cannot be negative.');
  assert.equal(P.validate('mortgage', {price: '100000', down: '0', apr: '45', years: '30'}).errors.apr, 'Must be 30 or less.');
  assert.equal(P.validate('mortgage', {price: '100000', down: '0', apr: '6', years: '30.5'}).errors.years, 'Enter whole years.');
  assert.equal(P.validate('dti', {income: '0', housing: '1', debts: '1'}).errors.income, 'Must be at least 1.');
  const ok = P.validate('mortgage', {price: '$450,000', down: '90,000', apr: '6.25', years: '30', tax: '', insurance: '', hoa: '', pmi: ''});
  assert.deepEqual(ok.values, {price: 450000, down: 90000, apr: 6.25, years: 30, tax: 0, insurance: 0, hoa: 0, pmi: 0});
  assert.equal(P.validate('affordability', {income: '9000', debt: '0', front: '40', back: '30', costs: '0', down: '0', apr: '6', years: '30'}).errors.back, 'Usually at least the housing limit.');
  assert.equal(P.calculate('amortization', {price: '100000', down: '100000', apr: '6', years: '30'}).errors._, 'Enter a loan amount above zero (price minus down payment).');
});

function page(html = '<details class="world-tools" id="calculators"></details><section id="housing-data"></section>', url = 'https://fynxnews.com/news/real-estate') {
  const dom = new JSDOM('<!doctype html><body>' + html + '</body>', {url, runScripts: 'outside-only', pretendToBeVisual: true});
  const w = dom.window;
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.eval(fs.readFileSync(path.join(root, 'assets/js/property-calc.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(root, 'assets/js/property-tools.js'), 'utf8'));
  return w;
}

test('Calculator panel: choose a calculator, see field errors, fill an example, read results and the schedule', () => {
  const w = page(), d = w.document, details = d.getElementById('calculators');
  w.FynxPropertyTools.mountCalculators(details);
  const select = d.getElementById('ptCalc');
  assert.equal(select.options.length, 14);
  assert.match(details.querySelector('summary').textContent, /14 tools/);
  const form = details.querySelector('form');
  form.dispatchEvent(new w.Event('submit', {cancelable: true}));
  assert.equal(form.elements.price.getAttribute('aria-invalid'), 'true');
  assert.equal(d.getElementById(form.elements.price.id + '-err').textContent, 'Enter a number.');
  assert.match(details.querySelector('.pt-status').textContent, /Check the highlighted fields/);
  [...details.querySelectorAll('button')].find(b => /example/.test(b.textContent)).click();
  assert.match(details.querySelector('.pt-figures .is-lead').textContent, /Monthly payment\$2,573/);
  assert.equal(form.elements.price.hasAttribute('aria-invalid'), false);
  select.value = 'amortization'; select.dispatchEvent(new w.Event('change'));
  assert.equal(w.location.hash, '#calc-amortization');
  [...details.querySelectorAll('button')].find(b => /example/.test(b.textContent)).click();
  assert.match(details.querySelector('.pt-figures').textContent, /Interest saved by extra payments/);
  assert.ok(details.querySelectorAll('.pt-schedule tbody tr').length >= 20 && details.querySelectorAll('.pt-schedule tbody tr').length < 30);
  select.value = 'refinance'; select.dispatchEvent(new w.Event('change'));
  assert.ok(details.querySelector('input[type=checkbox][name=rollCosts]'));
  w.close();
});

test('A #calc-<id> link opens that calculator', () => {
  const w = page(undefined, 'https://fynxnews.com/news/mortgage-rates#calc-propertyTax');
  const details = w.document.getElementById('calculators');
  w.FynxPropertyTools.mountCalculators(details);
  assert.equal(details.open, true);
  assert.equal(w.document.getElementById('ptCalc').value, 'propertyTax');
  w.close();
});

test('Housing collector parses FRED CSV, refreshes series and keeps previous values when FRED fails', async () => {
  const H = require('./refresh-housing.cjs');
  assert.deepEqual(H.parseCsv('observation_date,HOUST\n2026-09-01,1197\n2026-10-01,.\n2026-11-01,1191\n2026-12-01,\n2027-01-01,1200\n2027-02-01,1201', 'HOUST').map(p => p[0]), ['2026-09-01', '2026-11-01', '2027-01-01', '2027-02-01']);
  assert.throws(() => H.parseCsv('<HTML>Forbidden</HTML>', 'HOUST'), /unexpected CSV header/);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fynx-housing-'));
  const previous = path.join(dir, 'prev.json'), out = path.join(dir, 'out.json');
  fs.writeFileSync(previous, JSON.stringify({series: {HOUST: {id: 'HOUST', label: 'Housing starts', points: [['2026-01-01', 1]], fetchedAt: '2026-01-01T00:00:00Z'}}}));
  const csv = id => 'observation_date,' + id + '\n' + Array.from({length: 12}, (_, i) => `2026-${String(i + 1).padStart(2, '0')}-01,${100 + i}`).join('\n');
  const calls = [];
  const request = async url => { calls.push(url); const id = /id=(\w+)/.exec(url)[1]; return id === 'HOUST' ? {ok: false, status: 403} : {ok: true, text: async () => csv(id)}; };
  const res = await H.refresh(out, previous, request, async () => {});
  const data = JSON.parse(fs.readFileSync(out, 'utf8'));
  assert.equal(Object.keys(data.series).length, H.SERIES.length);
  assert.equal(data.series.HOUST.stale, true, 'previous HOUST kept');
  assert.equal(data.series.MORTGAGE30US.points.length, 12);
  assert.equal(data.series.MORTGAGE30US.url, 'https://fred.stlouisfed.org/series/MORTGAGE30US');
  assert.equal(calls.filter(u => /HOUST/.test(u)).length, 3, 'three attempts before keeping old values');
  assert.ok(calls.every(u => u.startsWith('https://fred.stlouisfed.org/graph/fredgraph.csv?id=')));
  assert.equal(res.series, H.SERIES.length);
  // Fresh series (under 12 hours old) are not fetched again.
  calls.length = 0;
  await H.refresh(path.join(dir, 'out2.json'), out, request, async () => {});
  assert.deepEqual(calls.filter(u => !/HOUST/.test(u)), []);
  fs.rmSync(dir, {recursive: true, force: true});
  const packaged = JSON.parse(fs.readFileSync(path.join(root, 'assets/world/housing.json'), 'utf8'));
  assert.deepEqual(Object.keys(packaged.series).sort(), H.SERIES.map(s => s.id).sort());
  for (const s of Object.values(packaged.series)) assert.ok(s.points.length >= 3 && s.points.every(([d, v]) => /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(v)));
});

test('Housing panel shows dated national figures with changes and sources, and falls back to saved values', async () => {
  const H = require('./refresh-housing.cjs');
  const weekly = Array.from({length: 60}, (_, i) => [new Date(Date.UTC(2025, 10, 6) + i * 7 * 864e5).toISOString().slice(0, 10), 6 + i / 100]);
  const live = {fetchedAt: '2026-12-21T07:00:00Z', series: {MORTGAGE30US: {...H.SERIES[0], url: 'https://fred.stlouisfed.org/series/MORTGAGE30US', points: weekly},
    HOUST: {...H.SERIES[4], url: 'https://fred.stlouisfed.org/series/HOUST', points: [['2025-11-01', 1319], ['2026-10-01', 1282], ['2026-11-01', 1191]]}}};
  const run = async responses => {
    const w = page();
    w.fetch = async url => { const body = responses[String(url)]; return {ok: !!body, json: async () => body}; };
    await w.FynxPropertyTools.mountHousing(w.document.getElementById('housing-data'));
    return w;
  };
  let w = await run({'https://raw.githubusercontent.com/elhamamini1/FYNX-web/world-data/housing.json': live});
  let box = w.document.getElementById('housing-data');
  const cards = [...box.querySelectorAll('.pt-ind')];
  assert.equal(cards.length, 2);
  assert.match(cards[0].textContent, /30-year fixed mortgage rate6\.59%Week of/);
  assert.match(cards[0].querySelector('.pt-change').textContent, /\+0\.01 pts vs previous · \+0\.52 pts vs year earlier/);
  assert.ok(cards[0].querySelector('svg.pt-spark path'));
  assert.match(cards[1].textContent, /Housing starts1\.19MNov 2026 · annual rate/);
  assert.match(cards[1].querySelector('.pt-change').textContent, /−7\.1% vs previous · −9\.7% vs year earlier/);
  assert.equal(cards[1].querySelector('svg'), null, 'no chart from three points');
  assert.equal(cards[1].querySelector('.pt-src a').href, 'https://fred.stlouisfed.org/series/HOUST');
  assert.match(box.textContent, /Retrieved Dec 2[01], 2026/);
  w.close();
  const packaged = JSON.parse(fs.readFileSync(path.join(root, 'assets/world/housing.json'), 'utf8'));
  w = await run({'/assets/world/housing.json': packaged});
  box = w.document.getElementById('housing-data');
  assert.equal(box.querySelectorAll('.pt-ind').length, 9);
  assert.match(box.textContent, /Showing values saved on/);
  assert.match(box.textContent, /30-year fixed mortgage rate7\.15%Week of Dec 17, 2026/);
  w.close();
  w = await run({});
  assert.match(w.document.getElementById('housing-data').textContent, /Housing indicators are unavailable right now/);
  w.close();
});

test('Real Estate pages load the property tools; other sections do not', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fynx-re-'));
  for (const dir of ['assets/js', 'news', 'content/sections']) fs.mkdirSync(path.join(tmp, dir), {recursive: true});
  for (const file of ['assets/js/public-sections.js', 'assets/js/local-news.js', 'assets/js/places.js']) fs.copyFileSync(path.join(root, file), path.join(tmp, file));
  if (fs.existsSync(path.join(root, 'content/sections'))) for (const f of fs.readdirSync(path.join(root, 'content/sections'))) fs.copyFileSync(path.join(root, 'content/sections', f), path.join(tmp, 'content/sections', f));
  fs.copyFileSync(path.join(root, 'news/economics.html'), path.join(tmp, 'news/economics.html'));
  require('./build-sections.cjs').build(tmp);
  for (const slug of ['real-estate', 'mortgage-rates', 'reits', 'housing-analysis']) {
    const html = fs.readFileSync(path.join(tmp, `news/${slug}.html`), 'utf8');
    assert.match(html, /data-world-feature="property"/, slug);
    assert.ok(html.indexOf('property-calc.js') > 0 && html.indexOf('property-calc.js') < html.indexOf('property-tools.js') && html.indexOf('property-tools.js') < html.indexOf('world-features.js'), slug + ' script order');
    assert.match(html, /property-tools\.css\?v=/);
  }
  assert.doesNotMatch(fs.readFileSync(path.join(tmp, 'news/health.html'), 'utf8'), /property-tools/);
  fs.rmSync(tmp, {recursive: true, force: true});
});
