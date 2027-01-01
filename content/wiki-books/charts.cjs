'use strict';
/* Charts for the long Wiki books. Points come from a formula or a cited figure, so nothing is drawn by eye.
 * lines: {title, x, xName, series:[[name, values]], unit, log}   bars: {title, rows:[[label, value]], unit} */
const years = (n, step = 1) => Array.from({length: n / step + 1}, (_, i) => i * step);
const grow = (p, r) => t => p * (1 + r) ** t;
const bond = (c, y, n) => { let v = 1000 / (1 + y / 2) ** (2 * n); for (let k = 1; k <= 2 * n; k++) v += c * 500 / (1 + y / 2) ** k; return v; };
const pay = (a, r, n) => a * (r / 12) / (1 - (1 + r / 12) ** (-12 * n));
function paidByYear(a, r, n) {
  const p = pay(a, r, n), interest = [], principal = []; let b = a;
  for (let y = 0; y < n; y++) { let i = 0; for (let m = 0; m < 12; m++) { const x = b * r / 12; i += x; b -= p - x; } interest.push(i); principal.push(p * 12 - i); }
  return {interest, principal};
}
const loan = paidByYear(300000, .0725, 30), reinvest = years(30, 5);
const spread = n => 100 * Math.sqrt(.25 * .09 + .75 * .09 / n);
const streak = x => years(10).map(n => 100 * (1 - x) ** n);
const coins = k => 210000 * 50 * (2 - 2 ** (1 - k)) / 1e6;
const prices = Array.from({length: 9}, (_, i) => 40 + i * 2.5);
module.exports = {
  compound: {title: '$10,000 left to grow for 40 years', x: years(40, 5), xName: 'Years', unit: '$', series: [['10% a year', years(40, 5).map(grow(10000, .10))], ['7% a year', years(40, 5).map(grow(10000, .07))], ['4% a year', years(40, 5).map(grow(10000, .04))]]},
  'simple-compound': {title: '$10,000 at 7%: interest on interest against simple interest', x: years(30, 5), xName: 'Years', unit: '$', series: [['Compound', years(30, 5).map(grow(10000, .07))], ['Simple', years(30, 5).map(t => 10000 + 700 * t)]]},
  'buying-power': {title: 'What $100 in cash still buys', x: years(30, 5), xName: 'Years', unit: '$', series: [['2% inflation', years(30, 5).map(t => 100 / 1.02 ** t)], ['4% inflation', years(30, 5).map(t => 100 / 1.04 ** t)], ['8% inflation', years(30, 5).map(t => 100 / 1.08 ** t)]]},
  'asset-growth': {title: 'What $100 invested at the start of 1928 became by the end of 2025', rows: [['US shares, dividends reinvested', 1200000], ['10-year Treasury bonds', 7700], ['3-month Treasury bills', 2600]], unit: '$', log: true, note: 'Rounded. The bars use a log scale, where each equal step is ten times larger. Before inflation, taxes and fees.'},
  'bond-price': {title: 'Price of a $1,000 bond with a 5% coupon as market yields change', x: [2, 3, 4, 5, 6, 7, 8], xName: 'Market yield, %', unit: '$', zero: false, series: [['30 years left', [2, 3, 4, 5, 6, 7, 8].map(y => bond(.05, y / 100, 30))], ['10 years left', [2, 3, 4, 5, 6, 7, 8].map(y => bond(.05, y / 100, 10))], ['2 years left', [2, 3, 4, 5, 6, 7, 8].map(y => bond(.05, y / 100, 2))]]},
  amortization: {title: 'Where each year’s payments go: $300,000 over 30 years at 7.25%', x: Array.from({length: 30}, (_, i) => i + 1), xName: 'Year of the loan', unit: '$', series: [['Interest', loan.interest], ['Principal', loan.principal]]},
  'loan-rate': {title: 'Monthly payment on a $300,000, 30-year loan', rows: [3, 4, 5, 6, 7, 8].map(r => [r + '% rate', pay(300000, r / 100, 30)]), unit: '$'},
  'call-put': {title: 'Profit at expiry on one contract, $50 strike, $2 premium', x: prices, xName: 'Share price at expiry, $', unit: '$', zero: false, series: [['Buy a call', prices.map(p => 100 * (Math.max(p - 50, 0) - 2))], ['Buy a put', prices.map(p => 100 * (Math.max(50 - p, 0) - 2))]]},
  fico: {title: 'What goes into a FICO Score', rows: [['Payment history', 35], ['Amounts owed', 30], ['Length of credit history', 15], ['New credit', 10], ['Credit mix', 10]], unit: '%'},
  spending: {title: 'Where the average US household’s money went in 2025', rows: [['Housing', 33.9], ['Transportation', 16.5], ['Food', 13.0], ['Insurance and pensions', 12.4], ['Everything else', 24.2]], unit: '%'},
  'gold-stock': {title: 'Who holds the gold mined so far', rows: [['Jewelry', 98700], ['Bars and coins', 48100], ['Central banks', 39300], ['Other uses', 23800], ['Over-the-counter holdings', 10000], ['Gold ETFs', 4300]], unit: ' t'},
  'fx-share': {title: 'Share of currency trades in April 2025', rows: [['US dollar', 89], ['Euro', 28.9], ['Japanese yen', 16.8]], unit: '%', note: 'Every trade has two currencies, so the shares of all currencies add up to 200%.'},
  'fed-funds': {title: 'Top of the federal funds target range after each 2026 change', rows: [['Before September 16', 3.75], ['September 16', 4.00], ['December 9', 4.25]], unit: '%'},
  'holdings-risk': {title: 'Yearly ups and downs as you add companies', x: [1, 5, 10, 15, 20, 25, 30, 35, 40], xName: 'Number of companies, equal amounts', unit: '%', zero: false, series: [['Portfolio volatility', [1, 5, 10, 15, 20, 25, 30, 35, 40].map(spread)]], note: 'Model, not market data: each share has 30% volatility and any two have a correlation of 0.25. The line can never fall below 15%.'},
  'equity-return': {title: 'Change in your own money when the asset moves 10%', rows: [['No borrowing', 10], ['2 times leverage', 20], ['5 times leverage', 50], ['10 times leverage', 100]], unit: '%', note: 'The same figures apply to a 10% fall, as losses. Before interest and fees.'},
  recovery: {title: 'Gain needed to get back to where you started', rows: [10, 20, 30, 50, 75].map(l => ['After a ' + l + '% loss', (1 / (1 - l / 100) - 1) * 100]), unit: '%'},
  'losing-streak': {title: 'Account left after ten losses in a row', x: years(10), xName: 'Losing trades in a row', unit: '%', zero: false, series: [['1% risked each time', streak(.01)], ['5% risked', streak(.05)], ['10% risked', streak(.1)]]},
  'vc-fund': {title: 'Where the money comes from in one example fund', rows: [['15 failures', 0], ['8 that return their cost', 32], ['2 that return 30 times', 240]], unit: ' million', prefix: '$', note: 'Example only: $100 million split equally across 25 companies.'},
  'ipo-pop': {title: 'Average first-day gain on US IPOs', rows: [['1980 to 2026 average', 19.0], ['1999', 71.2], ['2000', 56.3], ['2021', 32.1], ['2025', 29.3]], unit: '%'},
  crashes: {title: 'Fall from peak to low', rows: [['Dow Jones, 1929 to 1932', 89], ['Nasdaq, 2000 to 2002', 78], ['US home prices, 2007 to 2011', 20]], unit: '%', note: 'The source describes the fall in home prices as more than a fifth, so 20% is a minimum.'},
  'insurance-pool': {title: 'Typical swing in the average claim per home, by number of homes insured', rows: [100, 1000, 10000, 100000].map(n => [n.toLocaleString('en-US') + ' homes', 200000 * Math.sqrt(.001 * .999 / n)]), unit: '$', note: 'One standard deviation. Each home has a 1 in 1,000 chance a year of a $200,000 fire, independent of the others.'},
  'claim-age': {title: 'Social Security payment by starting age, as a share of the full benefit', rows: [['Start at 62', 70], ['Start at 67', 100], ['Start at 70', 124]], unit: '%', note: 'For people born in 1960 or later, whose full retirement age is 67. Waiting adds 8% of the full benefit a year up to 70.'},
  'cap-rate': {title: 'Value of a building earning $30,000 a year after costs', rows: [4, 5, 6, 7, 8].map(c => [c + '% cap rate', 30000 / (c / 100)]), unit: '$'},
  reinvest: {title: '$10,000 in a share fund: 5% price growth and a 3% dividend', x: reinvest, xName: 'Years', unit: '$', series: [['Dividends reinvested', reinvest.map(grow(10000, .08))], ['Price only', reinvest.map(grow(10000, .05))]]},
  'bitcoin-supply': {title: 'Bitcoins created by the end of each four-year period, in millions', rows: [1, 2, 3, 4, 5, 6].map(k => ['Period ' + k, coins(k)]), unit: ' million', note: 'From the protocol’s rules: 210,000 blocks a period and a reward that halves from 50 coins. Period 5 began in April 2024.'},
  'oil-share': {title: 'Share of world crude oil production in 2025', rows: [['OPEC including the UAE', 35], ['OPEC without the UAE', 31]], unit: '%'},
  'merger-value': {title: 'One deal, two outcomes, in millions', rows: [['Premium paid', 30], ['Savings if the plan works', 50], ['Savings if half the plan works', 25]], unit: ' million', prefix: '$'},
  'bank-income': {title: 'How one dollar of bank income is made, on $50 million of deposits', rows: [['Interest earned on loans', 2.7], ['Interest paid to savers', 1.0], ['Left for costs, losses and profit', 1.7]], unit: ' million', prefix: '$'}
};
