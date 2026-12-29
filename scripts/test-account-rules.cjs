'use strict';
// Run with the local Firebase Firestore and Storage emulators for demo-fynx-builder.
// This test only uses synthetic identities and intentionally fails without both emulators.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const { doc, getDoc, setDoc, updateDoc, deleteDoc, deleteField, serverTimestamp, writeBatch } = require('firebase/firestore');
const { ref, uploadBytes, getMetadata, deleteObject, listAll } = require('firebase/storage');

function localEmulator(service, variable) {
  const match = /^(127\.0\.0\.1|localhost):(\d+)$/.exec(process.env[variable] || '');
  assert.ok(match, 'Start the local ' + service + ' emulator first.');
  const rules = fs.readFileSync(path.join(__dirname, '../backend/rules/' + service + '.rules'), 'utf8');
  return { host: match[1], port: Number(match[2]), rules };
}

let env;
test.before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-fynx-builder',
    firestore: localEmulator('firestore', 'FIRESTORE_EMULATOR_HOST'),
    storage: localEmulator('storage', 'FIREBASE_STORAGE_EMULATOR_HOST')
  });
});
test.after(async () => { if (env) await env.cleanup(); });

function account(uid, claims = {}) {
  return env.authenticatedContext(uid, { email: uid + '@example.invalid', email_verified: true, ...claims });
}
const seed = (key, data) => env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), key), data));

test('account bootstrap supports current and legacy fields, never granting identity or verification', async () => {
  const db = account('alex').firestore();
  const profile = doc(db, 'users/alex');
  const fields = { uid: 'alex', email: 'alex@example.invalid', modelVersion: 2, createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(), lastSeenAt: serverTimestamp() };
  for (const extra of [{uid: 'taylor'}, {email: 'taylor@example.invalid'}, {admin: true}, {kycStatus: 'verified'},
    {kycStatus: 'not_started', kycVerifiedAt: serverTimestamp()}, {twoFactorEnabled: true}, {role: 'admin'}]) {
    await assertFails(setDoc(profile, {...fields, ...extra}));
  }
  await assertSucceeds(setDoc(profile, fields, {merge: true}));
  await assertSucceeds(setDoc(profile, {...fields, displayName: 'Alex'}, {merge: true}));
  await assertFails(updateDoc(profile, {uid: deleteField()}));
  await assertFails(updateDoc(profile, {email: 'taylor@example.invalid'}));
  await assertFails(updateDoc(profile, {twoFactorEnabled: false}));
  await assertFails(updateDoc(profile, {kycStatus: 'verified'}));
  await assertFails(updateDoc(profile, {admin: true}));
  await assertFails(deleteDoc(profile));
  const other = account('taylor').firestore();
  await assertFails(getDoc(doc(other, profile.path)));
  await assertFails(updateDoc(doc(other, profile.path), {displayName: 'Taylor'}));
  await assertSucceeds(setDoc(doc(other, 'users/taylor'), {
    uid: 'taylor', email: 'taylor@example.invalid', displayName: 'Taylor', provider: 'email',
    nickname: '', country: '', createdAt: serverTimestamp(), kycStatus: 'not_started',
    kycProvider: '', kycSessionId: '', kycSubmittedAt: null, kycVerifiedAt: null, kycRejectionReason: '',
    twoFactorEnabled: false, loginAlertsEnabled: false, backupCodesGeneratedAt: null,
    activeSessions: 0, lastSecurityUpdate: serverTimestamp()
  }));
});

test('security preferences permit alerts and session counts while preserving server-managed MFA', async () => {
  const db = account('alex').firestore();
  const web = doc(db, 'users/alex/account/security');
  await assertSucceeds(setDoc(web, {loginAlerts: true, verificationAlertSentAt: null, createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(), twoFactor: {status: 'activation_pending', enrolledAt: null, method: null}}));
  await assertSucceeds(updateDoc(web, {loginAlerts: false, verificationAlertSentAt: serverTimestamp()}));
  await assertFails(updateDoc(web, {loginAlerts: 'yes'}));
  await assertFails(updateDoc(web, {'twoFactor.status': 'enabled'}));
  await assertFails(updateDoc(web, {backupCodeHashes: []}));
  const legacy = doc(db, 'users/alex/security/settings');
  await assertFails(setDoc(legacy, {twoFactorEnabled: true, loginAlertsEnabled: true}));
  await assertSucceeds(setDoc(legacy, {twoFactorEnabled: false, twoFactorSecret: '', loginAlertsEnabled: false,
    backupCodesGeneratedAt: null, activeSessions: 0, createdAt: serverTimestamp(), lastSecurityUpdate: serverTimestamp()}));
  await seed(legacy.path, {twoFactorEnabled: true, loginAlertsEnabled: true, activeSessions: 1});
  await assertSucceeds(updateDoc(legacy, {activeSessions: 2, loginAlertsEnabled: false, lastSecurityUpdate: serverTimestamp()}));
  await assertFails(updateDoc(legacy, {twoFactorEnabled: false}));
  await assertFails(updateDoc(legacy, {twoFactorEnabled: deleteField()}));
  await assertFails(updateDoc(legacy, {backupCodeHashes: []}));
  await assertFails(deleteDoc(legacy));
  assert.equal((await getDoc(legacy)).data().twoFactorEnabled, true);
  await assertFails(getDoc(doc(account('taylor').firestore(), legacy.path)));
});

