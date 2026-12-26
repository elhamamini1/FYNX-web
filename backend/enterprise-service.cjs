'use strict';
// FYNX Enterprise organization console: server-side actions.
//
// createEnterpriseService({db, ...}) returns handle(user, data). `user` is the Firebase Authentication record
// read with the Admin SDK (never a browser claim). Every action re-reads the caller's membership inside a
// transaction and checks it with enterprise-core's can(), so a stale or forged role in the browser grants nothing.
//
// Firestore layout (no direct client access; see docs/enterprise.md):
//   fynxOrganizations/{orgId}                 settings, contract, whiteLabel, memberCount
//   fynxOrganizations/{orgId}/members/{uid}   role, email, allocation
//   fynxOrganizations/{orgId}/reviews/{id}    shared draft and committee responses only
//   fynxOrganizations/{orgId}/audit/{id}      append-only, 400-day TTL on expireAt
//   fynxOrgInvites/{inviteId}                 open invitations (orgId, email, role, expiresAt)
//   fynxUserOrgs/{uid}                        which organization a user belongs to (one per user)
//   fynxOrgRate/{uid}                         per-minute action throttle
const core = require('./enterprise-core.cjs');
const { randomUUID } = require('node:crypto');
const { fail } = core;

const CONSOLE_ACTIONS = Object.freeze(['bootstrap', 'createOrg', 'updateOrg', 'invite', 'revokeInvite', 'acceptInvite', 'declineInvite',
  'changeRole', 'removeMember', 'leave', 'transfer', 'allocate', 'saveWhiteLabel', 'audit', 'usage', 'deleteOrg',
  'adminList', 'adminContract']);
const REVIEW_ACTIONS = Object.freeze(['listReviews', 'createReview', 'respondReview', 'closeReview', 'deleteReview']);
const ACTIONS = Object.freeze([...CONSOLE_ACTIONS, ...REVIEW_ACTIONS]);

