'use strict';

// Same World Bank series as scripts/refresh-world-data.cjs. Monetary levels
// are in current US dollars. Percentage values are already in percent
// and need no scaling (negative values and ratios above 100 are meaningful).
const {COUNTRIES} = require('../../assets/js/places.js');
const {CURRENCY} = require('../../content/place-context.cjs');
const wdi = require('../../assets/config/market-wdi.json');
const license = 'https://creativecommons.org/licenses/by/4.0/';
function indicator(code, label, unit) {
  if (wdi.license !== 'CC BY-4.0' || !wdi.indicators.includes(code)) throw Error('Unapproved WDI series ' + code);
  return {code, label, unit, url:'https://data.worldbank.org/indicator/' + code};
}
const indicators = {
  gdp: indicator('NY.GDP.MKTP.CD', 'GDP', 'current US$'),
  gdpPerCapita: indicator('NY.GDP.PCAP.CD', 'GDP per capita', 'current US$'),
  growth: indicator('NY.GDP.MKTP.KD.ZG', 'Real GDP growth', 'annual %'),
  inflation: indicator('FP.CPI.TOTL.ZG', 'Consumer price inflation', 'annual %'),
  unemployment: indicator('SL.UEM.TOTL.ZS', 'Unemployment (ILO estimate)', '% of labor force'),
  population: indicator('SP.POP.TOTL', 'Population', 'people'),
  currentAccount: indicator('BN.CAB.XOKA.GD.ZS', 'Current account balance', '% of GDP'),
  exports: indicator('NE.EXP.GNFS.ZS', 'Exports of goods and services', '% of GDP'),
  debt: indicator('GC.DOD.TOTL.GD.ZS', 'Central government debt', '% of GDP')
};

// ISO reference currencies for economies outside the FYNX Places directory.
// One currency per profile, not a statement of exclusive legal tender.
const extra = {
  AW:'AWG', AO:'AOA', AL:'ALL', AD:'EUR', AM:'AMD', AS:'USD', AG:'XCD', AZ:'AZN',
  BI:'BIF', BJ:'XOF', BF:'XOF', BS:'BSD', BA:'BAM', BY:'BYN', BZ:'BZD', BM:'BMD',
  BB:'BBD', BN:'BND', BT:'BTN', BW:'BWP', CF:'XAF', JG:'GBP', CI:'XOF', CM:'XAF',
  CG:'XAF', KM:'KMF', CV:'CVE', CW:'XCG', KY:'KYD', CY:'EUR', DJ:'DJF', DM:'XCD',
  ER:'ERN', EE:'EUR', FJ:'FJD', FO:'DKK', FM:'USD', GA:'XAF', GE:'GEL', GI:'GIP',
  GN:'GNF', GM:'GMD', GW:'XOF', GQ:'XAF', GD:'XCD', GL:'DKK', GU:'USD', GY:'GYD',
  IM:'GBP', KG:'KGS', KI:'AUD', KN:'XCD', LA:'LAK', LR:'LRD', LY:'LYD', LC:'XCD',
  LI:'CHF', LS:'LSL', LT:'EUR', LU:'EUR', LV:'EUR', MO:'MOP', MF:'EUR', MC:'EUR',
  MD:'MDL', MG:'MGA', MV:'MVR', MH:'USD', MK:'MKD', ML:'XOF', MT:'EUR', ME:'EUR',
  MN:'MNT', MP:'USD', MZ:'MZN', MR:'MRU', MU:'MUR', MW:'MWK', NA:'NAD', NC:'XPF',
  NE:'XOF', NI:'NIO', NR:'AUD', PW:'USD', PG:'PGK', PR:'USD', PY:'PYG', PF:'XPF',
  SB:'SBD', SL:'SLE', SM:'EUR', SO:'SOS', SS:'SSP', ST:'STN', SR:'SRD', SK:'EUR',
  SI:'EUR', SZ:'SZL', SX:'XCG', SC:'SCR', TC:'USD', TD:'XAF', TG:'XOF', TJ:'TJS',
  TM:'TMT', TL:'USD', TO:'TOP', TT:'TTD', TV:'AUD', UZ:'UZS', VC:'XCD', VG:'USD',
  VI:'USD', VU:'VUV', WS:'WST', XK:'EUR', ZM:'ZMW', VA:'EUR'
};
const places = new Map(COUNTRIES.map(c => [c.iso2, c]));
const names = {
  BS:'The Bahamas', CG:'Republic of the Congo', CI:'Côte d’Ivoire', CW:'Curaçao',
  FM:'Micronesia', GM:'The Gambia', KG:'Kyrgyzstan', LA:'Laos', MO:'Macao',
  NR:'Nauru', PR:'Puerto Rico', SK:'Slovakia', SO:'Somalia', ST:'São Tomé and Príncipe',
  TR:'Türkiye', VI:'US Virgin Islands'
};
// Administrative seats and changes since the WDI profile text was written.
const capitals = {
  BI:'Gitega', GQ:'Ciudad de la Paz', PW:'Ngerulmud', BO:'Sucre / La Paz',
  LK:'Sri Jayawardenepura Kotte / Colombo', UA:'Kyiv', NC:'Nouméa', NR:'Yaren (administrative center)'
};

