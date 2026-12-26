'use strict';
// The Enterprise deploy permission check must test Secret Manager permissions on the MAILGUN_API_KEY secret
// (where they are granted, least privilege) and the other permissions on the project.
const test = require('node:test'), assert = require('node:assert/strict');
const deploy = require('../.github/scripts/fynx-enterprise-deploy.cjs');

function fakeGcp({ project = deploy.PERMS, secret = deploy.SECRET_PERMS, secretStatus = 200 } = {}) {
  const calls = [];
  const fetcher = async (url, init) => {
    const asked = JSON.parse(init.body).permissions;
    calls.push({ url, asked });
    if (url.startsWith('https://cloudresourcemanager.googleapis.com/v1/projects/fynx-c7a28:testIamPermissions')) {
      return { ok: true, status: 200, json: async () => ({ permissions: asked.filter(p => project.includes(p)) }) };
    }
    if (url === 'https://secretmanager.googleapis.com/v1/projects/fynx-c7a28/secrets/MAILGUN_API_KEY:testIamPermissions') {
      if (secretStatus !== 200) return { ok: false, status: secretStatus, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({ permissions: asked.filter(p => secret.includes(p)) }) };
    }
    throw new Error('unexpected URL ' + url);
  };
  return { fetcher, calls };
}
async function check(opts) {
  const { fetcher, calls } = fakeGcp(opts);
  const log = console.log; console.log = () => {};
  const prev = process.exitCode;
  try { const missing = await deploy.permissions(fetcher); const failed = process.exitCode === 1; return { missing, failed, calls }; }
  finally { console.log = log; process.exitCode = prev; }
}

test('secret-level Secret Manager Admin on MAILGUN_API_KEY passes, with no project-wide secret permissions', async () => {
  const r = await check({ project: deploy.PERMS, secret: deploy.SECRET_PERMS });
  assert.deepEqual(r.missing, []);
  assert.equal(r.failed, false);
  const projectCall = r.calls.find(c => c.url.includes('cloudresourcemanager'));
  assert.ok(projectCall.asked.every(p => !p.startsWith('secretmanager.')), 'secret permissions must not be tested on the project');
  assert.deepEqual(r.calls.find(c => c.url.includes('secretmanager')).asked, deploy.SECRET_PERMS);
});

test('missing secret permissions still fail the check and name the secret', async () => {
  const r = await check({ secret: ['secretmanager.secrets.get'] });
  assert.equal(r.failed, true);
  assert.deepEqual(r.missing, ['secretmanager.versions.list', 'secretmanager.secrets.getIamPolicy', 'secretmanager.secrets.setIamPolicy'].map(p => `${p} (on secret MAILGUN_API_KEY)`));
});

test('missing project permissions still fail the check', async () => {
  const r = await check({ project: deploy.PERMS.filter(p => p !== 'cloudfunctions.functions.create') });
  assert.equal(r.failed, true);
  assert.deepEqual(r.missing, ['cloudfunctions.functions.create']);
});

test('no access to the secret (403/404) fails the check instead of passing', async () => {
  for (const status of [403, 404]) {
    const r = await check({ secretStatus: status });
    assert.equal(r.failed, true);
    assert.equal(r.missing.length, deploy.SECRET_PERMS.length);
  }
});

test('committee reviews are packaged under the existing authenticated callable only', () => {
  const files = deploy.closure();
  for (const file of ['enterprise-api.cjs', 'enterprise-core.cjs', 'enterprise-service.cjs']) {
    assert.ok(files.includes(file), 'Missing enterprise module ' + file);
  }
  assert.deepEqual(deploy.FUNCTIONS, ['enterpriseConsole', 'enterpriseInquiry']);
  assert.ok(!files.some(f => /\.test\.cjs$|test-support\//.test(f)));
});
