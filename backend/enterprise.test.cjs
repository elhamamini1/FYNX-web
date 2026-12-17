'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('./enterprise-core.cjs');
const { createEnterpriseService } = require('./enterprise-service.cjs');
const { FakeDB } = require('./test-support/account-sync-fake-db.cjs');

const user = (uid, email, extra = {}) => ({ uid, email, emailVerified: true, displayName: uid.toUpperCase(), disabled: false, ...extra });
const OWNER = user('alice', 'alice@fund.example');
const ADMIN = user('bob', 'bob@fund.example');
const DEV = user('carol', 'carol@fund.example');
const OUTSIDER = user('dave', 'dave@other.example');
const FYNX = user('fynx', 'owner@fynx.example');

function setup({ usage = {} } = {}) {
  const db = new FakeDB();
  let clock = 1_800_000_000_000, n = 0;
  const svc = createEnterpriseService({
    db, now: () => clock, newId: () => 'id' + String(++n).padStart(4, '0'),
    ownerOf: async uid => uid === 'fynx', usageFor: async uid => (uid in usage ? usage[uid] : null), rateLimit: 1000
  });
  const call = (u, action, data = {}) => svc.handle(u, { action, ...data });
  return { db, call, tick: ms => { clock += ms; } };
}
async function rejects(promise, code, pattern) {
  await assert.rejects(promise, e => e instanceof core.EnterpriseError && e.code === code && (!pattern || pattern.test(e.message)));
}
async function orgWithTeam() {
  const t = setup({ usage: { alice: 120, bob: 0 } });
  const { orgId } = await t.call(OWNER, 'createOrg', { settings: { name: 'Northwind Capital', firmType: 'hedge_fund', allowedDomains: ['fund.example'] } });
  const a = await t.call(OWNER, 'invite', { email: 'BOB@fund.example', role: 'admin' });
  await t.call(ADMIN, 'acceptInvite', { inviteId: a.inviteId });
  const b = await t.call(ADMIN, 'invite', { email: 'carol@fund.example', role: 'developer' });
  await t.call(DEV, 'acceptInvite', { inviteId: b.inviteId });
  return { ...t, orgId };
}

// ---------- pure rules ----------
test('role permissions are least-privilege and nobody can grant a role above their own', () => {
  assert.ok(core.can('owner', 'org.delete'));
  assert.ok(!core.can('admin', 'org.delete'));
  assert.ok(!core.can('admin', 'members.manageAdmins'));
  assert.ok(core.can('billing', 'contract.view') && !core.can('billing', 'members.manage'));
  assert.ok(!core.can('viewer', 'members.view'));
  assert.ok(!core.can('forged', 'org.view') && !core.can('owner', 'made.up'));
  assert.deepEqual(core.assignableRoles('admin'), ['billing', 'developer', 'analyst', 'viewer']);
  assert.ok(!core.assignableRoles('owner').includes('owner'));
  assert.deepEqual(core.assignableRoles('developer'), []);
  assert.ok(core.canManage('owner', 'admin') && !core.canManage('admin', 'admin') && !core.canManage('owner', 'owner'));
});

test('validation rejects unsafe settings, white-label values and contracts', () => {
  assert.throws(() => core.orgSettings({ name: 'A', firmType: 'bank' }), /2 to 80/);
  assert.throws(() => core.orgSettings({ name: 'Acme', firmType: 'casino' }), /organization type/);
  assert.throws(() => core.orgSettings({ name: 'Acme', firmType: 'bank', website: 'http://acme.example' }), /https/);
  assert.equal(core.orgSettings({ name: '  Acme\nBank ', firmType: 'bank', website: 'https://acme.example/' }).name, 'Acme Bank');
  assert.throws(() => core.whiteLabel({ brandName: 'X', primaryColor: 'red', accentColor: '#ffffff' }), /hex/);
  assert.throws(() => core.whiteLabel({ brandName: 'X', primaryColor: '#000000', accentColor: '#ffffff', logoUrl: 'javascript:alert(1)' }), /https/);
  assert.throws(() => core.whiteLabel({ brandName: 'X', primaryColor: '#000000', accentColor: '#ffffff', customDomain: 'fynxfinanceworld.com' }), /hostname you own/);
  assert.equal(core.contrast('#000000', '#ffffff'), 21);
  assert.throws(() => core.contract({ status: 'active', seats: 0, monthlyCalls: 1, rps: 1 }), /Seats/);
  assert.throws(() => core.allocation(600, 1000, 500), /exceed/);
  assert.equal(core.allocation(500, 1000, 500), 500);
});

