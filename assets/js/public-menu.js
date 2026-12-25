/* Enhance the existing Finance World header. The phone drawer retains its
   focus handling, language controls and authenticated account actions. */
import './public-sections.js?v=20261225-names-1';
import {namePage} from './page-name.js?v=20261225-names-1';
const {groups} = window.FynxSections;
const make = (tag, cls, label) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (label) el.textContent = label;
  return el;
};
const page = location.pathname.replace(/\.html$/, '').replace(/^\/[a-z]{2}(?:-[A-Z]{2})?(?=\/)/, '');
const account = groups.at(-1);
function sectionList(group, host) {
  const list = make('div','fw-links');
  for (const {label,path,searchOnly} of group.entries) {
    const a = make('a','',label);
    a.href = path;
    // Listed only while the reader searches the menu, or when it is the page they are on.
    if (searchOnly && page !== path) { a.dataset.searchOnly = ''; a.hidden = true; }
    if (page === path || page + location.hash === path && location.hash) {
      a.setAttribute('aria-current','page');
      host.classList.add('fw-current');
    }
    list.append(a);
  }
  host.append(list);
  return list;
}

function populate(drawer, form, original) {
  const root = make('div','fw-directory');
  const controls = make('div','fw-switch');
  const sections = make('button','','Sections'), member = make('button','','My Account');
  controls.append(sections,member);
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
  input.placeholder = sports ? 'Search players, teams and sections' : 'Search news, topics and sections';
  input.setAttribute('aria-label', input.placeholder);
  function show(personal) {
    news.hidden = personal;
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
        a.hidden = q && !a.textContent.toLocaleLowerCase().includes(q) ? !entire || 'searchOnly' in a.dataset : !q && 'searchOnly' in a.dataset;
        if (!a.hidden) count++;
      }
      panel.hidden = !panel.querySelector('a:not([hidden])');
      panel.open = q ? !panel.hidden : panel === selected;
    }
    status.textContent = sports ? 'Press Enter to search Sports.' : count ? 'Press Enter to search all reporting.' : 'No matching section. Press Enter to search the news.';
    show(false);
  }
  input.addEventListener('input',filter);
  sections.onclick = () => show(false);
  member.onclick = () => show(true);
  root.append(controls,status,news,user);
  if (original) original.before(root);
  else drawer.append(root);
  show(false);
}

function phone() {
  const drawer = document.querySelector('#phone-menu .phone-scroll');
  const list = drawer?.querySelector('.phone-list');
  if (!list || drawer.querySelector('.fw-directory')) return;
  const known = new Set(groups.flatMap(g => g.entries.map(e => e.path)));
  for (const a of list.querySelectorAll(':scope > a,#phone-news a')) {
    if (known.has(a.pathname+a.hash) && !a.matches('.terminal-account-bell, .phone-terminal')) a.remove();
  }
  const extras = list.querySelector('#phone-news');
  if (extras) extras.previousElementSibling.textContent = 'More financial tools';
  populate(drawer, drawer.querySelector('form.terminal-header-search'),list);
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
  const search = header.querySelector('.terminal-header-search');
  if (search) left.append(search);
  header.prepend(left);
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
  close.onclick = () => dialog.close();
  dialog.addEventListener('click',e => {
    if (e.target.closest('a') || e.clientX > dialog.getBoundingClientRect().right) dialog.close();
  });
  dialog.onclose = () => {
    open.setAttribute('aria-expanded','false');
    open.focus({preventScroll:true});
  };
  phone();
  document.addEventListener('fynx:phone-navigation',phone,{once:true});
}
