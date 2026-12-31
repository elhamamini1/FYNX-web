'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { FEEDS, restartLate } = require('./feed-backstop.cjs');
const now = Date.parse('2026-12-31T12:00:00Z'), ago = m => new Date(now - m * 60000).toISOString();

function fake({ age = {}, runs = {}, fail = '' }) {
  const sent = [];
  const api = async (route, body) => {
    if (fail && route.includes(fail)) throw new Error('GitHub 500');
    if (body) { sent.push([route, body]); return null; }
    if (route.startsWith('commits/')) return { commit: { committer: { date: ago(age[route.slice(8)] ?? 1) } } };
    return { workflow_runs: runs[route.match(/workflows\/([^/]+)/)[1]] || [] };
  };
  return { sent, run: () => restartLate({ api, now, log: () => {} }) };
}

test('feeds on time are left alone', async () => {
  const f = fake({ age: { 'terminal-data': 19, 'macro-data': 5, 'world-data': 59 } });
  assert.deepEqual(await f.run(), []);
  assert.equal(f.sent.length, 0);
});
test('a late feed starts its own job on main', async () => {
  const f = fake({ age: { 'terminal-data': 300 }, runs: { 'refresh-terminal-markets.yml': [{ status: 'completed', created_at: ago(300) }] } });
  assert.deepEqual(await f.run(), ['refresh-terminal-markets.yml']);
  assert.deepEqual(f.sent[0], ['actions/workflows/refresh-terminal-markets.yml/dispatches', { ref: 'main' }]);
});
test('a running or just failed job is not started again', async () => {
  for (const run of [{ status: 'in_progress', created_at: ago(30) }, { status: 'queued', created_at: ago(1) }, { status: 'completed', conclusion: 'failure', created_at: ago(3) }]) {
    assert.deepEqual(await fake({ age: { 'macro-data': 300 }, runs: { 'refresh-macro-desk.yml': [run] } }).run(), []);
  }
});
test('one unreadable feed does not stop the others', async () => {
  assert.deepEqual(await fake({ age: { 'world-data': 200 }, fail: 'terminal-data' }).run(), ['refresh-world-data.yml']);
});
test('the workflow names real jobs, can start each feed and is not triggered by them', () => {
  const dir = path.join(__dirname, '../.github/workflows'), text = fs.readFileSync(path.join(dir, 'feed-backstop.yml'), 'utf8');
  const all = new Map(fs.readdirSync(dir).map(f => { const s = fs.readFileSync(path.join(dir, f), 'utf8'); return [f, { s, name: s.match(/^name:\s*['"]?(.+?)['"]?\s*$/m)?.[1] }]; }));
  const names = [...text.split('types:')[0].matchAll(/^ {6}- '(.+)'$/gm)].map(m => m[1]);
  assert.ok(names.length > 10);
  for (const n of names) assert.ok([...all.values()].some(w => w.name === n), n);
  for (const f of FEEDS) { assert.match(all.get(f.workflow).s, /workflow_dispatch:/); assert.ok(!names.includes(all.get(f.workflow).name), f.workflow); }
});
