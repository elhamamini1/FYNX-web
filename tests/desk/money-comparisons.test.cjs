'use strict';
const assert = require('node:assert/strict'), test = require('node:test');
const {readFileSync} = require('node:fs'), {resolve} = require('node:path'), {JSDOM} = require('jsdom');
const {guides, quote, locationBudget, parse} = require('../../assets/js/money/comparisons.js');
const read = file => readFileSync(resolve(__dirname, '../..', file), 'utf8');

test('insurance uses annualized payments, a single deductible, reimbursement and a payout cap', () => {
  const offer = {price: 2000, frequency: 12, fee: 5000, rate: 80, limit: 12000};
  assert.deepEqual(quote('pet', {loss: 13500}, offer), {base: 24000, paid: 6800, own: 6700, total: 30700});
  assert.equal(quote('pet', {loss: 50000}, offer).paid, 12000);
  assert.equal(quote('travel', {loss: 4000}, {...offer, frequency: undefined}).total, 6000);
  assert.equal(quote('car', {loss: 12000}, {...offer, limit: 0}).paid, 0);
  assert.equal(quote('renters', {loss: 12000}, {...offer, rate: undefined}).paid, 7000);
  assert.equal(quote('home', {loss: 12000}, {...offer, frequency: 2}).base, 4000);
  assert.equal(quote('travel', {loss: 12000}, {...offer, rate: 0}).paid, 0);
});
test('a warranty service call adds a fee even if the repair is below the limit', () => {
  const offer = {price: 60000, fee: 8000, limit: 100000};
  assert.equal(quote('warranty', {loss: 55000}, offer).total, 68000);
  assert.equal(quote('warranty', {loss: 110000}, offer).total, 78000);
});
test('term life coverage gaps and price per 1,000 keep the same term', () => {
  const offer = {price: 3000, frequency: 12, limit: 25000000};
  assert.deepEqual(quote('life', {years: 10, target: 30000000}, offer),
    {base: 36000, benefit: 25000000, unit: 144, term: 360000, gap: 5000000});
  assert.equal(quote('life', {years: 15, target: 20000000}, offer).gap, 0);
});
test('retirement comparison counts moving expenses once and allows a deficit', () => {
  const home = {income: 200000, housing: 90000, care: 30000, other: 40000, move: 600000};
  assert.deepEqual(locationBudget({years: 5}, home), {spending: 160000, month: 40000, first: -120000, total: 1800000});
  assert.equal(locationBudget({years: 2}, {...home, income: 0}).month, -160000);
});
test('an empty or malformed cost is never converted into a zero', () => {
  const amount = {amount: true, min: 0, max: 1000000000};
  for (const bad of ['', ' ', '1,0', '1e9', 'foo', '-1', 'Infinity', '5.255', '1000000001']) assert.equal(parse(bad, amount), null, bad);
  assert.equal(parse('0', amount), 0);
  assert.equal(parse('1,234.56', amount), 123456);
  assert.equal(parse('0.09', amount), 9);
  assert.equal(parse('0', {...amount, min: 0.01}), null);
  assert.equal(parse('1.5', {whole: true, min: 1, max: 80}), null);
});

function mount(file, hash) {
  const dom = new JSDOM(read('personal-finance/' + file + '.html'), {
    runScripts: 'outside-only', url: 'https://fynxnews.com/personal-finance/' + file + '#' + hash, pretendToBeVisual: true
  });
  const win = dom.window, doc = win.document;
  win.HTMLElement.prototype.scrollIntoView = () => {};
  win.TextEncoder = TextEncoder;
  for (const src of doc.querySelectorAll('script[src^="/assets/js/"]')) {
    const path = new URL(src.src).pathname.slice(1);
    if (/^assets\/js\/(?:desk\/common\.js|money\/|finance\/|property-calc\.js)/.test(path)) win.eval(read(path));
  }
  return {dom, win, doc};
}
test('each topic opens its own guide, retains drafts only on the page, and clears invalid results', t => {
  const {win, doc} = mount('insurance', 'compare-pet');
  t.after(() => win.close());
  const section = doc.querySelector('#compare');
  assert.ok(section.open);
  const fill = values => {
    const form = section.querySelector('form');
    for (const [name, value] of Object.entries(values)) form.elements[name].value = value;
    form.dispatchEvent(new win.Event('input', {bubbles: true}));
  };
  const before = JSON.stringify(win.localStorage);
  fill({loss: 6200, Aname: '<img src=x>', Aprice: 600, Afee: 500, Alimit: 10000, Arate: 80, Bprice: 950, Bfee: 150, Blimit: 10000, Brate: 100});
  assert.match(section.querySelector('[role=status]').textContent, /Offer B costs \$1,140.00 less/);
  assert.ok(!section.querySelector('img'));
  assert.equal(JSON.stringify(win.localStorage), before);
  fill({Arate: 120});
  assert.ok(!section.querySelector('table'));
  assert.equal(section.querySelector('[name=Arate]').getAttribute('aria-invalid'), 'true');
  for (const [topic, guide] of Object.entries(guides)) {
    win.history.replaceState(null, '', '#compare-' + topic);
    win.dispatchEvent(new win.HashChangeEvent('hashchange'));
    assert.equal(section.querySelector('h3').textContent, guide.title);
    assert.equal(section.querySelector('[aria-current]').hash, win.location.hash);
    assert.match(section.querySelector('p a').href, /^https:\/\/(content.naic.org|consumer.ftc.gov)\//);
    assert.equal(section.querySelector('[name=Aprice]').value, topic === 'pet' ? '600' : '');
  }
  assert.match(doc.querySelector('[data-money]').textContent, /Compare two health plans/);
});
test('retirement location link leaves the existing account calculations intact', t => {
  const {win, doc} = mount('retirement-accounts', 'locations');
  t.after(() => win.close());
  const panel = doc.querySelector('#locations');
  assert.ok(panel.open);
  assert.ok(doc.querySelector('#roth'));
  const form = panel.querySelector('form');
  for (const input of form.querySelectorAll('input')) input.value = '0';
  form.elements.years.value = '2';
  form.elements.Aincome.value = '2000';
  form.elements.Bincome.value = '2500';
  form.elements.Bmove.value = '8000';
  form.dispatchEvent(new win.Event('input'));
  assert.match(panel.textContent, /Location B leaves \$4,000.00 more/);
  panel.querySelector('button[type=button]').click();
  assert.equal(form.elements.years.value, '');
  assert.ok(!panel.querySelector('table'));
});
test('page generation injects assets once for the two comparison pages only', () => {
  const {groups, render} = require('../../scripts/build-money-pages.cjs');
  const base = read('tools/research-score.html');
  for (const page of groups[0].pages) {
    const targeted = ['personal-finance/insurance.html', 'personal-finance/retirement-accounts.html'].includes(page.file);
    for (const html of [render(base, page, groups[0]), read(page.file)]) {
      assert.equal((html.match(/money\/comparisons\.js/g) || []).length, targeted ? 1 : 0, page.file);
      assert.equal((html.match(/money-comparisons\.css/g) || []).length, targeted ? 1 : 0, page.file);
    }
  }
});
