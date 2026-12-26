'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync, spawnSync} = require('node:child_process');
const {prepare} = require('../ops/prepare-notebook-notifications.cjs');
const root = fs.realpathSync(path.join(__dirname, '..'));
const backend = path.join(root, 'backend');
const helper = path.join(root, 'ops/prepare-notebook-notifications.cjs');

test('each staging directory is fresh, separate from the site and contains only queue sources and locked package files', t => {
  const first = prepare();
  t.after(() => fs.rmSync(first.dir, {recursive:true,force:true}));
  const second = prepare();
  t.after(() => fs.rmSync(second.dir, {recursive:true,force:true}));
  assert.notEqual(first.dir, second.dir);
  for (const {dir,names} of [first,second]) {
    assert.equal(path.dirname(dir), fs.realpathSync(os.tmpdir()));
    assert(!dir.startsWith(root + path.sep));
    assert.deepEqual(names, ['webNotificationEnqueue','webNotificationDelivery']);
    const files = ['notification-delivery.cjs','package-lock.json','package.json'];
    assert.deepEqual(fs.readdirSync(dir).sort(), ['index.js', ...files]);
    for (const file of files) {
      assert.deepEqual(fs.readFileSync(path.join(dir,file)), fs.readFileSync(path.join(backend,file)));
    }
  }
});

test('isolated staged entry initializes Admin once and only exposes the existing queue triggers offline', t => {
  const {dir} = prepare();
  t.after(() => fs.rmSync(dir, {recursive:true,force:true}));
  // No inherited credentials or project settings. Read trigger metadata without invoking a handler.
  const verify = [
    "const assert = require('node:assert/strict');",
    "global.fetch = require('node:net').Socket.prototype.connect = () => { throw Error('Network use in offline test'); };",
    "const admin = require('firebase-admin');",
    "assert.equal(admin.apps.length, 0);",
    "const staged = require('./');",
    "assert.equal(admin.apps.length, 1);",
    "assert.deepEqual(Object.keys(staged).sort(), ['webNotificationDelivery','webNotificationEnqueue']);",
    "const queue = require('./notification-delivery.cjs');",
    "for (const name of Object.keys(staged)) assert.equal(staged[name],queue[name]);",
    "const created = staged.webNotificationEnqueue.__endpoint.eventTrigger;",
    "assert.equal(created.eventType, 'providers/cloud.firestore/eventTypes/document.create');",
    "assert(created.eventFilters.resource.endsWith('/documents/users/{uid}/notifications/{notificationId}'));",
    "const worker = staged.webNotificationDelivery.__endpoint;",
    "assert.equal(worker.scheduleTrigger.schedule,'every 1 minutes');",
    "assert.deepEqual(worker.secretEnvironmentVariables.map(s=>s.key).sort(),['MAILGUN_API_KEY','WEB_PUSH_VAPID']);"
  ].join('\n');
  execFileSync(process.execPath, ['-e',verify], {cwd:dir, timeout:20000,
    env:{NODE_PATH:path.join(backend,'node_modules'),GCLOUD_PROJECT:'demo-offline-notifications'}});
});

test('CLI rejects an in-site temporary root or destination override', () => {
  for (const args of [[], [root]]) {
    const result = spawnSync(process.execPath, [helper,...args], {encoding:'utf8',env:{TMPDIR:root,TEMP:root,TMP:root}});
    assert.equal(result.status,1);
    assert.match(result.stderr,args.length ? /Usage/ : /outside the website checkout/);
  }
});