// Representative map points from the FYNX World city index (GeoNames,
// CC BY 4.0) when WDI has no coordinates. JG uses St Helier, Jersey.
const markers = {
  CW:[12.12246,-68.88641], GI:[36.14474,-5.35257], JG:[49.18804,-2.10491],
  MF:[18.06819,-63.08302], PS:[31.89964,35.20422], SX:[18.026,-63.04582],
  TW:[25.05306,121.52639], VA:[41.90268,12.45414]
};
const metadata = {
  url:'https://api.worldbank.org/v2/country?format=json&per_page=400',
  currencies:'https://api.worldbank.org/v2/sources/2/country/all/metadata?format=json&per_page=10000',
  geonames:'https://www.geonames.org/',
  bank:'https://datatopics.worldbank.org/world-development-indicators/'
};

function profiles(snapshot) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(snapshot.retrieved) ||
      new Date(snapshot.retrieved).toISOString().slice(0, 10) !== snapshot.retrieved) throw Error('Invalid atlas date');
  const year = Number(snapshot.retrieved.slice(0, 4));
  const rows = [];
  const data = {
    TW:{iso3:'TWN',region:'East Asia & Pacific',capital:places.get('TW').capital,values:{}},
    VA:{name:'Vatican City',iso3:'VAT',region:'Europe & Central Asia',capital:'Vatican City',values:{}},
    ...snapshot.countries
  };
  for (const [code, raw] of Object.entries(data)) {
    const currency = CURRENCY[code] || extra[code];
    if (!/^[A-Z]{2}$/.test(code) || !currency || !/^[A-Z]{3}$/.test(raw.iso3)) throw Error('Unknown atlas code ' + code);
    const [lat, lon] = markers[code] || [raw.lat, raw.lon];
    if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lon) || Math.abs(lon) > 180) {
      throw Error('Invalid atlas coordinates ' + code);
    }
    const values = {};
    for (const [key, [value, date]] of Object.entries(raw.values)) {
      if (!Object.hasOwn(indicators, key) || !Number.isFinite(value) || !Number.isInteger(date) ||
        date < year - 4 || date > year) throw Error('Invalid atlas observation ' + code + ' ' + key);
      values[key] = {value, year:date};
    }
    rows.push({
      name:names[code] || places.get(code)?.name || raw.name, code, iso3:raw.iso3, lat, lon,
      region:raw.region, income:raw.income || null, currency, capital:capitals[code] || raw.capital || null,
      indicators:values
    });
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name, 'en'));
}
const snapshot = () => require('../../content/wiki-atlas.json');
module.exports = {
  countries:() => profiles(snapshot()), indicators, get retrieved() { return snapshot().retrieved; },
  license, metadata, profiles
};
