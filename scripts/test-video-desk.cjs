'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const root = path.join(__dirname, '..');
const script = fs.readFileSync(path.join(root, 'assets/js/fx-desks.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'video.html'), 'utf8');
const clip = (id, title) => ({id, title, publishedAt:new Date().toISOString(), publisher:'Publisher'});
const replay = clip('AbCdEfGhIj1', 'Closing markets replay');
const stream = {...clip('AbCdEfGhIj2', 'Morning markets'), live:true};
const story = clip('AbCdEfGhIj3', 'Latest earnings');
const tick = () => new Promise(resolve => setImmediate(resolve));

async function setup(t, {age = 0, url = '/video', fail = false, consent = true} = {}) {
  const dom = new JSDOM(html, {url:'https://example.vercel.app'+url, runScripts:'outside-only'});
  const w = dom.window, doc = w.document;
  t.after(() => w.close());
  w.FynxConsent = {allows: name => consent && name === 'personalization'};
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event('close')); };
  let finishLive, unavailable = fail;
  const live = new Promise(resolve => { finishLive = resolve; });
  w.FynxTV = {load: kind => kind === 'live' ? live : Promise.resolve(null)};
  w.fetch = async () => ({ok:!unavailable, json:async () => ({items:[story]})});
  w.eval(script);
  await tick();
  return {w, doc, recover:() => {unavailable = false;}, finish:() => finishLive(fail ? null : {
    fetchedAt:new Date(Date.now()-age).toISOString(), items:[stream], broadcasts:[replay]
  })};
}

test('a slow live feed leaves the library usable, preserves the selected filter and keeps replays outside Live', async t => {
  const {doc, finish} = await setup(t);
  assert.equal(doc.querySelector('.fxv-hero-title').textContent, story.title);
  assert.equal(doc.querySelector('.fxv-hero iframe'), null);
  const live = [...doc.querySelectorAll('.fxv-chip')].find(b => b.textContent === 'Live');
  live.click(); finish(); await tick();
  const cards = () => [...doc.querySelectorAll('[data-video-results] .fxv-title')].map(n => n.textContent);
  assert.deepEqual(cards(), [stream.title]);
  assert.equal(doc.querySelector('section[aria-label="Latest broadcasts"] .fxv-title').textContent, replay.title);
  const search = doc.querySelector('#video-search'); search.value = 'unmatched';
  search.form.dispatchEvent(new doc.defaultView.Event('submit', {cancelable:true}));
  assert.deepEqual(cards(), []);
});

test('stale live flags expire, shared video metadata resolves, and Watch later responds to changes in another tab', async t => {
  const {doc, w, finish} = await setup(t, {age:86400000, url:'/video?v='+replay.id});
  finish(); await tick();
  assert.equal(doc.querySelector('section[aria-label="Live now"]'), null);
  assert.equal(doc.querySelector('dialog .fxv-info h2').textContent, replay.title);
  assert.equal(doc.querySelectorAll('.fxv-stage iframe').length, 1);
  doc.querySelector('.fxv-actions button[aria-pressed]').click();
  assert.equal(JSON.parse(w.localStorage.getItem('fynx_video_watch_later_v1'))[0].id, replay.id);
  doc.querySelector('.fxv-close').click();
  assert.equal(doc.querySelector('.fxv-stage iframe'), null);
  [...doc.querySelectorAll('.fxv-chip')].find(b => b.textContent === 'Watch later').click();
  assert.equal(doc.querySelector('[data-video-results] .fxv-title').textContent, replay.title);
  w.localStorage.removeItem('fynx_video_watch_later_v1');
  w.dispatchEvent(new w.StorageEvent('storage', {key:'fynx_video_watch_later_v1'}));
  assert.equal(doc.querySelector('[data-video-results] .fxv-card'), null);
});

test('retry recovers an empty feed without a page reload', async t => {
  const {doc, finish, recover} = await setup(t, {fail:true});
  finish(); await tick();
  const retry = doc.querySelector('[data-video-hero] button');
  assert.equal(retry.textContent, 'Retry video feed');
  recover(); retry.click(); await tick();
  assert.equal(doc.querySelector('.fxv-hero-title').textContent, story.title);
  assert.equal(doc.querySelector('.fxv-hero iframe'), null);
});

async function publicPage(t, respond, prepare) {
  const dom = new JSDOM(html,{url:'https://fynxnews.com/video',runScripts:'outside-only'});
  const w = dom.window;
  t.after(()=>w.close());
  prepare?.(w);
  const calls = [];
  w.fetch = async url => {
    calls.push(url);
    const data = respond(url);
    return {ok:!!data, json:async()=>data};
  };
  w.eval(script);
  await tick();
  return {doc:w.document,calls};
}

test('a first visit to the public Video page survives an unreachable feed and empty storage', async t => {
  const packaged = JSON.parse(fs.readFileSync(path.join(root,'assets/world/video.json'),'utf8'));
  assert.ok(packaged.items.length > 10);
  assert.equal(packaged.live.length,0);
  const {doc,calls} = await publicPage(t,url=>url.startsWith('/') ? packaged : null);
  assert.match(calls[0],/world-data\/video\.json$/);
  assert.equal(calls[1],'/assets/world/video.json');
  assert.equal(calls.length,2);
  assert.ok(doc.querySelector('.fxv-hero-title')?.textContent);
  assert.ok(doc.querySelector('[aria-label="Latest broadcasts"] .fxv-card'));
  assert.ok(doc.querySelector('[aria-label="Top videos"] .fxv-card'));
  assert.equal(doc.querySelector('.fxv-hero-live').hidden,true);
});

