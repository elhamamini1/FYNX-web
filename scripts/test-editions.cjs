'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const E = require('./build-editions.cjs');

const root = path.join(__dirname, '..');
const rep = (at, title, url, lang = 'en') => [at, title, url, lang, 'x'];

test('stories are ranked by independent coverage; syndicated copies, off-topic and repeat headlines are left out', () => {
  const at = '2026-12-21T15:00:00Z';
  const reports = [
    // One article syndicated across a network: one wording, many sites.
    ...['a.example', 'b.example', 'c.example', 'd.example'].map(h => rep(at, 'Regional novel launch draws crowd at Woodbridge library | ' + h, 'https://' + h + '/novel')),
    // Independent reporting of one market move, worded differently.
    rep(at, 'Asian shares advance after US stocks rally to best stretch', 'https://one.example/a'),
    rep(at, 'Asian shares advance as US stocks rally for third day', 'https://two.example/b'),
    rep(at, 'US stocks rally lifts Asian shares in early trading', 'https://three.example/c'),
    rep(at, 'Timothy Busfield breaks cover to stock up on roses, beer and gossip magazines', 'https://gossip.example/x'),
    rep(at, 'Bond yields climb as investors weigh inflation data', 'https://four.example/d'),
    rep(at, 'Bourse de Paris: les actions reculent', 'https://fr.example/e', 'fr')
  ];
  const picks = E.topStories(reports, 3, [], 'markets');
  assert.equal(picks[0].title, 'Asian shares advance after US stocks rally to best stretch');
  assert.equal(picks[0].publishers, 3);
  assert.ok(!picks.some(s => /Busfield/.test(s.title)), 'a celebrity "stock up" headline is not a markets story');
  assert.ok(!picks.some(s => /Bourse/.test(s.title)), 'the English edition uses English headlines');
  assert.equal(picks.filter(s => /Asian shares|stocks rally/.test(s.title)).length, 1, 'one story appears once');
  // Across desks, a story already picked is not repeated.
  const taken = [];
  E.topStories(reports, 3, taken, 'markets');
  assert.equal(E.topStories([rep(at, 'Asian shares advance as US stocks rally for third day', 'https://five.example/f')], 3, taken, 'business').length, 0);
});

test('ISO weeks and New York dates', () => {
  assert.deepEqual(E.weekOf('2026-12-21'), {id: '2026-W52', from: '2026-12-21', to: '2026-12-27'});
  assert.deepEqual(E.weekOf('2027-01-01'), {id: '2026-W53', from: '2026-12-28', to: '2027-01-03'});
  assert.deepEqual(E.weekOf('2027-01-04').id, '2027-W01');
  assert.equal(E.dayIn('2026-12-22T03:00:00Z'), '2026-12-21', '10 PM in New York is still the 21st');
});

test('rates show the latest observation on or before the day, and the week change from before the week', () => {
  const points = [['2026-12-16', 4.1], ['2026-12-17', 4.15], ['2026-12-18', 4.2], ['2026-12-21', 4.25], ['2026-12-22', 4.3]];
  assert.deepEqual(E.rateOn(points, '2026-12-20'), {date: '2026-12-18', value: 4.2, priorDate: '2026-12-17', prior: 4.15});
  assert.deepEqual(E.rateOverWeek(points, '2026-12-21', '2026-12-27'), {date: '2026-12-22', value: 4.3, priorDate: '2026-12-18', prior: 4.2});
  assert.equal(E.rateOverWeek(points.slice(0, 3), '2026-12-21', '2026-12-27'), null);
});

