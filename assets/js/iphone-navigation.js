import {namePage} from './page-name.js?v=20261229-fit-1';
// Destinations unique to the entrance page. The inventory test compares these
// with both of its menus, including the dynamic Learn topic actions.
const markets = [
  ['Economic calendar', '/tools/economic-calendar'], ['Market holidays', '/tools/market-holidays'],
  ['Market hours', '/tools/market-hours'], ['Interest rates', '/tools/interest-rates'],
  ['Economic indicators', '/tools/economic-indicators-heatmap'], ['Recent topics discussed', '/tools/recent-topics-discussed'],
  ['Currencies', '/markets/currencies'], ['Crypto', '/markets/crypto'], ['Indicators', '/markets/indicators'],
  ['Patterns', '/markets/patterns'], ['Volatility', '/markets/volatility'], ['Correlation', '/markets/correlation'],
  ['Commitments of Traders', '/markets/cot'], ['Liquidity', '/markets/liquidity'], ['Historical data', '/markets/historical-data']
];
const tools = [
  ['Browse every tool', '/explore?category=Tools'], ['Position size', '/tools/position-size'],
  ['Margin & leverage', '/tools/margin'], ['Pip value', '/tools/pip'], ['Risk / reward', '/tools/risk-reward'],
  ['ATR stop distance', '/tools/atr-stop'], ['Liquidation estimate', '/tools/liquidation-guard'],
  ['Forex calculator', '/tools/forex'], ['Stock risk and position size', '/tools/stock'],
  ['Crypto profit & loss', '/tools/crypto'], ['Options payoff', '/tools/options'], ['Break-even price', '/tools/breakeven'],
  ['Compound growth', '/tools/compound'], ['Debt payoff', '/tools/debt-payoff'], ['Symbol news', '/tools/symbol-news'],
  ['Fibonacci levels', '/tools/fibonacci'], ['Pivot points', '/tools/pivot'], ['Currency conversion', '/tools/currency'],
  ['Return correlation', '/tools/correlation'], ['Calendar alerts (Pro)', '/tools/calendar-alerts'], ['Market heatmap', '/tools/research-heatmap']
];
const resources = [
  ['Whitepaper', '/assets/docs/FYNX-Whitepaper.pdf', true], ['Blog', 'https://blog.fynxfinanceworld.com/', true],
  ['Main site', 'https://www.fynxfinanceworld.com/', true], ['iPhone & web', '/apps#iphone'],
  ['Roadmap', 'https://roadmap.fynxnews.com/', true], ['FYNX Practice Trading · Free simulator', 'https://www.fynxfunded.com/trade/demo', true], ['Compare offers', '/compare'], ['My briefing', '/briefings'], ['Advisor guides', '/advisor'],
  ['Risk disclosure', '/risk-disclosure'], ['Affiliate disclosure', '/affiliate-disclosure']
];
const topics = ['Stocks', 'Funds', 'Futures', 'Forex', 'Crypto', 'Indices', 'Bonds', 'Economy', 'Options'];

function route(url) {
  // Compare original paths even when the language pack has already localized links.
  const parts = url.pathname.split('/');
  if (window.FynxTranslate?.languages.some(lang => lang.path && lang.path === parts[1])) parts.splice(1, 1);
  return (parts.join('/') || '/').replace(/\.html$/, '').replace(/^\/index$/, '/');
}

