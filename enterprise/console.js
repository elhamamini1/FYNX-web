// FYNX Enterprise organization console.
// Every permission shown here is enforced again on the server; the browser only hides controls a role cannot use.
import { watchUser, call, refreshUser, resendVerification, logout } from '/enterprise/console-api.js?v=20261220-enterprise-2';

const ROLE_LABELS = { owner: 'Owner', admin: 'Administrator', billing: 'Billing manager', developer: 'Developer', analyst: 'Analyst', viewer: 'Viewer' };
const AUDIT_LABELS = {
  'org.created': 'Created the organization', 'org.updated': 'Updated organization settings', 'org.transferred': 'Transferred ownership', 'org.deleted': 'Closed the organization',
  'invite.created': 'Sent an invitation', 'invite.revoked': 'Revoked an invitation', 'invite.accepted': 'Joined by invitation', 'invite.declined': 'Declined an invitation',
  'member.role_changed': 'Changed a role', 'member.removed': 'Removed a member', 'member.left': 'Left the organization',
  'quota.allocated': 'Changed an API allocation', 'whitelabel.updated': 'Updated white-label settings', 'contract.updated': 'FYNX updated the agreement'
};
const STATUS_SHORT = { pending: 'Pending', active: 'Active', suspended: 'Suspended' };
const PERMISSION_TEXT = { 'org.view': 'See the organization', 'org.update': 'Edit settings', 'org.delete': 'Close the organization', 'org.transfer': 'Transfer ownership', 'members.view': 'See members', 'members.manage': 'Invite and manage members', 'members.manageAdmins': 'Manage administrators', 'quotas.view': 'See quotas', 'quotas.manage': 'Split API quotas', 'usage.view': 'See API usage', 'contract.view': 'See the agreement', 'audit.view': 'See the audit log', 'whitelabel.view': 'See white label', 'whitelabel.manage': 'Edit white label' };
const DETAIL_LABELS = { from: 'From', to: 'To', role: 'Role', fields: 'Changed', firmType: 'Type', releasedCalls: 'Released calls', status: 'Status', seats: 'Seats', monthlyCalls: 'Monthly calls', rps: 'Per second', whiteLabel: 'White label', customDomain: 'Domain', previousRole: 'Previous role', members: 'Members' };
const STATUS_TEXT = { pending: 'Pending agreement', active: 'Agreement active', suspended: 'Suspended' };
const VIEWS = [
  ['overview', 'Overview', null], ['members', 'Members', 'members.view'], ['quotas', 'API quotas', 'quotas.view'],
  ['audit', 'Audit log', 'audit.view'], ['white-label', 'White label', 'whitelabel.view'], ['settings', 'Settings', 'org.view']
];

const $ = sel => document.querySelector(sel);
const viewEl = $('[data-view]'), sideEl = $('[data-side]'), accountEl = $('[data-account]'), toastEl = $('[data-toast]'), dialogEl = $('[data-dialog]');
const nf = new Intl.NumberFormat('en-US');
const fmt = n => (n === null || n === undefined ? '—' : nf.format(n));
const date = ms => (ms ? new Date(ms).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—');
const dateTime = ms => (ms ? new Date(ms).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

let state = { user: null, boot: null, usage: null, audit: null, admin: null, busy: false };

// ---------- tiny DOM helper (text only; never sets HTML from data) ----------
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}
const can = p => !!state.boot?.me?.permissions?.includes(p);
const roleLabel = r => ROLE_LABELS[r] || r;

function toast(message, error = false) {
  toastEl.textContent = message; toastEl.classList.toggle('error', error); toastEl.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { toastEl.hidden = true; }, error ? 7000 : 4000);
}
function explain(e) {
  const code = String(e?.code || '').replace('functions/', '');
  if (['internal', 'unavailable', 'deadline-exceeded', 'not-found'].includes(code) && /^(internal|not found|INTERNAL|NOT_FOUND)?$/i.test(String(e?.message || '').trim()))
    return 'The organization service is not available right now. Try again in a few minutes.';
  return e?.message || 'Something went wrong. Try again.';
}
async function act(fn, { success, reload = true } = {}) {
  if (state.busy) return;
  state.busy = true; document.body.setAttribute('aria-busy', 'true');
  try { const r = await fn(); if (success) toast(typeof success === 'function' ? success(r) : success); if (reload) await load(false); return r; }
  catch (e) { toast(explain(e), true); return null; }
  finally { state.busy = false; document.body.removeAttribute('aria-busy'); }
}
const kids = list => list.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false);
function setView(...nodes) { viewEl.replaceChildren(...kids(nodes)); viewEl.setAttribute('aria-busy', 'false'); }
function title(text, sub, ...extra) { return h('div', { class: 'app-title' }, h('div', {}, h('h1', { text }), sub ? h('p', { text: sub }) : null), ...extra); }
function field(label, input, hint) { const id = input.id || ('f-' + Math.random().toString(36).slice(2)); input.id = id; return h('div', { class: 'ent-field' }, h('label', { for: id }, label, hint ? h('span', { class: 'hint', text: ' ' + hint }) : null), input); }
function select(options, value, attrs = {}) { const s = h('select', attrs); for (const [v, l] of options) s.append(h('option', { value: v, text: l })); if (value !== undefined) s.value = value; return s; }