test('enterprise limits only exist for active organizations with a positive allocation', () => {
  assert.equal(core.orgLimits({ contract: { status: 'pending', rps: 50 } }, { allocation: 1000 }), null);
  assert.equal(core.orgLimits({ contract: { status: 'active', rps: 50 } }, { allocation: 0 }), null);
  assert.deepEqual(core.orgLimits({ id: 'o', contract: { status: 'active', rps: 50 } }, { allocation: 1000 }), { plan: 'enterprise', name: 'Enterprise', monthlyCalls: 1000, rps: 50, overage: false, overageBlockCents: null, monthlyPrice: null, orgId: 'o' });
});

test('inquiries require consent, honeypot empty, and produce plain text email', () => {
  const ok = { name: 'Jo Lee', email: 'jo@bank.example', company: 'Example Bank', firmType: 'bank', interests: ['api', 'bogus'], message: 'We need market data APIs for 40 analysts.', consent: true };
  const q = core.inquiry(ok);
  assert.deepEqual(q.interests, ['api']);
  assert.throws(() => core.inquiry({ ...ok, consent: false }), /Confirm/);
  assert.throws(() => core.inquiry({ ...ok, website_confirm: 'spam' }), /rejected/);
  assert.throws(() => core.inquiry({ ...ok, interests: [] }), /area of interest/);
  const mail = core.inquiryEmail({ ...q, message: '<script>x</script>' }, { at: 0, reference: 'ENT-1' });
  assert.match(mail.subject, /Example Bank \(Bank\)/);
  assert.match(mail.text, /<script>x<\/script>/);   // kept as literal text; the email has no HTML part
});

test('audit entries keep only scalar details and carry a retention date', () => {
  const e = core.auditEntry({ at: 0, actor: { uid: 'u', email: 'e', role: 'owner' }, action: 'org.updated', details: { fields: 'name', nested: { x: 1 } } });
  assert.deepEqual(e.details, { fields: 'name' });
  assert.equal(e.expireAt.getTime(), 400 * 86400000);
  assert.throws(() => core.auditEntry({ at: 0, action: 'made.up' }));
});

// ---------- service ----------
test('creating an organization makes the creator owner with a pending contract and no API allocation', async () => {
  const t = setup();
  await rejects(t.call(user('x', 'x@fund.example', { emailVerified: false }), 'createOrg', { settings: { name: 'Acme', firmType: 'bank' } }), 'failed-precondition', /Verify/);
  const { orgId } = await t.call(OWNER, 'createOrg', { settings: { name: 'Northwind Capital', firmType: 'hedge_fund' } });
  const boot = await t.call(OWNER, 'bootstrap');
  assert.equal(boot.organization.id, orgId);
  assert.equal(boot.me.role, 'owner');
  assert.deepEqual({ status: boot.organization.contract.status, seats: boot.organization.contract.seats, calls: boot.organization.contract.monthlyCalls }, { status: 'pending', seats: 5, calls: 0 });
  await rejects(t.call(OWNER, 'createOrg', { settings: { name: 'Second', firmType: 'bank' } }), 'already-exists');
  const audit = await t.call(OWNER, 'audit');
  assert.equal(audit.items[0].action, 'org.created');
});