function bindModal(dialog, scroller, trigger, close) {
  const root = document.documentElement;
  const viewport = window.visualViewport;
  let position;
  function fit() {
    if (!viewport) return;
    dialog.style.setProperty('--phone-height', viewport.height + 'px');
    dialog.style.setProperty('--phone-top', viewport.offsetTop + 'px');
  }
  function release() {
    if (!position) return;
    dialog.querySelector('[data-notifications-mounted][aria-expanded=true]')?.click();
    viewport?.removeEventListener('resize', fit);
    viewport?.removeEventListener('scroll', fit);
    root.classList.remove('phone-menu-open');
    root.style.removeProperty('--phone-scroll');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.focus({ preventScroll: true });
    window.scrollTo({ top: position.y, left: position.x, behavior: 'instant' });
    position = null;
  }
  function dismiss() {
    if (!dialog.open) return;
    dialog.close();
    // Release synchronously, before Quick Add, hash navigation or a page swap.
    release();
  }
  trigger.addEventListener('click', () => {
    if (dialog.open) return;
    position = { x: window.scrollX, y: window.scrollY };
    dialog.showModal();
    root.style.setProperty('--phone-scroll', -position.y + 'px');
    root.classList.add('phone-menu-open');
    trigger.setAttribute('aria-expanded', 'true');
    scroller.scrollTop = 0;
    fit();
    viewport?.addEventListener('resize', fit);
    viewport?.addEventListener('scroll', fit);
    close.focus({ preventScroll: true });
  });
  close.addEventListener('click', dismiss);
  dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
  dialog.addEventListener('close', () => { if (!dialog.open) release(); });
  dialog.addEventListener('click', event => {
    const a = event.target.closest('a[href]');
    if (a && !a.hasAttribute('data-notifications-mounted')) dismiss();
  }, true);
  dialog.addEventListener('submit', dismiss);
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      const expanded = dialog.querySelector('[data-notifications-mounted][aria-expanded=true]');
      if (expanded) { expanded.click(); expanded.focus(); }
      else dismiss();
    }
    if (event.key !== 'Tab') return;
    const items = [...dialog.querySelectorAll('a[href],button,summary,input,select,[tabindex="0"]')]
      .filter(el => !el.disabled && el.getClientRects().length);
    const first = items[0], last = items.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  window.addEventListener('pagehide', dismiss);
  window.addEventListener('popstate', dismiss);
  window.addEventListener('hashchange', dismiss);
}