// ---------- dialogs ----------
function dialog(build) {
  return new Promise(resolve => {
    const form = h('form', { method: 'dialog' });
    const done = v => { dialogEl.close(); resolve(v); };
    build(form, done);
    dialogEl.replaceChildren(form);
    dialogEl.onclose = () => resolve(null);
    dialogEl.showModal();
    form.querySelector('input,select,button')?.focus();
  });
}
function confirmDialog({ heading, body, confirm = 'Confirm', typed = null }) {
  return dialog((form, done) => {
    const input = typed ? h('input', { type: 'text', autocomplete: 'off' }) : null;
    const ok = h('button', { class: 'ent-btn small', type: 'submit', text: confirm, disabled: !!typed });
    if (input) input.addEventListener('input', () => { ok.disabled = input.value.trim() !== typed; });
    form.append(h('h2', { id: 'dialog-title', text: heading }), h('p', { text: body }), input ? field(`Type “${typed}” to confirm`, input) : null,
      h('div', { class: 'app-row-actions' }, h('button', { class: 'ent-btn ghost small', type: 'button', text: 'Cancel', onclick: () => done(null) }), ok));
    form.addEventListener('submit', e => { e.preventDefault(); done(input ? input.value.trim() : true); });
  });
}
function inviteLink(id) { return location.origin + '/enterprise/console?invite=' + encodeURIComponent(id); }
async function copy(text) { try { await navigator.clipboard.writeText(text); toast('Link copied.'); } catch { toast('Copy failed. Select the link and copy it.', true); } }

// ---------- account header ----------
function renderAccount() {
  const u = state.user;
  if (!u) { accountEl.replaceChildren(h('a', { href: '/auth/login?returnTo=' + encodeURIComponent('/enterprise/console' + location.search), text: 'Sign in' })); return; }
  accountEl.replaceChildren(h('span', { class: 'who', text: u.email }), h('button', { type: 'button', text: 'Sign out', onclick: async () => { await logout(); } }));
}

// ---------- signed-out / verify / unavailable ----------
function renderSignedOut() {
  sideEl.hidden = true;
  const back = encodeURIComponent('/enterprise/console' + location.search);
  setView(h('div', { class: 'app-card access-card' },
    h('p', { class: 'ent-eyebrow', text: 'Organization console' }), h('h1', { text: 'Sign in to FYNX Enterprise', style: 'font-size:34px;margin-bottom:12px' }),
    h('p', { text: 'Use your FYNX account to create an organization or accept an invitation. If you were invited, sign in with the email address the invitation was sent to.' }),
    h('div', { class: 'ent-actions', style: 'margin-top:20px' }, h('a', { class: 'ent-btn', href: '/auth/login?returnTo=' + back, text: 'Sign in' }), h('a', { class: 'ent-btn ghost', href: '/auth/signup?returnTo=' + back, text: 'Create a FYNX account' })),
    h('p', { class: 'app-note' }, 'Verify your email, then create a team or accept your invitation. ', h('a', { href: '/enterprise/', text: 'Explore Enterprise' }), '.')));
}
function renderVerify() {
  sideEl.hidden = true;
  setView(h('div', { class: 'app-card', style: 'max-width:640px' },
    h('h1', { text: 'Verify your email first', style: 'font-size:30px;margin-bottom:12px' }),
    h('p', { text: `Organizations and invitations are tied to verified email addresses. Open the verification link we sent to ${state.user.email}, then continue.` }),
    h('div', { class: 'ent-actions', style: 'margin-top:20px' },
      h('button', { class: 'ent-btn', type: 'button', text: 'I have verified my email', onclick: async () => { if (await refreshUser()) { state.user.emailVerified = true; load(); } else toast('Your email is not verified yet.', true); } }),
      h('button', { class: 'ent-btn ghost', type: 'button', text: 'Send the link again', onclick: () => act(resendVerification, { success: 'Verification email sent.', reload: false }) }))));
}
function renderUnavailable(e) {
  sideEl.hidden = true;
  setView(h('div', { class: 'app-error', role: 'alert' }, h('h2', { text: 'The console could not load' }), h('p', { text: explain(e) }),
    h('div', { class: 'ent-actions', style: 'margin-top:16px' }, h('button', { class: 'ent-btn small', type: 'button', text: 'Try again', onclick: () => load() }), h('a', { class: 'ent-btn ghost small', href: '/enterprise/#contact', text: 'Contact FYNX' }))));
}

