/* FYNX property calculators: formulas only (no data, no network). Used by /news/real-estate#calculators and tested in
 * scripts/test-property-calc.cjs. Money is in the reader's currency; rates are annual percentages; terms are years.
 * Every result is an estimate from the reader's own inputs: lenders, assessors and tax rules decide the real numbers. */
(function (root) {
  'use strict';
  const round2 = n => Math.round(n * 100) / 100;
  const isNum = n => typeof n === 'number' && Number.isFinite(n);

  /** Level monthly payment for a fully amortizing fixed-rate loan. */
  function payment(principal, apr, years) {
    const n = Math.round(years * 12), r = apr / 1200;
    if (!(principal > 0) || !(n > 0)) return 0;
    return r ? principal * r / -Math.expm1(-n * Math.log1p(r)) : principal / n;
  }
  /** Present value of n level payments (the inverse of payment()). */
  function loanFor(monthly, apr, years) {
    const n = Math.round(years * 12), r = apr / 1200;
    if (!(monthly > 0) || !(n > 0)) return 0;
    return r ? monthly * -Math.expm1(-n * Math.log1p(r)) / r : monthly * n;
  }
  /** Balance left after k payments. */
  function balanceAfter(principal, apr, years, k) {
    const n = Math.round(years * 12), r = apr / 1200, pmt = payment(principal, apr, years);
    if (k >= n) return 0;
    if (!r) return principal - pmt * k;
    const g = Math.pow(1 + r, k);
    return Math.max(0, principal * g - pmt * (g - 1) / r);
  }

  /** Monthly schedule with an optional extra principal payment each month. */
  function amortize({principal, apr, years, extra = 0}) {
    const r = apr / 1200, base = payment(principal, apr, years), rows = [];
    let balance = principal, month = 0, interestTotal = 0;
    while (balance > 0.005 && month < 1200) {
      month++;
      const interest = balance * r;
      const paid = Math.min(balance + interest, base + extra);
      const toPrincipal = paid - interest;
      balance = Math.max(0, balance - toPrincipal);
      interestTotal += interest;
      rows.push({month, payment: paid, interest, principal: toPrincipal, balance});
    }
    const years_ = [];
    for (let y = 0; y * 12 < rows.length; y++) {
      const slice = rows.slice(y * 12, y * 12 + 12);
      years_.push({year: y + 1, interest: slice.reduce((s, x) => s + x.interest, 0), principal: slice.reduce((s, x) => s + x.principal, 0), balance: slice[slice.length - 1].balance});
    }
    return {monthly: base, months: rows.length, totalInterest: interestTotal, totalPaid: principal + interestTotal, rows, years: years_};
  }

  const C = {};
  C.mortgage = v => {
    const principal = v.price - v.down;
    if (principal < 0) return {error: 'The down payment is larger than the price.'};
    const pi = payment(principal, v.apr, v.years);
    const escrow = (v.tax || 0) / 12 + (v.insurance || 0) / 12 + (v.hoa || 0) + (v.pmi || 0);
    return {loan: principal, principalInterest: pi, monthly: pi + escrow, escrow, totalInterest: pi * Math.round(v.years * 12) - principal};
  };
  C.affordability = v => {
    // Housing budget is the lower of the housing-ratio limit and the total-debt limit after other debts.
    const housingCap = v.income * v.front / 100, totalCap = v.income * v.back / 100 - v.debt;
    const housing = Math.min(housingCap, totalCap);
    const loanBudget = housing - v.costs;
    if (loanBudget <= 0) return {error: 'Other debts and ownership costs already use the whole budget at these ratios.'};
    const loan = loanFor(loanBudget, v.apr, v.years);
    return {housing, loanBudget, loan, price: loan + v.down, limitedBy: totalCap < housingCap ? 'total debt' : 'housing'};
  };
  C.downPayment = v => {
    const amount = v.price * v.percent / 100, loan = v.price - amount;
    return {amount, loan, ltv: 100 * loan / v.price, cash: amount + v.closing, pmiLikely: v.percent < 20};
  };
  C.amortization = v => {
    const principal = v.price - v.down;
    if (principal <= 0) return {error: 'Enter a loan amount above zero (price minus down payment).'};
    const plan = amortize({principal, apr: v.apr, years: v.years, extra: v.extra || 0});
    const base = amortize({principal, apr: v.apr, years: v.years});
    return {...plan, principal, savedInterest: base.totalInterest - plan.totalInterest, savedMonths: base.months - plan.months};
  };
  C.rentVsBuy = v => {
    const principal = v.price - v.down;
    if (principal < 0) return {error: 'The down payment is larger than the price.'};
    const months = Math.round(v.years * 12), length = Math.round(v.horizon * 12), paid = Math.min(length, months);
    const pmt = payment(principal, v.apr, v.years), balance = balanceAfter(principal, v.apr, v.years, paid);
    // Cash out of pocket to own, less what the sale returns after repaying the loan.
    const buy = v.down + paid * pmt + length * v.costs + v.setup - (v.sale - balance);
    let rent = 0, monthly = v.rent;
    for (let m = 0; m < length; m++) { rent += monthly; if ((m + 1) % 12 === 0) monthly *= 1 + (v.rentGrowth || 0) / 100; }
    return {buy, rent, difference: buy - rent, cheaper: buy < rent ? 'buying' : 'renting', balance};
  };
  C.cashFlow = v => {
    const effective = v.rent * (1 - v.vacancy / 100);
    const management = effective * v.management / 100, maintenance = v.rent * v.maintenance / 100;
    const operating = v.tax / 12 + v.insurance / 12 + v.hoa + management + maintenance + v.other;
    const debt = payment(v.price - v.down, v.apr, v.years);
    const noi = effective - operating;
    return {effective, operating, noi, debt, monthly: noi - debt, annual: 12 * (noi - debt), dscr: debt ? noi / debt : null};
  };
  C.rentalROI = v => {
    const cf = C.cashFlow(v);
    const cash = v.down + v.closing + v.rehab;
    const loan = v.price - v.down;
    const paydown = loan - balanceAfter(loan, v.apr, v.years, 12);
    const noiYear = 12 * cf.noi, value = v.price + v.rehab;
    return {...cf, cash, cashOnCash: cash ? 100 * cf.annual / cash : null, capRate: 100 * noiYear / value, paydown,
      totalReturn: cash ? 100 * (cf.annual + paydown + value * (v.appreciation || 0) / 100) / cash : null};
  };
  C.rentalYield = v => ({gross: 1200 * v.rent / v.price, net: 100 * (12 * v.rent - v.expenses) / v.price});
  C.capRate = v => {
    const noi = v.income - v.expenses;
    return {noi, capRate: v.value ? 100 * noi / v.value : null, valueAtTarget: v.target ? noi / (v.target / 100) : null};
  };
  C.propertyTax = v => {
    const taxable = Math.max(0, v.value * v.assessment / 100 - v.exemption);
    const annual = taxable * v.rate / 100;
    return {taxable, annual, monthly: annual / 12, effective: v.value ? 100 * annual / v.value : null};
  };
  C.refinance = v => {
    const months = Math.round(v.remaining * 12);
    const current = payment(v.balance, v.rate, v.remaining);
    const newLoan = v.balance + (v.rollCosts ? v.costs : 0);
    const next = payment(newLoan, v.newRate, v.newTerm);
    const savings = current - next;
    const currentInterest = current * months - v.balance;
    const newInterest = next * Math.round(v.newTerm * 12) - newLoan;
    return {current, next, savings, breakEven: savings > 0 ? Math.ceil(v.costs / savings) : null,
      interestChange: newInterest - currentInterest, upfront: v.rollCosts ? 0 : v.costs};
  };
  C.closingCosts = v => {
    const items = [['Lender fees and points', v.lender + v.loan * v.points / 100], ['Appraisal and inspection', v.appraisal],
      ['Title, escrow and settlement', v.title], ['Transfer and recording taxes', v.price * v.transfer / 100],
      ['Prepaid interest, taxes and insurance', v.prepaids], ['Other', v.other]];
    const total = items.reduce((s, [, n]) => s + n, 0);
    return {items, total, percent: v.price ? 100 * total / v.price : null};
  };
  C.dti = v => ({front: 100 * v.housing / v.income, back: 100 * (v.housing + v.debts) / v.income});
  C.investmentReturn = v => {
    const gain = v.net + v.flow - v.capital;
    const years = v.years || 0;
    const total = v.capital ? gain / v.capital : null;
    return {gain, total: total == null ? null : 100 * total,
      annualized: years > 0 && total != null && total > -1 ? 100 * (Math.pow(1 + total, 1 / years) - 1) : null};
  };

  /* Calculator definitions: inputs (with validation ranges), explanations and assumptions. */
  const F = (label, o = {}) => ({label, min: 0, ...o});
  const money = {kind: 'money'}, pct = {kind: 'percent'};
  const FIELDS = {
    price: F('Purchase price', {...money, min: 1}), down: F('Down payment', money), apr: F('Interest rate (APR %)', {...pct, max: 30}),
    years: F('Loan term (years)', {min: 1, max: 50, step: 1}), tax: F('Property tax per year', money), insurance: F('Home insurance per year', money),
    hoa: F('HOA or condo fees per month', money), pmi: F('Mortgage insurance per month', money),
    income: F('Gross monthly income', {...money, min: 1}), debt: F('Other monthly debt payments', money),
    front: F('Housing payment limit (% of income)', {...pct, max: 100}), back: F('Total debt limit (% of income)', {...pct, max: 100}),
    costs: F('Taxes, insurance and fees per month', money), percent: F('Down payment (%)', {...pct, max: 100}), closing: F('Closing costs', money),
    extra: F('Extra principal per month', money), rent: F('Monthly rent', money), rentGrowth: F('Rent increase per year (%)', {...pct, min: -20, max: 50}),
    setup: F('Buying and selling costs combined', money), horizon: F('Years you expect to stay', {min: 1, max: 50, step: 1}), sale: F('Expected sale price', money),
    vacancy: F('Vacancy (%)', {...pct, max: 100}), management: F('Property management (% of collected rent)', {...pct, max: 100}),
    maintenance: F('Repairs and maintenance (% of rent)', {...pct, max: 100}), other: F('Other monthly costs', money), rehab: F('Repairs before renting', money),
    appreciation: F('Value change per year (%)', {...pct, min: -50, max: 50}), expenses: F('Annual operating expenses', money),
    value: F('Property value', {...money, min: 1}), target: F('Cap rate to value at (%)', {...pct, max: 100}),
    assessment: F('Assessed share of value (%)', {...pct, max: 100}), exemption: F('Exemptions (amount off assessed value)', money),
    rate: F('Tax rate (% of taxable value)', {...pct, max: 20}), balance: F('Current loan balance', {...money, min: 1}),
    remaining: F('Years left on the current loan', {min: 1, max: 50, step: 1}), newRate: F('New interest rate (APR %)', {...pct, max: 30}),
    newTerm: F('New loan term (years)', {min: 1, max: 50, step: 1}), lender: F('Lender fees', money), loan: F('Loan amount', money),
    points: F('Discount points (% of loan)', {...pct, max: 10}), appraisal: F('Appraisal and inspection', money), title: F('Title, escrow and settlement', money),
    transfer: F('Transfer and recording taxes (% of price)', {...pct, max: 10}), prepaids: F('Prepaid interest, taxes and insurance', money),
    housing: F('Monthly housing payment', money), debts: F('Other monthly debt payments', money),
    capital: F('Cash invested', {...money, min: 1}), flow: F('Net cash flow while held', {...money, min: -1e12}), net: F('Sale proceeds after loan and costs', {...money, min: -1e12})
  };
  // 'income' in cap rate is annual rent and other income.
  const OVERRIDE = {capRate: {income: F('Annual rent and other income', money), expenses: F('Annual operating expenses (no loan payments)', money)},
    rentalYield: {expenses: F('Annual operating expenses', money)}, investmentReturn: {years: F('Years held', {min: 0, max: 100})},
    amortization: {}, rentVsBuy: {costs: F('Ownership costs per month (tax, insurance, upkeep)', money)}};
  const CALCULATORS = [
    {id: 'mortgage', label: 'Mortgage payment', fields: ['price', 'down', 'apr', 'years', 'tax', 'insurance', 'hoa', 'pmi'], optional: ['tax', 'insurance', 'hoa', 'pmi'],
      explain: 'The loan payment covers principal and interest. Taxes, insurance, HOA fees and mortgage insurance are added when you enter them.',
      assume: 'Fixed rate, monthly payments, no rate changes. Your Loan Estimate from a lender shows the real figures.'},
    {id: 'affordability', label: 'Home affordability', fields: ['income', 'debt', 'front', 'back', 'costs', 'down', 'apr', 'years'],
      explain: 'The monthly housing budget is the lower of your housing limit and your total-debt limit after other debts. The loan is what that budget repays over the term.',
      assume: 'Lenders set their own debt-to-income limits and also look at credit, savings and the property. This is not a pre-approval.'},
    {id: 'downPayment', label: 'Down payment', fields: ['price', 'percent', 'closing'],
      explain: 'Shows the cash needed at closing and the loan-to-value ratio (loan ÷ price).',
      assume: 'Conventional loans with less than 20% down usually require private mortgage insurance. Government-backed loans have their own rules.'},
    {id: 'amortization', label: 'Amortization schedule', fields: ['price', 'down', 'apr', 'years', 'extra'], optional: ['extra'],
      explain: 'Each payment pays the month’s interest first; the rest reduces the balance. Extra principal shortens the loan and cuts total interest.',
      assume: 'Fixed rate; extra payments applied to principal every month with no prepayment penalty.'},
    {id: 'rentVsBuy', label: 'Rent versus buy', fields: ['price', 'down', 'apr', 'years', 'costs', 'setup', 'horizon', 'sale', 'rent', 'rentGrowth'], optional: ['rentGrowth'],
      explain: 'Buying counts the down payment, loan payments, ownership costs and transaction costs, minus what the sale returns after repaying the loan. Renting counts rent paid.',
      assume: 'Ignores taxes, inflation and what the down payment could earn if invested. Enter your own expected sale price.'},
    {id: 'rentalROI', label: 'Rental property ROI', fields: ['price', 'down', 'closing', 'rehab', 'apr', 'years', 'rent', 'vacancy', 'tax', 'insurance', 'hoa', 'management', 'maintenance', 'other', 'appreciation'], optional: ['rehab', 'hoa', 'other', 'appreciation'],
      explain: 'Cash-on-cash return is the first year’s cash flow ÷ cash invested. Total return adds the loan principal repaid in year one and any value change you enter.',
      assume: 'First-year figures before income tax and depreciation. Rents, vacancy and costs are your estimates.'},
    {id: 'rentalYield', label: 'Rental yield', fields: ['price', 'rent', 'expenses'],
      explain: 'Gross yield = annual rent ÷ price. Net yield deducts annual operating expenses.', assume: 'Before financing and income tax.'},
    {id: 'capRate', label: 'Capitalization rate', fields: ['income', 'expenses', 'value', 'target'], optional: ['target'],
      explain: 'Cap rate = net operating income (income − operating expenses) ÷ value. With a target cap rate it also shows the value that income supports.',
      assume: 'Operating expenses exclude loan payments, depreciation and income tax.'},
    {id: 'cashFlow', label: 'Rental cash flow', fields: ['price', 'down', 'apr', 'years', 'rent', 'vacancy', 'tax', 'insurance', 'hoa', 'management', 'maintenance', 'other'], optional: ['hoa', 'other'],
      explain: 'Monthly cash flow = rent after vacancy − operating costs − loan payment. Debt service coverage = net operating income ÷ loan payment.',
      assume: 'Monthly averages; before income tax. Lenders often look for coverage above 1.0.'},
    {id: 'propertyTax', label: 'Property tax', fields: ['value', 'assessment', 'exemption', 'rate'], optional: ['exemption'],
      explain: 'Tax = (value × assessed share − exemptions) × tax rate. Effective rate = tax ÷ value.',
      assume: 'Assessment rules, exemptions and rates are set by your county or city; check your assessor’s notice. Rates quoted in mills: 1 mill = 0.1%.'},
    {id: 'refinance', label: 'Refinance', fields: ['balance', 'rate', 'remaining', 'newRate', 'newTerm', 'costs'], extraCheck: 'rollCosts',
      explain: 'Compares your current payment with the new one. Break-even is closing costs ÷ monthly savings. Lifetime interest change counts all remaining interest on both loans.',
      assume: 'Fixed rates; a longer new term can lower the payment while raising total interest.'},
    {id: 'closingCosts', label: 'Closing costs', fields: ['price', 'loan', 'lender', 'points', 'appraisal', 'title', 'transfer', 'prepaids', 'other'], optional: ['points', 'transfer', 'other'],
      explain: 'Adds the cost lines from your Loan Estimate or settlement quote and shows the total as a share of the price.',
      assume: 'Enter the figures from your own quotes; costs vary by lender, state and county.'},
    {id: 'dti', label: 'Debt-to-income ratio', fields: ['income', 'housing', 'debts'],
      explain: 'Front-end ratio = housing payment ÷ gross income. Back-end ratio = (housing + other debt payments) ÷ gross income.',
      assume: 'Use gross (pre-tax) monthly income. Each lender and loan program sets its own limits.'},
    {id: 'investmentReturn', label: 'Investment property return', fields: ['capital', 'flow', 'net', 'years'], optional: ['years'],
      explain: 'Total return = (sale proceeds + cash flow − cash invested) ÷ cash invested. With years held it also shows the annualized return.',
      assume: 'Enter losses as negative numbers. Before income tax.'}
  ];
  // The refinance 'costs' field means closing costs on the new loan.
  OVERRIDE.refinance = {costs: F('Closing costs on the new loan', money), rate: F('Current interest rate (APR %)', {...pct, max: 30})};

  function field(calcId, name) { return (OVERRIDE[calcId] && OVERRIDE[calcId][name]) || FIELDS[name]; }
  /** Validate raw inputs (strings) for a calculator. Returns {values} or {errors: {name: message}}. */
  function validate(calcId, raw) {
    const calc = CALCULATORS.find(c => c.id === calcId);
    const values = {}, errors = {};
    for (const name of calc.fields) {
      const f = field(calcId, name), text = String(raw[name] ?? '').trim().replace(/[,\s$]/g, '');
      if (text === '') { if ((calc.optional || []).includes(name)) { values[name] = 0; continue; } errors[name] = 'Enter a number.'; continue; }
      const n = Number(text);
      if (!isNum(n)) { errors[name] = 'Enter a number.'; continue; }
      if (f.min != null && n < f.min) { errors[name] = f.min === 0 ? 'Cannot be negative.' : `Must be at least ${f.min}.`; continue; }
      if (f.max != null && n > f.max) { errors[name] = `Must be ${f.max} or less.`; continue; }
      if (f.step === 1 && !Number.isInteger(n)) { errors[name] = 'Enter whole years.'; continue; }
      values[name] = n;
    }
    if (calc.extraCheck) values[calc.extraCheck] = !!raw[calc.extraCheck];
    if (!errors.down && values.price != null && values.down > values.price) errors.down = 'Cannot exceed the price.';
    if (calcId === 'affordability' && values.back < values.front && !errors.back) errors.back = 'Usually at least the housing limit.';
    return Object.keys(errors).length ? {errors} : {values};
  }
  function calculate(calcId, raw) {
    const v = validate(calcId, raw);
    if (v.errors) return v;
    const result = C[calcId](v.values);
    return result.error ? {errors: {_: result.error}} : {values: v.values, result};
  }
  const api = {payment, loanFor, balanceAfter, amortize, calc: C, CALCULATORS, FIELDS, field, validate, calculate, round2};
  if (typeof module === 'object' && module.exports) module.exports = api; else root.FynxPropertyCalc = api;
})(typeof window === 'undefined' ? globalThis : window);
