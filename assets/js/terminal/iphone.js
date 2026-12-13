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

function bindMenu(dialog, scroller, trigger, desk, desks) {
  const viewport = window.visualViewport;
  const close = dialog.querySelector('.fx-mclose');
  const language = () => dialog.querySelector('.fynx-lang-btn[aria-expanded=true]');
  let opener, scroll;
  function fit() {
    if (!viewport) return;
    dialog.style.height = viewport.height + 'px';
    dialog.style.top = viewport.offsetTop + 'px';
  }
  function show(from) {
    if (dialog.open) return;
    opener = from;
    scroll = window.scrollY;
    root.style.setProperty('--fi-scroll', -scroll + 'px');
    root.classList.add('fi-open');
    from.setAttribute('aria-expanded', 'true');
    desks.expand(from === desk);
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
    if (from === desk) {
      desks.toggle.focus({preventScroll:true});
      scroller.scrollTop = desks.toggle.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    }
  }
  function release() {
    if (!opener) return;
    viewport?.removeEventListener('resize', fit);
    viewport?.removeEventListener('scroll', fit);
    root.classList.remove('fi-open');
    root.style.removeProperty('--fi-scroll');
    opener.setAttribute('aria-expanded', 'false');
    opener.focus({preventScroll:true});
    window.scrollTo({top:scroll, behavior:'instant'});
    opener = null;
  }
  function dismiss() {
    language()?.click();
    dialog.close();
    release();
  }
  for (const b of [trigger, desk]) {
    b.setAttribute('aria-expanded', 'false');
    b.setAttribute('aria-controls', dialog.id);
    b.setAttribute('aria-haspopup', 'dialog');
    b.addEventListener('click', () => show(b));
  }
  dialog.addEventListener('cancel', e => { e.preventDefault(); dismiss(); });
  dialog.addEventListener('close', () => { if (!dialog.open) release(); });
  // Release the top layer before invoking a command, a second dialog or
  // a page handler. An Escape here must not also navigate back a page.
  dialog.addEventListener('click', e => {
    const action = e.target.closest('button,a');
    if (!action || action.closest('.fynx-lang,.fynx-lang-pop') ||
        action.matches('.fi-group > button,.ftg-guest-min,#fx-cmd-form button')) return;
    dismiss();
    if (action.matches('.fx-desk,.fx-mode')) window.scrollTo({top:0,behavior:'instant'});
  }, true);
  // A submit button's default action needs its form to remain interactive
  // through submission. The tour plugin also handles commands in capture.
  window.addEventListener('submit', e => {
    if (!dialog.open || e.target !== byId('fx-cmd-form')) return;
    // The menu calls this desk Dashboard. DASH by itself is also a ticker.
    const field = byId('fx-command');
    if (/^(?:desk\s+)?dashboard$/i.test(field.value.trim())) field.value = 'DESK DASH';
    dismiss();
  }, true);
  dialog.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      e.preventDefault();
      const lang = language();
      if (lang) { lang.click(); lang.focus(); }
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
  function command() { show(trigger); byId('fx-command').focus(); }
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

export function mount(keys) {
  const top = document.querySelector('.fx-top');
  const bar = document.querySelector('.fx-deskbar');
  const list = byId('fx-deskbar-list');
  const menu = button('fx-mmenu', 'Terminal menu', 'M0 5h24M0 12h24M0 19h24');
  const close = button('fi-close', 'Close menu', 'M3 3l18 18M3 21L21 3');
  close.className = 'fx-mclose';
  const brand = byId('fx-brand');
  brand.dir = 'ltr';
  brand.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 44 44" width="30" height="30" aria-hidden="true"><rect width="44" height="44" rx="10" fill="white"/><path transform="translate(7 4)" fill="none" stroke="#202122" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" d="M3 32C3 18 11 3 17 3c9 0 8 15-1 24L7 34M14 5c-3 10 0 20 12 28"/></svg>');
  const actions = el('div','fi-actions');
  const signin = button('fi-signin', 'Sign in');
  signin.addEventListener('click', () => document.querySelector('.ftg-guest-signin')?.click());
  actions.append(signin);
  const bell = top.querySelector('.fx-bellwrap');
  if (bell) actions.append(bell);
  top.prepend(menu);
  top.append(actions);

  const dialog = el('dialog');
  dialog.id = 'fx-msheet';
  dialog.setAttribute('aria-label', 'Terminal menu');
  const head = el('div','fx-mhead');
  const home = button('fi-home', 'FYNX Terminal');
  home.innerHTML = brand.innerHTML;
  home.dir = 'ltr';
  home.setAttribute('aria-label', brand.getAttribute('aria-label'));
  home.addEventListener('click', () => brand.click());
  head.append(close, home);
  const scroll = el('div','fi-scroll');
  const desk = button('fi-current', 'Desks');
  const desks = group('desks', 'Desks', list);
  const current = el('span');
  desks.toggle.append(current);
  function updateDesk() {
    const selected = list.querySelector('.on,.base');
    const title = selected?.textContent.trim() || 'ALL';
    const label = title === 'ALL' ? 'All markets' : title === 'AI LAB' ? 'AI Lab' : title[0] + title.slice(1).toLowerCase();
    current.textContent = label;
    desk.textContent = label;
    desk.setAttribute('aria-label', 'Switch desk, ' + label);
    selected?.setAttribute('aria-current', 'true');
  }
  new MutationObserver(updateDesk).observe(list, {childList:true});
  updateDesk();
  bar.prepend(desk);
  const status = byId('fx-mstat');
  if (status) desk.after(status);
  const trader = group('trader', 'Trader', byId('tr-nav'));
  // The group replaces the horizontal bar's own expand/collapse toggle.
  trader.section.querySelector('.tr-nav-toggle')?.remove();
  const pages = group('pages', 'Pages', byId('fx-keys'));
  const routes = new Map(keys.map(([key, , route]) => [key, route]));
  routes.set('BLD', 'builder');
  for (const item of pages.section.querySelectorAll('.fx-key')) {
    const route = routes.get(item.querySelector('b')?.textContent);
    if (route) item.dataset.page = route;
  }
  const settings = group('tools', 'Workspace tools', byId('fx-edit'), byId('fx-build'), byId('fx-tour-btn'));
  const sessions = group('sessions', 'Market sessions', byId('fx-clocks'), byId('fx-mood'), byId('fx-live'));
  const scan = byId('fx-scan-btn');
  if (scan) scan.textContent = 'Market scanner';
  const ask = button('fi-ask', 'Ask FYNX');
  ask.addEventListener('click', () => document.querySelector('.fa-launch')?.click());
  const exit = byId('fx-classic');
  exit.textContent = 'Exit Terminal';
  byId('fx-command').placeholder = 'Market or command';
  byId('fx-finder-input').placeholder = 'Company, symbol or market';
  byId('fx-picker-q').placeholder = 'Filter panels';
  const search = byId('fx-cmd-form');
  search.querySelector('button').textContent = 'Go';
  scroll.append(search, byId('fx-modebar'), desks.section, trader.section, pages.section);
  if (scan) scroll.append(scan);
  scroll.append(ask, settings.section, sessions.section);
  const plan = byId('fx-plan');
  if (plan) scroll.append(plan);
  scroll.append(exit);
  dialog.append(head, scroll);
  document.body.append(dialog);

  // Account, translation and assistant modules may arrive after the desks.
  // Their original buttons and live state stay in use across session changes.
  function syncExtras() {
    const lang = document.querySelector('.fynx-lang-term');
    if (lang && lang.parentNode !== head) head.append(lang);
    const popup = document.querySelector('body > .fynx-lang-pop');
    if (popup) dialog.append(popup);
    const guest = document.querySelector('body > .ftg-guest-bar');
    if (guest) scroll.insertBefore(guest, exit);
    ask.hidden = !document.querySelector('.fa-launch');
  }
  const extras = new MutationObserver(syncExtras);
  extras.observe(document.body, {childList:true});
  extras.observe(top, {childList:true});
  syncExtras();
  bindMenu(dialog, scroll, menu, desk, desks);
  const msg = byId('fx-cmd-msg');
  // Reserve space for actionable feedback instead of covering quotes or the desk selector.
  bar.after(msg);
  let timer;
  new MutationObserver(() => {
    msg.classList.remove('fx-show');
    if (!msg.textContent || msg.textContent.endsWith(' desk loaded')) return;
    msg.classList.add('fx-show');
    clearTimeout(timer);
    timer = setTimeout(() => msg.classList.remove('fx-show'), 3200);
  }).observe(msg, {childList:true});
  root.classList.add('fi-ready');
}
