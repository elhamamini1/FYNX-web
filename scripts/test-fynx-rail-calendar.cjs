'use strict';
// Calendar right rail: event-matched FYNX TV coverage, central bank decisions and explainers.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'assets/js/fynx-rail.js'), 'utf8');
const schedule = require('../assets/data/macro/central-banks.json');

function page({videos = [], events = [], now = Date.now()} = {}) {
  const dom = new JSDOM('<!doctype html><body><div class="calendar-wrap"><div class="terminal-calendar-layout"><div class="terminal-calendar-main"></div><aside class="terminal-calendar-rail"></aside></div></div></body>', {url:'https://www.fynxfinanceworld.com/calendar', runScripts:'outside-only', pretendToBeVisual:true});
  const w = dom.window;
  w.Date.now = () => now;
  w.FynxTV = {cached: () => ({items: videos}), load() {}};
  w.FynxCalendar = {load: async () => ({list: events})};
  w.fetch = async url => ({ok:true, json: async () => url.includes('central-banks') ? schedule : null});
  w.FYNXMarketIntelligenceData = null;
  w.eval(source);
  return w;
}
const settle = () => new Promise(r => setTimeout(r, 60));
const iso = (ms) => new Date(ms).toISOString();

test('Coverage panel matches programmes to this week’s releases without repeating any video', async () => {
  const now = Date.now();
  const videos = ['Fed holds rates as Powell signals patience', 'Inflation cools: what the CPI report means', 'Stocks rally', 'Oil slips', 'Gold record', 'Crypto wrap']
    .map((title, i) => ({id: ('abcdefghij' + i).slice(-11).padStart(11, 'x'), title, publishedAt: iso(now - i * 36e5), show: 'Markets', duration: 420}));
  const events = [
    {title: 'FOMC Statement', time: iso(now + 2 * 864e5), impact: 'high', currency: 'USD'},
    {title: 'CPI m/m', time: iso(now + 3 * 864e5), impact: 'high', currency: 'USD'}
  ];
  const w = page({videos, events, now});
  await settle();
  const rail = w.document.querySelector('.fr-rail');
  const text = rail.textContent;
  assert.match(text, /Coverage for this week’s events/);
  assert.match(text, /FOMC Statement/);
  const tagged = [...rail.querySelectorAll('.fr-video')].filter(v => v.querySelector('.fr-tag')).map(v => v.querySelector('.fr-tag').textContent);
  assert.deepEqual(tagged.sort(), ['Fed', 'Inflation']);
  const ids = [...rail.querySelectorAll('.fr-video')].map(b => b.dataset.ftvPlay);
  assert.equal(ids.length, new Set(ids).size, 'no video appears twice in the rail');
  assert.match(text, /7 min/, 'durations are shown');
  w.close();
});

test('Central bank decisions ahead lists only future dates from the official calendars', async () => {
  const now = Date.parse('2026-12-20T20:00:00Z');
  const w = page({now});
  await settle(); await settle();
  const panel = [...w.document.querySelectorAll('.fr-panel')].find(p => /Central bank decisions ahead/.test(p.textContent));
  assert.ok(panel, 'panel present');
  assert.match(panel.textContent, /Bank of Japan/);
  assert.doesNotMatch(panel.textContent, /Dec 9|Dec 17/, 'past December meetings are not listed');
  w.close();
});

test('Explainer links point at pages that exist', () => {
  const links = [...source.matchAll(/'(\/learn\/[a-z0-9/-]+)'/g)].map(m => m[1]);
  assert.ok(links.length >= 5);
  for (const link of links) assert.ok(fs.existsSync(path.join(root, link + '.html')), link);
});
