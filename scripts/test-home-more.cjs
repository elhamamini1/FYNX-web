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
async function homepage(t, items, {broken = [], desks = {}} = {}) {
  const html = read('index.html').replace(/<script\b[\s\S]*?<\/script>/g, '');
  const dom = new JSDOM(html, {runScripts: 'outside-only', url: 'https://fynxnews.com/', virtualConsole: new (require('jsdom').VirtualConsole)()}), w = dom.window, images = [];
  t.after(() => w.close());
  w.setInterval = () => 0;
  w.fetch = async () => ({ok: false});
  w.FynxEdition = {get: () => 'us', editions: [{id: 'us', label: 'US'}]};
  w.FynxTerminalData = {instruments: [], loadQuotes: async () => ({quotes: {}})};
  w.FYNXMarketIntelligenceData = {loadHeadlines: async (desk = 'all') => ({schemaVersion: 2, items: desk === 'all' ? items : desks[desk] || [], fetchedAt: new Date().toISOString()})};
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
  let done = 0;
  const settle = async () => {
    for (let k = 0; k < 12; k++) await tick();
    for (; done < images.length; done++) {
      images[done].dispatchEvent(new w.Event(broken.includes(images[done].getAttribute('src')) ? 'error' : 'load'));
      for (let k = 0; k < 6; k++) await tick();
    }
  };
  await settle();
  const cards = () => [...w.document.querySelectorAll('#landingHeadlineGrid .fw-headline')];
  return {doc: w.document, settle, more: async () => { w.document.getElementById('landingMoreNews').click(); await settle(); },
    ids: () => cards().map(card => parseInt(card.dataset.articleId, 16)), pictures: () => cards().map(card => card.querySelector('img')?.getAttribute('src'))};
}
const range = (from, to) => Array.from({length: to - from}, (_, i) => from + i);

test('More news adds pictured stories from this feed, then the other desks, without repeats', async t => {
  const page = await homepage(t, range(0, 13).map(i => story(i)), {desks: {
    finance: [story(3), story(20), story(21, {imageUrl: null}), story(22, {title: 'Story 20'}), story(23), story(24)],
    technology: [story(23), story(30), story(31, {imageKind: 'illustrative'}), story(32)]
  }});
  const button = page.doc.getElementById('landingMoreNews');
  assert.equal(button.hidden, false);
  assert.deepEqual(page.ids(), range(0, 9));
  await page.more();
  assert.deepEqual(page.ids(), [...range(0, 9), 10, 11, 12, 20, 23, 24]);
  await page.more();
  assert.deepEqual(page.ids(), [...range(0, 9), 10, 11, 12, 20, 23, 24, 30, 32]);
  assert.ok(page.pictures().every(Boolean));
  assert.equal(button.hidden, true, 'nothing is left to add');
  assert.match(page.doc.getElementById('landingMoreStatus').textContent, /2 more stories added/);
});

test('the Market Desk story has its own photo and is not one of the cards', async t => {
  const page = await homepage(t, range(0, 13).map(i => story(i)));
  const desk = page.doc.querySelector('#landingLiveNews');
  assert.equal(parseInt(desk.querySelector('.fw-live-story').dataset.articleId, 16), 9);
  assert.equal(desk.querySelector('img').getAttribute('src'), photo(9));
  const replaced = await homepage(t, range(0, 13).map(i => story(i)), {broken: [photo(9)]});
  assert.equal(replaced.doc.querySelector('#landingLiveNews img').getAttribute('src'), photo(10));
});

test('with exactly a page of pictured stories the desk still gets one', async t => {
  const page = await homepage(t, range(0, 9).map(i => story(i)));
  assert.deepEqual(page.ids(), range(0, 8));
  assert.equal(page.doc.querySelector('#landingLiveNews img').getAttribute('src'), photo(8));
});

test('without pictured stories there is no More news button', async t => {
  const page = await homepage(t, range(0, 12).map(i => story(i, {imageUrl: null})));
  assert.equal(page.doc.getElementById('landingMoreNews').hidden, true);
});

