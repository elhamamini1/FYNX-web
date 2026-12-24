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
  } finally { fs.rmSync(target, {recursive: true, force: true}); }
});
