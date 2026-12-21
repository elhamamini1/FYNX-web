'use strict';
// "Your FYNX edge" journal panels (Discipline score, FYNX Coach, Trading costs) for every account state.
// The panels must never show a sync error because a journal is empty, must keep last verified figures
// through a dropped connection, and must read trades that only carry a timestamp.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const source = fs.readFileSync(path.join(__dirname, '../assets/js/home-edge.js'), 'utf8');
const IDS = ['heBand', 'heMood', 'heStreaks', 'heLesson', 'heDiscipline', 'heCoach', 'heCosts', 'heViews'];

function page({desk} = {}) {
  const dom = new JSDOM(`<!doctype html><body>${IDS.map(id => `<div id="${id}"></div>`).join('')}</body>`, {url:'https://www.fynxfinanceworld.com/home', runScripts:'outside-only'});
  const {window} = dom;
  const timers = [];
  window.setTimeout = (fn, ms) => { timers.push({fn, ms}); return timers.length; };
  window.clearTimeout = id => { if (timers[id - 1]) timers[id - 1].fn = null; };
  window.setInterval = () => 0;
  window.fetch = async () => ({ok:false});
  window.FynxMonitor = {reports:[], report(...a) { this.reports.push(a); }};
  if (desk) window.FynxHomeDesk = desk;
  const retries = [];
  window.document.addEventListener('fynx:retry-home-journal', () => retries.push(1));
  Object.defineProperty(window.document, 'readyState', {configurable:true, get:() => 'complete'});
  window.eval(source);
  const text = id => window.document.getElementById(id).textContent;
  return {
    window, text, retries, timers,
    journal(detail) { window.document.dispatchEvent(new window.CustomEvent('fynx:home-journal', {detail})); },
    fire(ms) { for (const t of timers.filter(t => t.fn && t.ms === ms)) { const f = t.fn; t.fn = null; f(); } }
  };
}
const day = n => { const d = new Date(Date.now() - n * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function trades(n, extra = i => ({})) {
  return Array.from({length:n}, (_, i) => ({date:day(i % 20), symbol:i % 2 ? 'EURUSD' : 'XAUUSD', pl:i % 3 ? 40 : -25, currency:'USD', entry:1.1, sl:1.09, tp:1.12, notes:'Followed the plan and waited for the retest.', session:i % 2 ? 'London' : 'New York', fees:2, ...extra(i)}));
}
const PANELS = ['heDiscipline', 'heCoach', 'heCosts'];

test('Logged-out visitors are asked to sign in, never told that sync failed', () => {
  const p = page();
  p.journal({state:'signed-out', trades:[]});
  for (const id of PANELS) { assert.match(p.text(id), /Sign in/); assert.doesNotMatch(p.text(id), /unavailable|could not/i); }
});

test('A new account with no trades sees guidance, not a sync error', () => {
  const p = page();
  p.journal({state:'waiting', trades:[]});
  for (const id of PANELS) assert.match(p.text(id), /Loading|Reading/);
  p.journal({state:'synced', trades:[], syncedAt:Date.now()});
  assert.match(p.text('heDiscipline'), /no trades yet/);
  assert.match(p.text('heCoach'), /no trades yet/);
  assert.match(p.text('heCosts'), /no trades yet/);
  for (const id of PANELS) assert.doesNotMatch(p.text(id), /unavailable|could not be reached/i);
});

test('A slow connection says "still connecting" with a retry instead of declaring sync unavailable', () => {
  const p = page();
  p.journal({state:'waiting', trades:[]});
  // The module answered, so the 20-second timer only redraws with a retry offer.
  p.window.Date.now = (n => () => n + 25000)(Date.now());
  p.fire(20000);
  assert.match(p.text('heDiscipline'), /Still connecting/);
  assert.doesNotMatch(p.text('heDiscipline'), /unavailable/i);
  p.window.document.querySelector('#heDiscipline .he-retry').click();
  assert.equal(p.retries.length, 1, 'retry routes to the single journal subscription');
});

test('When the journal module never starts, the band says why instead of a bare error', () => {
  const p = page();
  p.fire(20000);
  assert.match(p.text('heDiscipline'), /could not start its connection/);
  assert.match(p.text('heDiscipline'), /firestore\.googleapis\.com/);
});

test('Existing trades produce a score, coaching and costs; the score explains itself', () => {
  const p = page();
  p.journal({state:'synced', trades:trades(24), syncedAt:Date.now()});
  assert.match(p.text('heDiscipline'), /\/100/);
  assert.match(p.text('heDiscipline'), /How this score is calculated/);
  assert.match(p.text('heCoach'), /trades in USD over the last 90 days/);
  assert.match(p.text('heCosts'), /paid in 30 days/);
  assert.match(p.text('heCosts'), /fees on \d+, swap on 0/);
});

test('A dropped connection keeps the last verified figures, labelled with their age', () => {
  const p = page();
  const list = trades(24);
  p.journal({state:'synced', trades:list, syncedAt:Date.now()});
  p.journal({state:'retrying', trades:list, code:'unavailable', syncedAt:Date.now() - 3 * 60000, stale:true});
  assert.match(p.text('heDiscipline'), /\/100/);
  assert.match(p.text('heDiscipline'), /last sync 3 min ago/);
  p.journal({state:'unavailable', trades:[], code:'unavailable'});
  assert.match(p.text('heDiscipline'), /could not be reached just now/);
  assert.ok(p.window.document.querySelector('#heCoach .he-retry'));
});

test('A rejected sign-in token is explained as a sign-in problem', () => {
  const p = page();
  p.journal({state:'unavailable', trades:[], code:'permission-denied'});
  assert.match(p.text('heCosts'), /sign-in could not be confirmed/);
});

test('Trades that carry only a timestamp (imported or older records) still count', () => {
  const p = page();
  const stamped = trades(12).map(({date, ...t}) => ({...t, dateTs:{seconds:Math.floor(Date.parse(date + 'T12:00:00') / 1000)}}));
  p.journal({state:'synced', trades:stamped, syncedAt:Date.now()});
  assert.match(p.text('heDiscipline'), /\/100/);
  assert.match(p.text('heCoach'), /12 trades in USD/);
});

test('Missing costs are not treated as zero, and the period filter changes the window', () => {
  const p = page();
  p.journal({state:'synced', trades:trades(8, () => ({fees:undefined})), syncedAt:Date.now()});
  assert.match(p.text('heCosts'), /not counted as zero/);
  p.journal({state:'synced', trades:trades(8, i => ({date:day(40 + i), fees:3})), syncedAt:Date.now()});
  assert.match(p.text('heCosts'), /No trades in this period/);
  [...p.window.document.querySelectorAll('#heCosts .he-period')].find(b => b.textContent === '90 days').click();
  assert.match(p.text('heCosts'), /paid in 90 days/);
});

test('One panel failing does not stop the others from drawing', () => {
  const p = page({desk:{riskNumbers() { throw new Error('broken desk'); }, state:{risk:{currency:'USD'}, checklist:{history:[]}}}});
  p.journal({state:'synced', trades:trades(24), syncedAt:Date.now()});
  assert.match(p.text('heDiscipline'), /could not be drawn/);
  assert.match(p.text('heCoach'), /trades in USD/);
  assert.match(p.text('heCosts'), /paid in/);
  assert.ok(p.window.FynxMonitor.reports.length >= 1);
});
