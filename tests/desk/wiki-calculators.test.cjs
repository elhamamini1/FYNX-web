'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const {JSDOM} = require('jsdom');
const F = require('../../assets/js/finance/core.js');
const read = file => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' versus ' + expected);

test('single future payment discounts back to its principal, including zero and negative rates', () => {
  const pv = (amount, rate, years) => F.lumpSum({known: 'future', amount, rate, years});
  near(pv(1210, 10, 2).present, 1000);
  near(pv(81, -10, 2).present, 100);
  near(pv(100, 5, 0).present, 100);
  near(pv(100, 0, 50).present, 100);
  for (const rate of [-8, 0, 5, 12]) {
    const future = F.lumpSum({known: 'present', amount: 1400, rate, years: 5}).future;
    near(pv(future, rate, 5).present, F.npv(rate, [0, 0, 0, 0, 0, future]));
  }
  assert.ok(pv(1, -100, 2).error);
  assert.ok(pv(1, 100, 80).error);
  assert.ok(pv(1, 10, 1.5).error);
});
test('holding-period return includes retained cash exactly once, and a total loss remains a loss', () => {
  const calc = (ending, years = 2) => F.holdingGrowth({cost: 100, ending, distributions: 0, years});
  near(calc(121).roi, 21);
  near(calc(121).cagr, 10);
  near(calc(0).cagr, -100);
  near(calc(81).cagr, -10);
  near(calc(110, 0.5).cagr, 21);
  near(F.holdingGrowth({cost: 50, ending: 48, distributions: 3, years: 1}).roi, 2);
  assert.ok(calc(121, 0).error);
  assert.ok(calc(-1).error);
  assert.ok(calc(Infinity).error);
});
test('equal periodic outlay includes fees and accumulates fractional shares without intermediate rounding', () => {
  const run = (prices, fee = 1) => F.averageCost({budget: 101, fee, prices: prices.map(price => ({price}))});
  const r = run([100, 50, 80]);
  near(r.shares, 4.25);
  near(r.cost, 303 / 4.25);
  near(r.fees, 3);
  near(r.gain, 37);
  near(r.rows[1].value, 150);
  near(run([90, 90]).gain, -2);
  assert.ok(run([100, 0]).error);
  assert.ok(run([40, 50], 101).error);
  assert.ok(run([10]).error);
});
test('gross pay conversion separates paid weeks from calendar months', () => {
  const calc = (amount, basis, weeks = 48) => F.salary({amount, basis, hours: 40, weeks});
  for (const v of [calc(25, 'hour'), calc(1000, 'week'), calc(4000, 'month'), calc(48000, 'year')])
    assert.deepEqual(v, {annual: 48000, monthly: 4000, weekly: 1000, hourly: 25});
  assert.ok(calc(25, 'hour', 0).error);
  assert.ok(calc(25, 'day').error);
  assert.ok(calc(Number.MAX_VALUE, 'hour').error);
});
test('working capital, operating returns, enterprise bridge and leverage handle losses and undefined ratios', () => {
  assert.deepEqual(F.liquidity({assets: 1000, liabilities: 2000}), {working: -1000, current: 0.5});
  assert.deepEqual(F.liquidity({assets: 1000, liabilities: 0}), {working: 1000, current: null});
  const v = {sales: 1000, ebit: 160, da: 40, net: 100, tax: 25, assets: 1250, invested: 800};
  assert.deepEqual(F.profitability(v), {nopat: 120, ebitda: 200, operating: 16, margin: 10, roa: 8, roic: 15});
  assert.equal(F.profitability({...v, invested: -10}).roic, null);
  assert.equal(F.profitability({...v, ebit: -90}).nopat, -90);
  assert.ok(F.profitability({...v, assets: 0}).error);
  const e = {common: 1000, debt: 300, preferred: 25, minority: 5, cash: 350, equity: 500, assets: 1200};
  assert.deepEqual(F.enterprise(e), {netDebt: -50, ev: 980, debtRatio: 25, leverage: 0.6});
  assert.equal(F.enterprise({...e, equity: 0}).leverage, null);
  assert.ok(F.enterprise({...e, cash: 1300}).error);
  assert.ok(F.enterprise({...e, equity: Number.MIN_VALUE}).error);
  assert.ok(F.profitability({...v, invested: Number.MIN_VALUE}).error);
  assert.ok(F.liquidity({assets: 1, liabilities: Number.MIN_VALUE}).error);
});

function mount(t, url, app) {
  const html = read(url + '.html');
  const {window: w} = new JSDOM(html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ''), {
    url: 'https://fynxnews.com/' + url, runScripts: 'outside-only', pretendToBeVisual: true
  });
  t.after(() => w.close());
  w.fetch = async () => { throw Error('Offline'); };
  const files = ['property-calc', 'desk/common', 'money/core', 'money/store', 'money/ui', 'finance/core',
    ...(html.includes('/assets/js/finance/more.js') ? ['finance/more'] : []),
    ...(!app ? ['money/pages'] : ['finance/workspace', 'finance/' + app])];
  for (const f of files) {
    assert.ok(html.includes('/assets/js/' + f + '.js'), f);
    w.eval(read('assets/js/' + f + '.js'));
  }
  return w;
}

