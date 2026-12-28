import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {handle, SolUsdcRelay} from './worker.mjs';
import {SOL, USDC, QUOTE_PATH, lamports, format, params, readQuote} from '../../assets/js/finance/sol-usdc.mjs';
import {mount} from '../../assets/js/finance/sol-usdc-view.mjs';

const site = 'https://fynxnews.com';
const fixture = (amount = '1000000000') => ({
  resource: 'agent.solQuote', state: 'available', servedAt: Date.now(), observedAt: null, freshness: 'unknown',
  data: {...params(amount), submitted: false, outAmount: '59152413', minOut: '58856651',
    fee: {mint: USDC, side: 'output', amount: '237559', bps: 40, feeBps: 40, recipient: 'private'}}
});

test('integer SOL conversion covers the smallest unit, exact precision and uint64 bounds', () => {
  for (const [input, result] of [['1','1000000000'], ['0.01','10000000'], ['.01','10000000'],
    ['0.000000001','1'], ['9007199.254740993','9007199254740993'], ['18446744073.709551615','18446744073709551615']])
    assert.equal(lamports(input), result);
  for (const input of ['','0','0.000000000','-1','1.0000000000','0.0000000001','18446744073.709551616','1e2','1,2','1 SOL','NaN',1])
    assert.equal(lamports(input), null);
});

test('historical quote keeps the full net output and treats minimum and fee as separate disclosures', () => {
  const body = fixture(), {data} = readQuote(body, body.data.amount);
  assert.equal(format(data.outAmount, 6), '59.152413');
  assert.notEqual(format(data.outAmount, 6), '58.914854');
  assert.equal(format(data.minOut, 6), '58.856651');
  assert.equal(format(data.fee.amount, 6), '0.237559');
  assert.equal(data.networkFeeLamports, null);
  assert.equal(data.fee.recipient, undefined);
  body.data.fee = {side: 'input', mint: SOL, amount: '4000000', feeBps: 40};
  body.data.networkFeeLamports = '5000';
  const input = readQuote(body, body.data.amount);
  assert.equal(format(input.data.fee.amount, 9), '0.004000000');
  assert.equal(format(input.data.networkFeeLamports, 9), '0.000005000');
  assert.equal(input.data.outAmount, body.data.outAmount);
});

test('the two independent comparison examples round exactly as returned', () => {
  for (const [input, out, min, fee, formatted] of [
    ['1','58913317','58618751','236599',['58.913317','58.618751','0.236599']],
    ['0.01','589126','586181','2365',['0.589126','0.586181','0.002365']]]) {
    const body = fixture(lamports(input));
    Object.assign(body.data, {outAmount: out, minOut: min});
    body.data.fee.amount = fee;
    const {data} = readQuote(body, lamports(input));
    assert.deepEqual([data.outAmount, data.minOut, data.fee.amount].map(n => format(n, 6)), formatted);
  }
});

test('missing, contradictory or unverifiable fee details are unavailable, never zero', () => {
  for (const patch of [null, {mint: SOL}, {mint: 'other'}, {side: 'input'}, {side: 'unknown'},
    {feeBps: 55}, {feeBps: null}, {amount: null}, {amount: '1.2'}]) {
    const body = fixture();
    body.data.fee = patch && {...body.data.fee, ...patch};
    const {data} = readQuote(body, body.data.amount);
    assert.equal(data.fee, null);
    assert.equal(data.outAmount, '59152413');
  }
});

test('reject wrong operation, stale or submitted data, invalid mints, amounts, minimum, precision and slippage', () => {
  const q = fixture();
  for (const patch of [{resource:'swap'}, {state:'partial'}, {freshness:'stale'}, {servedAt:null},
    {observedAt:q.servedAt+1}, {data:null}]) assert.equal(readQuote({...q, ...patch}, q.data.amount), null);
  for (const patch of [{inputMint:USDC}, {outputMint:SOL}, {amount:'1'}, {amount:1}, {slippageBps:'50'}, {slippageBps:100},
    {inputDecimals:6}, {outputDecimals:9}, {submitted:true}, {submitted:null}, {outAmount:'0'}, {minOut:'0'},
    {minOut:'59152414'}, {minOut:'10'}, {outAmount:'1.001'}, {outAmount:'-5'}, {minOut:1}, {outAmount:'18446744073709551616'}])
    assert.equal(readQuote({...q,data:{...q.data,...patch}}, q.data.amount), null);
});

