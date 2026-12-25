/* FYNX visit counts, only after the visitor agrees. Nothing is sent, and no measurement value is stored, before that.
 * What is sent: fixed words such as "visit", "tools/crypto" or "google". Never an account, address, search or amount.
 * Global Privacy Control and Do Not Track count as "no". The choice can be changed on /cookie-policy.
 *   FynxGrowth.track('upgrade_click', {t: 'plus'})   FynxGrowth.variant('signup-line')   FynxGrowth.choice() */
(function (root) {
  'use strict';
  if (root.FynxGrowth) return;
  // site-theme-init.js loads this file only when counting is switched on (docs/growth/2-conversion-analytics.md).
  const ENDPOINT = 'https://us-central1-fynx-c7a28.cloudfunctions.net/webGrowthEvent';
  // Approved tests only: {'signup-line': ['a', 'b']}. The first value is the current version.
  const TESTS = root.__FYNX_GROWTH_TESTS__ || {};
  const CHOICE = 'fynx.measure.choice', VISIT = 'fynx.measure.visit', DAY = 'fynx.measure.day', SOURCE = 'fynx.measure.source', TEST = 'fynx.measure.test.';
  const doc = root.document, nav = root.navigator || {};
  const local = (key, value) => { try { if (value === undefined) return root.localStorage.getItem(key); if (value === null) root.localStorage.removeItem(key); else root.localStorage.setItem(key, value); } catch (_) {} return null; };
  const session = (key, value) => { try { if (value === undefined) return root.sessionStorage.getItem(key); if (value === null) root.sessionStorage.removeItem(key); else root.sessionStorage.setItem(key, value); } catch (_) {} return null; };
  const refused = () => nav.globalPrivacyControl === true || ['1', 'yes'].includes(nav.doNotTrack) || nav.webdriver === true && root.__FYNX_GROWTH_TEST__ !== true;
  const choice = () => refused() ? 'no' : ['yes', 'no'].includes(local(CHOICE)) ? local(CHOICE) : null;
  const allowed = () => choice() === 'yes';

  function page(pathname) {
    const p = pathname.replace(/^\/(?:es|fr|de|it|pt|tr|ru|ar|fa|hi|zh|ja|ko)(?=\/|$)/, '').replace(/\.html$/, '').replace(/\/$/, '') || '/';
    if (/^\/tools\/[a-z0-9-]+$/.test(p)) return p.slice(1);
    const fixed = {'/': 'home', '/home': 'dashboard', '/pro': 'pro', '/welcome': 'welcome', '/terminal': 'terminal', '/calendar': 'calendar', '/calculator': 'calculator', '/journal': 'journal', '/invite': 'invite', '/auth/signup': 'signup', '/auth/login': 'login'};
    if (fixed[p]) return fixed[p];
    for (const [start, name] of [['/news', 'news'], ['/intelligence', 'intelligence'], ['/learn', 'learn'], ['/markets', 'markets'], ['/finance-map', 'finance-map'], ['/research', 'research'], ['/personal-finance', 'money'], ['/corporate-finance', 'money'], ['/public-finance', 'money'], ['/financial-system', 'money']]) if (p === start || p.startsWith(start + '/')) return name;
    return 'other';
  }
  function sourceOf(referrer, search) {
    const q = new URLSearchParams(search);
    if (q.has('invite')) return 'invite';
    const named = {newsletter: 'email', email: 'email', app: 'app', ios: 'app'}[(q.get('utm_source') || '').toLowerCase()]; if (named) return named;
    let host = ''; try { host = new URL(referrer).hostname.toLowerCase(); } catch (_) { return 'direct'; }
    if (/(^|\.)(fynxnews\.com|fynxfinanceworld\.com)$/.test(host)) return 'direct';
    for (const [name, pattern] of [['ai', /(^|\.)(chatgpt\.com|openai\.com|perplexity\.ai|claude\.ai|gemini\.google\.com|copilot\.microsoft\.com)$/], ['google', /(^|\.)google\.[a-z.]{2,6}$/], ['bing', /(^|\.)bing\.com$/], ['search', /(^|\.)(duckduckgo\.com|search\.yahoo\.com|yandex\.[a-z]+|baidu\.com|ecosia\.org|search\.brave\.com)$/], ['x', /(^|\.)(x\.com|twitter\.com|t\.co)$/], ['facebook', /(^|\.)(facebook\.com|fb\.com)$/], ['instagram', /(^|\.)instagram\.com$/], ['reddit', /(^|\.)reddit\.com$/], ['linkedin', /(^|\.)(linkedin\.com|lnkd\.in)$/], ['youtube', /(^|\.)(youtube\.com|youtu\.be)$/], ['tiktok', /(^|\.)tiktok\.com$/]]) if (pattern.test(host)) return name;
    return 'referral';
  }
  const device = () => { const w = Math.min(root.screen?.width || root.innerWidth, root.screen?.height || root.innerHeight), touch = root.matchMedia?.('(pointer:coarse)').matches; return !touch ? 'computer' : w < 600 ? 'phone' : 'tablet'; };

  let queue = [], timer = null;
  function flush() {
    clearTimeout(timer); timer = null; if (!queue.length || !allowed()) { queue = []; return; }
    const events = queue.splice(0, 20);
    try { root.fetch(ENDPOINT, {method: 'POST', headers: {'Content-Type': 'application/json'}, credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true, body: JSON.stringify({v: 1, source: session(SOURCE) || 'direct', device: device(), events})}).catch(() => {}); } catch (_) {}
    if (queue.length) flush();
  }
  function track(name, extra) {
    if (!allowed()) return false;
    const item = {e: name, p: page(root.location.pathname)};
    for (const key of ['t', 'k', 'x']) if (extra?.[key] !== undefined) item[key] = extra[key];
    queue.push(item);
    for (const id of Object.keys(TESTS)) { const seen = local(TEST + id); if (seen && ['visit', 'signup_open', 'signup_done', 'upgrade_click', 'checkout_start'].includes(name)) queue.push({...item, x: [id, seen]}); }
    if (!timer) timer = setTimeout(flush, 4000);
    return true;
  }
  // Without a yes, everyone sees the current version and nothing is remembered.
  function variant(id) {
    const values = TESTS[id]; if (!Array.isArray(values) || !values.length) return null;
    if (!allowed()) return values[0];
    let value = local(TEST + id); if (!values.includes(value)) { value = values[Math.floor(Math.random() * values.length)]; local(TEST + id, value); }
    return value;
  }
  let started = false;
  function start() {
    // The sign-in window is a frame of the page behind it, which already counted this visit.
    if (started || !allowed() || root.top !== root) return; started = true;
    if (!session(VISIT)) { session(SOURCE, sourceOf(doc.referrer, root.location.search)); session(VISIT, '1'); track('visit'); }
    const today = new Date().toISOString().slice(0, 10); if (local(DAY) !== today) { local(DAY, today); track('day'); }
    track('page'); const here = page(root.location.pathname);
    if (here === 'pro') { track('pro_view'); const outcome = new URLSearchParams(root.location.search).get('checkout'); if (outcome === 'cancelled') track('checkout_cancel'); if (outcome === 'complete') track('checkout_return'); }
    // Links on FYNX pages count their own click; this is for people who arrive at sign-up from elsewhere.
    if (here === 'signup' && !/^https:\/\/(?:fynxnews\.com|www\.fynxfinanceworld\.com)\//.test(doc.referrer)) track('signup_open');
    // A person who stays and does something, counted once per visit.
    if (session(VISIT) !== '2') {
      const since = Date.now(), done = () => { if (Date.now() - since < 10000 || session(VISIT) === '2') return; session(VISIT, '2'); track('engaged'); ['pointerdown', 'keydown', 'scroll'].forEach(n => root.removeEventListener(n, done)); };
      ['pointerdown', 'keydown', 'scroll'].forEach(n => root.addEventListener(n, done, {passive: true}));
    }
  }
  function choose(value) {
    if (value === 'yes' && !refused()) { local(CHOICE, 'yes'); start(); }
    else {
      queue = []; started = false; local(CHOICE, 'no'); [VISIT, SOURCE].forEach(k => session(k, null)); local(DAY, null);
      try { Object.keys(root.localStorage).filter(k => k.startsWith(TEST)).forEach(k => local(k, null)); } catch (_) {}
    }
    doc.getElementById('fx-measure')?.remove(); root.dispatchEvent(new root.CustomEvent('fynx:measure', {detail: choice()}));
  }
  function ask() {
    // Sign-in, checkout return, app and embedded pages are never interrupted.
    const quiet = /^\/(?:auth|welcome|app-return|open-app|owner)(?:[/.]|$)/.test(root.location.pathname) || root.top !== root || /[?&](?:embed|checkout)=/.test(root.location.search);
    if (quiet || choice() || doc.getElementById('fx-measure')) return;
    const bar = doc.createElement('section'); bar.id = 'fx-measure'; bar.setAttribute('aria-label', 'Visit counts');
    const style = doc.createElement('style'); style.textContent = '#fx-measure{position:fixed;z-index:4000;inset:auto 0 0 0;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:10px 20px;padding:12px max(16px,env(safe-area-inset-right)) calc(12px + env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));background:#0c100e;color:#f2f5f3;font:400 14px/1.5 Inter,system-ui,sans-serif;border-top:1px solid #38423d}#fx-measure p{margin:0;max-width:64ch}#fx-measure a{color:inherit;text-underline-offset:3px}#fx-measure div{display:flex;gap:10px}#fx-measure button{min-height:44px;padding:0 18px;border:1px solid #f2f5f3;border-radius:5px;background:none;color:#f2f5f3;font:600 14px Inter,system-ui,sans-serif;cursor:pointer}#fx-measure button:focus-visible,#fx-measure a:focus-visible{outline:2px solid #fff;outline-offset:3px}';
    const text = doc.createElement('p'); text.append('May we count your visit? It shows us which tools help. We never record your account, searches or amounts. '); const more = doc.createElement('a'); more.href = '/cookie-policy#visit-counts'; more.textContent = 'What we count'; text.append(more);
    const row = doc.createElement('div'); for (const [label, value] of [['No', 'no'], ['Yes', 'yes']]) { const b = doc.createElement('button'); b.type = 'button'; b.textContent = label; b.addEventListener('click', () => choose(value)); row.append(b); }
    bar.append(style, text, row); doc.body.append(bar);
  }
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) flush(); }); root.addEventListener('pagehide', flush);
  doc.addEventListener('click', event => {
    const link = event.target.closest?.('a[href]'); if (!link || !allowed()) return;
    let url; try { url = new URL(link.getAttribute('href'), root.location.href); } catch (_) { return; }
    if (url.origin !== root.location.origin) return;
    if (/^\/auth\/signup(?:\.html)?$/.test(url.pathname)) track('signup_open');
    else if (/^\/pro(?:\.html)?$/.test(url.pathname) && page(root.location.pathname) !== 'pro') { const t = url.searchParams.get('plan'); track('upgrade_click', ['starter', 'plus', 'pro'].includes(t) ? {t} : undefined); }
  }, true);
  root.FynxGrowth = {track, variant, choice, choose, flush, _page: page, _source: sourceOf};
  start(); setTimeout(ask, 6000);
})(window);
