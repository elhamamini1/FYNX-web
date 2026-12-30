// Terminal has its own desks, commands and page router. Keep the original
// controls (including their listeners and IDs) when grouping them on iPhone.
const byId = id => document.getElementById(id);
const root = document.documentElement;
const el = (tag, cls, label) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (label) node.textContent = label;
  return node;
};

function button(id, label, icon) {
  const b = el('button');
  b.id = id;
  b.type = 'button';
  if (icon) {
    b.setAttribute('aria-label', label);
    b.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="' + icon + '"/></svg>';
  } else b.textContent = label;
  return b;
}

function group(id, label, ...items) {
  const section = el('div', 'fi-group');
  const toggle = button('fi-' + id, label);
  const list = el('div', 'fi-options');
  list.id = toggle.id + '-list';
  toggle.setAttribute('aria-controls', list.id);
  function expand(on) {
    toggle.setAttribute('aria-expanded', String(on));
    list.hidden = !on;
  }
  expand(false);
  toggle.addEventListener('click', () => expand(list.hidden));
  list.append(...items.filter(Boolean));
  section.append(toggle, list);
  return {section, toggle, expand};
}

function bindMenu(dialog, scroller, trigger, prepare) {
  const viewport = window.visualViewport;
  const close = dialog.querySelector('.fx-mclose');
  const notifications = () => dialog.querySelector('.fx-bell[aria-expanded=true]');
  const language = () => dialog.querySelector('.fynx-lang-btn[aria-expanded=true]');
  let scroll;
  function fit() {
    if (!viewport) return;
    dialog.style.height = viewport.height + 'px';
    dialog.style.top = viewport.offsetTop + 'px';
  }
  function show() {
    if (dialog.open) return;
    scroll = window.scrollY;
    root.style.setProperty('--fi-scroll', -scroll + 'px');
    root.classList.add('fi-open');
    trigger.setAttribute('aria-expanded', 'true');
    prepare();
    const route = location.hash.slice(1).split(/[/?]/)[0];
    for (const item of dialog.querySelectorAll('.tr-nav-btn, .fx-key')) {
      if (route && item.dataset.page === route) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    }
    dialog.showModal();
    fit();
    viewport?.addEventListener('resize', fit);
    viewport?.addEventListener('scroll', fit);
    scroller.scrollTop = 0;
    close.focus({preventScroll:true});
  }
  function release() {
    if (scroll == null) return;
    viewport?.removeEventListener('resize', fit);
    viewport?.removeEventListener('scroll', fit);
    root.classList.remove('fi-open');
    root.style.removeProperty('--fi-scroll');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.focus({preventScroll:true});
    window.scrollTo({top:scroll, behavior:'instant'});
    scroll = null;
  }
  function dismiss() {
    language()?.click();
    notifications()?.click();
    dialog.close();
    release();
  }
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', dialog.id);
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.addEventListener('click', show);
  dialog.addEventListener('cancel', e => { e.preventDefault(); dismiss(); });
  dialog.addEventListener('close', () => { if (!dialog.open) release(); });
  // Release the top layer before invoking a command, a second dialog or
  // a page handler. An Escape here must not also navigate back a page.
  dialog.addEventListener('click', e => {
    const action = e.target.closest('button,a');
    if (!action || action.closest('.fynx-lang,.fynx-lang-pop') ||
        action.matches('.fx-bell,#fx-belldrop button:not(.fx-bellitem)') ||
        action.matches('.fi-tabs button,.fi-group > button,.ftg-guest-min,#fx-cmd-form button')) return;
    dismiss();
    if (action.matches('.fx-desk:not(.fx-pro-tab),.fx-mode:not(.fx-pro-tab)')) window.scrollTo({top:0,behavior:'instant'});
  }, true);
  // A submit button's default action needs its form to remain interactive
  // through submission. The tour plugin also handles commands in capture.
  window.addEventListener('submit', e => {
    if (!dialog.open || e.target !== byId('fx-cmd-form')) return;
    // The menu calls this desk Dashboard. DASH by itself is also a ticker.
    const field = byId('fx-command');
    if (!document.body.classList.contains('fx-plus') && /^(?:desk\s+)?dashboard$/i.test(field.value.trim())) field.value = 'DESK DASH';
    dismiss();
  }, true);
  dialog.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      e.preventDefault();
      const expanded = language() || notifications();
      if (expanded) { expanded.click(); expanded.focus(); }
      else dismiss();
    }
  }, true);
  dialog.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key !== 'Tab') return;
    const nodes = [...dialog.querySelectorAll('a[href],button,input,select,[tabindex="0"]')]
      .filter(n => !n.disabled && n.getClientRects().length);
    const edge = e.shiftKey ? nodes[0] : nodes.at(-1);
    if (document.activeElement === edge) {
      e.preventDefault();
      (e.shiftKey ? nodes.at(-1) : nodes[0]).focus();
    }
  });
  function command() { show(); byId('fx-command').focus(); }
  document.querySelector('.fx-skip')?.addEventListener('click', e => { e.preventDefault(); command(); });
  document.addEventListener('keydown', e => {
    if (e.key !== '/' || e.altKey || e.ctrlKey || e.metaKey || e.target.closest('input,select,textarea,[contenteditable]') ||
        document.querySelector('dialog[open],.ftg') || root.classList.contains('ftg-checking')) return;
    e.preventDefault();
    e.stopPropagation();
    command();
  }, true);
  window.addEventListener('pagehide', () => { if (dialog.open) dismiss(); });
}