function fixtures(dir, at) {
  for (const [id] of E.DESKS) fs.writeFileSync(path.join(dir, `news-${id}.json`), JSON.stringify({reports: []}));
  fs.writeFileSync(path.join(dir, 'news-world.json'), JSON.stringify({reports: [
    rep(at, 'Philippine president names senator ally to replace ousted vice president', 'https://w1.example/a'),
    rep(at, 'Philippines president names ally senator as new vice president', 'https://w2.example/b')
  ]}));
  fs.writeFileSync(path.join(dir, 'news-health.json'), JSON.stringify({reports: [
    rep(at, 'WHO chief says violence could prolong Congo Ebola outbreak', 'https://h1.example/a')
  ]}));
}
const csv = (id, rows) => 'observation_date,' + id + '\n' + rows.map(r => r.join(',')).join('\n');
const calendar = {all: [
  {time: '2026-12-21T15:00:00Z', title: 'CB Consumer Confidence', currency: 'USD', impact: 'medium', forecast: '91.2', previous: '92.9'},
  {time: '2026-12-21T16:00:00Z', title: 'Low impact item', currency: 'USD', impact: 'low'},
  {time: '2026-12-23T13:30:00Z', title: 'Core PCE Price Index m/m', currency: 'USD', impact: 'high'}
]};

test('today is rebuilt each run, earlier editions are kept exactly, and a failed rate source keeps the last values', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'editions-'));
  fixtures(dir, '2026-12-21T15:00:00Z');
  const earlier = {date: '2026-12-18', updatedAt: '2026-12-19T04:50:00Z', desks: [{id: 'world', title: 'World', stories: [{title: 'Kept as built', url: 'https://kept.example/a', source: 'kept.example', at: '2026-12-18T12:00:00Z', publishers: 2}]}], events: [], rates: []};
  const previousFile = path.join(dir, 'previous.json');
  fs.writeFileSync(previousFile, JSON.stringify({daily: [earlier], weekly: [], rates: {fetchedAt: '2026-12-20T00:00:00Z', series: {DGS10: [['2026-12-17', 4.15], ['2026-12-18', 4.2]]}}}));
  const target = path.join(dir, 'editions.json');
  const request = async url => {
    if (url.includes('calendar.json')) return {ok: true, json: async () => calendar};
    return {ok: false, status: 403};
  };
  await E.build({newsDir: dir, previousFile, target, now: new Date('2026-12-21T17:00:00Z'), request, sleep: async () => {}});
  const out = JSON.parse(fs.readFileSync(target, 'utf8'));
  assert.deepEqual(out.daily.map(d => d.date), ['2026-12-21', '2026-12-18']);
  assert.deepEqual(out.daily[1], earlier, 'an earlier edition is carried forward unchanged');
  const today = out.daily[0];
  assert.deepEqual(today.desks.map(d => d.id), ['world', 'health'], 'desks with no reports that day are omitted, not padded');
  assert.equal(today.desks[0].stories.length, 1, 'two reports of one story are one entry');
  assert.equal(today.desks[0].stories[0].publishers, 2);
  assert.deepEqual(today.events.map(e => e.title), ['CB Consumer Confidence'], 'low-impact items are left out');
  assert.deepEqual(today.next.map(e => e.title), ['Core PCE Price Index m/m']);
  assert.equal(today.rates[0].id, 'DGS10');
  assert.equal(today.rates[0].date, '2026-12-18', 'the last known observation is kept, with its own date');
  assert.equal(out.weekly[0].id, '2026-W52');
  assert.deepEqual(out.weekly[0].days, ['2026-12-21']);

  // A later run on the same day replaces today's edition and keeps the rest.
  fs.writeFileSync(previousFile, fs.readFileSync(target));
  fs.writeFileSync(path.join(dir, 'news-sports.json'), JSON.stringify({reports: [rep('2026-12-21T19:00:00Z', 'Eagles name starting quarterback for Week 16 game', 'https://s.example/a')]}));
  await E.build({newsDir: dir, previousFile, target, now: new Date('2026-12-21T20:00:00Z'), request, sleep: async () => {}});
  const again = JSON.parse(fs.readFileSync(target, 'utf8'));
  assert.equal(again.daily.length, 2);
  assert.ok(again.daily[0].desks.some(d => d.id === 'sports'));
  assert.deepEqual(again.daily[1], earlier);
});

