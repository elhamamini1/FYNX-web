'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const registry = require('./data/sources.cjs');
const license = require('./data/license.cjs');
const catalog = require('./data/datasets.cjs');
const core = require('./data/core.cjs');
const feeds = require('./data/feeds.cjs');
const { createFxService, parsePair } = require('./data/fx.cjs');

const ROOT = path.resolve(__dirname, '..');
const CLASSES = ['open', 'conditional', 'display', 'restricted', 'private', 'review'];

// ---- Registry ---------------------------------------------------------------------------
test('registry: every source is complete and ids are unique', () => {
  const ids = registry.sources.map(s => s.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(registry.sources.length >= 40, 'all existing providers are registered');
  for (const s of registry.sources) {
    assert.match(s.id, /^[a-z0-9-]+$/);
    for (const k of ['name', 'provider', 'category']) assert.ok(s[k], `${s.id}.${k}`);
    assert.ok(CLASSES.includes(s.license.class), `${s.id} license class`);
    assert.ok(s.license.summary, `${s.id} license summary`);
    if (s.license.terms) assert.match(s.license.terms, /^https:\/\//, `${s.id} terms URL`);
    assert.deepEqual(Object.keys(s.channels).sort(), ['api', 'download', 'internal', 'mcp']);
    assert.ok(Array.isArray(s.usedBy) && s.usedBy.length, `${s.id} records where it is used`);
  }
});

test('registry: only open or conditional sources can leave FYNX', () => {
  for (const s of registry.sources) {
    const external = s.channels.api || s.channels.mcp || s.channels.download;
    if (external) assert.ok(['open', 'conditional'].includes(s.license.class), `${s.id} is ${s.license.class} but has an external channel`);
    if (s.license.class === 'private') assert.ok(!Object.values(s.channels).some(Boolean), `${s.id} private data must not be pooled`);
    if (s.license.class === 'restricted') assert.ok(s.replacement && s.replacement.plan, `${s.id} restricted sources need a replacement plan`);
  }
});

test('registry: every in-repo usage path exists', () => {
  for (const s of registry.sources) for (const p of s.usedBy) {
    if (p.startsWith('FYNX-app:') || p.includes('*')) continue;
    assert.ok(fs.existsSync(path.join(ROOT, p)), `${s.id}: ${p} not found`);
  }
});

// ---- License guard -------------------------------------------------------------------------
test('license: unknown sources and channels are denied', () => {
  assert.equal(license.decide('nope', 'api').allowed, false);
  assert.equal(license.decide('sec-edgar', 'fax').allowed, false);
  assert.equal(license.decide('sec-edgar', 'api').allowed, true);
  assert.equal(license.decide('yahoo-finance', 'api').allowed, false);
  assert.equal(license.decide('yahoo-finance', 'internal').allowed, true, 'existing website use keeps working');
  assert.throws(() => license.assertDistributable('twelve-data', 'mcp'), e => e instanceof license.LicenseError && e.code === 'license_restricted');
});

test('license: FRED series are judged by their owner', () => {
  const vix = license.decide('fred', 'api', { series: 'VIXCLS' });
  assert.equal(vix.allowed, false); assert.equal(vix.redirect, 'cboe');
  assert.equal(license.decide('fred', 'api', { series: 'UNRATE' }).redirect, 'bls');
  assert.equal(license.decide('fred', 'api', { series: 'NOT_REVIEWED' }).allowed, false);
  assert.equal(license.decide('fred', 'internal', { series: 'VIXCLS' }).allowed, true);
});

test('license: notice carries attribution and terms', () => {
  const n = license.notice('ecb');
  assert.equal(n.attribution, 'Source: ECB statistics');
  assert.match(n.terms, /ecb\.europa\.eu/);
  assert.equal(license.notice('missing'), null);
});

// ---- Catalog ---------------------------------------------------------------------------------
test('catalog: datasets reference known sources and categories', () => {
  const cats = new Set(catalog.CATEGORIES.map(c => c.id));
  for (const d of catalog.datasets) {
    assert.ok(cats.has(d.category), d.id);
    for (const s of d.sources) assert.ok(registry.get(s), `${d.id} → ${s}`);
    assert.ok(['available', 'internal', 'planned'].includes(d.status), d.id);
  }
  assert.equal(catalog.CATEGORIES.length, 8);
});

test('catalog: every dataset served by the API today is licensed for the API', () => {
  for (const d of catalog.catalog().filter(x => x.status === 'available')) assert.equal(d.channels.api, true, `${d.id} is available but not API-cleared`);
});

test('catalog: available datasets point at real OpenAPI paths', () => {
  const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/openapi.json'), 'utf8'));
  const paths = Object.keys(spec.paths);
  for (const d of catalog.datasets.filter(x => x.status === 'available')) {
    const route = d.api.replace(/^POST /, '').split(',')[0].trim().replace('/*', '/');
    assert.ok(paths.some(p => p.startsWith(route)), `${d.id}: ${route}`);
  }
});

test('developer API: every public data route maps to an API-cleared source', () => {
  const { DATA_SOURCES } = require('./developer-api.cjs')._test;
  const reference = require('./developer-reference.cjs');
  for (const r of ['treasury', ...reference.routes]) {
    assert.ok(DATA_SOURCES[r], `route ${r} has a registry source`);
    assert.equal(license.decide(DATA_SOURCES[r], 'api').allowed, true, r);
  }
});

// ---- Core --------------------------------------------------------------------------------------
function clock(start = Date.parse('2026-12-17T12:00:00Z')) { let t = start; const now = () => t; now.add = ms => { t += ms; }; return now; }
const provider = (sourceId, fn) => ({ sourceId, fetch: fn });

test('core: fresh cache answers without calling the provider', async () => {
  const now = clock(); let calls = 0;
  const c = core.createDataClient({ now });
  const p = [provider('sec-edgar', async () => { calls += 1; return { v: calls }; })];
  const a = await c.get('k', { providers: p, ttlMs: 1000 });
  const b = await c.get('k', { providers: p, ttlMs: 1000 });
  assert.equal(calls, 1); assert.equal(a.cached, false); assert.equal(b.cached, true); assert.equal(b.status, 'fresh');
  now.add(1001); await c.get('k', { providers: p, ttlMs: 1000 }); assert.equal(calls, 2);
});

test('core: concurrent identical requests share one upstream call', async () => {
  let calls = 0; const c = core.createDataClient();
  const p = [provider('ecb', () => new Promise(r => setTimeout(() => { calls += 1; r(1); }, 10)))];
  const out = await Promise.all(Array.from({ length: 5 }, () => c.get('same', { providers: p })));
  assert.equal(calls, 1); assert.equal(out.length, 5);
  assert.equal(c.report().find(r => r.source === 'ecb').deduplicated, 4);
});

test('core: fails over to the next provider and records the source used', async () => {
  const c = core.createDataClient();
  const r = await c.get('fx', { providers: [provider('twelve-data', async () => { throw new Error('down'); }), provider('ecb', async () => 1.1)] });
  assert.equal(r.source, 'ecb'); assert.equal(r.data, 1.1);
});

test('core: invalid data counts as a failure', async () => {
  const c = core.createDataClient();
  const r = await c.get('v', { providers: [{ sourceId: 'a', fetch: async () => -1, validate: v => v > 0 }, provider('b', async () => 2)] });
  assert.equal(r.source, 'b');
});

test('core: serves the last good value, labelled stale, when every provider fails', async () => {
  const now = clock(); let up = true; const c = core.createDataClient({ now });
  const p = [provider('ecb', async () => { if (!up) throw new Error('down'); return 7; })];
  await c.get('s', { providers: p, ttlMs: 1000, staleTtlMs: 5000 });
  up = false; now.add(2000);
  const r = await c.get('s', { providers: p, ttlMs: 1000, staleTtlMs: 5000 });
  assert.equal(r.status, 'stale'); assert.equal(r.data, 7);
  now.add(10000);
  await assert.rejects(c.get('s', { providers: p, ttlMs: 1000, staleTtlMs: 5000 }), e => e.code === 'unavailable');
});

test('core: circuit breaker skips a failing provider until cooldown', async () => {
  const now = clock(); let calls = 0;
  const breaker = core.circuitBreaker({ now, threshold: 2, cooldownMs: 1000 });
  const c = core.createDataClient({ now, breaker });
  const bad = provider('bad', async () => { calls += 1; throw new Error('x'); });
  const good = provider('good', async () => 1);
  for (let i = 0; i < 3; i++) await c.get('b' + i, { providers: [bad, good] });
  assert.equal(calls, 2, 'third request skipped the open circuit');
  assert.equal(breaker.status('bad'), 'open');
  now.add(1000); assert.equal(breaker.status('bad'), 'half-open');
});

test('core: daily spend budget stops upstream calls and resets next day', async () => {
  const now = clock(); let calls = 0;
  const c = core.createDataClient({ now, budgets: { paid: 2 } });
  const p = [provider('paid', async () => { calls += 1; return calls; })];
  await c.get('a', { providers: p }); await c.get('b', { providers: p });
  await assert.rejects(c.get('c', { providers: p }), e => e.details.errors[0].code === 'budget_exhausted');
  assert.equal(calls, 2);
  now.add(86400000); await c.get('d', { providers: p }); assert.equal(calls, 3);
});

test('core: rate limiter respects per-second limits', () => {
  const now = clock(); const l = core.rateLimiter({ now });
  assert.ok(l.take('sec', { perSecond: 2 }).ok); assert.ok(l.take('sec', { perSecond: 2 }).ok);
  assert.equal(l.take('sec', { perSecond: 2 }).ok, false);
  now.add(1000); assert.ok(l.take('sec', { perSecond: 2 }).ok);
});

test('core: slow providers time out', async () => {
  const c = core.createDataClient({ timeoutMs: 20 });
  await assert.rejects(c.get('t', { providers: [provider('slow', () => new Promise(r => setTimeout(r, 200)))] }), e => e.details.errors[0].code === 'timeout');
});

test('core: memory store evicts the least recently used entry', async () => {
  const s = core.memoryStore({ max: 2 });
  await s.set('a', 1); await s.set('b', 2); await s.get('a'); await s.set('c', 3);
  assert.equal(await s.get('b'), null); assert.equal(await s.get('a'), 1);
});

// ---- FX service ------------------------------------------------------------------------------------
test('fx: pair parsing accepts common formats and rejects bad input', () => {
  assert.equal(parsePair('eur/usd').symbol, 'EUR/USD');
  assert.equal(parsePair('GBPJPY').symbol, 'GBP/JPY');
  assert.throws(() => parsePair('EUR/EUR'));
  assert.throws(() => parsePair('../x'));
  assert.throws(() => parsePair(''));
});

test('fx: uses Twelve Data with the server-side key and keeps the price field', async () => {
  const urls = [];
  const request = async url => { urls.push(String(url)); return { ok: true, json: async () => ({ price: '1.08345' }) }; };
  const fx = createFxService({ key: 'secret', request, ecb: async () => { throw new Error('unused'); } });
  const r = await fx.quote('EUR/USD');
  assert.equal(r.price, '1.08345'); assert.equal(r.source, 'Twelve Data'); assert.equal(r.attribution, 'Data provided by Twelve Data');
  assert.equal(JSON.stringify(r).includes('secret'), false, 'key never returned');
  await fx.quote('EURUSD'); assert.equal(urls.length, 1, 'cached for repeat requests');
});

test('fx: falls back to ECB reference cross rates', async () => {
  const ecb = async (_, { quote }) => ({ rows: [{ date: '2026-12-16', rate: { USD: '1.1000', JPY: '165.00' }[quote] }] });
  const fx = createFxService({ key: '', ecb });
  const r = await fx.quote('USD/JPY');
  assert.equal(r.source, 'ECB Data Portal'); assert.equal(Number(r.price).toFixed(4), '150.0000');
  assert.equal((await fx.quote('EUR/USD')).price, '1.1');
  await assert.rejects(fx.quote('USD/TRY'), e => e.code === 'unavailable');
});

// ---- Feed monitor -----------------------------------------------------------------------------------
test('feeds: graded fresh, late and stale against their schedule', () => {
  const f = { maxAgeMs: 1000 }, now = Date.parse('2026-12-17T12:00:00Z');
  assert.equal(feeds.grade(f, new Date(now - 500).toISOString(), now).state, 'fresh');
  assert.equal(feeds.grade(f, new Date(now - 2000).toISOString(), now).state, 'late');
  assert.equal(feeds.grade(f, new Date(now - 9000).toISOString(), now).state, 'stale');
  assert.equal(feeds.grade(f, 'garbage', now).state, 'unknown');
  assert.equal(feeds.grade(f, new Date(now + 300001).toISOString(), now).state, 'unknown');
  assert.equal(feeds.grade(f, new Date(now + 1000).toISOString(), now).ageMs, 0);
});

test('feeds: every feed lists registered sources; check() summarises', async () => {
  for (const f of feeds.feeds) for (const s of f.sources) assert.ok(registry.get(s), `${f.id} → ${s}`);
  const now = () => Date.parse('2026-12-17T12:00:00Z');
  const request = async url => url.includes('edge.json') ? { ok: false, status: 404 } : { ok: true, json: async () => ({ generatedAt: '2026-12-17T11:50:00Z', fetchedAt: '2026-12-17T11:50:00Z', updatedAt: '2026-12-17T11:50:00Z' }) };
  const r = await feeds.check({ request, now });
  assert.equal(r.summary.total, feeds.feeds.length);
  assert.equal(r.summary.unreachable, 1);
  assert.equal(r.summary.fresh, feeds.feeds.length - 1);
});

// ---- HTTP service --------------------------------------------------------------------------------------
test('service: catalog body lists every source with its license', () => {
  const { catalogBody, ipLimiter } = require('./data/service.cjs')._test;
  const b = catalogBody();
  assert.equal(b.sources.length, registry.sources.length);
  assert.ok(b.datasets.every(d => d.channels && Array.isArray(d.notices)));
  const allow = ipLimiter(2); assert.ok(allow('1')); assert.ok(allow('1')); assert.equal(allow('1'), false); assert.ok(allow('2'));
});

test('site: data.fynxfinanceworld.com files are generated from the current registry', () => {
  require('node:child_process').execFileSync(process.execPath, [path.join(ROOT, 'scripts/build-data-site.cjs'), '--check'], { stdio: 'pipe' });
});

test('deploy: FYNX Data bundle contains only its own functions and resolves every require', () => {
  const { closure } = require('../.github/scripts/fynx-data-deploy.cjs');
  const files = closure('data/service.cjs');
  assert.ok(files.includes('data/fx.cjs') && files.includes('developer-reference.cjs'));
  assert.ok(!files.some(f => /developer-api|billing|wallet/i.test(f)), 'no existing API, billing or wallet code is bundled');
});

test('deploy: permission check targets the same runtime account the functions run as', () => {
  const { RUNTIME_SA } = require('../.github/scripts/fynx-data-deploy.cjs');
  assert.equal(require('./data/service.cjs')._test.RUNTIME_SERVICE_ACCOUNT, RUNTIME_SA);
  assert.equal(RUNTIME_SA, 'fynx-c7a28@appspot.gserviceaccount.com');
});

test('positioning snapshots follow the six-hour publisher schedule and respect upstream stale flags', () => {
  const now = Date.parse('2026-12-20T12:00:00Z');
  for (const id of ['terminal-cot', 'terminal-policy']) {
    const feed = feeds.feeds.find(f => f.id === id);
    const stamp = new Date(now - 6 * 3600000).toISOString();
    assert.equal(feed.every, '6 hours');
    assert.equal(feeds.grade(feed, stamp, now).state, 'fresh');
    assert.equal(feeds.grade(feed, stamp, now, true).state, 'stale');
    assert.equal(feeds.grade(feed, stamp, now + 2 * 3600000).state, 'late');
  }
});

test('catalog and status responses vary by Origin even for non-browser clients', () => {
  const {headers} = require('./data/service.cjs')._test;
  for (const origin of [undefined,'https://example.invalid','https://fynx-data.web.app','https://data.fynxfinanceworld.com']) {
    const values = {};
    headers({get:()=>origin}, {set:(k,v)=>{values[k]=v;},vary:k=>{values.Vary=k;}});
    assert.equal(values.Vary,'Origin');
    assert.equal(values['Access-Control-Allow-Origin'],origin==='https://example.invalid' ? undefined : origin);
  }
});
