'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');

// Recalculate from the figures in the actual article tables, independent of the renderer.
function example(slug) {
  const {sections} = require('../../content/wiki/' + slug + '.json');
  const rows = sections.find(s => s.table).table.rows;
  const prose = sections.flatMap(s => s.paragraphs).join(' ');
  return {rows, prose};
}

function value(cell) {
  assert.match(cell, /^\$?\d+(?:\.\d+)?[m%×]?$/u);
  return Number(cell.replace(/[$m%×]/gu, ''));
}

const percent = n => (100 * n).toFixed(2) + '%';
const multiple = n => n.toFixed(2) + '×';

test('Private equity ties exit proceeds to debt, the gross annual return and the carry split', () => {
  const {rows, prose} = example('private-equity');
  const [ev, debt, equity] = rows.map(row => row.slice(1).map(value));
  assert.deepEqual(equity, ev.map((price, i) => price - debt[i]));
  const [cost, proceeds, downside] = equity;
  assert.equal(ev[1] - ev[0], debt[0] - debt[1]);
  assert.equal(downside / cost, 0.5);
  assert.ok(prose.includes(multiple(proceeds / cost)));
  assert.ok(prose.includes(percent((proceeds / cost) ** (1 / 5) - 1)));
  const carry = 0.2 * (proceeds - cost);
  assert.ok(prose.includes('$' + carry + ' million of the'));
  assert.ok(prose.includes('$' + (proceeds - carry) + ' million including'));
});

test('Venture financing preserves total ownership through both issues', () => {
  const {rows, prose} = example('venture-capital');
  const holdings = rows.map(row => row.slice(1).map(value));
  const first = 100 * 2 / (8 + 2);
  assert.deepEqual(holdings[1], [0, first, first * 0.75]);
  assert.deepEqual(holdings[2], [0, 0, 25]);
  for (let i = 0; i < 3; i++) assert.equal(holdings.reduce((sum, h) => sum + h[i], 0), 100);
  const preferred = Math.max(2, 5 * first / 100);
  assert.ok(prose.includes('Founders receive $' + (5 - preferred) + ' million'));
});

test('Leveraged buyout separates debt service from exit multiple sensitivity', () => {
  const {rows, prose} = example('leveraged-buyout');
  assert.ok(prose.includes((7 / (4 + 2)).toFixed(2) + ' times'));
  for (const [exit, business, equity, moic] of rows) {
    const ev = 12 * value(exit);
    assert.equal(value(business), ev);
    assert.equal(value(equity), ev - 40);
    assert.equal(moic, multiple((ev - 40) / 40));
  }
  assert.ok(prose.includes(multiple((40 + 40) / 12)));
});

test('IRR table discounts to cost within displayed precision and both cleanup example roots solve NPV', () => {
  const {rows, prose} = example('internal-rate-of-return');
  for (const [when, proceeds, rate] of rows) {
    const years = Number(when.replace('Year ', ''));
    assert.equal(rate, percent((value(proceeds) / 40) ** (1 / years) - 1));
  }
  for (const r of [0.1, 0.2]) {
    const receipt = 230 / (1 + r);
    const cost = 132 / (1 + r) ** 2;
    assert.ok(Math.abs(-100 + receipt - cost) < 1e-10);
    assert.ok(prose.includes('$' + receipt.toFixed(2)));
    assert.ok(prose.includes('−$' + cost.toFixed(2)));
  }
});

test('MOIC includes follow-on capital and weights portfolio multiples by cost', () => {
  const {rows, prose} = example('multiple-on-invested-capital');
  for (const [remaining, total, gross] of rows) {
    assert.equal(value(total), value(remaining) + 8);
    assert.equal(gross, multiple(value(total) / (6 + 4)));
  }
  assert.ok(prose.includes(multiple((4 + 9) / (1 + 9))));
});

test('Enterprise value matches consolidated earnings after adding outside interests', () => {
  const {rows, prose} = example('enterprise-value');
  for (const i of [1, 2]) {
    const [equity, debt, cash, ev, ratio] = rows.map(row => value(row[i]));
    assert.equal(ev, equity + debt - cash);
    assert.equal(ratio, ev / 10);
  }
  assert.ok(prose.includes((value(rows[3][1]) + 5) / 10 + '×'));
});

test('EBITDA reconciles to net income and cash after investment and interest', () => {
  const {rows, prose} = example('ebitda');
  const values = rows.map(row => value(row[1]));
  const total = values.pop();
  assert.equal(total, values.reduce((sum, n) => sum + n, 0));
  assert.ok(prose.includes(100 * total / 50 + '%'));
  const [, interest, tax] = values;
  const cash = total - tax - 6 - 2 - interest;
  assert.equal(cash, -1);
  assert.ok(prose.includes('$' + -cash + ' million gap'));
});

test('FYNX corporate finance calculators reproduce the buyout, startup and IRR examples', () => {
  const finance = require('../../assets/js/finance/core.js');
  const pe = example('private-equity');
  // One possible schedule for the assumed $20m repayment, using $4m of annual cash flow.
  const buyout = finance.lbo({
    ebitda:10, entry:10, debt:6, rate:0, growth:0, capex:60, tax:0, years:5, exit:12, fees:0
  });
  assert.deepEqual([buyout.sale, buyout.rows.at(-1).owed, buyout.out], pe.rows.map(row => value(row[2])));
  assert.ok(pe.prose.includes(multiple(buyout.multiple)));
  assert.ok(pe.prose.includes(percent(buyout.irr / 100)));

  const first = finance.round({holders:[{name:'Founders',shares:8}], safes:[], pre:8, invest:2, pool:0});
  const vc = example('venture-capital');
  assert.deepEqual(first.rows.map(h => h.now), vc.rows.slice(0, 2).map(row => value(row[2])));
  assert.deepEqual(finance.exit(first.rows, 5).map(h => h.gets), [3, 2]);
  assert.deepEqual(finance.irr([-100, 230, -132]).map(Math.round), [10, 20]);
});