for (const [url, app, cases] of [
  ['tools/performance-analytics', 'markets', [['growth', 'cost', 0, /21[.]00%/], ['dca', 'fee', 200, /Average cost/]]],
  ['corporate-finance/investment-appraisal', 'corporate', [['discount', 'years', 2.5, /1,000/]]],
  ['corporate-finance/working-capital', 'corporate', [['liquidity', 'assets', -1, /70,000/]]],
  ['corporate-finance/company-valuation', 'corporate', [['profitability', 'sales', 0, /15[.]00%/], ['enterprise', 'cash', 2000, /1,180/]]],
  ['personal-finance/income-and-expenses', null, [['salary', 'weeks', 0, /52,000/]]]
]) test(url + ' mounts its calculator sections, clears bad results and recovers', t => {
  const w = mount(t, url, app);
  for (const [id, key, bad, expected] of cases) {
    const block = w.document.getElementById(id), form = block.querySelector('form');
    const field = form.elements[key], initial = field.value;
    assert.match(block.querySelector('.mn-figures').textContent, expected);
    form.set(key, String(bad));
    assert.equal(block.querySelector('.mn-figures'), null);
    assert.ok(block.querySelector('.mn-error:not([hidden]), .notice'));
    if (app) assert.equal([...block.querySelectorAll('button')].find(b => b.textContent === 'Save this scenario').disabled, true);
    form.set(key, initial);
    assert.match(block.querySelector('.mn-figures').textContent, expected);
    if (id === 'salary') {
      form.set('amount', '107.523');
      assert.ok(!JSON.stringify(w.localStorage).includes('107.523'));
    }
    if (id === 'dca') {
      form.load({prices: '[{"price":"40"},{"price":"0"}]'});
      assert.equal(block.querySelector('.mn-figures'), null);
      form.load({prices: '[{"price":"40"},{"price":"50"}]'});
      assert.equal(block.querySelectorAll('.mn-chart table tbody tr').length, 2);
    }
  }
});
test('calculator directory reveals embedded tools by name or acronym without replacing existing cards', t => {
  const {window: w} = new JSDOM(read('calculator.html'), {runScripts: 'outside-only'});
  t.after(() => w.close());
  const d = w.document, input = d.getElementById('searchInput'), shortcuts = d.getElementById('financeShortcuts');
  const before = d.querySelectorAll('#toolsGrid article').length;
  w.eval([...d.scripts].find(s => s.textContent.includes('const tools = [')).textContent);
  assert.equal(shortcuts.querySelectorAll('a').length, 33);
  for (const [query, end] of Object.entries({
    'CD ladder': '#cd-ladder', 'Compound interest': '/tools/compound', 'Simple interest': '#simple-interest',
    'Savings goals': '/personal-finance/savings-goals', 'Emergency fund planning': '/personal-finance/savings-goals',
    'Debt repayment': '/personal-finance/debt-planner', 'Debt-to-income ratio': '/personal-finance/debt-planner',
    'Net worth': '/personal-finance/net-worth', 'Loan payments': '/personal-finance/loan-calculator',
    'Loan amortization': '/personal-finance/loan-calculator', 'Credit card repayment': '/personal-finance/debt-planner',
    'Mortgage payments': '#calc-mortgage', 'Mortgage affordability': '#calc-affordability',
    'Mortgage refinancing': '#calc-refinance', 'Rent versus buy': '#calc-rentVsBuy',
    'Retirement planning': '/tools/retirement', 'Inflation': '/tools/compound',
    'Salary conversion': '#salary', 'Time value of money': '#discount',
    'Return on investment': '#growth', 'Annualized returns': '#growth',
    'CAGR': '#growth', 'Dividend yield': '#dividend',
    'Dividend reinvestment': '#income-form', 'Dollar-cost averaging': '#dca',
    'Investment growth': '/tools/compound', 'Portfolio returns': '#portfolio',
    'Portfolio allocation': '/personal-finance/investment-allocation', 'Portfolio risk': '#portfolio',
    'Sharpe ratio': '#returns', 'Sortino ratio': '#returns',
    'Maximum drawdown': '#returns', 'Bond yield': '#bond',
    'Yield to maturity': '#bond', 'Bond duration': '#bond',
    'Options payoff': '/tools/options', 'DCF': '#dcf',
    'WACC': '#wacc', 'NPV': '#npv',
    'IRR': '#npv', 'ROE': '#dividend',
    'ROA': '#profitability', 'ROIC': '#profitability',
    'EBITDA': '#profitability', 'Enterprise value': '#enterprise',
    'Working capital': '#liquidity', 'Debt ratios': '#enterprise',
    'Profit margins': '#profitability', 'Present value': '#discount',
    'Future value': '#discount', 'Financial break-even analysis': '#operating',
    'Business valuation': '#dcf', 'Capital gains estimate': '#calc-gains',
    'Currency exchange': '/tools/currency', 'hourly wage': '#salary',
    'CAGR calculator': '#growth', 'dollar cost averaging': '#dca',
    'ROI': '#growth', 'mortgage refinance': '#calc-refinance',
    'DTI': '/debt-planner', 'drip': '#income-form'
  })) {
    input.value = query;
    input.dispatchEvent(new w.Event('input'));
    assert.equal(shortcuts.open, true, query);
    assert.ok(shortcuts.querySelector('a:not([hidden])[href$="' + end + '"]'), query);
    assert.ok(d.getElementById('toolsEmpty').hidden);
  }
  d.getElementById('clearSearch').click();
  assert.equal(shortcuts.open, false);
  assert.equal(d.querySelectorAll('#toolsGrid article').length, before);
});

