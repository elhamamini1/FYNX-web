'use strict';
// FYNX Enterprise: pure rules shared by the organization console service and its tests.
//
// Nothing here touches Firestore, Stripe or email. Every decision about who may do what in an
// organization is made by can(role, permission); the service never trusts a role sent by the browser.
//
// Commercial terms are never self-service. A new organization starts as `pending` with a zero API
// allocation. Only the verified FYNX owner (owner-access.cjs) can activate an organization and set its
// contract (seats, monthly calls, per-second rate, white-label entitlement), after terms are agreed.

const ROLES = Object.freeze(['owner', 'admin', 'billing', 'developer', 'analyst', 'viewer']);

const ROLE_LABELS = Object.freeze({
  owner: 'Owner',
  admin: 'Administrator',
  billing: 'Billing manager',
  developer: 'Developer',
  analyst: 'Analyst',
  viewer: 'Viewer'
});

const PERMISSIONS = Object.freeze([
  'org.view', 'org.update', 'org.delete', 'org.transfer',
  'members.view', 'members.manage', 'members.manageAdmins',
  'quotas.view', 'quotas.manage',
  'usage.view', 'contract.view',
  'audit.view', 'reviews.view', 'reviews.create', 'reviews.respond', 'reviews.manageAll',
  'whitelabel.view', 'whitelabel.manage'
]);

const GRANTS = Object.freeze({
  owner: PERMISSIONS,
  admin: ['org.view', 'org.update', 'members.view', 'members.manage', 'quotas.view', 'quotas.manage', 'usage.view', 'contract.view', 'audit.view', 'whitelabel.view', 'whitelabel.manage', 'reviews.view', 'reviews.create', 'reviews.respond'],
  billing: ['org.view', 'members.view', 'quotas.view', 'usage.view', 'contract.view', 'audit.view'],
  developer: ['org.view', 'members.view', 'quotas.view', 'usage.view'],
  analyst: ['org.view', 'members.view', 'usage.view', 'reviews.view', 'reviews.create', 'reviews.respond'],
  viewer: ['org.view', 'reviews.view']
});

const FIRM_TYPES = Object.freeze({
  bank: 'Bank',
  hedge_fund: 'Hedge fund',
  asset_manager: 'Asset management company',
  private_equity: 'Private equity firm',
  broker: 'Broker',
  prop_trading: 'Proprietary trading firm',
  fintech: 'Fintech company',
  research: 'Financial research organization',
  ai_company: 'AI company',
  software: 'Software developer',
  other: 'Other'
});

const INTERESTS = Object.freeze({
  api: 'API access and custom quotas',
  intelligence: 'Financial intelligence and research',
  terminal: 'FYNX Terminal seats',
  data: 'Data licensing',
  white_label: 'White-label solutions',
  ai: 'AI and MCP integrations',
  custom: 'Custom integration'
});

const STATUSES = Object.freeze(['pending', 'active', 'suspended']);
const LIMITS = Object.freeze({
  pendingSeats: 5,          // seats an organization has before a contract is agreed
  maxSeats: 10000,
  maxMonthlyCalls: 1e10,
  maxRps: 1000,
  inviteDays: 7,
  maxOpenInvites: 50,
  maxReviews: 20,
  maxReviewReplies: 50,
  auditRetentionDays: 400
});

class EnterpriseError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const fail = (code, message) => { throw new EnterpriseError(code, message); };

const isRole = role => typeof role === 'string' && ROLES.includes(role);
function can(role, permission) {
  return isRole(role) && PERMISSIONS.includes(permission) && GRANTS[role].includes(permission);
}
function require_(role, permission) {
  if (!can(role, permission)) fail('permission-denied', 'Your role in this organization does not allow this action.');
}
// Roles a member with `role` may assign to someone else. Only owners create or change administrators
// and owners; nobody can grant a role above their own.
function assignableRoles(role) {
  if (role === 'owner') return ROLES.filter(r => r !== 'owner');
  if (role === 'admin') return ['billing', 'developer', 'analyst', 'viewer'];
  return [];
}
// May `actorRole` change or remove a member whose role is `targetRole`?
function canManage(actorRole, targetRole) {
  if (!isRole(targetRole)) return false;
  if (targetRole === 'owner') return false;          // ownership changes only through transfer
  if (targetRole === 'admin') return can(actorRole, 'members.manageAdmins');
  return can(actorRole, 'members.manage');
}

