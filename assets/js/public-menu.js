/* Enhance the existing Finance World header. The phone drawer retains its
   focus handling, language controls and authenticated account actions. */
import './public-sections.js?v=20261229-trade-2';
import {namePage} from './page-name.js?v=20261229-fit-1';
const {groups} = window.FynxSections;
const make = (tag, cls, label) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (label) el.textContent = label;
  return el;
};
const LENS = '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10.5" cy="10.5" r="6.5"></circle><path d="m16 16 5 5"></path></svg>';
// Line icons for the section shortcuts in the menu.
const CHIP_ICONS = {
  News: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2h-1M7.5 9h6M7.5 12.5h6M7.5 16h4"/>',
  Markets: '<path d="M4 4v16h16M7.5 15l4-4.5 3 3L20 7.5M16 7.5h4v4"/>',
  Investing: '<path d="M12 3v18M16.5 7.5C16 6 14.3 5.5 12 5.5c-2.6 0-4.5 1-4.5 3.1 0 4.4 9.3 2.2 9.3 6.7 0 2.2-2.1 3.2-4.8 3.2-2.6 0-4.5-.8-5-2.7"/>',
  Research: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M8 12.5v-2M10.5 12.5V8M13 12.5v-3"/>',
  Crypto: '<path d="M12 2.5 20.5 7.3v9.4L12 21.5l-8.5-4.8V7.3zM3.5 7.3 12 12l8.5-4.7M12 12v9.5"/>',
  Tools: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8.5 7h7M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01M8.5 14.5h.01M12 14.5h.01M15.5 14.5h.01M8.5 17.5h.01M12 17.5h3.5"/>',
  TV: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 20.5h8M10.5 8.7v4.6l4-2.3z"/>',
  Terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3M12.5 15H17"/>',
  'Company Intelligence': '<path d="M4 21V5l9-2v18M13 9h7v12M2.5 21h19M7.5 8.5h2M7.5 12.5h2M7.5 16.5h2M16 13h1.5M16 17h1.5"/>'
};
const page = location.pathname.replace(/\.html$/, '').replace(/^\/[a-z]{2}(?:-[A-Z]{2})?(?=\/)/, '');
const account = groups.at(-1);
const paths = new Set(groups.flatMap(group => group.entries.map(e => e.path)));
// Prefer a specific list or guide over its parent when the address names both.
const current = [page + location.search + location.hash, page + location.hash, page + location.search].find(p => p !== page && paths.has(p)) || page;
function sectionList(group, host) {
  const list = make('div','fw-links');
  for (const {label,path,searchOnly,keywords} of group.entries) {
    if (window.FynxEditorial?.excludes(path)) continue;
    const a = make('a','',label);
    a.href = path;
    if (keywords) a.dataset.keywords = keywords;
    // Listed only while the reader searches the menu, or when it is the page they are on.
    if (searchOnly && page !== path) { a.dataset.searchOnly = ''; a.hidden = true; }
    if (current === path) {
      a.setAttribute('aria-current','page');
      host.classList.add('fw-current');
    }
    list.append(a);
  }
  host.append(list);
  return list;
}

// The phone menu has the same row next to Quick Add (assets/js/iphone-navigation.js).
function subscribe() {
  const a = make('a','fw-plans','+ Quick Subscribe');
  a.href = '/pro#plans';
  a.addEventListener('click',event => {
    event.preventDefault();
    import('./quick-plans.js?v=20261230-tools-1').then(plans => plans.open()).catch(() => { location.href = a.href; });
  });
  return a;
}

