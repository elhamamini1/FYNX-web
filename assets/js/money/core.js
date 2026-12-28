/* FYNX Money: record rules and calculations shared by every page under /personal-finance. No network, no storage, no DOM.
 * Money is in the reader's own currency, rates are annual percentages, dates are YYYY-MM-DD in the reader's calendar.
 * Loan payments and schedules come from property-calc.js, so there is one loan formula on the site. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const P = root.FynxPropertyCalc || (node && require('../property-calc.js'));
  const MAX = 1e12, cents = n => Math.round((n + Number.EPSILON) * 100) / 100, sum = (list, f) => list.reduce((s, x) => s + f(x), 0);
  const isNum = n => typeof n === 'number' && Number.isFinite(n);

  // Reject malformed grouping instead of concatenating digits or turning a currency mark into zero.
  // Grouped US amounts retain their meaning in saved records regardless of the device locale.
  function numeric(raw) {
    if (typeof raw === 'number') return raw;
    if (typeof raw !== 'string') return NaN;
    const text = raw.trim().replace(/^−/, '-').replace(/^([+-]?)[$€£₹]\s*/, '$1').replace(/[\u00a0\u202f]/g, ' ');
    if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return Number(text);
    if (/^[+-]?[1-9]\d{0,2}(?:,\d{3})+(?:\.\d*)?$/.test(text)) return Number(text.replace(/,/g, ''));
    if (/^[+-]?[1-9]\d?(?:,\d{2})+,\d{3}(?:\.\d*)?$/.test(text)) return Number(text.replace(/,/g, ''));
    if (/^[+-]?[1-9]\d{0,2}(?: \d{3})+(?:[.,]\d*)?$/.test(text)) return Number(text.replace(/ /g, '').replace(',', '.'));
    if (/^[+-]?(?:\d+|[1-9]\d{0,2}(?:\.\d{3})+),\d+$/.test(text)) return Number(text.replace(/\./g, '').replace(',', '.'));
    return NaN;
  }

  // ---- Dates -------------------------------------------------------------------------------------------------------
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => iso(new Date());
  const parts = s => s.split('-').map(Number);
  const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const isDate = s => { if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false; const [y, m, d] = parts(s); return y >= 1900 && y <= 2200 && m >= 1 && m <= 12 && d >= 1 && d <= daysIn(y, m); };
  const addDays = (s, n) => { const [y, m, d] = parts(s); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
  // A bill due on the 31st falls on the last day of shorter months, then returns to the 31st: `day` keeps the original day.
  const addMonths = (s, n, day) => { const [y, m, d] = parts(s), i = y * 12 + m - 1 + n, yy = Math.floor(i / 12), mm = i % 12 + 1; return `${yy}-${pad(mm)}-${pad(Math.min(day || d, daysIn(yy, mm)))}`; };
  const daysBetween = (a, b) => { const t = s => { const [y, m, d] = parts(s); return Date.UTC(y, m - 1, d); }; return Math.round((t(b) - t(a)) / 864e5); };
  const monthOf = s => s.slice(0, 7);
  const shiftMonth = (m, n) => addMonths(m + '-01', n).slice(0, 7);
  const EVERY = {week: ['Every week', 52 / 12], twoweeks: ['Every 2 weeks', 26 / 12], month: ['Every month', 1], quarter: ['Every 3 months', 1 / 3], half: ['Every 6 months', 1 / 6], year: ['Every year', 1 / 12]};
  const next = (date, every, day) => every === 'week' ? addDays(date, 7) : every === 'twoweeks' ? addDays(date, 14) : addMonths(date, {month: 1, quarter: 3, half: 6, year: 12}[every], day);
  const perMonth = (amount, every) => amount * EVERY[every][1];

  // ---- Records -----------------------------------------------------------------------------------------------------
  const INCOME = ['Salary', 'Business', 'Rent received', 'Interest', 'Dividends', 'Pension and benefits', 'Other income'];
  const SPENDING = ['Housing', 'Utilities', 'Groceries', 'Transport', 'Insurance', 'Health', 'Debt payments', 'Childcare and education', 'Phone and internet', 'Eating out', 'Shopping', 'Subscriptions', 'Travel', 'Giving', 'Taxes', 'Savings and investing', 'Other spending'];
  const ESSENTIAL = new Set(['Housing', 'Utilities', 'Groceries', 'Transport', 'Insurance', 'Health', 'Debt payments', 'Childcare and education', 'Phone and internet', 'Taxes']);
  const ASSETS = {cash: 'Cash and bank accounts', retirement: 'Retirement accounts', property: 'Home and property', vehicle: 'Vehicles', business: 'Business ownership', other: 'Other assets'};
  const DEBTS = {mortgage: 'Mortgage', auto: 'Auto loan', student: 'Student loan', card: 'Credit card', personal: 'Personal loan', secured: 'Other secured loan', other: 'Other debt'};
  const POLICIES = {life: 'Life', health: 'Health', disability: 'Disability', home: 'Home or renters', auto: 'Auto', liability: 'Liability or umbrella', other: 'Other'};
  const CLASSES = {stocks: 'Stocks', bonds: 'Bonds', funds: 'Mixed funds', gold: 'Gold and metals', realestate: 'Real estate', cash: 'Cash', crypto: 'Crypto', other: 'Other'};
  const DOCUMENTS = {will: 'Will', trust: 'Trust', financial: 'Financial power of attorney', medical: 'Medical power of attorney', directive: 'Living will', guardian: 'Guardian for children', letter: 'Letter to my family', other: 'Other document'};
  const COMPOUND = {daily: ['Daily', 365], monthly: ['Monthly', 12], quarterly: ['Quarterly', 4], yearly: ['Yearly', 1], maturity: ['Paid at the end', 0]};
  const CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'NZD', 'CHF', 'JPY', 'INR', 'PKR', 'AED', 'SAR', 'QAR', 'KWD', 'EGP', 'MAD', 'TRY', 'ZAR', 'NGN', 'KES', 'BRL', 'MXN', 'SGD', 'HKD', 'CNY', 'KRW', 'IDR', 'MYR', 'PHP', 'THB', 'VND', 'BDT', 'LKR', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'ILS'];
  // t: text, n: number, d: date, c: choice. `req` fields must be filled in.
  const text = (label, max = 80, req) => ({label, t: 't', max, req}), number = (label, o = {}) => ({label, t: 'n', min: 0, max: MAX, req: true, ...o});
  const pick = (label, options, o = {}) => ({label, t: 'c', options, req: true, ...o}), date = (label, o = {}) => ({label, t: 'd', req: true, ...o});
  const rate = (label, o) => number(label, {max: 100, unit: '%', ...o}), same = list => Object.fromEntries(list.map(x => [x, x]));
  const periods = Object.fromEntries(Object.entries(EVERY).map(([k, v]) => [k, v[0]]));
  const KINDS = {
    tx: {date: date('Date'), type: pick('Type', {out: 'Spending', in: 'Income'}), amount: number('Amount', {over: true}), cat: pick('Category', null), note: text('Description')},
    recurring: {name: text('Name', 60, true), type: pick('Type', {out: 'Bill or spending', in: 'Income'}), amount: number('Amount', {over: true}), cat: pick('Category', null), every: pick('How often', periods), next: date('Next date'), day: number('Day', {req: false, hidden: true, min: 1, max: 31, whole: true})},
    budgets: {cat: pick('Category', null), amount: number('Limit', {over: true}), per: pick('For each', {month: 'Month', year: 'Year'})},
    assets: {name: text('Name', 60, true), kind: pick('Kind', ASSETS), value: number('Value today')},
    debts: {name: text('Name', 60, true), kind: pick('Kind', DEBTS), balance: number('Balance owed'), apr: rate('Interest rate, % a year'), payment: number('Monthly payment'), limit: number('Credit limit, for a card', {req: false})},
    goals: {name: text('Goal', 60, true), kind: pick('Kind', {emergency: 'Emergency fund', short: 'Within 3 years', long: 'More than 3 years away'}), target: number('Target amount', {over: true}), saved: number('Saved so far'), monthly: number('Added each month'), apr: rate('Interest earned, % a year', {req: false}), by: date('Wanted by', {req: false})},
    deposits: {name: text('Bank or account', 60, true), kind: pick('Kind', {fixed: 'Fixed deposit or CD', recurring: 'Recurring deposit'}), amount: number('Amount', {over: true}), apr: rate('Interest rate, % a year'), comp: pick('Interest is added', Object.fromEntries(Object.entries(COMPOUND).map(([k, v]) => [k, v[0]]))), start: date('Start date'), months: number('Term, months', {min: 1, max: 600, whole: true})},
    policies: {name: text('Policy', 60, true), kind: pick('Kind', POLICIES), insurer: text('Insurer', 60), cover: number('Cover amount', {req: false}), premium: number('Premium'), every: pick('Paid', periods), renews: date('Renewal date', {req: false}), note: text('Notes, such as the deductible', 200)},
    holdings: {name: text('Investment', 60, true), kind: pick('Kind', CLASSES), value: number('Value today'), fee: rate('Yearly fee, %', {req: false, max: 20})},
    targets: {kind: pick('Kind', CLASSES), pct: number('Target, %', {max: 100})},
    snapshots: {assets: number('Assets', {min: 0}), debts: number('Debts', {min: 0})},
    // A saved set of inputs for one calculator. `data` is the form as JSON; it is checked again when it is opened.
    projects: {name: text('Name', 60, true), data: text('Inputs', 20000, true)},
    checks: {done: date('Done on')},
    accounts: {name: text('Account', 60, true), kind: pick('Kind', {email: 'Email', bank: 'Bank or card', invest: 'Investing', phone: 'Phone company', other: 'Other'}), twofa: pick('Second step at sign-in', {no: 'No', text: 'Text message', app: 'App or passkey'}), unique: pick('Password used only here', {no: 'No', yes: 'Yes'})},
    documents: {name: pick('Document', DOCUMENTS), state: pick('Status', {none: 'Not started', draft: 'In progress', done: 'Signed'}), where: text('Where it is kept', 120), reviewed: date('Last reviewed', {req: false})},
    beneficiaries: {asset: text('Account or policy', 60, true), person: text('Who receives it', 60, true), rank: pick('Order', {first: 'First', backup: 'Backup'}), share: number('Share, %', {max: 100, over: true}), checked: date('Checked with the provider', {req: false})},
    settings: {currency: pick('Currency', same(CURRENCIES)), fund: number('Emergency fund months', {req: false, max: 36})}
  };
  const spec = kind => { if (!Object.hasOwn(KINDS, kind)) throw Error('Unknown record type.'); return KINDS[kind]; };
  const categories = type => type === 'in' ? INCOME : SPENDING;
  /* Check one record. Returns {value} with only known fields, or {errors: {field: message}}. Used for forms and for every import. */
  function clean(kind, raw) {
    const fields = spec(kind), value = {}, errors = {};
    for (const [key, f] of Object.entries(fields)) {
      let v = raw?.[key]; if (typeof v === 'string') v = v.trim();
      if (v === undefined || v === null || v === '') { if (f.req) errors[key] = f.t === 'c' ? 'Choose one.' : f.t === 'd' ? 'Enter a date.' : f.t === 'n' ? 'Enter a number.' : 'Enter a name.'; continue; }
      if (f.t === 'n') {
        const n = numeric(v);
        if (!isNum(n)) errors[key] = 'Enter a number.';
        else if (f.over ? n <= 0 : n < f.min) errors[key] = f.over ? 'Must be more than 0.' : f.min ? `Must be ${f.min} or more.` : 'Cannot be negative.';
        else if (n > f.max) errors[key] = f.max === MAX ? 'That is too large.' : `Must be ${f.max} or less.`;
        else if (f.whole && !Number.isInteger(n)) errors[key] = 'Enter a whole number.';
        else value[key] = f.unit === '%' ? n : f.whole ? n : cents(n);
      } else if (f.t === 'd') { if (isDate(String(v))) value[key] = v; else errors[key] = 'Enter a real date.'; }
      else if (f.t === 'c') { const options = f.options ? Object.keys(f.options) : null; if (typeof v !== 'string' || v.length > 40 || (options && !options.includes(v))) errors[key] = 'Choose one.'; else value[key] = v; }
      else if (String(v).length > f.max) errors[key] = `Use ${f.max} characters or fewer.`;
      else value[key] = String(v);
    }
    if (kind === 'recurring' && value.next && !value.day) value.day = parts(value.next)[2];
    return Object.keys(errors).length ? {errors} : {value};
  }

  // ---- Income, spending and budgets --------------------------------------------------------------------------------
  function month(tx, m) {
    const rows = tx.filter(t => monthOf(t.date) === m), of = type => rows.filter(t => t.type === type), byCat = list => { const o = {}; for (const t of list) o[t.cat] = cents((o[t.cat] || 0) + t.amount); return Object.entries(o).sort((a, b) => b[1] - a[1]); };
    const income = cents(sum(of('in'), t => t.amount)), spent = cents(sum(of('out'), t => t.amount));
    return {month: m, rows, income, spent, left: cents(income - spent), rate: income > 0 ? (income - spent) / income * 100 : null, inBy: byCat(of('in')), outBy: byCat(of('out'))};
  }
  const history = (tx, m, count) => Array.from({length: count}, (_, i) => { const {income, spent, left} = month(tx, shiftMonth(m, i - count + 1)); return {month: shiftMonth(m, i - count + 1), income, spent, left}; });
  /* A yearly limit is compared with the year so far, a monthly limit with the month. */
  function budget(budgets, tx, m) {
    const y = m.slice(0, 4), spent = (cat, per) => cents(sum(tx.filter(t => t.type === 'out' && t.cat === cat && (per === 'year' ? t.date.slice(0, 4) === y && monthOf(t.date) <= m : monthOf(t.date) === m)), t => t.amount));
    const rows = budgets.map(b => { const used = spent(b.cat, b.per), left = cents(b.amount - used); return {...b, used, left, pct: used / b.amount * 100, monthly: b.per === 'year' ? b.amount / 12 : b.amount}; }).sort((a, b) => b.pct - a.pct);
    const planned = new Set(budgets.map(b => b.cat)), unplanned = month(tx, m).outBy.filter(([cat]) => !planned.has(cat));
    return {rows, unplanned, monthly: cents(sum(rows, r => r.monthly)), yearly: cents(sum(rows, r => r.monthly * 12))};
  }
  const recurringMonthly = list => ({income: cents(sum(list.filter(r => r.type === 'in'), r => perMonth(r.amount, r.every))), bills: cents(sum(list.filter(r => r.type === 'out'), r => perMonth(r.amount, r.every)))});
  /* Average monthly spending over full past months that have records, up to three. The current month is incomplete, so it is left out. */
  function typicalSpending(tx, now = today()) {
    const m = monthOf(now), months = [1, 2, 3].map(i => month(tx, shiftMonth(m, -i))).filter(x => x.spent > 0);
    if (!months.length) return null;
    return {months: months.length, all: cents(sum(months, x => x.spent) / months.length), essential: cents(sum(months, x => sum(x.outBy.filter(([c]) => ESSENTIAL.has(c)), c => c[1])) / months.length)};
  }
  /* What is due soon: bills and income, policy renewals and deposits that mature. Overdue items stay until they are dealt with. */
  function upcoming({recurring = [], policies = [], deposits = []}, now = today(), days = 30) {
    const end = addDays(now, days), out = [];
    for (const r of recurring) if (r.next <= end) out.push({date: r.next, what: r.name, amount: r.amount, type: r.type, kind: 'recurring', id: r.id});
    for (const p of policies) if (p.renews && p.renews <= end) out.push({date: p.renews, what: p.name + ' policy renews', kind: 'policies', id: p.id});
    for (const d of deposits) { const end_ = addMonths(d.start, d.months); if (end_ >= now && end_ <= end) out.push({date: end_, what: d.name + ' deposit matures', kind: 'deposits', id: d.id}); }
    return out.sort((a, b) => a.date.localeCompare(b.date)).map(x => ({...x, days: daysBetween(now, x.date)}));
  }

  // ---- Net worth ---------------------------------------------------------------------------------------------------
  /* Investments and deposits have their own pages and are added here once. Goals are not added: that money already sits in an account. */
  function netWorth({assets = [], holdings = [], deposits = [], debts = []}, now = today()) {
    const by = {}; const add = (k, v) => { if (v) by[k] = cents((by[k] || 0) + v); };
    for (const a of assets) add(ASSETS[a.kind], a.value);
    add('Investments', cents(sum(holdings, h => h.value)));
    add('Deposits, estimated with interest so far', cents(sum(deposits, d => deposit(d, now).now)));
    const owed = {}; for (const d of debts) if (d.balance) owed[DEBTS[d.kind]] = cents((owed[DEBTS[d.kind]] || 0) + d.balance);
    const total = cents(sum(Object.values(by), x => x)), debt = cents(sum(Object.values(owed), x => x));
    const sort = o => Object.entries(o).sort((a, b) => b[1] - a[1]);
    return {assets: total, debts: debt, net: cents(total - debt), assetsBy: sort(by), debtsBy: sort(owed), ratio: total > 0 ? debt / total * 100 : null};
  }

  // ---- Debts and loans ---------------------------------------------------------------------------------------------
  /* Month by month until every balance is zero. Interest is added first, then minimum payments, then all spare money goes to one debt:
   * snowball = smallest balance, avalanche = highest rate, minimum = no spare money and freed payments are not reused.
   * A debt still open after 100 years is reported as one these payments never clear. */
  function debtPlan(debts, extra = 0, method = 'avalanche') {
    const list = debts.filter(d => d.balance > 0).map(d => ({id: d.id, name: d.name, apr: d.apr, min: d.payment, left: d.balance, interest: 0, months: null}));
    const start = cents(sum(list, d => d.left)); let interest = 0, m = 0; const points = [start];
    if (!list.length) return {months: 0, interest: 0, paid: 0, order: [], points: [0], done: true};
    const pool = sum(list, d => d.min) + extra, rank = {snowball: (a, b) => a.left - b.left || b.apr - a.apr, avalanche: (a, b) => b.apr - a.apr || a.left - b.left}[method];
    while (m < 1200 && list.some(d => d.left > 0.004)) {
      m++;
      for (const d of list) if (d.left > 0) { const i = d.left * d.apr / 1200; d.left += i; d.interest += i; interest += i; }
      let spare = pool;
      for (const d of list) if (d.left > 0) { const pay = Math.min(d.min, d.left); d.left -= pay; spare -= pay; }
      if (rank) while (spare > 0.004) { const d = list.filter(x => x.left > 0.004).sort(rank)[0]; if (!d) break; const pay = Math.min(spare, d.left); d.left -= pay; spare -= pay; }
      for (const d of list) if (d.left <= 0.004 && d.months === null) { d.left = 0; d.months = m; }
      const after = sum(list, d => d.left); points.push(cents(after));
      if (after > 1e15) break;
    }
    if (list.some(d => d.left > 0.004)) return {done: false, stuck: list.filter(d => d.left > 0.004).map(d => d.name), months: null, interest: null, order: [], points};
    return {done: true, months: m, interest: cents(interest), paid: cents(start + interest), points, order: list.map(d => ({id: d.id, name: d.name, months: d.months, interest: cents(d.interest)})).sort((a, b) => a.months - b.months)};
  }
  const dti = (debts, income, housing = 0) => income > 0 ? {total: (sum(debts, d => d.balance > 0 ? d.payment : 0) + housing) / income * 100, housing: (sum(debts.filter(d => d.kind === 'mortgage' && d.balance > 0), d => d.payment) + housing) / income * 100} : null;
  function loan({amount, apr, months, extra = 0, fees = 0}) {
    const run = e => P.amortize({principal: amount, apr, years: months / 12, extra: e}), base = run(0), fast = extra ? run(extra) : base;
    return {monthly: base.monthly, months: fast.months, interest: fast.totalInterest, total: amount + fast.totalInterest + fees, rows: fast.rows, base, savedMonths: base.months - fast.months, savedInterest: base.totalInterest - fast.totalInterest, effective: fees ? effectiveRate(amount - fees, base.monthly, months) : apr};
  }
  /* Yearly rate that makes the payments equal the money actually received, so fees are included. */
  function effectiveRate(received, payment, months) {
    if (!(received > 0) || !(payment > 0)) return null;
    let lo = 0, hi = 1000; const value = r => P.loanFor(payment, r, months / 12);
    if (payment * months <= received) return 0;
    for (let i = 0; i < 100; i++) { const mid = (lo + hi) / 2; if (value(mid) > received) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }
  function refinance({balance, apr, months, newApr, newMonths, fees = 0}) {
    const old = P.amortize({principal: balance, apr, years: months / 12}), now = P.amortize({principal: balance, apr: newApr, years: newMonths / 12}), monthlySaving = old.monthly - now.monthly;
    return {oldMonthly: old.monthly, newMonthly: now.monthly, monthlySaving, breakEven: monthlySaving > 0 ? Math.ceil(fees / monthlySaving) : null, oldCost: old.totalPaid, newCost: now.totalPaid + fees, saving: old.totalPaid - now.totalPaid - fees};
  }

  // ---- Savings -----------------------------------------------------------------------------------------------------
  /* Interest is added monthly, then the monthly amount goes in at the end of the month. */
  function goal({target, saved, monthly, apr = 0, by}, now = today()) {
    const r = (apr || 0) / 1200; let left = null;
    if (by) { const n = (parts(by)[0] - parts(now)[0]) * 12 + parts(by)[1] - parts(now)[1]; left = Math.max(0, n - (parts(by)[2] < parts(now)[2] ? 1 : 0)); }
    let balance = saved, months = 0; const points = [saved];
    while (balance < target - 0.004 && months < 1200) { const before = balance; balance = balance * (1 + r) + monthly; if (balance <= before + 1e-9) { months = null; break; } months++; points.push(cents(balance)); }
    if (months === 1200 && balance < target - 0.004) months = null;
    const grow = left ? Math.pow(1 + r, left) : 1, gap = target - saved * grow;
    const needed = left === null ? null : gap <= 0 ? 0 : left === 0 ? gap : r ? gap * r / (grow - 1) : gap / left;
    return {pct: Math.min(100, saved / target * 100), months, date: months === null ? null : addMonths(now, months), monthsLeft: left, needed: needed === null ? null : cents(needed), onTrack: left === null ? null : months !== null && months <= left, points};
  }
  /* Fixed deposit or CD: one amount. Recurring deposit: the same amount at the start of each month.
   * `now` is the estimated value today; banks can round or count days differently. */
  function deposit({kind, amount, apr, comp, start, months}, at) {
    const n = COMPOUND[comp][1], factor = m => n ? Math.pow(1 + apr / 100 / n, n * m / 12) : 1 + apr / 100 * m / 12;
    const value = m => kind === 'recurring' ? sum(Array.from({length: Math.min(months, Math.floor(m) + 1)}, (_, i) => i), i => amount * factor(m - i)) : amount * factor(m);
    const paid = kind === 'recurring' ? amount * months : amount, end = value(months), out = {paid: cents(paid), end: cents(end), interest: cents(end - paid), apy: n ? (Math.pow(1 + apr / 100 / n, n) - 1) * 100 : months ? (Math.pow(factor(months), 12 / months) - 1) * 100 : 0};
    if (start) { out.matures = addMonths(start, months); if (at) { const total = daysBetween(start, out.matures), done = Math.max(0, Math.min(total, daysBetween(start, at))); out.now = at < start ? 0 : cents(done === total ? end : value(months * done / total)); } }
    return out;
  }
  const afterTax = (d, tax, inflation, months) => { const kept = d.interest * (1 - tax / 100), end = d.paid + kept; return {kept: cents(kept), end: cents(end), real: cents(end / Math.pow(1 + inflation / 100, months / 12))}; };

  // ---- Protection --------------------------------------------------------------------------------------------------
  function lifeNeeds({income, years, debts, education, final, savings, cover}) { const need = income * years + debts + education + final, have = savings + cover; return {need: cents(need), have: cents(have), gap: cents(Math.max(0, need - have))}; }
  function disability({spending, employer, other, savings}) { const gap = Math.max(0, spending - employer - other); return {gap: cents(gap), months: gap ? savings / gap : null}; }
  /* Yearly cost of a health plan for a given amount of covered care, before any employer or tax credit differences. */
  function healthPlan({premium, deductible, share, limit}, care) { const own = Math.min(limit, Math.min(care, deductible) + Math.max(0, care - deductible) * share / 100); return {premiums: cents(premium * 12), own: cents(own), total: cents(premium * 12 + own)}; }

  // ---- Investing ---------------------------------------------------------------------------------------------------
  function allocation(holdings, targets, fresh = 0) {
    const total = sum(holdings, h => h.value), after = total + fresh, want = Object.fromEntries(targets.map(t => [t.kind, t.pct])), set = cents(sum(targets, t => t.pct));
    const kinds = Object.keys(CLASSES).filter(k => holdings.some(h => h.kind === k) || want[k]);
    const rows = kinds.map(k => { const value = sum(holdings.filter(h => h.kind === k), h => h.value), pct = total ? value / total * 100 : 0, target = want[k] ?? 0; return {kind: k, name: CLASSES[k], value: cents(value), pct, target, drift: pct - target, trade: cents(after * target / 100 - value)}; });
    // New money only: fill the largest shortfalls first and sell nothing.
    const short = rows.map(r => ({kind: r.kind, need: Math.max(0, r.trade)})), needed = sum(short, s => s.need);
    for (const r of rows) { const n = short.find(s => s.kind === r.kind).need; r.add = needed > 0 && fresh > 0 ? cents(fresh * n / needed) : 0; }
    const fees = sum(holdings, h => h.value * (h.fee || 0) / 100);
    return {total: cents(total), rows, set, ready: Math.abs(set - 100) < 0.01, fees: cents(fees), feeRate: total ? fees / total * 100 : 0, largest: holdings.length && total ? holdings.reduce((a, b) => b.value > a.value ? b : a) : null};
  }
  /* The same investment with and without its yearly fee. Returns are an assumption, never a forecast. */
  function feeCost({value, monthly, growth, fee, years}) { const run = rate => { const r = Math.pow(1 + rate / 100, 1 / 12) - 1; let v = value; const points = [value]; for (let i = 1; i <= years * 12; i++) { v = v * (1 + r) + monthly; if (i % 12 === 0) points.push(cents(v)); } return points; }; const without = run(growth), net = run(((1 + growth / 100) * (1 - fee / 100) - 1) * 100); return {without, net, cost: cents(without.at(-1) - net.at(-1))}; }

  // ---- Bank statement import ---------------------------------------------------------------------------------------
  function parseCSV(source) {
    const s = String(source).replace(/^\uFEFF/, ''), head = s.slice(0, s.search(/[\r\n]|$/)), sep = [',', ';', '\t'].sort((a, b) => head.split(b).length - head.split(a).length)[0];
    const rows = []; let row = [], cell = '', quoted = false;
    for (let i = 0; i < s.length; i++) { const c = s[i];
      if (quoted) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
      else if (c === '"') quoted = true; else if (c === sep) { row.push(cell.trim()); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = ''; } else cell += c; }
    row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
    return rows;
  }
  const amountOf = v => { let s = String(v ?? '').trim(); if (!s) return null; const minus = /^\(.*\)$/.test(s) || /-/.test(s); s = s.replace(/[^\d.,]/g, ''); if (/,\d{1,2}$/.test(s) && (!s.includes('.') || s.lastIndexOf('.') < s.lastIndexOf(','))) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, ''); const n = s ? Number(s) : NaN; return isNum(n) ? (minus ? -n : n) : null; };
  const dateOf = (v, order) => { const s = String(v ?? '').trim(); let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/), y, mo, d; if (m) [, y, mo, d] = m; else if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})/))) { y = m[3].length === 2 ? '20' + m[3] : m[3]; [mo, d] = order === 'dmy' ? [m[2], m[1]] : [m[1], m[2]]; } else return null; const out = `${y}-${pad(+mo)}-${pad(+d)}`; return isDate(out) ? out : null; };
  /* Files banks offer besides CSV: OFX and QFX (Quicken Web Connect), and QIF. They become the same rows as a CSV file. */
  function parseBankFile(source) {
    const text = String(source).replace(/^\uFEFF/, ''), head = ['Date', 'Description', 'Amount'], plain = s => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, '’').replace(/\s+/g, ' ').trim();
    if (/<OFX>/i.test(text)) { const tag = (block, name) => plain(block.match(new RegExp(`<${name}>([^<\\r\\n]*)`, 'i'))?.[1] || ''), rows = text.split(/<STMTTRN>/i).slice(1).map(part => part.split(/<\/STMTTRN>|<\/BANKTRANLIST>/i)[0]).map(b => { const d = tag(b, 'DTPOSTED'), name = tag(b, 'NAME') || tag(b, 'PAYEE'), memo = tag(b, 'MEMO'); return [/^\d{8}/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : d, memo && memo.toLowerCase() !== name.toLowerCase() ? `${name} ${memo}`.trim() : name, tag(b, 'TRNAMT')]; }); return {kind: 'OFX', rows: [head, ...rows]}; }
    if (/^!Type:(Bank|Cash|CCard|Oth)/im.test(text)) { const rows = text.split(/^\^\s*$/m).map(b => { const get = k => b.split(/\r?\n/).filter(l => l[0] === k && !l.startsWith('!')).map(l => l.slice(1).trim())[0] || ''; return [get('D').replace(/'\s*(\d\d)$/, '/20$1').replace(/'\s*(\d{4})$/, '/$1').replace(/\s+/g, ''), [get('P'), get('M')].filter((x, i, l) => x && l.indexOf(x) === i).join(' '), get('T') || get('U')]; }).filter(r => r[0] && r[2]); return {kind: 'QIF', rows: [head, ...rows]}; }
    return {kind: 'CSV', rows: parseCSV(text)};
  }
  /* Guess which column is which from the first row. A day above 12 settles the date order. */
  function guessColumns(rows) {
    const head = (rows[0] || []).map(h => h.toLowerCase()), find = (...words) => head.findIndex(h => words.some(w => h.includes(w)));
    const out = {date: find('date'), note: find('description', 'details', 'merchant', 'payee', 'narration', 'memo', 'name', 'reference'), amount: find('amount', 'value'), debit: find('debit', 'withdraw', 'paid out', 'money out'), credit: find('credit', 'deposit', 'paid in', 'money in')};
    if (out.debit >= 0 && out.credit >= 0) out.amount = -1; else out.debit = out.credit = -1;
    const cells = rows.slice(1).map(r => r[out.date] || ''), first = cells.map(c => +(c.match(/^(\d{1,2})[-/.]\d{1,2}[-/.]/) || [])[1]).filter(Boolean), second = cells.map(c => +(c.match(/^\d{1,2}[-/.](\d{1,2})[-/.]/) || [])[1]).filter(Boolean);
    out.order = first.some(n => n > 12) ? 'dmy' : 'mdy'; out.sure = !first.length || first.some(n => n > 12) || second.some(n => n > 12);
    return out;
  }
  const hash = s => { let a = 0x811c9dc5, b = 0x1000193; for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 0x01000193); b = Math.imul(b ^ s.charCodeAt(i), 0x5bd1e995) + 1; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
  /* Bank rows to records. The id comes from the row itself, so importing the same file twice adds nothing.
   * A category is copied from the latest earlier record with the same description; otherwise it is left as "Other". */
  function fromStatement(rows, map, known = []) {
    const out = [], bad = [], seen = {}, past = {}; for (const t of [...known].sort((a, b) => a.date.localeCompare(b.date))) if (t.note) past[t.type + t.note.toLowerCase()] = t.cat;
    rows.slice(1).forEach((r, i) => {
      const d = dateOf(r[map.date], map.order), one = map.amount >= 0 ? amountOf(r[map.amount]) : null, credit = map.amount >= 0 ? null : Math.abs(amountOf(r[map.credit]) || 0), debit = map.amount >= 0 ? null : Math.abs(amountOf(r[map.debit]) || 0);
      let signed = map.amount >= 0 ? one : credit - debit; if (map.flip && signed) signed = -signed;
      if (!d || !signed) { bad.push(i + 2); return; }
      const type = signed > 0 ? 'in' : 'out', note = (r[map.note] || '').slice(0, 80), amount = cents(Math.abs(signed)), k = `${d}|${type}|${amount}|${note}`; seen[k] = (seen[k] || 0) + 1;
      out.push({id: `${monthOf(d)}.i${hash(k + '|' + seen[k])}`, date: d, type, amount, cat: past[type + note.toLowerCase()] || (type === 'in' ? 'Other income' : 'Other spending'), note});
    });
    return {items: out, bad};
  }

  // ---- Calendar file -----------------------------------------------------------------------------------------------
  /* Reminders that work without FYNX running: the file goes into the reader's own calendar. */
  function calendar(events, stamp = new Date()) {
    const safe = s => String(s).replace(/([\\;,])/g, '\\$1').replace(/[\r\n]+/g, ' '), rule = {week: 'FREQ=WEEKLY', twoweeks: 'FREQ=WEEKLY;INTERVAL=2', month: 'FREQ=MONTHLY', quarter: 'FREQ=MONTHLY;INTERVAL=3', half: 'FREQ=MONTHLY;INTERVAL=6', year: 'FREQ=YEARLY'};
    // Days 29 to 31 do not exist in every month, so those use "last matching day" and never skip a month.
    const repeat = e => { if (!e.every) return ''; const day = e.day || parts(e.date)[2]; return 'RRULE:' + rule[e.every] + (day > 28 && !/week/.test(e.every) ? `${e.every === 'year' ? `;BYMONTH=${parts(e.date)[1]}` : ''};BYMONTHDAY=${Array.from({length: day - 27}, (_, i) => 28 + i).join(',')};BYSETPOS=-1` : ''); };
    const fold = l => l.replace(/(.{72})(?=.)/gu, '$1\r\n '), t = stamp.toISOString().replace(/[-:]|\.\d+/g, '');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FYNX//Money//EN', ...events.flatMap(e => ['BEGIN:VEVENT', `UID:${e.id}@fynx-money`, `DTSTAMP:${t}`, `DTSTART;VALUE=DATE:${e.date.replace(/-/g, '')}`, `SUMMARY:${safe(e.what)}`, ...(repeat(e) ? [repeat(e)] : []), 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${safe(e.what)}`, `TRIGGER:-P${e.before ?? 2}D`, 'END:VALARM', 'END:VEVENT']), 'END:VCALENDAR', ''].map(fold).join('\r\n');
  }

  const api = {KINDS, INCOME, SPENDING, ESSENTIAL, ASSETS, DEBTS, POLICIES, CLASSES, COMPOUND, DOCUMENTS, EVERY, CURRENCIES, categories, clean, numeric, cents, today, isDate, addDays, addMonths, daysBetween, monthOf, shiftMonth, next, perMonth, month, history, budget, recurringMonthly, typicalSpending, upcoming, netWorth, debtPlan, dti, loan, effectiveRate, refinance, goal, deposit, afterTax, lifeNeeds, disability, healthPlan, allocation, feeCost, parseCSV, parseBankFile, amountOf, dateOf, guessColumns, fromStatement, calendar};
  root.FynxMoney = api; if (node) module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
