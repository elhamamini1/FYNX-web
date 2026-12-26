/* Dashboard set-up for signed-in readers: two short questions, always optional, changeable at any time.
 * The answers pick news topics, a first watchlist and four next steps. They are saved with the reader's other
 * settings (saved-settings-core.js). Nothing the reader already changed is replaced. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else { root.FynxOnboarding = api; api.start(root); }
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  const KEY = 'fynx.onboarding.v1';
  const INTERESTS = Object.freeze({
    stocks: ['Stocks', ['stocks', 'earnings'], ['AAPL', 'NVDA', 'MSFT']], forex: ['Forex', ['forex', 'central-banks'], ['EURUSD=X', 'GBPUSD=X', 'JPY=X']],
    crypto: ['Cryptocurrency', ['cryptocurrency', 'blockchain'], ['BTC-USD', 'ETH-USD', 'SOL-USD']], commodities: ['Commodities', ['commodities', 'gold', 'oil', 'energy'], ['GLD', 'XLE']],
    economy: ['Economic news', ['economics', 'inflation', 'interest-rates'], ['SPY', 'TLT']], trading: ['Trading', ['stocks', 'futures'], ['SPY', 'QQQ']],
    investing: ['Long-term investing', ['etfs', 'finance'], ['VTI', 'SPY']], money: ['Personal finance', ['finance', 'interest-rates'], ['VTI']],
    portfolio: ['Portfolio management', ['etfs', 'bonds'], ['VTI', 'TLT', 'GLD']], research: ['Financial research', ['finance', 'earnings'], ['SPY', 'QQQ']]
  });
  const LEVELS = Object.freeze({beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced', professional: 'Professional'});
  // [title, address, what it does]. Every address is a free page; the first list is for people starting out.
  const STEPS = {
    stocks: [['Learn how the stock market works', '/learn/lessons/stocks/a-beginners-guide-to-stock-market-structure', 'A short lesson with an exercise'], ['Research a stock', '/company', 'Compare the price move with headlines, earnings and SEC filings']],
    forex: [['Learn how currency pairs move', '/learn/lessons/forex/understanding-currency-pair-behavior', 'A short lesson with an exercise'], ['Size a forex trade', '/tools/position-size', 'Lot size from your balance, risk and stop']],
    crypto: [['Learn how crypto markets work', '/learn/lessons/crypto/crypto-market-structure-in-24-7-markets', 'A short lesson with an exercise'], ['Work out profit after fees', '/tools/crypto', 'Both fees, break-even and target price']],
    commodities: [['See commodity prices', '/financial-system/commodity-prices', 'Oil, gas, metals and farm goods'], ['See how traders are positioned', '/markets/cot', 'Weekly futures positions from the CFTC']],
    economy: [['See this week’s releases', '/calendar', 'Times shown in your time zone'], ['Explore country risks', '/research/global-risk', 'Check country data and replay past Fed decisions']],
    trading: [['Practise with pretend money', '/paper-trading', 'A simulator with $100,000 in practice money'], ['Record a trade', '/journal', 'Your plan, result and notes']],
    investing: [['Learn how ETFs work', '/learn/lessons/funds/etf-basics-for-new-traders', 'A short lesson with an exercise'], ['Compare funds', '/tools/fund-comparison', 'Returns and fees side by side']],
    money: [['Build a budget', '/personal-finance/budgeting', 'Monthly and yearly, kept in your browser'], ['Plan paying off debt', '/personal-finance/debt-planner', 'Snowball and avalanche compared']],
    portfolio: [['Check your allocation', '/personal-finance/investment-allocation', 'Targets and what to rebalance'], ['Build a portfolio briefing', '/research/notebook', 'Test a rate change and track a forecast for your US holdings']],
    research: [['Screen companies', '/tools/company-screener', 'Filter by revenue, margin and cash flow'], ['Search SEC filings', '/markets/filings', 'Annual reports and disclosures']]
  };
  const clean = value => {
    if (!value || typeof value !== 'object' || value.v !== 1) return null;
    const interests = [...new Set(Array.isArray(value.interests) ? value.interests.filter(id => Object.hasOwn(INTERESTS, id)) : [])];
    return {v: 1, interests, level: Object.hasOwn(LEVELS, value.level) ? value.level : null, done: value.done === true, hidden: value.hidden === true, opened: Array.isArray(value.opened) ? value.opened.filter(x => typeof x === 'string' && x.startsWith('/')).slice(0, 40) : []};
  };
  // Four steps, taking turns between interests so the first choice does not fill the list.
  function plan(record) {
    const r = clean(record); if (!r?.done) return {topics: [], watch: [], steps: []};
    const chosen = r.interests.length ? r.interests : ['stocks', 'economy'], first = r.level === 'beginner' || r.level === null ? 0 : 1, steps = [], seen = new Set();
    for (const round of [first, 1 - first]) for (const id of chosen) { const s = STEPS[id][round]; if (!seen.has(s[1])) { seen.add(s[1]); steps.push(s); } }
    return {topics: [...new Set(r.interests.flatMap(id => INTERESTS[id][1]))], watch: [...new Set(r.interests.flatMap(id => INTERESTS[id][2]))].slice(0, 8), steps: steps.slice(0, 4)};
  }
  function start(root) {
    const doc = root.document, host = doc.getElementById('fynx-home-content'); if (!host) return;
    const read = () => { try { return clean(JSON.parse(root.localStorage.getItem(KEY))); } catch (_) { return null; } };
    const write = value => { try { root.localStorage.setItem(KEY, JSON.stringify(value)); return true; } catch (_) { return false; } };
    const el = (tag, cls, text) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    let box = null, editing = false;
    function place(node) { box?.remove(); box = node; if (node) (doc.getElementById('fynx-home-briefing') || host.firstElementChild).after(node); }
    function apply(record) {
      const p = plan(record), news = root.FYNXYourNews;
      const setTopics = () => { const before = news.getTopics(), untouched = before.length === 3 && ['stocks', 'economics', 'technology'].every(t => before.includes(t)); news.setTopics(untouched ? p.topics : [...new Set([...before, ...p.topics])]); };
      // Topics belong to the account. Right after sign-up it may still be loading, so wait for it once.
      const account = root.FynxAccountSync;
      if (p.topics.length && news) {
        if (!account?.sync?.uid || account.sync.ready) setTopics();
        else { let waiting = true; const stop = account.subscribe(sync => { if (!waiting || !sync.ready) return; waiting = false; root.setTimeout(() => { stop?.(); setTopics(); }, 0); }); }
      }
      if (p.watch.length) root.FynxHomeDesk?.setFirstWatchlist?.(p.watch);
    }
    function questions(old) {
      const form = el('form', 'ob'), title = el('h2', '', 'Set up your dashboard'); form.setAttribute('aria-labelledby', 'obTitle'); title.id = 'obTitle';
      form.append(title, el('p', 'ob-lead', 'Two quick choices pick your news, a first watchlist and where to start.'));
      const pick = el('fieldset'), how = el('fieldset'); pick.append(el('legend', '', 'What are you interested in?')); how.append(el('legend', '', 'How much experience do you have?'));
      const options = (set, field, type, entries, on) => { const row = el('div', 'ob-options'); for (const [id, label] of entries) { const l = el('label'), i = el('input'); i.type = type; i.name = field; i.value = id; i.checked = on(id); l.append(i, el('span', '', label)); row.append(l); } set.append(row); };
      options(pick, 'interest', 'checkbox', Object.entries(INTERESTS).map(([id, v]) => [id, v[0]]), id => old?.interests.includes(id));
      options(how, 'level', 'radio', Object.entries(LEVELS), id => old?.level === id);
      // Asked only when email is switched on. Never ticked in advance.
      let mail = null; if (root.FYNX_GROWTH?.mail && !old?.done) { const l = el('label', 'ob-mail'); mail = el('input'); mail.type = 'checkbox'; mail.name = 'mail'; l.append(mail, el('span', '', 'Email me tips for getting started and a weekly summary. I can stop at any time.')); form._mail = l; }
      const row = el('div', 'ob-actions'), save = el('button', 'ob-save', 'Save'), skip = el('button', 'ob-skip', old?.done ? 'Cancel' : 'Skip'); save.type = 'submit'; skip.type = 'button';
      row.append(save, skip); const note = el('p', 'ob-note'); note.setAttribute('role', 'status'); form.append(pick, how, ...(form._mail ? [form._mail] : []), row, note);
      form.addEventListener('submit', e => {
        e.preventDefault(); const interests = [...form.querySelectorAll('[name=interest]:checked')].map(i => i.value), level = form.querySelector('[name=level]:checked')?.value || null;
        if (mail?.checked) root.FynxSetMail ? root.FynxSetMail(true) : import('/assets/js/mail-choice.js?v=20261224-mail-1').then(m => m.setMail(true)).catch(() => {});
        if (!interests.length && !level && !mail?.checked) { note.textContent = 'Choose at least one, or select Skip.'; return; }
        const record = {v: 1, interests, level, done: true, hidden: false, opened: []}; const saved = write(record); apply(record); editing = false; root.FynxGrowth?.track('onboarding_done'); steps(record);
        box?.querySelector('h2')?.focus(); if (!saved) box?.append(el('p', 'ob-note', 'Your browser blocked saving, so these choices last until you leave this page.'));
      });
      skip.addEventListener('click', () => { editing = false; if (old?.done) return paint(); write({v: 1, interests: [], level: null, done: false, hidden: true, opened: []}); root.FynxGrowth?.track('onboarding_skip'); place(null); });
      place(form); if (editing) title.tabIndex = -1, title.focus();
    }
    function steps(record) {
      const list = plan(record).steps, box = el('section', 'ob ob-steps'), head = el('div', 'ob-head'), title = el('h2', '', 'Good places to start'); title.tabIndex = -1; title.id = 'obTitle'; box.setAttribute('aria-labelledby', 'obTitle');
      const change = el('button', 'ob-link', 'Change choices'), hide = el('button', 'ob-link', 'Hide'); change.type = hide.type = 'button'; const tools = el('div', 'ob-tools'); tools.append(change, hide); head.append(title, tools);
      const ol = el('ul', 'ob-list');
      for (const [name, href, what] of list) { const li = el('li'), a = el('a'); a.href = href; const opened = record.opened.includes(href); if (opened) li.className = 'is-open'; a.append(el('strong', '', name), el('span', '', opened ? 'Opened' : what)); a.addEventListener('click', () => { const now = read() || record; if (!now.opened.includes(href)) write({...now, opened: [...now.opened, href]}); }); li.append(a); ol.append(li); }
      change.addEventListener('click', () => { editing = true; questions(read() || record); }); hide.addEventListener('click', () => { write({...(read() || record), hidden: true}); place(null); doc.getElementById('fynx-home-content')?.focus(); });
      box.append(head, ol); place(box);
    }
    function paint() {
      if (editing) return; const wanted = new URLSearchParams(root.location.search).get('setup') === '1', record = read(), user = !!root.FynxIdentity?.uid;
      if (!user) return place(null);
      if (wanted) { editing = true; return questions(record); }
      if (record?.hidden) return place(null);
      if (record?.done) return steps(record); questions(record);
    }
    // The account's saved copy may arrive just after sign-in; wait a moment before asking a returning reader.
    let timer = null; const later = () => { clearTimeout(timer); timer = setTimeout(paint, read() ? 0 : 1500); };
    root.addEventListener('fynx:identity', later); root.addEventListener('fynx:saved-settings', later); later();
  }
  return {KEY, INTERESTS, LEVELS, STEPS, plan, clean, start};
});
