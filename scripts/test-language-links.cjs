'use strict';
// A rendered translation used to link to untranslated pages as /tools/x?lang=es, and those pages linked on to
// /tools/x?lang=en. Crawlers indexed the copies. The parameter must appear only when a reader uses a link.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'assets/js/site-translate.js'), 'utf8');
const site = 'https://www.fynxfinanceworld.com';

async function page(url, {localized = false, body = '', saved} = {}) {
  const head = localized ? `<meta name="fynx-page-language" content="es"><link rel="canonical" href="${site}/es/tools/pip"><link rel="alternate" hreflang="en" href="${site}/tools/pip"><link rel="alternate" hreflang="es" href="${site}/es/tools/pip">` : `<link rel="canonical" href="${site}/tools/position-size">`;
  const dom = new JSDOM(`<!doctype html><html><head>${head}</head><body><main>${body}</main></body></html>`, {url:site + url, runScripts:'outside-only', pretendToBeVisual:true});
  const {window} = dom;
  window.fetch = async () => ({ok:true, json:async () => ({labels:{}, routes:['/tools/pip','/calendar'], stories:[]})});
  if (saved) window.localStorage.setItem('fynx-lang', saved);
  window.addEventListener('click', event => event.preventDefault()); // jsdom cannot navigate
  window.eval(source);
  if (window.document.readyState === 'loading') await new Promise(resolve => window.document.addEventListener('DOMContentLoaded', resolve));
  for (let i = 0; i < 10; i++) await new Promise(resolve => setTimeout(resolve, 0));
  const fire = (node, type, init = {}) => node.dispatchEvent(new window[type.startsWith('key') ? 'KeyboardEvent' : 'MouseEvent'](type, {bubbles:true, cancelable:true, ...init}));
  // Let the page's mutation observers finish before the window goes away.
  const close = async () => { await new Promise(resolve => setTimeout(resolve, 0)); window.close(); };
  return {window, doc:window.document, fire, close};
}
const body = '<a id="fallback" href="/tools/position-size?utm_source=a#guide"><span>Size</span></a><a id="translated" href="/calendar">Calendar</a><a id="private" href="/journal">Journal</a><a id="outside" href="https://example.com/tools/x">Out</a>';

test('a rendered translation exposes canonical addresses to crawlers', async () => {
  const {close, doc} = await page('/es/tools/pip', {localized:true, body});
  assert.equal(doc.getElementById('fallback').getAttribute('href'), '/tools/position-size?utm_source=a#guide');
  assert.equal(doc.getElementById('translated').getAttribute('href'), '/es/calendar');
  assert.deepEqual([...doc.querySelectorAll('a[href*="lang="]')].map(a => a.href), []);
  await close();
});

for (const [name, type, init] of [['a click','click'],['a middle click','auxclick',{button:1}],['a tap or drag','pointerdown'],['the context menu','contextmenu'],['the keyboard','keydown',{key:'Enter'}]]) {
  test('the reading language still carries over with ' + name, async () => {
    const {close, doc, fire} = await page('/es/tools/pip', {localized:true, body});
    fire(type === 'keydown' ? doc.getElementById('fallback') : doc.querySelector('#fallback span'), type, init);
    assert.equal(doc.getElementById('fallback').getAttribute('href'), '/tools/position-size?utm_source=a&lang=es#guide');
    for (const id of ['translated','private','outside']) fire(doc.getElementById(id), type, init);
    assert.equal(doc.getElementById('translated').getAttribute('href'), '/es/calendar');
    assert.equal(doc.getElementById('private').getAttribute('href'), '/journal');
    assert.equal(doc.getElementById('outside').href, 'https://example.com/tools/x');
    await close();
  });
}

test('the English fallback link is canonical until used, then overrides the saved language', async () => {
  const {close, doc, fire} = await page('/tools/position-size?lang=es', {body});
  const link = doc.querySelector('.fynx-lang-fallback a');
  assert.equal(link.href, site + '/tools/position-size');
  assert.equal(doc.getElementById('fallback').getAttribute('href').includes('lang='), false);
  fire(link, 'click');
  assert.equal(link.href, site + '/tools/position-size?lang=en');
  await close();
});

test('English pages leave their links alone', async () => {
  const {close, doc, fire} = await page('/tools/position-size?lang=en', {body, saved:'es'});
  fire(doc.getElementById('fallback'), 'click');
  assert.equal(doc.getElementById('fallback').getAttribute('href'), '/tools/position-size?utm_source=a#guide');
  assert.equal(doc.querySelector('.fynx-lang-fallback'), null);
  await close();
});

test('every packaged directory gets clean links, including Enterprise', () => {
  const {PUBLIC_DIRECTORIES} = require('./public-site-files.cjs'), routing = require('./url-routing.cjs');
  for (const directory of PUBLIC_DIRECTORIES) assert(routing.PUBLIC_DIRECTORIES.includes(directory), directory);
  assert(routing.publicFiles(root).includes('enterprise/index.html'));
});

test('the compact masthead keeps its final height before its stylesheet arrives', () => {
  const design = fs.readFileSync(path.join(root, 'assets/site-design.css'), 'utf8'), menu = fs.readFileSync(path.join(root, 'assets/css/public-menu.css'), 'utf8');
  const heights = [...menu.matchAll(/\.fw-header\s*\{[^}]*min-height:(\d+px)/g)].map(m => m[1]);
  assert.deepEqual(heights, ['60px','56px']);
  assert.match(design, /\.fw-compact\{box-sizing:border-box;min-height:60px\}\s*@media\(max-width:760px\)\{\.fw-compact\{min-height:56px\}\}/);
});
