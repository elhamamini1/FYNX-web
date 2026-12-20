'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const {JSDOM} = require('jsdom');
const read = file => fs.readFileSync(path.join(__dirname, '../data-site/public', file), 'utf8');
const catalog = JSON.parse(read('data/catalog.json'));
const feeds = JSON.parse(read('data/feeds.json')).feeds;
const tick = () => new Promise(resolve => setImmediate(resolve));

async function page(t, url, request) {
  const target = new URL(url, 'https://data.fynxfinanceworld.com');
  const {window:w} = new JSDOM(read(target.pathname.slice(1)+'.html'), {url:target.href,runScripts:'outside-only'});
  t.after(() => w.close());
  w.AbortSignal = AbortSignal;
  w.fetch = async resource => ({ok:true,json:async () => resource.startsWith('/data/') ? JSON.parse(read(resource.split('?')[0])) : request(resource)});
  w.eval(read('assets/site.js'));
  await tick();
  return w;
}

test('catalog filters survive reload and link to a specific provider', async t => {
  const w = await page(t, '/catalog?status=available');
  assert.equal(w.document.querySelectorAll('#list .row').length, catalog.datasets.filter(d=>d.status==='available').length);
  const q = w.document.querySelector('#q');
  q.value = 'FX reference rates';
  q.dispatchEvent(new w.Event('input'));
  assert.equal(new URL(w.location.href).searchParams.get('q'), q.value);
  const next = await page(t, w.location.href);
  assert.equal(next.document.querySelector('#q').value, q.value);
  const provider = next.document.querySelector('#list .meta a');
  const detail = await page(t, provider.href);
  assert.equal(detail.document.querySelectorAll('#list details').length, 1);
  assert.ok(detail.document.querySelector('details[open] .channels').textContent.includes('Developer API'));
});

test('status rejects future timestamps, shows failures and can recheck via public snapshots', async t => {
  let offline = false, fallbacks = 0;
  const w = await page(t, '/status', url => {
    if (url.endsWith('/fynxDataStatus?site=data.fynxfinanceworld.com')) {
      if (offline) throw Error('Offline');
      return {checkedAt:new Date().toISOString(),feeds:feeds.map(({id},i)=>({id,state:i===0?'unreachable':'fresh',updatedAt:new Date(Date.now()+(i===1?600000:0)).toISOString()}))};
    }
    fallbacks++;
    const feed = feeds.find(f=>f.url===url);
    return {[feed.field]:new Date().toISOString()};
  });
  const rows = () => w.document.querySelectorAll('#list .row');
  assert.equal(rows().length, feeds.length);
  assert.equal(fallbacks,0);
  assert.match(w.document.querySelector('#overall').textContent,/2 feeds need attention/);
  offline = true;
  w.document.querySelector('#recheck').click();
  await tick();
  assert.equal(fallbacks,feeds.length);
  assert.equal(rows().length, feeds.length);
  assert.match(w.document.querySelector('#overall').textContent,/All feeds on schedule/);
});

test('compare only published datasets and hand the same selection to Enterprise', async t => {
  const w = await page(t,'/catalog?status=preview&compare=unknown,filings');
  const get = selector=>w.document.querySelector(selector);
  assert.equal(w.document.querySelectorAll('#list .row').length,6);
  assert.equal(w.document.querySelectorAll('#selection article').length,1);
  get('#list [data-pick="revenue"]').click();
  assert.equal(new URL(w.location.href).searchParams.get('compare'),'filings,revenue');
  const plan = new URL(get('.compare-footer a').href);
  assert.equal(plan.pathname,'/enterprise/');
  assert.equal(plan.hash,'#capacity');
  assert.equal(plan.searchParams.get('datasets'),'filings,revenue');
  const next = await page(t,w.location.href);
  assert.equal(next.document.querySelectorAll('#selection article').length,2);
  get('[data-clear]').click();
  assert.ok(get('#selection').hidden);
  assert.equal(new URL(w.location.href).searchParams.get('compare'),null);
});

test('a specific operation in a family links to the exact request', async t => {
  const w = await page(t,'/catalog?q=portfolio%2Fdrawdown');
  const link = new URL(w.document.querySelector('#list .detailslink').href);
  assert.equal(link.searchParams.get('endpoint'),'portfolio/drawdown');
  assert.equal(link.hash,'#request-builder');
});

test('standalone request examples use the published input, scope and matching reference for every route', async t => {
  const readSite = file => fs.readFileSync(path.join(__dirname,'..',file),'utf8');
  const {window:w} = new JSDOM(readSite('api/index.html'),{runScripts:'outside-only',url:'https://www.fynxfinanceworld.com/api/?endpoint=markets%2Ffx'});
  const docs = new JSDOM(readSite('api/docs.html'));
  t.after(()=>{w.close();docs.window.close();});
  const get = selector=>w.document.querySelector(selector);
  const spec = JSON.parse(readSite('api/openapi.json'));
  const requests = [];
  w.AbortSignal = AbortSignal;
  w.fetch = async url=>{requests.push(url);return {ok:true,json:async()=>spec};};
  w.eval(readSite('assets/js/coverage-index.js'));
  w.eval(readSite('api/request-builder.js'));
  await tick();
  const picker=get('#operation');
  assert.equal(picker.value,'markets/fx');
  assert.deepEqual([...picker.options].map(o=>o.value).sort(),[...w.FynxRequestRoutes].sort());
  get('[data-code=json]').click();
  for(const option of picker.options) {
    const route=option.value;
    picker.value=route;
    picker.dispatchEvent(new w.Event('change'));
    const post=spec.paths['/v1/'+route].post;
    assert.deepEqual(JSON.parse(get('#operation-code').textContent),post.requestBody.content['application/json'].example);
    assert.equal(get('#operation-scope').textContent,post['x-fynx-scope']);
    assert.equal(new URL(get('#open-operation').href).searchParams.get('endpoint'),route);
    assert.equal(new URL(get('#operation-team').href).searchParams.get('operation'),route);
    assert.ok(docs.window.document.getElementById(get('#operation-docs').hash.slice(1)),route);
  }
  assert.deepEqual(requests,['/api/openapi.json']);
});