test('FRED values are parsed, with missing observations skipped', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'editions-'));
  fixtures(dir, '2026-12-21T15:00:00Z');
  const target = path.join(dir, 'editions.json');
  const request = async url => {
    if (url.includes('calendar.json')) return {ok: false, status: 500};
    const id = url.match(/id=(\w+)/)[1];
    return {ok: true, text: async () => csv(id, [['2026-12-15', '4.00'], ['2026-12-16', '.'], ['2026-12-17', '4.10'], ['2026-12-18', '4.20'], ['2026-12-21', '4.30']])};
  };
  await E.build({newsDir: dir, previousFile: path.join(dir, 'none.json'), target, now: new Date('2026-12-21T17:00:00Z'), request, sleep: async () => {}});
  const out = JSON.parse(fs.readFileSync(target, 'utf8'));
  const ten = out.daily[0].rates.find(r => r.id === 'DGS10');
  assert.deepEqual([ten.date, ten.value, ten.priorDate, ten.prior], ['2026-12-21', 4.3, '2026-12-18', 4.2]);
  assert.equal(out.daily[0].rates.length, E.RATES.length);
  assert.deepEqual(out.daily[0].events, [], 'no calendar is shown as no events, never invented');
  assert.equal(out.calendarSource, null);
});

function page(data, url = 'https://fynxnews.com/news/daily-edition', ok = true) {
  const dom = new JSDOM('<!doctype html><main><div data-world-feature="edition"></div></main>', {url, runScripts: 'outside-only'});
  const w = dom.window;
  w.fetch = async () => ({ok, status: ok ? 200 : 503, json: async () => data});
  w.print = () => { w.printed = true; };
  w.eval(fs.readFileSync(path.join(root, 'assets/js/editions.js'), 'utf8'));
  return w;
}
const tick = () => new Promise(r => setTimeout(r, 0));
const sample = {
  calendarSource: {name: 'Forex Factory via FYNX research'},
  daily: [
    {date: '2026-12-21', updatedAt: '2026-12-21T16:00:00Z', desks: [{id: 'world', title: 'World', stories: [{title: 'Story A', url: 'https://pub.example/a', source: 'pub.example', at: '2026-12-21T15:00:00Z', publishers: 3}, {title: 'Unsafe', url: 'javascript:alert(1)', source: 'x', at: '2026-12-21T15:00:00Z', publishers: 1}]}],
      events: [], next: [{time: '2026-12-23T13:30:00Z', title: 'Core PCE Price Index m/m', currency: 'USD', impact: 'high'}],
      rates: [{id: 'DGS10', label: '10-year Treasury yield', unit: 'percent', date: '2026-12-18', value: 4.2, priorDate: '2026-12-17', prior: 4.15}, {id: 'DEXUSEU', label: 'Euro (USD per EUR)', unit: 'fx', date: '2026-12-18', value: 1.0709, priorDate: '2026-12-17', prior: 1.073}]},
    {date: '2026-12-18', updatedAt: '2026-12-19T04:50:00Z', desks: [{id: 'health', title: 'Health', stories: [{title: 'Story B', url: 'https://pub.example/b', source: 'pub.example', at: '2026-12-18T15:00:00Z', publishers: 1}]}], events: [{time: '2026-12-18T13:30:00Z', title: 'Final GDP q/q', currency: 'USD', impact: 'high', actual: '4.3%', forecast: '4.3%', previous: '3.8%'}], rates: []}
  ],
  weekly: [{id: '2026-W52', from: '2026-12-21', to: '2026-12-27', updatedAt: '2026-12-21T16:00:00Z', days: ['2026-12-21'], desks: [{id: 'world', title: 'World', stories: [{title: 'Story A', url: 'https://pub.example/a', source: 'pub.example', at: '2026-12-21T15:00:00Z', publishers: 3}]}], rates: [], events: [], upcoming: []}]
};

