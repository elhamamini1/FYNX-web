/* Invitations (docs/growth/8-invites.md). Remembers an invitation code for 30 days, connects it to a new confirmed
 * account once, shows "Invite a friend" on the profile, and runs /invite. Loaded only when invitations are switched on. */
const KEY = 'fynx.invite', CODE = /^[a-hjkmnp-z2-9]{10}$/, DAY = 864e5, doc = document;
const store = value => { try { if (value === undefined) return JSON.parse(localStorage.getItem(KEY)); if (value === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, JSON.stringify(value)); } catch { /* Private browsing: the invitation is not remembered. */ } return null; };
export function remember(search = location.search, now = Date.now()) {
  const code = (new URLSearchParams(search).get('invite') || '').toLowerCase(), old = store();
  if (old && !(CODE.test(old.code) && now - old.at < 30 * DAY)) store(null);
  // The first invitation stays, so a later link cannot replace the friend who invited you.
  if (CODE.test(code) && !(old && now - old.at < 30 * DAY)) store({code, at: now}); return store()?.code || null;
}
const services = () => window.FynxInviteServices || Promise.all([import('/auth/firebase.js?v=20261206-clean-urls-1'), import('https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js'), import('https://www.gstatic.com/firebasejs/10.12.5/firebase-functions.js')]).then(([config, auth, fn]) => ({watch: next => auth.onAuthStateChanged(config.auth, next), call: fn.httpsCallable(fn.getFunctions(config.app, 'us-central1'), 'webInvite', {timeout: 20000})}));
export async function connect(user, call) {
  const code = store()?.code; if (!code || !user) return null;
  // Someone who already had an account was not invited to join.
  if (Date.now() - Date.parse(user.metadata?.creationTime) > 7 * DAY) { store(null); return 'existing-account'; }
  if (!user.emailVerified) return null;
  try { const {result} = (await call({action: 'claim', code})).data; if (result !== 'limit') store(null); return result; } catch { return null; }
}
function page(host, {watch, call}) {
  const status = host.querySelector('[role=status]'), box = host.querySelector('[data-invite-box]'), input = box.querySelector('input'), copy = box.querySelector('[data-copy]'), share = box.querySelector('[data-share]'), counts = box.querySelector('[data-counts]'), signIn = host.querySelector('[data-sign-in]'); let turn = 0;
  copy.onclick = async () => { try { await navigator.clipboard.writeText(input.value); status.textContent = 'Link copied.'; } catch { input.focus(); input.select(); status.textContent = 'Copy the selected link.'; } };
  if (navigator.share) { share.hidden = false; share.onclick = () => navigator.share({title: 'FYNX Finance World', text: 'I use FYNX for financial news, market data and free tools.', url: input.value}).catch(() => {}); }
  watch(async user => {
    const mine = ++turn; box.hidden = true; signIn.hidden = true; if (!user) { status.textContent = 'Sign in to get your link.'; signIn.hidden = false; return; }
    if (!user.emailVerified) { status.textContent = 'Confirm your email address, then come back for your link.'; return; } status.textContent = 'Loading your link…';
    try { const d = (await call({action: 'status'})).data; if (mine !== turn) return; if (!CODE.test(d.code)) throw Error('code'); input.value = 'https://fynxnews.com/?invite=' + d.code; counts.textContent = d.joined ? `${d.joined} ${d.joined === 1 ? 'person has' : 'people have'} joined with your link. ${d.confirmed} still ${d.confirmed === 1 ? 'uses' : 'use'} FYNX a week later.` : 'Nobody has joined with your link yet.'; box.hidden = false; status.textContent = ''; }
    catch { if (mine === turn) status.textContent = 'Your link could not be loaded. Reload to try again.'; }
  });
}
async function start() {
  const code = remember(), host = doc.querySelector('[data-invite-page]'); doc.querySelectorAll('[data-invite-link]').forEach(a => { a.hidden = false; });
  // Nothing else loads for a visitor without an invitation.
  if (!host && !code) return; const s = await services(); if (host) page(host, s); if (code) s.watch(user => connect(user, s.call));
}
if (window.FYNX_GROWTH?.invites) start().catch(() => { const s = doc.querySelector('[data-invite-page] [role=status]'); if (s) s.textContent = 'Invitations could not load. Check your connection and reload.'; });