// ---------- onboarding (no organization) ----------
function renderOnboarding() {
  const b = state.boot;
  sideEl.hidden = !b.fynxOwner;
  if (b.fynxOwner) renderSide(true);
  const wanted = new URLSearchParams(location.search).get('invite');
  const invites = b.pendingInvites.map(i => h('div', { class: 'app-invite', style: i.id === wanted ? 'outline:3px solid #000;outline-offset:2px' : null },
    h('div', {}, h('strong', { text: `${i.orgName} invited you as ${roleLabel(i.role)}` }), h('p', { text: `${i.invitedBy ? 'From ' + i.invitedBy + ' · ' : ''}Expires ${date(i.expiresAt)}` })),
    h('div', { class: 'app-row-actions' },
      h('button', { class: 'ent-btn ghost small', type: 'button', text: 'Decline', onclick: () => act(() => call('declineInvite', { inviteId: i.id }), { success: 'Invitation declined.' }) }),
      h('button', { class: 'ent-btn small', type: 'button', text: 'Accept and join', onclick: () => act(() => call('acceptInvite', { inviteId: i.id }), { success: `You joined ${i.orgName}.` }) }))));
  const missing = wanted && !b.pendingInvites.some(i => i.id === wanted)
    ? h('div', { class: 'app-error', role: 'alert', style: 'margin-bottom:16px' }, h('h2', { text: 'This invitation is not available' }), h('p', { text: `It may have expired, been revoked, or been sent to a different address than ${b.email}. Ask the person who invited you for a new link.` }))
    : null;

  const name = h('input', { type: 'text', maxlength: 80, required: true, autocomplete: 'organization' });
  const type = select([['', 'Choose one'], ...Object.entries(b.firmTypes)], '', { required: true });
  const website = h('input', { type: 'url', placeholder: 'https://example.com', maxlength: 200 });
  const domain = b.email.split('@')[1] || '';
  const restrict = h('input', { type: 'checkbox' });
  const form = h('form', { class: 'ent-form', novalidate: true },
    field('Organization name', name), field('Organization type', type), field('Website', website, '(optional)'),
    h('label', { class: 'ent-check', style: 'align-self:end' }, restrict, h('span', { text: `Only allow members with an @${domain} email` })),
    h('div', { class: 'ent-field full' }, h('button', { class: 'ent-btn', type: 'submit', text: 'Create organization' })));
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (name.value.trim().length < 2) { toast('Add an organization name (2 to 80 characters).', true); name.focus(); return; }
    if (!type.value) { toast('Choose an organization type.', true); type.focus(); return; }
    act(() => call('createOrg', { settings: { name: name.value, firmType: type.value, website: website.value.trim(), billingEmail: '', allowedDomains: restrict.checked && domain ? [domain] : [] } }), { success: 'Organization created. You are its owner.' });
  });
  setView(
    title('Welcome to FYNX Enterprise', 'Create an organization for your team, or join one you were invited to.'),
    missing, invites.length ? h('section', { 'aria-label': 'Your invitations' }, invites) : null,
    h('div', { class: 'app-card' }, h('h2', { text: 'Create an organization' }),
      h('p', { text: 'You become its owner. Until FYNX activates an agreement, the organization has 5 seats, no API volume to allocate and white label switched off. Nothing is billed.' }), form),
    h('p', { class: 'app-note' }, 'Signed in as ', h('strong', { text: b.email }), '. Each account can belong to one organization.'));
}

// ---------- side navigation ----------
function current() {
  const v = location.hash.slice(1);
  if (v === 'admin' && state.boot?.fynxOwner) return 'admin';
  if (!state.boot?.organization) return 'onboarding';
  return VIEWS.some(([id]) => id === v) ? v : 'overview';
}
function renderSide(adminOnly = false) {
  const org = state.boot.organization, at = current();
  const links = adminOnly ? [] : VIEWS.filter(([, , p]) => !p || can(p)).map(([id, label]) => h('a', { href: '#' + id, 'aria-current': id === at ? 'page' : null, text: label }));
  sideEl.replaceChildren(...kids([
    org ? h('div', { class: 'org' }, h('b', { text: org.settings.name }), h('small', { text: `${roleLabel(state.boot.me.role)} · ${STATUS_TEXT[org.status] || org.status}` })) : null,
    ...links,
    state.boot.fynxOwner && org ? h('div', { class: 'sep' }) : null,
    state.boot.fynxOwner ? h('a', { href: '#admin', 'aria-current': at === 'admin' ? 'page' : null, text: 'FYNX administration' }) : null]));
  sideEl.hidden = false;
}

// ---------- views ----------
function kpi(label, value, sub, ratio) {
  return h('div', { class: 'app-kpi' }, h('small', { text: label }), h('strong', { text: value }), sub ? h('span', { text: sub }) : null,
    ratio !== undefined ? h('div', { class: 'ent-bar', role: 'img', 'aria-label': `${Math.round(ratio * 100)}%` }, h('i', { style: `width:${Math.min(100, Math.max(0, ratio * 100)).toFixed(1)}%` })) : null);
}
async function ensureUsage() { if (can('usage.view') && !state.usage) { try { state.usage = await call('usage'); } catch (e) { state.usage = { error: explain(e) }; } } }
async function ensureAudit() { if (can('audit.view') && !state.audit) { try { state.audit = await call('audit'); } catch (e) { state.audit = { error: explain(e), items: [] }; } } }

