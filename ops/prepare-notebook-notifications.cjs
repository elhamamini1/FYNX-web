'use strict';
// Usage: node ops/prepare-notebook-notifications.cjs
// Stage source for operators who already manage these two queue functions.
// No deployment configuration, credentials, dependency installation or network calls.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {createRequire} = require('node:module');
const {isDeepStrictEqual} = require('node:util');

const root = fs.realpathSync(path.join(__dirname, '..'));
const backend = path.join(root, 'backend');
const source = 'notification-delivery.cjs';
const names = Object.freeze(['webNotificationEnqueue', 'webNotificationDelivery']);
const entry = [
  "'use strict';",
  "require('firebase-admin').initializeApp();",
  "const queue = require('./notification-delivery.cjs');",
  ...names.map(name => 'exports.' + name + ' = queue.' + name + ';'),
  ''
].join('\n');

function checkDependencies() {
  const manifest = require('../backend/package.json');
  const lock = require('../backend/package-lock.json');
  if ((manifest.main || 'index.js') !== 'index.js' || manifest.type === 'module' ||
      !isDeepStrictEqual(manifest.dependencies, lock.packages?.['']?.dependencies))
    throw Error('Check the backend entry point and package lock before staging notifications.');
  const fromBackend = createRequire(path.join(backend, source));
  for (const spec of ['firebase-admin', 'firebase-functions/v1', 'web-push']) {
    const name = spec.split('/')[0];
    const installed = path.join(backend, 'node_modules', name);
    const pinned = lock.packages['node_modules/' + name]?.version;
    if (!manifest.dependencies[name] || !pinned || !fs.existsSync(path.join(installed, 'package.json')) ||
        require(path.join(installed, 'package.json')).version !== pinned ||
        !fromBackend.resolve(spec).startsWith(installed + path.sep))
      throw Error('Expected the locked dependency ' + name + ' in backend/node_modules. Restore backend dependencies before staging.');
  }
}

function prepare() {
  const base = fs.realpathSync(os.tmpdir());
  if (base === root || base.startsWith(root + path.sep))
    throw Error('Choose a system temporary directory outside the website checkout.');
  checkDependencies();
  const dir = fs.mkdtempSync(path.join(base, 'fynx-notifications-'));
  try {
    for (const file of ['package.json', 'package-lock.json', source])
      fs.copyFileSync(path.join(backend, file), path.join(dir, file), fs.constants.COPYFILE_EXCL);
    fs.writeFileSync(path.join(dir, 'index.js'), entry, {flag: 'wx'});
    return {dir, names};
  } catch (error) {
    fs.rmSync(dir, {recursive:true, force:true});
    throw error;
  }
}

module.exports = {prepare};
if (require.main === module) {
  try {
    if (process.argv.length !== 2) throw Error('Usage: node ops/prepare-notebook-notifications.cjs');
    const {dir, names} = prepare();
    console.log('Staged ' + names.join(' and ') + ' in ' + dir);
    console.log('Source and dependency lock only. No functions were deployed or invoked.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