function populate(drawer, form, original) {
  const root = make('div','fw-directory');
  const controls = make('div','fw-switch');
  const sections = make('button','','Sections'), member = make('button','','My Account');
  controls.append(sections,member);
  // Make the main desks immediately reachable on phones, including the compact iPhone menu.
  const chips = make('div','fw-chips');
  chips.setAttribute('role','group');
  chips.setAttribute('aria-label','Explore topics');
  for (const [label, path] of [
    ['News','/news'], ['Markets','/markets/stocks'], ['Investing','/markets/stock-ideas'],
    ['Research','/tools/research-desk'], ['Crypto','/crypto'], ['Tools','/calculator'],
    ['TV','/video'], ['Terminal','/terminal'], ['Company Intelligence','/company']
  ]) {
    const a = make('a','');
    a.href = path;
    if (page === path) a.setAttribute('aria-current','page');
    a.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+CHIP_ICONS[label]+'</svg>';
    a.append(make('span','',label));
    chips.append(a);
  }
  const news = make('section','fw-sections'), user = make('section','fw-user');
  news.setAttribute('aria-label','Sections');
  user.setAttribute('aria-label','My Account');
  const status = make('p','fw-status');
  status.setAttribute('role','status');
  const sign = make('a','fw-sign');
  const paint = () => {
    sign.hidden = !!window.FynxIdentity?.uid;
    sign.href = '/auth/login?returnTo='+encodeURIComponent(location.pathname+location.search);
    sign.textContent = 'Sign in';
  };
  paint();
  window.addEventListener('fynx:identity',paint);
  user.append(sign);
  sectionList(account,user);
  const bell = original?.querySelector('a[href="/notifications"]');
  if(bell)user.querySelector('a[href="/notifications"]').replaceWith(bell.closest('.bell-wrap') || bell);
  for (const g of groups.slice(0,-1)) {
    const details = make('details','fw-group');
    details.append(make('summary','',g.title));
    sectionList(g, details);
    news.append(details);
  }
  const panels = [...news.children];
  const input = form.querySelector('input');
  const sports = groups.find(g=>g.title==='Sports').entries.some(e=>e.path===page);
  form.action = sports ? location.pathname : '/news/search';
  input.name = 'q';
  input.placeholder = sports ? 'Search players, teams and sections' : 'Search a ticker, news or tools';
  input.setAttribute('aria-label', input.placeholder);
  if (!sports) input.addEventListener('focus', () => {
    import('/assets/js/header-search.js?v=20261228-billionaires-1').then(panel => panel.attach(form,input)).catch(() => {});
  }, {once:true});
  function show(personal) {
    news.hidden = personal;
    chips.hidden = personal || !!input.value;
    user.hidden = !personal;
    member.setAttribute('aria-pressed',String(personal));
    sections.setAttribute('aria-pressed',String(!personal));
    if (original) original.hidden = personal || !!input.value;
    status.hidden = personal || !input.value;
  }
  const selected = panels.find(x => x.classList.contains('fw-current')) || panels[0];
  selected.open = true;
  function filter() {
    const q = input.value.trim().toLocaleLowerCase();
    let count = 0;
    for (const panel of panels) {
      const entire = panel.firstChild.textContent.toLocaleLowerCase().includes(q);
      for (const a of panel.querySelectorAll('a')) {
        const text = (a.textContent + ' ' + (a.dataset.keywords || '')).toLocaleLowerCase();
        const match = q.split(/\s+/).every(word => text.includes(word));
        a.hidden = q ? !match && (!entire || 'searchOnly' in a.dataset) : 'searchOnly' in a.dataset;
        if (!a.hidden) count++;
      }
      panel.hidden = !panel.querySelector('a:not([hidden])');
      panel.open = q ? !panel.hidden : panel === selected;
    }
    status.textContent = sports ? 'Press Enter to search Sports.' : count ? 'Matching sections' : 'No matching section.';
    show(false);
  }
  input.addEventListener('input',filter);
  sections.onclick = () => show(false);
  member.onclick = () => show(true);
  root.append(controls,status,chips,news,user);
  if (original) original.before(root);
  else {
    drawer.append(root);
    if (page !== '/pro') drawer.append(subscribe());
  }
  show(false);
}

function phone() {
  const drawer = document.querySelector('#phone-menu .phone-scroll');
  const list = drawer?.querySelector('.phone-list');
  if (!list || drawer.querySelector('.fw-directory')) return;
  for (const a of list.querySelectorAll(':scope > a,#phone-news a')) {
    if (paths.has(a.pathname + a.search + a.hash) && !a.matches('.terminal-account-bell, .phone-terminal')) a.remove();
  }
  const extras = list.querySelector('#phone-news');
  if (extras) extras.previousElementSibling.textContent = 'More financial tools';
  populate(drawer, drawer.querySelector('form.terminal-header-search'),list);
}

