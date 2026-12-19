#!/usr/bin/env node
// FYNX Data deploy helper, used by .github/workflows/deploy-fynx-data.yml.
//
//   permissions  Lists the Google Cloud permissions the deploy account is missing (read-only).
//   bundle       Builds .deploy-data/ with ONLY the FYNX Data functions and their required files.
//   verify       Calls the deployed endpoints and the hosting site.
//
// The bundle is a separate Firebase "codebase" (fynx-data), so the Firebase CLI never
// considers any existing FYNX function for update or deletion.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const PROJECT = process.env.PROJECT_ID || 'fynx-c7a28';
const REGION = 'us-central1';
const ROOT = path.resolve(__dirname, '../..');
const BACKEND = path.join(ROOT, 'backend');
const OUT = path.join(ROOT, '.deploy-data');
const INCLUDE_FX = process.env.INCLUDE_FX === 'true';
const TARGET = process.env.TARGET || 'all'; // all | functions | hosting
const FUNCTIONS = ['fynxDataCatalog', 'fynxDataStatus', ...(INCLUDE_FX ? ['fynxDataFx'] : [])];

const RUNTIME_SA = 'fynx-c7a28@appspot.gserviceaccount.com'; // must match backend/data/service.cjs
const SECRET = 'TWELVEDATA_API_KEY';

// Each permission is tested on the narrowest resource it applies to, so a role granted
// only on one service account or one secret is recognised.
const PROJECT_PERMS = {
  hosting: ['firebasehosting.sites.get', 'firebasehosting.sites.create', 'firebasehosting.sites.update'],
  functions: [
    'cloudfunctions.functions.create', 'cloudfunctions.functions.update', 'cloudfunctions.functions.get',
    'cloudfunctions.functions.list', 'cloudfunctions.functions.setIamPolicy', 'cloudfunctions.functions.getIamPolicy',
    'cloudfunctions.operations.get', 'serviceusage.services.get', 'firebase.projects.get'
  ]
};
const ROLE_HINT = {
  firebasehosting: 'Firebase Hosting Admin (roles/firebasehosting.admin) on the project',
  cloudfunctions: 'Cloud Functions Admin (roles/cloudfunctions.admin) on the project',
  serviceusage: 'Service Usage Consumer (roles/serviceusage.serviceUsageConsumer) on the project',
  firebase: 'Firebase Viewer (roles/firebase.viewer) on the project'
};

async function testPerms(url, permissions) {
  const r = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${process.env.ACCESS_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ permissions }) });
  if (r.status === 404) return { notFound: true, have: new Set() };
  if (!r.ok) throw new Error(`testIamPermissions ${url} HTTP ${r.status}`);
  return { have: new Set((await r.json()).permissions || []) };
}

async function permissions() {
  const lines = [`Deploy account: ${process.env.SERVICE_ACCOUNT || '(unknown)'}`, `Runtime account: ${RUNTIME_SA}`, ''];
  const fixes = [];
  let missingCount = 0, total = 0;
  const report = (scope, want, have, fix) => {
    total += want.length;
    const missing = want.filter(p => !have.has(p));
    missingCount += missing.length;
    lines.push(`${missing.length ? 'MISSING' : 'OK     '} ${scope}: ${want.length - missing.length}/${want.length}${missing.length ? ' (missing ' + missing.join(', ') + ')' : ''}`);
    if (missing.length) fixes.push(...(fix ? [fix] : missing.map(p => ROLE_HINT[p.split('.')[0]])));
  };

  const projectWant = [...(TARGET !== 'functions' ? PROJECT_PERMS.hosting : []), ...(TARGET !== 'hosting' ? PROJECT_PERMS.functions : [])];
  const proj = await testPerms(`https://cloudresourcemanager.googleapis.com/v1/projects/${PROJECT}:testIamPermissions`, projectWant);
  report(`project ${PROJECT}`, projectWant, proj.have);

  if (TARGET !== 'hosting') {
    const sa = await testPerms(`https://iam.googleapis.com/v1/projects/${PROJECT}/serviceAccounts/${encodeURIComponent(RUNTIME_SA)}:testIamPermissions`, ['iam.serviceAccounts.actAs']);
    report(`service account ${RUNTIME_SA}`, ['iam.serviceAccounts.actAs'], sa.have,
      `Service Account User (roles/iam.serviceAccountUser) on ${RUNTIME_SA} only`);
  }

  if (TARGET !== 'hosting' && INCLUDE_FX) {
    const base = `https://secretmanager.googleapis.com/v1/projects/${PROJECT}/secrets/${SECRET}`;
    const read = ['secretmanager.secrets.get', 'secretmanager.secrets.getIamPolicy', 'secretmanager.versions.list'];
    const sec = await testPerms(`${base}:testIamPermissions`, [...read, 'secretmanager.secrets.setIamPolicy']);
    if (sec.notFound) { lines.push(`MISSING secret ${SECRET}: not found (or not visible to the deploy account)`); missingCount += 1; fixes.push(`Create the ${SECRET} secret, then grant Secret Manager Viewer on it`); }
    else {
      report(`secret ${SECRET}`, read, sec.have, `Secret Manager Viewer (roles/secretmanager.viewer) on the ${SECRET} secret only`);
      // The Firebase CLI only changes the secret's policy when the runtime account lacks access.
      let bound = false;
      if (sec.have.has('secretmanager.secrets.getIamPolicy')) {
        const r = await fetch(`${base}:getIamPolicy`, { headers: { Authorization: `Bearer ${process.env.ACCESS_TOKEN}` } });
        if (r.ok) bound = ((await r.json()).bindings || []).some(b => ['roles/secretmanager.secretAccessor', 'roles/secretmanager.admin'].includes(b.role) && (b.members || []).includes(`serviceAccount:${RUNTIME_SA}`));
      }
      if (bound) lines.push(`OK      secret ${SECRET}: runtime account already has Secret Accessor`);
      else if (sec.have.has('secretmanager.secrets.setIamPolicy')) lines.push(`OK      secret ${SECRET}: deploy can grant Secret Accessor to the runtime account`);
      else { lines.push(`MISSING secret ${SECRET}: runtime account has no Secret Accessor`); missingCount += 1; fixes.push(`Secret Manager Secret Accessor (roles/secretmanager.secretAccessor) for ${RUNTIME_SA} on the ${SECRET} secret only`); }
    }
  }

  lines.splice(3, 0, `Checked ${total} permissions; ${missingCount} issue(s) to fix.`, '');
  if (fixes.length) lines.push('', 'Grant (narrowest scope shown):', ...[...new Set(fixes)].map(x => `  - ${x}`));
  const text = lines.join('\n');
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '### FYNX Data deploy permissions\n```\n' + text + '\n```\n');
  if (missingCount) process.exit(1);
}