export function mount({ element, link, brandMark, workspaceNav }) {
  const body = document.body;
  const masthead = body.querySelector('.terminal-masthead');
  const search = masthead.querySelector('.terminal-header-search');
  const utility = body.querySelector('.terminal-utility');
  if (!workspaceNav || !utility || !search || document.getElementById('phone-menu')) return;

  function button(id, label) {
    const node = document.getElementById(id) || element('button');
    node.id = id;
    node.type = 'button';
    node.className = 'phone-icon';
    node.setAttribute('aria-label', label);
    node.replaceChildren(element('span'));
    return node;
  }
  function brand() {
    const home = link('FYNX', masthead.id === 'header' ? '#home' : '/', 'phone-brand');
    home.dir = 'ltr';
    home.setAttribute('aria-label', 'FYNX home');
    brandMark(home);
    return home;
  }

  // A tap on the fallback drawer can win the race with a slow stylesheet.
  if (body.classList.contains('mobile-menu-open')) window.closeMobileMenu?.();
  const dialog = element('dialog');
  dialog.id = 'phone-menu';
  dialog.setAttribute('aria-label', 'Main navigation');
  const trigger = button('mobileMenuBtn', 'Open menu');
  trigger.setAttribute('aria-controls', dialog.id);
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-expanded', 'false');
  const close = button('mobileCloseBtn', 'Close menu');
  const bar = element('div', 'phone-bar');
  bar.setAttribute('role', 'banner');
  bar.id = 'phone-header';
  const top = element('div', 'phone-bar');
  const drawer = document.getElementById('mobileDrawer') || element('div');
  drawer.id = 'mobileDrawer';
  drawer.className = 'phone-scroll';
  drawer.removeAttribute('inert');
  drawer.removeAttribute('aria-hidden');
  const nav = element('nav', 'phone-list');
  nav.setAttribute('aria-label', 'Main navigation');
  const prefs = element('div', 'phone-prefs');
  search.querySelector('input').placeholder = 'Search FYNX';
  drawer.replaceChildren(search, prefs, nav);
  dialog.append(top, drawer);

  // Keep the original sign-in URL (including returnTo), session listeners and
  // launcher. The open menu presents the same action in its own top bar.
  const account = masthead.querySelector('[data-account-compact], #publicAccountLinks a:last-child, #signIn')
    || masthead.querySelector('.terminal-account-profile');
  const signIn = '/auth/login?returnTo=' + encodeURIComponent(location.pathname + location.search);
  const member = link('', signIn, 'phone-member');
  const menuMember = link('', signIn, 'phone-member');
  function identity() {
    const signedIn = window.FynxIdentity?.uid || (account && route(account) === '/profile');
    for (const action of [member, menuMember]) {
      action.href = signedIn ? '/profile' : account?.href || signIn;
      action.textContent = signedIn ? 'Profile' : 'Sign in';
    }
  }
  identity();
  if (account) new MutationObserver(identity).observe(account, { attributes: true, attributeFilter: ['href'] });
  window.addEventListener('fynx:identity', identity);
  const pageBrand = brand();
  const phoneActions = element('div', 'phone-actions');
  const trade = link('Trade', 'https://www.fynxfunded.com/trade/demo', 'phone-trade');
  trade.setAttribute('aria-label', 'Trade · FYNX Practice Trading simulator');
  trade.referrerPolicy = 'no-referrer';
  if (!window.FynxEditorial?.active) phoneActions.append(trade);
  phoneActions.append(member);
  bar.append(trigger, pageBrand, phoneActions);
  top.append(close, brand(), menuMember);

  function preference(label, select, icon) {
    const wrap = element('label', 'phone-choice');
    const face = element('span');
    const paint = () => { face.textContent = select.selectedOptions[0]?.textContent.replace(/ edition$/, '') || label; };
    select.setAttribute('aria-label', label);
    select.addEventListener('change', paint);
    paint();
    wrap.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65">' + icon + '</svg>';
    wrap.append(face, select);
    prefs.append(wrap);
    return paint;
  }
  const edition = utility.querySelector('[data-edition-select]');
  if (edition) {
    const paint = preference('News edition', edition, '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/>');
    document.addEventListener('fynx:edition-change', paint);
  }
  function language() {
    const translate = window.FynxTranslate;
    if (!translate) return;
    const select = element('select');
    for (const lang of translate.languages) select.add(new Option(lang.name, lang.code));
    select.value = translate.language;
    select.addEventListener('change', () => translate.choose(select.value));
    preference('Language', select, '<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.5" ry="9.5"/><path d="M2 12h20"/>');
    prefs.prepend(prefs.lastElementChild);
  }
  if (window.FynxTranslate) language();
  else document.querySelector('script[data-site-translate]')?.addEventListener('load', language, { once: true });

  function group(id, label) {
    const section = element('div', 'phone-group');
    const toggle = element('button', 'phone-row', label);
    toggle.type = 'button';
    const panel = element('div', 'phone-panel');
    panel.id = 'phone-' + id;
    panel.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', panel.id);
    toggle.addEventListener('click', () => {
      panel.hidden = !panel.hidden;
      toggle.setAttribute('aria-expanded', String(!panel.hidden));
    });
    section.append(toggle, panel);
    nav.append(section);
    return panel;
  }
  function rows(panel, entries) {
    for (const [title, href, external] of entries) {
      const row = link(title, href, 'phone-row');
      if (external) { row.target = '_blank'; row.rel = 'noopener'; }
      panel.append(row);
    }
  }

  const main = [...workspaceNav.querySelectorAll('a[href]')];
  const find = path => main.find(a => route(a) === path);
  const topicsNav = body.querySelector('.terminal-topic-nav');
  const news = [...(topicsNav?.querySelectorAll('a[href]') || [])];
  const personal = masthead.querySelector('.terminal-your-news');
  function row(a) {
    a.className = 'phone-row';
    a.querySelectorAll('.nav-icon, .quant-new-badge').forEach(node => node.remove());
    a.querySelector('.nav-label')?.classList.remove('nav-label');
    a.removeAttribute('aria-current');
    return a;
  }
  rows(nav,[['Briefing','/news'],['Markets','/markets/stocks'],['Plan risk','/tools/position-size'],['All products','/products']]);
  const primary = ['/home', '/news', '/journal', '/calculator', '/calendar', '/learn', '/explore'];
  for (const path of primary) {
    const item = find(path);
    if (item) nav.append(row(item));
    if (path === '/news' && personal) nav.append(row(personal));
  }
  const terminal = utility.querySelector('.terminal-utility-terminal');
  if (terminal) { nav.append(row(terminal)); terminal.classList.add('phone-terminal'); }
  const financeMap = utility.querySelector('.terminal-utility-map');
  if (financeMap) { nav.append(row(financeMap)); financeMap.classList.add('phone-terminal'); }
  const sections = group('news', 'News sections');
  // The Newsroom tab uses /news too. Keep the separate /news/news route,
  // every section from More, and the two fragments under Watch & listen.
  const covered = new Set([...main, personal].filter(Boolean).map(a => route(a) + a.hash));
  for (const a of news) {
    const key = route(a) + a.hash;
    if (!covered.has(key)) { sections.append(row(a)); covered.add(key); }
  }
  rows(sections, [['Market headlines', '/news/news'], ['Heat map', '/news/heatmap'], ['Sentiment', '/news/sentiment'], ['Challenges', '/news/challenges']]);
  const research = group('research', 'Markets & research');
  for (const item of main) {
    if (!primary.includes(route(item)) && route(item) !== '/profile') research.append(row(item));
  }
  rows(research, markets);
  rows(group('tools', 'Tools'), tools);

  const learning = group('learning', 'Learning topics');
  for (const title of topics) {
    const path = '/learn/' + title.toLowerCase();
    learning.append(element('h3', '', title));
    rows(learning, [['How to Trade', path + '-howto'], ['Trading Quizzes', path + '-quizzes'], ['Glossary', path + '-glossary']]);
  }
  const products = group('products', 'Products');
  const directory = document.getElementById('fynx-products-dialog');
  if (directory) {
    // Reparent the existing searchable catalog, including its filter listeners.
    products.append(...directory.querySelectorAll('.fp-menu-search, .fp-menu-layout, .fp-menu-footer'));
  } else rows(products, [['Products', '/products']]);
  rows(group('resources', 'Resources'), resources.filter(([, href]) => !window.FynxEditorial?.excludes(href)));
  if (!window.FynxEditorial?.active) {
    rows(group('commercial', 'Commercial services'), [
      ['FYNX Funded · Paid evaluations paused', 'https://www.fynxfunded.com/', true],
      ['Partner directory · Affiliate links', '/partners'],
      ['Commercial disclosures', '/affiliate-disclosure#commercial']
    ]);
  }
  rows(nav, [['FYNX API', '/api/'], ['Plans & pricing', '/pro']]);
  for (const anchor of masthead.querySelectorAll('.pro-nav > nav a[href^="#"]')) nav.append(row(anchor));

  const quick = masthead.querySelector('.terminal-quick-add');
  if (quick) nav.append(row(quick));
  // The plan window opens over the page (assets/js/quick-plans.js); without it the link opens the plans page.
  const subscribe = link('+ Quick Subscribe', '/pro#plans', 'phone-row phone-subscribe');
  subscribe.addEventListener('click', event => {
    event.preventDefault();
    import('./quick-plans.js?v=20261230-tools-1').then(plans => plans.open()).catch(() => { location.href = subscribe.href; });
  });
  if (route(location) !== '/pro') nav.append(subscribe);
  const bell = masthead.querySelector('a[href="/notifications"], .terminal-account-bell');
  if (bell) {
    bell.className = 'phone-row terminal-account-bell';
    bell.replaceChildren(document.createTextNode('Notifications'));
    nav.append(bell.closest('.bell-wrap') || bell);
  }
  const settings = group('settings', 'Account');
  settings.parentElement.hidden = true;
  // Preserve the live utility clock and session readings without another header row.
  const status = element('div', 'phone-status');
  status.append(...utility.querySelectorAll('.terminal-header-clock, .terminal-header-sessions'));
  drawer.append(status);

  function current() {
    const here = route(location);
    const links = [...dialog.querySelectorAll('.fw-directory a[href],.phone-list a[href]')];
    const matches = links.filter(a => a.origin === location.origin && route(a) === here);
    const active = matches.find(a => a.hash && a.hash === location.hash)
      || matches.find(a => a.search && a.search === location.search)
      || matches.find(a => !a.hash);
    for (const item of dialog.querySelectorAll('[aria-current], .phone-current')) {
      item.removeAttribute('aria-current');
      item.classList.remove('phone-current');
    }
    if (active) {
      active.setAttribute('aria-current', 'page');
      active.closest('.phone-group')?.firstElementChild.classList.add('phone-current');
    } else if (here === '/') top.querySelector('.phone-brand').setAttribute('aria-current', 'page');
  }
  bindModal(dialog, drawer, trigger, close);
  trigger.addEventListener('click', current);
  window.addEventListener('hashchange', current);
  const dashboard = body.querySelector('.dashboard-container');
  dashboard?.classList.add('phone-workspace');
  workspaceNav.closest('.nav-panel')?.setAttribute('role', 'presentation');
  (dashboard || (masthead.contains(utility) ? masthead : utility)).before(bar);
  namePage(pageBrand);
  body.append(dialog);
  for (const old of [utility, masthead, workspaceNav, topicsNav, ...body.querySelectorAll(
    '#mobileOverlay, #homeSubnav, #homeMarketsSubnav, #learnSubnav, #learnDetailSubnav, #toolsSubnav, #newsSubnav'
  )]) {
    if (old) {
      old.inert = true;
      old.style.setProperty('display', 'none', 'important');
    }
  }
  document.dispatchEvent(new CustomEvent('fynx:phone-navigation'));
  current();
}