// ---------- validation ----------
const text = (value, max) => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const EMAIL = /^[^\s@<>()[\]\\,;:"]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
function email(value, field = 'Email') {
  const v = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!v || /[\x00-\x1f\x7f]/.test(value) || v.length > 254 || !EMAIL.test(v)) fail('invalid-argument', `${field} must be a valid email address.`);
  return v;
}
function orgName(value) {
  const v = text(value, 80);
  if (v.length < 2) fail('invalid-argument', 'Organization name must be 2 to 80 characters.');
  return v;
}
function firmType(value) {
  if (!Object.prototype.hasOwnProperty.call(FIRM_TYPES, value)) fail('invalid-argument', 'Choose an organization type.');
  return value;
}
function role(value) {
  if (!isRole(value)) fail('invalid-argument', 'Choose a valid role.');
  return value;
}
function id(value, field = 'identifier') {
  if (typeof value !== 'string' || !/^[-a-zA-Z0-9_]{1,128}$/.test(value)) fail('invalid-argument', `Invalid ${field}.`);
  return value;
}
function wholeNumber(value, min, max, field) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < min || n > max) fail('invalid-argument', `${field} must be a whole number from ${min.toLocaleString('en-US')} to ${max.toLocaleString('en-US')}.`);
  return n;
}

// ---------- investment committee ----------
// An allowlist keeps account-specific fields (shares, cost basis, alerts) out of both storage and audit.
function reviewFields(value, fields) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !fields.includes(key))) {
    fail('invalid-argument', 'Only the specified review fields may be shared.');
  }
}
function reviewText(value, max, field, required = true) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim()) ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(value)) {
    fail('invalid-argument', field + ' must be plain text of ' + (required ? '1' : '0') + ' to ' + max + ' characters.');
  }
  return value.replace(/\r\n?/g, '\n').trim();
}
function reviewDraft(input) {
  reviewFields(input, ['symbol', 'thesis', 'counter', 'relation', 'target', 'due']);
  const { symbol, thesis, counter = '', relation = '', target = null, due = '' } = input;
  // Validate ticker syntax only. A symbol is not proof of a listing or available price data.
  if (typeof symbol !== 'string' || !/^[a-z]{1,5}(?:[.-][a-z])?$/i.test(symbol)) {
    fail('invalid-argument', 'Enter a US stock or ETF ticker such as NVDA or BRK.B.');
  }
  if (target !== null && (!Number.isFinite(target) || target < 0.000001 || target > 1e8)) {
    fail('invalid-argument', 'Enter a forecast price between 0.000001 and 100 million or leave it blank.');
  }
  if (due !== '' && (typeof due !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(due) ||
      !Number.isFinite(Date.parse(due)) || new Date(due).toISOString().slice(0, 10) !== due)) {
    fail('invalid-argument', 'Enter a valid review date or leave it blank.');
  }
  return {
    symbol: symbol.toUpperCase().replace('.', '-'), thesis: reviewText(thesis, 1500, 'Thesis'),
    counter: reviewText(counter, 1500, 'Counterargument', false),
    relation: reviewText(relation, 1500, 'Supporting evidence', false), target, due
  };
}
function reviewReply({ stance, note }) {
  if (!['Support', 'Challenge', 'Need more evidence'].includes(stance)) fail('invalid-argument', 'Choose a review stance.');
  return { stance, note: reviewText(note, 500, 'Review note') };
}
function canManageReview(role, isAuthor) {
  return can(role, 'reviews.manageAll') || (isAuthor && can(role, 'reviews.create'));
}

// ---------- organization settings ----------
function orgSettings(input) {
  const out = { name: orgName(input?.name), firmType: firmType(input?.firmType) };
  const website = text(input?.website, 200);
  if (website) {
    let url;
    try { url = new URL(website); } catch { fail('invalid-argument', 'Website must be a full https:// address.'); }
    if (url.protocol !== 'https:' || url.username || url.password) fail('invalid-argument', 'Website must be a full https:// address.');
    out.website = url.origin + (url.pathname === '/' ? '' : url.pathname);
  } else out.website = '';
  const billing = String(input?.billingEmail ?? '').trim();
  out.billingEmail = billing ? email(billing, 'Billing email') : '';
  // Allowed sign-in domains: members must hold a verified email on one of these, when any are set.
  const domains = Array.isArray(input?.allowedDomains) ? input.allowedDomains : [];
  if (domains.length > 10) fail('invalid-argument', 'Add at most 10 allowed email domains.');
  out.allowedDomains = [...new Set(domains.map(d => {
    const v = String(d ?? '').trim().toLowerCase().replace(/^@/, '');
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(v)) fail('invalid-argument', `"${text(d, 60)}" is not a valid email domain.`);
    return v;
  }))];
  return out;
}
const domainOf = address => String(address).split('@').pop().toLowerCase();
function domainAllowed(org, address) {
  const list = org?.settings?.allowedDomains || [];
  return !list.length || list.includes(domainOf(address));
}

