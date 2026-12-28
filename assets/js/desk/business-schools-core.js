/* College Scorecard CIP 52.02. Keep outcomes, populations and user-entered offers separate. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FynxBusinessSchools = api;
})(globalThis, function () {
  'use strict';
  const cohorts = {1: '2020–21 and 2021–22', 4: '2017–18 and 2018–19', 5: '2016–17 and 2017–18', 7: '2014–15 and 2015–16'};
  const types = ['', 'Public', 'Private nonprofit', 'Private for-profit'];
  const expenses = ['Tuition and required fees', 'Grants and scholarships', 'Extra living costs', 'Earnings forgone'];
  const fold = value => String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, ' ').toLowerCase().trim();
  const finite = Number.isFinite;
  function read(data, degree, year) {
    if (data?.version !== 1 || data.cip !== '5202' || !Array.isArray(data[degree]) || !data[degree].length ||
        data.years?.join(',') !== '1,4,5,7' || !data.years.includes(year)) throw Error('Unexpected release');
    const i = 8 + 2 * data.years.indexOf(year);
    return data[degree].map(row => {
      const [id, ope, name, city, state, type, debt, borrowers] = row;
      if (row.length !== 16 || !/^\d+$/.test(id) || !/^\d{6}$/.test(ope) || !name || !types[type] ||
          row.slice(6).some(v => v !== 'PS' && v !== null && !(Number.isInteger(v) && v >= 0))) throw Error('Malformed outcome record');
      return {id, ope, degree, year, name, city, state, type, debt, borrowers, earn: row[i], count: row[i + 1],
        search: fold([name, city, state, id, ope].join(' '))};
    });
  }
  function filter(rows, {query = '', state = '', type = '', minimum = 0, sort = 'name'} = {}) {
    const words = fold(query).split(' ');
    return rows.filter(r => (!state || r.state === state) && (!type || r.type === +type) &&
      (!+minimum || (finite(r.earn) && (+minimum === 1 || (finite(r.count) && r.count >= +minimum)))) &&
      words.every(w => r.search.includes(w))).sort((a, b) => {
      if (['earn', 'debt', 'count'].includes(sort)) {
        const x = a[sort], y = b[sort];
        if (finite(x) !== finite(y)) return finite(x) ? -1 : 1;
        if (finite(x) && x !== y) return sort === 'debt' ? x - y : y - x;
      }
      return a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id);
    });
  }
  // Costs are for the entire program in today's dollars. No historical averages fill blank offers.
  function offer(inputs) {
    if (!inputs || inputs[0] === '' || inputs[0] == null) return null;
    const cents = expenses.map((_, i) => {
      const s = String(inputs[i] ?? '').trim();
      if (!s && i) return 0;
      if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(s)) return NaN;
      return Math.round(Number(s.replaceAll(',', '')) * 100);
    });
    if (!cents.every(n => Number.isSafeInteger(n) && n <= 1e11)) return {error: 'Use nonnegative amounts up to $1 billion, with at most two decimal places.'};
    const [tuition, aid, living, lost] = cents;
    const cash = Math.max(0, tuition + living - aid);
    return {values: cents.map(v => v / 100), cash: cash / 100, total: (cash + lost) / 100};
  }
  return {cohorts, types, expenses, read, filter, offer};
});
