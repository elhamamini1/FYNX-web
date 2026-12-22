/* Retirement projection in decimal arithmetic (decimal.js). One step per year of age:
 * saving years add growth, then that year's contributions; retirement years take the year's spending first, then grow. */
(function (root, factory) { const api = factory(typeof module === 'object' && module.exports ? require('../../vendor/decimal.js') : root.Decimal); if (typeof module === 'object' && module.exports) module.exports = api; else root.FynxRetirement = api; })(typeof globalThis === 'undefined' ? this : globalThis, function (Lib) {
  'use strict';
  const Decimal = (Lib.Decimal || Lib).clone({precision: 34});
  const FIELDS = {age: ['Your age now', 18, 100], retireAge: ['Retirement age', 18, 100], endAge: ['Plan until age', 19, 120], savings: ['Savings today', 0, 1e12], monthly: ['Monthly saving', 0, 1e9], raise: ['Yearly rise in saving', 0, 50], growth: ['Return while saving', -50, 50], growthLater: ['Return in retirement', -50, 50], inflation: ['Inflation', 0, 50], spending: ['Yearly spending', 0, 1e10], income: ['Yearly Social Security or pension', 0, 1e10], incomeAge: ['Age that income starts', 18, 120]};
  function check(i) {
    for (const [k, [label, min, max]] of Object.entries(FIELDS)) { const v = i[k]; if (typeof v !== 'number' || !Number.isFinite(v)) return `${label}: enter a number.`; if (v < min || v > max) return `${label}: use a value from ${min} to ${max}.`; }
    for (const k of ['age', 'retireAge', 'endAge', 'incomeAge']) if (!Number.isInteger(i[k])) return `${FIELDS[k][0]}: use whole years.`;
    if (i.retireAge < i.age) return 'Retirement age cannot be below your age now.'; if (i.endAge <= i.retireAge) return 'Plan until an age after retirement.';
    return null;
  }
  function project(i) {
    const error = check(i); if (error) return {error};
    const D = v => new Decimal(v), rate = v => D(v).div(100).plus(1), inf = rate(i.inflation), rows = []; let balance = D(i.savings), saving = D(i.monthly).times(12), lastsUntil = null, first = null, shortfall = D(0), atRetirement = null;
    for (let age = i.age; age < i.endAge; age++) {
      const years = age - i.age, prices = inf.pow(years);
      if (age === i.retireAge) atRetirement = {nominal: balance.toNumber(), real: balance.div(prices).toNumber()};
      if (age < i.retireAge) { balance = balance.times(rate(i.growth)).plus(saving); saving = saving.times(rate(i.raise)); }
      else {
        const spend = D(i.spending).times(prices), income = age >= i.incomeAge ? D(i.income).times(prices) : D(0), need = Decimal.max(0, spend.minus(income));
        if (first === null) first = balance.gt(0) ? need.div(balance).times(100).toNumber() : null;
        if (need.gt(balance)) { if (lastsUntil === null) lastsUntil = age; shortfall = shortfall.plus(need.minus(balance).div(prices)); balance = D(0); }
        else balance = balance.minus(need).times(rate(i.growthLater));
      }
      rows.push({age: age + 1, nominal: balance.toNumber(), real: balance.div(inf.pow(years + 1)).toNumber()});
    }
    return {rows, atRetirement, withdrawalRate: first, lastsUntil, shortfallToday: shortfall.toNumber(), left: rows.at(-1)};
  }
  // The same plan with weaker returns, higher inflation, or one change the saver controls.
  function scenarios(i) {
    const list = [['Your numbers', {}], ['Returns 2 points lower', {growth: i.growth - 2, growthLater: i.growthLater - 2}], ['Inflation 1 point higher', {inflation: i.inflation + 1}], ['Retire 2 years later', {retireAge: i.retireAge + 2}], ['Spend 10% less', {spending: i.spending * .9}]];
    return list.map(([label, change]) => ({label, ...project({...i, ...change})})).filter(r => !r.error);
  }
  return {FIELDS, check, project, scenarios};
});