// Files required by an entry, following ./ and ../ requires that stay inside backend/.
function closure(entry) {
  const seen = new Set(), stack = [entry], missing = [];
  while (stack.length) {
    const rel = stack.pop();
    if (seen.has(rel)) continue;
    const abs = path.join(BACKEND, rel);
    if (!abs.startsWith(BACKEND + path.sep)) throw new Error(`Require escapes backend/: ${rel}`);
    if (!fs.existsSync(abs)) { missing.push(rel); continue; }
    seen.add(rel);
    const code = fs.readFileSync(abs, 'utf8');
    for (const m of code.matchAll(/require\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g)) {
      let target = path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[1]));
      if (!path.extname(target)) target += fs.existsSync(path.join(BACKEND, target + '.cjs')) ? '.cjs' : '.js';
      stack.push(target);
    }
  }
  if (missing.length) throw new Error('Missing required files: ' + missing.join(', '));
  return [...seen].sort();
}

function bundle() {
  fs.rmSync(OUT, { recursive: true, force: true });
  const fnDir = path.join(OUT, 'functions');
  const files = closure('data/service.cjs');
  for (const f of files) { const dest = path.join(fnDir, f); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(path.join(BACKEND, f), dest); }
  for (const f of ['package.json', 'package-lock.json']) fs.copyFileSync(path.join(BACKEND, f), path.join(fnDir, f));
  const pkg = JSON.parse(fs.readFileSync(path.join(fnDir, 'package.json'), 'utf8'));
  pkg.main = 'index.js';
  fs.writeFileSync(path.join(fnDir, 'package.json'), JSON.stringify(pkg, null, 2) + '\n');
  fs.writeFileSync(path.join(fnDir, 'index.js'),
    "'use strict';\n// Generated by .github/scripts/fynx-data-deploy.cjs. Exports only FYNX Data functions.\nconst service = require('./data/service.cjs');\n" +
    FUNCTIONS.map(n => `exports.${n} = service.${n};`).join('\n') + '\n');
  fs.writeFileSync(path.join(OUT, 'firebase.json'), JSON.stringify({ functions: [{ source: 'functions', codebase: 'fynx-data', runtime: 'nodejs22' }] }, null, 2) + '\n');
  fs.writeFileSync(path.join(OUT, '.firebaserc'), JSON.stringify({ projects: { default: PROJECT } }, null, 2) + '\n');
  console.log(`Bundled ${files.length} files for: ${FUNCTIONS.join(', ')}`);
  console.log('only=' + FUNCTIONS.map(n => `functions:fynx-data:${n}`).join(','));
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'only=' + FUNCTIONS.map(n => `functions:fynx-data:${n}`).join(',') + '\n');
}

async function verify() {
  const base = `https://${REGION}-${PROJECT}.cloudfunctions.net/`;
  const checks = [];
  if (TARGET !== 'hosting') {
    checks.push(['fynxDataCatalog', base + 'fynxDataCatalog', b => Array.isArray(b.datasets) && b.datasets.length > 0]);
    checks.push(['fynxDataStatus', base + 'fynxDataStatus', b => b.summary && b.summary.total > 0]);
    if (INCLUDE_FX) checks.push(['fynxDataFx', base + 'fynxDataFx?pair=EUR/USD', b => Number(b.price) > 0]);
  }
  if (TARGET !== 'functions') checks.push(['hosting', 'https://fynx-data.web.app/data/catalog.json', b => Array.isArray(b.sources)]);
  let failed = 0;
  for (const [name, url, ok] of checks) {
    let pass = false, info = '';
    for (let i = 0; i < 6 && !pass; i++) {
      try { const r = await fetch(url, { signal: AbortSignal.timeout(20000) }); info = 'HTTP ' + r.status; if (r.ok) pass = ok(await r.json()); } catch (e) { info = e.name; }
      if (!pass) await new Promise(r => setTimeout(r, 10000));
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

module.exports = { closure, RUNTIME_SA };
