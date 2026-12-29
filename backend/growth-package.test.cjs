'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {prepare, EXPORTS} = require('../ops/prepare-growth-functions.cjs');
test('the growth package holds every file it needs and only growth functions', () => {
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'growth-package-'));
  try {
    const result = prepare(target), index = fs.readFileSync(path.join(target, 'functions/index.js'), 'utf8');
    for (const [file, names] of Object.entries(EXPORTS)) for (const name of names) { assert(index.includes(`exports.${name} = `)); assert(require(path.join(__dirname, file))[name], name + ' is exported by ' + file); }
    for (const file of result.files) for (const [, name] of fs.readFileSync(path.join(target, 'functions', file), 'utf8').matchAll(/require\('\.\/([^']+)'\)/g)) assert(result.files.some(f => f === name || f.startsWith(name + '.')), `${file} needs ${name}`);
    assert.equal(JSON.parse(fs.readFileSync(path.join(target, 'firebase.json'))).functions[0].codebase, 'growth');
    assert(result.command.split('--only ')[1].split(' ')[0].split(',').every(n => n.startsWith('functions:growth:')), 'no other function can be deployed or deleted');
    assert.match(fs.readFileSync(path.join(target, 'functions/.env'), 'utf8'), /FYNX_LIFECYCLE_MAIL="off"/, 'email is off by default');
    assert.throws(() => prepare(target), /empty folder/);
    const {chosen} = require('../ops/prepare-growth-functions.cjs'); assert.deepEqual(Object.values(chosen('analytics,dashboard')).flat(), ['webGrowthEvent', 'webOwnerGrowth']); assert.deepEqual(Object.values(chosen('dashboard,history')).flat(), ['webOwnerGrowth', 'growthReportDaily']); assert.throws(() => chosen('everything'), /Unknown part/);
    assert.deepEqual(Object.values(chosen('research')).flat(), ['webResearchAlerts','researchAlertDelivery','notebookAlertDelivery','researchAlertsForget']);
    assert.deepEqual(Object.values(chosen('clock')).flat(), ['researchClock']);
    const project = process.env.GCLOUD_PROJECT;
    let trigger;
    try {
      process.env.GCLOUD_PROJECT = 'demo-growth-test';
      trigger = require('./research-alerts.js').notebookAlertDelivery.__endpoint.scheduleTrigger;
    } finally {
      if (project === undefined) delete process.env.GCLOUD_PROJECT;
      else process.env.GCLOUD_PROJECT = project;
    }
    assert.equal(trigger.schedule, '*/5 9-16 * * 1-5');
    assert.equal(trigger.timeZone, 'America/New_York');
  } finally { fs.rmSync(target, {recursive: true, force: true}); }
});

test('default, research and clock bundles include one standalone copy of the shared trading calendar', t => {
  const {execFileSync} = require('node:child_process');
  const script = path.resolve(__dirname, '../ops/prepare-growth-functions.cjs');
  const source = fs.readFileSync(path.resolve(__dirname, '../assets/js/desk/sessions-core.js'));
  for (const part of ['', 'research', 'clock', 'analytics']) {
    const target = fs.mkdtempSync(path.join(os.tmpdir(), 'growth-calendar-'));
    t.after(() => fs.rmSync(target, {recursive:true, force:true}));
    execFileSync(process.execPath, [script,target], {env:{FYNX_GROWTH_PARTS:part}});
    const dir = path.join(target, 'functions'), calendar = path.join(dir, 'sessions-core.js');
    if (part === 'analytics') {
      assert(!fs.existsSync(calendar));
      continue;
    }
    assert.deepEqual(fs.readFileSync(calendar), source);
    const alerts = path.join(dir, 'notebook-alerts.cjs');
    assert.equal(typeof require(alerts), 'function');
    // Module cache keys are resolved paths, even when the temporary directory is a symlink.
    assert(require.cache[require.resolve(alerts)].children.some(child => child.filename === require.resolve(calendar)));
  }
});