test('the Daily Edition renders desks, rates and calendar, links to publishers safely, and navigates the archive', async () => {
  const w = page(sample);
  w.FynxEditions.mount(w.document.querySelector('[data-world-feature]'), 'daily');
  await tick(); await tick();
  const d = w.document;
  assert.equal(d.querySelector('.ed-mast h2').textContent, 'Monday, December 21, 2026');
  const links = [...d.querySelectorAll('.ed-story')];
  assert.deepEqual(links.map(a => a.href), ['https://pub.example/a'], 'non-https links are dropped');
  assert.equal(links[0].rel, 'noopener noreferrer');
  assert.match(d.querySelector('.ed-story-meta').textContent, /reported by 3 publishers/);
  assert.deepEqual([...d.querySelectorAll('.ed-rates tbody tr')].map(r => [...r.children].slice(1, 3).map(c => c.textContent)), [['4.20%', '+0.05 pts'], ['1.0709', '−0.20%']]);
  assert.deepEqual([...d.querySelectorAll('.ed-toc a')].map(a => a.getAttribute('href')), ['#ed-world', '#ed-rates', '#ed-calendar']);
  assert.equal(d.querySelector('#print').className, 'ed-bar', 'the Digital Print Edition link lands on the edition toolbar');
  const [older, , newer] = d.querySelectorAll('.ed-nav > *');
  assert.equal(newer.disabled, true);
  older.click();
  assert.equal(new w.URL(w.location.href).searchParams.get('date'), '2026-12-18');
  assert.match(d.querySelector('.ed-meta').textContent, /^Final edition/);
  assert.match(d.querySelector('.ed-events').textContent, /Actual 4\.3%/);
  d.querySelector('.ed-print').click();
  assert.equal(w.printed, true);
  d.querySelector('.ed-reading').click();
  assert.ok(d.documentElement.classList.contains('ed-reading-mode'));
});

test('a linked earlier edition opens directly, the Weekly Edition renders, and a failed load says so', async () => {
  let w = page(sample, 'https://fynxnews.com/news/daily-edition?date=2026-12-18');
  w.FynxEditions.mount(w.document.querySelector('[data-world-feature]'), 'daily');
  await tick(); await tick();
  assert.equal(w.document.querySelector('.ed-mast h2').textContent, 'Friday, December 18, 2026');

  w = page(sample, 'https://fynxnews.com/news/weekly-edition');
  w.FynxEditions.mount(w.document.querySelector('[data-world-feature]'), 'weekly');
  await tick(); await tick();
  assert.equal(w.document.querySelector('.ed-mast h2').textContent, 'Week of Dec 21 – Dec 27, 2026');
  assert.ok(w.document.querySelector('#wk-world'));

  w = page(null, 'https://fynxnews.com/news/daily-edition', false);
  w.FynxEditions.mount(w.document.querySelector('[data-world-feature]'), 'daily');
  await tick(); await tick();
  assert.match(w.document.querySelector('.ed-empty').textContent, /could not load/);
  assert.equal(w.document.querySelector('.ed-app').getAttribute('aria-busy'), null);
});

test('the print link targets the toolbar or a usable print button if the edition cannot load', async t => {
  for (const ok of [true, false]) {
    const w = page(sample, 'https://fynxnews.com/news/daily-edition#print', ok);
    t.after(() => w.close());
    let target;
    w.HTMLElement.prototype.scrollIntoView = function () { target = this; };
    await w.FynxEditions.mount(w.document.querySelector('[data-world-feature]'), 'daily');
    assert.equal(w.document.querySelectorAll('#print').length, 1);
    assert.equal(target, w.document.getElementById('print'));
    assert.equal(w.printed, undefined);
    w.document.querySelector('.ed-print').click();
    assert.equal(w.printed, true);
  }
});