test('invitations respect roles, allowed domains, verified email and seats', async () => {
  const t = await orgWithTeam();
  // developer cannot invite; admin cannot invite admins
  await rejects(t.call(DEV, 'invite', { email: 'erin@fund.example', role: 'viewer' }), 'permission-denied');
  await rejects(t.call(ADMIN, 'invite', { email: 'erin@fund.example', role: 'admin' }), 'permission-denied');
  await rejects(t.call(ADMIN, 'invite', { email: 'dave@other.example', role: 'viewer' }), 'failed-precondition', /fund\.example/);
  await rejects(t.call(ADMIN, 'invite', { email: 'carol@fund.example', role: 'viewer' }), 'already-exists');
  // someone else cannot accept an invitation addressed to another email
  const inv = await t.call(ADMIN, 'invite', { email: 'erin@fund.example', role: 'analyst' });
  await rejects(t.call(user('mallory', 'mallory@fund.example'), 'acceptInvite', { inviteId: inv.inviteId }), 'not-found');
  await rejects(t.call(user('erin', 'erin@fund.example', { emailVerified: false }), 'acceptInvite', { inviteId: inv.inviteId }), 'failed-precondition');
  // seats: 3 members + 1 open invite; 5 seats -> one more invite allowed, then full
  await t.call(ADMIN, 'invite', { email: 'frank@fund.example', role: 'viewer' });
  await rejects(t.call(ADMIN, 'invite', { email: 'gina@fund.example', role: 'viewer' }), 'resource-exhausted', /seats/);
  await t.call(ADMIN, 'revokeInvite', { inviteId: inv.inviteId });
  await rejects(t.call(user('erin', 'erin@fund.example'), 'acceptInvite', { inviteId: inv.inviteId }), 'not-found');
});

test('expired invitations cannot be accepted', async () => {
  const t = setup();
  await t.call(OWNER, 'createOrg', { settings: { name: 'Acme', firmType: 'bank' } });
  const inv = await t.call(OWNER, 'invite', { email: 'bob@fund.example', role: 'viewer' });
  t.tick(8 * 86400000);
  await rejects(t.call(ADMIN, 'acceptInvite', { inviteId: inv.inviteId }), 'failed-precondition', /expired/);
});

test('pending invitations are shown to the invited verified address before joining', async () => {
  const t = setup();
  await t.call(OWNER, 'createOrg', { settings: { name: 'Acme', firmType: 'bank' } });
  await t.call(OWNER, 'invite', { email: 'bob@fund.example', role: 'billing' });
  const boot = await t.call(ADMIN, 'bootstrap');
  assert.equal(boot.organization, null);
  assert.equal(boot.pendingInvites.length, 1);
  assert.equal(boot.pendingInvites[0].orgName, 'Acme');
  assert.equal((await t.call(DEV, 'bootstrap')).pendingInvites.length, 0);
});

test('role changes and removals follow the hierarchy; members only see what their role allows', async () => {
  const t = await orgWithTeam();
  await rejects(t.call(ADMIN, 'changeRole', { uid: 'alice', role: 'viewer' }), 'permission-denied');
  await rejects(t.call(ADMIN, 'changeRole', { uid: 'bob', role: 'viewer' }), 'failed-precondition');
  await t.call(ADMIN, 'changeRole', { uid: 'carol', role: 'analyst' });
  const dev = await t.call(DEV, 'bootstrap');
  assert.equal(dev.me.role, 'analyst');
  assert.equal(dev.invites, undefined);
  assert.equal(dev.members[0].allocation, undefined);       // analysts cannot view quotas
  await rejects(t.call(DEV, 'audit'), 'permission-denied');
  await t.call(ADMIN, 'changeRole', { uid: 'carol', role: 'viewer' });
  assert.equal((await t.call(DEV, 'bootstrap')).members, undefined);
  await t.call(ADMIN, 'removeMember', { uid: 'carol' });
  assert.equal((await t.call(DEV, 'bootstrap')).organization, null);
  assert.equal((await t.call(OWNER, 'bootstrap')).organization.memberCount, 2);
  await rejects(t.call(OUTSIDER, 'usage'), 'failed-precondition');
});

