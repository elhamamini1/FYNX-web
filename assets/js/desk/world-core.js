(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.FynxWorldDesk = api; })(typeof globalThis === 'undefined' ? this : globalThis, function () {
  'use strict';
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const INDICATORS = {
    growth: {label: 'GDP growth', unit: '%', bins: [0, 2, 4, 6], what: 'How much more the economy produced than the year before, after removing inflation.', why: 'Faster growth usually lifts company sales and can push interest rates up. Shrinking output tends to hurt shares and help safer government bonds.'},
    inflation: {label: 'Inflation', unit: '%', bins: [2, 4, 7, 12], what: 'How fast consumer prices rose over the year.', why: 'High inflation often leads a central bank to raise rates, which can weigh on bonds and shares. It also eats into what savings can buy.'},
    rate: {label: 'Central bank rate', unit: '%', bins: [1, 3, 5, 8], what: 'The interest rate set by the central bank.', why: 'It feeds into mortgages, business loans and savings. When one country’s rate rises against another’s, its currency often strengthens.'},
    unemployment: {label: 'Unemployment', unit: '%', bins: [3, 5, 8, 12], what: 'The share of people who want work and cannot find it.', why: 'Rising unemployment is a common sign of a slowing economy. Very low unemployment can push wages and prices up.'},
    debt: {label: 'Government debt', unit: '% of GDP', bins: [30, 60, 90, 120], what: 'What the central government owes, compared with one year of the country’s output.', why: 'More debt means more interest to pay. Investors may ask for higher yields if they doubt a government’s finances.'},
    currentAccount: {label: 'Current account', unit: '% of GDP', bins: [-5, 0, 3, 8], what: 'Whether a country earns more from the rest of the world than it pays out.', why: 'Countries that run large deficits rely on foreign money, so their currencies can fall quickly when investors turn cautious.'}
  };
  const EURO = 'AT BE BG HR CY EE FI FR DE GR IE IT LV LT LU MT NL PT SK SI ES'.split(' ');
  const CURRENCY = {US: 'US dollar', GB: 'Pound sterling', JP: 'Japanese yen', CH: 'Swiss franc', CA: 'Canadian dollar', AU: 'Australian dollar', NZ: 'New Zealand dollar', NO: 'Norwegian krone', SE: 'Swedish krona', CN: 'Chinese yuan', IN: 'Indian rupee', KR: 'South Korean won', MX: 'Mexican peso', BR: 'Brazilian real', ZA: 'South African rand', TR: 'Turkish lira'};
  const areaOf = iso => EURO.includes(iso) ? 'XM' : iso;
  function merge(world, policy) {
    const out = {};
    for (const [iso, c] of Object.entries(world?.countries || {})) {
      const area = policy?.areas?.[areaOf(iso)], last = area?.history?.at(-1);
      out[iso] = {iso, name: c.name, region: c.region, capital: c.capital, news: c.news?.items || [], bank: area?.bank || null, currency: EURO.includes(iso) ? 'Euro' : CURRENCY[iso] || null, data: {...c.data}};
      if (last && finite(last[1])) out[iso].data.rate = {value: last[1], year: last[0]};
    }
    return out;
  }
  const bin = (key, v) => finite(v) ? INDICATORS[key].bins.filter(b => v >= b).length : null;
  const legend = key => { const b = INDICATORS[key].bins; return [`Below ${b[0]}`, ...b.slice(0, -1).map((x, i) => `${x} to ${b[i + 1]}`), `${b.at(-1)} or more`]; };
  return {INDICATORS, EURO, merge, bin, legend};
});
