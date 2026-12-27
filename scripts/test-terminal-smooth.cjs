/* Terminal speed and layout guards: the heatmap labels, the AI Lab trees, phone rows, leaks and the trade job. No network. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), {spawnSync} = require('node:child_process');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), ML = require('../assets/js/terminal/mllab-core.js');

test('heatmap labels: many labels are fitted in a few layout passes, with the same result as one by one', () => {
  const src = read('assets/js/terminal/heatmaps.js'), a = src.indexOf('  function fitText(sv) {'), b = src.indexOf('  function tileSVG(');
  let layouts = 0, stale = true;
  const width = (text, size) => text.length * size * 0.6;
  const label = (text, max, size) => { const at = {'font-size': String(size)}, n = {dataset: {fit: String(max)}, style: {}, kids: [], text, getAttribute: k => at[k], setAttribute: (k, v) => { at[k] = v; stale = true; }, append: x => n.kids.push(x), getComputedTextLength: () => { if (stale) { layouts++; stale = false; } return width(n.text, Number(at['font-size'])); }}; Object.defineProperty(n, 'textContent', {get: () => n.text, set: v => { n.text = v; stale = true; }}); return n; };
  const fitText = new Function('svg', src.slice(a, b) + '; return fitText;')(() => ({}));
  const labels = Array.from({length: 300}, (_, i) => label('TECHNOLOGY AND MORE'.slice(0, 3 + i % 16), 12 + i % 50, 9 + i % 12)), names = labels.map(n => n.text);
  fitText({querySelectorAll: () => labels});
  assert.ok(layouts <= 10, `${layouts} layout passes for 300 labels`);
  labels.forEach((n, i) => { if (n.style.display === 'none') return; assert.ok(n.getComputedTextLength() <= Number(n.dataset.fit) + 0.1 * n.text.length, names[i]); if (n.text !== names[i]) assert.ok(n.text.endsWith('…') && names[i].startsWith(n.text.slice(0, -1)) && n.kids.length === 1); });
});

test('AI Lab trees: the fast split search finds the same tree as testing every threshold', () => {
  const rand = ML.rng(5), n = 700, X = Array.from({length: n}, () => { const r = Array.from({length: 6}, () => ML.gauss(rand)); r[2] = Math.round(r[2]); r[4] = r[0] * 3; return r; }), y = X.map(r => Math.tanh(r[0] + r[2]) + ML.gauss(rand) * 0.4), idx = X.map((_, i) => i);
  const thr = X[0].map((_, f) => { const v = X.map(r => r[f]).sort((a, b) => a - b), t = new Set(); for (let k = 1; k < 12; k++) t.add(v[Math.floor(k * n / 12)]); return [...t]; });
  const slow = []; (function build(ids, d) {
    const sum = ids.reduce((a, i) => a + y[i], 0), me = slow.length; slow.push([sum / ids.length]); if (d >= 4 || ids.length < 60) return me;
    let best = null, gain = 1e-12; const base = sum * sum / ids.length;
    for (let f = 0; f < 6; f++) for (const t of thr[f]) { let nl = 0, sl = 0; for (const i of ids) if (X[i][f] <= t) { nl++; sl += y[i]; } const nr = ids.length - nl; if (nl < 30 || nr < 30) continue; const g = sl * sl / nl + (sum - sl) ** 2 / nr - base; if (g > gain) { gain = g; best = [f, t]; } }
    if (!best) return me; slow[me] = [...best, 0, 0]; slow[me][2] = build(ids.filter(i => X[i][best[0]] <= best[1]), d + 1); slow[me][3] = build(ids.filter(i => X[i][best[0]] > best[1]), d + 1); return me;
  })(idx, 0);
  assert.ok(slow.length > 10); assert.deepEqual(ML.growTree(X, y, idx, {depth: 4, minLeaf: 30, mtry: 6, thr, rand}), slow);
});

test('phones: the margin for lone action buttons never applies to list rows', () => {
  const rules = read('assets/css/terminal-phone.css').split('\n').filter(l => /\.tp-b>button:not\(\.tp-link\)/.test(l)); assert.equal(rules.length, 2);
  for (const r of rules) for (const c of ['.fx-row', '.fx-mood', '.fx-odds']) assert.ok(r.includes(`:not(${c})`), c);
  assert.doesNotMatch(read('assets/css/terminal-all.css'), /^\.fx-sess\{display:inline-block/m, 'the session badge must not restyle the exchange rows');
});

test('nothing piles up: page-wide listeners of map controls let go once their panel is gone', () => {
  const map = read('assets/js/terminal/satellite-map.js'); assert.equal((map.match(/document\.addEventListener\('click'/g) || []).length, (map.match(/document\.removeEventListener\('click', away\)/g) || []).length);
  assert.ok(read('assets/js/terminal/markets-dash.js').includes('R[k]()?.catch?.('), 'panels that draw at once return nothing');
});

test('release: changed files get a new address on the live site, so nobody keeps the slow ones from their cache', () => {
  const {ASSETS, rewriteReferences} = require('./build-release-assets.cjs'), page = rewriteReferences(read('terminal.html'), 'terminal.html', new Set(ASSETS));
  for (const f of ['css/terminal-all.css', 'css/terminal-phone.css', 'js/macro-desk/model.js', ...['app', 'heatmaps', 'investor-kit', 'live-desk', 'markets-dash', 'mllab-core', 'mllab', 'optlab', 'pages', 'quantlab-strategy', 'satellite-map', 'studio-core', 'world'].map(n => `js/terminal/${n}.js`)]) {
    const pin = page.match(new RegExp(`/assets/${f.replace(/\./g, '\\.')}\\?v=([^"]+)`))?.[1]; assert.ok(pin >= '20261224-smooth-1', `${f} ${pin}`);
  }
});

test('trade job: a source that refuses is reported apart from a real fault', {skip: process.platform === 'win32'}, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fynx-trade-')); fs.writeFileSync(path.join(dir, 'curl'), '#!/bin/sh\necho "curl: (22) error: 403" >&2\nexit 22\n', {mode: 0o755});
  const run = spawnSync(process.execPath, [path.join(root, 'scripts/refresh-trade-flows.cjs'), path.join(dir, 'out')], {env: {...process.env, PATH: dir + path.delimiter + process.env.PATH}, encoding: 'utf8'});
  fs.rmSync(dir, {recursive: true}); assert.equal(run.status, 75); assert.match(run.stderr, /CEPII did not answer/);
});


test('concurrent reads share a request, failures and successful reads are both released', async () => {
  const src = read('assets/js/terminal/app.js');
  const code = src.slice(src.indexOf('  const reads = new Map()'), src.indexOf('  async function research('));
  let calls = 0;
  const get = new Function('fetch', code+';return getJSON;')(async () => {
    calls++;
    return {ok:calls > 1, status:503, text:async()=>JSON.stringify({calls})};
  });
  const a = get('/history'), b = get('/history');
  assert.equal(a,b);
  await assert.rejects(a,/503/);
  assert.deepEqual(await get('/history'), {calls:2});
  assert.deepEqual(await get('/history'), {calls:3});
});

test('a calculation can finish for a remaining panel, stops after both views close and can retry', async () => {
  const src = read('assets/js/terminal/quantlab.js');
  const code = src.slice(src.indexOf('  function viewJob('),src.indexOf('  /* --- linear algebra'));
  const job = new Function(code+';return viewJob;')(), cache = new Map();
  const one = {isConnected:true}, two = {isConnected:true};
  const run = async check => {check(); return 42;};
  const a = job(cache,'first',one,run);
  assert.equal(job(cache,'first',two,run),a);
  one.isConnected = false;
  assert.equal(await a,42);
  assert.equal(cache.get('first').views,null);
  const b = job(cache,'other',two,run);
  two.isConnected = false;
  await assert.rejects(b,{name:'AbortError'});
  assert.ok(!cache.has('other'));
  two.isConnected = true;
  assert.equal(await job(cache,'other',two,run),42);
});

test('yielding between training steps preserves model outputs',async () => {
  const X = Array.from({length:120},(_,i)=>[i/120,Math.sin(i)]);
  const y = X.map(([x,z])=>Number(x+z>0));
  for (const [fit,args] of [[ML.mlpFit,[X,y,{epochs:3}]],[ML.forestFit,[X,y,{trees:4}]],
    [ML.gbmFit,[X,y,{rounds:4}]],[ML.gmmFit,[X,2,{iters:4}]]]) {
    const original = fit(...args), sliced = await fit(...args,()=>{});
    for(const row of X) assert.deepEqual(sliced.predict(row),original.predict(row));
  }
  assert.deepEqual(await ML.egNull(60,42,7,()=>{}),ML.egNull(60,42,7));
});

test('Professional market requests share in-flight reads and retry after failure', async () => {
  const app = read('assets/js/terminal/app.js');
  const create = new Function('location', 'fetch', app.slice(app.indexOf('  const marketProxy ='), app.indexOf('  // One request per market and range')) + ';return fnMarket;');
  const calls = [];
  let fail = false;
  const fetch = async url => {
    calls.push(url);
    if (fail) throw new Error('offline');
    if (url.startsWith('/')) return new Response('static page', {status: 404});
    return Response.json({rows: [1]});
  };
  const get = create({hostname: 'fynxnews.com'}, fetch);
  const q = {op: 'chart', symbol: 'SPY'};
  const a = get(q), b = get({symbol: 'SPY', op: 'chart'});
  assert.equal(a, b);
  await Promise.all([a, b, get({...q, symbol: 'AAPL'}), get(q, 9000)]);
  assert.equal(calls.length, 3);
  assert.ok(calls.every(u => u.startsWith('https://fynxfinanceworld.vercel.app/fn/market.js?')));
  fail = true;
  await assert.rejects(get(q), /offline/);
  fail = false;
  assert.deepEqual(await get(q), {rows: [1]});
  assert.equal(calls.length, 5);
  const search = {op: 'search', q: 'Apple'};
  await Promise.all([get(search), get(search)]);
  assert.equal(calls.length, 7, 'repeated Finder searches keep independent responses');
  const hosted = create({hostname: 'localhost'}, fetch);
  await hosted(q);
  await hosted(q);
  assert.deepEqual(calls.slice(7).map(url => url.startsWith('/')), [true, false, false]);
});

test('chart grids measure all attached tiles before painting any of them', () => {
  const src = read('assets/js/terminal/studio-markets.js');
  const {chartQueue, paintCharts} = new Function(src.slice(src.indexOf('  const chartQueue ='), src.indexOf('  async function drawChart(')) + ';return {chartQueue, paintCharts};')();
  const log = [];
  for (let i = 0; i < 4; i++) {
    chartQueue.set({isConnected: i !== 1, get clientWidth() { log.push('read' + i); return 430; }, clientHeight: 222}, (w, h) => {
      assert.deepEqual([w, h], [430, 222]);
      log.push('paint' + i);
    });
  }
  paintCharts();
  assert.deepEqual(log, ['read0', 'read2', 'read3', 'paint0', 'paint2', 'paint3']);
  assert.equal(chartQueue.size, 0);
});