test('owners transfer before leaving; ownership transfer swaps roles', async () => {
  const t = await orgWithTeam();
  await rejects(t.call(OWNER, 'leave'), 'failed-precondition', /Transfer/);
  await rejects(t.call(ADMIN, 'transfer', { uid: 'carol' }), 'permission-denied');
  await t.call(OWNER, 'transfer', { uid: 'bob' });
  assert.equal((await t.call(ADMIN, 'bootstrap')).me.role, 'owner');
  assert.equal((await t.call(OWNER, 'bootstrap')).me.role, 'admin');
  await t.call(OWNER, 'leave');
  assert.equal((await t.call(OWNER, 'bootstrap')).organization, null);
});

test('quota allocations never exceed the contract set by the FYNX owner', async () => {
  const t = await orgWithTeam();
  await rejects(t.call(OWNER, 'allocate', { uid: 'carol', calls: 1 }), 'failed-precondition', /exceed/);   // pending: 0 calls
  await rejects(t.call(OWNER, 'adminContract', { orgId: t.orgId, contract: { status: 'active', seats: 10, monthlyCalls: 1e6, rps: 50 } }), 'permission-denied');
  await rejects(t.call(FYNX, 'adminContract', { orgId: t.orgId, contract: { status: 'active', seats: 2, monthlyCalls: 1e6, rps: 50 } }), 'failed-precondition', /seats/);
  await t.call(FYNX, 'adminContract', { orgId: t.orgId, contract: { status: 'active', seats: 10, monthlyCalls: 1000000, rps: 50, whiteLabel: true, reference: 'OF-001' } });
  const r = await t.call(ADMIN, 'allocate', { uid: 'carol', calls: 600000 });
  assert.deepEqual(r, { allocation: 600000, allocated: 600000, contracted: 1000000 });
  await rejects(t.call(ADMIN, 'allocate', { uid: 'alice', calls: 400001 }), 'failed-precondition');
  await t.call(ADMIN, 'allocate', { uid: 'alice', calls: 400000 });
  await rejects(t.call(DEV, 'allocate', { uid: 'carol', calls: 1 }), 'permission-denied');
  await rejects(t.call(FYNX, 'adminContract', { orgId: t.orgId, contract: { status: 'active', seats: 10, monthlyCalls: 999999, rps: 50 } }), 'failed-precondition', /allocated/);
  const usage = await t.call(OWNER, 'usage');
  assert.equal(usage.contractedCalls, 1000000);
  assert.equal(usage.allocatedCalls, 1000000);
  assert.equal(usage.liveCalls, 120);
  assert.equal(usage.membersWithoutWorkspace, 1);
  const list = await t.call(FYNX, 'adminList');
  assert.equal(list.items[0].contract.status, 'active');
  await rejects(t.call(OWNER, 'adminList'), 'permission-denied');
});

test('white-label settings save as a draft and go live only with an active white-label contract', async () => {
  const t = await orgWithTeam();
  const cfg = { brandName: 'Northwind Research', primaryColor: '#111111', accentColor: '#fafafa', customDomain: 'research.fund.example' };
  await rejects(t.call(DEV, 'saveWhiteLabel', { config: cfg }), 'permission-denied');
  const saved = await t.call(ADMIN, 'saveWhiteLabel', { config: cfg });
  assert.equal(saved.entitled, false);
  let wl = (await t.call(OWNER, 'bootstrap')).organization.whiteLabel;
  assert.deepEqual([wl.configured, wl.entitled, wl.live, wl.domainStatus], [true, false, false, 'unverified']);
  await t.call(FYNX, 'adminContract', { orgId: t.orgId, contract: { status: 'active', seats: 10, monthlyCalls: 0, rps: 10, whiteLabel: true } });
  wl = (await t.call(OWNER, 'bootstrap')).organization.whiteLabel;
  assert.equal(wl.live, true);
  assert.equal((await t.call(DEV, 'bootstrap')).organization.whiteLabel, undefined);
});