function link(label, href) {
  const a = el('a', '', label);
  a.href = href;
  return a;
}

function profile() {
  const a = link('', '/profile');
  a.className = 'fi-profile';
  a.setAttribute('aria-label', 'Profile');
  a.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="7" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>';
  return a;
}

export function mount(keys = []) {
  const top = document.querySelector('.fx-top');
  const bar = document.querySelector('.fx-deskbar');
  const list = byId('fx-deskbar-list');
  const plus = document.body.classList.contains('fx-plus');
  const menu = button('fx-mmenu', 'Terminal menu', 'M0 5h24M0 12h24M0 19h24');
  const close = button('fi-close', 'Close menu', 'M3 3l18 18M3 21L21 3');
  close.className = 'fx-mclose';
  const brand = byId('fx-brand');
  brand.dir = 'ltr';
  brand.translate = false;
  brand.replaceChildren(el('b', '', 'FYNX'), document.createTextNode(' Terminal'));
  top.prepend(menu);
  const actions = el('div', 'fi-actions');
  const trade = byId('fx-practice');
  if (trade) {
    trade.className = 'fi-trade';
    trade.setAttribute('aria-label', 'Trade · FYNX Practice Trading demo');
    actions.append(trade);
  }
  actions.append(profile());
  top.append(actions);

  const dialog = el('dialog');
  dialog.id = 'fx-msheet';
  dialog.setAttribute('aria-label', 'Terminal menu');
  const head = el('div','fx-mhead');
  const home = brand.cloneNode(true);
  home.id = 'fi-home';
  home.addEventListener('click', () => brand.click());
  head.append(close, home, profile());
  const scroll = el('div','fi-scroll');
  const preferences = el('div','fi-prefs');
  const exit = byId('fx-classic');
  exit.textContent = 'Exit Terminal';
  preferences.append(exit);

  const tabs = el('div','fi-tabs');
  const sections = el('section','fi-sections');
  const account = el('section','fi-account');
  function pane(id, title, content) {
    const choice = button(id, title);
    content.id = id + '-panel';
    content.setAttribute('aria-labelledby', id);
    choice.setAttribute('aria-controls', content.id);
    choice.addEventListener('click', () => select(content));
    tabs.append(choice);
    return choice;
  }
  const productsTab = pane('fi-products', 'Sections', sections);
  const accountTab = pane('fi-account', 'My Account', account);
  function select(panel) {
    for (const [choice, content] of [[productsTab, sections], [accountTab, account]]) {
      choice.setAttribute('aria-pressed', String(panel === content));
      content.hidden = panel !== content;
    }
  }

  const desks = group('desks', 'Desks', list);
  const current = el('span');
  current.id = 'fi-current';
  desks.toggle.append(current);
  function updateDesk() {
    const selected = list.querySelector('.on,.base');
    const title = selected?.textContent.trim() || 'ALL';
    current.textContent = title === 'ALL' ? 'All markets' : title === 'AI LAB' ? 'AI Lab' : title[0] + title.slice(1).toLowerCase();
    selected?.setAttribute('aria-current', 'true');
  }
  new MutationObserver(updateDesk).observe(list, {childList:true});
  updateDesk();
  const trader = group('trader', 'Trader', byId('tr-nav'));
  trader.section.querySelector('.tr-nav-toggle')?.remove();
  const pages = group('pages', 'Pages', byId('fx-keys'));
  const routes = new Map(keys.map(([key, , route]) => [key, route]));
  routes.set('BLD', 'builder');
  for (const item of pages.section.querySelectorAll('.fx-key')) {
    const route = routes.get(item.querySelector('b')?.textContent);
    if (route) item.dataset.page = route;
  }
  const scan = byId('fx-scan-btn');
  if (scan) scan.textContent = 'Market scanner';
  const settings = group('tools', 'Workspace tools', byId('fx-modebar'), byId('fx-find-btn'), scan,
    byId('fx-course-m'), byId('fx-edit'), byId('fx-build'), byId('fx-tour-btn'));
  const sessions = group('sessions', 'Market sessions', byId('fx-mstat'), byId('fx-clocks'), byId('fx-mood'), byId('fx-live'));
  const ask = button('fi-ask', 'Ask FYNX');
  ask.addEventListener('click', () => document.querySelector('.fa-launch')?.click());
  byId('fx-command').placeholder = 'Symbol or command';
  if (!plus) {
    byId('fx-finder-input').placeholder = 'Company, symbol or market';
    byId('fx-picker-q').placeholder = 'Filter panels';
  }
  const search = byId('fx-cmd-form');
  search.querySelector('button').textContent = 'Go';
  if (plus) sections.append(byId('fx-deskbar-note'));
  sections.append(desks.section, link('FYNX Practice Trading · Demo', 'https://www.fynxfunded.com/trade/demo'), trader.section, pages.section, settings.section, sessions.section, ask, link('FYNX products', '/products'));
  account.append(link('Profile', '/profile'), link('Account settings', '/account-settings'));
  const bell = byId('fx-plus-alerts') || top.querySelector('.fx-bellwrap');
  if (bell) {
    (bell.querySelector('.fx-bell') || bell).append(el('span', '', 'Notifications'));
    account.append(bell);
    const alerts = byId('fx-belldrop');
    if (alerts) account.append(alerts);
  }
  const plan = byId('fx-plan');
  if (plan) account.append(plan);
  scroll.append(search, preferences, tabs, sections, account);
  dialog.append(head, scroll);
  document.body.append(dialog);

  // Translation can start before authentication and create a floating picker.
  // Reuse either variant, including on rotation and slow session restores.
  function syncExtras() {
    const lang = document.querySelector('.fynx-lang-term,.fynx-lang-float');
    if (lang && lang.parentNode !== preferences) preferences.prepend(lang);
    const popup = document.querySelector('body > .fynx-lang-pop');
    if (popup) dialog.append(popup);
    const guest = document.querySelector('body > .ftg-guest-bar');
    if (guest) account.prepend(guest);
    ask.hidden = !document.querySelector('.fa-launch');
  }
  const extras = new MutationObserver(syncExtras);
  for (const node of [document.body, top, head]) extras.observe(node, {childList:true});
  syncExtras();
  bindMenu(dialog, scroll, menu, () => {
    select(sections);
    desks.expand(true);
  });
  const msg = byId('fx-cmd-msg');
  // Preserve transient command feedback and the active market status.
  bar.after(msg);
  root.classList.add('fi-ready');
  if (plus) return; // The market desk controls its own feedback timeout.
  let timer;
  new MutationObserver(() => {
    msg.classList.remove('fx-show');
    if (!msg.textContent || msg.textContent.endsWith(' desk loaded')) return;
    msg.classList.add('fx-show');
    clearTimeout(timer);
    timer = setTimeout(() => msg.classList.remove('fx-show'), 3200);
  }).observe(msg, {childList:true});
}