async function viewOverview() {
  const b = state.boot, org = b.organization, c = org.contract;
  await Promise.all([ensureUsage(), ensureAudit()]);
  const u = state.usage && !state.usage.error ? state.usage : null;
  const status = org.status;
  const kpis = h('div', { class: 'app-kpis' },
    kpi('Agreement', STATUS_SHORT[status] || status, status === 'active' && c.reference ? 'Reference ' + c.reference : status === 'pending' ? 'Terms not yet agreed' : null),
    kpi('Seats', `${org.memberCount} / ${fmt(c.seats)}`, `${fmt(Math.max(0, c.seats - org.memberCount))} free`, c.seats ? org.memberCount / c.seats : 0),
    can('quotas.view') && u ? kpi('Calls allocated', fmt(u.allocatedCalls), `of ${fmt(u.contractedCalls)} contracted per month`, u.contractedCalls ? u.allocatedCalls / u.contractedCalls : 0) : null,
    u ? kpi('Live calls this month', fmt(u.liveCalls), `${u.month} · UTC`, can('quotas.view') && u.allocatedCalls ? u.liveCalls / u.allocatedCalls : undefined) : null);
  const agreement = status === 'pending'
    ? h('div', { class: 'app-card black' }, h('h2', { text: 'Your agreement is not active yet' }), h('p', { text: 'Your five seats include you and up to four teammates. Contact FYNX about extra seats, API volume and white label.' }), h('a', { class: 'ent-btn', href: '/enterprise/#contact', text: 'Talk to FYNX', style: 'margin-top:8px' }))
    : status === 'suspended'
      ? h('div', { class: 'app-error', role: 'alert' }, h('h2', { text: 'This organization is suspended' }), h('p', { text: 'API allocations are paused. Contact FYNX to restore access.' }))
      : h('div', { class: 'app-card' }, h('h2', { text: 'Agreement active' }), h('p', { text: `${fmt(c.seats)} seats · ${fmt(c.monthlyCalls)} API calls per month · ${fmt(c.rps)} requests per second · white label ${c.whiteLabel ? 'included' : 'not included'}.` }));
  const me = h('div', { class: 'app-card' }, h('h2', { text: `Your role: ${roleLabel(b.me.role)}` }), h('p', { text: 'What your role allows in this organization:' }),
    h('div', { class: 'app-perms' }, b.me.permissions.map(p => h('span', { text: PERMISSION_TEXT[p] || p }))),
    can('quotas.view') ? h('p', { class: 'app-note', text: `Your API allocation: ${fmt(b.me.allocation)} live calls per month.` }) : null);
  const recent = can('audit.view') ? h('div', { class: 'app-card' }, h('h2', { text: 'Recent activity' }),
    state.audit?.error ? h('p', { text: state.audit.error }) : state.audit?.items?.length ? h('ul', { class: 'app-feed' }, state.audit.items.slice(0, 6).map(auditItem)) : h('p', { text: 'No activity yet.' }),
    h('a', { class: 'ent-link', href: '#audit', text: 'Open the audit log →' })) : null;
  return [title(org.settings.name, `${b.firmTypes[org.settings.firmType] || ''}${org.settings.website ? ' · ' + org.settings.website : ''}`, h('span', { class: 'app-badge ' + (status === 'active' ? 'solid' : 'muted'), text: STATUS_TEXT[status] })),
    kpis, state.usage?.error ? h('p', { class: 'app-note', text: 'Usage could not load: ' + state.usage.error }) : null,
    agreement, h('div', { class: 'app-grid2' }, me, recent)];
}
function auditItem(e) { return h('li', {}, h('time', { datetime: new Date(e.at).toISOString(), text: dateTime(e.at) }), h('span', {}, h('strong', { text: e.actor?.email || 'FYNX' }), ' — ', AUDIT_LABELS[e.action] || e.action, e.target ? ': ' + e.target : '')); }

function canManageMember(target) {
  const me = state.boot.me;
  if (target.uid === me.uid || target.role === 'owner') return false;
  if (target.role === 'admin') return me.role === 'owner';
  return can('members.manage');
}
function viewMembers() {
  const b = state.boot, org = b.organization, me = b.me;
  const out = [title('Members', `${org.memberCount} of ${fmt(org.contract.seats)} seats in use. Invitations expire after 7 days.`)];
  if (can('members.manage')) {
    const email = h('input', { type: 'email', autocomplete: 'off', required: true, maxlength: 254, placeholder: 'name@company.com' });
    const role = select(me.assignableRoles.map(r => [r, roleLabel(r)]), me.assignableRoles.includes('developer') ? 'developer' : me.assignableRoles[0]);
    const form = h('form', { class: 'app-inline', novalidate: true }, field('Email address', email), field('Role', role), h('button', { class: 'ent-btn', type: 'submit', text: 'Send invitation' }));
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (!email.validity.valid || !email.value.trim()) { toast('Enter a valid email address.', true); email.focus(); return; }
      const r = await act(() => call('invite', { email: email.value.trim(), role: role.value }));
      if (r?.inviteId) {
        const link = inviteLink(r.inviteId);
        await dialog((f, done) => { f.append(h('h2', { id: 'dialog-title', text: 'Invitation created' }), h('p', { text: 'Send this link to the person you invited. They must sign in with the same email address to join.' }),
          h('div', { class: 'app-copy' }, h('code', { text: link }), h('button', { class: 'ent-btn small', type: 'button', text: 'Copy link', onclick: () => copy(link) })),
          h('div', { class: 'app-row-actions' }, h('button', { class: 'ent-btn ghost small', type: 'button', text: 'Done', onclick: () => done(true) }))); });
      }
    });
    out.push(h('div', { class: 'app-card' }, h('h2', { text: 'Invite someone' }), h('p', { text: org.settings.allowedDomains?.length ? `Only addresses on ${org.settings.allowedDomains.join(', ')} can join.` : 'Anyone with a verified email address can accept.' }), form));
    if (b.invites?.length) {
      out.push(h('div', { class: 'app-card' }, h('h2', { text: 'Open invitations' }),
        h('div', { class: 'app-scroll' }, h('table', { class: 'app-table' }, h('thead', {}, h('tr', {}, ['Email', 'Role', 'Expires', ''].map(t => h('th', { scope: 'col', text: t })))),
          h('tbody', {}, b.invites.map(i => h('tr', {}, h('td', { text: i.email }), h('td', { text: roleLabel(i.role) }), h('td', { text: i.expired ? 'Expired' : date(i.expiresAt) }),
            h('td', {}, h('div', { class: 'app-row-actions' },
              i.expired ? null : h('button', { class: 'ent-btn ghost small', type: 'button', text: 'Copy link', onclick: () => copy(inviteLink(i.id)) }),
              h('button', { class: 'ent-btn danger small', type: 'button', text: 'Revoke', 'aria-label': `Revoke invitation for ${i.email}`, onclick: () => act(() => call('revokeInvite', { inviteId: i.id }), { success: 'Invitation revoked.' }) }))))))))));
    }
  }
  const rows = (b.members || []).map(m => {
    const manage = canManageMember(m);
    const roleCell = manage
      ? select(me.assignableRoles.map(r => [r, roleLabel(r)]), m.role, { 'aria-label': `Role for ${m.email}`, onchange: e => act(() => call('changeRole', { uid: m.uid, role: e.target.value }), { success: `Role updated for ${m.email}.` }) })
      : roleLabel(m.role);
    return h('tr', {}, h('td', {}, h('strong', { text: m.name || m.email.split('@')[0] }), h('span', { class: 'sub', text: m.email + (m.uid === me.uid ? ' (you)' : '') })),
      h('td', {}, roleCell), h('td', { text: date(m.joinedAt) }),
      can('quotas.view') ? h('td', { class: 'num', text: fmt(m.allocation) }) : null,
      h('td', {}, manage ? h('div', { class: 'app-row-actions' }, h('button', { class: 'ent-btn danger small', type: 'button', text: 'Remove', 'aria-label': `Remove ${m.email}`, onclick: async () => {
        if (await confirmDialog({ heading: `Remove ${m.email}?`, body: 'They lose access to this organization right away, and any API allocation they had is released.', confirm: 'Remove member' }))
          act(() => call('removeMember', { uid: m.uid }), { success: `${m.email} was removed.` });
      } })) : null));
  });
  out.push(h('div', { class: 'app-scroll' }, h('table', { class: 'app-table' },
    h('thead', {}, h('tr', {}, ['Member', 'Role', 'Joined', can('quotas.view') ? 'Monthly calls' : null, ''].filter(t => t !== null).map(t => h('th', { scope: 'col', class: t === 'Monthly calls' ? 'num' : null, text: t })))),
    h('tbody', {}, rows))));
  return out;
}

