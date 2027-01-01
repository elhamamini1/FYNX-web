/* The full-screen menu shared by every FYNX product: the all-products page (/fynx), Data, API and Enterprise.
   It opens from the menu button already in each page's top bar. The page's own links come first, then every FYNX
   product. If this file cannot run, the button keeps opening the page's own short menu.
   It lives in a shadow root, so no product's stylesheet can change it. scripts/build-data-site.cjs copies it to Data. */
(() => {
'use strict';
const BUTTON = 'body[data-suite] > header :is(.menu-toggle,.ent-menu)';
const button = document.querySelector(BUTTON);
if (!button || window.FynxSuiteMenu || !window.HTMLDialogElement?.prototype.showModal || !Element.prototype.attachShadow) return;
window.FynxSuiteMenu = true;

// Name, address, one line, and 1 where it opens another site in a new tab.
const SECTIONS = [
  ['Products', [
    ['FYNX News', 'https://fynxnews.com/', 'Market news, research and planning tools.'],
    ['Terminal', 'https://fynxnews.com/terminal', 'Charts, news and research on one screen.'],
    ['Practice Trading', 'https://www.fynxfunded.com/trade/demo', 'Trade with virtual funds, free.', 1],
    ['iPhone and web', 'https://fynxnews.com/apps#iphone', 'FYNX on your phone and computer.'],
    ['Pro', 'https://fynxnews.com/pro', 'Advanced tools and memberships.'],
    ['Wallet', 'https://www.fynxfinanceworld.com/wallet/', 'Crypto safety tools. In development.'],
    ['Money', 'https://elhamamini1.github.io/fynx-finance-world/', 'Money planning for traders. Waitlist.', 1],
    ['Funded', 'https://www.fynxfunded.com/', 'Paid trading evaluations. Purchases paused.', 1],
    ['All products', 'https://fynxnews.com/products', 'Everything FYNX makes, in one list.']
  ]],
  ['Business', [
    ['Enterprise', 'https://www.fynxfinanceworld.com/enterprise/', 'Roles, usage and audit logs for teams.'],
    ['Solutions', 'https://www.fynxfinanceworld.com/enterprise/#solutions', 'Banks, funds, brokers and fintech.'],
    ['Organization console', 'https://www.fynxfinanceworld.com/enterprise/console', 'Sign in and manage your team.'],
    ['Data', 'https://data.fynxfinanceworld.com/', 'Datasets, feed status and licensing.'],
    ['Advisor guides', 'https://fynxnews.com/advisor', 'Client meetings and printable guides.'],
    ['Partnerships', 'https://fynxnews.com/partnerships', 'Product, sponsorship and advertising.']
  ]],
  ['Developer', [
    ['API overview', 'https://www.fynxfinanceworld.com/api/', 'Risk, market and portfolio APIs. Start here.'],
    ['Documentation', 'https://www.fynxfinanceworld.com/api/docs', 'Requests, sign-in, scopes and errors.'],
    ['Market data', 'https://www.fynxfinanceworld.com/api/markets', 'Exchange status, hours and holidays.'],
    ['Get access', 'https://www.fynxfinanceworld.com/api/access', 'Test access and key scopes.'],
    ['API pricing', 'https://www.fynxfinanceworld.com/api/pricing', 'Plans, allowances and usage caps.'],
    ['Status', 'https://www.fynxfinanceworld.com/api/status', 'Platform health and key checks.']
  ]],
  ['Resources', [
    ['What’s new', 'https://fynxnews.com/updates', 'New tools and fixes, newest first.'],
    ['Roadmap', 'https://roadmap.fynxnews.com/', 'What is being built next.', 1],
    ['Blog', 'https://blog.fynxnews.com/', 'Articles from FYNX.', 1],
    ['Learning center', 'https://fynxnews.com/learn', 'Lessons, examples and practice.'],
    ['Help center', 'https://fynxnews.com/help', 'Accounts, plans, data and privacy.'],
    ['About', 'https://fynxnews.com/about', 'What FYNX does and how it fits together.'],
    ['Founder', 'https://fynxnews.com/founder', 'Why FYNX was started.'],
    ['Press', 'https://fynxnews.com/press', 'Company facts and media contact.']
  ]]
];
const NEWS = 'https://fynxnews.com';
const CSS = `
:host{all:initial}
*{box-sizing:border-box}
.sheet{--bg:#000;--ink:#fff;--soft:#a3aaa6;--line:#202322;--press:#171a18;--mint:#8fe8c2;--move:.28s cubic-bezier(.22,.8,.3,1);
 position:fixed;inset:0;width:100%;height:100%;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:transparent;color:var(--ink);overflow:hidden;color-scheme:dark;
 font:400 16px/1.5 -apple-system,BlinkMacSystemFont,"Inter","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased;-webkit-text-size-adjust:100%;text-align:start}
.sheet::backdrop{background:transparent}
.sheet[open]{display:flex;flex-direction:column}
.sheet::before{content:"";position:absolute;inset:0;background:var(--bg);opacity:0;transition:opacity .2s ease-out}
.sheet.in::before{opacity:1}
a{color:inherit;text-decoration:none;-webkit-tap-highlight-color:transparent}
button{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
h2,ul{margin:0;padding:0}ul{list-style:none}
svg{width:20px;height:20px;flex:none;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
:focus{outline:0}:focus-visible{outline:2px solid var(--mint);outline-offset:2px;border-radius:8px}
/* Drawn over the page's own bar at the same size, so the menu button turns into the close button in place. */
.bar{position:relative;flex:none;display:flex;align-items:center;gap:12px;height:var(--bar,56px);padding-inline:var(--start,20px) var(--end,10px);background:var(--bg)}
.mark{margin-inline-end:auto;display:flex;align-items:center;gap:8px;min-height:44px;font:800 21px/1 Arial,Helvetica,sans-serif;letter-spacing:-.055em;white-space:nowrap}
.mark span{font:400 16px/1 -apple-system,BlinkMacSystemFont,"Inter","Segoe UI",Roboto,Arial,sans-serif;letter-spacing:-.02em;color:var(--soft)}
.pill{display:inline-flex;align-items:center;justify-content:center;min-height:40px;padding:0 18px;border:1px solid #353a37;border-radius:99px;font-weight:500;font-size:15px;line-height:1;white-space:nowrap;transition:background .16s,border-color .16s;position:relative}
.bar .pill::after{content:"";position:absolute;inset:-3px 0}
.pill:active{background:var(--press)}
.burger{position:relative;flex:none;width:44px;height:44px}
.burger i{position:absolute;left:11px;top:21px;width:22px;height:2px;background:#fff;transition:transform .26s cubic-bezier(.3,.7,.2,1),opacity .16s}
.burger i:nth-child(1){transform:translateY(-7px)}.burger i:nth-child(3){transform:translateY(7px)}
.in .burger i:nth-child(1){transform:rotate(45deg)}.in .burger i:nth-child(2){opacity:0}.in .burger i:nth-child(3){transform:rotate(-45deg)}
.scroll{position:relative;flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;overflow-anchor:none;opacity:0;transform:translateY(-8px);transition:opacity .18s ease-out,transform .26s cubic-bezier(.22,.8,.3,1)}
.in .scroll{opacity:1;transform:none}
.inner{display:flex;flex-direction:column;min-height:100%;padding:4px var(--start,20px) calc(20px + env(safe-area-inset-bottom))}
.group,.plain{border-bottom:1px solid var(--line)}
.group h2{font:inherit}
.row{display:flex;align-items:center;justify-content:space-between;width:100%;min-height:58px;font-weight:400;font-size:20px;line-height:1.25;letter-spacing:-.2px;text-align:start}
.row svg{color:var(--soft);transition:transform .26s ease,color .2s}
.row[aria-expanded=true] svg{transform:rotate(180deg);color:var(--mint)}
.row:focus-visible,.place:focus-visible{outline-offset:-2px}
.panel{display:grid;grid-template-rows:0fr;visibility:hidden;transition:grid-template-rows var(--move),visibility 0s .28s}
.on .panel{grid-template-rows:1fr;visibility:visible;transition:grid-template-rows var(--move)}
.clip{min-height:0;overflow:hidden}
.clip ul{padding:2px 0 16px;opacity:0;transform:translateY(-6px);transition:opacity .14s,transform .28s}
.on .clip ul{opacity:1;transform:none;transition:opacity .24s .04s,transform var(--move)}
.place{display:block;margin:0 -10px;padding:10px;border-radius:12px;transition:background .14s}
.place:active{background:var(--press)}
.place b{display:flex;align-items:center;gap:5px;font-weight:500;font-size:17px;line-height:1.35}
.place b svg{width:15px;height:15px;color:var(--soft);stroke-width:1.9}
.place span{display:block;margin-top:2px;color:var(--soft);font-size:15px;line-height:1.4}
.place[aria-current] b{color:var(--mint)}
.here ul{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:20px}
.here .place{display:flex;align-items:center;min-height:46px}
.end{margin-top:auto;padding-top:28px}
.end .pill{width:100%;min-height:50px;font-size:16px}
@media(hover:hover){.pill:hover{background:var(--press);border-color:#6b726e}.place:hover{background:var(--press)}.row:hover svg{color:#fff}}
@media(min-width:900px){
 /* Room for every section at once */
 .mark{font-size:23px;gap:10px}
 .groups{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:0 36px;padding:28px 0 36px}
 .group{border:0}.group .row{cursor:default;min-height:48px;color:var(--soft);font-size:16px}.group .row svg{display:none}
 .panel,.on .panel{grid-template-rows:1fr;visibility:visible}.clip{overflow:visible}.clip ul,.on .clip ul{opacity:1;transform:none}
 .plain{border-top:1px solid var(--line)}
 .here ul{grid-template-columns:minmax(0,1fr)}
 .end{align-self:flex-start;margin-top:0}.end .pill{width:auto;padding:0 28px}
}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important}}
`;
const svg = d => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>';
const CHEVRON = svg('m6 9.5 6 6 6-6'), AWAY = svg('M7 17 17 7M9 7h8v8');
const MOVE = 280; // ms, as in the stylesheet
const say = text => window.FynxTranslate?.text?.(text) || text;
const calm = matchMedia('(prefers-reduced-motion:reduce)'), wide = matchMedia('(min-width:900px)');
const root = document.documentElement, header = button.closest('header');
const brand = header.querySelector('.brand,.ent-brand');

function make(tag, props, ...inside) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props || {})) value === true ? node.setAttribute(name, '') : value != null && value !== false && node.setAttribute(name, value);
  node.append(...inside);
  return node;
}
const draw = markup => { const box = document.createElement('template'); box.innerHTML = markup; return box.content; };

