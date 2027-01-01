/* Formula library. The build runs the same functions to print each worked example, so the page and the example cannot disagree. */
(function (root, make) {
  const api = make();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.WikiFormulas = api; if (typeof document !== 'undefined') api.mount(document); }
})(typeof self === 'undefined' ? this : self, function () {
  'use strict';
  const D = '$', P = '%', N = '', X = 'x', Y = 'years';
  // slug (the term it belongs to) | group | formula in words | inputs [key, label, example value, unit] | result label, unit, function
  const F = [
    ['simple-interest', 'Growth and time', 'Interest = amount × yearly rate × years', [['a', 'Amount', 2000, D], ['r', 'Yearly rate', 6, P], ['t', 'Years', 3, Y]], 'Interest', D, v => v.a * v.r / 100 * v.t],
    ['compound-interest', 'Growth and time', 'Final amount = amount × (1 + rate ÷ times a year) ^ (times a year × years)', [['a', 'Amount', 1000, D], ['r', 'Yearly rate', 5, P], ['n', 'Times added a year', 1, N], ['t', 'Years', 10, Y]], 'Final amount', D, v => v.n > 0 ? v.a * (1 + v.r / 100 / v.n) ** (v.n * v.t) : NaN],
    ['rule-of-72', 'Growth and time', 'Years to double ≈ 72 ÷ yearly rate', [['r', 'Yearly rate', 6, P]], 'Years to double', Y, v => 72 / v.r],
    ['present-value', 'Growth and time', 'Present value = future amount ÷ (1 + rate) ^ years', [['f', 'Future amount', 1210, D], ['r', 'Yearly rate', 10, P], ['t', 'Years', 2, Y]], 'Present value', D, v => v.f / (1 + v.r / 100) ** v.t],
    ['future-value', 'Growth and time', 'Future value = amount today × (1 + rate) ^ years', [['a', 'Amount today', 5000, D], ['r', 'Yearly rate', 4, P], ['t', 'Years', 10, Y]], 'Future value', D, v => v.a * (1 + v.r / 100) ** v.t],
    ['annualized-return', 'Growth and time', 'Yearly growth = (end value ÷ start value) ^ (1 ÷ years) − 1', [['s', 'Start value', 10000, D], ['e', 'End value', 14641, D], ['t', 'Years', 4, Y]], 'Yearly growth', P, v => ((v.e / v.s) ** (1 / v.t) - 1) * 100],
    ['apy', 'Growth and time', 'APY = (1 + rate ÷ times a year) ^ times a year − 1', [['r', 'Yearly rate', 5, P], ['n', 'Times added a year', 12, N]], 'APY', P, v => ((1 + v.r / 100 / v.n) ** v.n - 1) * 100],
    ['inflation', 'Growth and time', 'Inflation = (new price ÷ old price − 1) × 100', [['o', 'Old price of the basket', 200, D], ['n', 'New price of the basket', 206, D]], 'Inflation', P, v => (v.n / v.o - 1) * 100],
    ['mortgage', 'Everyday money', 'Payment = loan × monthly rate ÷ (1 − (1 + monthly rate) ^ −months)', [['a', 'Loan', 200000, D], ['r', 'Yearly rate', 6, P], ['t', 'Years', 30, Y]], 'Monthly payment', D, v => { const m = v.r / 1200, n = v.t * 12; return m ? v.a * m / (1 - (1 + m) ** -n) : v.a / n; }],
    ['net-worth', 'Everyday money', 'Net worth = what you own − what you owe', [['a', 'What you own', 240000, D], ['l', 'What you owe', 185000, D]], 'Net worth', D, v => v.a - v.l],
    ['debt-to-income-ratio', 'Everyday money', 'Debt to income = monthly debt payments ÷ monthly income before tax', [['d', 'Monthly debt payments', 2100, D], ['i', 'Monthly income before tax', 6000, D]], 'Debt to income', P, v => v.d / v.i * 100],
    ['credit-utilization', 'Everyday money', 'Utilization = card balances ÷ card limits', [['b', 'Card balances', 900, D], ['l', 'Card limits', 3000, D]], 'Utilization', P, v => v.b / v.l * 100],
    ['home-equity', 'Everyday money', 'Home equity = home value − loans on the home', [['v', 'Home value', 350000, D], ['l', 'Loans on the home', 210000, D]], 'Home equity', D, v => v.v - v.l],
    ['refinancing', 'Everyday money', 'Months to break even = refinance cost ÷ monthly saving', [['c', 'Refinance cost', 4000, D], ['s', 'Monthly saving', 160, D]], 'Months to break even', N, v => v.c / v.s],
    ['return-on-investment', 'Investing', 'ROI = (amount received − cost) ÷ cost', [['g', 'Amount received', 5200, D], ['c', 'Cost', 4000, D]], 'ROI', P, v => (v.g - v.c) / v.c * 100],
    ['total-return', 'Investing', 'Total return = (end price − start price + income) ÷ start price', [['s', 'Start price', 100, D], ['e', 'End price', 104, D], ['i', 'Income received', 3, D]], 'Total return', P, v => (v.e - v.s + v.i) / v.s * 100],
    ['earnings-per-share', 'Investing', 'EPS = (net income − preferred dividends) ÷ average shares', [['n', 'Net income', 50000000, D], ['p', 'Preferred dividends', 0, D], ['s', 'Average shares', 20000000, N]], 'EPS', D, v => (v.n - v.p) / v.s],
    ['price-to-earnings-ratio', 'Investing', 'P/E = share price ÷ earnings per share', [['p', 'Share price', 60, D], ['e', 'Earnings per share', 4, D]], 'P/E', X, v => v.e > 0 ? v.p / v.e : NaN],
    ['peg-ratio', 'Investing', 'PEG = P/E ÷ expected yearly earnings growth', [['p', 'P/E ratio', 30, X], ['g', 'Expected yearly growth', 20, P]], 'PEG', N, v => v.g > 0 ? v.p / v.g : NaN],
    ['price-to-book-ratio', 'Investing', 'P/B = share price ÷ book value per share', [['p', 'Share price', 30, D], ['b', 'Book value per share', 25, D]], 'P/B', X, v => v.p / v.b],
    ['dividend-yield', 'Investing', 'Dividend yield = yearly dividends per share ÷ share price', [['d', 'Yearly dividends per share', 1.6, D], ['p', 'Share price', 40, D]], 'Dividend yield', P, v => v.d / v.p * 100],
    ['payout-ratio', 'Investing', 'Payout ratio = dividends per share ÷ earnings per share', [['d', 'Dividends per share', 2, D], ['e', 'Earnings per share', 5, D]], 'Payout ratio', P, v => v.e > 0 ? v.d / v.e * 100 : NaN],
    ['sharpe-ratio', 'Investing', 'Sharpe ratio = (return − risk-free rate) ÷ standard deviation', [['r', 'Yearly return', 10, P], ['f', 'Risk-free rate', 4, P], ['s', 'Standard deviation', 12, P]], 'Sharpe ratio', N, v => (v.r - v.f) / v.s],
    ['capm', 'Investing', 'Expected return = risk-free rate + beta × (market return − risk-free rate)', [['f', 'Risk-free rate', 4, P], ['b', 'Beta', 1.2, N], ['m', 'Market return', 9, P]], 'Expected return', P, v => v.f + v.b * (v.m - v.f)],
    ['gross-margin', 'Company profit', 'Gross margin = (revenue − cost of goods sold) ÷ revenue', [['r', 'Revenue', 200000, D], ['c', 'Cost of goods sold', 120000, D]], 'Gross margin', P, v => (v.r - v.c) / v.r * 100],
    ['profit-margin', 'Company profit', 'Net margin = net income ÷ revenue', [['n', 'Net income', 20000, D], ['r', 'Revenue', 250000, D]], 'Net margin', P, v => v.n / v.r * 100],
    ['ebitda', 'Company profit', 'EBITDA = net income + interest + tax + depreciation and amortization', [['n', 'Net income', 40, D], ['i', 'Interest', 10, D], ['t', 'Tax', 15, D], ['d', 'Depreciation and amortization', 20, D]], 'EBITDA', D, v => v.n + v.i + v.t + v.d],
    ['free-cash-flow', 'Company profit', 'Free cash flow = cash from operations − capital spending', [['o', 'Cash from operations', 90, D], ['c', 'Capital spending', 35, D]], 'Free cash flow', D, v => v.o - v.c],
    ['depreciation', 'Company profit', 'Yearly depreciation = (cost − value at the end) ÷ useful life', [['c', 'Cost', 30000, D], ['s', 'Value at the end', 5000, D], ['t', 'Useful life', 5, Y]], 'Yearly depreciation', D, v => (v.c - v.s) / v.t],
    ['contribution-margin', 'Company profit', 'Contribution per unit = price − variable cost', [['p', 'Price', 15, D], ['c', 'Variable cost', 6, D]], 'Contribution per unit', D, v => v.p - v.c],
    ['break-even-point', 'Company profit', 'Units to break even = fixed costs ÷ (price − variable cost)', [['f', 'Fixed costs', 6000, D], ['p', 'Price', 20, D], ['c', 'Variable cost', 8, D]], 'Units to break even', N, v => v.p > v.c ? v.f / (v.p - v.c) : NaN],
    ['price-elasticity', 'Company profit', 'Elasticity = % change in quantity ÷ % change in price', [['q', 'Change in quantity', -20, P], ['p', 'Change in price', 10, P]], 'Elasticity', N, v => v.q / v.p],
    ['return-on-equity', 'Financial health', 'ROE = net income ÷ average shareholders’ equity', [['n', 'Net income', 12, D], ['e', 'Average equity', 80, D]], 'ROE', P, v => v.e > 0 ? v.n / v.e * 100 : NaN],
    ['return-on-assets', 'Financial health', 'ROA = net income ÷ average total assets', [['n', 'Net income', 12, D], ['a', 'Average assets', 240, D]], 'ROA', P, v => v.n / v.a * 100],
    ['debt-to-equity-ratio', 'Financial health', 'Debt to equity = total debt ÷ shareholders’ equity', [['d', 'Total debt', 60, D], ['e', 'Shareholders’ equity', 40, D]], 'Debt to equity', X, v => v.e > 0 ? v.d / v.e : NaN],
    ['current-ratio', 'Financial health', 'Current ratio = current assets ÷ current liabilities', [['a', 'Current assets', 150000, D], ['l', 'Current liabilities', 100000, D]], 'Current ratio', X, v => v.a / v.l],
    ['quick-ratio', 'Financial health', 'Quick ratio = (cash and short-term investments + receivables) ÷ current liabilities', [['c', 'Cash and short-term investments', 30000, D], ['r', 'Owed by customers', 50000, D], ['l', 'Current liabilities', 100000, D]], 'Quick ratio', X, v => (v.c + v.r) / v.l],
    ['interest-coverage-ratio', 'Financial health', 'Interest coverage = operating income ÷ interest', [['o', 'Operating income', 45, D], ['i', 'Interest', 9, D]], 'Interest coverage', X, v => v.o / v.i],
    ['enterprise-value', 'Financial health', 'Enterprise value = market value of shares + debt − cash', [['m', 'Market value of shares', 500, D], ['d', 'Debt', 200, D], ['c', 'Cash', 50, D]], 'Enterprise value', D, v => v.m + v.d - v.c],
    ['wacc', 'Financial health', 'WACC = equity share × cost of equity + debt share × cost of debt × (1 − tax rate)', [['e', 'Equity', 600, D], ['d', 'Debt', 400, D], ['k', 'Cost of equity', 10, P], ['r', 'Cost of debt', 5, P], ['t', 'Tax rate', 25, P]], 'WACC', P, v => { const s = v.e + v.d; return v.e / s * v.k + v.d / s * v.r * (1 - v.t / 100); }]
  ].map(([slug, group, text, inputs, label, unit, run]) => ({slug, group, text, label, unit, run,
    inputs: inputs.map(([key, name, value, u]) => ({key, name, value, unit: u}))}));
  function show(n, unit) {
    if (!Number.isFinite(n)) return '—';
    const value = Math.abs(n) >= 1e15 ? null : n;
    if (value === null) return '—';
    const whole = Math.abs(n) >= 1000 && Math.abs(n - Math.round(n)) < 0.005, sign = n < 0 && Math.abs(n) >= 0.005 ? '−' : '';
    const s = Math.abs(n).toLocaleString('en-US', {maximumFractionDigits: 2, minimumFractionDigits: unit === D && !whole && Math.abs(n - Math.round(n)) >= 0.005 ? 2 : 0});
    return sign + (unit === D ? '$' + s : unit === P ? s + '%' : unit === X ? s + 'x' : unit === Y ? s + ' years' : s);
  }
  const defaults = f => Object.fromEntries(f.inputs.map(i => [i.key, i.value]));
  function mount(doc) {
    for (const form of doc.querySelectorAll('[data-formula]')) {
      const f = F.find(x => x.slug === form.dataset.formula); if (!f) continue;
      const out = form.querySelector('output'), fields = [...form.querySelectorAll('input')];
      const update = () => {
        const v = Object.fromEntries(fields.map(i => [i.name, i.value.trim() === '' ? NaN : Number(i.value)]));
        const n = Object.values(v).every(Number.isFinite) ? f.run(v) : NaN;
        out.textContent = show(n, f.unit);
        out.classList.toggle('none', !Number.isFinite(n));
      };
      for (const i of fields) i.disabled = false;
      form.addEventListener('input', update);
      form.addEventListener('submit', e => e.preventDefault());
      const reset = form.querySelector('button');
      reset.hidden = false;
      reset.onclick = () => { fields.forEach(i => { i.value = i.defaultValue; }); update(); };
    }
  }
  return {formulas: F, show, defaults, mount, find: slug => F.find(f => f.slug === slug)};
});
