'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const {JSDOM} = require('jsdom');
const root = path.resolve(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));

const id = i => i.toString(16).padStart(64, '0');
const photo = i => 'https://images.example.com/' + i + '.jpg';
const story = (i, extra = {}) => ({id: id(i), title: 'Story ' + i, source: 'Publisher', url: 'https://example.org/' + i, edition: 'us',
  publishedAt: new Date(Date.now() - i * 60000).toISOString(), imageUrl: photo(i), imageError: null, imageKind: 'publisher', ...extra});

// The homepage's own scripts, with pictures that load except the ones named in `broken`.
async function homepage(t, items, broken = []) {
  const html = read('index.html').replace(/<script\b[\s\S]*?<\/script>/g, '');
  const dom = new JSDOM(html, {runScripts: 'outside-only', url: 'https://fynxnews.com/', virtualConsole: new (require('jsdom').VirtualConsole)()}), w = dom.window, images = [];
  t.after(() => w.close());
  w.setInterval = () => 0;
  w.fetch = async () => ({ok: false});
  w.FynxEdition = {get: () => 'us', editions: [{id: 'us', label: 'US'}]};
  w.FynxTerminalData = {instruments: [], loadQuotes: async () => ({quotes: {}})};
  w.FYNXMarketIntelligenceData = {loadHeadlines: async () => ({schemaVersion: 2, items, fetchedAt: new Date().toISOString()})};
  const create = w.document.createElement.bind(w.document);
  w.document.createElement = (tag, ...rest) => {
    const el = create(tag, ...rest);
    if (tag === 'img') { Object.defineProperties(el, {naturalWidth: {value: 1200}, naturalHeight: {value: 675}}); images.push(el); }
    return el;
  };
  w.eval(read('assets/js/newsroom-media.js'));
  w.eval(read('assets/js/terminal-landing-live.js'));
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  await tick(); await tick();
  for (let n = 0; n < images.length; n++) {
    images[n].dispatchEvent(new w.Event(broken.includes(images[n].getAttribute('src')) ? 'error' : 'load'));
    for (let k = 0; k < 6; k++) await tick();
  }
  return {cards: [...w.document.querySelectorAll('#landingHeadlineGrid .fw-headline')], images, doc: w.document};
}
const ids = page => page.cards.map(card => card.dataset.articleId);
const pictures = page => page.cards.map(card => card.querySelector('img')?.getAttribute('src'));

test('homepage cards are the newest stories with their own, different photos', async t => {
  const items = Array.from({length: 24}, (_, i) => story(i, i % 2 ? {} : {imageUrl: null, imageError: 'preview_http_403'}));
  items[5] = story(5, {imageUrl: photo(1)});           // a picture two stories share
  items[7] = story(7, {imageKind: 'illustrative'});    // a stock picture
  const page = await homepage(t, items), expected = [3, 9, 11, 13, 15, 17, 19, 21]; // 23 goes to the Market Desk
  assert.deepEqual(ids(page), expected.map(id));
  assert.deepEqual(pictures(page), expected.map(photo));
  assert.doesNotMatch(page.doc.querySelector('#landingHeadlineGrid').innerHTML, /img\/context/);
});

test('a held image keeps the dated article in its original place beside verified photos', async t=>{
  const items=Array.from({length:12},(_,i)=>story(i));
  items[1]=story(1,{imageUrl:null,imageError:'editorial_review',reportingType:'Photo',imageCredit:'Agency credit'});
  const page=await homepage(t,items);
  assert.equal(ids(page)[1],id(1));assert.equal(pictures(page)[1],undefined);
  assert.match(page.cards[1].textContent,/Agency credit/);
  assert.equal(page.cards[1].querySelector('time').dateTime,items[1].publishedAt);
  assert.equal(pictures(page)[2],photo(2));
});

test('a photo that fails to load hands its card to the next story with one', async t => {
  const page = await homepage(t, Array.from({length: 12}, (_, i) => story(i)), [photo(2)]);
  assert.deepEqual(ids(page), [0, 1, 3, 4, 5, 6, 7, 8, 10].map(id));
  assert.ok(pictures(page).every(Boolean));
});

test('with almost no photos the newest stories are listed without pictures', async t => {
  const page = await homepage(t, Array.from({length: 12}, (_, i) => story(i, {imageUrl: i === 4 ? photo(4) : null})));
  assert.deepEqual(ids(page), Array.from({length: 9}, (_, i) => id(i)));
});

test('the profile page is the one place that changes the theme', t => {
  const profile = read('profile.html');
  const choice = profile.match(/<div class="fxp-theme-choice">[\s\S]*?<\/div>/)[0];
  const dom = new JSDOM('<!doctype html><head></head><body>' + choice + '</body>', {runScripts: 'outside-only', url: 'https://fynxnews.com/profile'}), w = dom.window;
  t.after(() => w.close());
  w.eval(read('assets/js/site-theme-init.js')); w.eval(read('assets/js/journal-theme.js'));
  const [white, black] = w.document.querySelectorAll('[data-theme-set]');
  const state = () => [w.localStorage.getItem('fynx_theme'), white.getAttribute('aria-pressed'), black.getAttribute('aria-pressed')];
  assert.notEqual(w.getComputedStyle(white).display, 'none');
  black.click(); assert.deepEqual(state(), ['dark', 'false', 'true']);
  black.click(); assert.deepEqual(state(), ['dark', 'false', 'true']);
  white.click(); assert.deepEqual(state(), ['light', 'true', 'false']);
  const preferences = read('preferences.html');
  assert.doesNotMatch(preferences, /<select id="themeMode"|setItem\('fynx_theme',(?:pref|payload)/);
});

test('the homepage offers search instead of sample tickers', () => {
  const hero = read('index.html').match(/<section class="hero"[\s\S]*?<\/section>/)[0];
  assert.match(hero, /<form class="discovery-search" action="\/explore" role="search">/);
  assert.doesNotMatch(hero, /company\?symbol=/);
});