let menu, scroll, close, rows, own, closing = 0, frame = 0, from = null;

function section(name, list, kind) {
  const id = 'panel-' + rows.length;
  const row = make('button', {class: 'row', type: 'button', 'aria-expanded': 'false', 'aria-controls': id}, make('span', null, say(name)), draw(CHEVRON));
  const group = make('section', {class: 'group' + (kind ? ' ' + kind : '')}, make('h2', null, row),
    make('div', {class: 'panel', id}, make('div', {class: 'clip'}, make('ul', null, ...list.map(place => make('li', null, place))))));
  row.addEventListener('click', () => toggle(row));
  rows.push(row);
  return group;
}

function build() {
  rows = [];
  const here = location.origin + location.pathname.replace(/\.html$|(?<=\/)index\.html$/, '');
  const product = brand?.querySelector('span')?.textContent.trim() || '';
  // The page's own links, in the order the page has them.
  const links = [...header.querySelectorAll('nav a[href]')].map(link => {
    const copy = make('a', {class: 'place', href: link.href, 'aria-current': link.getAttribute('aria-current')}, make('b', null, link.textContent.replace(/[→↗]/g, '').trim()));
    // A link within this page is pressed where it stands, so the page's own script still sees it.
    if (link.hash && link.pathname === location.pathname && link.origin === location.origin) copy.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      from = null;
      menu.close();
      link.click();
    });
    return copy;
  });
  own = links.length ? section('FYNX ' + product, links, 'here') : null;
  const groups = SECTIONS.map(([name, list]) => section(name, list.map(([title, href, about, away]) =>
    make('a', {class: 'place', href, target: away ? '_blank' : null, rel: away ? 'noopener' : null, 'aria-current': href === here ? 'page' : null},
      make('b', null, say(title), ...(away ? [draw(AWAY)] : [])), make('span', null, say(about))))));
  const lines = () => [make('i'), make('i'), make('i')];
  close = make('button', {class: 'burger', type: 'button', 'aria-label': say('Close menu')}, ...lines());
  const mark = make('a', {class: 'mark', href: brand?.href || NEWS + '/fynx', 'aria-label': brand?.getAttribute('aria-label') || 'FYNX'}, 'FYNX', ...(product ? [make('span', null, product)] : []));
  scroll = make('div', {class: 'scroll'}, make('div', {class: 'inner'},
    make('div', {class: 'groups'}, ...(own ? [own] : []), ...groups),
    make('a', {class: 'row plain', href: NEWS + '/pro#plans'}, say('Pricing')),
    make('div', {class: 'end'}, make('a', {class: 'pill', href: NEWS + '/contact'}, say('Contact FYNX')))));
  menu = make('dialog', {class: 'sheet', 'aria-label': say('FYNX menu')},
    make('div', {class: 'bar'}, mark, make('a', {class: 'pill', href: NEWS + '/auth/login'}, say('Sign in')), close), scroll);
  const host = make('div', {id: 'fynx-suite-menu', 'data-no-translate': true});
  host.attachShadow({mode: 'open'}).append(make('style', null, CSS), menu);
  document.body.append(host);

  for (const type of ['touchstart', 'wheel']) scroll.addEventListener(type, stop, {passive: true});
  close.addEventListener('click', () => closing ? show() : hide());
  menu.addEventListener('cancel', event => { event.preventDefault(); hide(); });
  menu.addEventListener('close', () => {
    clearTimeout(closing); closing = 0;
    stop();
    menu.classList.remove('in');
    root.style.removeProperty('overflow');
    button.setAttribute('aria-expanded', 'false');
    from?.focus({preventScroll: true});
  });
  wide.addEventListener('change', fit);
  addEventListener('resize', () => { if (menu.open) place(); });
  // Coming back with the Back button finds the menu closed.
  addEventListener('pageshow', event => { if (event.persisted && menu.open) menu.close(); });
  fit();
}

