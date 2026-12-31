/* FYNX Tax Center calculators (2026, plus 2025 for a single sale). Uses assets/js/tax-engine.js; nothing typed here leaves the browser. */
(function () {
  'use strict';
  const host = document.querySelector('[data-tax-calculators]');
  const T = window.FynxTax;
  if (!host || !T) return;
  const money = v => (v < 0 ? '−' : '') + Math.abs(v).toLocaleString('en-US', {style: 'currency', currency: 'USD', maximumFractionDigits: 0});
  const pct = v => (v * 100).toFixed(1) + '%';
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const STATUS = [['single', 'Single'], ['mfj', 'Married filing jointly'], ['hoh', 'Head of household'], ['mfs', 'Married filing separately']];
  // Field: [name, label, type, default, help]
  const CALCS = [
    {id: 'federal', title: 'Federal income tax & refund estimator', fields: [
      ['status', 'Filing status', 'status', 'single'], ['wages', 'Wages (W-2 box 1)', 'money', '85000'], ['selfEmployment', 'Self-employment net profit', 'money', '0'],
      ['interest', 'Taxable interest', 'money', '0'], ['ordinaryDividends', 'Ordinary dividends', 'money', '0'], ['qualifiedDividends', '…of which qualified', 'money', '0'],
      ['shortTermGains', 'Net short-term gains (loss as negative)', 'signed', '0'], ['longTermGains', 'Net long-term gains (loss as negative)', 'signed', '0'],
      ['otherIncome', 'Other taxable income', 'signed', '0'], ['adjustments', 'Adjustments (IRA, HSA, student loan interest)', 'money', '0'],
      ['itemized', 'Itemized deductions (0 to use standard)', 'money', '0'], ['age65', 'People age 65+', 'count', '0'], ['blind', 'People who are blind', 'count', '0'],
      ['tips', 'Qualified tips', 'money', '0'], ['overtime', 'Qualified overtime premium', 'money', '0'], ['credits', 'Nonrefundable credits', 'money', '0'],
      ['withholding', 'Federal tax withheld (W-2 box 2, 1099s)', 'money', '9000'], ['estimatedPayments', 'Estimated payments made', 'money', '0']
    ], run: v => {
      const r = T.estimate(v);
      return {headline: r.balance >= 0 ? ['Estimated refund', money(r.balance)] : ['Estimated amount owed', money(-r.balance)], rows: [
        ['Adjusted gross income', money(r.agi)], ['Deductions (' + r.deduction.used + (r.deduction.senior + r.deduction.tips + r.deduction.overtime ? ' + Schedule 1-A' : '') + ')', money(r.deduction.total)],
        ['Taxable income', money(r.taxableIncome)], ['Income tax', money(r.incomeTax)], ['Self-employment tax', money(r.selfEmploymentTax)],
        ['Net investment income tax', money(r.netInvestmentIncomeTax)], ['Additional Medicare tax', money(r.additionalMedicareTax)], ['Total federal tax', money(r.totalTax)],
        ['Marginal rate (ordinary income)', pct(r.marginalRate)], ['Effective rate on gross income', pct(r.effectiveRate)], ['Payments', money(r.payments)]
      ], note: 'Senior, tips and overtime deductions are phased out using AGI as modified AGI. Excludes the alternative minimum tax, refundable credits and state tax.'};
    }},
    {id: 'gains', title: 'Capital gains & crypto gains calculator', fields: [
      ['jurisdiction', 'Tax jurisdiction', 'jurisdiction', 'us-federal'], ['year', 'Tax year of sale', 'year', '2026'],
      ['status', 'Filing status', 'status', 'single'], ['proceeds', 'Sale proceeds', 'money', '15000'], ['costBasis', 'Cost basis (what you paid, incl. purchase fees)', 'money', '10000'],
      ['fees', 'Selling fees', 'money', '25'], ['acquired', 'Date acquired', 'date', '2025-03-01'], ['sold', 'Date sold', 'date', '2026-06-01'],
      ['wages', 'Your other taxable wages', 'money', '70000']
    ], run: v => {
      const result = T.estimateSale(v);
      if (result.error) return result;
      const {sale, impact, source, verified} = result;
      return {source, verified, headline: [v.year + ' US federal tax change', money(impact.tax)], rows: [
        ['Gain or loss', money(sale.gain)], ['Holding period', sale.term === 'long' ? 'Long term (held more than one year)' : 'Short term (one year or less)'],
        ['Tax as share of the gain', sale.gain > 0 ? pct(impact.rate) : '—'], ['Taxable income without the sale', money(impact.without.taxableIncome)], ['Taxable income with the sale', money(impact.withGain.taxableIncome)]
      ], note: 'Example for one taxable sale and wages only, using the standard deduction. Includes net investment income tax where applicable. Excludes state taxes, wash sales, special rates and carryovers. Losses may offset up to $3,000 of ordinary income ($1,500 if married filing separately).'};
    }},
    {id: 'se', title: 'Self-employment tax calculator', fields: [
      ['profit', 'Net profit (Schedule C)', 'money', '60000'], ['w2', 'W-2 Social Security wages from a job', 'money', '0']
    ], run: v => {
      const r = T.selfEmploymentTax(v.profit, v.w2);
      return {headline: ['Self-employment tax', money(r.total)], rows: [['Net earnings (92.35% of profit)', money(r.earnings)], ['Social Security part (12.4%)', money(r.socialSecurity)], ['Medicare part (2.9%)', money(r.medicare)], ['Deductible half', money(r.deduction)]],
        note: 'No tax below $400 of net earnings. The Social Security part stops at the $184,500 wage base, counting W-2 wages first. Income tax on the profit is separate.'};
    }},
    {id: 'paycheck', title: 'Paycheck calculator', fields: [
      ['status', 'Filing status', 'status', 'single'], ['salary', 'Annual salary', 'money', '75000'], ['periods', 'Pay frequency', 'freq', '26'],
      ['pretax', 'Annual pre-tax deductions (401(k), HSA, premiums)', 'money', '4500']
    ], run: v => {
      const taxableWages = Math.max(0, v.salary - v.pretax);
      const r = T.estimate({status: v.status, wages: taxableWages});
      const fica = T.payrollTax(v.salary); // 401(k) deferrals stay subject to Social Security and Medicare
      const per = x => money(x / v.periods);
      const net = v.salary - v.pretax - r.incomeTax - fica.total;
      return {headline: ['Estimated take-home per paycheck', per(net)], rows: [['Gross pay', per(v.salary)], ['Pre-tax deductions', per(v.pretax)], ['Federal income tax', per(r.incomeTax)], ['Social Security', per(fica.socialSecurity)], ['Medicare', per(fica.medicare + fica.additionalMedicareWithheld)], ['Annual take-home', money(net)]],
        note: 'Federal income tax is spread evenly from your estimated annual liability; your employer uses IRS withholding tables and your W-4, so actual withholding can differ. HSA and health premiums through a cafeteria plan are also exempt from FICA, which this simple model ignores. State and local taxes are not included.'};
    }},
    {id: 'quarterly', title: 'Quarterly estimated tax calculator', fields: [
      ['status', 'Filing status', 'status', 'single'], ['projectedTax', 'Projected 2026 total tax', 'money', '18000'], ['withholding', 'Expected withholding', 'money', '4000'],
      ['priorYearTax', '2025 total tax (Form 1040 line 24)', 'money', '15000'], ['priorYearAgi', '2025 AGI', 'money', '110000']
    ], run: v => {
      const r = T.estimatedPayments(v);
      return {headline: [r.needed ? 'Pay each quarter' : 'Estimated payments likely not required', r.needed ? money(r.perQuarter) : money(0)], rows: [
        ['Required annual payment (safe harbor)', money(r.required)], ['Owed after withholding', money(r.owedAfterWithholding)], ['2026 due dates', T.DUE_2026.map(d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'})).join(' · ')]],
        note: 'Safe harbor: the smaller of 90% of this year\'s tax or 100% of last year\'s (110% if last year\'s AGI was over $150,000; $75,000 married filing separately). Payments are not required if you will owe less than $1,000 after withholding.'};
    }}
  ];
  function field([name, label, type, value]) {
    const wrap = el('label', 'tx-field'); wrap.append(el('span', '', label));
    let input;
    if (type === 'status') { input = el('select'); for (const [v, l] of STATUS) input.add(new Option(l, v, v === value, v === value)); }
    else if (type === 'jurisdiction' || type === 'year') {
      const options = type === 'year' ? [['2026', '2026'], ['2025', '2025']] :
        [['us-federal', 'United States · Federal'], ['other', 'State or other jurisdiction']];
      input = el('select');
      for (const [v, l] of options) input.add(new Option(l, v, v === value, v === value));
    }
    else if (type === 'freq') { input = el('select'); for (const [v, l] of [['52', 'Weekly'], ['26', 'Every two weeks'], ['24', 'Twice a month'], ['12', 'Monthly']]) input.add(new Option(l, v, v === value, v === value)); }
    else {
      input = el('input'); input.value = value;
      if (type === 'date') input.type = 'date';
      else { input.type = 'text'; input.inputMode = type === 'signed' ? 'text' : 'decimal'; input.autocomplete = 'off'; input.spellcheck = false; }
      if (type === 'count') { input.inputMode = 'numeric'; }
    }
    input.name = name; wrap.append(input); return wrap;
  }
  function read(form, calc) {
    const v = {}, errors = [];
    for (const [name, label, type] of calc.fields) {
      const raw = form.elements[name].value;
      if (type === 'status' || type === 'date' || type === 'jurisdiction') { v[name] = raw; continue; }
      if (calc.id === 'gains' && type === 'money' &&
          !/^\$?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(raw.trim())) {
        errors.push(label + ' must be a nonnegative amount, such as 1000.00. Enter 0 if none.');
        continue;
      }
      const x = Number(String(raw).replace(/[$,\s]/g, '') || 0);
      if (!Number.isFinite(x)) { errors.push(label + ' must be a number.'); continue; }
      if ((type === 'money' || type === 'count' || type === 'freq') && x < 0) { errors.push(label + ' cannot be negative.'); continue; }
      if (type === 'count' && (x % 1 || x > 2)) { errors.push(label + ' must be 0, 1 or 2.'); continue; }
      if (Math.abs(x) > 1e9) { errors.push(label + ' is too large.'); continue; }
      v[name] = x;
    }
    if (v.qualifiedDividends > (v.ordinaryDividends || 0)) errors.push('Qualified dividends cannot exceed ordinary dividends.');
    return {v, errors};
  }
  const tabs = el('div', 'tx-tabs'); tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Tax calculators');
  const panel = el('div', 'tx-panel'); panel.setAttribute('role', 'tabpanel');
  function show(index) {
    const calc = CALCS[index];
    [...tabs.children].forEach((b, i) => { b.setAttribute('aria-selected', String(i === index)); b.tabIndex = i === index ? 0 : -1; });
    panel.setAttribute('aria-labelledby', 'tx-tab-' + calc.id);
    const form = el('form', 'tx-form'); form.noValidate = true;
    calc.fields.forEach(f => form.append(field(f)));
    const out = el('div', 'tx-result'); out.setAttribute('role', 'status'); out.setAttribute('aria-live', 'polite');
    const render = () => {
      const {v, errors} = read(form, calc);
      out.replaceChildren();
      if (errors.length) { out.append(el('p', 'tx-error', errors.join(' '))); return; }
      let r; try { r = calc.run(v); } catch (e) { out.append(el('p', 'tx-error', 'Check the inputs and try again.')); return; }
      if (r.error) { out.append(el('p', 'tx-error', r.error)); return; }
      const head = el('p', 'tx-headline'); head.append(el('span', '', r.headline[0]), el('strong', '', r.headline[1])); out.append(head);
      const dl = el('dl', 'tx-rows'); for (const [k, val] of r.rows) { const d = el('div'); d.append(el('dt', '', k), el('dd', '', val)); dl.append(d); } out.append(dl);
      if (r.source) {
        const note = el('p', 'tx-note', r.note + ' Educational estimate only. ');
        const source = el('a', '', 'IRS tax tables for ' + v.year);
        source.href = r.source;
        const deduction = el('a', '', 'standard deductions');
        deduction.href = T.Y2026.sources.release;
        note.append(source, ' and ', deduction, ' · checked ' + r.verified + '.');
        out.append(note);
        return;
      }
      out.append(el('p', 'tx-note', r.note + ' Tax year 2026 figures from IRS Rev. Proc. 2025-32 and the SSA, checked ' + T.Y2026.verified + '. Educational estimate, not tax advice.'));
    };
    form.addEventListener('input', render); form.addEventListener('submit', e => { e.preventDefault(); render(); });
    panel.replaceChildren(el('h3', 'tx-title', calc.title), form, out);
    render();
  }
  CALCS.forEach((c, i) => {
    const b = el('button', 'tx-tab', c.title.replace(/ calculator| estimator/, '')); b.type = 'button'; b.id = 'tx-tab-' + c.id; b.setAttribute('role', 'tab');
    b.addEventListener('click', () => show(i));
    b.addEventListener('keydown', e => { const k = {ArrowRight: 1, ArrowLeft: -1}[e.key]; if (k) { const j = (i + k + CALCS.length) % CALCS.length; show(j); tabs.children[j].focus(); } });
    tabs.append(b);
  });
  host.replaceChildren(tabs, panel);
  const start = Math.max(0, CALCS.findIndex(c => location.hash === '#calc-' + c.id));
  show(start);
  if (location.hash === '#calc-' + CALCS[start].id) host.scrollIntoView?.({block: 'start'});
})();