// ---------- contract (FYNX owner only) ----------
function contract(input) {
  const status = input?.status;
  if (!STATUSES.includes(status)) fail('invalid-argument', 'Choose pending, active or suspended.');
  return {
    status,
    seats: wholeNumber(input?.seats, 1, LIMITS.maxSeats, 'Seats'),
    monthlyCalls: wholeNumber(input?.monthlyCalls, 0, LIMITS.maxMonthlyCalls, 'Monthly calls'),
    rps: wholeNumber(input?.rps, 1, LIMITS.maxRps, 'Requests per second'),
    whiteLabel: input?.whiteLabel === true,
    reference: text(input?.reference, 120)   // e.g. the signed order form number; never a price shown to members
  };
}
const pendingContract = () => ({ status: 'pending', seats: LIMITS.pendingSeats, monthlyCalls: 0, rps: 10, whiteLabel: false, reference: '' });

// ---------- quotas ----------
// Allocations split the organization's contracted monthly calls among members. The sum may never exceed
// the contract, so the organization can never be served more than it agreed to.
function allocation(value, contractCalls, othersTotal) {
  const calls = wholeNumber(value, 0, LIMITS.maxMonthlyCalls, 'Monthly allocation');
  if (calls + othersTotal > contractCalls) {
    fail('failed-precondition', `That allocation would exceed the organization's ${Number(contractCalls).toLocaleString('en-US')} contracted monthly calls (${Number(othersTotal).toLocaleString('en-US')} already allocated to other members).`);
  }
  return calls;
}
// Limits an active organization grants a member's live API environment, or null for none.
// Used by the developer gateway once enterprise quotas are switched on (see docs/enterprise.md).
function orgLimits(org, member) {
  if (!org || org.contract?.status !== 'active' || !member || !Number.isSafeInteger(member.allocation) || member.allocation <= 0) return null;
  return { plan: 'enterprise', name: 'Enterprise', monthlyCalls: member.allocation, rps: org.contract.rps, overage: false, overageBlockCents: null, monthlyPrice: null, orgId: org.id || null };
}