// Line up with the page's own bar.
function place() {
  const bar = header.getBoundingClientRect(), name = brand?.getBoundingClientRect(), at = button.getBoundingClientRect();
  if (!bar.height || !at.width) return;
  const rtl = getComputedStyle(root).direction === 'rtl';
  menu.style.setProperty('--bar', bar.height + 'px');
  menu.style.setProperty('--start', Math.max(0, rtl ? innerWidth - name.right : name.left) + 'px');
  menu.style.setProperty('--end', Math.max(0, rtl ? at.left : innerWidth - at.right) + 'px');
}

const stop = () => { cancelAnimationFrame(frame); frame = 0; };
function set(target) {
  for (const row of rows) {
    const on = row === target;
    row.setAttribute('aria-expanded', String(on));
    row.closest('.group').classList.toggle('on', on);
  }
}
// On a wide screen every section is open, so its heading is not a button to press.
function fit() { for (const row of rows) row.disabled = wide.matches; if (wide.matches) set(null); }

// Open one section and close the rest. The tapped row stays under the finger, then moves up only as far as needed
// to show what opened. Touching or scrolling hands control straight back.
function toggle(row) {
  stop();
  if (row.getAttribute('aria-expanded') === 'true') return set(null);
  const start = row.getBoundingClientRect().top, view = scroll.getBoundingClientRect();
  const height = row.offsetHeight + row.closest('.group').querySelector('ul').offsetHeight;
  const goal = Math.max(view.top, Math.min(start, view.bottom - height - 16));
  set(row);
  const time = calm.matches ? 0 : MOVE, began = performance.now();
  const step = now => {
    const part = time ? Math.min(1, Math.max(0, now - began) / time) : 1;
    const drift = row.getBoundingClientRect().top - (start + (goal - start) * (1 - (1 - part) ** 3));
    if (Math.abs(drift) > .5) scroll.scrollTop += drift;
    // The panels finish a few frames after this clock, so hold the goal until they have.
    frame = now - began < time + 90 ? requestAnimationFrame(step) : 0;
  };
  frame = requestAnimationFrame(step);
}

