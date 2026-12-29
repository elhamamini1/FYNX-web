/* FYNX sign-in window: any "Sign in" / "Create account" link on the site opens a centered window
   over the current page (the same card as /auth/login). After signing in, the reader stays on
   the page they were reading. Modifier-clicks and no-JS still go to the full sign-in page. */
(function () {
  'use strict';
  if (window.FynxAuth || /^\/auth\//.test(location.pathname)) return;
  let overlay, frame, lastFocus;
  // Preserve the page's existing inert states while the sign-in dialog is open.
  // aria-modal alone does not prevent keyboard focus from reaching page controls.
  const outsideInert = new Map();
  function lockPage() {
    for (const element of document.body.children) {
      if (element === overlay) continue;
      outsideInert.set(element, element.hasAttribute('inert'));
      element.setAttribute('inert', '');
    }
  }
  function unlockPage() {
    for (const [element, wasInert] of outsideInert) {
      if (!wasInert) element.removeAttribute('inert');
    }
    outsideInert.clear();
  }
  // Google and Apple open from this page, not from inside the sign-in frame: Safari restricts pop-ups
  // that belong to a frame. The window stays on screen while the reader confirms with the provider.
  let sdkPromise;
  function loadSdk() {
    if (!sdkPromise) sdkPromise = Promise.all([
      import('/auth/firebase.js?v=20261214-terminal-2'),
      import('https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js')
    ]).then(async ([config, api]) => { await config.authPersistenceReady; return {config, api}; })
      .catch(error => { sdkPromise = null; throw Object.assign(new Error('Sign-in could not load.', {cause: error}), {code: 'auth/network-request-failed'}); });
    return sdkPromise;
  }
  // Called by auth/auth-form.js inside the frame. Resolves with the signed-in user; errors keep their Firebase code.
  async function provider(name) {
    const {config, api} = await loadSdk();
    await config.prepareSignIn?.({popup: true});
    const instance = name === 'apple' ? new api.OAuthProvider('apple.com') : new api.GoogleAuthProvider();
    try { return (await api.signInWithPopup(config.auth, instance)).user; }
    catch (error) {
      if (error?.code !== 'auth/multi-factor-auth-required') throw error;
      const {withMfa} = await import('/assets/js/mfa.js?v=20261206-clean-urls-1');
      return (await withMfa(() => Promise.reject(error))).user;
    }
  }
  // The two-step code prompt is a native dialog shown above this window; it manages its own focus and Escape.
  const inPrompt = target => !!target?.closest?.('dialog[open]');
  const PAGES = {login: '/auth/login', signup: '/auth/signup', forgot: '/auth/forgot'};
  function style() {
    if (document.getElementById('fx-signin-style')) return;
    const st = document.createElement('style'); st.id = 'fx-signin-style';
    st.textContent = '.fx-signin{position:fixed;inset:0;z-index:6000;display:grid;place-items:start center;padding:clamp(16px,8vh,90px) 12px 24px;background:rgba(10,14,12,.58);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);overflow:auto;animation:fx-signin-in .18s ease}'
      + '.fx-signin[hidden]{display:none}'
      + '.fx-signin-box{position:relative;width:min(460px,100%);background:#fff;border-radius:16px;box-shadow:0 30px 80px rgba(0,0,0,.35);overflow:hidden}'
      + '.fx-signin-box iframe{display:block;width:100%;height:620px;border:0;transition:height .15s}'
      + '.fx-signin-close{position:absolute;top:10px;right:10px;z-index:2;width:38px;height:38px;border:0;border-radius:50%;background:transparent;color:#0f1512;font:400 26px/1 Arial,sans-serif;cursor:pointer}'
      + '.fx-signin-close:hover{background:#f0f3f1}.fx-signin-close:focus-visible{outline:2px solid #1f5a3f;outline-offset:2px}'
      + '.fx-signin-wait{position:absolute;inset:0;display:grid;place-items:center;background:#fff;font:600 13px Inter,Arial,sans-serif;color:#5f6b64}'
      + '@keyframes fx-signin-in{from{opacity:0}to{opacity:1}}'
      + 'html.fx-signin-open,html.fx-signin-open body{overflow:hidden!important}';
    document.head.append(st);
  }
  function build() {
    style();
    overlay = document.createElement('div'); overlay.className = 'fx-signin'; overlay.hidden = true;
    overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-modal', 'true'); overlay.setAttribute('aria-label', 'Sign in to FYNX');
    const box = document.createElement('div'); box.className = 'fx-signin-box';
    const close = document.createElement('button'); close.type = 'button'; close.className = 'fx-signin-close'; close.setAttribute('aria-label', 'Close'); close.textContent = '×';
    const wait = document.createElement('div'); wait.className = 'fx-signin-wait'; wait.textContent = 'Loading secure sign-in…';
    frame = document.createElement('iframe'); frame.title = 'FYNX sign in';
    frame.addEventListener('load', () => {
      wait.hidden = true;
      try {
        const inner = frame.contentDocument;
        inner?.querySelector('#email, #name')?.focus();
        // Key events inside an iframe do not bubble to its parent document.
        inner?.addEventListener('keydown', event => {
          if (event.key === 'Escape' && !overlay.hidden) { event.preventDefault(); hide(); }
        });
      } catch (_) { /* A blocked frame still has the visible Close button. */ }
    });
    box.append(close, wait, frame); overlay.append(box); document.body.append(overlay);
    close.addEventListener('click', hide);
    overlay.addEventListener('mousedown', e => { if (e.target === overlay) hide(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && overlay && !overlay.hidden && !inPrompt(e.target)) { e.preventDefault(); hide(); } });
    document.addEventListener('focusin', e => {
      if (overlay && !overlay.hidden && !overlay.contains(e.target) && !inPrompt(e.target)) {
        overlay.querySelector('.fx-signin-close')?.focus();
      }
    }, true);
    addEventListener('message', e => {
      if (overlay.hidden || e.source !== frame.contentWindow || e.origin !== location.origin || !e.data || !e.data.fynxAuth) return;
      if (e.data.fynxAuth === 'size' && Number.isFinite(e.data.height)) frame.style.height = Math.min(Math.max(e.data.height, 360), 1200) + 'px';
      if (e.data.fynxAuth === 'close') hide();
      // Only a sign-in form cached before the provider() hand-off still asks for the full page.
      if (e.data.fynxAuth === 'navigate' && typeof e.data.url === 'string' && /^\/auth\/(login|signup)(?:\.html)?\?/.test(e.data.url)) location.assign(e.data.url);
    });
  }
  // What a visitor typed into a tool survives creating an account or signing in. It stays in this tab only, is used
  // once, expires after an hour, and never includes passwords, codes, files or an address with the values in it.
  const DRAFT = 'fynx.signin.draft', DRAFT_MS = 60 * 60 * 1000;
  const draftable = el => el.id && !el.disabled && !el.readOnly && !/^(?:password|file|hidden|submit|button|reset|image|search|email|tel)$/.test(el.type) && !/password|one-time-code|cc-/.test(el.autocomplete || '') && !el.closest('[data-no-draft]');
  const toolFields = () => [...document.querySelectorAll('main :is(input,select,textarea)')].filter(draftable);
  const original = el => el.tagName === 'SELECT' ? ([...el.options].find(o => o.defaultSelected) || el.options[0])?.value : /^(?:checkbox|radio)$/.test(el.type) ? el.defaultChecked : el.defaultValue;
  const value = el => /^(?:checkbox|radio)$/.test(el.type) ? el.checked : el.value;
  function keepDraft() {
    try {
      const values = {}; for (const el of toolFields()) if (value(el) !== original(el) && String(value(el)).length <= 5000) values[el.id] = value(el);
      if (Object.keys(values).length) sessionStorage.setItem(DRAFT, JSON.stringify({path: location.pathname, at: Date.now(), values})); else sessionStorage.removeItem(DRAFT);
    } catch (_) {}
  }
  function returnDraft() {
    let draft; try { draft = JSON.parse(sessionStorage.getItem(DRAFT)); } catch (_) { return; }
    if (!draft || draft.path !== location.pathname) return;
    try { sessionStorage.removeItem(DRAFT); } catch (_) {}
    if (!(Date.now() - draft.at < DRAFT_MS) || !draft.values) return;
    const changed = toolFields().filter(el => Object.hasOwn(draft.values, el.id) && value(el) === original(el) && typeof draft.values[el.id] === typeof value(el));
    for (const el of changed) { if (typeof draft.values[el.id] === 'boolean') el.checked = draft.values[el.id]; else el.value = draft.values[el.id]; }
    if (!changed.length) return;
    for (const el of changed) for (const type of ['input', 'change']) el.dispatchEvent(new Event(type, {bubbles: true}));
    // Tools with a Calculate button name it for shared links; use it so the results match the entries again.
    const run = document.getElementById(document.querySelector('[data-scenario-run]')?.getAttribute('data-scenario-run') || ''); run?.click();
    const note = document.createElement('p'); note.className = 'fx-draft-note'; note.setAttribute('role', 'status'); note.style.cssText = 'margin:0 0 14px;font:600 14px/1.5 Inter,system-ui,sans-serif';
    note.textContent = 'Your entries are back.' + (run ? '' : ' Calculate again to refresh the results.'); (changed[0].closest('form,section,.panel,.card') || changed[0].parentElement).prepend(note);
  }
  if (document.readyState === 'complete') setTimeout(returnDraft, 0); else addEventListener('load', () => setTimeout(returnDraft, 0), {once: true});
  function open(mode, returnTo) {
    if (!overlay) build();
    if (mode !== 'forgot') keepDraft();
    // Ready before the first tap, so the provider window opens while the tap still counts.
    loadSdk().catch(() => {});
    const page = PAGES[mode] || PAGES.login;
    const url = new URL(page, location.origin); url.searchParams.set('embed', '1');
    url.searchParams.set('returnTo', returnTo || (location.pathname + location.search + location.hash));
    const wasHidden = overlay.hidden;
    if (wasHidden) lastFocus = document.activeElement;
    overlay.querySelector('.fx-signin-wait').hidden = false;
    frame.src = url.pathname + url.search;
    overlay.hidden = false; document.documentElement.classList.add('fx-signin-open');
    if (wasHidden) lockPage();
    overlay.querySelector('.fx-signin-close').focus();
  }
  function hide() {
    if (!overlay || overlay.hidden) return;
    overlay.hidden = true; document.documentElement.classList.remove('fx-signin-open');
    unlockPage();
    frame.src = 'about:blank'; lastFocus?.focus?.();
  }
  window.FynxAuth = {open, close: hide, provider};
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest('a[href]'); if (!a || a.target === '_blank') return;
    let url; try { url = new URL(a.getAttribute('href'), location.href); } catch (_) { return; }
    if (url.origin !== location.origin) return;
    const m = url.pathname.match(/\/auth\/(login|signup|forgot)(?:\.html)?$/); if (!m) return;
    if (window.FynxIdentity?.uid && m[1] !== 'forgot') return;
    e.preventDefault();
    open(m[1], url.searchParams.get('returnTo') || undefined);
  }, true);
})();
