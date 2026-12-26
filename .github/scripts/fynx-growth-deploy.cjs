#!/usr/bin/env node
'use strict';
// Helper for .github/workflows/deploy-growth-backend.yml.
//   permissions   Read-only: which Google Cloud permissions the deploy account still needs for the chosen parts.
//   prepare       Builds .deploy-growth/ with only the chosen growth functions (separate Firebase codebase "growth").
//   publish       Creates or updates the chosen functions that are plain web addresses (no secret, no schedule) through
//                 the Cloud Functions API. Never deletes, and stops if a function of that name belongs to something else.
//   probe         Calls the deployed functions from outside and checks that nobody can read the private collections.
//   membership    inventory | deploy | answers | rollback for the two existing membership functions, source code only.
// No secret value is ever printed.
const fs = require('node:fs'), path = require('node:path');
const ROOT = path.resolve(__dirname, '../..'), OUT = path.join(ROOT, '.deploy-growth'), PROJECT = process.env.PROJECT_ID || 'fynx-c7a28', REGION = 'us-central1', RUNTIME = PROJECT + '@appspot.gserviceaccount.com';
const names = () => Object.keys(require('../../ops/prepare-growth-functions.cjs').EXPORTS), functionsOf = () => Object.values(require('../../ops/prepare-growth-functions.cjs').EXPORTS).flat();
const STRIPE_KEY = 'FYNX_CONSUMER_STRIPE_SECRET_KEY';
const say = text => { console.log(text); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n'); };
async function granted(url, permissions) { const r = await fetch(url + ':testIamPermissions', {method: 'POST', headers: {Authorization: 'Bearer ' + process.env.ACCESS_TOKEN, 'Content-Type': 'application/json'}, body: JSON.stringify({permissions})}); if (!r.ok) return {error: r.status, have: []}; return {have: (await r.json()).permissions || []}; }
async function permissions() {
  const used = names(), scheduled = functionsOf().some(f => /^(?:growth(?:Report|Mail|Invite)|research(?:Alert|Clock)|notebookAlert)/.test(f)), secrets = [...(used.includes('growth-report.js') && process.env.FYNX_DASHBOARD_BILLING !== 'off' ? ['FYNX_CONSUMER_STRIPE_SECRET_KEY'] : []), ...(used.includes('growth-mail.js') ? ['MAILGUN_API_KEY'] : []), ...(functionsOf().includes('researchClock') ? ['GITHUB_RESEARCH_TOKEN'] : [])]; let missing = 0;
  const check = async (label, url, want, role) => { const {have, error} = await granted(url, want), lost = want.filter(p => !have.includes(p)); missing += lost.length; say(`${lost.length ? 'MISSING' : 'OK     '} ${label}${error ? ` (HTTP ${error})` : ''}${lost.length ? `: ${lost.join(', ')}\n        Grant: ${role}` : ''}`); };
  await check('project functions', `https://cloudresourcemanager.googleapis.com/v1/projects/${PROJECT}`, ['cloudfunctions.functions.create', 'cloudfunctions.functions.update', 'cloudfunctions.functions.get', 'cloudfunctions.functions.list', 'cloudfunctions.functions.setIamPolicy', 'cloudfunctions.operations.get', 'serviceusage.services.get', 'firebase.projects.get'], 'Cloud Functions Admin, Service Usage Consumer and Firebase Viewer on the project');
  if (scheduled) await check('daily jobs', `https://cloudresourcemanager.googleapis.com/v1/projects/${PROJECT}`, ['cloudscheduler.jobs.create', 'cloudscheduler.jobs.get', 'cloudscheduler.jobs.update', 'pubsub.topics.create', 'pubsub.topics.get'], 'Cloud Scheduler Admin and Pub/Sub Editor on the project');
  await check('runtime account', `https://iam.googleapis.com/v1/projects/${PROJECT}/serviceAccounts/${encodeURIComponent(RUNTIME)}`, ['iam.serviceAccounts.actAs'], `Service Account User on ${RUNTIME} only`);
  for (const name of secrets) await check('secret ' + name, `https://secretmanager.googleapis.com/v1/projects/${PROJECT}/secrets/${name}`, ['secretmanager.secrets.get', 'secretmanager.secrets.getIamPolicy', 'secretmanager.versions.get'], `Secret Manager Viewer on the ${name} secret only (names, not values)`);
  say(missing ? `\n${missing} permission(s) missing. Nothing was changed.` : '\nReady to deploy: ' + functionsOf().join(', ')); if (missing) process.exitCode = 1;
}
function prepare() {
  fs.rmSync(OUT, {recursive: true, force: true}); const result = require('../../ops/prepare-growth-functions.cjs').prepare(OUT), only = result.names.map(n => 'functions:growth:' + n).join(',');
  say(`Prepared ${result.names.join(', ')} from ${result.files.length} files.`); if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'only=' + only + '\n');
}
async function publish({D = require('./fynx-api-deploy.cjs'), dir = path.join(OUT, 'functions')} = {}) {
  process.env.GCLOUD_PROJECT ||= PROJECT;
  const {execFileSync} = require('node:child_process'), zip = path.join(OUT, 'growth.zip'), code = require(path.join(dir, 'index.js')), base = `/v1/projects/${PROJECT}/locations/${REGION}/functions`, wanted = functionsOf();
  const env = Object.fromEntries(fs.readFileSync(path.join(dir, '.env'), 'utf8').split('\n').filter(Boolean).map(l => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')]; }));
  const specs = wanted.map(name => { const e = code[name].__endpoint || {}; const need = (e.secretEnvironmentVariables || []).map(x => x.key); if (e.scheduleTrigger || e.eventTrigger || need.some(k => name !== 'webOwnerGrowth' || k !== STRIPE_KEY)) throw Error(name + ' needs a schedule, an event or a secret. Deploy it with the Firebase CLI: docs/growth/DEPLOY.md.'); return {name, need, labels: {'deployment-tool': 'cli-firebase', 'firebase-functions-codebase': 'growth', ...(e.callableTrigger ? {'deployment-callable': 'true'} : {})}, availableMemoryMb: e.availableMemoryMb || 256, timeout: (e.timeoutSeconds || 60) + 's', maxInstances: e.maxInstances || 2}; });
  // Reading Stripe totals is the owner's decision. It needs Secret Manager Viewer on this one secret, granted to the deploy
  // account in Google Cloud. Without it Google answers 403 and nothing is published. Never copy the secret from another function.
  let binding = null; if (specs.some(s => s.need.length)) {
    const denied = () => { throw Error(`The deploy account may not use ${STRIPE_KEY}. The owner grants Secret Manager Viewer on it first: docs/growth/OWNER-STEPS.md. Stopping.`); };
    let version; try { version = await D.gcf('GET', `https://secretmanager.googleapis.com/v1/projects/${PROJECT}/secrets/${STRIPE_KEY}/versions/latest`); } catch (error) { if ([401, 403].includes(error.status) || /\b40[13]\b|PERMISSION_DENIED/.test(error.message)) denied(); throw error; }
    if (version.state !== 'ENABLED') throw Error(STRIPE_KEY + ' has no enabled version. Stopping.');
    binding = {key: STRIPE_KEY, projectId: PROJECT, secret: STRIPE_KEY, version: version.name.split('/').pop()};
  }
  const live = new Map(); for (const s of specs) { try { const f = await D.gcf('GET', `${base}/${s.name}`); if (f.labels?.['firebase-functions-codebase'] !== 'growth') throw Error(s.name + ' already exists and is not part of growth. Stopping.'); live.set(s.name, f); } catch (error) { if (error.status !== 404) throw error; } }
  fs.rmSync(zip, {force: true}); execFileSync('zip', ['-q', '-r', '-X', zip, '.', '-x', 'node_modules/*', '.env'], {cwd: dir}); const hits = D.scanTree(dir).filter(h => h.file !== '.env'); if (hits.length) throw Error('Possible credential in the package: ' + hits.map(h => h.file).join(', '));
  const wait = async (op, label) => { for (let i = 0; i < 120; i++) { if (op.done) { if (op.error) throw Error(`${label}: ${op.error.message}`); return; } await new Promise(r => setTimeout(r, 5000)); op = await D.gcf('GET', '/v1/' + op.name); } throw Error(label + ' took too long'); };
  for (const s of specs) {
    const {uploadUrl} = await D.gcf('POST', base + ':generateUploadUrl', {}), put = await fetch(uploadUrl, {method: 'PUT', headers: {'Content-Type': 'application/zip', 'x-goog-content-length-range': '0,104857600'}, body: fs.readFileSync(zip)}); if (!put.ok) throw Error('Upload failed: ' + put.status);
    const {need, ...rest} = s, body = {...rest, secretEnvironmentVariables: need.length ? [binding] : [], name: `projects/${PROJECT}/locations/${REGION}/functions/${s.name}`, entryPoint: s.name, runtime: 'nodejs22', serviceAccountEmail: RUNTIME, httpsTrigger: {securityLevel: 'SECURE_ALWAYS'}, sourceUploadUrl: uploadUrl, environmentVariables: {...env, GCLOUD_PROJECT: PROJECT, FIREBASE_CONFIG: JSON.stringify({projectId: PROJECT})}};
    if (live.has(s.name)) await wait(await D.gcf('PATCH', `${base}/${s.name}?updateMask=sourceUploadUrl,environmentVariables,secretEnvironmentVariables,availableMemoryMb,timeout,maxInstances,labels`, body), s.name); else await wait(await D.gcf('POST', base, body), s.name);
    // Browsers call these addresses directly, so anyone may reach them; each function decides who gets an answer.
    await D.gcf('POST', `${base}/${s.name}:setIamPolicy`, {policy: {bindings: [{role: 'roles/cloudfunctions.invoker', members: ['allUsers']}]}}); say(`${live.has(s.name) ? 'Updated' : 'Created'} ${s.name}`);
  }
}
async function probe() {
  const base = `https://${REGION}-${PROJECT}.cloudfunctions.net/`, used = functionsOf(), results = []; let failed = 0;
  const call = async (url, options = {}) => { try { const r = await fetch(url, {...options, signal: AbortSignal.timeout(20000), redirect: 'manual'}); return {status: r.status, text: (await r.text()).slice(0, 2000)}; } catch (error) { return {status: error.name, text: ''}; } };
  const post = (name, data, headers = {}) => call(base + name, {method: 'POST', headers: {'Content-Type': 'application/json', Origin: 'https://fynxnews.com', 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36', ...headers}, body: JSON.stringify(data)});
  const post2 = (url, data) => call(url, {method: 'POST', headers: {'Content-Type': 'application/json', Referer: 'https://fynxnews.com/auth/login'}, body: JSON.stringify(data)});
  const expect = async (label, work, ok) => { let r; for (let i = 0; i < 5; i++) { r = await work(); if (ok(r)) break; await new Promise(x => setTimeout(x, 8000)); } const pass = ok(r); if (!pass) failed++; results.push(`${pass ? 'PASS' : 'FAIL'} ${label} (${r.status})`); };
  if (used.includes('webGrowthEvent')) { await expect('visit counter refuses a made-up event', () => post('webGrowthEvent', {v: 1, source: 'google', device: 'phone', events: [{e: 'made_up', p: 'home'}]}), r => r.status === 400); await expect('visit counter refuses other websites', () => post('webGrowthEvent', {v: 1, source: 'google', device: 'phone', events: [{e: 'visit', p: 'home'}]}, {Origin: 'https://example.com'}), r => r.status === 403); }
  for (const name of ['webOwnerGrowth', 'webInvite', 'webMailConsent', 'webResearchAlerts']) if (used.includes(name)) await expect(name + ' refuses signed-out calls', () => post(name, {data: {owner: true, action: 'status'}}), r => r.status === 401 && /UNAUTHENTICATED/.test(r.text));
  if (used.includes('webMailStop')) await expect('stop link needs a valid key', () => call(base + 'webMailStop?u=x&k=y'), r => r.status === 400);
  for (const name of ['fynxGrowthDaily', 'fynxGrowthReports', 'fynxGrowthContacts', 'fynxInviters', 'fynxInvites', 'fynxConsumerLive', 'fynxResearchFollowers', 'fynxNotebookAlerts']) await expect(`database refuses public reads of ${name}`, () => call(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${name}?pageSize=1`), r => r.status === 403);
  // Asks Google where sign-in would start. This shows that the provider is on for this site; it signs nobody in.
  const key = fs.readFileSync(path.join(ROOT, 'auth/firebase.js'), 'utf8').match(/apiKey: "([^"]+)"/)[1];
  for (const [name, host] of [['google.com', 'accounts.google.com'], ['apple.com', 'appleid.apple.com']]) await expect(`${name} sign-in can start from fynxnews.com`, () => post2(`https://identitytoolkit.googleapis.com/v1/accounts:createAuthUri?key=${key}`, {providerId: name, continueUri: 'https://fynx-c7a28.firebaseapp.com/__/auth/handler'}), r => r.status === 200 && r.text.includes(host));
  say(results.join('\n')); if (failed || (await membershipAnswers()).length) process.exitCode = 1;
}
// What membership code may not do without a separate approval: sell another price list, or start a trial or coupon.
function sellsOnlyApproved(dir, expected = process.env.EXPECTED_CATALOG || 'web-202612', offers = process.env.ALLOW_OFFERS === 'true') {
  const {active} = require(path.join(dir, 'consumer-catalog.cjs')), {OFFERS, valid} = require(path.join(dir, 'consumer-offers.cjs'));
  if (active.id !== expected) throw Error(`This code would sell price list ${active.id}, not ${expected}. Stopping.`); if (!offers && OFFERS.some(valid)) throw Error('This code would start a trial or discount. Stopping.');
}
// Each function lists the secrets it needs. All of them must already be bound to the live function. Names only.
const SOURCE = {consumerLiveWorkspace: 'consumer-live-workspace.cjs', consumerLiveWebhook: 'consumer-live-events.cjs'};
function settingsMissing(dir, name, target) {
  const list = fs.readFileSync(path.join(dir, SOURCE[name]), 'utf8').match(/secrets:\[([^\]]*)\]/); if (!list) throw Error('No secret list found for ' + name);
  const have = new Set((target.secrets || []).map(x => x.key)); return [...list[1].matchAll(/'([A-Z0-9_]+)'/g)].map(m => m[1]).filter(key => !have.has(key));
}
// Proves that both functions start and still refuse what they should. Sends no payment and needs no account.
async function membershipAnswers() {
  const base = process.env.FUNCTIONS_BASE || `https://${REGION}-${PROJECT}.cloudfunctions.net/`, wait = Number(process.env.PROBE_WAIT_MS || 6000), problems = [];
  const call = async (url, options) => { try { const r = await fetch(url, {...options, signal: AbortSignal.timeout(30000)}); return {status: r.status, text: (await r.text()).slice(0, 500)}; } catch (error) { return {status: error.name, text: ''}; } };
  const post = (name, body, headers = {}) => call(base + name, {method: 'POST', headers: {'Content-Type': 'application/json', ...headers}, body});
  for (const [label, work, ok] of [
    ['membership refuses signed-out requests', () => post('consumerLiveWorkspace', JSON.stringify({data: {action: 'status'}})), r => r.status === 401 && /UNAUTHENTICATED/.test(r.text)],
    ['membership refuses a made-up sign-in', () => post('consumerLiveWorkspace', JSON.stringify({data: {action: 'checkout', tier: 'pro'}}), {Authorization: 'Bearer made.up.token'}), r => r.status === 401],
    ['Stripe messages with a false signature are refused', () => post('consumerLiveWebhook', JSON.stringify({id: 'evt_probe', type: 'invoice.paid', livemode: true}), {'Stripe-Signature': 't=1,v1=00'}), r => r.status === 400],
    ['the Stripe address accepts messages only', () => call(base + 'consumerLiveWebhook', {method: 'GET'}), r => r.status === 405]]) {
    let r; for (let i = 0; i < 4; i++) { r = await work(); if (ok(r)) break; await new Promise(x => setTimeout(x, wait)); } if (!ok(r)) problems.push(label); say(`${ok(r) ? 'PASS' : 'FAIL'} ${label} (${r.status})`);
  }
  return problems;
}
async function membership(step) {
  process.env.TARGETS = 'consumerLiveWorkspace,consumerLiveWebhook'; const D = require('./fynx-api-deploy.cjs');
  if (step === 'answers') { if ((await membershipAnswers()).length) process.exitCode = 1; return; }
  if (step === 'inventory') {
    await D.inventory(); await D.fetchSources(); D.compare(); D.bundle(); const dir = path.join(D.WORK, 'bundle'), hits = D.scanTree(dir); if (hits.length) throw Error('Possible credential in the package: ' + hits.map(h => h.file).join(', '));
    sellsOnlyApproved(dir); const inv = D.load('inventory.json'), gaps = D.TARGETS.flatMap(t => settingsMissing(dir, t, inv.targets[t] || {}).map(key => `${t}: ${key}`)); if (gaps.length) throw Error('Settings missing on the live functions: ' + gaps.join(', '));
    const cmp = D.load('compare.json'); D.save('membership-ready.json', {ok: cmp.ok}); say(cmp.ok ? 'Membership functions: live code is in Git, every setting exists, prices and offers are unchanged, package ready, previous code saved for rollback.' : 'Membership functions: live code differs from Git. Not deploying over it.'); return;
  }
  if (step === 'deploy') {
    const inv = D.load('inventory.json'), b = D.load('bundle.json'), src = D.load('sources.json'); if (!D.load('membership-ready.json')?.ok || !b) throw Error('Run inventory first; live code must match Git.');
    for (const t of D.TARGETS) { if (inv.targets[t]?.status !== 'ACTIVE') throw Error(t + ' is not active'); if (!src?.sources?.[t]?.zip || !fs.existsSync(src.sources[t].zip)) throw Error('No saved copy of ' + t + ' to go back to'); }
    // A function is listed before its update starts, so a half-finished update is rolled back too.
    const started = []; for (const t of D.TARGETS) { started.push(t); D.save('deployed.json', {deployed: started}); await D.uploadAndPatch(t, b.zip, 'Deploy'); }
    await D.verify(); const problems = await membershipAnswers(); if (problems.length) process.exitCode = 1; say(process.exitCode ? 'Membership update failed its checks. Rolling back.' : 'Membership update is live and verified.'); return;
  }
  if (step === 'rollback') {
    await D.rollback(); const after = await D.inventory('inventory-rollback.json'), src = D.load('sources.json'), crypto = require('node:crypto'), hash = b => crypto.createHash('sha256').update(b).digest('hex');
    for (const t of D.load('deployed.json', {deployed: []}).deployed) { if (after.targets[t]?.status !== 'ACTIVE') throw Error(t + ' is not active after the rollback'); const {downloadUrl} = await D.gcf('POST', `/v1/${D.fnName(t)}:generateDownloadUrl`, {}), live = Buffer.from(await (await fetch(downloadUrl)).arrayBuffer()); if (hash(live) !== src.sources[t].sha256) say(`Note: Google repacked the archive of ${t}; its version is ${after.targets[t].versionId}.`); }
    const problems = await membershipAnswers(); if (problems.length) process.exitCode = 1; say(process.exitCode ? '::error::The rollback needs attention.' : 'Previous membership code is back and answering.'); return;
  }
  throw Error('Unknown step');
}
if (require.main === module) { const [cmd, arg] = process.argv.slice(2), run = {permissions, prepare, publish: () => publish(), probe, membership}[cmd]; if (!run) { console.error('Usage: permissions | prepare | probe | membership <step>'); process.exit(2); } Promise.resolve(run(arg)).catch(error => { console.error('::error::' + error.message); process.exit(1); }); }
module.exports = {permissions, prepare, publish, probe, membership, sellsOnlyApproved, settingsMissing};