test('the video row leads with different channels, grows on request and refreshes on return', async t => {
  const dom = new JSDOM('<div data-fynx-tv-row="watch" data-ftv-more="More videos"></div>', {pretendToBeVisual: true, runScripts: 'outside-only', url: 'https://fynxnews.com/'}), w = dom.window, calls = [];
  t.after(() => w.close());
  w.setInterval = () => 1;
  const video = (n, source, hours) => ({id: ('v' + n + '__________').slice(0, 11), title: 'Video ' + n, source, publisher: source, show: source, publishedAt: new Date(Date.now() - hours * 36e5).toISOString()});
  const items = [video(1, 'a', 1), video(2, 'a', 2), video(3, 'a', 3), video(4, 'b', 4), video(5, 'c', 5), video(6, 'd', 400), video(7, 'b', 6)];
  w.fetch = async url => { const kind = new URL(url).searchParams.get('kind'); calls.push(kind); return {ok: true, json: async () => ({items: kind === 'videos' ? items : [], broadcasts: [], fetchedAt: new Date().toISOString()})}; };
  w.eval(read('assets/js/fynx-tv.js'));
  if (w.document.readyState === 'loading') w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  for (let i = 0; i < 12; i++) await tick();
  const titles = () => [...w.document.querySelectorAll('.ftv-title')].map(el => Number(el.textContent.split(' ')[1]));
  assert.deepEqual(titles(), [1, 4, 5, 2]);
  assert.match(w.document.querySelector('.ftv-foot').textContent, /Updated .+ checks for new ones every 15 minutes/);
  w.document.querySelector('[data-ftv-grow]').click();
  assert.deepEqual(titles(), [1, 4, 5, 2, 3, 7, 6]);
  assert.equal(w.document.querySelector('[data-ftv-grow]'), null);
  const before = calls.length, now = Date.now();
  w.Date.now = () => now + 11 * 60000;
  w.document.dispatchEvent(new w.Event('visibilitychange'));
  assert.ok(calls.length > before, 'returning to the tab checks for new videos');
});

test('the research charts match the archive and switch views', t => {
  const {build, data} = require('./build-landing-numbers.cjs'), html = read('index.html');
  assert.equal(build(html), html, 'run node scripts/build-landing-numbers.cjs');
  const values = data();
  assert.deepEqual(values.fed.views.map(v => [v.hits, v.total]), [[23, 72], [30, 72], [6, 72]]);
  assert.deepEqual(values.claims.views.map(v => [v.hits, v.total]), [[65, 193], [33, 193], [4, 193]]);
  for (const v of values.lab.views) assert.equal(Math.min(...v.path), v.path[v.lowAt]);
  const section = html.match(/<!-- landing-numbers:start -->[\s\S]*?<!-- landing-numbers:end -->/)[0];
  const dom = new JSDOM('<body>' + section + '</body>', {runScripts: 'outside-only', url: 'https://fynxnews.com/'}), doc = dom.window.document;
  t.after(() => dom.window.close());
  dom.window.eval(read('assets/js/landing-numbers.js'));
  assert.equal(doc.querySelectorAll('[data-fn=claims] rect.fn-ink').length, 4);
  doc.querySelector('[data-fn=claims] [data-fn-view="0"]').click();
  assert.equal(doc.querySelectorAll('[data-fn=claims] rect.fn-ink').length, 65);
  assert.equal(doc.querySelector('[data-fn=claims] [aria-pressed=true]').textContent, 'Gold');
  doc.querySelector('[data-fn=fed] [data-fn-view="1"]').click();
  assert.equal(doc.querySelector('[data-fn=fed] .fn-big strong').textContent, '41.7%');
});

test('copy includes the selected market, counts, interval, dates and clean study URL, with a manual fallback', async t => {
  const section = read('index.html').match(/<!-- landing-numbers:start -->[\s\S]*?<!-- landing-numbers:end -->/)[0];
  const dom = new JSDOM('<body>' + section + '</body>', {url:'https://fynxnews.com/?ref=private', runScripts:'outside-only'});
  t.after(() => dom.window.close());
  const w = dom.window, doc = w.document, fed = doc.querySelector('[data-fn=fed]'), claims = doc.querySelector('[data-fn=claims]');
  const copies = [];
  w.navigator.clipboard = {writeText: async text => copies.push(text)};
  w.eval(read('assets/js/landing-numbers.js'));
  fed.querySelector('[data-fn-copy]').click();
  await tick();
  assert.match(copies[0], /2017–2025.*Gold moved at least 1% on 23 of 72 Fed decision days.*31.9%.*22.3%–43.4%.*444 of 2,258.*19.7%/s);
  assert.match(copies[0], /1\.6 times as often/);
  assert.ok(copies[0].endsWith('https://fynxnews.com/research/studies?event=fed&market=XAUUSD#events'));
  assert.match(fed.querySelector('[role=status]').textContent, /Copied/);
  const picker = fed.querySelector('select');
  picker.selectedIndex = 1;
  picker.dispatchEvent(new w.Event('change'));
  assert.equal(fed.querySelector('[aria-pressed=true]').textContent,'US 500');
  assert.equal(fed.querySelector('[role=status]').textContent,'');
  fed.querySelector('[data-fn-copy]').click();
  await tick();
  assert.match(copies[1], /30 of 72.*market=SPX500#events$/s);
  assert.equal(fed.querySelector('[data-fn-source]').href, copies[1].split('\n').at(-1));
  w.navigator.clipboard.writeText = async () => { throw Error('denied'); };
  claims.querySelector('[data-fn-copy]').click();
  await tick();
  const field = claims.querySelector('textarea');
  assert.match(field.value, /4 of 193.*0.8%–5.2%.*event=claims&market=EURUSD#events$/s);
  assert.equal(field.selectionEnd, field.value.length);
  claims.querySelector('[data-fn-view="0"]').click();
  assert.equal(claims.querySelector('select').selectedIndex, 0);
  assert.equal(claims.querySelector('textarea'), null);
});
