/* Quick subscribe: the plan window from the menus, and the plan bar at the bottom of the Products page.
 * Prices, plan names, membership checks and Stripe checkout all come from fynx-plan.js; nothing is repeated here.
 * The bar is never shown to someone who already pays, waits until the cookie question is answered, folds to one line
 * and stays closed for the rest of the visit once closed. */
const PLAN_JS = '/assets/js/fynx-plan.js?v=20261230-clarity-1', CLOSED = 'fynx.quick-plans.closed';
const doc = document, root = doc.documentElement;
const el = (tag, cls, text) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const NOTE = {starter: 'News briefs, Intelligence and 6 Pro tools', plus: 'Terminal Markets and 7 Pro tools', pro: 'Every Terminal desk and backtesting'};

let loading;
function plans() {
  if (window.FYNXPlan) return Promise.resolve(window.FYNXPlan);
  return loading ||= new Promise((done, fail) => {
    const s = el('script'); s.src = PLAN_JS;
    s.onload = () => window.FYNXPlan ? done(window.FYNXPlan) : fail(Error('Plans did not load.'));
    s.onerror = () => { loading = null; fail(Error('Plans did not load.')); };
    doc.head.append(s);
  });
}
// A visitor who has never signed in on this browser needs no account check before seeing a price.
const mayBeMember = () => { try { return !!(localStorage.getItem('fynx_auth_email') || localStorage.getItem('fynx.saved-settings.owner')); } catch { return true; } };
const within = (promise, ms) => Promise.race([promise, new Promise(done => setTimeout(done, ms, null))]);

/** The plan window. Falls back to the plans page when the script cannot load, and for members with nothing to add. */
export async function open() {
  const page = () => { location.href = '/pro#plans'; };
  try {
    const plan = await within(plans(), 6000);
    if (!plan) return page();
    if (mayBeMember()) await within(plan.ready(), 4000);
    if (plan.owner || plan.tier === 'pro') return page();
    plan.paywall({reason: 'plans', title: 'Choose your plan', lead: 'Pick a plan and go to secure checkout. It renews until you cancel.'});
  } catch { page(); }
}

const CSS = `
.fq-bar{position:fixed;z-index:900;left:0;right:0;bottom:0;box-sizing:border-box;padding:0 max(20px,env(safe-area-inset-right)) env(safe-area-inset-bottom) max(20px,env(safe-area-inset-left));background:#111a15;color:#f1f7f3;border-top:1px solid #3e5949;box-shadow:0 -12px 32px rgba(0,0,0,.35);font:14px/1.4 Arial,Helvetica,sans-serif}
.fq-bar *{box-sizing:border-box}.fq-bar [hidden]{display:none!important}
.fq-line,.fq-body{max-width:1240px;margin:auto}
.fq-line{display:flex;align-items:center;gap:12px;min-height:56px}
.fq-line strong{flex:1;min-width:0;font-size:15px;font-weight:700}
.fq-bar button{font:700 14px/1.2 Arial,Helvetica,sans-serif;cursor:pointer}
.fq-toggle{min-height:44px;padding:0 14px;border:1px solid #5d7d6a;border-radius:4px;background:transparent;color:#d8f2e2}
.fq-close{width:44px;height:44px;padding:0;border:0;background:transparent;color:#a9bdb1;font-size:22px!important}
.fq-body{display:grid;grid-template-columns:minmax(0,1fr) 230px;gap:10px 24px;padding:2px 0 16px}
.fq-plans{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:0;padding:0;border:0;min-width:0}
.fq-plans label{position:relative;display:grid;grid-template-columns:20px minmax(0,1fr);gap:2px 10px;padding:12px;border:1px solid #3e5949;border-radius:6px;cursor:pointer}
.fq-plans label:has(:checked){border-color:#b7e9cb;background:#1a2a21}
.fq-plans label:has(:focus-visible),.fq-bar button:focus-visible,.fq-bar a:focus-visible{outline:2px solid #fff;outline-offset:2px}
.fq-plans input{width:18px;height:18px;margin:1px 0 0;accent-color:#b7e9cb}
.fq-plans b{font-size:14px}.fq-plans span,.fq-plans small{grid-column:2}
.fq-plans span{font-size:15px;color:#fff}.fq-plans small{font-size:12px;color:#a9bdb1}
.fq-go{min-height:48px;padding:0 16px;border:0;border-radius:4px;background:#b7e9cb;color:#0b100d}
.fq-go:hover{background:#d0f3de}.fq-go:disabled{opacity:.6;cursor:wait}
.fq-side{display:flex;flex-direction:column;justify-content:center;gap:6px}
.fq-side a{display:flex;align-items:center;justify-content:center;min-height:36px;color:#b7e9cb!important;font-size:13px}
.fq-fine{grid-column:1/-1;margin:0;font-size:12px;color:#a9bdb1}.fq-fine[role=alert]{color:#ffb4ab}
html.fq-on body{padding-bottom:var(--fq-height,56px)!important}
html.fq-on :is(.fa-root:not(.is-open),.fynx-lang-float){bottom:calc(var(--fq-height,56px) + 16px)!important}
@media(max-width:760px){.fq-bar{padding-left:max(16px,env(safe-area-inset-left));padding-right:max(8px,env(safe-area-inset-right))}.fq-line{gap:6px}.fq-line strong{font-size:14px}
.fq-body{display:block;padding:0 8px 14px 0;max-height:calc(100dvh - 160px);overflow:auto}.fq-plans{grid-template-columns:1fr;gap:8px}.fq-plans label{grid-template-columns:20px minmax(0,1fr) auto;padding:11px 12px}
.fq-plans span{grid-column:3;grid-row:1;text-align:right}.fq-plans small{grid-column:2/-1}.fq-side{margin:12px 0 4px}.fq-go{width:100%}}
@media print{.fq-bar{display:none}html.fq-on body{padding-bottom:0!important}}`;

