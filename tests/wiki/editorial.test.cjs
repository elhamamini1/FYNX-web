'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {generateKeyPairSync} = require('node:crypto');
const {assess, review, signDecision, auditRelease} = require('../../lib/wiki/editorial.cjs');

const staff = {}, keys = {};
for (const role of ['editor','reviewer','publisher']) {
  const {publicKey, privateKey} = generateKeyPairSync('ed25519');
  keys[role] = privateKey;
  staff[role] = {role, name:'Test ' + role, publicKey:publicKey.export({type:'spki', format:'pem'})};
}
const draft = {id:'test-article', revision:1, author:'Test editor', updatedAt:'2022-01-02T00:00:00Z', sourceCheckedAt:'2022-01-02'};
const sign = (log, action, by, article = draft, days = 90) =>
  [...log, signDecision(article, log, {action, by, reason:'Test decision', days}, keys[by])];
const checked = sign([], 'verify', 'editor');
const approved = sign(checked, 'approve', 'reviewer');
const released = sign(approved, 'publish', 'publisher');

test('pre-merge audit rejects truncated history and silent removal of a live concept', () => {
  const logs = new Map([[draft.id, released]]);
  const live = new Map([[draft.id, assess(draft, released, staff)]]);
  const edited = new Map([[draft.id, {status:'draft'}]]);
  assert.throws(() => auditRelease('0\t1\tlog\0', logs, live), /append-only/);
  assert.throws(() => auditRelease('1\t0\tlog\0', logs, new Map()), /missing record/);
  assert.throws(() => auditRelease('', logs, edited), /replacement/);
  assert.doesNotThrow(() => auditRelease('1\t0\tlog\0', logs, live));
  logs.set(draft.id, sign(released, 'withdraw', 'publisher'));
  assert.doesNotThrow(() => auditRelease('1\t0\tlog\0', logs, edited));
});

test('unsigned JSON can neither set its own review status nor choose a log outside the log directory', () => {
  assert.deepEqual(review({...draft, status:'published', reviewer:'Paper'}), {status:'draft', history:[]});
  assert.throws(() => review({...draft, id:'../escape'}), /invalid article id/);
});

test('a release requires verification, editorial approval and a publisher for a single revision', () => {
  assert.equal(assess(draft, checked, staff).status, 'verified');
  assert.equal(assess(draft, approved, staff).status, 'approved');
  const state = assess(draft, released, staff);
  assert.equal(state.status, 'published');
  assert.equal(state.reviewer, 'Test reviewer');
  assert.equal(state.publishedAt, released.at(-1).at);
  assert.equal(Date.parse(state.nextReviewAt) - Date.parse(state.publishedAt), 90 * 86400000);
  assert.throws(() => assess(draft, sign(checked, 'publish', 'publisher'), staff), /cannot publish/);
  assert.throws(() => assess(draft, sign(approved, 'publish', 'publisher', draft, 366), staff), /interval/);
});

test('unknown identities, role violations, reused keys, false authorship and stale checks fail closed', () => {
  assert.throws(() => assess(draft, released, {}), /untrusted/);
  assert.throws(() => assess(draft, sign(checked, 'approve', 'editor'), staff), /wrong role/);
  assert.throws(() => assess(draft, checked, {...staff, extra:{...staff.editor, name:'Extra'}}), /distinct/);
  const wrongKey = signDecision(draft, checked, {action:'approve', by:'reviewer', reason:'Test'}, keys.editor);
  assert.throws(() => assess(draft, [...checked, wrongKey], staff), /signature/);
  const self = {...draft, author:'Test reviewer'};
  assert.throws(() => assess(self, sign(sign([], 'verify', 'editor', self), 'approve', 'reviewer', self), staff), /author/);
  const future = {...draft, sourceCheckedAt:'2999-01-01'};
  assert.throws(() => assess(future, sign([], 'verify', 'editor', future), staff), /predates/);
  assert.throws(() => assess(draft, checked, staff, 0), /date/);
});

test('detached decisions, tampered notes and changed content cannot reuse approvals', () => {
  assert.throws(() => assess(draft, released.slice(1), staff), /broken history/);
  assert.throws(() => assess(draft, [{...checked[0], reason:'New note'}], staff), /signature/);
  assert.throws(() => assess({...draft, id:'another'}, released, staff), /concept/);
  assert.throws(() => assess({...draft, title:'Changed'}, released, staff), /new revision/);
  assert.throws(() => assess(draft, sign(approved, 'publish', 'publisher', {...draft, title:'Changed'}), staff), /changed/);
});

test('rejected and withdrawn revisions stay out of release, replacements need a fresh review', () => {
  const rejected = sign(checked, 'reject', 'reviewer');
  assert.equal(assess(draft, rejected, staff).status, 'rejected');
  assert.throws(() => assess(draft, sign(rejected, 'approve', 'reviewer'), staff), /cannot approve/);
  const withdrawn = sign(released, 'withdraw', 'publisher');
  assert.equal(assess(draft, withdrawn, staff).status, 'withdrawn');
  const corrected = {...draft, revision:2};
  assert.equal(assess(corrected, withdrawn, staff).status, 'draft');
  const newCheck = sign(withdrawn, 'verify', 'editor', corrected);
  const reapproved = sign(newCheck, 'approve', 'reviewer', corrected);
  const replacement = sign(reapproved, 'publish', 'publisher', corrected);
  const state = assess(corrected, replacement, staff);
  assert.equal(state.status, 'published');
  assert.deepEqual(state.history.map(r => r.revision), [1,2]);
  assert.equal(state.publishedAt, released.at(-1).at);
});
