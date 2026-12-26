'use strict';
// Builds a small, separate Firebase codebase holding only the growth functions, so deploying them cannot touch any
// other function. Usage: node ops/prepare-growth-functions.cjs [folder]   then follow the printed command.
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..');
// Each entry: the exported functions and the module that holds them.
const ALL = {'growth-events.js': ['webGrowthEvent'], 'growth-mail.js': ['webMailConsent', 'webMailStop', 'growthMailDelivery', 'growthMailForget'], 'growth-report.js': ['webOwnerGrowth', 'growthReportDaily'], 'growth-invites.js': ['webInvite', 'growthInviteReview', 'growthInviteForget'], 'research-alerts.js': ['webResearchAlerts', 'researchAlertDelivery', 'notebookAlertDelivery', 'researchAlertsForget', 'researchClock']};
// FYNX_GROWTH_PARTS=analytics,dashboard deploys only those parts. Everything is prepared when it is not set.
// "research" is research alerts. "clock" starts the research publisher on time and needs the GITHUB_RESEARCH_TOKEN secret.
// "dashboard" is the owner page alone. "history" adds the nightly snapshot, which needs Cloud Scheduler.
const PARTS = {analytics: ['growth-events.js'], dashboard: ['growth-report.js', ['webOwnerGrowth']], history: ['growth-report.js', ['growthReportDaily']], mail: ['growth-mail.js'], invites: ['growth-invites.js'], research: ['research-alerts.js', ['webResearchAlerts', 'researchAlertDelivery', 'notebookAlertDelivery', 'researchAlertsForget']], clock: ['research-alerts.js', ['researchClock']]};
function chosen(value) { const names = String(value || Object.keys(PARTS).join()).split(',').map(x => x.trim()).filter(Boolean); for (const n of names) if (!Object.hasOwn(PARTS, n)) throw Error('Unknown part: ' + n); const out = {}; for (const n of new Set(names)) { const [file, only] = PARTS[n]; out[file] = [...new Set([...(out[file] || []), ...(only || ALL[file])])]; } return out; }
const EXPORTS = chosen(process.env.FYNX_GROWTH_PARTS);
function localFiles(entry, found = new Set()) {
  if (found.has(entry)) return found; found.add(entry);
  const source = fs.readFileSync(path.join(root, 'backend', entry), 'utf8');
  if (/\.json$/.test(entry)) return found;
  for (const [, name] of source.matchAll(/require\('\.\/([^']+)'\)/g)) { const file = [name, name + '.js', name + '.cjs', name + '.json'].find(f => fs.existsSync(path.join(root, 'backend', f)) && fs.statSync(path.join(root, 'backend', f)).isFile()); if (!file) throw Error('Missing backend/' + name); localFiles(file, found); }
  return found;
}
function prepare(target) {
  if (fs.existsSync(target) && fs.readdirSync(target).length) throw Error('Choose an empty folder: ' + target);
  const functions = path.join(target, 'functions'); fs.mkdirSync(functions, {recursive: true});
  const files = new Set(); for (const entry of Object.keys(EXPORTS)) localFiles(entry, files);
  for (const file of files) { fs.mkdirSync(path.dirname(path.join(functions, file)), {recursive: true}); fs.copyFileSync(path.join(root, 'backend', file), path.join(functions, file)); }
  // Both research and clock load the same module. Relocate its shared market calendar
  // inside the functions directory so the published package never depends on a parent path.
  if (files.has('notebook-alerts.cjs')) {
    const calendar = 'assets/js/desk/sessions-core.js', entry = path.join(functions, 'notebook-alerts.cjs');
    const source = fs.readFileSync(entry, 'utf8'), reference = "require('../" + calendar + "')";
    if (!source.includes(reference)) throw Error('Check the notebook market calendar import before packaging.');
    fs.copyFileSync(path.join(root, calendar), path.join(functions, 'sessions-core.js'));
    files.add('sessions-core.js');
    fs.writeFileSync(entry, source.replace(reference, "require('./sessions-core.js')"));
  }
  // The published tools at this moment, so the counter names new ones after each deployment.
  if (files.has('growth-tools.json')) fs.writeFileSync(path.join(functions, 'growth-tools.json'), JSON.stringify(fs.readdirSync(path.join(root, 'tools')).filter(f => f.endsWith('.html')).map(f => f.slice(0, -5)).sort()) + '\n');
  const {dependencies} = JSON.parse(fs.readFileSync(path.join(root, 'backend/package.json'), 'utf8')), used = ['firebase-admin', 'firebase-functions', 'stripe'].filter(name => [...files].some(f => fs.readFileSync(path.join(functions, f), 'utf8').includes(`require('${name}`)));
  fs.writeFileSync(path.join(functions, 'package.json'), JSON.stringify({name: 'fynx-growth', private: true, main: 'index.js', engines: {node: '22'}, dependencies: Object.fromEntries(used.map(name => [name, dependencies[name]]))}, null, 2) + '\n');
  fs.writeFileSync(path.join(functions, 'index.js'), "'use strict';\nrequire('firebase-admin').initializeApp();\n" + Object.entries(EXPORTS).flatMap(([file, names]) => names.map(name => `exports.${name} = require('./${file}').${name};`)).join('\n') + '\n');
  // Settings, not secrets. Email stays off unless both values are given when preparing the package.
  const env = {FYNX_LIFECYCLE_MAIL: process.env.FYNX_LIFECYCLE_MAIL === 'on' ? 'on' : 'off', FYNX_MAIL_POSTAL_ADDRESS: (process.env.FYNX_MAIL_POSTAL_ADDRESS || '').replace(/["\r\n]/g, ' ').trim(), FYNX_MAIL_DAILY_LIMIT: String(Number(process.env.FYNX_MAIL_DAILY_LIMIT) || 100), FYNX_DASHBOARD_BILLING: process.env.FYNX_DASHBOARD_BILLING === 'off' ? 'off' : 'on', FYNX_OWNER_UIDS: (process.env.FYNX_OWNER_UIDS || '').replace(/[^A-Za-z0-9,]/g, ''), FYNX_CLOUDFLARE_ZONES: (process.env.FYNX_CLOUDFLARE_ZONES || '').replace(/[^a-f0-9,]/g, '')};
  if (env.FYNX_LIFECYCLE_MAIL === 'on' && env.FYNX_MAIL_POSTAL_ADDRESS.length < 10) throw Error('Marketing email needs a postal address: set FYNX_MAIL_POSTAL_ADDRESS.');
  fs.writeFileSync(path.join(functions, '.env'), Object.entries(env).map(([k, v]) => `${k}="${v}"`).join('\n') + '\n');
  fs.writeFileSync(path.join(target, 'firebase.json'), JSON.stringify({functions: [{source: 'functions', codebase: 'growth', runtime: 'nodejs22'}]}, null, 2) + '\n');
  fs.writeFileSync(path.join(target, '.firebaserc'), JSON.stringify({projects: {default: 'fynx-c7a28'}}, null, 2) + '\n');
  const names = Object.values(EXPORTS).flat();
  return {files: [...files].sort(), names, command: `cd ${target} && npm install --prefix functions && firebase deploy --only ${names.map(n => 'functions:growth:' + n).join(',')} --project fynx-c7a28`};
}
module.exports = {prepare, EXPORTS, ALL, PARTS, chosen};
if (require.main === module) { const result = prepare(path.resolve(process.argv[2] || path.join(require('node:os').tmpdir(), 'fynx-growth-' + Date.now()))); console.log(`Prepared ${result.names.join(', ')} from ${result.files.length} files.\n\n${result.command}`); }
