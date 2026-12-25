/* My Note: reads the member's portfolio, watchlists and preferences from the shared FYNX account, opens the members' data file
 * and builds the note in the browser. Holdings never leave the account service. */
import {sync, subscribe, connected, save, accountData} from '/assets/js/account-sync.js?v=20261210-sync-quota-1';
const doc = document, $ = (s, r = doc) => r.querySelector(s), R = window.FynxResearch, N = window.FynxPersonalNote, KEY = 'fynx.research.prefs.v1';
const el = (tag, text, cls) => { const n = doc.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
const link = (text, href, cls) => { const a = el('a', text, cls); a.href = href; return a; };
let cache = null;
function saved() { const mine = sync.uid && sync.ready ? accountData('preferences')?.researchNote : null; return N.clean(mine || R.store.get(KEY, {})); }
function assets() {
  if (!sync.uid || !sync.ready) return {holdings: [], watchlist: []}; const all = d => (sync.records(d) || []).filter(r => !r.deleted && r.data);
  return {holdings: all('portfolios').filter(r => !r.data.kind || r.data.kind === 'manual').flatMap(r => (r.data.holdings || []).map(h => ({symbol: h.symbol, units: Number(h.units)}))), watchlist: [...new Set(all('newsWatchlists').flatMap(r => r.data.symbols || []))]};
}
async function data(state) {
  if (cache && cache.uid === state?.uid && Date.now() - cache.at < 6e5) return cache.data; const base = R.local ? '/research/data/' : R.LIVE;
  const r = await fetch(`${base}personal.sealed.json?t=${Math.floor(Date.now() / 3e5)}`, {credentials: 'omit', signal: AbortSignal.timeout?.(20000)}); if (!r.ok) throw Error('data'); const box = await r.json();
  const value = JSON.parse(await window.FynxMembership.open('reading', box, state.uid)); if (value?.version !== 1 || !value.assets) throw Error('data'); cache = {uid: state.uid, at: Date.now(), data: value}; return value;
}
/* For the assistant on report pages. */
export async function personal() { await connected; const s = await current(); return s?.access?.reading ? bundle(s) : null; }
async function bundle(s) { const d = await data(s), a = assets(), p = saved(), rows = new Map(); for (const h of a.holdings) { const k = N.symbol(h.symbol, d.assets); if (k) rows.set(k, {symbol: k, units: (rows.get(k)?.units || 0) + (h.units || 0)}); } for (const s2 of p.symbols) { const k = N.symbol(s2, d.assets); if (k && !rows.has(k)) rows.set(k, {symbol: k}); } return {data: d, profile: {holdings: [...rows.values()]}}; }
let last = null; const current = async () => last && !last.checking ? last : await window.FYNXPlan?.ready() ?? null;
window.FYNXPlan?.onChange(s => { last = s; });

const app = $('[data-ir-mynote]');
if (app) {
  const status = $('[data-ir-status]'), host = $('[data-ir-note]'), gate = $('[data-ir-gate]'), form = $('[data-ir-prefs]'), done = $('[data-ir-saved]'), example = $('[data-ir-example]'); let turn = 0;
  const fill = () => { const p = saved(), f = form.elements; f.symbols.value = p.symbols.join(', '); f.region.value = p.region; f.horizon.value = p.horizon; f.usePortfolio.checked = p.usePortfolio; f.useWatchlist.checked = p.useWatchlist; for (const k of ['markets', 'sectors', 'interests']) for (const c of form.querySelectorAll(`[name=${k}]`)) c.checked = p[k].includes(c.value); };
  const collect = () => { const f = form.elements, many = k => [...form.querySelectorAll(`[name=${k}]:checked`)].map(c => c.value); return N.clean({symbols: f.symbols.value.split(/[\s,;]+/).filter(Boolean), region: f.region.value, horizon: f.horizon.value, usePortfolio: f.usePortfolio.checked, useWatchlist: f.useWatchlist.checked, markets: many('markets'), sectors: many('sectors'), interests: many('interests')}); };
  function draw(note, d, index) {
    const out = doc.createDocumentFragment(), head = el('header', null, 'ir-lead'); head.append(el('p', `For ${R.full(note.session)} prices. Market regime: ${(note.regime || 'not available').toLowerCase()}.`, 'ir-kick'), el('h2', note.headline)); out.append(head);
    if (!note.assets.length) out.append(el('p', 'Add symbols below, or save a portfolio or watchlist in your FYNX account.'));
    if (note.unknown.length) out.append(el('p', `No FYNX data for: ${note.unknown.slice(0, 8).join(', ')}. The note covers about 1,400 US stocks, funds, indexes, currencies, commodities and crypto.`, 'ir-alert'));
    for (const s of note.sections) { const box = el('section', null, 'ir-sec'); box.append(el('h2', s.title), R.lines(s.lines.map(l => ({text: l.text, label: l.label, refs: l.sources.map(src => ({src, at: l.at}))})))); const ul = box.querySelector('ul'); ul.className = 'ir-ticks'; out.append(box); }
    const picks = N.recommend(index?.reports || [], {symbols: note.assets.map(a => a.s), sectors: note.prefs.sectors, horizon: note.prefs.horizon}, 4); if (picks.length) { const box = el('section', null, 'ir-sec'), ol = el('ol', null, 'ir-list'); ol.append(...picks.map(x => R.item(x.r, x.why))); box.append(el('h2', 'Research for you'), ol); out.append(box); }
    const act = el('div', null, 'ir-actions'), b = el('button', 'Save as PDF or print'); b.type = 'button'; b.addEventListener('click', () => print()); act.append(b); out.append(act, el('p', `Prepared from data collected ${R.stamp(d.collectedAt)}. General information, not advice.`, 'ir-note')); host.replaceChildren(out);
  }
  async function show() {
    const mine = ++turn, s = last; if (!s || s.checking) return; fill();
    if (!s.signedIn || !s.access?.reading) { host.replaceChildren(); if (example) example.hidden = false; status.textContent = s.signedIn ? 'My Note is part of a paid plan. You can set your preferences now.' : 'Sign in to use your portfolio and watchlists. You can set your preferences now.'; window.FynxMembership?.wall(gate, s, false, s.signedIn && !s.verified && !s.verificationRequired); return; }
    gate.replaceChildren(); if (example) example.hidden = true; status.textContent = 'Opening your note…';
    try { await connected; if (sync.uid && !sync.ready) await Promise.race([sync.refresh(), new Promise(r => setTimeout(r, 9000))]); const [d, index] = await Promise.all([data(s), R.getIndex()]); if (mine !== turn) return; fill(); draw(N.build({prefs: saved(), ...assets(), data: d}), d, index); status.textContent = sync.uid && !sync.ready ? 'Your portfolio could not load, so this note uses the symbols you added.' : ''; }
    catch { if (mine === turn) { host.replaceChildren(); status.textContent = 'Your note could not load. Your preferences are safe. Reload to try again.'; } }
  }
  form.addEventListener('submit', async e => { e.preventDefault(); const p = collect(); R.store.set(KEY, p); done.textContent = 'Saving…'; try { if (sync.uid) { await save('preferences', 'default', {researchNote: p}); done.textContent = 'Saved to your account.'; } else done.textContent = 'Saved in this browser. Sign in to keep it on every device.'; } catch { done.textContent = 'Saved in this browser. Your account could not be reached.'; } show(); });
  window.FYNXPlan?.onChange(s => { last = s; show(); }); window.FYNXPlan?.ready().then(s => { if (!last) { last = s; show(); } }); subscribe(() => { if (last?.access?.reading && sync.ready) show(); }); if (!window.FYNXPlan) status.textContent = 'Membership could not load. Reload to try again.'; fill();

  /* Alerts: the site channel works for everyone. Email and browser alerts need the delivery service and an account. */
  const af = $('[data-ir-follow-form]'), note = $('[data-ir-channel]'), said = $('[data-ir-followed]'); let call = null;
  const paint = v => { for (const c of af.querySelectorAll('[name=products]')) c.checked = v.products.includes(c.value); af.elements.email.checked = !!v.email; af.elements.push.checked = !!v.push; }; paint({products: R.store.get(R.FOLLOW, []), email: false, push: false});
  const off = text => { call = null; af.elements.email.disabled = af.elements.push.disabled = true; note.textContent = text; };
  window.FYNXPlan?.onChange(async s => { if (s.checking) return; if (!s.signedIn) { off('Sign in to get email or browser notifications.'); return; }
    try { const [config, sdk] = await Promise.all([import('/auth/firebase.js?v=20261214-terminal-2'), import('https://www.gstatic.com/firebasejs/10.12.5/firebase-functions.js')]), fn = sdk.httpsCallable(sdk.getFunctions(config.app, 'us-central1'), 'webResearchAlerts', {timeout: 15000}), r = (await fn({action: 'read'})).data; call = fn; paint({products: r.products?.length ? r.products : R.store.get(R.FOLLOW, []), email: r.email, push: r.push}); af.elements.email.disabled = !r.emailReady; af.elements.push.disabled = !r.pushReady; note.textContent = [r.emailReady ? `Email goes to ${r.address}.` : r.address ? 'Turn on email alerts in your notification settings to get research by email.' : 'Confirm your account email to get research by email.', r.pushReady ? '' : 'Turn on browser notifications there too.'].join(' '); }
    catch { off('Email and browser notifications are not available yet. New reports from publications you follow are marked on the research page.'); } });
  af.addEventListener('submit', async e => { e.preventDefault(); const v = {products: [...af.querySelectorAll('[name=products]:checked')].map(c => c.value), email: af.elements.email.checked, push: af.elements.push.checked}; R.store.set(R.FOLLOW, af.elements.site.checked ? v.products : []); if (!call) { said.textContent = 'Saved in this browser.'; return; } said.textContent = 'Saving…'; try { await call({action: 'set', ...v}); said.textContent = 'Saved.'; } catch (error) { said.textContent = error?.message && /email/i.test(error.message) ? error.message : 'Not saved. Try again in a minute.'; } });
}