async function viewQuotas() {
  const b = state.boot, c = b.organization.contract;
  await ensureUsage();
  const u = state.usage && !state.usage.error ? state.usage : null;
  const used = Object.fromEntries((u?.rows || []).map(r => [r.uid, r.liveCalls]));
  const allocated = (b.members || []).reduce((s, m) => s + (m.allocation || 0), 0);
  const out = [title('API quotas', 'Split the monthly calls in your agreement between members. The total can never go above your agreement. Existing limits on personal API keys apply until FYNX confirms activation.'),
    h('div', { class: 'app-kpis' }, kpi('Contracted per month', fmt(c.monthlyCalls), `${fmt(c.rps)} requests per second`), kpi('Allocated', fmt(allocated), null, c.monthlyCalls ? allocated / c.monthlyCalls : 0), kpi('Unallocated', fmt(Math.max(0, c.monthlyCalls - allocated))), u ? kpi('Live calls this month', fmt(u.liveCalls), u.month) : null)];
  if (!c.monthlyCalls) out.push(h('div', { class: 'app-card black' }, h('h2', { text: 'No API volume yet' }), h('p', { text: 'API volume is set when FYNX activates your agreement. Until then, each member can use their personal free test allowance in the FYNX API workspace.' }), h('a', { class: 'ent-btn', href: '/api/workspace', text: 'Open API workspace', style: 'margin-top:8px' })));
  const rows = (b.members || []).map(m => {
    const input = h('input', { type: 'number', min: 0, step: 1000, value: String(m.allocation || 0), inputmode: 'numeric', 'aria-label': `Monthly calls for ${m.email}`, disabled: !can('quotas.manage') || !c.monthlyCalls });
    const pct = m.allocation && Number.isFinite(used[m.uid]) ? Math.round((used[m.uid] / m.allocation) * 100) + '%' : '—';
    return h('tr', {}, h('td', {}, h('strong', { text: m.name || m.email.split('@')[0] }), h('span', { class: 'sub', text: `${m.email} · ${roleLabel(m.role)}` })),
      h('td', { class: 'num' }, input), h('td', { class: 'num', text: used[m.uid] === null ? 'No workspace' : fmt(used[m.uid]) }), h('td', { class: 'num', text: pct }),
      h('td', {}, can('quotas.manage') && c.monthlyCalls ? h('button', { class: 'ent-btn small ghost', type: 'button', text: 'Save', onclick: () => {
        const n = Number(input.value);
        if (!Number.isSafeInteger(n) || n < 0) { toast('Enter a whole number of calls.', true); input.focus(); return; }
        act(() => call('allocate', { uid: m.uid, calls: n }), { success: r => `Saved. ${fmt(r.allocated)} of ${fmt(r.contracted)} calls allocated.` });
      } }) : null));
  });
  out.push(h('div', { class: 'app-scroll' }, h('table', { class: 'app-table' }, h('thead', {}, h('tr', {}, ['Member', 'Monthly allocation', 'Live calls', 'Used', ''].map((t, i) => h('th', { scope: 'col', class: i && i < 4 ? 'num' : null, text: t })))), h('tbody', {}, rows))),
    h('p', { class: 'app-note', text: u ? `Source: ${u.source}. “No workspace” means the member has not opened the FYNX API workspace yet.` : (state.usage?.error ? 'Usage could not load: ' + state.usage.error : '') }));
  return out;
}