test('whole-unit break-even rounds up and excludes nonpositive contribution', t => {
  const w = mount(t, 'corporate-finance/leverage', 'corporate');
  const section = w.document.getElementById('operating'), form = section.querySelector('form');
  const figures = () => section.querySelector('.mn-figures')?.textContent;
  form.load({fixed: '100', interest: '1', price: '15', variable: '5'});
  assert.match(figures(), /11 units/); // 10 units cover operating costs but leave $1 interest unpaid.
  assert.match(figures(), /10 without/);
  assert.match(figures(), /33.33%/);
  assert.match(figures(), /66.67%/);
  form.load({fixed: '0.30', interest:'0', price:'0.30', variable:'0.20'});
  assert.match(figures(), /3 units/);
  form.set('price','0.20');
  assert.equal(figures(),undefined);
});
test('existing dividend, book return and downside metrics match the directory labels', () => {
  const {income} = require('../../assets/js/desk/investing-core.js');
  const plan = {amount: 1000, monthly: 0, yield: 5, price: 0, tax: 0, growth: 0, years: 2};
  near(income({...plan, reinvest: true}).total, 1102.5);
  near(income({...plan, reinvest: false}).total, 1100);
  const company = F.payout({earnings: 60, dividends: 20, buybacks: 0, freeCash: 80, equity: 400, shares: 10, price: 50});
  near(company.yield, 4);
  near(company.roe, 15);
  near(F.performance([.04, -.02], {periods: 1, free: 0}).sortino, .01 / Math.sqrt(.02 ** 2 / 2));
});

test('CD ladder allocates all cents, groups matching dates and stops at first maturity for each CD', t => {
  const w = mount(t, 'personal-finance/deposit-calculator', null);
  const node = w.document.querySelector('#cd-ladder'), form = node.querySelector('form');
  const rows = () => [...node.querySelectorAll('[role=status] tbody tr')].map(row => [...row.cells].map(c => c.textContent));
  const cds = [{months: 12, apy: 10}, {months: 1, apy: 0}, {months: 12, apy: 0}];
  form.load({start:'2024-01-31', total:'100.00', cds:JSON.stringify(cds)});
  assert.deepEqual(rows(), [
    ['Feb 29, 2024', '$33.33', '2', '$33.33', '$0.00'],
    ['Jan 31, 2025', '$70.00', '1, 3', '$66.67', '$3.33']
  ]);
  assert.match(node.querySelector('.mn-figures').textContent, /\$103\.33/);
  form.load({total:'200', cds:JSON.stringify([{months: 6, apy: 21}, {months: 6, apy: 0}])});
  assert.deepEqual(rows(), [['Jul 31, 2024', '$210.00', '1, 2', '$200.00', '$10.00']]);
  assert.match(node.textContent, /All CDs mature together/);
  assert.equal(w.FynxMoneyUI.store.list('deposits').length, 0);
});

test('CD ladder clears stale schedules and export controls for bad inputs and recovers', t => {
  const w = mount(t, 'personal-finance/deposit-calculator', null);
  const node = w.document.querySelector('#cd-ladder'), form = node.querySelector('form');
  const base = {start:'2024-01-01', total:'10000', cds:JSON.stringify([{months:1, apy:3}, {months:12, apy:4}])};
  const grids = [[{months: 1, apy: 0}], ...[{months:1.5}, {months:0}, {months:121}, {apy:-1}, {apy:''}, {apy:101}]
    .map(changes => [{months:3, apy:3}, {months:12, apy:4, ...changes}])];
  for (const data of [{total:'0.001'}, {total:'0.01'}, {total:'4.789'}, {start:'2023-02-29'},
    ...grids.map(rows => ({cds: JSON.stringify(rows)}))]) {
    form.load({...base, ...data});
    assert.equal(node.querySelector('[role=status] table'), null);
    assert.equal(node.querySelector('[role=status] button'), null);
    form.load(base);
    assert.ok(node.querySelector('[role=status] table'));
  }
});