function show() {
  if (!menu) build();
  clearTimeout(closing); closing = 0;
  if (!menu.open) {
    from = document.activeElement === document.body ? button : document.activeElement;
    place();
    set(wide.matches ? null : own?.querySelector('.row'));
    menu.showModal();
    scroll.scrollTop = 0;
    root.style.overflow = 'hidden';
    button.setAttribute('aria-expanded', 'true');
    close.focus({preventScroll: true});
  }
  void menu.offsetWidth; // start from the closed look so the change is animated
  menu.classList.add('in');
}
function hide() {
  if (!menu.open || closing) return;
  stop();
  menu.classList.remove('in');
  if (calm.matches) menu.close(); else closing = setTimeout(() => menu.close(), 220);
}

// The line under the product tabs moves as soon as a tab is tapped, before its page arrives.
const tabs = document.querySelector('body[data-suite] > .fynx-family');
const settle = () => tabs.querySelectorAll('[data-going]').forEach(tab => tab.removeAttribute('data-going'));
tabs?.addEventListener('click', event => {
  const tab = event.target.closest('a');
  if (!tab || tab.target || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  settle();
  if (!tab.hasAttribute('aria-current')) tab.setAttribute('data-going', '');
});
if (tabs) addEventListener('pageshow', settle);

button.setAttribute('aria-haspopup', 'dialog');
button.removeAttribute('aria-controls');
// Capture, so the page's own short menu does not open underneath.
document.addEventListener('click', event => {
  if (!event.target.closest?.(BUTTON + ',[data-suite-menu]')) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  show();
}, true);
})();