async function viewAudit() {
  await ensureAudit();
  const a = state.audit;
  const more = a?.more ? h('button', { class: 'ent-btn ghost small', type: 'button', text: 'Load older entries', onclick: async () => {
    const last = a.items.at(-1);
    const next = await act(() => call('audit', { before: last.at }), { reload: false });
    if (next) { state.audit = { items: [...a.items, ...next.items], more: next.more }; render(); }
  } }) : null;
  return [title('Audit log', 'Every change in this organization, newest first. Entries have a 400-day expiry date.'),
    a?.error ? h('div', { class: 'app-error', role: 'alert' }, h('p', { text: a.error })) : !a?.items?.length ? h('div', { class: 'app-empty', text: 'No entries yet.' }) :
      h('div', { class: 'app-scroll' }, h('table', { class: 'app-table' }, h('thead', {}, h('tr', {}, ['Time', 'Who', 'Action', 'Subject', 'Details'].map(t => h('th', { scope: 'col', text: t })))),
        h('tbody', {}, a.items.map(e => h('tr', {}, h('td', { text: dateTime(e.at) }), h('td', {}, e.actor?.email || 'FYNX', h('span', { class: 'sub', text: e.actor?.role === 'fynx' ? 'FYNX' : roleLabel(e.actor?.role) })),
          h('td', { text: AUDIT_LABELS[e.action] || e.action }), h('td', { text: e.target || '—' }),
          h('td', { text: Object.entries(e.details || {}).map(([k, v]) => `${DETAIL_LABELS[k] || k}: ${typeof v === 'number' ? fmt(v) : typeof v === 'boolean' ? (v ? 'yes' : 'no') : ROLE_LABELS[v] || v}`).join(' · ') || '—' })))))),
    h('div', { style: 'margin-top:16px' }, more)];
}

function viewWhiteLabel() {
  const org = state.boot.organization, wl = org.whiteLabel || {}, editable = can('whitelabel.manage');
  const inputs = {
    brandName: h('input', { type: 'text', maxlength: 60, value: wl.brandName || org.settings.name, disabled: !editable }),
    primaryColor: h('input', { type: 'color', value: wl.primaryColor || '#0a0a0a', disabled: !editable }),
    accentColor: h('input', { type: 'color', value: wl.accentColor || '#ffffff', disabled: !editable }),
    logoUrl: h('input', { type: 'url', maxlength: 500, value: wl.logoUrl || '', placeholder: 'https://…/logo.svg', disabled: !editable }),
    supportEmail: h('input', { type: 'email', maxlength: 254, value: wl.supportEmail || '', placeholder: 'support@company.com', disabled: !editable }),
    customDomain: h('input', { type: 'text', maxlength: 253, value: wl.customDomain || '', placeholder: 'research.company.com', disabled: !editable, autocapitalize: 'off', spellcheck: false })
  };
  const brand = h('span'), bar = h('div', { class: 'ent-wl-bar' }), btn = h('button', { type: 'button', tabindex: -1, text: 'Run calculation' }), host = h('small');
  const logo = h('img', { alt: '', hidden: true, referrerpolicy: 'no-referrer' });
  logo.addEventListener('error', () => { logo.hidden = true; });
  bar.append(logo, brand, host);
  const readable = hex => { const l = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0); return l > 0.4 ? '#0a0a0a' : '#ffffff'; };
  const update = () => {
    brand.textContent = inputs.brandName.value.trim() || 'Your brand';
    bar.style.background = inputs.primaryColor.value; bar.style.color = readable(inputs.primaryColor.value);
    const accent = inputs.accentColor.value === '#ffffff' ? inputs.primaryColor.value : inputs.accentColor.value;
    btn.style.background = accent; btn.style.color = readable(accent);
    host.textContent = inputs.customDomain.value.trim() || 'your domain';
    const src = inputs.logoUrl.value.trim();
    if (/^https:\/\//.test(src)) { logo.src = src; logo.hidden = false; brand.hidden = false; } else { logo.hidden = true; logo.removeAttribute('src'); }
  };
  const form = h('form', { class: 'ent-form', novalidate: true },
    field('Brand name', inputs.brandName), field('Logo address', inputs.logoUrl, '(https, optional)'),
    field('Header color', inputs.primaryColor), field('Button color', inputs.accentColor),
    field('Support email', inputs.supportEmail, '(optional)'), field('Custom domain', inputs.customDomain, '(optional)'),
    editable ? h('div', { class: 'ent-field full' }, h('button', { class: 'ent-btn', type: 'submit', text: 'Save white-label settings' })) : null);
  form.addEventListener('input', update);
  form.addEventListener('submit', e => {
    e.preventDefault();
    const config = Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value.trim()]));
    act(() => call('saveWhiteLabel', { config }), { success: r => r.entitled ? `Saved. Header contrast ${r.contrast}:1.` : `Saved as a draft. It goes live when your agreement includes white label. Header contrast ${r.contrast}:1.` });
  });
  update();
  const status = wl.live ? ['Live', 'solid'] : wl.entitled ? [wl.configured ? 'Included · waiting for activation' : 'Included · not set up yet', 'muted'] : ['Not in your agreement', 'muted'];
  return [title('White label', 'Your brand on FYNX tools for your users. Settings are saved now and go live when your agreement includes white label.', h('span', { class: 'app-badge ' + status[1], text: status[0] })),
    h('div', { class: 'app-wl' },
      h('div', { class: 'app-card' }, form,
        wl.customDomain ? h('p', { class: 'app-note', text: `Domain ${wl.customDomain}: ${wl.domainStatus === 'verified' ? 'verified' : 'not yet verified. FYNX will send you the DNS record to add before the domain goes live.'}` }) : null),
      h('div', { class: 'ent-wl-frame' }, bar, h('div', { class: 'ent-wl-body' },
        h('div', { class: 'ent-wl-row' }, h('span', { text: 'Reward-to-risk · entry 100, stop 90, target 130' }), h('b', { text: '3.00' })),
        h('div', { class: 'ent-wl-row' }, h('span', { text: 'Gain needed to recover a 20% loss' }), h('b', { text: '25.00%' })), btn),
        h('div', { class: 'ent-wl-powered', text: 'Preview · worked examples' })))];
}

