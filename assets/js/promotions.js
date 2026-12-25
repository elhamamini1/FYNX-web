/* One FYNX product suggestion near the end of a page, chosen by what the reader is doing there.
 * Never a pop-up, never on a first page, never for people who already have the plan, and never twice a day. It shows
 * a real product picture, the plan it needs and its price. Memory stays in this browser. To retire a suggestion,
 * delete its line. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else { root.FynxPromotions = api; api.start(root); }
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  const KEY = 'fynx.promotions.v1', DAY = 86400000, RANK = {guest: 0, free: 0, starter: 1, plus: 2, pro: 3};
  // id, pages, plan, title, text, link words, address, picture
  const LIST = [
    {id: 'journal-patterns', on: /^\/(?:journal|trader-journal|trading-psychology|tools\/trading-journal)$/, plan: 'starter', title: 'See what your trades have in common', text: 'Journal intelligence works out expectancy, profit factor and drawdown from the trades you record.', cta: 'See an example', href: '/tools/journal-analytics', image: 'tools-journal-analytics'},
    {id: 'risk-scenarios', on: /^\/(?:risk-management|tools\/(?:position-size|risk-reward|atr-stop|stock|margin|liquidation-guard|breakeven))$/, plan: 'starter', title: 'Compare four position sizes before you choose', text: 'Scenario comparison puts four risk budgets side by side and keeps the one you save.', cta: 'See an example', href: '/tools/scenario-comparison', image: 'tools-scenario-comparison'},
    {id: 'portfolio-shock', on: /^\/(?:tools\/(?:portfolio-tracker|correlation|performance-analytics|fund-comparison)|personal-finance\/investment-allocation)$/, plan: 'plus', title: 'Test your portfolio against a market drop', text: 'The stress test shows exposure, leverage and account impact when every position moves at once.', cta: 'See an example', href: '/tools/portfolio-stress-test', image: 'tools-portfolio-stress-test'},
    {id: 'terminal-backtest', on: /^\/(?:tools\/strategy-backtester|quant-analyst|market-memory)$/, plan: 'pro', title: 'Test a full strategy with trading costs', text: 'The Terminal backtester runs your entry and exit rules on years of daily prices. Past results do not predict returns.', cta: 'Open the preview', href: '/terminal#btest', image: 'terminal-btest'},
    {id: 'terminal-value', on: /^\/(?:tools\/(?:company-financials|company-screener|research-score|financial-research-assistant)|markets\/(?:filings|rankings|compare))$/, plan: 'pro', title: 'Put a value on the company', text: 'The valuation workbench tests your growth and margin assumptions against the company’s filings.', cta: 'Open the preview', href: '/terminal#value', image: 'terminal-value'},
    {id: 'terminal-options', on: /^\/tools\/(?:options|option-pricing)$/, plan: 'pro', title: 'Compare option prices across models', text: 'The options lab prices one contract with several models and shows the volatility surface.', cta: 'Open the preview', href: '/terminal#optlab', image: 'terminal-optlab'},
    {id: 'drawdown-paths', on: /^\/tools\/(?:pip|crypto|forex|fibonacci|pivot)$/, plan: 'pro', title: 'See how deep a losing streak could go', text: 'The drawdown simulator runs 500 paths from your win rate, payoff and risk per trade.', cta: 'See an example', href: '/tools/drawdown-simulator', image: 'tools-drawdown-simulator'}
  ];
  const NAMES = {starter: 'Essential', plus: 'Plus', pro: 'Professional'};
  const clean = v => v && typeof v === 'object' && !Array.isArray(v) ? {pages: Number(v.pages) || 0, last: Number(v.last) || 0, seen: v.seen && typeof v.seen === 'object' ? v.seen : {}} : {pages: 0, last: 0, seen: {}};
  // Pure decision: which suggestion, if any, may show now.
  function choose(path, tier, memory, now = Date.now()) {
    const m = clean(memory), p = LIST.find(x => x.on.test(path)); if (!p || !Object.hasOwn(RANK, tier) || RANK[tier] >= RANK[p.plan]) return null;
    if (m.pages < 2 || now - m.last < DAY) return null;
    const s = m.seen[p.id] || {}; if (s.closed && now - s.closed < 60 * DAY || s.clicked && now - s.clicked < 21 * DAY || (s.shown || 0) >= 4 && now - (s.at || 0) < 60 * DAY) return null;
    return p;
  }
  function start(root) {
    // Remembering pages to choose a suggestion is optional storage: only after a yes to personalization (consent.js).
    if (!root.FynxConsent?.allows('personalization')) return;
    const doc = root.document, path = root.location.pathname.replace(/\.html$/, '').replace(/(.)\/$/, '$1');
    let memory = clean(null); const read = () => { try { return clean(JSON.parse(root.localStorage.getItem(KEY))); } catch (_) { return null; } }, write = m => { try { root.localStorage.setItem(KEY, JSON.stringify(m)); } catch (_) {} };
    const saved = read(); if (!saved || root.top !== root || !/^en\b/i.test(doc.documentElement.lang || 'en')) return;
    memory = saved; memory.pages = Math.min(memory.pages + 1, 99); write(memory);
    const update = (id, patch) => { memory = read() || memory; memory.seen[id] = {...memory.seen[id], ...patch}; write(memory); };
    if (!LIST.some(x => x.on.test(path))) return;
    async function tier() {
      let hint = false; try { hint = !!root.localStorage.getItem('fynx_auth_email') || !!root.localStorage.getItem('fynx.saved-settings.owner'); } catch (_) {}
      if (!hint) return 'guest';
      // Someone who may be a member is asked nothing until the membership service has answered.
      if (!root.FYNXPlan) await new Promise(done => { const s = doc.createElement('script'); s.src = '/assets/js/fynx-plan.js?v=20261224-catalog-1'; s.onload = done; s.onerror = done; doc.head.append(s); });
      const state = await root.FYNXPlan?.ready?.(); return !state || state.signedIn && !state.verified || state.tester || state.billingIssue ? null : state.tier;
    }
    function show(p) {
      const spot = doc.querySelector('.resource-related, .product-seo-account, .product-seo-content') || null, main = doc.querySelector('main'); if (!main) return;
      const el = (tag, cls, text) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
      const style = el('style'); style.textContent = '.fx-promo{position:relative;box-sizing:border-box;display:grid;grid-template-columns:minmax(0,300px) minmax(0,1fr);gap:8px 28px;align-items:center;max-width:1120px;margin:40px auto;padding:24px 0;border-block:1px solid var(--fynx-line,var(--line,#8a938e));color:var(--fynx-text,var(--text,inherit));font:400 15px/1.55 Inter,system-ui,sans-serif}.fx-promo img{display:block;width:100%;height:auto;aspect-ratio:2;object-fit:cover;border:1px solid var(--fynx-line,var(--line,#8a938e));border-radius:5px}.fx-promo h2{margin:0 44px 6px 0;font:700 19px/1.3 Inter,system-ui,sans-serif;color:inherit;letter-spacing:-.01em;text-transform:none}.fx-promo p{margin:0 0 14px;max-width:60ch;color:inherit}.fx-promo .fx-promo-row{display:flex;flex-wrap:wrap;align-items:center;gap:10px 20px;margin:0;font-size:14px}.fx-promo a{display:inline-flex;align-items:center;min-height:44px;color:inherit;font-weight:600;text-decoration:underline;text-underline-offset:4px}.fx-promo a:first-child{padding:0 18px;border:1px solid currentColor;border-radius:5px;text-decoration:none}.fx-promo button{position:absolute;top:12px;right:0;width:44px;height:44px;padding:0;border:0;background:none;color:inherit;font:400 24px/1 Arial,sans-serif;cursor:pointer}.fx-promo :is(a,button):focus-visible{outline:2px solid currentColor;outline-offset:3px}@media(max-width:640px){.fx-promo{grid-template-columns:minmax(0,1fr);gap:16px}.fx-promo h2{margin-right:0}.fx-promo button{top:26px;right:6px;background:rgba(255,255,255,.92);color:#111;border-radius:50%}}@media print{.fx-promo{display:none}}';
      const box = el('aside', 'fx-promo'), img = el('img'), body = el('div'), row = el('div', 'fx-promo-row'), go = el('a', '', p.cta), plans = el('a', '', `Included in ${NAMES[p.plan]}`), x = el('button', '', '×');
      box.setAttribute('aria-label', 'From FYNX'); img.src = `/assets/img/previews/${p.image}.webp`; img.alt = ''; img.width = 800; img.height = 400; img.loading = 'lazy'; img.addEventListener('error', () => img.remove());
      go.href = p.href; plans.href = `/pro?plan=${p.plan}#plans`; x.type = 'button'; x.setAttribute('aria-label', 'Hide this suggestion');
      const track = name => root.FynxGrowth?.track(name, {k: p.id});
      row.append(go, plans); body.append(el('h2', '', p.title), el('p', '', p.text), row); box.append(style, img, body, x);
      [go, plans].forEach(a => a.addEventListener('click', () => { update(p.id, {clicked: Date.now()}); track('promo_click'); }));
      x.addEventListener('click', () => { update(p.id, {closed: Date.now()}); track('promo_close'); box.remove(); });
      if (spot && main.contains(spot)) spot.before(box); else main.append(box);
      // It counts as shown when half of it has been on screen.
      const seen = () => { memory = read() || memory; const s = memory.seen[p.id] || {}; memory.last = Date.now(); memory.seen[p.id] = {...s, shown: (s.shown || 0) + 1, at: Date.now()}; write(memory); track('promo_view'); };
      if (root.IntersectionObserver) { const o = new root.IntersectionObserver(list => { if (list.some(e => e.isIntersecting)) { o.disconnect(); seen(); } }, {threshold: .5}); o.observe(box); } else seen();
    }
    const run = async () => { if (!choose(path, 'guest', memory)) return; const t = await tier().catch(() => null), p = t && choose(path, t, memory); if (p) show(p); };
    if (doc.readyState === 'complete') run(); else root.addEventListener('load', run, {once: true});
  }
  return {LIST, KEY, NAMES, choose, clean, start};
});
