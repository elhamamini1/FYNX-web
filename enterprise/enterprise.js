/* FYNX Enterprise public page: navigation, solutions, white-label preview and the inquiry form.
   Works without a build step. The page stays readable if this script fails to load. */
(function () {
  'use strict';
  const INQUIRY_URL = 'https://us-central1-fynx-c7a28.cloudfunctions.net/enterpriseInquiry';
  const FALLBACK_EMAIL = 'support@fynxfunded.com';

  const FIRM_TYPES = [
    ['bank', 'Bank'], ['hedge_fund', 'Hedge fund'], ['asset_manager', 'Asset management company'], ['private_equity', 'Private equity firm'],
    ['broker', 'Broker'], ['prop_trading', 'Proprietary trading firm'], ['fintech', 'Fintech company'], ['research', 'Financial research organization'],
    ['ai_company', 'AI company'], ['software', 'Software developer'], ['other', 'Other']
  ];
  const INTERESTS = [
    ['api', 'API access and custom quotas'], ['intelligence', 'Financial intelligence and research'], ['terminal', 'FYNX Terminal seats'],
    ['data', 'Data licensing'], ['white_label', 'White-label solutions'], ['ai', 'AI and MCP integrations'], ['custom', 'Custom integration']
  ];
  // Each solution only names FYNX capabilities that exist today.
  const SOLUTIONS = [
    { id: 'bank', tab: 'Banks', title: 'Banks', text: 'Give treasury, markets and digital banking teams the same checked calculations, with clear roles and a full record of changes.',
      uses: [['Client tools', 'Add loan, compound-growth and CAGR calculators to client apps with the Finance Tools API.'], ['Treasury desks', 'Get Treasury reference records from the Market Hours API, and follow the economic calendar in FYNX Terminal.'], ['Governance', 'Limit members to your bank\'s email domains, and review every change in the audit log.']],
      built: 'Finance Tools API · Market Hours API · FYNX Terminal · Audit log' },
    { id: 'hedge_fund', tab: 'Hedge funds', title: 'Hedge funds', text: 'Separate research, engineering and risk responsibilities. Review access by strategy and plan capacity around reporting cycles.',
      uses: [['Risk', 'Size positions with the Risk API, and measure drawdown and exposure with the Portfolio API.'], ['Options', 'Price options and calculate payoff, implied volatility and expected move with the Options API.'], ['Quotas', 'Model each strategy’s request volume before asking for an allocation.']],
      built: 'Risk API · Portfolio API · Options API · Strategy Lab API' },
    { id: 'asset_manager', tab: 'Asset managers', title: 'Asset management companies', text: 'Use the same portfolio maths in your research, client reports and internal tools.',
      uses: [['Portfolios', 'Calculate exposure, drawdown and performance with the Portfolio API.'], ['Research', 'Read source-linked market news and analysis in FYNX Intelligence.'], ['Reporting', 'Give client service teams Viewer or Analyst access without access to API keys.']],
      built: 'Portfolio API · Indicators API · FYNX Intelligence' },
    { id: 'private_equity', tab: 'Private equity', title: 'Private equity firms', text: 'Run consistent return and financing calculations across deal teams, with read-only access for partners.',
      uses: [['Returns', 'Calculate CAGR, compound growth and loan payments with the Finance Tools API.'], ['Macro context', 'Use the economic calendar and macro data in FYNX Terminal while you research a deal.'], ['Access', 'Give investment committee members Viewer access, and keep editing to the deal team.']],
      built: 'Finance Tools API · FYNX Terminal · Team permissions' },
    { id: 'broker', tab: 'Brokers', title: 'Brokers', text: 'Show your clients risk checks and position sizing in your own brand before they trade.',
      uses: [['Pre-trade checks', 'Check an order against the client\'s own risk rules with the Pre-Trade Check API.'], ['Education', 'Add calculators and worked examples to client portals.'], ['White label', 'Put your brand, colors and domain on it once your agreement includes white label.']],
      built: 'Pre-Trade Check API · Risk API · White label' },
    { id: 'prop_trading', tab: 'Prop trading', title: 'Proprietary trading firms', text: 'Apply evaluation and account rules the same way every time, with records you can check later.',
      uses: [['Rules engine', 'Turn drawdown, daily loss and profit target rules into rule sets with the Prop Firm Rules API.'], ['Event history', 'Each account keeps a chained, tamper-evident event history with idempotent writes.'], ['Journals', 'Calculate trade journal statistics with the Trade Journal API.']],
      built: 'Prop Firm Rules API · Trade Journal API · Risk API' },
    { id: 'fintech', tab: 'Fintech', title: 'Fintech companies', text: 'Add tested financial calculations to your product without building and maintaining them yourself.',
      uses: [['Integration', 'A REST API with an OpenAPI description, plus separate test and live keys.'], ['Scopes', 'Limit each key to only the products it needs.'], ['Volume', 'Get a monthly allowance and per-second limit set in your agreement.']],
      built: 'FYNX API · OpenAPI · Custom quotas' },
    { id: 'research', tab: 'Research', title: 'Financial research organizations', text: 'Combine source-linked market news with consistent analysis tools for your whole research team.',
      uses: [['Intelligence', 'FYNX Intelligence shows each story\'s sources and dates.'], ['Indicators', 'Calculate technical indicators on your own price data with the Indicators API.'], ['Seats', 'Give researchers Analyst access, and keep settings to administrators.']],
      built: 'FYNX Intelligence · Indicators API · FYNX Terminal' },
    { id: 'ai_company', tab: 'AI companies', title: 'AI companies', text: 'Let your models use exact, tested financial calculations instead of estimating the maths themselves.',
      uses: [['Tool calls', 'Each endpoint takes clear JSON in and gives structured JSON out, ready for agents to use as tools.'], ['Exact maths', 'Calculations use decimal arithmetic and say exactly what they calculated.'], ['Integrations', 'MCP and AI platform connectors can be set up under an agreement.']],
      built: 'FYNX API · Finance Tools API · Options API' },
    { id: 'software', tab: 'Software developers', title: 'Software developers', text: 'Build on FYNX with your whole engineering team under one organization.',
      uses: [['Workspace', 'Every developer gets a personal test environment with a free allowance.'], ['Shared quota', 'Estimate monthly calls per workflow and discuss limits with FYNX.'], ['Status', 'Check service health on the public status page.']],
      built: 'FYNX API · Developer workspace · Status page' }
  ];

  const $ = (sel, root = document) => root.querySelector(sel);
  const make = (tag, props = {}, text) => { const el = Object.assign(document.createElement(tag), props); if (text !== undefined) el.textContent = text; return el; };

  // One worked example per organization type, calculated by the API's own code (api/live-engine.js).
  const usd = v => (Number(v) < 0 ? '-$' : '$') + Math.abs(Number(v)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const EXAMPLES = {
    bank: ['finance/loan-payment', { principal: '250000', annual_rate_percent: '6.5', term_months: 360 }, 'A $250,000 loan at 6.5% over 30 years', r => [usd(r.monthly_payment), 'monthly payment', [['Total interest', usd(r.total_interest)], ['Total paid', usd(r.total_paid)]]]],
    hedge_fund: ['options/payoff', { legs: [{ type: 'call', side: 'long', strike: '100', premium: '5' }, { type: 'call', side: 'short', strike: '110', premium: '2' }] }, 'A 100/110 call spread bought for $3 a share', r => [usd(r.max_profit), 'maximum profit per contract', [['Maximum loss', usd(r.max_loss)], ['Break-even price', usd(r.break_even_prices[0])]]]],
    asset_manager: ['portfolio/drawdown', { equity: ['1000000', '1042000', '1018000', '965000', '1003000', '1071000'], periods_per_year: 12 }, 'Six month-end values of a $1 million portfolio', r => [r.max_drawdown_percent + '%', 'largest fall from a peak', [['Total return', r.total_return_percent + '%'], ['Fall in money', usd(r.max_drawdown)]]]],
    private_equity: ['finance/cagr', { start_value: '40000000', end_value: '92000000', years: '5' }, 'A $40 million stake worth $92 million after five years', r => [r.cagr_percent + '%', 'compound yearly return', [['Multiple', Number(r.growth_multiple).toFixed(2) + '×'], ['Total return', r.total_return_percent + '%']]]],
    broker: ['plan/evaluate', { direction: 'long', account_balance: '10000', risk_percent: '3', entry_price: '1.0850', stop_loss_price: '1.0820', take_profit_price: '1.0940', value_per_point: '100000', lot_step: '0.01', rules: { max_risk_percent: '2', min_reward_risk: '1.5' } }, 'A client risks 3% on EUR/USD against their own 2% limit', r => [{ go: 'Go', caution: 'Caution', no_go: 'No-go' }[r.verdict], 'verdict before the order', [['Risk in this trade', r.position.risk_percent + '%'], ['Reward to risk', r.position.reward_to_risk]]]],
    prop_trading: ['prop', null, 'A $100,000 evaluation: up $2,000, then down $4,500 in one day', r => [usd(r.metrics.daily_remaining), 'left before the daily limit', [['Daily limit used', Number(r.metrics.daily_used_percent).toFixed(1) + '%'], ['Account status', r.status === 'active' ? 'Active' : r.status]]]],
    fintech: ['risk/position-size', { instrument_type: 'forex', symbol: 'EURUSD', account_currency: 'USD', contract_size: '100000', quote_to_account_rate: '1', lot_step: '0.01', minimum_lot: '0.01', account_balance: '25000', risk_percent: '1', entry_price: '1.0850', stop_loss_price: '1.0810', direction: 'long' }, 'A user risks 1% of $25,000 with a 40 pip stop', r => [r.position_size + ' lots', 'EUR/USD position size', [['Risk budget', usd(r.risk_amount)], ['Risk after rounding down', usd(r.actual_risk_amount)]]]],
    research: ['indicators/rsi', { values: [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.1, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28, 46], period: 14, decimals: 2 }, 'Sixteen closing prices, 14-period RSI', r => [r.latest.values, 'relative strength index', [['Method', 'Wilder smoothing'], ['Prices read', String(r.count)]]]],
    ai_company: ['finance/compound-growth', { principal: '10000', annual_rate_percent: '7', years: 10, compounds_per_year: 12, contribution_per_period: '200' }, 'Model asks: $10,000 at 7% plus $200 a month for 10 years', r => [usd(r.future_value), 'exact answer for the model to use', [['Paid in', usd(r.total_contributed)], ['Growth', usd(r.total_growth)]]]],
    software: ['finance/trade-pnl', { direction: 'long', entry_price: '1.0850', exit_price: '1.0910', quantity: '1', contract_size: '100000', fees: '7', risk_amount: '300' }, 'One closed EUR/USD trade, 60 pips, $7 in fees', r => [usd(r.net_pnl), 'net profit', [['Before fees', usd(r.gross_pnl)], ['Multiple of risk', r.r_multiple + 'R']]]]
  };
  function evaluation(live) {
    const rules = live.rules.rules({ name: 'Evaluation', starting_balance: '100000', daily_loss_percent: '5', max_loss_percent: '10', profit_target_percent: '8', max_loss_type: 'static', min_trading_days: 5, reset_hour_utc: 22 });
    let account = live.rules.account(rules, '2026-11-02T08:00:00Z');
    [['2000', '10:00'], ['-4500', '14:00']].forEach(([pnl, time], i) => {
      const at = `2026-11-02T${time}:00Z`;
      account = live.rules.event(account, rules, { sequence: i + 1, event_type: 'closed_trade', realized_pnl: pnl, unrealized_pnl_after: '0', open_position_count: 0, timestamp: at }, Date.parse(at));
    });
    return account;
  }
  function workedExample(id) {
    const live = window.FynxLive, example = EXAMPLES[id];
    if (!live || !example) return null;
    const [route, body, question, view] = example;
    let result;
    if (route === 'prop') result = evaluation(live);
    else { const out = live.run(route, body); if (out.status !== 200) return null; result = out.result; }
    const [value, label, rows] = view(result);
    const card = make('div', { className: 'ent-example' });
    card.append(make('p', {}, question), make('strong', { className: value === 'No-go' ? 'is-bad' : '' }, value), make('span', {}, label));
    const list = make('dl');
    for (const [k, v] of rows) { const row = make('div'); row.append(make('dt', {}, k), make('dd', {}, v)); list.append(row); }
    card.append(list, route === 'prop' ? make('a', { href: '/api/prop-firm' }, 'See the rules engine') : make('a', { href: '/api/?endpoint=' + encodeURIComponent(route) + '#request-builder' }, 'Run this endpoint'));
    return card;
  }

  // ----- header menu -----
  function setupMenu() {
    const header = $('[data-ent-header]'), btn = $('[data-ent-menu]');
    if (!header || !btn) return;
    btn.addEventListener('click', () => { const open = !header.classList.contains('open'); header.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open)); });
    header.querySelectorAll('.ent-nav a').forEach(a => a.addEventListener('click', () => { header.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); }));
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && header.classList.contains('open')) { header.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); btn.focus(); } });
  }

  // ----- solutions tabs -----
  function setupSolutions() {
    const tabs = $('[data-ent-tabs]'), panels = $('[data-ent-solutions]');
    if (!tabs || !panels) return;
    const buttons = SOLUTIONS.map((s, i) => {
      const b = make('button', { type: 'button', id: 'tab-' + s.id }, s.tab);
      b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'panel-' + s.id); b.setAttribute('aria-selected', String(i === 0)); b.tabIndex = i === 0 ? 0 : -1;
      const panel = make('div', { className: 'ent-solution', id: 'panel-' + s.id });
      panel.setAttribute('role', 'tabpanel'); panel.setAttribute('aria-labelledby', b.id); panel.hidden = i !== 0; panel.tabIndex = 0;
      const left = make('div'), example = workedExample(s.id); left.append(make('h3', {}, s.title), make('p', {}, s.text), make('p', { className: 'ent-uses' }, 'Uses: ' + s.built));
      const list = make('ul');
      for (const [k, v] of s.uses) { const li = make('li'); li.append(make('b', {}, k), make('span', {}, v)); list.append(li); }
      panel.append(left, list); if (example) { panel.classList.add('has-example'); panel.append(example); } panels.append(panel); tabs.append(b);
      return b;
    });
    const select = i => buttons.forEach((b, j) => { const on = i === j; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; $('#' + b.getAttribute('aria-controls')).hidden = !on; });
    buttons.forEach((b, i) => {
      b.addEventListener('click', () => select(i));
      b.addEventListener('keydown', e => {
        const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        let next = k ? (i + k + buttons.length) % buttons.length : e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 : null;
        if (next === null) return; e.preventDefault(); select(next); buttons[next].focus();
      });
    });
    const wanted = new URLSearchParams(location.search).get('for') || 'hedge_fund';
    const idx = SOLUTIONS.findIndex(s => s.id === wanted);
    if (idx > 0) select(idx);
  }

  // ----- white-label preview -----
  function luminance(hex) { return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0); }
  function contrast(a, b) { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }
  const readableOn = hex => (luminance(hex) > 0.4 ? '#0a0a0a' : '#ffffff');
  function setupWhiteLabel() {
    const form = $('[data-ent-wl]'); if (!form) return;
    const name = $('#wl-name'), primary = $('#wl-primary'), accent = $('#wl-accent');
    const bar = $('[data-wl-bar]'), brand = $('[data-wl-brand]'), button = $('[data-wl-button]'), note = $('[data-wl-contrast]');
    const update = () => {
      const p = primary.value, a = accent.value;
      brand.textContent = name.value.trim() || 'Your brand';
      bar.style.background = p; bar.style.color = readableOn(p);
      button.style.background = a === '#ffffff' ? p : a; button.style.color = readableOn(a === '#ffffff' ? p : a);
      $('[data-wl-hex="primary"]').textContent = p; $('[data-wl-hex="accent"]').textContent = a;
      const ratio = contrast(p, readableOn(p));
      note.textContent = ratio >= 4.5 ? `Header text contrast ${ratio.toFixed(1)}:1 — readable.` : `Header text contrast ${ratio.toFixed(1)}:1 — below the 4.5:1 accessibility guideline. Choose a darker or lighter color.`;
    };
    form.addEventListener('input', update); update();
    const calculator = $('[data-wl-calculator]'), result = $('[data-wl-result]'), label = $('[data-wl-label]');
    calculator.addEventListener('submit', e => {
      e.preventDefault();
      const [amount, rate, years] = ['amount', 'rate', 'years'].map(id => $('#wl-' + id).value);
      const out = window.FynxLive?.run('finance/compound-growth', { principal: String(Number(amount)), annual_rate_percent: String(Number(rate)), years: Number(years), compounds_per_year: 1 });
      if (!out) { label.textContent = 'The calculator did not load. Reload the page to try again.'; result.textContent = ''; return; }
      label.textContent = out.status === 200 ? `Value after ${years} ${years === '1' ? 'year' : 'years'}, compounded yearly` : out.error.message;
      result.textContent = out.status === 200 ? Number(out.result.future_value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
    });
  }

  // ----- inquiry form -----
  function setupInquiry() {
    const form = $('[data-ent-inquiry]'); if (!form) return;
    const type = $('#inq-type');
    for (const [v, l] of FIRM_TYPES) type.append(make('option', { value: v }, l));
    const wanted = new URLSearchParams(location.search).get('for');
    if (FIRM_TYPES.some(([v]) => v === wanted)) type.value = wanted;
    const box = $('[data-ent-interests]');
    for (const [v, l] of INTERESTS) { const label = make('label', { className: 'ent-check' }); label.append(make('input', { type: 'checkbox', name: 'interests', value: v }), make('span', {}, l)); box.append(label); }
    const status = $('[data-ent-status]'), submit = $('[data-ent-submit]');

    function show(message, { error = false, link = null } = {}) {
      status.hidden = false; status.classList.toggle('error', error); status.textContent = message;
      if (link) { status.append(' '); status.append(make('a', { href: link.href }, link.text)); }
      status.focus({ preventScroll: false });
    }
    function collect() {
      const fd = new FormData(form);
      return {
        name: String(fd.get('name') || '').trim(), email: String(fd.get('email') || '').trim(), company: String(fd.get('company') || '').trim(),
        role: String(fd.get('role') || '').trim(), firmType: String(fd.get('firmType') || ''), size: String(fd.get('size') || ''),
        interests: fd.getAll('interests').map(String), message: String(fd.get('message') || '').trim(),
        consent: fd.get('consent') === 'on', website_confirm: String(fd.get('website_confirm') || '')
      };
    }
    function validate(d) {
      const problems = [];
      const mark = (id, bad) => { const el = $('#' + id); if (el) el.setAttribute('aria-invalid', String(!!bad)); if (bad) problems.push(bad); };
      mark('inq-name', d.name.length < 2 && 'Add your name.');
      mark('inq-email', !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email) && 'Add a valid work email.');
      mark('inq-company', d.company.length < 2 && 'Add your organization name.');
      mark('inq-type', !d.firmType && 'Choose an organization type.');
      if (!d.interests.length) problems.push('Choose at least one area of interest.');
      mark('inq-message', d.message.length < 20 && 'Describe what you need in at least 20 characters.');
      if (!d.consent) problems.push('Confirm that FYNX may contact you about this inquiry.');
      return problems;
    }
    function mailto(d) {
      const type = (FIRM_TYPES.find(([v]) => v === d.firmType) || [, ''])[1];
      const body = [`Name: ${d.name}`, `Work email: ${d.email}`, `Organization: ${d.company}`, `Job title: ${d.role || '—'}`, `Organization type: ${type}`, `Size: ${d.size || '—'}`,
        `Interested in: ${d.interests.map(i => (INTERESTS.find(([v]) => v === i) || [, i])[1]).join('; ')}`, '', d.message].join('\n');
      return `mailto:${FALLBACK_EMAIL}?subject=${encodeURIComponent('FYNX Enterprise inquiry: ' + d.company)}&body=${encodeURIComponent(body)}`;
    }
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (submit.disabled) return;
      const d = collect(), problems = validate(d);
      if (problems.length) { show(problems.join(' '), { error: true }); return; }
      submit.disabled = true; submit.textContent = 'Sending…';
      try {
        const res = await fetch(INQUIRY_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d), signal: AbortSignal.timeout(20000) });
        const out = await res.json().catch(() => ({}));
        if (res.ok && out.received && out.delayed) {
          show(`We saved your inquiry (reference ${out.reference}), but email delivery is delayed. Keep this reference if you contact us directly.`, {link: {href: mailto(d), text: 'Open an email draft'}});
        } else if (res.ok && out.received) {
          form.reset(); form.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
          show(`Thank you. Your inquiry was sent to the FYNX team (reference ${out.reference}). We will reply to the work email you entered.`);
        } else if (res.status === 422 || res.status === 429) {
          show(out?.error?.message || 'Please check the form and try again.', { error: true });
        } else throw new Error('HTTP ' + res.status);
      } catch {
        // Service unreachable (offline, blocked or not yet deployed): never lose the message.
        show('Delivery could not be confirmed. You can open a draft in your email app and send it yourself.', { error: true, link: { href: mailto(d), text: `Open email to ${FALLBACK_EMAIL}` } });
      } finally { submit.disabled = false; submit.textContent = 'Send inquiry'; }
    });
    submit.disabled = false;
  }

  // ----- sample organization -----
  // A working copy of the console with invented members. Who may do what is decided by the server's
  // own role rules (backend/enterprise-core.cjs, bundled in api/live-engine.js).
  function setupSampleOrg() {
    const live = window.FynxLive;
    if (!live) return; // The written sample stays on the page.
    const { org } = live, CONTRACT = 2500000, STEP = 100000, SEATS = org.LIMITS.pendingSeats;
    const as = $('#org-role'), message = $('[data-org-message]'), reset = $('[data-org-reset]');
    const panes = { overview: $('#overview-demo'), people: $('#people-demo'), audit: $('#audit-demo') };
    const fmt = n => n.toLocaleString('en-US');
    const LABELS = { 'quota.allocated': 'API calls allocated', 'member.role_changed': 'Role changed', 'member.removed': 'Member removed', 'invite.created': 'Invitation sent', 'invite.accepted': 'Invitation accepted' };
    let state;
    function record(action, target, details, at = Date.now()) {
      state.audit.unshift(org.auditEntry({ at, actor: { role: as.value || 'owner' }, action, target, details }));
    }
    function start() {
      state = { audit: [], members: [['Platform engineer', 'developer', 1200000], ['Research lead', 'owner', 800000], ['Risk specialist', 'analyst', 0], ['Controller', 'billing', 0]].map(([name, role, calls]) => ({ name, role, calls })) };
      const now = Date.now();
      record('invite.accepted', 'Controller', { note: 'joined as Billing manager' }, now - 3 * 3600000);
      record('member.role_changed', 'Risk specialist', { note: 'now Analyst' }, now - 2 * 3600000);
      record('quota.allocated', 'Platform engineer', { note: '1,200,000 calls' }, now - 3600000);
    }
    const say = (text, refused = false) => { message.textContent = text; message.classList.toggle('is-refused', refused); };
    const used = except => state.members.reduce((sum, m) => sum + (m === except ? 0 : m.calls), 0);
    function allocate(member, calls) {
      try {
        member.calls = org.allocation(Math.max(0, calls), CONTRACT, used(member));
        record('quota.allocated', member.name, { note: fmt(member.calls) + ' calls' });
        say(''); draw();
      } catch (e) { say(e.message, true); }
    }
    const title = (label, amount, rest) => { const big = make('div', { className: 'metric-amount' }, amount + ' '); big.append(make('span', {}, rest)); return [make('div', { className: 'metric-title' }, label), big]; };
    function locked(permission) {
      const allowed = org.ROLES.filter(r => org.can(r, permission)).map(r => org.ROLE_LABELS[r]);
      const box = make('div', { className: 'org-locked' });
      box.append(make('strong', {}, `${org.ROLE_LABELS[as.value]} access does not include this page.`), make('p', {}, 'Roles that can open it: ' + allowed.join(', ') + '.'));
      return [box];
    }
    function overview() {
      if (!org.can(as.value, 'quotas.view')) return locked('quotas.view');
      const edit = org.can(as.value, 'quotas.manage'), total = used();
      const bar = make('div', { className: 'allocation' }); bar.setAttribute('aria-hidden', 'true');
      const holders = state.members.filter(m => m.calls), shades = new Map(holders.map((m, i) => [m, Math.min(i, 3)]));
      for (const m of holders) { const part = make('i', { className: 'shade-' + shades.get(m) }); part.style.flex = m.calls + ' 1 0'; bar.append(part); }
      if (total < CONTRACT) { const rest = make('i', { className: 'shade-rest' }); rest.style.flex = (CONTRACT - total) + ' 1 0'; bar.append(rest); }
      const rows = state.members.map(m => {
        const row = make('div', { className: 'sample-line' }), name = make('span');
        name.append(make('i', { className: 'marker ' + (m.calls ? 'shade-' + shades.get(m) : 'shade-none') }), m.name);
        const amount = make('b', {}, fmt(m.calls));
        if (!edit) { row.append(name, amount); return row; }
        const box = make('span', { className: 'org-stepper' });
        const button = (text, label, to, off) => { const b = make('button', { type: 'button', disabled: off }, text); b.setAttribute('aria-label', label + ' for ' + m.name); b.dataset.key = label + m.name; b.addEventListener('click', () => allocate(m, to)); return b; };
        box.append(button('−', 'Remove 100,000 calls', m.calls - STEP, m.calls === 0), amount, button('+', 'Add 100,000 calls', m.calls + STEP, false));
        row.append(name, box); return row;
      });
      const rest = make('div', { className: 'sample-line' }), name = make('span'); name.append(make('i', { className: 'marker shade-rest' }), 'Unallocated'); rest.append(name, make('b', {}, fmt(CONTRACT - total)));
      return [...title('API calls allocated this month', fmt(total), 'of ' + fmt(CONTRACT) + ' calls'), bar, ...rows, rest];
    }
    function people() {
      if (!org.can(as.value, 'members.view')) return locked('members.view');
      const rows = state.members.map(m => {
        const row = make('div', { className: 'sample-line' });
        if (!org.canManage(as.value, m.role)) { row.append(make('span', {}, m.name), make('b', {}, org.ROLE_LABELS[m.role])); return row; }
        const box = make('span', { className: 'org-manage' }), select = make('select');
        select.setAttribute('aria-label', 'Role for ' + m.name); select.dataset.key = 'role' + m.name;
        for (const r of org.assignableRoles(as.value)) select.append(new Option(org.ROLE_LABELS[r], r));
        select.value = m.role;
        select.addEventListener('change', () => { m.role = select.value; record('member.role_changed', m.name, { note: 'now ' + org.ROLE_LABELS[m.role] }); say(''); draw(); });
        const remove = make('button', { type: 'button' }, 'Remove'); remove.setAttribute('aria-label', 'Remove ' + m.name);
        remove.addEventListener('click', () => { state.members.splice(state.members.indexOf(m), 1); record('member.removed', m.name, { note: 'open access ended' }); say(m.name + ' removed. Their calls are free to allocate again.'); draw(); });
        box.append(select, remove); row.append(make('span', {}, m.name), box); return row;
      });
      const out = [...title('Seats in use', String(state.members.length), 'of ' + SEATS + ' seats'), ...rows];
      if (org.can(as.value, 'members.manage')) {
        const invite = make('button', { type: 'button', className: 'org-invite' }, 'Invite a member'); invite.dataset.key = 'invite';
        invite.addEventListener('click', () => {
          if (state.members.length >= SEATS) { say(`All ${SEATS} starting seats are in use. More seats come with an agreement.`, true); return; }
          const name = ['Junior analyst', 'Data engineer', 'Compliance officer', 'Portfolio manager', 'Trader', 'Reviewer'].find(n => !state.members.some(m => m.name === n));
          state.members.push({ name, role: 'viewer', calls: 0 });
          record('invite.created', name, { note: 'as Viewer, ends after ' + org.LIMITS.inviteDays + ' days' }); say(name + ' invited as Viewer.'); draw();
        });
        out.push(invite);
      }
      return out;
    }
    function audit() {
      if (!org.can(as.value, 'audit.view')) return locked('audit.view');
      const rows = state.audit.slice(0, 6).map(entry => {
        const row = make('div', { className: 'sample-line' }), text = make('span', {}, LABELS[entry.action]);
        text.append(make('small', {}, `${entry.target}, ${entry.details.note}. By ${org.ROLE_LABELS[entry.actor.role]}.`));
        row.append(text, make('b', {}, new Date(entry.at).toISOString().slice(11, 16))); return row;
      });
      return [...title('Recent activity, UTC', String(state.audit.length), state.audit.length === 1 ? 'entry' : 'entries'), ...rows];
    }
    function draw() {
      const key = document.activeElement?.dataset?.key;
      panes.overview.replaceChildren(...overview()); panes.people.replaceChildren(...people()); panes.audit.replaceChildren(...audit());
      if (key) [...document.querySelectorAll('.ent-demo [data-key]')].find(el => el.dataset.key === key && !el.disabled)?.focus({ preventScroll: true });
    }
    for (const r of org.ROLES) as.append(new Option(org.ROLE_LABELS[r], r));
    as.addEventListener('change', () => { say(''); draw(); });
    for (const tab of document.querySelectorAll('.preview-tabs button')) tab.addEventListener('click', () => say(''));
    reset.addEventListener('click', () => { as.value = 'owner'; start(); say(''); draw(); });
    $('[data-org-static]').hidden = true; $('[data-org-as]').hidden = reset.hidden = false;
    $('[data-org-note]').textContent = 'A working sample with invented members and sample values. It uses the same role rules as the real console.';
    start(); draw();
  }

  // On a phone the permissions table shows one role at a time instead of scrolling sideways.
  function setupRolePicker() {
    const table = $('.ent-table'), picker = $('.role-picker'), select = $('#role-column');
    if (!table || !picker) return;
    [...table.querySelectorAll('thead th')].slice(1).forEach((th, i) => select.append(new Option(th.textContent, i + 1)));
    const show = () => { table.dataset.column = select.value; };
    select.addEventListener('change', show); show(); picker.hidden = false;
  }

  function setupPreview() {
    const buttons = [...document.querySelectorAll('.preview-tabs button')];
    for (const button of buttons) button.addEventListener('click', () => {
      for (const tab of buttons) {
        tab.setAttribute('aria-pressed', String(tab === button));
        document.getElementById(tab.getAttribute('aria-controls')).hidden = tab !== button;
      }
    });
  }
  function setupCapacity() {
    const section = $('#capacity');
    if (!section) return;
    const presets = {
      research: ['Equity research', 'One company per item. Model a daily review of filings and company financials. SEC record routes require preview access.', 'markets/filings', [5, 350, 2, 1, 22, 120]],
      risk: ['Portfolio risk', 'One portfolio per item. Model exposure and drawdown checks at four points in each trading day.', 'portfolio/exposure', [8, 50, 2, 4, 22, 60]],
      options: ['Options desk', 'One contract per item. Model theoretical prices using your own inputs. Market quotes are separate.', 'options/price', [12, 1000, 1, 8, 22, 180]]
    };
    const params = new URLSearchParams(location.search);
    const selected = (params.get('datasets') || '').split(',').slice(0,4);
    const datasets = (window.FynxCoverage || []).filter(d => selected.includes(d.id));
    const supplied = params.get('operation');
    const route = window.FynxRequestRoutes?.includes(supplied) ? supplied : null;
    const exampleRoute = route || datasets.find(d => d.routes.length)?.routes[0];
    const notes = $('#coverage-notes');
    if (datasets.length || route) {
      const labels = {available:'Check workspace access',preview:'API preview',planned:'Planned',internal:'FYNX products only'};
      notes.hidden = false;
      notes.append(make('strong',{},'Integration requirements'));
      for (const d of datasets) notes.append(make('div',{},d.name+' · '+labels[d.status]));
      if (route) notes.append(make('code',{},'POST /v1/'+route));
      presets.custom = ['Selected coverage', 'Start with one item per security, portfolio or record. Adjust the request count for batching and pagination. The other presets change the assumptions only.', exampleRoute, [5, 100, Math.max(1,datasets.filter(d => d.routes.length).length), 1, 22, 60]];
      const custom = make('button', {type:'button'}, 'Selected coverage');
      custom.dataset.mode = 'custom';
      section.querySelector('.capacity-modes').prepend(custom);
      if (datasets.length) $('#plan-compare').href += '?compare='+encodeURIComponent(datasets.map(d=>d.id).join(','));
    }
    const fields = ['seats','items','calls','runs','days','seconds'].map(id=>$('#plan-'+id));
    const fmt = value => value.toLocaleString('en-US');
    const add = $('#plan-add'), save = $('#plan-save'), status = $('#plan-note');
    let mode, plan, inserted = '';
    function calculate() {
      const [seats,items,calls,runs,days,seconds] = fields.map(input=>input.valueAsNumber);
      const invalid = fields.find(input=>!input.validity.valid || !Number.isSafeInteger(input.valueAsNumber));
      const overlap = runs*seconds>86400;
      const perRun=items*calls, total=perRun*runs*days;
      const error=invalid ? 'Enter a whole number from '+invalid.min+' to '+invalid.max+' for '+invalid.parentElement.firstChild.textContent.toLowerCase()+'.' :
        overlap ? 'These runs exceed 24 hours per day. Reduce the duration or number of runs.' : '';
      fields.forEach(input=>input.setAttribute('aria-invalid',String(input===invalid || (!invalid && overlap && input===fields[5]))));
      status.textContent=error || 'Planning estimate only. Excludes retries and bursts. No limits or charges change.';
      add.disabled=save.disabled=!!error;
      $('#plan-total').textContent=error?'—':fmt(total);
      $('#plan-formula').textContent=error?'':[[items,'item'],[calls,'call'],[runs,'run'],[days,'day']].map(([n,label])=>fmt(n)+' '+label+(n===1?'':'s')).join(' × ');
      $('#plan-volume').textContent=error?'—':fmt(perRun);
      const rate = perRun/seconds;
      $('#plan-rate').textContent=error?'—':rate<0.01?'< 0.01':rate.toLocaleString('en-US',{maximumFractionDigits:2});
      $('#plan-scope').textContent=error?'':seats>5 ? fmt(seats-5)+' seats beyond the initial five. Discuss terms with FYNX.' : 'Fits the initial five seats. API volume requires separate activation.';
      plan=error?null:{workflow:presets[mode][0],seats,itemsPerRun:items,requestsPerItem:calls,runsPerDay:runs,activeDaysPerMonth:days,secondsPerRun:seconds,monthlyRequests:total,requestsPerRun:perRun,averageRequestsPerSecond:rate,requestedOperation:route,datasets:datasets.map(d=>({name:d.name,status:d.status}))};
    }
    function choose(key) {
      mode = key;
      const [, description, example, values]=presets[key];
      $('#capacity-description').textContent=description;
      const target = exampleRoute || example;
      $('#plan-example').hidden = !target;
      if (target) $('#plan-example').href='/api/?endpoint='+encodeURIComponent(target)+'#request-builder';
      fields.forEach((input,i)=>{input.value=values[i];});
      section.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===key)));
      calculate();
    }
    for (const b of section.querySelectorAll('[data-mode]')) b.addEventListener('click',()=>choose(b.dataset.mode));
    fields.forEach(input=>input.addEventListener('input',calculate));
    save.addEventListener('click',()=>{
      if (!plan) return;
      const link=make('a',{download:'fynx-capacity.json',href:URL.createObjectURL(new Blob([JSON.stringify(plan,null,2)],{type:'application/json'}))});
      link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);
    });
    add.addEventListener('click',()=>{
      if (!plan) return;
      const message = $('#inq-message');
      const text = [
        plan.workflow+' capacity estimate for '+plan.seats+' seats',
        fmt(plan.monthlyRequests)+' requests/month ('+$('#plan-formula').textContent+').',
        fmt(plan.requestsPerRun)+' requests per run over '+plan.secondsPerRun+' seconds.',
        route && 'Requested route /v1/'+route,
        ...datasets.map(d=>d.name+' ('+d.status+')')
      ].filter(Boolean).join('\n');
      const existing=inserted ? message.value.replace(inserted,'').trim() : message.value.trim();
      const next=[existing,text].filter(Boolean).join('\n\n');
      if(next.length>message.maxLength){status.textContent='Shorten your inquiry before adding this estimate.';return;}
      message.value=next; inserted=text;
      for (const interest of document.querySelectorAll('[name=interests]')) {
        if (interest.value==='api' || (datasets.length && interest.value==='data')) interest.checked=true;
      }
      status.textContent='Added to the draft. Review the inquiry before sending.';
      location.hash='contact';$('#inq-name').focus({preventScroll:true});
    });
    choose(presets.custom?'custom':'research');
    section.hidden=false;
    if(location.hash==='#capacity') section.scrollIntoView?.({block:'start'});
  }

  function start() { setupPreview(); setupSampleOrg(); setupRolePicker(); setupMenu(); setupSolutions(); setupWhiteLabel(); setupInquiry(); setupCapacity(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