function viewSettings() {
  const b = state.boot, org = b.organization, s = org.settings, editable = can('org.update'), me = b.me;
  const name = h('input', { type: 'text', maxlength: 80, value: s.name, disabled: !editable });
  const type = select(Object.entries(b.firmTypes), s.firmType, { disabled: !editable });
  const website = h('input', { type: 'url', maxlength: 200, value: s.website || '', disabled: !editable, placeholder: 'https://example.com' });
  const billing = h('input', { type: 'email', maxlength: 254, value: s.billingEmail || '', disabled: !editable, placeholder: 'finance@company.com' });
  const domains = h('input', { type: 'text', value: (s.allowedDomains || []).join(', '), disabled: !editable, placeholder: 'company.com, company.co.uk', autocapitalize: 'off', spellcheck: false });
  const form = h('form', { class: 'ent-form', novalidate: true }, field('Organization name', name), field('Organization type', type), field('Website', website, '(optional)'), field('Billing contact email', billing, '(optional)'),
    h('div', { class: 'ent-field full' }, h('label', { for: 'f-domains' }, 'Allowed email domains ', h('span', { class: 'hint', text: '(comma separated; leave empty to allow any verified email)' })), Object.assign(domains, { id: 'f-domains' })),
    editable ? h('div', { class: 'ent-field full' }, h('button', { class: 'ent-btn', type: 'submit', text: 'Save settings' })) : null);
  form.addEventListener('submit', e => {
    e.preventDefault();
    const allowedDomains = domains.value.split(/[\s,]+/).map(d => d.trim()).filter(Boolean);
    act(() => call('updateOrg', { settings: { name: name.value, firmType: type.value, website: website.value.trim(), billingEmail: billing.value.trim(), allowedDomains } }), { success: 'Settings saved.' });
  });
  const danger = [];
  if (me.role !== 'owner') danger.push(h('div', { class: 'app-card app-danger' }, h('h2', { text: 'Leave this organization' }), h('p', { text: 'You lose access right away. Your API allocation is released.' }),
    h('button', { class: 'ent-btn danger small', type: 'button', text: 'Leave organization', onclick: async () => { if (await confirmDialog({ heading: `Leave ${s.name}?`, body: 'You will need a new invitation to come back.', confirm: 'Leave' })) act(() => call('leave'), { success: 'You left the organization.' }); } })));
  if (me.role === 'owner') {
    const others = (b.members || []).filter(m => m.uid !== me.uid);
    const who = select(others.map(m => [m.uid, `${m.email} (${roleLabel(m.role)})`]), others[0]?.uid, { disabled: !others.length });
    danger.push(h('div', { class: 'app-card app-danger' }, h('h2', { text: 'Transfer ownership' }), h('p', { text: 'The new owner gets full control. You become an Administrator.' }),
      others.length ? h('div', { class: 'app-inline' }, field('New owner', who), h('button', { class: 'ent-btn danger small', type: 'button', text: 'Transfer', onclick: async () => {
        const target = others.find(m => m.uid === who.value);
        if (await confirmDialog({ heading: `Make ${target.email} the owner?`, body: 'Only the new owner can give ownership back.', confirm: 'Transfer ownership' })) act(() => call('transfer', { uid: target.uid }), { success: 'Ownership transferred.' });
      } })) : h('p', { class: 'app-note', text: 'Invite another member first.' })));
    danger.push(h('div', { class: 'app-card app-danger' }, h('h2', { text: 'Close organization' }),
      h('p', { text: org.status === 'active' ? 'This organization has an active FYNX agreement. Contact FYNX to close it.' : 'All members lose access and open invitations are cancelled. The audit log is kept for its 400-day retention period.' }),
      org.status === 'active' ? h('a', { class: 'ent-btn ghost small', href: '/enterprise/#contact', text: 'Contact FYNX' }) :
        h('button', { class: 'ent-btn danger small', type: 'button', text: 'Close organization', onclick: async () => {
          const typed = await confirmDialog({ heading: 'Close this organization?', body: 'This cannot be undone.', confirm: 'Close organization', typed: s.name });
          if (typed) act(() => call('deleteOrg', { confirmName: typed }), { success: 'Organization closed.' });
        } })));
  }
  return [title('Settings', editable ? 'Organization details and access rules.' : 'Only owners and administrators can change these settings.'), h('div', { class: 'app-card' }, form), ...danger];
}

