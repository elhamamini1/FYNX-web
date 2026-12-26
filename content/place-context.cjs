'use strict';
/* What the build adds to the state, country and region pages besides the live panels: neighbors and currencies.
 * Yearly and monthly figures are in place-facts.json (scripts/refresh-place-facts.cjs). */
// Land and river borders, by postal code. Alaska and Hawaii have none.
const BORDERS = {AL: 'FL GA MS TN', AK: '', AZ: 'CA CO NV NM UT', AR: 'LA MS MO OK TN TX', CA: 'AZ NV OR', CO: 'AZ KS NE NM OK UT WY', CT: 'MA NY RI', DE: 'MD NJ PA', FL: 'AL GA', GA: 'AL FL NC SC TN', HI: '',
  ID: 'MT NV OR UT WA WY', IL: 'IN IA KY MO WI', IN: 'IL KY MI OH', IA: 'IL MN MO NE SD WI', KS: 'CO MO NE OK', KY: 'IL IN MO OH TN VA WV', LA: 'AR MS TX', ME: 'NH', MD: 'DE PA VA WV', MA: 'CT NH NY RI VT', MI: 'IN OH WI',
  MN: 'IA ND SD WI', MS: 'AL AR LA TN', MO: 'AR IL IA KS KY NE OK TN', MT: 'ID ND SD WY', NE: 'CO IA KS MO SD WY', NV: 'AZ CA ID OR UT', NH: 'ME MA VT', NJ: 'DE NY PA', NM: 'AZ CO OK TX UT', NY: 'CT MA NJ PA VT', NC: 'GA SC TN VA',
  ND: 'MN MT SD', OH: 'IN KY MI PA WV', OK: 'AR CO KS MO NM TX', OR: 'CA ID NV WA', PA: 'DE MD NJ NY OH WV', RI: 'CT MA', SC: 'GA NC', SD: 'IA MN MT NE ND WY', TN: 'AL AR GA KY MS MO NC VA', TX: 'AR LA NM OK', UT: 'AZ CO ID NV NM WY',
  VT: 'MA NH NY', VA: 'KY MD NC TN WV', WA: 'ID OR', WV: 'KY MD OH PA VA', WI: 'IL IA MI MN', WY: 'CO ID MT NE SD UT'};
// ISO 4217 codes. Panama also uses the balboa, and Zimbabwe the US dollar, beside the one listed.
const CURRENCY = {US: 'USD', GB: 'GBP', CA: 'CAD', IN: 'INR', JP: 'JPY', AU: 'AUD', CN: 'CNY', HK: 'HKD', TW: 'TWD', KR: 'KRW', KP: 'KPW', ID: 'IDR', MY: 'MYR', SG: 'SGD', TH: 'THB', VN: 'VND', PH: 'PHP', PK: 'PKR', BD: 'BDT', LK: 'LKR', NP: 'NPR', AF: 'AFN',
  MM: 'MMK', KH: 'KHR', KZ: 'KZT', NZ: 'NZD', DE: 'EUR', FR: 'EUR', IT: 'EUR', ES: 'EUR', PT: 'EUR', NL: 'EUR', BE: 'EUR', CH: 'CHF', AT: 'EUR', IE: 'EUR', SE: 'SEK', NO: 'NOK', DK: 'DKK', FI: 'EUR', PL: 'PLN', CZ: 'CZK', HU: 'HUF', RO: 'RON', BG: 'EUR',
  GR: 'EUR', HR: 'EUR', RS: 'RSD', IS: 'ISK', UA: 'UAH', RU: 'RUB', TR: 'TRY', IL: 'ILS', PS: 'ILS', SA: 'SAR', AE: 'AED', QA: 'QAR', KW: 'KWD', OM: 'OMR', BH: 'BHD', IR: 'IRR', IQ: 'IQD', JO: 'JOD', LB: 'LBP', SY: 'SYP', YE: 'YER', EG: 'EGP', ZA: 'ZAR',
  NG: 'NGN', KE: 'KES', ET: 'ETB', GH: 'GHS', MA: 'MAD', DZ: 'DZD', TN: 'TND', TZ: 'TZS', UG: 'UGX', RW: 'RWF', CD: 'CDF', SD: 'SDG', SN: 'XOF', ZW: 'ZWG', MX: 'MXN', BR: 'BRL', AR: 'ARS', CO: 'COP', CL: 'CLP', PE: 'PEN', VE: 'VES', EC: 'USD', BO: 'BOB',
  UY: 'UYU', CU: 'CUP', DO: 'DOP', HT: 'HTG', JM: 'JMD', PA: 'USD', CR: 'CRC', GT: 'GTQ', SV: 'USD', HN: 'HNL'};
const NAMES = {ZWG: 'Zimbabwe Gold'}, display = new Intl.DisplayNames('en', {type: 'currency'});
const currency = iso2 => { const code = CURRENCY[iso2]; return code ? `${NAMES[code] || display.of(code)} (${code})` : null; };
module.exports = {BORDERS, CURRENCY, currency};