/** The bar. One line on phones until it is opened; plans in view on larger screens. */
export async function bar() {
  if (doc.querySelector('.fq-bar') || window.top !== window) return;
  try { if (sessionStorage.getItem(CLOSED)) return; } catch {}
  const plan = await plans();
  // Someone who may already be a member is not offered a plan until the membership service has answered.
  if (mayBeMember()) {
    const state = await plan.ready();
    if (state.signedIn && !state.verified || state.tester || state.owner || state.billingIssue || !['guest', 'free'].includes(state.tier)) return;
  }
  const {NAMES, PRICES, PERIODS} = plan;
  const box = el('section', 'fq-bar'), line = el('div', 'fq-line'), toggle = el('button', 'fq-toggle'), close = el('button', 'fq-close', '×'), body = el('form', 'fq-body');
  box.setAttribute('aria-label', 'FYNX plans');
  toggle.type = close.type = 'button'; close.setAttribute('aria-label', 'Close plans'); body.id = 'fq-body'; toggle.setAttribute('aria-controls', body.id);
  line.append(el('strong', '', 'Compare yearly costs'), toggle, close);
  const set = el('fieldset', 'fq-plans'); set.setAttribute('aria-label', 'Plan');
  for (const tier of ['starter', 'plus', 'pro']) {
    const label = el('label'), input = el('input'); input.type = 'radio'; input.name = 'fq-plan'; input.value = tier; input.checked = tier === 'plus';
    const cost = plan.yearlyCost?.(tier);
    const charge = `${PRICES[tier]} a ${PERIODS[tier]}`;
    label.append(input, el('b', '', NAMES[tier]), el('span', '', cost ? cost.total + ' over a year' : charge));
    if (cost) label.append(el('small', '', `${cost.count} payments · ${charge} before tax`));
    label.append(el('small', '', NOTE[tier]));
    set.append(label);
  }
  const side = el('div', 'fq-side'), go = el('button', 'fq-go', 'Continue to checkout'), compare = el('a', '', 'Compare every plan'), fine = el('p', 'fq-fine');
  go.type = 'submit'; compare.href = '/pro#plans'; side.append(go, compare);
  const picked = () => set.querySelector(':checked').value;
  const terms = () => { fine.removeAttribute('role'); fine.textContent = `${PRICES[picked()]} in USD, charged every ${PERIODS[picked()]} until you cancel. Cancel renewal in Manage subscription. Card payment through Stripe${plan.tier === 'guest' ? ', after you create or sign in to a free account' : ''}.`; };
  terms(); set.addEventListener('change', terms); body.append(set, side, fine); box.append(line, body);
  body.addEventListener('submit', async event => {
    event.preventDefault(); go.disabled = true; go.textContent = 'Opening checkout…';
    try { await plan.checkout(picked()); }
    catch (error) { fine.setAttribute('role', 'alert'); fine.textContent = error?.message || 'Checkout did not open. Try again.'; go.disabled = false; go.textContent = 'Continue to checkout'; }
  });
  // Returning with the Back button brings the page back as it was left.
  window.addEventListener('pageshow', event => { if (event.persisted) { go.disabled = false; go.textContent = 'Continue to checkout'; } });
  const fold = shut => { body.hidden = shut; toggle.setAttribute('aria-expanded', String(!shut)); toggle.textContent = shut ? 'See plans' : 'Hide plans'; };
  fold(matchMedia('(max-width:760px)').matches || innerHeight < 700);
  toggle.addEventListener('click', () => fold(!body.hidden));
  box.addEventListener('keydown', event => { if (event.key === 'Escape' && !body.hidden) { fold(true); toggle.focus(); } });
  const size = new ResizeObserver(() => root.style.setProperty('--fq-height', box.offsetHeight + 'px'));
  // One question at a time: the cookie banner (assets/js/consent.js) comes first.
  const turn = () => { const asked = !!doc.getElementById('fynx-consent')?.shadowRoot?.querySelector('.bar'); box.hidden = asked; root.classList.toggle('fq-on', !asked); };
  close.addEventListener('click', () => { try { sessionStorage.setItem(CLOSED, '1'); } catch {} size.disconnect(); window.removeEventListener('fynx:consent-banner', turn); root.classList.remove('fq-on'); root.style.removeProperty('--fq-height'); box.remove(); });
  const style = el('style'); style.textContent = CSS + '.fq-bar[hidden]{display:none}'; doc.head.append(style);
  doc.body.append(box); size.observe(box); window.addEventListener('fynx:consent-banner', turn); turn();
}

if (/^(?:\/[a-z]{2}(?:-[A-Z]{2})?)?\/products(?:\.html)?\/?$/.test(location.pathname)) {
  const start = () => setTimeout(() => bar().catch(() => {}), 800);
  if (doc.readyState === 'complete') start(); else window.addEventListener('load', start, {once: true});
}
