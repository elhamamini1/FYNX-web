/* FYNX Terminal plugin: the two-row top bar (desktop and tablet, 761px and wider).
 * Row 1: search, market status, alerts, full screen, account. Row 2: desks, Markets and Research menus, scanner, view, trader.
 * Desk buttons press the original controls, which stay in the page (hidden by
 * terminal-topbar.css) and keeps its handler, state and place, so the phone menu, the tour and commands work as before.
 * Phones (phone.js, iphone.js) and FYNX Plus (markets-desk.js) keep their own headers. */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push(T => {
  'use strict';
  if (/\biPhone\b/i.test(navigator.userAgent) || document.body.classList.contains('fx-plus')) return;
  const $ = id => document.getElementById(id), {el, btn, svg, finite} = T, body = document.body;
  const top = document.querySelector('header.fx-top'), bar = document.querySelector('.fx-deskbar'), list = $('fx-deskbar-list'), form = $('fx-cmd-form');
  if (!top || !bar || !list || !form) return;

  // Desk button text → [name shown, menu it belongs to]. A desk that is not listed here stays in the row, so none can go missing.
  const DESKS = {ALL: ['All desks'], STUDIO: ['Studio'], MONITOR: ['Monitor'], DASHBOARD: ['Dashboard'], WORLD: ['World'], ECONOMY: ['Economy'],
    STOCKS: ['Stocks', 'markets'], 'DEAL FLOW': ['Deal flow', 'research'], INDICES: ['Indices', 'markets'], FOREX: ['Forex', 'markets'], CRYPTO: ['Crypto', 'markets'], FUTURES: ['Futures', 'markets'],
    COMMODITIES: ['Commodities', 'markets'], BONDS: ['Bonds', 'markets'], OPTIONS: ['Options', 'markets'], FUNDS: ['Funds', 'markets'],
    QUANT: ['Quant', 'research'], STRATEGY: ['Strategy', 'research'], QLIB: ['Qlib', 'research'], 'AI LAB': ['AI Lab', 'research']};
  const LEAD = {STOCKS: ['NVDA', 'NVDA'], INDICES: ['S&P 500', '^GSPC'], FOREX: ['EUR/USD', 'EURUSD=X'], CRYPTO: ['BTC', 'BTC-USD'], FUTURES: ['S&P E-mini', 'ES=F'], COMMODITIES: ['Gold', 'GC=F'], OPTIONS: ['VIX', '^VIX']};
  const MODES = {ALL: 'All panels', FOCUS: 'Focus', COMPARE: 'Compare'};
  const ICON = {down: 'M4 6l4 4 4-4', user: 'M8 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2.5 14c.5-2.700 2.700-4 5.500-4s5 1.300 5.500 4', scan: 'M2 3h12L9.500 8.500V13l-3-1.500v-3z'};
  const icon = name => { const s = svg('svg', {viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': 'true', class: 'fx-tb-ic'}); s.append(svg('path', {d: ICON[name], fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'})); return s; };
  const text = n => (n?.textContent || '').replace(/\s+/g, ' ').trim();
  const title = s => s.toLowerCase().replace(/(^|[\s-])\w/g, c => c.toUpperCase()).replace(/\bFynx\b/, 'FYNX');
  const watch = (n, fn, opts = {childList: true, subtree: true, characterData: true, attributes: true}) => { if (n) new MutationObserver(fn).observe(n, opts); };

  /* --- menus ------------------------------------------------------------------------------------------ */
  let open = null;
  function shut(back) { if (!open) return; const m = open; open = null; m.pop.hidden = true; m.button.setAttribute('aria-expanded', 'false'); if (back) m.button.focus({preventScroll: true}); }
  function menu(id, cls, fill) {
    const m = {wrap: el('div', 'fx-tb fx-tb-menu ' + cls), pop: el('div', 'fx-tb-pop'), label: el('span', 'fx-tb-label')};
    m.draw = () => { m.pop.replaceChildren(); fill(m.pop); };
    m.button = btn('', 'fx-tb-btn', () => { const was = open === m; shut(); if (was) return; open = m; m.draw(); m.pop.hidden = false; m.button.setAttribute('aria-expanded', 'true'); fit(m.pop); });
    m.button.id = id; m.pop.id = id + '-menu'; m.pop.hidden = true;
    m.button.setAttribute('aria-expanded', 'false'); m.button.setAttribute('aria-controls', m.pop.id);
    m.button.append(m.label, icon('down')); m.wrap.append(m.button, m.pop);
    m.wrap.addEventListener('focusout', e => { if (open === m && e.relatedTarget && !m.wrap.contains(e.relatedTarget)) shut(); });
    m.wrap.addEventListener('keydown', e => {
      if (open !== m || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
      const all = [...m.pop.querySelectorAll('button, a')], i = all.indexOf(document.activeElement); if (!all.length) return;
      e.preventDefault(); all[e.key === 'ArrowDown' ? (i + 1) % all.length : (i <= 0 ? all.length : i) - 1].focus();
    });
    return m;
  }
  // Keep an open menu inside the window.
  function fit(pop) { pop.style.translate = ''; const r = pop.getBoundingClientRect(), vw = document.documentElement.clientWidth, x = r.right > vw - 8 ? vw - 8 - r.right : r.left < 8 ? 8 - r.left : 0; if (x) pop.style.translate = Math.round(x) + 'px 0'; }
  function row(name, value, act, cls = '', tone = '') { const b = btn('', 'fx-tb-row ' + cls, () => { shut(true); act(); }); b.append(el('span', '', name)); if (value) b.append(el('span', 'fx-tb-val ' + tone, value)); return b; }
  document.addEventListener('click', e => { if (open && !open.wrap.contains(e.target)) shut(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && open) { e.preventDefault(); e.stopImmediatePropagation(); shut(true); } }, true);
  addEventListener('blur', () => shut()); addEventListener('resize', () => shut());

  /* --- row 1: market status --------------------------------------------------------------------------- */
  const status = menu('fx-tb-status', 'fx-tb-status', pop => {
    const clocks = [...document.querySelectorAll('#fx-clocks .fx-clock')]; if (clocks.length) pop.append(el('p', 'fx-tb-head', 'Market sessions, local time'));
    clocks.forEach((c, i) => { const [code, time, state] = [...c.children].map(text), r = el('div', 'fx-tb-row'); r.append(el('span', '', T.SESSIONS?.[i]?.[1] || code), el('span', 'fx-tb-val ' + (state === 'OPEN' ? 'fx-up' : ''), title(state)), el('span', 'fx-tb-num', time)); pop.append(r); });
    const mood = $('fx-mood'), live = $('fx-live');
    if (mood && !mood.hidden) pop.append(row('Market mood', title(text(mood).replace(/^[^A-Z]+/, '')), () => mood.click(), 'line', {on: 'fx-up', off: 'fx-down'}[mood.dataset.state] || ''));
    if (live) pop.append(row('Data feeds', text(live).replace(/^FEEDS /, '').replace('/', ' of ').replace(' · ', ', ').toLowerCase(), () => live.click(), mood && !mood.hidden ? '' : 'line', live.classList.contains('fx-warn') ? 'fx-warn' : ''));
  });
  const dot = el('i', 'fx-tb-dot'), when = el('span', 'fx-tb-when'); dot.setAttribute('aria-hidden', 'true'); status.label.before(dot); status.label.after(when);
  function paintStatus() {
    const n = $('fx-mstat'); if (!n) return;
    status.label.textContent = 'NYSE ' + text(n.querySelector('b')).toLowerCase(); when.textContent = text(n.querySelector('small')).replace(/^· /, '');
    status.button.dataset.s = n.dataset.s || ''; status.button.title = n.title;
    if (open === status && !status.pop.contains(document.activeElement)) status.draw();
  }
  // Prices are delayed: that label stays in view, and turns amber with a count when a feed is not answering.
  const tag = btn('', 'fx-tb fx-tb-tag', () => $('fx-live')?.click()); tag.id = 'fx-tb-feeds';
  function paintFeeds() {
    const n = $('fx-live'), t = text(n), warn = n.classList.contains('fx-warn'), feeds = t.match(/\d+\/\d+/)?.[0];
    tag.textContent = !feeds ? 'Connecting' : warn ? `Delayed · ${feeds} feeds` : 'Delayed'; tag.classList.toggle('warn', warn); tag.title = n.title; tag.setAttribute('aria-label', `Data feeds: ${t}. Open sources.`);
  }

  /* --- row 1: account --------------------------------------------------------------------------------- */
  const press = id => () => $(id)?.click();
  const account = menu('fx-tb-account', 'fx-tb-account end', pop => {
    const plan = $('fx-plan'), left = text(plan?.querySelector('span')), lang = document.querySelector('header.fx-top .fynx-lang-btn');
    if (T.openProfile) { const name = String(window.FynxTerminalUser || '').trim(), b = row(name || 'Your profile', name ? 'Profile' : '', T.openProfile, 'me'), i = el('i', 'fx-tb-face', (name || 'F').split(/\s+/).map(w => [...w][0]).slice(0, 2).join('').toUpperCase()); i.setAttribute('aria-hidden', 'true'); b.prepend(i); pop.append(b); }
    if ($('fx-course-m')) pop.append(row('Course and certificate', '', press('fx-course-m')));
    if (plan) pop.append(row('Plan', title(text(plan.querySelector('b')) || text(plan)) + (/\d/.test(left) ? ` · ${left} left today` : ''), press('fx-plan'), T.openProfile ? 'line' : '', plan.classList.contains('low') ? 'fx-down' : 'gold'));
    if ($('fx-build')) pop.append(row('Build your own', '', press('fx-build'), plan ? 'line' : ''));
    if ($('fx-edit')) pop.append(row(text($('fx-edit')) === 'Done' ? 'Finish editing' : 'Edit layout', '', press('fx-edit')));
    // The language list closes on any outside click, so it opens after this one has finished.
    if (lang) pop.append(row('Language', (lang.getAttribute('aria-label') || '').replace(/^Language: /, ''), () => setTimeout(() => lang.click(), 0)));
    if ($('fx-tour-btn')) pop.append(row('Take the tour', '', press('fx-tour-btn')));
    const exit = $('fx-classic'); if (exit) { const a = el('a', 'fx-tb-row line'); a.href = exit.href; a.append(el('span', '', 'Exit to FYNX')); pop.append(a); }
  });
  account.label.textContent = 'Account'; account.button.setAttribute('aria-label', 'Account'); account.button.prepend(icon('user'));

  /* --- row 2: desks ---------------------------------------------------------------------------------- */
  const deskOf = name => [...list.children].find(b => text(b) === name);
  function group(id, name) {
    const m = menu('fx-tb-' + id, 'fx-tb-group', pop => {
      if (id === 'markets' && T.PAGE_NAMES.includes('EQUITIES')) pop.append(row('Equities workspace', 'EQUITIES', () => T.openPage('equities', T.S.sym?.cls === 'stock' ? T.S.sym.symbol : undefined)));
      for (const [key, [label, where]] of Object.entries(DESKS)) {
        const b = where === id && deskOf(key); if (!b) continue;
        const r = row(label, '', () => deskOf(key)?.click(), b.matches('.on,.base') ? 'on' : ''); if (b.classList.contains('on')) r.setAttribute('aria-current', 'true');
        const lead = LEAD[key], ten = key === 'BONDS' && T.S.desk?.liveUS?.quotes?.find(q => q.tenor === '10Y'), v = ten ? (ten.price - ten.previousClose) * 100 : lead && T.quoteFor(lead[1])?.changePercent;
        if (finite(v)) r.append(el('span', 'fx-tb-val', ten ? 'US 10Y' : lead[0]), el('span', 'fx-tb-num ' + T.tone(v), T.signed(v, ten ? 1 : 2, ten ? 'bp' : '%')));
        pop.append(r);
        if (key === 'CRYPTO' && T.PAGE_NAMES?.includes('PULSE')) pop.append(row('Crypto studies', 'PULSE', () => T.openPage('pulse')));
      }
    });
    m.paint = () => { const on = [...list.children].find(b => DESKS[text(b)]?.[1] === id && b.matches('.on,.base')); m.label.textContent = on ? `${name}: ${DESKS[text(on)][0]}` : name; m.button.classList.toggle('on', !!on?.classList.contains('on')); m.button.classList.toggle('base', !!on?.classList.contains('base')); m.wrap.hidden = ![...list.children].some(b => DESKS[text(b)]?.[1] === id); };
    return m;
  }
  const groups = [group('markets', 'Markets'), group('research', 'Research')];
  function paintDesks() { for (const b of list.children) { const d = DESKS[text(b)]; b.dataset.tb = d?.[0] || title(text(b)); b.classList.toggle('fx-tb-in', !!d?.[1]); } groups.forEach(g => g.paint()); }
  function paintModes() { for (const b of $('fx-modebar').children) b.dataset.tb = MODES[text(b)] || title(text(b)); }

  /* --- row 2: trader --------------------------------------------------------------------------------- */
  const trader = menu('fx-tb-trader', 'fx-tb-trader end', pop => {
    const s = $('tr-nav-status'); if (text(s)) { const r = el('div', 'fx-tb-row note'); r.append(...[...s.childNodes].map(n => n.cloneNode(true))); pop.append(r); }
    document.querySelectorAll('#tr-nav .tr-nav-btn').forEach((b, i) => pop.append(row(text(b), '', () => b.click(), !i && text(s) ? 'line' : '')));
  });
  const today = el('span', 'fx-tb-today'); trader.label.textContent = 'Trader'; trader.label.after(today);
  function paintTrader() { const t = text($('tr-nav-status')), limit = /loss limit reached/.test(t), n = t.match(/(\d+\/(?:\d+|∞)) trades/)?.[1]; today.textContent = limit ? 'Loss limit reached' : n ? n + ' today' : ''; trader.button.classList.toggle('stop', limit); trader.wrap.hidden = !$('tr-nav'); }

  /* --- place, and give everything back on phones ----------------------------------------------------- */
  top.append(status.wrap, tag, account.wrap); list.after(groups[0].wrap, groups[1].wrap); bar.append(trader.wrap);
  const find = $('fx-find-btn'), home = document.createComment('fx-home:fx-find-btn'), hint = el('kbd', 'fx-tb fx-tb-kbd', /Mac|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K'); hint.setAttribute('aria-hidden', 'true'); form.append(hint);
  const scan = $('fx-scan-btn'); if (scan) { scan.dataset.tb = 'Scanner'; scan.prepend(icon('scan')); }
  const input = $('fx-command'), wide = matchMedia('(min-width:761px)');
  function apply() {
    const on = wide.matches; if (on) input.placeholder = 'Search any market, or type a command like DES NVDA'; if (body.classList.contains('fx-topbar') === on) return; shut();
    body.classList.toggle('fx-topbar', on);
    if (on) { find.before(home); form.prepend(find); find.title = 'Find any market'; } else if (home.isConnected) { home.replaceWith(find); find.removeAttribute('title'); }
  }
  apply(); wide.addEventListener('change', apply); addEventListener('resize', apply);

  document.addEventListener('keydown', e => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'k' || !body.classList.contains('fx-topbar')) return;
    if (document.querySelector('dialog[open]') || e.target.closest?.('.CodeMirror')) return;
    e.preventDefault(); shut(); input.focus(); input.select();
  });
  // Command replies ("Use CORR 30, 60 or 90.") show under the search for a few seconds. "… loaded" and "every box shows …"
  // are left to screen readers: the highlighted desk and the market chips already say it.
  const msg = $('fx-cmd-msg'); let quiet = 0;
  watch(msg, () => { const t = text(msg), show = !!t && !/loaded\b|^Loading|every box/.test(t); if (show) msg.style.left = form.offsetLeft + 'px'; msg.classList.toggle('fx-tb-say', show); clearTimeout(quiet); if (show) quiet = setTimeout(() => msg.classList.remove('fx-tb-say'), 5000); }, {childList: true, characterData: true, subtree: true});

  watch(list, paintDesks, {childList: true}); watch($('fx-modebar'), paintModes, {childList: true}); watch($('fx-live'), paintFeeds); watch($('fx-mstat'), paintStatus); watch($('tr-nav-status'), paintTrader);
  paintDesks(); paintModes(); paintFeeds(); paintStatus(); paintTrader();
});
