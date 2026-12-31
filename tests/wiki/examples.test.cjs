'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');

function readExample(slug) {
  const {sections} = require('../../content/wiki/' + slug + '.json');
  const prose = sections.flatMap(section => section.paragraphs).join(' ');
  const rows = sections.find(section => section.table).table.rows;
  function includes(...values) {
    for (const value of values) assert.ok(prose.includes(value), slug + ' missing ' + value);
  }
  return {rows, includes};
}
const dollars = (amount, places = 0) => amount.toLocaleString('en-US', {
  style:'currency', currency:'USD', minimumFractionDigits:places, maximumFractionDigits:places
}).replace('-', '−');

test('Compound interest keeps half cents until display and compares quarterly and annual balances', () => {
  const {rows, includes} = readExample('compound-interest');
  const principal = 1000;
  const rate = 0.05;
  let balance = principal;
  assert.equal(rows.length, 3);
  for (const [i, row] of rows.entries()) {
    const interest = balance * rate;
    assert.deepEqual(row, [String(i + 1), dollars(balance, 2), dollars(interest, 2), dollars(balance + interest, 2)]);
    balance += interest;
  }
  const quarterly = principal * (1 + rate / 4) ** (4 * rows.length);
  const simple = principal + rows.length * principal * rate;
  includes(dollars(principal), dollars(balance, 3), dollars(simple), dollars(quarterly, 2), dollars(quarterly - balance, 2));
});

test('Inflation rates use the preceding index and compound to the reported basket cost', () => {
  const {rows, includes} = readExample('inflation');
  const levels = rows.map(row => Number(row[1]));
  assert.deepEqual(levels, [250, 260, 265.2]);
  for (const [i, level] of levels.entries()) {
    if (i) assert.equal(rows[i][2], ((level / levels[i - 1] - 1) * 100).toFixed(0) + '%');
  }
  const basket = 100 * levels.at(-1) / levels[0];
  const payment = 100 * 1.03 ** 2;
  assert.equal(Math.round((payment - basket) * 100), 1);
  includes('3%', dollars(basket, 2), dollars(payment, 2));
});

test('Profit margins use net sales while markup uses cost and profit growth uses prior net income', () => {
  const {rows, includes} = readExample('profit-margin');
  const sales = 500000;
  const costs = [300000, 140000, 20000];
  includes(...[sales,...costs].map(n => dollars(n)));
  let profit = sales;
  for (const [i, name] of ['Gross','Operating','Net'].entries()) {
    profit -= costs[i];
    assert.deepEqual(rows[i], [name, dollars(profit), 100 * profit / sales + '%']);
  }
  const next = 42000, revenue = 600000;
  includes(dollars(next), dollars(revenue), 100 * (next - profit) / profit + '%', 100 * next / revenue + '%');
  includes('$60', '$100', (100 * (100 - 60) / 60).toFixed(1) + '%');
});

test('Brokerage margin returns are on the initial equity, with a separate financing cost', () => {
  const {rows, includes} = readExample('brokerage-margin');
  const loan = 4000, cash = 6000;
  includes(dollars(loan), dollars(cash), '8%');
  for (const [i, change] of [-1000,0,1000].entries()) {
    const value = cash + loan + change;
    const percent = change ? (change > 0 ? '+' : '−') + (100 * Math.abs(change) / cash).toFixed(1) : '0';
    assert.deepEqual(rows[i], [dollars(value), dollars(value - loan), percent + '%']);
  }
  const interest = loan * 0.08;
  const gain = 11000 - loan - cash - interest;
  includes(dollars(interest), dollars(gain), (100 * gain / cash).toFixed(1) + '%');
});

test('Futures margin shows a smaller maintenance shortfall than the initial-margin top-up', () => {
  const {rows, includes} = readExample('futures-margin');
  const initial = 1000, maintenance = 925, perPoint = 50;
  includes(dollars(initial), dollars(maintenance), dollars(perPoint));
  assert.equal(rows.length, 3);
  for (const [points, row] of rows.entries()) {
    const balance = initial - points * perPoint;
    assert.deepEqual(row.slice(1), [dollars(balance), dollars(balance - maintenance)]);
  }
  const end = initial - 2 * perPoint;
  includes(dollars(maintenance - end) + ' below', dollars(initial - end), dollars(975), dollars(initial - 975));
});
