'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const root = path.resolve(__dirname, '..');
async function setup(parts, answer = () => null, billing = 'off') {
  process.env.FYNX_GROWTH_PARTS = parts; process.env.FYNX_DASHBOARD_BILLING = billing; for (const k of Object.keys(require.cache)) if (/prepare-growth-functions|fynx-growth-deploy|\.deploy-growth/.test(k)) delete require.cache[k];
  const S = require('../.github/scripts/fynx-growth-deploy.cjs'), uploads = []; const server = http.createServer((q, r) => { let n = 0; q.on('data', d => { n += d.length; }); q.on('end', () => { uploads.push(n); r.end(); }); }); await new Promise(r => server.listen(0, '127.0.0.1', r)); S.prepare(); const dir = path.join(root, '.deploy-growth/functions'); fs.symlinkSync(path.join(__dirname, 'node_modules'), path.join(dir, 'node_modules'));
  const calls = [], D = {scanTree: () => [], gcf: async (method, url, body) => { calls.push({method, url, body}); const special = answer(method, url); if (special) return special; if (method === 'GET') throw Object.assign(Error('404'), {status: 404}); if (url.endsWith(':generateUploadUrl')) return {uploadUrl: `http://127.0.0.1:${server.address().port}/up`}; return {name: 'op', done: true}; }};
  return {S, D, dir, calls, uploads, done: () => { server.close(); fs.rmSync(path.join(root, '.deploy-growth'), {recursive: true, force: true}); delete process.env.FYNX_GROWTH_PARTS; delete process.env.FYNX_DASHBOARD_BILLING; }};
}
test('only the two chosen functions are created, with their limits, and nothing is deleted', async () => {
  const x = await setup('analytics,dashboard'); try {
    await x.S.publish({D: x.D, dir: x.dir}); const made = x.calls.filter(c => c.method === 'POST' && c.url.endsWith('/functions')).map(c => c.body); assert.deepEqual(made.map(b => b.entryPoint), ['webGrowthEvent', 'webOwnerGrowth']); assert(x.calls.every(c => c.method !== 'DELETE')); assert(x.uploads.every(n => n > 1000 && n < 500000));
    for (const b of made) { assert.equal(b.runtime, 'nodejs22'); assert.equal(b.labels['firebase-functions-codebase'], 'growth'); assert(b.maxInstances <= 5); assert.equal(b.environmentVariables.FYNX_LIFECYCLE_MAIL, 'off'); assert.equal(b.httpsTrigger.securityLevel, 'SECURE_ALWAYS'); assert.deepEqual(b.secretEnvironmentVariables, []); }
  } finally { x.done(); }
});
test('a function that belongs to something else is never overwritten', async () => { const x = await setup('analytics', (m, u) => m === 'GET' && u.endsWith('/webGrowthEvent') ? {labels: {}} : null); try { await assert.rejects(x.S.publish({D: x.D, dir: x.dir}), /not part of growth/); assert(x.calls.every(c => c.method === 'GET')); } finally { x.done(); } });
test('parts with schedules or secrets are refused here', async () => { const x = await setup('history'); try { await assert.rejects(x.S.publish({D: x.D, dir: x.dir}), /Firebase CLI/); } finally { x.done(); } });
test('the owner page gets the Stripe secret only after the owner granted access to it', async () => {
  const key = 'FYNX_CONSUMER_STRIPE_SECRET_KEY', ok = {name: `projects/1/secrets/${key}/versions/3`, state: 'ENABLED'};
  for (const [answer, message] of [[ok], [Object.assign(Error('403 PERMISSION_DENIED'), {status: 403}), /owner grants Secret Manager Viewer/], [{...ok, state: 'DISABLED'}, /no enabled version/]]) {
    const x = await setup('analytics,dashboard', (m, u) => { if (!u.includes('secretmanager')) return null; if (answer instanceof Error) throw answer; return answer; }, 'on');
    try {
      if (message) { await assert.rejects(x.S.publish({D: x.D, dir: x.dir}), message); assert(x.calls.every(c => c.method === 'GET')); assert.equal(x.uploads.length, 0); continue; }
      await x.S.publish({D: x.D, dir: x.dir}); const made = Object.fromEntries(x.calls.filter(c => c.method === 'POST' && c.url.endsWith('/functions')).map(c => [c.body.entryPoint, c.body.secretEnvironmentVariables]));
      assert.deepEqual(made.webOwnerGrowth, [{key, projectId: 'fynx-c7a28', secret: key, version: '3'}]); assert.deepEqual(made.webGrowthEvent, []); assert(!x.calls.some(c => c.url.includes('consumerLive')));
    } finally { x.done(); }
  }
});
