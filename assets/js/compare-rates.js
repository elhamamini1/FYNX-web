/* The comparison desk and home page use the same dated base APYs. On each
 * update review provider links, term and minimums in compare.js together. */
(function (root) {
  'use strict';
  const checked = 'Dec 29, 2026 ET';
  const start = Date.parse('2026-12-29T00:00:00-05:00'), expires = start + 7 * 86400000;
  const ratesValid = (now = Date.now()) => now >= start && now < expires;
  const rates = {
    savings: {marcus: 3.75, sallie: 4.10, bask: 4.05},
    'money-market': {sallie: 3.70},
    cd: {
      marcus: {18: 4.70},
      sallie: {12: 4.65, 15: 4.85, 18: 4.85, 36: 4.85, 60: 5.00},
      bask: {6: 4.20, 12: 4.50, 18: 4.00, 24: 4.30}
    }
  };
  function rateFor(key, provider, months, now) {
    if (!ratesValid(now) || !Object.hasOwn(rates, key)) return undefined;
    const quoted = rates[key][provider.id];
    const apy = key === 'cd' ? quoted?.[months] : quoted;
    return Number.isFinite(apy) ? apy : undefined;
  }
  const api = {checked, start, expires, ratesValid, rateFor, terms: id => Object.keys(rates.cd[id] || {})};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FynxCompareRates = api;
})(globalThis);