function binding(values = new Map()) {
  const relay = new SolUsdcRelay({storage: {kv: {get: k => values.get(k), put: (k,v) => values.set(k,v)}}});
  return {SOL_USDC_PILOT:'enabled', SOL_USDC:{idFromName: name => name,
    get: () => ({fetch: (url, init) => relay.fetch(new Request(url, init))})}};
}
function post(env, overrides = {}) {
  const {body = params('1000000000'), headers = {}, url = site + QUOTE_PATH, method = 'POST'} = overrides;
  return handle(new Request(url, {method, headers: {
    'Content-Type':'application/json', Origin:site, 'CF-Connecting-IP':'test-client',
    'Sec-Fetch-Site':'same-origin', ...headers
  }, body: method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body)}), env, () => assert.fail('unexpected origin'));
}

test('the deployed configuration is off and the flag only affects the canonical trading costs document', async () => {
  const config = JSON.parse(readFileSync(new URL('./wrangler.jsonc', import.meta.url)));
  assert.equal(config.vars.SOL_USDC_PILOT, 'disabled');
  assert.equal((await post(config.vars)).status, 404);
  const serve = async (path, env) => (await handle(new Request(site + path), env,
    () => new Response('<head></head><div data-finance="trading-costs"></div>', {headers:{'Content-Type':'text/html'}}))).text();
  assert.doesNotMatch(await serve('/tools/trading-costs?pilot=1', config.vars), /sol-usdc/);
  assert.doesNotMatch(await serve('/tools/crypto', binding()), /sol-usdc/);
  assert.match(await serve('/tools/trading-costs', binding()), /data-sol-usdc/);
});

test('origin, method, JSON, size, exact pair, base units and parameters are checked before forwarding', async t => {
  const request = t.mock.method(globalThis, 'fetch', () => { throw Error('unexpected request'); });
  const env = binding();
  for (const [change, status] of [[{method:'GET'},405], [{headers:{Origin:'null'}},403],
    [{headers:{'Sec-Fetch-Site':'cross-site'}},403], [{headers:{'Content-Type':'text/plain'}},415],
    [{url:site + QUOTE_PATH + '?token=x'},400], [{body:'{'},400], [{body:' '.repeat(600)},400],
    [{body:null},400]]) assert.equal((await post(env, change)).status, status);
  for (const extra of [{wallet:'bad'}, {url:'https://example.org'}, {inputMint:USDC}, {outputMint:SOL},
    {amount:'1.0'}, {amount:1}, {amount:'0'}, {amount:'-1'}, {amount:'01'}, {slippageBps:49}])
    assert.equal((await post(env, {body:{...params('1'),...extra}})).status, 400);
  assert.equal(request.mock.callCount(), 0);
});

test('share only concurrent identical requests, strip identifying fields and never follow redirects', async t => {
  let finish;
  const request = t.mock.method(globalThis, 'fetch', (url, init) => {
    assert.equal(url, 'https://www.bitpont.com/api/v1/agent/swap/solana/quote');
    assert.equal(init.method, 'POST');
    assert.equal(init.redirect, 'manual');
    assert.deepEqual(init.headers, {'Content-Type':'application/json', Accept:'application/json'});
    assert.deepEqual(JSON.parse(init.body), params('1000000000'));
    return new Promise(resolve => { finish = () => resolve(Response.json(fixture())); });
  });
  const env = binding(), a = post(env, {headers:{Authorization:'test', Cookie:'test'}}), b = post(env);
  await new Promise(setImmediate);
  assert.equal(request.mock.callCount(), 1);
  finish();
  for (const response of await Promise.all([a,b])) {
    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control'), /no-store/);
    assert.equal((await response.json()).data.fee.recipient, undefined);
  }
  const next = post(env);
  await new Promise(setImmediate);
  assert.equal(request.mock.callCount(), 2);
  finish();
  await next;
});

test('429 cooldown survives a new instance, including Retry-After dates and remaining=0', async t => {
  for (const [status, headers] of [[429,{'Retry-After':'17'}],[429,{'Retry-After':new Date(Date.now()+20000).toUTCString()}],
    [200,{'RateLimit-Remaining':'0','RateLimit-Reset':'19'}]]) {
    const values = new Map();
    const request = t.mock.method(globalThis, 'fetch', async () => Response.json(fixture(), {status,headers}));
    assert.equal((await post(binding(values))).status, status);
    const response = await post(binding(values), {body:params('1')});
    assert.equal(response.status, 429);
    assert.ok(Number(response.headers.get('retry-after')) >= 16);
    assert.equal(request.mock.callCount(), 1);
    request.mock.restore();
  }
});