function createEnterpriseService({ db, now = () => Date.now(), newId = () => randomUUID(), ownerOf = async () => false, usageFor = async () => null, rateLimit = 60 }) {
  const orgs = () => db.collection('fynxOrganizations');
  const orgRef = orgId => orgs().doc(orgId);
  const memberRef = (orgId, uid) => orgRef(orgId).collection('members').doc(uid);
  const reviews = orgId => orgRef(orgId).collection('reviews');
  const auditRef = (orgId, entryId) => orgRef(orgId).collection('audit').doc(entryId);
  const invites = () => db.collection('fynxOrgInvites');
  const indexRef = uid => db.collection('fynxUserOrgs').doc(uid);
  const month = () => new Date(now()).toISOString().slice(0, 7);
  const data = snap => (snap && snap.exists ? snap.data() : null);

  async function throttle(uid) {
    const ref = db.collection('fynxOrgRate').doc(uid);
    await db.runTransaction(async tx => {
      const s = data(await tx.get(ref)) || {}, t = now();
      const count = t - (s.start || 0) < 60000 ? (s.count || 0) + 1 : 1;
      if (count > rateLimit) fail('resource-exhausted', 'Too many organization actions. Try again in a minute.');
      tx.set(ref, { start: count === 1 ? t : s.start, count });
    });
  }
  const actor = (user, member) => ({ uid: user.uid, email: user.email || '', role: member?.role || null });
  const writeAudit = (tx, orgId, entry) => tx.set(auditRef(orgId, newId()), core.auditEntry({ at: now(), ...entry }));

  // Reads the caller's organization and membership inside a transaction.
  async function context(tx, user) {
    const index = data(await tx.get(indexRef(user.uid)));
    if (!index?.orgId) return { orgId: null, org: null, member: null };
    const [orgSnap, memberSnap] = await Promise.all([tx.get(orgRef(index.orgId)), tx.get(memberRef(index.orgId, user.uid))]);
    const org = data(orgSnap), member = data(memberSnap);
    if (!org || org.closed || !member) return { orgId: null, org: null, member: null };
    return { orgId: index.orgId, org: { id: index.orgId, ...org }, member };
  }
  async function membership(tx, user, permission) {
    const ctx = await context(tx, user);
    if (!ctx.org) fail('failed-precondition', 'You are not a member of an organization.');
    core.require(ctx.member.role, permission);
    return ctx;
  }
  const verified = user => { if (!user.emailVerified || !user.email) fail('failed-precondition', 'Verify your email address before using organization features.'); };
  const openInvitesFor = (tx, orgId) => tx.get(invites().where('orgId', '==', orgId).where('status', '==', 'open').limit(core.LIMITS.maxOpenInvites + 1));

  function publicOrg(org, role) {
    const view = { id: org.id, settings: org.settings, memberCount: org.memberCount || 0, createdAt: org.createdAt, status: org.contract?.status || 'pending' };
    if (core.can(role, 'contract.view')) view.contract = org.contract;
    else view.contract = { status: org.contract?.status || 'pending', seats: org.contract?.seats };
    if (core.can(role, 'whitelabel.view')) {
      const entitled = org.contract?.whiteLabel === true;
      view.whiteLabel = { ...(org.whiteLabel || {}), configured: !!org.whiteLabel, entitled, live: entitled && org.contract?.status === 'active' && !!org.whiteLabel };
    }
    return view;
  }

  // Shared research belongs to the organization. Detach identity on departure, including the
  // internal ownership key, so rejoining cannot restore control of the previous membership's work.
  async function detachReviewer(tx, orgId, uid) {
    const shared = await tx.get(reviews(orgId).limit(core.LIMITS.maxReviews));
    for (const doc of shared.docs) {
      const review = doc.data();
      const author = review.authorUid === uid;
      if (!author && !review.replies.some(reply => reply.uid === uid)) continue;
      if (author) {
        review.author = 'Former member';
        review.authorUid = null;
      }
      for (const reply of review.replies) {
        if (reply.uid !== uid) continue;
        reply.reviewer = 'Former member';
        reply.uid = null;
      }
      tx.set(doc.ref, { ...review, updatedAt: now(), version: review.version + 1 });
    }
  }

  // Project only shared research and membership display names. UIDs are internal ownership keys.
  function sharedDraft({ symbol, thesis, counter, relation, target, due }) {
    return { symbol, thesis, counter, relation, target, due };
  }
  function reviewList(ctx, uid, items) {
    const role = ctx.member.role;
    return {
      orgId: ctx.orgId, orgName: ctx.org.settings.name, role,
      canCreate: core.can(role, 'reviews.create'), canRespond: core.can(role, 'reviews.respond'),
      items: items.map(({ id, version, author, authorUid, createdAt, updatedAt, closed, draft, replies }) => ({
        id, version, author, mine: authorUid === uid, canManage: core.canManageReview(role, authorUid === uid),
        createdAt, updatedAt, closed, draft: sharedDraft(draft),
        replies: replies.map(r => ({ reviewer: r.reviewer, mine: r.uid === uid, stance: r.stance, note: r.note, updatedAt: r.updatedAt }))
      }))
    };
  }

  async function committee(user, input) {
    verified(user);
    const { action, expectedUid } = input;
    if (expectedUid !== user.uid) fail('failed-precondition', 'Your account changed. Reload the notebook before continuing.');
    const list = action === 'listReviews', create = action === 'createReview', respond = action === 'respondReview';
    const fields = ['action', 'expectedUid'];
    if (!list) fields.push('orgId');
    if (create) fields.push('draft');
    if (!list && !create) fields.push('reviewId', 'version');
    if (respond) fields.push('stance', 'note');
    core.reviewFields(input, fields);

    return db.runTransaction(async tx => {
      const ctx = await membership(tx, user, 'reviews.view');
      const { org, orgId, member } = ctx;
      // Client IDs are preconditions only. Never select a collection or identity using them.
      if (!list && input.orgId !== orgId) fail('failed-precondition', 'Your organization changed. Reload the reviews.');
      if (member.uid !== user.uid || member.email !== user.email.toLowerCase() || !core.domainAllowed(org, user.email)) {
        fail('permission-denied', 'Your verified address does not match this organization membership.');
      }
      if (!['active', 'pending'].includes(org.contract?.status)) fail('permission-denied', 'Reviews are unavailable for this organization.');
      if (!list) core.require(member.role, respond ? 'reviews.respond' : 'reviews.create');
      const collection = reviews(orgId);
      const snap = await tx.get(collection.orderBy('createdAt', 'desc').limit(core.LIMITS.maxReviews));
      const items = snap.docs.map(d => ({ ...d.data(), id: d.id }));
      if (list) return reviewList(ctx, user.uid, items);

      const at = now(), name = member.name && !member.name.includes('@') ? member.name : core.ROLE_LABELS[member.role];
      let review, event;
      if (create) {
        if (items.length >= core.LIMITS.maxReviews) fail('resource-exhausted', 'This organization has 20 reviews. Delete a review to make room.');
        review = { id: newId(), version: 1, author: name, authorUid: user.uid, createdAt: at, updatedAt: at,
          closed: false, draft: core.reviewDraft(input.draft), replies: [] };
        items.unshift(review);
        event = 'review.created';
      } else {
        const id = core.id(input.reviewId, 'review');
        review = items.find(item => item.id === id);
        if (!review) fail('not-found', 'Review not found. Reload the reviews.');
        if (!respond && !core.canManageReview(member.role, review.authorUid === user.uid)) {
          fail('permission-denied', 'Only the review author or organization owner can do that.');
        }
        if (!Number.isSafeInteger(input.version) || input.version !== review.version) {
          fail('failed-precondition', 'This review changed. Reload the reviews before continuing.');
        }
        if (action === 'deleteReview') {
          items.splice(items.indexOf(review), 1);
          event = 'review.deleted';
        } else {
          if (review.closed) fail('failed-precondition', 'This review is closed.');
          if (respond) {
            const mine = review.replies.findIndex(reply => reply.uid === user.uid);
            if (mine < 0 && review.replies.length >= core.LIMITS.maxReviewReplies) {
              fail('resource-exhausted', 'This review has reached its limit of 50 reviewers.');
            }
            const reply = { uid: user.uid, reviewer: name, ...core.reviewReply(input), updatedAt: at };
            if (mine < 0) review.replies.push(reply);
            else review.replies[mine] = reply;
            event = 'review.responded';
          } else {
            review.closed = true;
            event = 'review.closed';
          }
          review.updatedAt = at;
          review.version++;
        }
      }
      const { id, ...record } = review;
      if (action === 'deleteReview') tx.delete(collection.doc(id));
      else tx.set(collection.doc(id), record);
      // A shared parent write serializes concurrent creations even when the query was empty.
      if (create || action === 'deleteReview') tx.set(orgRef(orgId), { reviewCount: items.length }, { merge: true });
      writeAudit(tx, orgId, { actor: actor(user, member), action: event, target: id });
      return reviewList(ctx, user.uid, items);
    });
  }

  const actions = {
    async bootstrap(user) {
      const fynxOwner = await ownerOf(user.uid);
      const ctx = await db.runTransaction(tx => context(tx, user));
      let pending = [];
      if (user.emailVerified && user.email && !ctx.org) {
        const snap = await invites().where('email', '==', user.email.toLowerCase()).where('status', '==', 'open').limit(20).get();
        pending = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(i => i.expiresAt > now()).map(i => ({ id: i.id, orgName: i.orgName, role: i.role, expiresAt: i.expiresAt, invitedBy: i.createdByEmail || '' }));
      }
      const base = { fynxOwner, emailVerified: !!user.emailVerified, email: user.email || '', roles: core.ROLES.map(r => ({ id: r, label: core.ROLE_LABELS[r], permissions: core.GRANTS[r] })), firmTypes: core.FIRM_TYPES, pendingInvites: pending };
      if (!ctx.org) return { ...base, organization: null };
      const role = ctx.member.role;
      const out = { ...base, organization: publicOrg(ctx.org, role), me: { uid: user.uid, role, allocation: ctx.member.allocation || 0, permissions: core.GRANTS[role], assignableRoles: core.assignableRoles(role) } };
      if (core.can(role, 'members.view')) {
        const snap = await orgRef(ctx.orgId).collection('members').orderBy('joinedAt', 'asc').limit(500).get();
        out.members = snap.docs.map(d => {
          const m = d.data();
          return { uid: d.id, email: m.email, name: m.name || '', role: m.role, joinedAt: m.joinedAt, ...(core.can(role, 'quotas.view') ? { allocation: m.allocation || 0 } : {}) };
        });
      }
      if (core.can(role, 'members.manage')) {
        const snap = await invites().where('orgId', '==', ctx.orgId).where('status', '==', 'open').limit(core.LIMITS.maxOpenInvites).get();
        out.invites = snap.docs.map(d => ({ id: d.id, ...d.data() })).map(i => ({ id: i.id, email: i.email, role: i.role, createdAt: i.createdAt, expiresAt: i.expiresAt, expired: i.expiresAt <= now() }));
      }
      return out;
    },

    async createOrg(user, input) {
      verified(user);
      const settings = core.orgSettings(input?.settings);
      if (!core.domainAllowed({ settings }, user.email)) fail('invalid-argument', 'Your own email domain must be one of the allowed domains.');
      const orgId = newId();
      await db.runTransaction(async tx => {
        const ctx = await context(tx, user);
        if (ctx.org) fail('already-exists', 'You already belong to an organization. Leave it before creating another.');
        const t = now();
        tx.set(orgRef(orgId), { settings, contract: core.pendingContract(), whiteLabel: null, memberCount: 1, createdAt: t, createdBy: user.uid, updatedAt: t, closed: false });
        tx.set(memberRef(orgId, user.uid), { uid: user.uid, email: user.email.toLowerCase(), name: core.text(user.displayName, 80), role: 'owner', allocation: 0, joinedAt: t, invitedBy: null });
        tx.set(indexRef(user.uid), { orgId, role: 'owner' });
        writeAudit(tx, orgId, { actor: { ...actor(user), role: 'owner' }, action: 'org.created', target: settings.name, details: { firmType: settings.firmType } });
      });
      return { orgId };
    },

    async updateOrg(user, input) {
      const settings = core.orgSettings(input?.settings);
      await db.runTransaction(async tx => {
        const { orgId, org, member } = await membership(tx, user, 'org.update');
        if (!core.domainAllowed({ settings }, user.email)) fail('invalid-argument', 'Your own email domain must stay in the allowed domains.');
        const changed = Object.keys(settings).filter(k => JSON.stringify(settings[k]) !== JSON.stringify(org.settings?.[k]));
        tx.set(orgRef(orgId), { ...stripId(org), settings, updatedAt: now() });
        writeAudit(tx, orgId, { actor: actor(user, member), action: 'org.updated', details: { fields: changed.join(',') || 'none' } });
      });
      return { saved: true };
    },

    async invite(user, input) {
      verified(user);
      const address = core.email(input?.email), assigned = core.role(input?.role);
      const inviteId = newId();
      await db.runTransaction(async tx => {
        const { orgId, org, member } = await membership(tx, user, 'members.manage');
        if (!core.assignableRoles(member.role).includes(assigned)) fail('permission-denied', `Your role cannot invite a ${core.ROLE_LABELS[assigned].toLowerCase()}.`);
        if (!core.domainAllowed(org, address)) fail('failed-precondition', `Only addresses on ${org.settings.allowedDomains.join(', ')} can join this organization.`);
        const [open, existing] = await Promise.all([openInvitesFor(tx, orgId), tx.get(orgRef(orgId).collection('members').where('email', '==', address).limit(1))]);
        if (existing.size) fail('already-exists', 'That person is already a member.');
        const live = open.docs.map(d => d.data()).filter(i => i.expiresAt > now());
        if (live.some(i => i.email === address)) fail('already-exists', 'An invitation for that address is already open.');
        if (open.size >= core.LIMITS.maxOpenInvites) fail('resource-exhausted', 'Revoke some open invitations first.');
        if ((org.memberCount || 0) + live.length >= org.contract.seats) fail('resource-exhausted', `All ${org.contract.seats} seats are in use or invited. Contact FYNX to add seats.`);
        const t = now();
        tx.set(invites().doc(inviteId), { orgId, orgName: org.settings.name, email: address, role: assigned, status: 'open', createdAt: t, expiresAt: t + core.LIMITS.inviteDays * 86400000, createdBy: user.uid, createdByEmail: user.email.toLowerCase() });
        writeAudit(tx, orgId, { actor: actor(user, member), action: 'invite.created', target: address, details: { role: assigned } });
      });
      return { inviteId, expiresInDays: core.LIMITS.inviteDays };
    },

    async revokeInvite(user, input) {
      const inviteId = core.id(input?.inviteId, 'invitation');
      await db.runTransaction(async tx => {
        const { orgId, member } = await membership(tx, user, 'members.manage');
        const invite = data(await tx.get(invites().doc(inviteId)));
        if (!invite || invite.orgId !== orgId || invite.status !== 'open') fail('not-found', 'Open invitation not found.');
        tx.set(invites().doc(inviteId), { ...invite, status: 'revoked', closedAt: now() });
        writeAudit(tx, orgId, { actor: actor(user, member), action: 'invite.revoked', target: invite.email, details: { role: invite.role } });
      });
      return { revoked: true };
    },

    async acceptInvite(user, input) {
      verified(user);
      const inviteId = core.id(input?.inviteId, 'invitation');
      let joined;
      await db.runTransaction(async tx => {
        const ctx = await context(tx, user);
        const invite = data(await tx.get(invites().doc(inviteId)));
        if (!invite || invite.status !== 'open' || invite.email !== user.email.toLowerCase()) fail('not-found', 'This invitation is not open for your verified email address.');
        if (invite.expiresAt <= now()) fail('failed-precondition', 'This invitation has expired. Ask an administrator for a new one.');
        if (ctx.org) fail('already-exists', 'You already belong to an organization. Leave it before joining another.');
        const org = data(await tx.get(orgRef(invite.orgId)));
        if (!org || org.closed) fail('not-found', 'This organization no longer exists.');
        if (!core.domainAllowed(org, user.email)) fail('failed-precondition', 'Your email domain is no longer allowed by this organization.');
        if ((org.memberCount || 0) >= org.contract.seats) fail('resource-exhausted', 'The organization has no free seats. Ask an administrator to contact FYNX.');
        const t = now();
        tx.set(invites().doc(inviteId), { ...invite, status: 'accepted', closedAt: t, acceptedBy: user.uid });
        tx.set(memberRef(invite.orgId, user.uid), { uid: user.uid, email: user.email.toLowerCase(), name: core.text(user.displayName, 80), role: invite.role, allocation: 0, joinedAt: t, invitedBy: invite.createdBy });
        tx.set(indexRef(user.uid), { orgId: invite.orgId, role: invite.role });
        tx.set(orgRef(invite.orgId), { ...org, memberCount: (org.memberCount || 0) + 1, updatedAt: t });
        writeAudit(tx, invite.orgId, { actor: { ...actor(user), role: invite.role }, action: 'invite.accepted', target: user.email, details: { role: invite.role } });
        joined = invite.orgId;
      });
      return { orgId: joined };
    },

    async declineInvite(user, input) {
      verified(user);
      const inviteId = core.id(input?.inviteId, 'invitation');
      await db.runTransaction(async tx => {
        const invite = data(await tx.get(invites().doc(inviteId)));
        if (!invite || invite.status !== 'open' || invite.email !== user.email.toLowerCase()) fail('not-found', 'Open invitation not found.');
        tx.set(invites().doc(inviteId), { ...invite, status: 'declined', closedAt: now() });
        writeAudit(tx, invite.orgId, { actor: actor(user), action: 'invite.declined', target: user.email });
      });
      return { declined: true };
    },

    async changeRole(user, input) {
      const target = core.id(input?.uid, 'member'), next = core.role(input?.role);
      if (target === user.uid) fail('failed-precondition', 'You cannot change your own role.');
      await db.runTransaction(async tx => {
        const { orgId, member } = await membership(tx, user, 'members.manage');
        const other = data(await tx.get(memberRef(orgId, target)));
        if (!other) fail('not-found', 'Member not found.');
        if (!core.canManage(member.role, other.role) || !core.assignableRoles(member.role).includes(next)) fail('permission-denied', 'Your role cannot make this change.');
        tx.set(memberRef(orgId, target), { ...other, role: next });
        tx.set(indexRef(target), { orgId, role: next });
        writeAudit(tx, orgId, { actor: actor(user, member), action: 'member.role_changed', target: other.email, details: { from: other.role, to: next } });
      });
      return { saved: true };
    },

    async removeMember(user, input) {
      const target = core.id(input?.uid, 'member');
      if (target === user.uid) fail('failed-precondition', 'Use Leave organization to remove yourself.');
      await db.runTransaction(async tx => {
        const { orgId, org, member } = await membership(tx, user, 'members.manage');
        const other = data(await tx.get(memberRef(orgId, target)));
        if (!other) fail('not-found', 'Member not found.');
        if (!core.canManage(member.role, other.role)) fail('permission-denied', 'Your role cannot remove this member.');
        await detachReviewer(tx, orgId, target);
        tx.delete(memberRef(orgId, target));
        tx.delete(indexRef(target));
        tx.set(orgRef(orgId), { ...stripId(org), memberCount: Math.max(0, (org.memberCount || 1) - 1), updatedAt: now() });
        writeAudit(tx, orgId, { actor: actor(user, member), action: 'member.removed', target: other.email, details: { role: other.role, releasedCalls: other.allocation || 0 } });
      });
      return { removed: true };
    },

    async leave(user) {
      await db.runTransaction(async tx => {
        const { orgId, org, member } = await membership(tx, user, 'org.view');
        if (member.role === 'owner') fail('failed-precondition', 'Transfer ownership to another member before leaving.');
        await detachReviewer(tx, orgId, user.uid);
        tx.delete(memberRef(orgId, user.uid));
        tx.delete(indexRef(user.uid));
        tx.set(orgRef(orgId), { ...stripId(org), memberCount: Math.max(0, (org.memberCount || 1) - 1), updatedAt: now() });
        writeAudit(tx, orgId, { actor: actor(user, member), action: 'member.left', target: user.email, details: { releasedCalls: member.allocation || 0 } });
      });
      return { left: true };
    },

    async transfer(user, input) {
      verified(user);
      const target = core.id(input?.uid, 'member');
      if (target === user.uid) fail('failed-precondition', 'Choose another member.');
      await db.runTransaction(async tx => {
        const { orgId, member } = await membership(tx, user, 'org.transfer');
        const other = data(await tx.get(memberRef(orgId, target)));
        if (!other) fail('not-found', 'Member not found.');
        tx.set(memberRef(orgId, target), { ...other, role: 'owner' });
        tx.set(indexRef(target), { orgId, role: 'owner' });
        tx.set(memberRef(orgId, user.uid), { ...member, role: 'admin' });
        tx.set(indexRef(user.uid), { orgId, role: 'admin' });
        writeAudit(tx, orgId, { actor: actor(user, member), action: 'org.transferred', target: other.email, details: { previousRole: other.role } });
      });
      return { saved: true };
    },

    async allocate(user, input) {
      const target = core.id(input?.uid, 'member');
      let result;
      await db.runTransaction(async tx => {
        const { orgId, org, member } = await membership(tx, user, 'quotas.manage');
        const snap = await tx.get(orgRef(orgId).collection('members').limit(core.LIMITS.maxSeats));
        const all = snap.docs.map(d => ({ uid: d.id, ...d.data() }));
        const other = all.find(m => m.uid === target);
        if (!other) fail('not-found', 'Member not found.');
        const othersTotal = all.filter(m => m.uid !== target).reduce((s, m) => s + (m.allocation || 0), 0);
        const calls = core.allocation(input?.calls, org.contract.monthlyCalls || 0, othersTotal);
        tx.set(memberRef(orgId, target), { ...stripUid(other), allocation: calls });
        writeAudit(tx, orgId, { actor: actor(user, member), action: 'quota.allocated', target: other.email, details: { from: other.allocation || 0, to: calls } });
        result = { allocation: calls, allocated: othersTotal + calls, contracted: org.contract.monthlyCalls || 0 };
      });
      return result;
    },

    async saveWhiteLabel(user, input) {
      const config = core.whiteLabel(input?.config);
      let entitled;
      await db.runTransaction(async tx => {
        const { orgId, org, member } = await membership(tx, user, 'whitelabel.manage');
        entitled = org.contract?.whiteLabel === true;
        tx.set(orgRef(orgId), { ...stripId(org), whiteLabel: { ...config, updatedAt: now(), updatedBy: user.uid, domainStatus: config.customDomain ? (org.whiteLabel?.customDomain === config.customDomain ? org.whiteLabel.domainStatus || 'unverified' : 'unverified') : 'none' }, updatedAt: now() });
        writeAudit(tx, orgId, { actor: actor(user, member), action: 'whitelabel.updated', target: config.brandName, details: { customDomain: config.customDomain || null } });
      });
      return { saved: true, entitled, contrast: core.contrast(config.primaryColor, config.accentColor) };
    },

    async audit(user, input) {
      const { orgId } = await db.runTransaction(tx => membership(tx, user, 'audit.view'));
      let q = orgRef(orgId).collection('audit').orderBy('at', 'desc').limit(26);
      if (input?.before !== undefined) {
        if (!Number.isSafeInteger(input.before)) fail('invalid-argument', 'Invalid page cursor.');
        q = orgRef(orgId).collection('audit').where('at', '<', input.before).orderBy('at', 'desc').limit(26);
      }
      const items = (await q.get()).docs.map(d => { const e = d.data(); return { id: d.id, at: e.at, actor: e.actor, action: e.action, target: e.target, details: e.details }; });
      return { items: items.slice(0, 25), more: items.length > 25 };
    },

    async usage(user) {
      const { orgId, org } = await db.runTransaction(tx => membership(tx, user, 'usage.view'));
      const snap = await orgRef(orgId).collection('members').limit(500).get();
      const m = month();
      const rows = await Promise.all(snap.docs.map(async d => {
        const member = d.data();
        let calls = null;
        try { calls = await usageFor(d.id, m); } catch { calls = null; }
        return { uid: d.id, email: member.email, role: member.role, allocation: member.allocation || 0, liveCalls: Number.isSafeInteger(calls) ? calls : null };
      }));
      const known = rows.filter(r => r.liveCalls !== null);
      return {
        month: m,
        source: 'FYNX API live environment request counters (successful calls this calendar month, UTC)',
        contractedCalls: org.contract.monthlyCalls || 0,
        allocatedCalls: rows.reduce((s, r) => s + r.allocation, 0),
        liveCalls: known.reduce((s, r) => s + r.liveCalls, 0),
        membersWithoutWorkspace: rows.length - known.length,
        rows
      };
    },

    async deleteOrg(user, input) {
      verified(user);
      await db.runTransaction(async tx => {
        const { orgId, org, member } = await membership(tx, user, 'org.delete');
        if (org.contract?.status === 'active') fail('failed-precondition', 'This organization has an active FYNX agreement. Contact FYNX to close it.');
        if (core.text(input?.confirmName, 80) !== org.settings.name) fail('invalid-argument', 'Type the organization name exactly to confirm.');
        const [membersSnap, open, shared] = await Promise.all([
          tx.get(orgRef(orgId).collection('members').limit(core.LIMITS.maxSeats)), openInvitesFor(tx, orgId),
          tx.get(reviews(orgId).limit(core.LIMITS.maxReviews))
        ]);
        for (const d of shared.docs) tx.delete(d.ref);
        const t = now();
        for (const d of membersSnap.docs) { tx.delete(memberRef(orgId, d.id)); tx.delete(indexRef(d.id)); }
        for (const d of open.docs) tx.set(invites().doc(d.id), { ...d.data(), status: 'revoked', closedAt: t });
        // The organization record and its audit log are kept (closed) until the audit retention period ends.
        tx.set(orgRef(orgId), { ...stripId(org), closed: true, closedAt: t, memberCount: 0, reviewCount: 0, whiteLabel: null, updatedAt: t });
        writeAudit(tx, orgId, { actor: actor(user, member), action: 'org.deleted', target: org.settings.name, details: { members: membersSnap.size } });
      });
      return { deleted: true };
    },

    // ----- FYNX owner administration -----
    async adminList(user) {
      if (!(await ownerOf(user.uid))) fail('permission-denied', 'FYNX owner access is required.');
      const snap = await orgs().orderBy('createdAt', 'desc').limit(200).get();
      return { items: snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(o => !o.closed).map(o => ({ id: o.id, name: o.settings?.name, firmType: o.settings?.firmType, website: o.settings?.website || '', memberCount: o.memberCount || 0, createdAt: o.createdAt, contract: o.contract, whiteLabelDomain: o.whiteLabel?.customDomain || '' })) };
    },

    async adminContract(user, input) {
      if (!(await ownerOf(user.uid))) fail('permission-denied', 'FYNX owner access is required.');
      const orgId = core.id(input?.orgId, 'organization'), next = core.contract(input?.contract);
      await db.runTransaction(async tx => {
        const org = data(await tx.get(orgRef(orgId)));
        if (!org || org.closed) fail('not-found', 'Organization not found.');
        const snap = await tx.get(orgRef(orgId).collection('members').limit(core.LIMITS.maxSeats));
        const allocated = snap.docs.reduce((s, d) => s + (d.data().allocation || 0), 0);
        if (next.seats < (org.memberCount || 0)) fail('failed-precondition', `The organization has ${org.memberCount} members; seats cannot be lower.`);
        if (next.monthlyCalls < allocated) fail('failed-precondition', `${allocated.toLocaleString('en-US')} calls are allocated to members; ask the organization to lower allocations first.`);
        tx.set(orgRef(orgId), { ...org, contract: { ...next, updatedAt: now(), updatedBy: user.uid }, updatedAt: now() });
        writeAudit(tx, orgId, { actor: { uid: user.uid, email: user.email || '', role: 'fynx' }, action: 'contract.updated', details: { status: next.status, seats: next.seats, monthlyCalls: next.monthlyCalls, rps: next.rps, whiteLabel: next.whiteLabel } });
      });
      return { saved: true };
    }
  };

  async function handle(user, input) {
    if (!user?.uid) fail('unauthenticated', 'Sign in to use FYNX Enterprise.');
    if (user.disabled) fail('permission-denied', 'Account disabled.');
    const action = input?.action;
    if (!ACTIONS.includes(action)) fail('invalid-argument', 'Unknown organization action.');
    await throttle(user.uid);
    if (REVIEW_ACTIONS.includes(action)) return committee(user, input);
    return actions[action](user, input || {});
  }
  return { handle, ACTIONS };
}
function stripId(org) { const { id, ...rest } = org; return rest; }
function stripUid(member) { return member; }

module.exports = { createEnterpriseService, CONSOLE_ACTIONS, REVIEW_ACTIONS, ACTIONS };
