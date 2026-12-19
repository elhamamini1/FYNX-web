#!/usr/bin/env node
// FYNX Enterprise deploy helper, used by .github/workflows/deploy-fynx-enterprise.yml.
//
//   permissions  Lists the Google Cloud permissions the deploy account is missing (read-only).
//   bundle       Builds .deploy-enterprise/ with ONLY enterpriseConsole and enterpriseInquiry.
//   verify       Calls both deployed endpoints without signing in and checks the expected refusals.
//
// The bundle is a separate Firebase "codebase" (fynx-enterprise), so the Firebase CLI never
// considers any existing FYNX function for update or deletion.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { closure: dataClosure } = require('./fynx-data-deploy.cjs');

const PROJECT = process.env.PROJECT_ID || 'fynx-c7a28';
const REGION = 'us-central1';
const ROOT = path.resolve(__dirname, '../..');
const BACKEND = path.join(ROOT, 'backend');
const OUT = path.join(ROOT, '.deploy-enterprise');
const FUNCTIONS = ['enterpriseConsole', 'enterpriseInquiry'];
const ENTRY = 'enterprise-api.cjs';

// Project-level permissions, tested on the project.
const PERMS = [
  'cloudfunctions.functions.create', 'cloudfunctions.functions.update', 'cloudfunctions.functions.get',
  'cloudfunctions.functions.list', 'cloudfunctions.functions.setIamPolicy', 'cloudfunctions.functions.getIamPolicy',
  'cloudfunctions.operations.get', 'iam.serviceAccounts.actAs', 'serviceusage.services.get', 'firebase.projects.get'
];
// enterpriseInquiry binds the existing MAILGUN_API_KEY secret. The Firebase CLI reads the secret, lists its
// versions to pin the latest one, and grants the function's runtime account access to it. These permissions are
// granted on that one secret (least privilege), so they must be tested on the secret, not on the project:
// a project-level testIamPermissions call never sees a role granted on a single secret.
const SECRET = 'MAILGUN_API_KEY';
const SECRET_PERMS = ['secretmanager.secrets.get', 'secretmanager.versions.list', 'secretmanager.secrets.getIamPolicy', 'secretmanager.secrets.setIamPolicy'];
const ROLE_HINT = {
  cloudfunctions: 'Cloud Functions Admin (roles/cloudfunctions.admin)',
  iam: 'Service Account User (roles/iam.serviceAccountUser)',
  serviceusage: 'Service Usage Consumer (roles/serviceusage.serviceUsageConsumer)',
  firebase: 'Firebase Viewer (roles/firebase.viewer)',
  secretmanager: 'Secret Manager Admin on the MAILGUN_API_KEY secret (roles/secretmanager.admin)'
};