async function viewAdmin() {
  if (!state.admin) { try { state.admin = await call('adminList'); } catch (e) { state.admin = { error: explain(e) }; } }
  const a = state.admin;
  const edit = async o => {
    const c = o.contract || {};
    const inputs = { status: select([['pending', 'Pending'], ['active', 'Active'], ['suspended', 'Suspended']], c.status || 'pending'), seats: h('input', { type: 'number', min: 1, value: c.seats ?? 5 }), monthlyCalls: h('input', { type: 'number', min: 0, step: 1000, value: c.monthlyCalls ?? 0 }), rps: h('input', { type: 'number', min: 1, value: c.rps ?? 10 }), whiteLabel: h('input', { type: 'checkbox', checked: !!c.whiteLabel }), reference: h('input', { type: 'text', maxlength: 120, value: c.reference || '', placeholder: 'Signed order form reference' }) };
    const result = await dialog((form, done) => {
      form.append(h('h2', { id: 'dialog-title', text: `Agreement for ${o.name}` }), h('p', { text: 'Set this only after the organization has agreed the terms in writing. Members see these limits; prices are never shown.' }), h('p', { class: 'app-note', text: 'While the agreement is active, each member\u2019s allocation replaces their personal plan for live API keys (no overage billing). Pending or suspended agreements fall back to personal plans.' }),
        field('Status', inputs.status), field('Seats', inputs.seats), field('Monthly API calls', inputs.monthlyCalls), field('Requests per second', inputs.rps),
        h('label', { class: 'ent-check' }, inputs.whiteLabel, h('span', { text: 'White label included' })), field('Reference', inputs.reference, '(optional)'),
        h('div', { class: 'app-row-actions' }, h('button', { class: 'ent-btn ghost small', type: 'button', text: 'Cancel', onclick: () => done(null) }), h('button', { class: 'ent-btn small', type: 'submit', text: 'Save agreement' })));
      form.addEventListener('submit', e => { e.preventDefault(); done({ status: inputs.status.value, seats: Number(inputs.seats.value), monthlyCalls: Number(inputs.monthlyCalls.value), rps: Number(inputs.rps.value), whiteLabel: inputs.whiteLabel.checked, reference: inputs.reference.value.trim() }); });
    });
    if (result && await act(() => call('adminContract', { orgId: o.id, contract: result }), { success: 'Agreement saved.' })) { state.admin = null; render(); }
  };
  return [title('FYNX administration', 'Visible only to the verified FYNX owner account. Activate an agreement only after terms are signed.'),
    a.error ? h('div', { class: 'app-error', role: 'alert' }, h('p', { text: a.error })) : !a.items?.length ? h('div', { class: 'app-empty', text: 'No organizations yet.' }) :
      h('div', { class: 'app-scroll' }, h('table', { class: 'app-table' }, h('thead', {}, h('tr', {}, ['Organization', 'Status', 'Members', 'Monthly calls', 'Created', ''].map((t, i) => h('th', { scope: 'col', class: i === 2 || i === 3 ? 'num' : null, text: t })))),
        h('tbody', {}, a.items.map(o => h('tr', {}, h('td', {}, h('strong', { text: o.name }), h('span', { class: 'sub', text: [state.boot.firmTypes[o.firmType], o.website, o.whiteLabelDomain].filter(Boolean).join(' · ') })),
          h('td', {}, h('span', { class: 'app-badge ' + (o.contract?.status === 'active' ? 'solid' : 'muted'), text: o.contract?.status || 'pending' })),
          h('td', { class: 'num', text: `${o.memberCount} / ${fmt(o.contract?.seats)}` }), h('td', { class: 'num', text: fmt(o.contract?.monthlyCalls) }), h('td', { text: date(o.createdAt) }),
          h('td', {}, h('button', { class: 'ent-btn ghost small', type: 'button', text: 'Edit agreement', onclick: () => edit(o) })))))))];
}

// ---------- render & load ----------
let renderToken = 0;
async function render() {
  const b = state.boot;
  if (!b) return;
  if (current() === 'onboarding') return renderOnboarding();
  renderSide(!b.organization);
  const token = ++renderToken, v = current();
  viewEl.setAttribute('aria-busy', 'true');
  const builders = { overview: viewOverview, members: viewMembers, quotas: viewQuotas, audit: viewAudit, 'white-label': viewWhiteLabel, settings: viewSettings, admin: viewAdmin };
  const permitted = VIEWS.find(([id]) => id === v)?.[2];
  let nodes;
  try { nodes = permitted && !can(permitted) ? [h('div', { class: 'app-empty', text: 'Your role does not include this page.' })] : await builders[v](); }
  catch (e) { nodes = [h('div', { class: 'app-error', role: 'alert' }, h('p', { text: explain(e) }))]; }
  if (token !== renderToken) return;
  setView(...nodes);
  document.title = `${(VIEWS.find(([id]) => id === v) || [, 'FYNX administration'])[1]} | FYNX Enterprise`;
}
async function load(showSpinner = true) {
  if (!state.user) return;
  if (showSpinner) viewEl.setAttribute('aria-busy', 'true');
  try {
    state.boot = await call('bootstrap');
    state.usage = null; state.audit = null; state.admin = null;
    await render();
  } catch (e) {
    if (String(e?.code || '').includes('failed-precondition') && /verify/i.test(e.message)) return renderVerify();
    renderUnavailable(e);
  }
}
window.addEventListener('hashchange', () => { render(); $('#main').focus({ preventScroll: true }); window.scrollTo(0, 0); });
watchUser(user => {
  state = { user, boot: null, usage: null, audit: null, admin: null, busy: false };
  renderAccount();
  if (!user) return renderSignedOut();
  if (!user.emailVerified) return renderVerify();
  load();
});