// Calculators and guides use a compact header. It carries the same section row as every other page
// (the list in terminal-header.js). More opens the full menu.
const SECTIONS = [
  ['Briefing','/news',/^\/(?:news|billionaires|briefings|originals)(?:\/|$)/], ['Markets','/markets/stocks',/^\/markets\//],
  ['Investing','/markets/stock-ideas',/^\/company(?:\/|$)/], ['Research','/tools/research-desk',/^\/(?:research|intelligence)(?:\/|$)/],
  ['Crypto','/crypto',/^\/crypto\//], ['Plan & Review','/calculator',/^\/tools\//], ['Calendar','/calendar',/^\/tools\/(?:economic-calendar|calendar-alerts|market-h)/],
  ['Journal','/journal'], ['TV','/video']
];
function sectionRow(open) {
  const nav = make('nav','fw-row'), inner = make('div');
  nav.setAttribute('aria-label','Main sections');
  const active = SECTIONS.find(([,href]) => href === page) || SECTIONS.findLast(([,,match]) => match?.test(page));
  for (const item of SECTIONS) {
    const a = make('a','',item[0]);
    a.href = item[1];
    if (item === active) a.setAttribute('aria-current',item[1] === page ? 'page' : 'location');
    inner.append(a);
  }
  const more = make('button','','More');
  more.type = 'button';
  more.setAttribute('aria-haspopup','dialog');
  more.onclick = () => open.click();
  inner.append(more);
  nav.append(inner);
  return nav;
}

export function mount() {
  const header = document.querySelector('.terminal-public-masthead,.top-bar.terminal-masthead,.fw-compact');
  if (!header) return;
  const brand = header.querySelector('.terminal-brand');
  if (!brand) return;
  if (header.classList.contains('fw-header')) return;
  document.body.classList.add('fw-public');
  header.classList.add('fw-header');
  brand.replaceChildren(make('strong','','FYNX'));
  namePage(brand);
  const originalSignIn=header.querySelector('.fynx-network-btn[href*="auth/login"],.fynx-network-btn[href*="profile"]');
  if(originalSignIn)originalSignIn.classList.add('terminal-account-profile');
  const nativeAccount=header.querySelector('.terminal-account-profile');
  if(nativeAccount)header.querySelectorAll(':scope > nav > a[href="/profile"]').forEach(a=>{if(a!==nativeAccount)a.hidden=true;});
  const left = make('div','fw-start');
  const open = make('button','fw-menu');
  open.type = 'button';
  open.setAttribute('aria-label','Open sections');
  open.setAttribute('aria-controls','fw-dialog');
  open.setAttribute('aria-expanded','false');
  open.setAttribute('aria-haspopup','dialog');
  open.append(make('span'));
  left.append(open);
  let search = header.querySelector('.terminal-header-search');
  if (!search) {
    // Calculators and older pages use the compact masthead, which has no search of its own.
    search = make('form','terminal-header-search fw-search');
    search.action = '/explore';
    search.method = 'get';
    search.setAttribute('role','search');
    search.setAttribute('aria-label','Search FYNX');
    const box = make('input'), go = make('button');
    box.type = 'search';
    box.name = 'q';
    box.placeholder = 'Search a ticker, news or tools';
    box.setAttribute('aria-label',box.placeholder);
    go.type = 'submit';
    go.setAttribute('aria-label','Search');
    go.innerHTML = LENS;
    search.append(go,box);
    box.addEventListener('focus',() => import('/assets/js/header-search.js?v=20261228-billionaires-1').then(panel => panel.attach(search,box)).catch(() => {}),{once:true});
  }
  left.append(search);
  // On a narrow screen the box does not fit, so a button opens the menu with the cursor in its search.
  const find = make('button','fw-find');
  find.type = 'button';
  find.setAttribute('aria-label','Search');
  find.innerHTML = LENS;
  left.append(find);
  header.prepend(left);
  const trade = make('a', 'fw-trade', 'Trade');
  trade.href = 'https://www.fynxfunded.com/trade/demo';
  trade.setAttribute('aria-label', 'Trade · FYNX Practice Trading simulator');
  trade.referrerPolicy = 'no-referrer';
  // Keep compact pages' original account element and its session handlers.
  let actions = header.querySelector('.fynx-top-actions,.top-bar-right,:scope > nav');
  if (!actions) {
    actions = make('nav','fw-compact-actions');
    actions.setAttribute('aria-label','Trade and account');
    header.append(actions);
    if (nativeAccount) actions.append(nativeAccount);
  }
  // Leave session-managed account nodes intact and keep Trade adjacent to the account.
  const member = actions.querySelector('.terminal-account-profile,[data-account-compact],#publicAccountLinks,#avatarInitials,a[href="/profile"]');
  const memberGroup = Array.from(actions.children).find(item => item.contains(member));
  const avatar = memberGroup?.querySelector(':scope > #avatarInitials');
  if (!window.FynxEditorial?.active) {
    if (avatar && memberGroup.matches('.terminal-account')) memberGroup.insertBefore(trade, avatar);
    else actions.insertBefore(trade, memberGroup || null);
  }
  if (!header.querySelector('.terminal-account-profile, #publicAccountLinks a,[data-account-compact],a[href="/profile"]')) {
    const link = make('a','terminal-account-profile','My Account');
    link.href = '/profile';
    (header.querySelector('.fynx-top-actions,.top-bar-right,:scope > nav') || header).append(link);
  }
  const dialog = make('dialog');
  dialog.id = 'fw-dialog';
  dialog.setAttribute('aria-label','FYNX menu');
  const line = make('div','fw-menu-line');
  const close = make('button','','×');
  close.setAttribute('aria-label','Close menu');
  const form = make('form');
  const input = make('input');
  input.type = 'search';
  const submit = make('button','','Search');
  form.append(input,submit);
  line.append(close,form);
  dialog.append(line);
  populate(dialog,form);
  document.body.append(dialog);
  open.onclick = () => {
    dialog.showModal();
    open.setAttribute('aria-expanded','true');
    close.focus({preventScroll:true});
  };
  find.onclick = () => {
    open.onclick();
    input.focus({preventScroll:true});
  };
  close.onclick = () => dialog.close();
  dialog.addEventListener('click',e => {
    if (e.target.closest('a') || e.clientX > dialog.getBoundingClientRect().right) dialog.close();
  });
  dialog.onclose = () => {
    open.setAttribute('aria-expanded','false');
    open.focus({preventScroll:true});
  };
  if (header.matches('.fw-compact')) header.append(sectionRow(open));
  phone();
  document.addEventListener('fynx:phone-navigation',phone,{once:true});
}
