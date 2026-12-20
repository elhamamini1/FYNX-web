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
