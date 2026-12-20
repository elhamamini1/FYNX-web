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
    { id: 'hedge_fund', tab: 'Hedge funds', title: 'Hedge funds', text: 'Give your research team, engineers and risk team one shared allowance, with separate access for each.',
      uses: [['Risk', 'Size positions with the Risk API, and measure drawdown and exposure with the Portfolio API.'], ['Options', 'Price options and calculate payoff, implied volatility and expected move with the Options API.'], ['Quotas', 'Give each strategy team its own share of the monthly calls.']],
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
      uses: [['Workspace', 'Every developer gets a personal test environment with a free allowance.'], ['Shared quota', 'Production volume comes from the organization\'s agreement, split between developers.'], ['Status', 'Check service health on the public status page.']],
      built: 'FYNX API · Developer workspace · Status page' }
  ];

  const $ = (sel, root = document) => root.querySelector(sel);
  const make = (tag, props = {}, text) => { const el = Object.assign(document.createElement(tag), props); if (text !== undefined) el.textContent = text; return el; };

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
      const left = make('div'); left.append(make('h3', {}, s.title), make('p', {}, s.text), make('p', { className: 'ent-uses' }, 'Uses: ' + s.built));
      const list = make('ul');
      for (const [k, v] of s.uses) { const li = make('li'); li.append(make('b', {}, k), make('span', {}, v)); list.append(li); }
      panel.append(left, list); panels.append(panel); tabs.append(b);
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
    const wanted = new URLSearchParams(location.search).get('for');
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

  function setupPreview() {
    const buttons = [...document.querySelectorAll('.preview-tabs button')];
    for (const button of buttons) button.addEventListener('click', () => {
      for (const tab of buttons) {
        tab.setAttribute('aria-pressed', String(tab === button));
        document.getElementById(tab.getAttribute('aria-controls')).hidden = tab !== button;
      }
    });
  }
  function start() { setupPreview(); setupMenu(); setupSolutions(); setupWhiteLabel(); setupInquiry(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