test('audit log records every change, newest first, with pagination', async () => {
  const t = await orgWithTeam();
  for (let i = 0; i < 30; i++) { t.tick(1000); await t.call(OWNER, 'updateOrg', { settings: { name: 'Northwind Capital ' + i, firmType: 'hedge_fund', allowedDomains: ['fund.example'] } }); }
  const page = await t.call(OWNER, 'audit');
  assert.equal(page.items.length, 25);
  assert.equal(page.more, true);
  assert.equal(page.items[0].action, 'org.updated');
  const next = await t.call(OWNER, 'audit', { before: page.items.at(-1).at });
  assert.ok(next.items.length > 0 && next.items.every(e => e.at < page.items.at(-1).at));
  const actions = new Set([...page.items, ...next.items].map(e => e.action));
  assert.ok(actions.has('org.updated'));
});

test('owners can close a pending organization; active agreements must be closed by FYNX', async () => {
  const t = await orgWithTeam();
  await rejects(t.call(OWNER, 'deleteOrg', { confirmName: 'wrong' }), 'invalid-argument');
  await rejects(t.call(ADMIN, 'deleteOrg', { confirmName: 'Northwind Capital' }), 'permission-denied');
  await t.call(FYNX, 'adminContract', { orgId: t.orgId, contract: { status: 'active', seats: 10, monthlyCalls: 0, rps: 10 } });
  await rejects(t.call(OWNER, 'deleteOrg', { confirmName: 'Northwind Capital' }), 'failed-precondition', /active/);
  await t.call(FYNX, 'adminContract', { orgId: t.orgId, contract: { status: 'pending', seats: 10, monthlyCalls: 0, rps: 10 } });
  await t.call(OWNER, 'deleteOrg', { confirmName: 'Northwind Capital' });
  for (const u of [OWNER, ADMIN, DEV]) assert.equal((await t.call(u, 'bootstrap')).organization, null);
  assert.equal(t.db.read(`fynxOrganizations/${t.orgId}`).closed, true);
});

test('unknown actions, signed-out and disabled callers are rejected; throttle applies', async () => {
  const t = setup();
  await rejects(t.call({}, 'bootstrap'), 'unauthenticated');
  await rejects(t.call(user('z', 'z@x.example', { disabled: true }), 'bootstrap'), 'permission-denied');
  await rejects(t.call(OWNER, 'dropTables'), 'invalid-argument');
  const db = new FakeDB();
  const svc = createEnterpriseService({ db, rateLimit: 2 });
  await svc.handle(OWNER, { action: 'bootstrap' });
  await svc.handle(OWNER, { action: 'bootstrap' });
  await rejects(svc.handle(OWNER, { action: 'bootstrap' }), 'resource-exhausted');
});

test('inquiry email goes to the configured inbox with the sender as reply-to and no HTML', async () => {
  const { _test } = require('./enterprise-api.cjs');
  let request;
  const fetcher = async (url, options) => { request = { url, ...options }; return { ok: true, json: async () => ({ id: 'm1' }) }; };
  const q = core.inquiry({ name: 'Jo Lee', email: 'jo@bank.example', company: 'Example Bank', firmType: 'bank', interests: ['white_label'], message: 'White-label research portal for clients.', consent: true });
  const id = await _test.sendInquiryEmail(q, { at: 0, reference: 'ENT-TEST', env: { MAILGUN_API_KEY: 'k', FYNX_ENTERPRISE_INQUIRY_TESTMODE: 'yes' }, fetcher });
  assert.equal(id, 'm1');
  assert.equal(request.body.get('to'), _test.DEFAULT_RECIPIENT);
  assert.equal(request.body.get('h:Reply-To'), 'jo@bank.example');
  assert.equal(request.body.get('html'), null);
  assert.equal(request.body.get('o:testmode'), 'yes');
  await _test.sendInquiryEmail(q, { at: 0, reference: 'ENT-TEST', env: { MAILGUN_API_KEY: 'k', FYNX_ENTERPRISE_INQUIRY_TO: 'sales@fynx.example' }, fetcher });
  assert.equal(request.body.get('to'), 'sales@fynx.example');
  await assert.rejects(_test.sendInquiryEmail(q, { at: 0, reference: 'x', env: { MAILGUN_API_KEY: 'k' }, fetcher: async () => ({ ok: false, status: 500 }) }), /Mailgun HTTP 500/);
});