// ---------- white label ----------
function whiteLabel(input) {
  const out = { brandName: text(input?.brandName, 60), primaryColor: '#000000', accentColor: '#ffffff', logoUrl: '', supportEmail: '', customDomain: '' };
  if (!out.brandName) fail('invalid-argument', 'Add the brand name your users will see.');
  for (const field of ['primaryColor', 'accentColor']) {
    const v = String(input?.[field] ?? '').trim().toLowerCase();
    if (!/^#[0-9a-f]{6}$/.test(v)) fail('invalid-argument', 'Colors must be six-digit hex values such as #111111.');
    out[field] = v;
  }
  const logo = String(input?.logoUrl ?? '').trim();
  if (logo) {
    let url;
    try { url = new URL(logo); } catch { fail('invalid-argument', 'Logo must be an https:// image address.'); }
    if (url.protocol !== 'https:' || url.username || url.password || logo.length > 500) fail('invalid-argument', 'Logo must be an https:// image address.');
    out.logoUrl = url.href;
  }
  const support = String(input?.supportEmail ?? '').trim();
  if (support) out.supportEmail = email(support, 'Support email');
  const host = String(input?.customDomain ?? '').trim().toLowerCase();
  if (host) {
    if (!/^(?=.{4,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(host) || /(^|\.)fynx/.test(host)) fail('invalid-argument', 'Custom domain must be a hostname you own, such as research.example.com.');
    out.customDomain = host;
  }
  return out;
}
// Contrast ratio between two hex colors (WCAG 2.x), used to warn about unreadable brand colors.
function contrast(a, b) {
  const lum = hex => {
    const [r, g, bl] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return Math.round(((x + 0.05) / (y + 0.05)) * 100) / 100;
}

// ---------- audit ----------
const AUDIT_ACTIONS = Object.freeze([
  'org.created', 'org.updated', 'org.transferred', 'org.deleted',
  'invite.created', 'invite.revoked', 'invite.accepted', 'invite.declined',
  'member.role_changed', 'member.removed', 'member.left',
  'quota.allocated', 'whitelabel.updated', 'contract.updated',
  'review.created', 'review.responded', 'review.closed', 'review.deleted'
]);
function auditEntry({ at, actor, action, target = null, details = {} }) {
  if (!AUDIT_ACTIONS.includes(action)) throw new Error('Unknown audit action ' + action);
  const safe = {};
  for (const [k, v] of Object.entries(details || {})) {
    if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) safe[k] = typeof v === 'string' ? v.slice(0, 200) : v;
  }
  return {
    at,
    expireAt: new Date(at + LIMITS.auditRetentionDays * 86400000),
    actor: { uid: actor?.uid || null, email: actor?.email || '', role: actor?.role || null },
    action,
    target: target ? String(target).slice(0, 200) : null,
    details: safe
  };
}

// ---------- enterprise inquiries ----------
function inquiry(input) {
  for (const field of ['name', 'company', 'role', 'firmType', 'size', 'message', 'website_confirm']) {
    if (input?.[field] != null && typeof input[field] !== 'string') fail('invalid-argument', 'Invalid inquiry field.');
  }
  if (String(input?.website_confirm ?? '') !== '') fail('invalid-argument', 'Request rejected.');   // honeypot
  const out = {
    name: text(input?.name, 100),
    email: email(input?.email, 'Work email'),
    company: text(input?.company, 120),
    role: text(input?.role, 100),
    firmType: firmType(input?.firmType),
    size: text(input?.size, 40),
    interests: [],
    message: String(input?.message ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, 4000),
    consent: input?.consent === true
  };
  if (out.name.length < 2) fail('invalid-argument', 'Add your name.');
  if (out.company.length < 2) fail('invalid-argument', 'Add your organization name.');
  const interests = Array.isArray(input?.interests) ? input.interests : [];
  out.interests = [...new Set(interests.filter(i => typeof i === 'string' && Object.prototype.hasOwnProperty.call(INTERESTS, i)))];
  if (!out.interests.length) fail('invalid-argument', 'Choose at least one area of interest.');
  if (out.message.length < 20) fail('invalid-argument', 'Describe what you need in at least 20 characters.');
  if (!out.consent) fail('invalid-argument', 'Confirm that FYNX may contact you about this inquiry.');
  return out;
}
// Plain-text email only (no HTML), so nothing a visitor types can render as markup in the inbox.
function inquiryEmail(q, { at, reference }) {
  const subject = `FYNX Enterprise inquiry: ${q.company} (${FIRM_TYPES[q.firmType]})`.slice(0, 180);
  const lines = [
    'New FYNX Enterprise inquiry',
    `Reference: ${reference}`,
    `Received: ${new Date(at).toISOString()}`,
    '',
    `Name: ${q.name}`,
    `Work email: ${q.email}`,
    `Organization: ${q.company}`,
    `Job title: ${q.role || '—'}`,
    `Organization type: ${FIRM_TYPES[q.firmType]}`,
    `Organization size: ${q.size || '—'}`,
    `Interested in: ${q.interests.map(i => INTERESTS[i]).join('; ')}`,
    '',
    'Message:',
    q.message,
    '',
    'Reply directly to this email to answer the sender. The sender agreed to be contacted about this inquiry.'
  ];
  return { subject, text: lines.join('\n') };
}

module.exports = {
  ROLES, ROLE_LABELS, PERMISSIONS, GRANTS, FIRM_TYPES, INTERESTS, STATUSES, LIMITS, AUDIT_ACTIONS,
  EnterpriseError, fail, can, require: require_, assignableRoles, canManage,
  reviewFields, reviewDraft, reviewReply, canManageReview,
  text, email, orgName, firmType, role, id, wholeNumber, orgSettings, domainOf, domainAllowed,
  contract, pendingContract, allocation, orgLimits, whiteLabel, contrast, auditEntry, inquiry, inquiryEmail
};
