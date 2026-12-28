'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Cli = require('../../scripts/institutional/cli.cjs');
const C = require('../../scripts/institutional/calendar.cjs');
const {repo} = require('./fixture.cjs');

const workflow = name => fs.readFileSync(path.join(__dirname, '../../.github/workflows', name + '.yml'), 'utf8');

test('the publisher sets WORK on the runner before any research steps use it', () => {
  const [job, steps] = workflow('publish-research').split(/^    steps:$/m);
  assert.doesNotMatch(job, /\brunner\.|^ +WORK:/m);
  const init = steps.indexOf('echo "WORK=$RUNNER_TEMP/research" >> "$GITHUB_ENV"');
  assert.ok(init >= 0 && init < steps.indexOf('$WORK/'));
});

test('Pages listens to both publishers independently and builds trusted main after their commits', () => {
  const pages = workflow('deploy-pages-satellite');
  const trigger = pages.match(/^  workflow_run:\n((?:    .+\n)+)/m)[1];
  const names = trigger.match(/workflows: \[(.+)\]/)[1].split(',').map(s => s.trim().replace(/['"]/g, ''));
  for (const file of ['publish-intelligence', 'translate-i18n']) {
    assert.ok(names.includes(workflow(file).match(/^name: (.+)$/m)[1]), file);
  }
  assert.match(trigger, /types: \[completed\]/);
  assert.match(trigger, /branches: \[main\]/);
  const build = pages.split('  build:')[1].split('    runs-on:')[0];
  assert.match(build, /workflow_run\.conclusion == 'success' && github\.event\.workflow_run\.head_repository\.full_name == github\.repository/);
  assert.match(pages, /ref: .*github\.event_name == 'workflow_run' && 'main' \|\| github\.sha/);
  assert.match(pages, /workflow_run\.conclusion != 'success' \|\| github\.event\.workflow_run\.head_repository\.full_name != github\.repository/);
});

test('a missed Sunday rolls forward without backdating, even with a full week of daily notes ahead', t => {
  const r = repo();
  t.after(() => fs.rmSync(r.root, {recursive: true, force: true}));
  const now = C.at('2027-01-04', '05:45');
  assert.ok(C.missed(r.config, now, () => false).some(s => s.product === 'weekly-outlook' && s.date === '2027-01-03'));
  Cli.render(r.root, {...r, now});
  const page = id => fs.readFileSync(path.join(r.root, 'research', id + '.html'), 'utf8');
  assert.match(page('weekly-outlook'), /2027-01-10T21:00:00.000Z/);
  assert.match(page('monthly-strategy'), /2027-01-04T13:00:00.000Z/);
  assert.deepEqual(Cli.store(r.root).list(), []);
});