test('a published stream expires while the page stays open, without losing the archive', async t => {
  const data={items:[story],broadcasts:[replay],live:[stream],liveCheckedAt:new Date().toISOString()};
  let expire;
  const {doc,calls}=await publicPage(t,()=>data,w=>{
    const timer=w.setTimeout.bind(w);
    w.setTimeout=(callback,ms)=>ms>890000 ? (expire=callback, 12345) : timer(callback,ms);
  });
  assert.equal(calls.length,1);
  assert.equal(doc.querySelector('.fxv-hero-title').textContent,stream.title);
  assert.equal(doc.querySelectorAll('[aria-label="Live now"] .fxv-card').length,1);
  expire();
  assert.equal(doc.querySelector('[aria-label="Live now"]'),null);
  assert.equal(doc.querySelector('.fxv-hero-title').textContent,replay.title);
  const {doc:stale}=await publicPage(t,()=>({...data,liveCheckedAt:new Date(Date.now()-910000).toISOString()}));
  assert.equal(stale.querySelector('[aria-label="Live now"]'),null);
  assert.equal(stale.querySelector('.fxv-hero-title').textContent,replay.title);
  [...stale.querySelectorAll('.fxv-chip')].find(b=>b.textContent==='Live').click();
  assert.equal(stale.querySelector('[data-video-results] .fxv-card'),null);
  assert.ok(stale.querySelector('[data-video-results] a[href$="/live"]'));
});

test('without a yes to personalization, opened videos are not remembered', async t => {
  const {w, doc, finish} = await setup(t, {consent: false});
  finish(); await tick();
  [...doc.querySelectorAll('.fxv-card')].find(b => b.textContent.includes(story.title)).click();
  doc.querySelector('.fxv-dialog').close();
  assert.equal(doc.querySelector('[aria-label="Recently watched"]'), null);
  assert.equal(w.localStorage.getItem('fynx_video_recent_v1'), null);
});

test('opened videos appear under Recently watched on this device and can be cleared', async t => {
  const {w, doc, finish} = await setup(t);
  finish(); await tick();
  assert.equal(doc.querySelector('[aria-label="Recently watched"]'), null);
  [...doc.querySelectorAll('.fxv-card')].find(b => b.textContent.includes(story.title)).click();
  doc.querySelector('.fxv-dialog').close();
  const shelf = doc.querySelector('[aria-label="Recently watched"]');
  assert.ok(shelf);
  assert.deepEqual([...shelf.querySelectorAll('.fxv-title')].map(n => n.textContent), [story.title]);
  assert.equal(JSON.parse(w.localStorage.getItem('fynx_video_recent_v1')).length, 1);
  shelf.querySelector('.fxv-clear').click();
  assert.equal(doc.querySelector('[aria-label="Recently watched"]'), null);
  assert.equal(w.localStorage.getItem('fynx_video_recent_v1'), null);
});

test('video menu links clear stale search filters, including while the TV shelf is loading', async t => {
  const {w, doc, finish} = await setup(t, {url: '/video#live'});
  const current = () => doc.querySelector('.fxv-chip[aria-pressed=true]').textContent;
  const search = doc.querySelector('#video-search');
  const results = doc.querySelector('[data-video-results]');
  const navigate = async hash => {
    const changed = new Promise(resolve => w.addEventListener('hashchange', resolve, {once: true}));
    w.location.hash = hash;
    await changed;
  };
  assert.equal(current(), 'Live');
  for (const label of ['Interviews', 'Documentaries']) {
    search.value = 'unmatched';
    await navigate(label.toLowerCase());
    assert.equal(current(), label);
    assert.equal(search.value, '');
    assert.equal(results.hidden, false);
  }
  const scrolled = [];
  w.HTMLElement.prototype.scrollIntoView = function () { scrolled.push(this.id); };
  search.value = 'unmatched';
  await navigate('tv');
  assert.equal(current(), 'All');
  assert.equal(doc.querySelector('[data-video-rows]').hidden, false);
  finish(); await tick();
  assert.deepEqual(scrolled, ['broadcasts']);
  await navigate('live');
  assert.equal(results.querySelector('.fxv-title').textContent, stream.title);
  results.querySelector('.fxv-clear').click();
  assert.equal(w.location.hash, '');
  assert.equal(current(), 'All');
  await navigate('live');
  assert.equal(current(), 'Live');
});

test('broken thumbnails use a fixed-size text fallback and keep the video actionable',async t=>{
  const {w,doc}=await setup(t);
  const card=doc.querySelector('.fxv-card'), poster=doc.querySelector('.fxv-hero-player');
  const image=card.querySelector('img');
  image.dispatchEvent(new w.Event('error'));
  assert.match(image.src,/mqdefault/);
  image.dispatchEvent(new w.Event('error'));
  assert.equal(card.querySelector('img'),null);
  assert.equal(card.querySelector('.fxv-thumb').dataset.preview,'unavailable');
  assert.match(card.getAttribute('aria-label'),/Latest earnings/);
  const hero=poster.querySelector('img');
  hero.dispatchEvent(new w.Event('error'));
  hero.dispatchEvent(new w.Event('error'));
  assert.equal(poster.dataset.preview,'unavailable');
  assert.equal(hero.hidden,true);
  assert.equal(poster.disabled,false);
  assert.equal(poster.querySelector('iframe'),null);
});
