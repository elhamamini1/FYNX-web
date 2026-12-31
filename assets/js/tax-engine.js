/* FYNX tax engine: US federal estimates for tax year 2026, plus 2025 for the one-sale illustration.
 * Figures: IRS Rev. Proc. 2025-32 (brackets, standard deduction, aged/blind addition, capital gains
 * breakpoints, AMT exemption), SSA 2026 fact sheet (Social Security wage base), IRC §§ 1401, 1411, 3101
 * (payroll, self-employment and net investment income tax rates and statutory thresholds) and the
 * One, Big, Beautiful Bill Act deductions for 2025-2028 (senior, qualified tips, qualified overtime).
 * Educational estimates only: no credits other than those entered, no AMT, no state tax. */
(function (root) {
  'use strict';
  const Y2026 = Object.freeze({
    year: 2026,
    verified: '2026-12-20',
    sources: {
      brackets: 'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf',
      release: 'https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2026-including-amendments-from-the-one-big-beautiful-bill',
      ssa: 'https://www.ssa.gov/news/en/cola/factsheets/2026.html',
      obbba: 'https://www.irs.gov/newsroom/one-big-beautiful-bill-act-tax-deductions-for-working-americans-and-seniors'
    },
    // Upper edge of each bracket; the last bracket is open-ended.
    brackets: {
      single: [[12400, .10], [50400, .12], [105700, .22], [201775, .24], [256225, .32], [640600, .35], [Infinity, .37]],
      mfj:    [[24800, .10], [100800, .12], [211400, .22], [403550, .24], [512450, .32], [768700, .35], [Infinity, .37]],
      mfs:    [[12400, .10], [50400, .12], [105700, .22], [201775, .24], [256225, .32], [384350, .35], [Infinity, .37]],
      hoh:    [[17700, .10], [67450, .12], [105700, .22], [201750, .24], [256200, .32], [640600, .35], [Infinity, .37]]
    },
    standard: {single: 16100, mfj: 32200, mfs: 16100, hoh: 24150},
    agedBlind: {married: 1650, unmarried: 2050},
    // Maximum taxable income taxed at 0% and at 15% for long-term gains and qualified dividends.
    capitalGains: {single: [49450, 545500], mfj: [98900, 613700], mfs: [49450, 306850], hoh: [66200, 579600]},
    socialSecurityWageBase: 184500,
    rates: {socialSecurity: .062, medicare: .0145, additionalMedicare: .009, niit: .038, seEarningsFactor: .9235},
    // Statutory, not indexed for inflation.
    additionalMedicareThreshold: {single: 200000, hoh: 200000, mfj: 250000, mfs: 125000},
    niitThreshold: {single: 200000, hoh: 200000, mfj: 250000, mfs: 125000},
    senior: {amount: 6000, phaseStart: {single: 75000, hoh: 75000, mfs: 75000, mfj: 150000}, phaseRate: .06},
    tips: {max: 25000, phaseStart: {single: 150000, hoh: 150000, mfs: 150000, mfj: 300000}, per1000: 100},
    overtime: {max: {single: 12500, hoh: 12500, mfs: 12500, mfj: 25000}, phaseStart: {single: 150000, hoh: 150000, mfs: 150000, mfj: 300000}, per1000: 100}
  });
  // Only exposed through estimateSale. The other Tax Center tools remain on 2026.
  // The 2025 standard deductions were amended after publication of Rev. Proc. 2024-40.
  const sale2025 = Object.freeze({
    ...Y2026, year: 2025, verified: '2026-12-31',
    sources: {...Y2026.sources, brackets: 'https://www.irs.gov/pub/irs-drop/rp-24-40.pdf',
      ssa: 'https://www.ssa.gov/news/en/cola/factsheets/2025.html'},
    brackets: {
      single: [[11925, .10], [48475, .12], [103350, .22], [197300, .24], [250525, .32], [626350, .35], [Infinity, .37]],
      mfj:    [[23850, .10], [96950, .12], [206700, .22], [394600, .24], [501050, .32], [751600, .35], [Infinity, .37]],
      mfs:    [[11925, .10], [48475, .12], [103350, .22], [197300, .24], [250525, .32], [375800, .35], [Infinity, .37]],
      hoh:    [[17000, .10], [64850, .12], [103350, .22], [197300, .24], [250500, .32], [626350, .35], [Infinity, .37]]
    },
    standard: {single: 15750, mfj: 31500, mfs: 15750, hoh: 23625},
    agedBlind: {married: 1600, unmarried: 2000},
    capitalGains: {single: [48350, 533400], mfj: [96700, 600050], mfs: [48350, 300000], hoh: [64750, 566700]},
    socialSecurityWageBase: 176100
  });
  const STATUS = ['single', 'mfj', 'mfs', 'hoh'];
  const n = v => { const x = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[$,\s]/g, '')); return Number.isFinite(x) ? x : 0; };
  const pos = v => Math.max(0, n(v));
  const round2 = v => Math.round(v * 100) / 100;
  function status(s) { if (!STATUS.includes(s)) throw new RangeError('Unknown filing status'); return s; }

  /** Tax on ordinary taxable income from the 2026 rate schedule. */
  function ordinaryTax(taxable, filing, t = Y2026) {
    const brackets = t.brackets[status(filing)];
    let tax = 0, lower = 0;
    const income = pos(taxable);
    for (const [upper, rate] of brackets) {
      if (income <= lower) break;
      tax += (Math.min(income, upper) - lower) * rate;
      lower = upper;
    }
    return round2(tax);
  }
  function marginalRate(taxable, filing, t = Y2026) {
    const income = pos(taxable);
    return t.brackets[status(filing)].find(([upper]) => income <= upper)[1];
  }
  /** Qualified Dividends and Capital Gain Tax Worksheet (Form 1040 instructions), 2026 breakpoints. */
  function taxWithPreferential(taxable, preferential, filing, t = Y2026) {
    const total = pos(taxable), pref = Math.min(pos(preferential), total), ordinary = total - pref;
    const [zeroTop, fifteenTop] = t.capitalGains[status(filing)];
    const atZero = Math.min(pref, Math.max(0, zeroTop - ordinary));
    const atFifteen = Math.min(pref - atZero, Math.max(0, fifteenTop - Math.max(ordinary, zeroTop)));
    const atTwenty = pref - atZero - atFifteen;
    const withPref = ordinaryTax(ordinary, filing, t) + atFifteen * .15 + atTwenty * .20;
    // The worksheet takes the smaller of this and the regular schedule on all income.
    return {tax: round2(Math.min(withPref, ordinaryTax(total, filing, t))), atZero, atFifteen, atTwenty};
  }
  /** Self-employment tax (Schedule SE) on net profit, coordinating the wage base with W-2 Social Security wages. */
  function selfEmploymentTax(netProfit, w2SocialSecurityWages = 0, t = Y2026) {
    const earnings = pos(netProfit) * t.rates.seEarningsFactor;
    if (earnings < 400) return {earnings: round2(earnings), socialSecurity: 0, medicare: 0, total: 0, deduction: 0};
    const room = Math.max(0, t.socialSecurityWageBase - pos(w2SocialSecurityWages));
    const socialSecurity = Math.min(earnings, room) * t.rates.socialSecurity * 2;
    const medicare = earnings * t.rates.medicare * 2;
    const total = round2(socialSecurity + medicare);
    return {earnings: round2(earnings), socialSecurity: round2(socialSecurity), medicare: round2(medicare), total, deduction: round2(total / 2)};
  }
  /** Employee payroll taxes withheld on wages (Social Security up to the wage base, Medicare, Additional Medicare over $200,000). */
  function payrollTax(wages, t = Y2026) {
    const w = pos(wages);
    const socialSecurity = Math.min(w, t.socialSecurityWageBase) * t.rates.socialSecurity;
    const medicare = w * t.rates.medicare;
    // Employers withhold Additional Medicare on wages over $200,000 regardless of filing status.
    const additional = Math.max(0, w - 200000) * t.rates.additionalMedicare;
    return {socialSecurity: round2(socialSecurity), medicare: round2(medicare), additionalMedicareWithheld: round2(additional), total: round2(socialSecurity + medicare + additional)};
  }
  // "Reduced by $100 for each $1,000 by which MAGI exceeds" the threshold: whole $1,000 steps.
  function phaseOut(amount, magi, start, perUnit, unit = 1000) {
    const excess = Math.max(0, magi - start);
    return Math.max(0, amount - Math.floor(excess / unit) * perUnit);
  }
  /**
   * Full federal estimate. Inputs (annual dollars): status, wages, interest, ordinaryDividends,
   * qualifiedDividends (part of ordinaryDividends), shortTermGains, longTermGains (net, may be negative),
   * selfEmployment (net profit), otherIncome, adjustments (above-the-line), itemized, age65 (0-2), blind (0-2),
   * tips, overtime (qualified amounts), credits (nonrefundable, applied to income tax), withholding, estimatedPayments.
   */
  function estimate(input, t = Y2026) {
    const filing = status(input.status || 'single');
    const married = filing === 'mfj' || filing === 'mfs';
    const wages = pos(input.wages), interest = pos(input.interest), dividends = pos(input.ordinaryDividends);
    const qualified = Math.min(pos(input.qualifiedDividends), dividends);
    const st = n(input.shortTermGains), lt = n(input.longTermGains);
    // Net capital loss deductible against other income up to $3,000 ($1,500 married filing separately).
    const netGain = st + lt, lossLimit = filing === 'mfs' ? 1500 : 3000;
    const capitalIncome = netGain >= 0 ? netGain : -Math.min(-netGain, lossLimit);
    const netLongTerm = netGain > 0 ? Math.max(0, Math.min(lt, netGain)) : 0;
    const se = selfEmploymentTax(input.selfEmployment, Math.min(wages, t.socialSecurityWageBase), t);
    const gross = wages + interest + dividends + capitalIncome + n(input.selfEmployment) + n(input.otherIncome);
    const agi = Math.max(0, gross - se.deduction - pos(input.adjustments));
    const people = filing === 'mfj' ? 2 : 1;
    const age65 = Math.min(people, pos(input.age65)), blind = Math.min(people, pos(input.blind));
    const addition = (age65 + blind) * (married ? t.agedBlind.married : t.agedBlind.unmarried);
    const standard = t.standard[filing] + addition;
    const itemized = pos(input.itemized);
    const baseDeduction = Math.max(standard, itemized);
    // Schedule 1-A deductions (2025-2028), claimed whether or not the return itemizes. MAGI is approximated by AGI.
    // Married people must file jointly to claim the senior deduction; each eligible person's $6,000 is reduced by 6% of MAGI over the threshold.
    const seniorEach = filing === 'mfs' ? 0 : Math.max(0, t.senior.amount - Math.max(0, agi - t.senior.phaseStart[filing]) * t.senior.phaseRate);
    const senior = round2(seniorEach * age65);
    const tips = filing === 'mfs' ? 0 : phaseOut(Math.min(pos(input.tips), t.tips.max), agi, t.tips.phaseStart[filing], t.tips.per1000);
    const overtime = filing === 'mfs' ? 0 : phaseOut(Math.min(pos(input.overtime), t.overtime.max[filing]), agi, t.overtime.phaseStart[filing], t.overtime.per1000);
    const deductions = baseDeduction + senior + tips + overtime;
    const taxable = Math.max(0, agi - deductions);
    const preferential = Math.min(taxable, qualified + netLongTerm);
    const income = taxWithPreferential(taxable, preferential, filing, t);
    const incomeTaxAfterCredits = Math.max(0, income.tax - pos(input.credits));
    const investmentIncome = Math.max(0, interest + dividends + Math.max(0, netGain));
    const niit = round2(Math.min(investmentIncome, Math.max(0, agi - t.niitThreshold[filing])) * t.rates.niit);
    const medicareWages = wages + se.earnings;
    const additionalMedicare = round2(Math.max(0, medicareWages - t.additionalMedicareThreshold[filing]) * t.rates.additionalMedicare);
    const total = round2(incomeTaxAfterCredits + se.total + niit + additionalMedicare);
    const paid = pos(input.withholding) + pos(input.estimatedPayments);
    return {
      year: t.year, status: filing, grossIncome: round2(gross), agi: round2(agi),
      deduction: {used: itemized > standard ? 'itemized' : 'standard', standard, itemized, senior, tips, overtime, total: round2(deductions)},
      taxableIncome: round2(taxable), preferentialIncome: round2(preferential),
      incomeTax: income.tax, incomeTaxAfterCredits: round2(incomeTaxAfterCredits), capitalGainsSplit: {atZero: income.atZero, atFifteen: income.atFifteen, atTwenty: income.atTwenty},
      selfEmploymentTax: se.total, netInvestmentIncomeTax: niit, additionalMedicareTax: additionalMedicare, totalTax: total,
      marginalRate: marginalRate(taxable - preferential, filing, t), effectiveRate: gross > 0 ? total / gross : 0,
      payments: round2(paid), balance: round2(paid - total)
    };
  }
  /** Capital gain or loss on one sale (stocks, funds or crypto): proceeds less basis and selling costs. */
  function saleGain({proceeds, costBasis, fees = 0, acquired, sold}) {
    const gain = round2(n(proceeds) - n(costBasis) - pos(fees));
    const a = Date.parse(acquired), s = Date.parse(sold);
    if (!Number.isFinite(a) || !Number.isFinite(s) || s < a) return {gain, term: null};
    // Long term means held more than one year: sold after the one-year anniversary of the purchase date.
    const anniversary = new Date(a); anniversary.setUTCFullYear(anniversary.getUTCFullYear() + 1);
    // The period for a Feb 29 purchase starts March 1. The next Feb 28
    // completes one year. UTC Date would otherwise roll Feb 29 to March 1.
    if (anniversary.getUTCMonth() !== new Date(a).getUTCMonth()) anniversary.setUTCDate(0);
    return {gain, term: s > anniversary.getTime() ? 'long' : 'short'};
  }
  /** Extra federal tax caused by a gain, given the rest of the year's income. */
  function gainImpact(base, gain, term, t = Y2026) {
    const without = estimate(base, t);
    const withGain = estimate({...base, [term === 'long' ? 'longTermGains' : 'shortTermGains']: n(term === 'long' ? base.longTermGains : base.shortTermGains) + n(gain)}, t);
    return {tax: round2(withGain.totalTax - without.totalTax), rate: n(gain) ? (withGain.totalTax - without.totalTax) / n(gain) : 0, without, withGain};
  }
  function estimateSale(input) {
    if (input.jurisdiction !== 'us-federal')
      return {error: 'This estimate covers US federal tax only. No state or other jurisdiction is modeled.'};
    const schedule = [Y2026, sale2025].find(t => t.year === input.year);
    if (!schedule) return {error: 'Choose a supported US federal tax year.'};
    const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) &&
      new Date(s).toISOString().slice(0, 10) === s;
    if (!validDate(input.sold) || !validDate(input.acquired) || input.acquired > input.sold)
      return {error: 'Enter valid dates with the sale on or after the purchase.'};
    if (!input.sold.startsWith(schedule.year + '-'))
      return {error: 'The sale date must fall in the selected tax year. Check both dates and the year.'};
    if (!STATUS.includes(input.status) || ![input.proceeds, input.fees, input.wages, input.costBasis]
      .every(x => Number.isFinite(x) && x >= 0 && x <= 1e9))
      return {error: 'Check your filing status, income and sale amounts.'};
    const sale = saleGain(input);
    const impact = gainImpact({status: input.status, wages: input.wages}, sale.gain, sale.term, schedule);
    return {sale, impact, source: schedule.sources.brackets, verified: schedule.verified};
  }
  /** Required annual payment for estimated tax (Form 1040-ES safe harbors) and the remaining installments. */
  function estimatedPayments({projectedTax, priorYearTax, priorYearAgi, withholding = 0, status: filing = 'single'}) {
    const projected = pos(projectedTax), prior = pos(priorYearTax);
    const highIncome = pos(priorYearAgi) > (filing === 'mfs' ? 75000 : 150000);
    const safeHarbor = prior > 0 ? Math.min(projected * .9, prior * (highIncome ? 1.1 : 1)) : projected * .9;
    const required = Math.max(0, safeHarbor - pos(withholding));
    const owedAfterWithholding = projected - pos(withholding);
    return {required: round2(required), perQuarter: round2(required / 4), owedAfterWithholding: round2(owedAfterWithholding), needed: owedAfterWithholding >= 1000};
  }
  /** Tax-year 2026 estimated tax due dates; the fourth falls in January 2027. */
  const DUE_2026 = Object.freeze(['2026-04-15', '2026-06-15', '2026-09-15', '2027-01-15']);
  const api = Object.freeze({Y2026, STATUS, ordinaryTax, marginalRate, taxWithPreferential, selfEmploymentTax, payrollTax, estimate, saleGain, gainImpact, estimateSale, estimatedPayments, DUE_2026});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FynxTax = api;
})(typeof window === 'undefined' ? globalThis : window);
