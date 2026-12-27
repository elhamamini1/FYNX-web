/* FYNX privacy choices: the cookie banner, the settings window and the only switch for optional storage.
 * Optional means "analytics" (growth.js, visit counts) and "personalization" (recent items and suggestions kept in the
 * browser). Both stay off until someone turns them on. Rejecting, closing, ignoring and scrolling all mean off.
 *   FynxConsent.allows('analytics')   FynxConsent.open()   window event "fynx:consent"
 * Any link to #cookie-settings opens the settings window. The page itself is never blocked. docs/privacy-choices.md */
(function (root) {
  'use strict';
  if (root.FynxConsent?.open) return;
  const doc = root.document, nav = root.navigator || {}, KEY = 'fynx.consent.v1', YEAR = 365 * 86400000, OPTIONAL = ['personalization', 'analytics'];
  const HOSTS = ['fynxnews.com', 'www.fynxfinanceworld.com'];
  let framed = false; try { framed = root.top !== root; } catch (_) { framed = true; }
  const get = key => { try { return root.localStorage.getItem(key); } catch (_) { return null; } };
  const put = (key, value) => { try { root.localStorage.setItem(key, value); return true; } catch (_) { return false; } };
  const drop = (store, test) => { try { const s = root[store]; Object.keys(s).filter(test).forEach(k => s.removeItem(k)); } catch (_) {} };

  // Global Privacy Control and Do Not Track are an answer: analytics stays off and nobody is asked.
  const signal = () => nav.globalPrivacyControl === true || ['1', 'yes'].includes(nav.doNotTrack);
  function record() {
    try { const r = JSON.parse(get(KEY)), age = Date.now() - Date.parse(r.at); return r.v === 1 && age > -86400000 && age < YEAR ? r : null; } catch (_) { return null; }
  }
  // site-theme-init.js answers the same question before this file arrives. Keep the two alike (scripts/test-consent.cjs).
  const allows = name => OPTIONAL.includes(name) && record()?.[name] === true && !(name === 'analytics' && signal());

  // An answer to the earlier question about visit counts still counts for visit counts, and for nothing else.
  const earlier = get('fynx.measure.choice');
  if (earlier) { if (!record()) save({analytics: earlier === 'yes'}, 'earlier'); drop('localStorage', k => k === 'fynx.measure.choice'); }

  function save(choice, by) { return put(KEY, JSON.stringify({v: 1, at: new Date().toISOString(), by, personalization: choice.personalization === true, analytics: choice.analytics === true})); }
  // Turning something off also removes what it had stored.
  function clear() {
    if (!allows('analytics')) { drop('localStorage', k => k.startsWith('fynx.measure.')); drop('sessionStorage', k => k.startsWith('fynx.measure.')); }
    if (record() && !allows('personalization')) {
      drop('localStorage', k => ['fynx.promotions.v1', 'fynx.research.seen.v1', 'fynx_video_recent_v1', 'fynx.newsSearch.recent.v1'].includes(k));
      // Signed in, recent pages and stories belong to the account. A choice made in one browser does not delete them there.
      if (!get('fynx_auth_email') && !get('fynx.saved-settings.owner')) {
        drop('localStorage', k => k === 'fynx.recent-resources.v1');
        try { const news = JSON.parse(get('fynx_your_news_v1')); if (news?.history?.length) put('fynx_your_news_v1', JSON.stringify({...news, history: []})); } catch (_) {}
      }
    }
  }
  function apply() {
    clear();
    if (allows('analytics') && root.FYNX_GROWTH?.visits !== false && HOSTS.includes(root.location.hostname) && !root.FynxGrowth && !doc.querySelector('script[data-fynx-growth]')) {
      const s = doc.createElement('script'); s.src = '/assets/js/growth.js?v=20261225-consent-1'; s.defer = true; s.dataset.fynxGrowth = '1'; doc.head.append(s);
    }
    root.dispatchEvent(new root.CustomEvent('fynx:consent', {detail: {personalization: allows('personalization'), analytics: allows('analytics')}}));
  }
  function choose(choice, by = 'custom') { save(choice, by); hideBanner(); apply(); refreshSwitches(); }

  const EN = {
    title: 'Your privacy choices', text: 'Optional cookies count visits and remember pages.', policy: 'Cookie Policy',
    accept: 'Accept all cookies', reject: 'Reject optional cookies', settings: 'Cookie settings', manage: 'Manage preferences', close: 'Close and keep optional cookies off',
    intro: 'Choose what FYNX may use in this browser. You can change it any time from the bottom of the page.', always: 'Always on', shut: 'Close',
    essential: 'Essential', essentialText: 'Sign-in, security, checkout, and the settings and work you save. FYNX needs these to run.',
    personalization: 'Personalization', personalizationText: 'Remembers pages, videos, stories and searches you open, to show recent items and suggest a FYNX tool that fits.',
    analytics: 'Analytics', analyticsText: 'Counts visits, pages and steps such as opening sign-up, as daily totals. Never your name, account, searches or amounts.',
    signal: 'Your browser asks sites not to track you, so analytics stays off.', ads: 'FYNX uses no advertising cookies.', save: 'Save choices'
  };
  let text = EN, words = null;
  const language = () => { const tag = (doc.documentElement.lang || 'en').toLowerCase(); return /^zh-(?:hant|tw|hk|mo)/.test(tag) ? 'zh-tw' : tag.split('-')[0]; };
  async function translate() {
    const lang = language(); if (lang === 'en') { text = EN; return; }
    words ||= root.fetch('/assets/consent-text.json?v=20261225-2').then(r => r.ok ? r.json() : {}).catch(() => ({}));
    const found = (await words)[lang]; text = found ? {...EN, ...found} : EN;
  }

  const CSS = `
:host{all:initial;color-scheme:dark}
*{box-sizing:border-box;margin:0}
[hidden]{display:none!important}
.bar,dialog{font:400 14px/1.5 Inter,"Helvetica Neue",Arial,system-ui,sans-serif;color:#f5f5f5;background:#0a0a0a;border:1px solid #3a3a3a;text-align:start;-webkit-text-size-adjust:100%}
.bar{position:fixed;z-index:var(--fynx-consent-layer,4000);left:max(20px,env(safe-area-inset-left));bottom:calc(20px + var(--floor,0px) + env(safe-area-inset-bottom));width:404px;max-width:calc(100vw - 40px);max-height:calc(100vh - 40px);overflow:auto;padding:18px 20px 12px;border-radius:12px;box-shadow:0 16px 48px rgba(0,0,0,.35);animation:in .24s ease-out}
.bar[dir=rtl]{left:auto;right:max(20px,env(safe-area-inset-right))}
@keyframes in{from{opacity:0;transform:translateY(8px)}}
h2{font-size:16px;font-weight:650;line-height:1.3;letter-spacing:-.01em;color:#fff}
.bar h2{padding-inline-end:36px}
.bar p{margin-top:6px;font-size:13px;color:#c9c9c9}
a{color:#fff;text-underline-offset:3px}
button{font:600 13px/1.25 Inter,"Helvetica Neue",Arial,system-ui,sans-serif;cursor:pointer;-webkit-tap-highlight-color:transparent}
button:focus-visible,a:focus-visible,input:focus-visible+.track{outline:2px solid #fff;outline-offset:3px}
.main{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px}
.solid{min-height:44px;padding:6px 10px;border:1px solid #fff;border-radius:7px;background:#fff;color:#0a0a0a}
.solid:hover{background:#dedede;border-color:#dedede}
.line{min-height:44px;padding:6px 10px;border:1px solid #6b6b6b;border-radius:7px;background:none;color:#fff}
.line:hover{border-color:#fff}
.quiet{display:block;min-height:44px;width:100%;margin-top:2px;padding:0;border:0;background:none;color:#e4e4e4;text-decoration:underline;text-underline-offset:4px;text-decoration-color:#7a7a7a}
.quiet:hover{color:#fff;text-decoration-color:#fff}
.x{position:absolute;top:6px;inset-inline-end:6px;display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:8px;background:none;color:#c9c9c9}
.x:hover{color:#fff}.x svg{width:14px;height:14px}
dialog{position:fixed;inset:0;margin:auto;width:520px;max-width:calc(100vw - 32px);max-height:min(720px,calc(100dvh - 32px));padding:0;border-radius:14px;overflow:hidden;box-shadow:0 24px 80px rgba(0,0,0,.5)}
dialog[open]{display:flex;flex-direction:column;animation:in .2s ease-out}
dialog::backdrop{background:rgba(0,0,0,.6)}
.head{position:relative;padding:22px 64px 0 24px}[dir=rtl] .head{padding:22px 24px 0 64px}
.head h2{font-size:20px}.x.big{top:12px;inset-inline-end:12px}
.scroll{overflow:auto;overscroll-behavior:contain;padding:8px 24px 16px}
.scroll>p{font-size:14px;color:#c9c9c9}
.row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 20px;align-items:center;padding:16px 0;border-top:1px solid #2b2b2b}
.scroll>p+.row{margin-top:16px}
.row strong{font-size:15px;font-weight:650;color:#fff}
.row small{grid-column:1/-1;font-size:13px;line-height:1.5;color:#c9c9c9}
.always{font-size:13px;font-weight:600;color:#c9c9c9}
.switch{position:relative;display:inline-grid;place-items:center;width:52px;height:44px;cursor:pointer}
.switch input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
.track{width:46px;height:26px;border:1px solid #8a8a8a;border-radius:99px;background:#1c1c1c;transition:background .15s,border-color .15s;pointer-events:none}
.track::after{content:"";display:block;width:18px;height:18px;margin:3px;border-radius:50%;background:#c9c9c9;transition:transform .15s,background .15s}
input:checked+.track{background:#fff;border-color:#fff}
input:checked+.track::after{background:#0a0a0a;transform:translateX(20px)}
[dir=rtl] input:checked+.track::after{transform:translateX(-20px)}
input:disabled,.switch:has(input:disabled){cursor:not-allowed}input:disabled+.track{opacity:.45}
.note{padding-top:16px;border-top:1px solid #2b2b2b}
.foot{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:16px 24px calc(20px + env(safe-area-inset-bottom));border-top:1px solid #2b2b2b}
.foot .solid{grid-column:1/-1}
@media (max-width:560px){
 .bar{left:12px;right:12px;bottom:calc(12px + var(--floor,0px) + env(safe-area-inset-bottom));width:auto;max-width:none;padding:14px 16px 6px}
 .bar[dir=rtl]{left:12px;right:12px}
 .bar h2{font-size:15px}.main{gap:8px;margin-top:12px}.main button{padding:6px;font-size:13px}
 dialog{inset:auto 0 0;margin:0;width:100%;max-width:none;max-height:88dvh;border-width:1px 0 0;border-radius:16px 16px 0 0}
 .head{padding-inline-start:20px}.scroll{padding-inline:20px}.foot{padding-inline:20px}
}
/* On a computer the notice is one bar across the bottom: the words on one side, the choices on the other. */
@media (min-width:900px) and (min-height:481px){
 .bar,.bar[dir=rtl]{left:0;right:0;bottom:var(--floor,0px);width:auto;max-width:none;border-width:1px 0 0;border-radius:0;box-shadow:0 -10px 30px rgba(0,0,0,.18);display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:2px 14px;padding:20px 76px 20px max(28px,calc((100vw - 1290px)/2))}
 .bar[dir=rtl]{padding:20px max(28px,calc((100vw - 1290px)/2)) 20px 76px}
 .bar h2{grid-column:1;padding:0}.bar p{grid-column:1;max-width:74ch;font-size:14px}
 .main{grid-column:3;grid-row:1/3;margin:0;grid-template-columns:auto auto}.main button{padding:6px 20px;white-space:nowrap}
 .quiet{grid-column:2;grid-row:1/3;width:auto;margin:0 0 0 24px;padding:6px 18px;border:1px solid #6b6b6b;border-radius:7px;text-decoration:none;white-space:nowrap}.quiet:hover{border-color:#fff}
 .bar .x{top:50%;inset-inline-end:18px;transform:translateY(-50%)}
}
@media (max-height:480px) and (min-width:561px){.bar{width:min(660px,calc(100vw - 190px));max-width:none;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 20px;padding:12px 52px 12px 18px}.bar[dir=rtl]{padding:12px 18px 12px 52px}.main{grid-column:2;grid-row:1/3;margin:0;align-self:center;grid-template-columns:1fr}.quiet{grid-column:1;text-align:start;min-height:36px}.bar h2{display:none}.bar p{margin:0}.bar .quiet{min-height:44px}.bar .solid{padding-inline:8px}}
@media (max-width:560px) {
 .bar,.bar[dir=rtl]{left:env(safe-area-inset-left,0px);right:env(safe-area-inset-right,0px);bottom:var(--floor,0px);padding:10px 12px calc(6px + env(safe-area-inset-bottom,0px));border-radius:12px 12px 0 0;max-height:calc(65dvh - var(--floor,0px));overflow-wrap:anywhere}
 .bar h2{font-size:.94rem}.bar p{margin-top:4px;font-size:.8125rem;line-height:1.35;padding-inline-end:20px}
 .bar .main{margin-top:7px;gap:6px}
 .bar .main button{padding:4px}
 .bar .main button,.bar .quiet{font-size:.8125rem}
 .bar .quiet{margin-top:4px;border:1px solid #888;border-radius:7px;text-decoration:none}
 .bar .x{top:0}
}
@media (prefers-reduced-motion:reduce){.bar,dialog[open]{animation:none}.track,.track::after{transition:none}}
@media (forced-colors:active){.track::after{background:ButtonText}input:checked+.track::after{background:Highlight}}
@media print{.bar{display:none}}`;

  let shell = null, bar = null, box = null, spacer = null, watcher = null;
  const el = (tag, cls, label) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (label) n.textContent = label; return n; };
  const button = (cls, label, act) => { const b = el('button', cls, label); b.type = 'button'; b.addEventListener('click', act); return b; };
  function cross(cls, label, act) { const b = button(cls, '', act); b.setAttribute('aria-label', label); b.innerHTML = '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M1 1l12 12M13 1L1 13"/></svg>'; return b; }
  function policy() { const a = el('a', '', text.policy); a.href = '/cookie-policy'; return a; }
  // A shadow root, so no page's own button, link or dialog styles can change how the choices look.
  function mount() {
    if (shell) return; const host = el('div'); host.id = 'fynx-consent'; host.className = 'notranslate'; host.setAttribute('translate', 'no'); host.setAttribute('data-no-translate', '');
    shell = host.attachShadow({mode: 'open'}); const style = el('style'); style.textContent = CSS; shell.append(style); doc.body.append(host);
  }
  const direction = node => { node.dir = text === EN ? 'ltr' : ['ar', 'fa'].includes(language()) ? 'rtl' : 'ltr'; node.lang = text === EN ? 'en' : language(); };

  // Bars that already sit at the bottom of the screen (players, the Terminal's status line) stay usable underneath.
  function floor() {
    const h = root.innerHeight, w = root.innerWidth; let top = h;
    if (!doc.elementsFromPoint) return 0;
    for (const x of [24, w / 2, w - 24]) for (let n of doc.elementsFromPoint(x, h - 3)) {
      if (n.id === 'fynx-consent' || n.closest('.fa-root,.fynx-lang-float,.fynx-lang-detected')) continue;
      for (; n && n !== doc.body && n !== doc.documentElement; n = n.parentElement) if (/fixed|sticky/.test(root.getComputedStyle(n).position)) { const r = n.getBoundingClientRect(); if (r.width > w * .5 && r.height < 130 && r.top > h - 140) top = Math.min(top, r.top); }
    }
    return Math.max(0, Math.round(h - top));
  }
  let bottomBar = 0, savedPadding = '';
  function clearFocus(event) {
    const target=event.target;
    if(!bar || target.id==='fynx-consent' || target.closest?.('dialog') || !target.getBoundingClientRect)return;
    const rect=target.getBoundingClientRect(), notice=bar.getBoundingClientRect();
    if(rect.right>notice.left && rect.left<notice.right && rect.bottom>notice.top-8 && rect.top<notice.bottom)
      target.scrollIntoView?.({block:'center',behavior:'instant'});
  }
  function place() {
    if (!bar) return; bar.style.setProperty('--floor', '0px'); bottomBar = floor(); bar.style.setProperty('--floor', bottomBar + 'px');
    const r = bar.getBoundingClientRect(), wide = r.width > root.innerWidth * .6, room = Math.round(root.innerHeight - r.top + 12);
    // Room to scroll the last lines and buttons of the page clear of the banner, and to keep keyboard focus in view.
    if (spacer) spacer.style.height = room + 'px';
    doc.documentElement.style.setProperty('--fynx-consent-room', (wide || root.innerWidth < 1200 ? room : 0) + 'px');
    doc.documentElement.style.scrollPaddingBottom = room + 'px';
    root.dispatchEvent(new root.CustomEvent('fynx:consent-banner'));
  }
  function hideBanner() {
    if (!bar) return; watcher?.disconnect(); watcher = null; bar.remove(); bar = null; spacer?.remove(); spacer = null; root.removeEventListener('resize', place);
    doc.documentElement.style.removeProperty('--fynx-consent-room'); doc.removeEventListener('focusin',clearFocus); doc.documentElement.style.scrollPaddingBottom = savedPadding; root.dispatchEvent(new root.CustomEvent('fynx:consent-banner'));
  }
  // Signing in, setting up, returning from checkout, app pages, embedded pages and the policy itself are never interrupted.
  const quiet = () => framed || !HOSTS.includes(root.location.hostname) || /^\/(?:auth|welcome|app-return|open-app|owner[a-z-]*|cookie-policy|privacy)(?:[/.]|$)/.test(root.location.pathname) || /[?&](?:embed|checkout)=/.test(root.location.search);
  const storable = () => { const ok = put('fynx.consent.check', '1'); drop('localStorage', k => k === 'fynx.consent.check'); return ok; };
  const needed = () => !record() && !signal() && !quiet();
  async function banner() {
    // A browser that cannot keep an answer would be asked on every page, so it is not asked. Optional storage stays off.
    if (bar || !needed() || !storable()) return;
    // One question at a time: wait for an open window or sign-in prompt to close.
    if (doc.querySelector('dialog[open],.fx-gg,.fx-signin')) { setTimeout(banner, 2000); return; }
    await translate(); if (bar || !needed()) return; mount();
    bar = el('section', 'bar'); bar.setAttribute('role', 'region'); bar.setAttribute('aria-labelledby', 'fxc-title'); direction(bar);
    const h = el('h2', '', text.title); h.id = 'fxc-title'; const p = el('p', '', text.text + ' '); p.append(policy());
    const main = el('div', 'main'); main.append(button('solid', text.reject, () => choose({}, 'reject')), button('solid', text.accept, () => choose({personalization: true, analytics: true}, 'accept')));
    bar.append(h, p, main, button('quiet', text.manage, () => open()), cross('x', text.close, () => choose({}, 'closed'))); shell.append(bar);
    spacer = el('div'); spacer.id = 'fynx-consent-room'; spacer.setAttribute('aria-hidden', 'true'); spacer.style.cssText = 'order:1000;flex:none;height:0'; doc.body.append(spacer);
    savedPadding=doc.documentElement.style.scrollPaddingBottom;
    doc.addEventListener('focusin',clearFocus);
    place(); root.addEventListener('resize', place, {passive: true}); setTimeout(place, 1500);
    // Some pages, like the Terminal while it checks a session, keep everything hidden at first.
    if (root.ResizeObserver) { watcher = new root.ResizeObserver(place); watcher.observe(bar); }
  }

  let switches = {};
  function refreshSwitches() { for (const name of OPTIONAL) if (switches[name]) switches[name].checked = allows(name); }
  async function open() {
    if (box?.open) return; await translate(); mount(); box?.remove(); switches = {};
    box = el('dialog'); box.setAttribute('aria-labelledby', 'fxc-settings'); direction(box);
    const head = el('div', 'head'), h = el('h2', '', text.settings); h.id = 'fxc-settings'; head.append(h, cross('x big', text.shut, () => box.close()));
    const body = el('div', 'scroll'), intro = el('p', '', text.intro + ' '); intro.append(policy()); body.append(intro);
    const row = (name, control) => { const r = el('div', 'row'), t = el('strong', '', text[name]), d = el('small', '', name === 'analytics' && signal() ? text.signal : text[name + 'Text']); t.id = 'fxc-' + name; d.id = t.id + '-text'; r.append(t, control, d); body.append(r); };
    row('essential', el('span', 'always', text.always));
    for (const name of OPTIONAL) {
      const label = el('label', 'switch'), input = el('input'); input.type = 'checkbox'; input.setAttribute('role', 'switch'); input.setAttribute('aria-labelledby', 'fxc-' + name); input.setAttribute('aria-describedby', `fxc-${name}-text`);
      input.checked = allows(name); input.disabled = name === 'analytics' && signal(); label.append(input, el('span', 'track')); switches[name] = input; row(name, label);
    }
    body.append(el('p', 'note', text.ads));
    const done = (choice, by) => { choose(choice, by); box.close(); }, foot = el('div', 'foot');
    foot.append(button('line', text.reject, () => done({}, 'reject')), button('line', text.accept, () => done({personalization: true, analytics: true}, 'accept')), button('solid', text.save, () => done({personalization: switches.personalization.checked, analytics: switches.analytics.checked}, 'custom')));
    // Closing the window saves nothing. Someone who has not chosen yet still has the banner.
    box.append(head, body, foot); box.addEventListener('click', e => { if (e.target === box) box.close(); }); shell.append(box); box.showModal();
  }

  root.FynxConsent = {allows, open, choose, decided: () => !!record(), get: () => ({personalization: allows('personalization'), analytics: allows('analytics'), decided: !!record(), signal: signal()})};
  apply();
  if (framed) return;
  doc.addEventListener('click', e => {
    const link = e.target.closest?.('a[href*="#cookie-settings"],[data-cookie-settings]'); if (!link || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault(); open();
  });
  // A choice made in another tab applies here as well.
  root.addEventListener('storage', e => { if (e.key !== KEY && e.key !== null) return; if (record()) hideBanner(); apply(); refreshSwitches(); });
  // Every page footer gets the way back to the choices. The shared footer already lists it (company-products.js).
  function footer() {
    if (doc.querySelector('footer a[href*="#cookie-settings"]')) return;
    const near = [...doc.querySelectorAll('footer a[href*="cookie-policy"],footer a[href$="/privacy"],footer a[href$="/privacy"]')].at(-1), foot = near ? null : [...doc.querySelectorAll('footer')].at(-1); if (!near && !foot) return;
    const a = el('a', near?.className || '', language() === 'en' ? EN.settings : text.settings); a.href = '/cookie-policy#cookie-settings';
    if (near?.parentElement.tagName === 'LI') { const li = el('li'); li.append(a); near.parentElement.after(li); } else if (near) near.after(doc.createTextNode(' '), a); else { const p = el('p'); p.append(a); foot.append(p); }
  }
  const ready = () => { setTimeout(async () => { await translate(); footer(); }, 0); const wait = () => setTimeout(banner, 1200); if (doc.readyState === 'complete') wait(); else root.addEventListener('load', wait, {once: true}); };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', ready, {once: true}); else ready();
})(window);