// Returns the subset of `wanted` the caller holds on `url` (a testIamPermissions endpoint).
async function granted(url, wanted, fetcher = fetch) {
  const r = await fetcher(url, {
    method: 'POST', headers: { Authorization: `Bearer ${process.env.ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ permissions: wanted })
  });
  if (!r.ok) throw new Error(`testIamPermissions HTTP ${r.status} for ${url.replace(/^https:\/\/([^/]+).*$/, '$1')}`);
  return new Set((await r.json()).permissions || []);
}

async function permissions(fetcher = fetch) {
  const projectHave = await granted(`https://cloudresourcemanager.googleapis.com/v1/projects/${PROJECT}:testIamPermissions`, PERMS, fetcher);
  // A missing secret or no access at all returns 404/403 here; report it as missing secret access instead of crashing.
  let secretHave = new Set(), secretNote = '';
  try { secretHave = await granted(`https://secretmanager.googleapis.com/v1/projects/${PROJECT}/secrets/${SECRET}:testIamPermissions`, SECRET_PERMS, fetcher); }
  catch (e) { secretNote = e.message; }
  const missing = [...PERMS.filter(p => !projectHave.has(p)), ...SECRET_PERMS.filter(p => !secretHave.has(p)).map(p => `${p} (on secret ${SECRET})`)];
  const lines = [`Deploy account: ${process.env.SERVICE_ACCOUNT || '(unknown)'}`, `Checked ${PERMS.length} project permissions and ${SECRET_PERMS.length} permissions on secret ${SECRET}; missing ${missing.length}.`];
  if (secretNote) lines.push(`Secret check: ${secretNote} (the secret may not exist, or the deploy account has no role on it).`);
  if (missing.length) {
    const roles = [...new Set(missing.map(p => ROLE_HINT[p.split('.')[0]]))];
    lines.push('', 'Missing permissions:', ...missing.map(p => `  - ${p}`), '', 'Grant these roles to the deploy account in Google Cloud IAM (project fynx-c7a28):', ...roles.map(x => `  - ${x}`));
  }
  const text = lines.join('\n');
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '### FYNX Enterprise deploy permissions\n```\n' + text + '\n```\n');
  if (missing.length) process.exitCode = 1;
  return missing;
}

function closure() { return dataClosure(ENTRY); }

function bundle() {
  fs.rmSync(OUT, { recursive: true, force: true });
  const fnDir = path.join(OUT, 'functions');
  const files = closure();
  for (const f of files) { const dest = path.join(fnDir, f); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(path.join(BACKEND, f), dest); }
  for (const f of ['package.json', 'package-lock.json']) fs.copyFileSync(path.join(BACKEND, f), path.join(fnDir, f));
  const pkg = JSON.parse(fs.readFileSync(path.join(fnDir, 'package.json'), 'utf8'));
  pkg.main = 'index.js';
  fs.writeFileSync(path.join(fnDir, 'package.json'), JSON.stringify(pkg, null, 2) + '\n');
  fs.writeFileSync(path.join(fnDir, 'index.js'),
    "'use strict';\n// Generated by .github/scripts/fynx-enterprise-deploy.cjs. Exports only FYNX Enterprise functions.\n" +
    "const admin = require('firebase-admin');\nif (!admin.apps.length) admin.initializeApp();\n" +
    `const api = require('./${ENTRY}');\n` + FUNCTIONS.map(n => `exports.${n} = api.${n};`).join('\n') + '\n');
  fs.writeFileSync(path.join(OUT, 'firebase.json'), JSON.stringify({ functions: [{ source: 'functions', codebase: 'fynx-enterprise', runtime: 'nodejs22' }] }, null, 2) + '\n');
  fs.writeFileSync(path.join(OUT, '.firebaserc'), JSON.stringify({ projects: { default: PROJECT } }, null, 2) + '\n');
  const only = FUNCTIONS.map(n => `functions:fynx-enterprise:${n}`).join(',');
  console.log(`Bundled ${files.length} files: ${files.join(', ')}`);
  console.log('only=' + only);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'only=' + only + '\n');
}

async function verify() {
  const base = `https://${REGION}-${PROJECT}.cloudfunctions.net/`;
  const origin = 'https://www.fynxfinanceworld.com';
  const checks = [
    // Signed-out console call must be refused as unauthenticated (proves the function runs and checks sign-in).
    ['enterpriseConsole rejects signed-out callers', () => fetch(base + 'enterpriseConsole', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: { action: 'bootstrap' } }) }),
      async r => r.status === 401 && /UNAUTHENTICATED/.test(JSON.stringify(await r.json()))],
    // Browser preflight from the website is allowed.
    ['enterpriseInquiry allows the website', () => fetch(base + 'enterpriseInquiry', { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'POST' } }),
      async r => r.status === 204 && r.headers.get('access-control-allow-origin') === origin],
    // An empty form is rejected by validation, so no email is sent by this check.
    ['enterpriseInquiry validates input', () => fetch(base + 'enterpriseInquiry', { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: '{}' }),
      async r => r.status === 422]
  ];
  let failed = 0;
  for (const [name, call, ok] of checks) {
    let pass = false, info = '';
    for (let i = 0; i < 6 && !pass; i++) {
      try { const r = await call(); info = 'HTTP ' + r.status; pass = await ok(r); } catch (e) { info = e.name; }
      if (!pass) await new Promise(res => setTimeout(res, 10000));
    }
    console.log(`${pass ? 'PASS' : 'FAIL'} ${name} (${info})`);
    if (!pass) failed += 1;
  }
  if (failed) process.exit(1);
}

if (require.main === module) {
  const run = { permissions, bundle, verify }[process.argv[2]];
  if (!run) { console.error('Usage: permissions | bundle | verify'); process.exit(2); }
  Promise.resolve().then(run).catch(e => { console.error(e.message); process.exit(1); });
}

module.exports = { closure, FUNCTIONS, permissions, PERMS, SECRET_PERMS };
