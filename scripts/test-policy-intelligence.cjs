'use strict';
// Global Monetary Policy Intelligence (News, beside the Central Bank Monitor) and the monitor's daily-rate merge.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const root = path.join(__dirname, '..');
const P = require('../assets/js/policy-intelligence.js');
const schedule = require('../assets/data/macro/central-banks.json');

const NOW = Date.parse('2026-12-20T20:00:00Z');
const policy = {generatedAt:'2026-12-20T23:23:46Z', source:'BIS', areas:{
  US:{bank:'Federal Reserve', history:[['2026-08',3.625],['2026-09',3.875],['2026-10',3.875],['2026-11',3.875]]},
  XM:{bank:'European Central Bank', history:[['2026-08',2.25],['2026-09',2.5],['2026-10',2.5],['2026-11',2.5]]},
  CH:{bank:'Swiss National Bank', history:[['2026-10',0],['2026-11',0]]},
  CN:{bank:"People's Bank of China", history:[['2026-10',3],['2026-11',3]]}
}};
const desk = {
  fed:{effr:{targetFrom:4, targetTo:4.25}},
  rates:{retrievedAt:'2026-12-20T22:41:06Z', rows:[{area:'US', value:4.125, observationDate:'2026-12-15'}, {area:'XM', value:2.5, observationDate:'2026-12-15'}, {area:'CH', value:0, observationDate:'2026-12-15'}]},
  events:{source:'Forex Factory weekly calendar', events:[
    {time:'2026-12-24T01:05:00.000Z', title:'BOJ Gov Ueda Speaks', currency:'JPY', impact:'high'},
    {time:'2026-12-23T15:00:00.000Z', title:'New Home Sales', currency:'USD', impact:'medium'}
  ]}
};

test('Next and latest decisions come from the official calendars, including a PBoC LPR date moved off a weekend', () => {
  const fed = schedule.banks.find(b => b.area === 'US');
  assert.deepEqual(P.decisionsFor(fed, NOW), {last:'2026-12-09', next:'2027-01-27'});
  // Dec 20 2026 is a Sunday, so the LPR fixing moves to Monday Dec 21.
  assert.deepEqual(P.lprDates(NOW), ['2026-11-20', '2026-12-21', '2027-01-20']);
  assert.equal(P.zoned('2027-01-27', '14:00', 'America/New_York').toISOString(), '2027-01-27T19:00:00.000Z');
});

test('A decision result is derived only from a rate observed after the meeting', () => {
  const us = P.outcome('US', '2026-12-09', policy, desk);
  assert.equal(us.change, 25, 'daily 4.125 on Dec 15 vs 3.875 at the end of November');
  assert.equal(us.current.asOf, '2026-12-15');
  const ecb = P.outcome('XM', '2026-12-17', policy, desk);
  assert.equal(ecb.change, null, 'the Dec 15 observation predates the Dec 17 meeting');
  const snb = P.outcome('CH', '2026-12-10', policy, desk);
  assert.equal(snb.change, 0);
  const pboc = P.outcome('CN', '2026-12-21', policy, desk);
  assert.equal(pboc.change, null, 'no observation after the fixing yet');
  assert.equal(P.pct(4.125), '4.125%');
  assert.equal(P.pct(2.5), '2.50%');
});

test('The panel renders every bank with sourced rows and no invented values', async () => {
  const html = '<!doctype html><body><div class="fn-world-panel"><button data-region="all">All</button><button data-region="europe">Europe</button></div><section data-policy-intel></section></body>';
  const dom = new JSDOM(html, {url:'https://www.fynxfinanceworld.com/news', runScripts:'outside-only'});
  const w = dom.window;
  w.Date.now = () => NOW;
  w.fetch = async url => ({ok:true, json:async () => url.includes('central-banks') ? schedule : url.includes('policy.json') ? policy : desk});
  w.eval(fs.readFileSync(path.join(root, 'assets/js/policy-intelligence.js'), 'utf8'));
  await new Promise(r => setTimeout(r, 50));
  const host = w.document.querySelector('[data-policy-intel]');
  const text = host.textContent;
  assert.match(text, /Next scheduled decisions/);
  assert.equal(host.querySelectorAll('.pi-next li').length, schedule.banks.length + 1, 'eight scheduled banks plus the PBoC fixing');
  assert.match(text, /Raised \+25 bp/);
  assert.match(text, /4\.00–4\.25%/, 'the Fed shows its target range');
  assert.match(text, /Pending data/);
  assert.match(text, /2% \(HICP, medium term\)/);
  assert.match(text, /Around 2% \(CPI, 2026 government target\)/);
  assert.match(text, /BOJ Gov Ueda Speaks/);
  assert.doesNotMatch(text, /New Home Sales/, 'only central bank speeches and statements');
  assert.doesNotMatch(text, /NaN|undefined/);
  w.document.querySelector('[data-region="europe"]').click();
  const codes = [...host.querySelectorAll('.pi-next .pi-code')].map(n => n.textContent);
  assert.deepEqual(codes.sort(), ['BoE', 'ECB', 'SNB'].sort());
  for (const a of host.querySelectorAll('a[target=_blank]')) assert.match(a.href, /^https:\/\//);
  w.close();
});

test('The Central Bank Monitor shows a December decision instead of November month-end rates', async () => {
  const source = fs.readFileSync(path.join(root, 'assets/js/cb-monitor.js'), 'utf8');
  const dom = new JSDOM('<!doctype html><body><div data-cb-monitor></div></body>', {url:'https://www.fynxfinanceworld.com/news', runScripts:'outside-only'});
  const w = dom.window;
  const month = new Date().toISOString().slice(0, 7), prev = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 1, 15)).toISOString().slice(0, 7);
  const today = new Date().toISOString().slice(0, 10);
  w.fetch = async url => ({ok:true, json:async () => url.includes('policy.json')
    ? {source:'BIS', areas:{US:{history:[[prev, 3.875]]}, CN:{history:[[prev, 3]]}}}
    : {rates:{rows:[{area:'US', value:4.125, observationDate:today}]}}});
  w.eval(source);
  await new Promise(r => setTimeout(r, 50));
  const html = w.document.querySelector('.cb-grid').innerHTML;
  assert.match(html, /4\.125<small>%/);
  assert.match(html, /\+25 bp/);
  assert.match(html, /People's Bank of China|People&#39;s Bank of China/);
  assert.ok(month);
  w.close();
});