test('both session schemas allow web logout-all without allowing changes to identity or arbitrary fields', async () => {
  const db = account('alex').firestore();
  const web = doc(db, 'users/alex/sessions/web');
  const legacy = doc(db, 'users/alex/sessions/legacy');
  const current = {sessionId: 'web', status: 'active', userAgent: 'Browser', platform: 'iOS',
    language: 'en', timezone: 'UTC', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), lastActiveAt: serverTimestamp()};
  await assertFails(setDoc(web, {...current, sessionId: 'other'}));
  await assertSucceeds(setDoc(web, current));
  await assertSucceeds(setDoc(web, current, {merge: true}));
  await assertSucceeds(setDoc(legacy, {userId: 'alex', device: 'Phone', browser: 'Mobile', ip: '', location: '',
    createdAt: serverTimestamp(), lastActive: serverTimestamp(), isCurrent: true}));
  const batch = writeBatch(db);
  for (const key of [web, legacy]) batch.update(key, {status: 'revoked', updatedAt: serverTimestamp(), revokedAt: serverTimestamp()});
  await assertSucceeds(batch.commit());
  await assertFails(updateDoc(web, {status: 'unknown'}));
  await assertFails(updateDoc(web, {sessionId: 'other'}));
  await assertFails(updateDoc(web, {userAgent: 42}));
  await assertFails(updateDoc(legacy, {userId: 'taylor'}));
  await assertFails(updateDoc(legacy, {extra: true}));
  await assertFails(setDoc(legacy, {sessionId: 'legacy', status: 'active'}));
  await assertFails(deleteDoc(doc(account('taylor').firestore(), web.path)));
  await assertSucceeds(deleteDoc(web));
});

test('client admin claims grant only specified operations, with no access to server-only records', async () => {
  const db = account('manager', {admin: true}).firestore();
  await assertSucceeds(getDoc(doc(db, 'users/alex')));
  await assertFails(getDoc(doc(account('viewer').firestore(), 'users/alex')));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'users/alex')));
  await assertFails(getDoc(doc(db, 'users/alex/account/security')));
  await assertFails(updateDoc(doc(db, 'users/alex/security/settings'), {twoFactorEnabled: false}));
  for (const key of ['fynxConsumerLive', 'fynxAccountMemberships', 'intelligenceEntitlements', 'fynxDevelopers',
    'funded_mfa_private', 'funded_mfa_sessions', 'unknown']) {
    const record = doc(db, key + '/alex');
    await assertFails(getDoc(record));
    await assertFails(setDoc(record, {active: true}));
  }
});

const upload = (storage, key, contentType, size = 32) => uploadBytes(ref(storage, key), new Uint8Array(size), {contentType});

test('website profile uploads are owner-only, typed and bounded', async () => {
  const own = account('alex').storage(), other = account('taylor').storage();
  const key = 'users/alex/profile/photo.jpg';
  await assertSucceeds(upload(own, key, 'image/jpeg'));
  await assertSucceeds(getMetadata(ref(own, key)));
  await assertFails(getMetadata(ref(other, key)));
  await assertFails(upload(other, key, 'image/jpeg'));
  await assertFails(upload(own, key, 'text/html'));
  await assertFails(upload(own, key, 'image/svg+xml'));
  await assertFails(upload(own, key, 'image/png', 5 * 1024 * 1024));
  await assertFails(deleteObject(ref(other, key)));
  await assertSucceeds(deleteObject(ref(own, key)));
  await assertFails(upload(own, 'unknown/path.jpg', 'image/jpeg'));
});

test('native avatars remain visible to signed-in users but only the owner may write them', async () => {
  const own = account('alex').storage(), other = account('taylor').storage();
  const key = 'user_avatars/alex.jpg';
  await assertSucceeds(upload(own, key, 'application/octet-stream'));
  await assertSucceeds(upload(own, key, 'image/jpeg'));
  await assertSucceeds(getMetadata(ref(other, key)));
  await assertFails(getMetadata(ref(env.unauthenticatedContext().storage(), key)));
  await assertFails(listAll(ref(other, 'user_avatars')));
  await assertFails(upload(other, key, 'image/jpeg'));
  await assertFails(deleteObject(ref(other, key)));
  await assertSucceeds(deleteObject(ref(own, key)));
});

test('room members can upload and read media without replacing or deleting it', async () => {
  const own = account('alex').storage(), other = account('taylor').storage();
  await seed('rooms/sample/members/alex', {role: 'member'});
  for (const [file, type] of [['images/sample/photo.jpg', 'application/octet-stream'], ['videos/sample/video.mp4', 'video/mp4'],
    ['audio/sample/clip.m4a', 'audio/m4a']]) {
    const key = 'chat_media/' + file;
    await assertFails(upload(other, key, type));
    await assertSucceeds(upload(own, key, type));
    await assertSucceeds(getMetadata(ref(own, key)));
    await assertFails(getMetadata(ref(other, key)));
    await assertFails(upload(own, key, type));
    await assertFails(deleteObject(ref(own, key)));
  }
  await assertFails(upload(own, 'chat_media/images/sample/file.jpg', 'text/html'));
  await assertFails(upload(own, 'chat_media/images/different/photo.jpg', 'image/jpeg'));
});