test('provider downtime with Retry-After stays distinct from a client rate limit', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => new Response(null, {status:502, headers:{'Retry-After':'60'}}));
  const env = binding();
  for (let i = 0; i < 2; i++) {
    const response = await post(env);
    assert.equal(response.status, 503);
    assert.ok(Number(response.headers.get('retry-after')) >= 59);
    assert.equal((await response.json()).error, 'unavailable');
  }
  assert.equal(request.mock.callCount(), 1);
});

test('bound per-client and aggregate traffic and enforce sliding outbound minute and day budgets', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json(fixture()));
  const env = binding();
  for (let i = 0; i < 30; i++) assert.equal((await post(env)).status, 200);
  assert.equal((await post(env)).status, 429);
  assert.equal((await post(env, {headers:{'CF-Connecting-IP':'other'}})).status, 429);
  assert.equal(request.mock.callCount(), 30);
  const day = binding(new Map([['next',42],['t42',Date.now()-1000]]));
  assert.ok(Number((await post(day)).headers.get('retry-after')) >= 86398);
  const batch = binding(), replies = await Promise.all(Array.from({length:301}, (_,i) =>
    post(batch, {headers:{'CF-Connecting-IP':String(i)}})));
  assert.equal(replies.filter(r => r.status === 200).length, 300);
  assert.equal(replies.at(-1).status, 429);
  assert.equal(request.mock.callCount(), 31);
});

test('malformed, oversized, unavailable, old, redirect, transport and timeout responses fail closed', async t => {
  const request = t.mock.method(globalThis, 'fetch');
  for (const result of [new Response('not JSON'), new Response('{',{headers:{'Content-Type':'application/json'}}),
    Response.json({message:'x'.repeat(17000)}), Response.json({...fixture(),state:'unavailable'}),
    Response.json({...fixture(),servedAt:Date.now()-60000}), new Response(null,{status:503}),
    Response.redirect('https://example.org'), null]) {
    request.mock.mockImplementation(async () => { if (!result) throw Error('private'); return result; });
    const response = await post(binding());
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), {error:'unavailable'});
  }
  t.mock.method(AbortSignal, 'timeout', () => AbortSignal.abort());
  request.mock.mockImplementation(async (_, init) => init.signal.throwIfAborted());
  assert.equal((await post(binding())).status, 504);
});

test('one mount, keyboard form submission, stale reply rejection, offline recovery and scenario reset', async t => {
  const dom = new JSDOM('<main><section></section></main>');
  const {window} = dom, section = window.document.querySelector('section');
  t.after(() => { window.close(); delete globalThis.window; });
  globalThis.window = window;
  t.mock.getter(globalThis, 'navigator', () => window.navigator);
  const el = (tag, attrs, ...children) => {
    const node = window.document.createElement(tag);
    for (const [k,v] of Object.entries(attrs || {})) node.setAttribute(k,v);
    node.append(...children);
    return node;
  };
  const replies = [];
  const request = t.mock.method(globalThis, 'fetch', (url, init) => {
    assert.equal(url, QUOTE_PATH);
    assert.equal(init.credentials, 'omit');
    assert.equal(init.referrerPolicy, 'strict-origin');
    return new Promise(resolve => replies.push(resolve));
  });
  mount(section, el);
  mount(section, el);
  const input = section.querySelector('input'), form = section.querySelector('form');
  const enter = () => form.dispatchEvent(new window.Event('submit',{cancelable:true}));
  const type = value => { input.value = value; input.dispatchEvent(new window.Event('input')); };
  const flush = () => new Promise(setImmediate);
  assert.equal(input.value, '1');
  type('0'); enter();
  assert.equal(input.getAttribute('aria-invalid'), 'true');
  assert.equal(request.mock.callCount(), 0);
  type('1'); enter(); enter();
  assert.equal(request.mock.callCount(), 1);
  type('0.01'); enter();
  assert.equal(request.mock.calls[0].arguments[1].signal.aborted, true);
  const small = fixture('10000000');
  Object.assign(small.data, {outAmount:'589126', minOut:'586181'});
  small.data.fee.amount = '2365';
  replies[1](Response.json(small));
  await flush();
  replies[0](Response.json(fixture()));
  await flush();
  assert.match(section.textContent, /0\.589126/);
  assert.match(section.textContent, /0\.002365/);
  assert.match(section.textContent, /Source time unavailable/);
  assert.doesNotMatch(section.textContent, /59\.152413/);
  section.parentElement.dispatchEvent(new window.Event('fynx:scenario-open'));
  assert.doesNotMatch(section.textContent, /0\.589126/);
  t.mock.getter(window.navigator, 'onLine', () => false);
  enter();
  assert.match(section.textContent, /offline/);
  assert.equal(request.mock.callCount(), 2);
});
