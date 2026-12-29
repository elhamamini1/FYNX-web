'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {execFileSync} = require('node:child_process');

const root = path.resolve(__dirname, '../..');
const backend = require('../../backend/package.json');
const lock = require('../../backend/package-lock.json');

for (const [script, parts, entry] of [
  ['scripts/package-account-sync.cjs', '', 'fynxAccountSync'],
  ['ops/prepare-growth-functions.cjs', '', 'webOwnerGrowth'],
  ['ops/prepare-growth-functions.cjs', 'analytics', 'webGrowthEvent']
]) {
  test(`${entry} keeps the backend security overrides and only its required locked packages`, t => {
    const target = fs.mkdtempSync(path.join(os.tmpdir(), 'fynx-lock-test-'));
    t.after(() => fs.rmSync(target, {recursive: true}));
    execFileSync(process.execPath, [script, target], {cwd: root, env: {FYNX_GROWTH_PARTS: parts}});
    const dir = path.join(target, 'functions');
    const manifest = require(path.join(dir, 'package.json'));
    const {packages} = require(path.join(dir, 'package-lock.json'));
    assert.deepEqual(manifest.overrides, backend.overrides);
    assert.deepEqual(manifest.dependencies, packages[''].dependencies);
    for (const [file, record] of Object.entries(packages)) {
      if (file) assert.deepEqual(record, lock.packages[file], file);
    }
    assert.equal(Boolean(packages['node_modules/stripe']), !parts);
    assert.equal(packages['node_modules/web-push'], undefined);
    assert.ok(packages['node_modules/@google-cloud/firestore']);
    assert.ok(packages['node_modules/uuid']);

    // Import the isolated entry point with local SDKs and an empty test environment.
    execFileSync(process.execPath, ['-e', `
      const assert = require('node:assert/strict');
      const scan = require('./.github/scripts/fynx-api-deploy.cjs').scanTree;
      const dir = process.argv[1];
      const findings = scan(dir).filter(hit =>
        !(hit.file === '.env' && hit.finding.startsWith('hidden file') && process.argv[2] !== 'fynxAccountSync'));
      assert.deepEqual(findings, []);
      assert.equal(typeof require(dir)[process.argv[2]], 'function');
    `, dir, entry], {
      cwd: root,
      env: {GCLOUD_PROJECT: 'demo-packages', WORK_DIR: target, NODE_PATH: path.join(root, 'backend/node_modules')}
    });
  });
}
