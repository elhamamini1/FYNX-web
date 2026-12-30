'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {Workbook} = require('../assets/vendor/exceljs.min.js');
const {project, seek, sample, cashGrid, pasteRange, workbook} = require('../assets/js/terminal/modeling.js');
const close = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, a + ' expected ' + b);

test('MODEL links sales, depreciation, receivables, earnings and cash across periods', () => {
  const input = sample(0), years = project(input);
  assert.equal(years.length, 3);
  const [y, next, last] = years;
  close(y.sales, 1296);
  close(y.ebitda, 233.28);
  close(y.depreciation, 30);
  close(y.income, 144.96);
  close(y.ar, 1296 * 30 / 365);
  close(y.cash, 90 + 144.96 + 30 + (100 - y.ar) - 77.76);
  close(y.equity, 290 + y.income);
  close(next.depreciation, y.ppe * .1);
  close(next.opening, y.cash);
  close(last.opening, next.cash);
  close(last.sales, 1200 * 1.08 ** 3);
  for (const t of years) close(t.check, 0);
});

test('MODEL flags missing or impossible inputs and keeps negative cash visible', () => {
  for (const bad of [{margin: 101}, {sales: 0}, {days: 366}, {growth: -100}, {cash: NaN}, {ar: null}, {dep: Infinity}, {debt: '0'}]) {
    assert.equal(project({...sample(0), ...bad}), null);
  }
  const cases = [{margin: -30, cash: 0}, {days: 365, growth: -99, dep: 100}, {days: 0, debt: 0, margin: 100, tax: 100}];
  for (const changes of cases) {
    const years = project({...sample(1), ...changes});
    for (const y of years) { close(y.check, 0); assert.ok(y.tax >= 0); }
    if (changes.margin < 0) { assert.ok(years[0].cash < 0); assert.equal(years[0].tax, 0); }
  }
});

test('MODEL goal seek spans tax losses, positive income, endpoints and unattainable goals', () => {
  const v = sample(1);
  for (const [key, cases] of [['days', [0, 60, 365]], ['margin', [-100, -50, 0, 1, 40, 100]]]) {
    for (const target of cases) {
      const cash = project({...v, [key]: target})[2].cash;
      const result = seek(v, key, cash);
      close(result.value, target);
      close(project({...v, [key]: result.value})[2].cash, cash);
    }
  }
  const range = seek(v, 'days', 1e9);
  close(range.min, project({...v, days: 365})[2].cash);
  close(range.max, project({...v, days: 0})[2].cash);
  assert.equal(range.value, undefined);
  assert.equal(seek(v, 'cost', 100), null);
  assert.equal(seek(v, 'days', NaN), null);
  assert.deepEqual(v, sample(1));
});

test('MODEL exports live formulas and numeric inputs for both scenarios', async () => {
  const cases = [sample(0), {...sample(1), margin: -30, cash: 0}];
  const original = new Workbook(), loaded = new Workbook();
  workbook(original, cases);
  await loaded.xlsx.load(await original.xlsx.writeBuffer());
  assert.deepEqual(loaded.worksheets.map(s => s.name), ['Compare', 'CaseA', 'CaseB']);
  for (const [i, v] of cases.entries()) {
    const s = loaded.getWorksheet('Case' + 'AB'[i]), y = project(v);
    assert.equal(s.getCell('B9').value, v.margin);
    assert.equal(s.getCell('B4').value, v.cash);
    assert.equal(s.getCell('D16').formula, 'C16*(1+$B$8/100)');
    assert.equal(s.getCell('D18').formula, 'C34*$B$12/100');
    assert.equal(s.getCell('E25').formula, 'D30');
    assert.equal(s.getCell('E26').formula, 'D33-E33');
    assert.equal(s.getCell('E37').formula, 'D37+E23');
    assert.equal(s.getCell('E38').formula, 'E35-E36-E37');
    for (const [t, c] of Array.from('CDE').entries()) {
      for (const [row, key] of [[16,'sales'],[23,'income'],[27,'operating'],[30,'cash'],[34,'ppe'],[37,'equity']]) close(s.getCell(c + row).result, y[t][key]);
    }
  }
  assert.equal(loaded.getWorksheet('Compare').getCell('D5').formula, 'C5-B5');
  close(loaded.getWorksheet('Compare').getCell('D5').result, project(cases[1])[2].cash - project(cases[0])[2].cash);
});

test('MODEL two-variable table includes the entered case and respects the input bounds', () => {
  for (const v of [sample(0), {...sample(1), days: 365, margin: -100}, {...sample(1), days: 0, margin: 100}]) {
    const {rows, columns} = cashGrid(v);
    close(rows.find(r => r.margin === v.margin).values[columns.indexOf(v.days)], project(v)[2].cash);
    assert.ok(columns.every(d => d >= 0 && d <= 365));
    assert.ok(rows.every(row => row.margin >= -100 && row.margin <= 100));
    for (const row of rows) assert.ok(row.values[0] > row.values.at(-1));
  }
});

test('MODEL spreadsheet paste checks the entire range and rejects malformed or executable cells', () => {
  assert.deepEqual(pasteRange('8\t9\r\n18.5\t-15\r\n', 5, 0), [
    {row: 5, column: 0, value: 8}, {row: 5, column: 1, value: 9},
    {row: 6, column: 0, value: 18.5}, {row: 6, column: 1, value: -15}
  ]);
  for (const bad of ['1\t2\t3', '1\t0\n4', '1\t=2+2', '1\t', '2\n101', '1,000\t5', '8%\t3', '1'.repeat(4097)]) {
    assert.equal(pasteRange(bad, 5, 0), null);
  }
  assert.equal(pasteRange('1\t2', 1, 1), null);
  assert.equal(pasteRange('1\n2', 11, 0), null);
});
