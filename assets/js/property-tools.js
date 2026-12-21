/* FYNX Real Estate tools: 14 property calculators (formulas in property-calc.js) and US housing indicators from FRED
 * (published hourly by the world-data job as housing.json). Mounted by world-features.js on every Real Estate page. */
(function (root) {
  'use strict';
  const doc = root.document;
  const P = root.FynxPropertyCalc;
  const DATA = 'https://raw.githubusercontent.com/elhamamini1/FYNX-web/world-data/housing.json';
  const PACKAGED = '/assets/world/housing.json';
  const el = (tag, cls, text) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const usd = n => !Number.isFinite(n) ? '—' : n.toLocaleString('en-US', {style: 'currency', currency: 'USD', maximumFractionDigits: Math.abs(n) >= 1000 ? 0 : 2});
  const pct = (n, d = 2) => !Number.isFinite(n) ? '—' : n.toLocaleString('en-US', {maximumFractionDigits: d, minimumFractionDigits: d}) + '%';
  const num = (n, d = 1) => !Number.isFinite(n) ? '—' : n.toLocaleString('en-US', {maximumFractionDigits: d});
  const months = n => { const y = Math.floor(n / 12), m = n % 12; return [y ? y + (y === 1 ? ' year' : ' years') : '', m ? m + (m === 1 ? ' month' : ' months') : ''].filter(Boolean).join(' ') || '0 months'; };

  /* Example inputs: shown only when the reader asks for them, and labelled as an example. */
  const EXAMPLES = {
    mortgage: {price: 400000, down: 80000, apr: 6.5, years: 30, tax: 4800, insurance: 1800, hoa: 0, pmi: 0},
    affordability: {income: 9000, debt: 600, front: 28, back: 36, costs: 600, down: 60000, apr: 6.5, years: 30},
    downPayment: {price: 400000, percent: 10, closing: 12000},
    amortization: {price: 400000, down: 80000, apr: 6.5, years: 30, extra: 200},
    rentVsBuy: {price: 400000, down: 80000, apr: 6.5, years: 30, costs: 700, setup: 30000, horizon: 7, sale: 450000, rent: 2400, rentGrowth: 3},
    rentalROI: {price: 300000, down: 75000, closing: 9000, rehab: 10000, apr: 7, years: 30, rent: 2600, vacancy: 5, tax: 3600, insurance: 1500, hoa: 0, management: 8, maintenance: 5, other: 50, appreciation: 2},
    rentalYield: {price: 300000, rent: 2600, expenses: 9000},
    capRate: {income: 120000, expenses: 45000, value: 1100000, target: 6.5},
    cashFlow: {price: 300000, down: 75000, apr: 7, years: 30, rent: 2600, vacancy: 5, tax: 3600, insurance: 1500, hoa: 0, management: 8, maintenance: 5, other: 50},
    propertyTax: {value: 400000, assessment: 100, exemption: 0, rate: 1.1},
    refinance: {balance: 300000, rate: 7.25, remaining: 27, newRate: 6.25, newTerm: 30, costs: 6000},
    closingCosts: {price: 400000, loan: 320000, lender: 1500, points: 0, appraisal: 1100, title: 2500, transfer: 0.5, prepaids: 3000, other: 0},
    dti: {income: 9000, housing: 2600, debts: 600},
    investmentReturn: {capital: 90000, flow: 24000, net: 140000, years: 7}
  };

  function rows(id, r, v) {
    switch (id) {
      case 'mortgage': return [['Monthly payment', usd(r.monthly), true], ['Principal and interest', usd(r.principalInterest)], ['Taxes, insurance and fees', usd(r.escrow)], ['Loan amount', usd(r.loan)], ['Total interest over the term', usd(r.totalInterest)]];
      case 'affordability': return [['Estimated home price', usd(r.price), true], ['Loan amount', usd(r.loan)], ['Monthly housing budget', usd(r.housing)], ['Of which loan payment', usd(r.loanBudget)], ['Limit that applies', r.limitedBy === 'total debt' ? 'Total debt-to-income' : 'Housing ratio']];
      case 'downPayment': return [['Down payment', usd(r.amount), true], ['Cash needed at closing', usd(r.cash)], ['Loan amount', usd(r.loan)], ['Loan-to-value', pct(r.ltv, 1)], ['Mortgage insurance', r.pmiLikely ? 'Likely on a conventional loan (under 20% down)' : 'Usually not required on a conventional loan']];
      case 'amortization': return [['Monthly payment', usd(r.monthly), true], ['Paid off in', months(r.months)], ['Total interest', usd(r.totalInterest)], ...(v.extra ? [['Interest saved by extra payments', usd(r.savedInterest)], ['Time saved', months(r.savedMonths)]] : [])];
      case 'rentVsBuy': return [['Cheaper over ' + v.horizon + ' years', r.cheaper === 'buying' ? 'Buying' : 'Renting', true], ['Net cost of buying', usd(r.buy)], ['Total rent', usd(r.rent)], ['Difference (buy − rent)', usd(r.difference)], ['Loan balance at sale', usd(r.balance)]];
      case 'rentalROI': return [['Cash-on-cash return', pct(r.cashOnCash), true], ['Cap rate', pct(r.capRate)], ['Year-one total return', pct(r.totalReturn)], ['Annual cash flow', usd(r.annual)], ['Cash invested', usd(r.cash)], ['Principal repaid in year one', usd(r.paydown)]];
      case 'rentalYield': return [['Gross yield', pct(r.gross), true], ['Net yield', pct(r.net)]];
      case 'capRate': return [['Cap rate', pct(r.capRate), true], ['Net operating income', usd(r.noi)], ...(r.valueAtTarget != null ? [['Value at ' + pct(v.target) + ' cap rate', usd(r.valueAtTarget)]] : [])];
      case 'cashFlow': return [['Monthly cash flow', usd(r.monthly), true], ['Annual cash flow', usd(r.annual)], ['Rent after vacancy', usd(r.effective)], ['Operating costs', usd(r.operating)], ['Net operating income', usd(r.noi)], ['Loan payment', usd(r.debt)], ['Debt service coverage', r.dscr == null ? 'No loan' : num(r.dscr, 2) + '×']];
      case 'propertyTax': return [['Annual property tax', usd(r.annual), true], ['Monthly', usd(r.monthly)], ['Taxable value', usd(r.taxable)], ['Effective rate on value', pct(r.effective, 3)]];
      case 'refinance': return [['Monthly savings', usd(r.savings), true], ['New payment', usd(r.next)], ['Current payment', usd(r.current)], ['Break-even', r.breakEven == null ? 'No monthly savings' : months(r.breakEven)], ['Change in remaining interest', usd(r.interestChange)], ['Paid at closing', usd(r.upfront)]];
      case 'closingCosts': return [['Estimated closing costs', usd(r.total), true], ['Share of price', pct(r.percent)], ...r.items.filter(([, n]) => n).map(([label, n]) => [label, usd(n)])];
      case 'dti': return [['Back-end ratio (all debts)', pct(r.back, 1), true], ['Front-end ratio (housing)', pct(r.front, 1)]];
      case 'investmentReturn': return [['Total return', pct(r.total), true], ['Net gain', usd(r.gain)], ...(r.annualized != null ? [['Annualized return', pct(r.annualized)]] : [])];
    }
    return [];
  }

  function mountCalculators(details) {
    const summary = el('summary', '', 'Property calculators · 14 tools · USD');
    const pick = el('div', 'pt-pick');
    const label = el('label', 'pt-pick-label', 'Calculator');
    const select = el('select'); select.id = 'ptCalc';
    label.htmlFor = 'ptCalc';
    for (const c of P.CALCULATORS) select.append(new Option(c.label, c.id));
    pick.append(label, select);
    const explain = el('p', 'pt-explain');
    const form = el('form', 'world-form pt-form'); form.noValidate = true;
    const actions = el('div', 'pt-actions');
    const submit = el('button', 'pt-primary', 'Calculate'); submit.type = 'submit';
    const example = el('button', 'pt-secondary', 'Fill example inputs'); example.type = 'button';
    const clear = el('button', 'pt-secondary', 'Clear'); clear.type = 'button';
    actions.append(submit, example, clear);
    const status = el('p', 'pt-status'); status.setAttribute('role', 'status');
    const result = el('div', 'pt-result'); result.setAttribute('aria-live', 'polite');
    const assume = el('p', 'world-note pt-assume');
    let current = P.CALCULATORS[0];

    function draw(id) {
      current = P.CALCULATORS.find(c => c.id === id) || P.CALCULATORS[0];
      select.value = current.id;
      explain.textContent = current.explain;
      assume.textContent = 'Assumptions: ' + current.assume;
      form.replaceChildren(); result.replaceChildren(); status.textContent = '';
      for (const name of current.fields) {
        const f = P.field(current.id, name);
        const wrap = el('label', 'pt-field');
        const input = el('input'); input.name = name; input.type = 'text'; input.autocomplete = 'off';
        input.inputMode = f.step === 1 ? 'numeric' : 'decimal';
        input.id = 'pt-' + current.id + '-' + name;
        const hint = el('small', 'pt-error'); hint.id = input.id + '-err';
        input.setAttribute('aria-describedby', hint.id);
        const text = el('span', '', f.label + ((current.optional || []).includes(name) ? ' (optional)' : ''));
        wrap.append(text, input, hint);
        form.append(wrap);
      }
      if (current.extraCheck) {
        const box = el('label', 'pt-check'); const input = el('input'); input.type = 'checkbox'; input.name = current.extraCheck;
        box.append(input, ' Add the closing costs to the new loan'); form.append(box);
      }
      form.append(actions);
    }
    function read() {
      const raw = {};
      for (const input of form.elements) if (input.name) raw[input.name] = input.type === 'checkbox' ? input.checked : input.value;
      return raw;
    }
    function resetErrors() {
      for (const input of form.querySelectorAll('input[type=text]')) { input.removeAttribute('aria-invalid'); form.querySelector('#' + input.id + '-err').textContent = ''; }
    }
    function show(out) {
      result.replaceChildren(); status.textContent = '';
      resetErrors();
      if (out.errors) {
        if (out.errors._) status.textContent = out.errors._;
        let first = null;
        for (const [name, msg] of Object.entries(out.errors)) {
          const input = form.elements[name]; if (!input) continue;
          input.setAttribute('aria-invalid', 'true'); form.querySelector('#' + input.id + '-err').textContent = msg; first ||= input;
        }
        if (first) { status.textContent = 'Check the highlighted fields.'; first.focus(); }
        return;
      }
      const dl = el('dl', 'pt-figures');
      for (const [k, v, lead] of rows(current.id, out.result, out.values)) { const d = el('div', lead ? 'is-lead' : ''); d.append(el('dt', '', k), el('dd', '', v)); dl.append(d); }
      result.append(dl);
      if (current.id === 'amortization') result.append(schedule(out.result));
    }
    function schedule(r) {
      const box = el('details', 'pt-schedule'); box.append(el('summary', '', 'Year-by-year schedule (' + r.years.length + ' years)'));
      const wrap = el('div', 'pt-table-wrap'); const table = el('table');
      const head = el('tr'); for (const h of ['Year', 'Interest', 'Principal', 'Balance']) head.append(el('th', '', h));
      const thead = el('thead'); thead.append(head); const tbody = el('tbody');
      for (const y of r.years) { const tr = el('tr'); tr.append(el('td', '', String(y.year)), el('td', '', usd(y.interest)), el('td', '', usd(y.principal)), el('td', '', usd(y.balance))); tbody.append(tr); }
      table.append(thead, tbody); wrap.append(table); box.append(wrap); return box;
    }
    form.addEventListener('submit', e => { e.preventDefault(); show(P.calculate(current.id, read())); });
    example.addEventListener('click', () => {
      const ex = EXAMPLES[current.id];
      for (const [k, v] of Object.entries(ex)) if (form.elements[k]) form.elements[k].value = String(v);
      show(P.calculate(current.id, read()));
      status.textContent = 'Example inputs filled in. Replace them with your own numbers.';
    });
    clear.addEventListener('click', () => { form.reset(); resetErrors(); result.replaceChildren(); status.textContent = ''; });
    select.addEventListener('change', () => {
      draw(select.value);
      try { history.replaceState(null, '', '#calc-' + current.id); } catch (_) {}
    });
    function fromHash() {
      const m = /^#calc-([A-Za-z]+)$/.exec(location.hash);
      if (m && P.CALCULATORS.some(c => c.id === m[1])) { details.open = true; draw(m[1]); details.scrollIntoView({block: 'start'}); return true; }
      if (location.hash === '#calculators') details.open = true;
      return false;
    }
    details.replaceChildren(summary, pick, explain, form, status, result, assume);
    draw(P.CALCULATORS[0].id);
    root.addEventListener('hashchange', fromHash);
    fromHash();
  }

  /* ---------------- Housing indicators ---------------- */
  const period = (date, freq) => {
    const d = new Date(date + 'T12:00:00Z');
    if (freq === 'Weekly') return 'Week of ' + d.toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'});
    if (freq === 'Quarterly') return 'Q' + (Math.floor(d.getUTCMonth() / 3) + 1) + ' ' + d.getUTCFullYear();
    return d.toLocaleDateString('en-US', {month: 'short', year: 'numeric', timeZone: 'UTC'});
  };
  function value(s, v) {
    if (s.unit === 'percent') return pct(v);
    if (s.unit === 'usd') return usd(v);
    if (s.unit === 'thousand-saar') return num(v / 1000, 2) + 'M';
    if (s.unit === 'months') return v.toFixed(1) + ' months';
    return num(v, 2);
  }
  function yearAgo(points) {
    const last = points[points.length - 1], target = Date.parse(last[0]) - 365.25 * 864e5;
    let best = null;
    for (const p of points) if (Math.abs(Date.parse(p[0]) - target) < 21 * 864e5 && (!best || Math.abs(Date.parse(p[0]) - target) < Math.abs(Date.parse(best[0]) - target))) best = p;
    return best;
  }
  function change(s, from, to) {
    if (!from) return '';
    if (s.unit === 'percent') { const d = to - from; return (d >= 0 ? '+' : '−') + Math.abs(d).toFixed(2) + ' pts'; }
    const d = 100 * (to - from) / from; return (d >= 0 ? '+' : '−') + Math.abs(d).toFixed(1) + '%';
  }
  function spark(points) {
    const recent = points.slice(-Math.min(points.length, 260));
    if (recent.length < 8) return null;
    const xs = recent.map(p => Date.parse(p[0])), ys = recent.map(p => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const W = 160, H = 36, pad = 2;
    const d = recent.map((p, i) => (i ? 'L' : 'M') + (pad + (W - 2 * pad) * (xs[i] - x0) / (x1 - x0 || 1)).toFixed(1) + ' ' + (H - pad - (H - 2 * pad) * (ys[i] - y0) / (y1 - y0 || 1)).toFixed(1)).join('');
    const ns = 'http://www.w3.org/2000/svg', svg = doc.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'pt-spark'); svg.setAttribute('aria-hidden', 'true');
    const path = doc.createElementNS(ns, 'path'); path.setAttribute('d', d); svg.append(path);
    return svg;
  }
  async function getJSON(url) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const t = setTimeout(() => ctl?.abort(), 9000);
    try { const r = await fetch(url, {signal: ctl?.signal, cache: 'no-cache'}); return r.ok ? await r.json() : null; } catch (_) { return null; } finally { clearTimeout(t); }
  }
  async function mountHousing(box) {
    box.replaceChildren(el('h2', 'pt-h', 'Rates & prices · United States'), el('p', 'world-note', 'Loading housing indicators…'));
    let data = await getJSON(DATA);
    const fallback = !data?.series;
    if (fallback) data = await getJSON(PACKAGED);
    box.replaceChildren(el('h2', 'pt-h', 'Rates & prices · United States'));
    const series = Object.values(data?.series || {}).filter(s => s.points?.length);
    if (!series.length) { box.append(el('p', 'world-note', 'Housing indicators are unavailable right now. FRED lists them at fred.stlouisfed.org.')); return; }
    const grid = el('div', 'pt-indicators');
    for (const s of series) {
      const last = s.points[s.points.length - 1], prev = s.points[s.points.length - 2], ago = yearAgo(s.points);
      const card = el('article', 'pt-ind');
      card.append(el('h3', '', s.label), el('p', 'pt-val', value(s, last[1])), el('p', 'pt-when', period(last[0], s.frequency) + (s.unit === 'thousand-saar' ? ' · annual rate' : '') + (s.base ? ' · ' + s.base : '')));
      const ch = el('p', 'pt-change');
      const parts = [];
      if (prev) parts.push(change(s, prev[1], last[1]) + ' vs previous');
      if (ago) parts.push(change(s, ago[1], last[1]) + ' vs year earlier');
      ch.textContent = parts.join(' · ');
      card.append(ch);
      const svg = spark(s.points); if (svg) card.append(svg);
      const src = el('p', 'pt-src'); const a = el('a', '', s.source + ' via FRED ↗'); a.href = s.url; a.rel = 'noopener'; src.append(a);
      if (s.stale) src.append(' · last saved values');
      card.append(src);
      grid.append(card);
    }
    box.append(grid);
    const when = data.fetchedAt ? new Date(data.fetchedAt).toLocaleString('en-US', {dateStyle: 'medium', timeStyle: 'short'}) : '';
    box.append(el('p', 'world-note', (fallback ? 'Showing values saved on ' + when + '. ' : 'Retrieved ' + when + '. ') + 'National figures for the United States; each card shows its own period. Housing starts and permits are seasonally adjusted annual rates in units. Local markets can differ widely.'));
  }

  root.FynxPropertyTools = {mountCalculators, mountHousing, EXAMPLES, rows};
})(typeof window === 'undefined' ? globalThis : window);
