'use strict';
/* New York clock, NYSE trading days and the publication schedule. The holiday list is shared with Market Hours. */
const {CLOSED, EARLY, addDays} = require('../../assets/js/desk/sessions-core.js');
const {eastern} = require('../../assets/js/desk/sessions-core.js');
// Closures earlier in 2026, needed to walk back through past sessions.
const PAST_CLOSED = ['2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07'];
const HOLIDAYS = new Set([...PAST_CLOSED, ...CLOSED]);
const LAST_DAY = '2028-12-31';
const weekday = d => new Date(d + 'T12:00:00Z').getUTCDay();
function isTradingDay(d) {
  // Past the published list a weekday could be a holiday, so nothing is assumed.
  if (d > LAST_DAY) throw Error('The NYSE calendar in assets/js/desk/sessions-core.js ends on ' + LAST_DAY + '. Add the next year first.');
  return weekday(d) % 6 !== 0 && !HOLIDAYS.has(d);
}
const previousTradingDay = d => { do d = addDays(d, -1); while (!isTradingDay(d)); return d; };
const nextTradingDay = d => { do d = addDays(d, 1); while (!isTradingDay(d)); return d; };
const isEarlyClose = d => EARLY.includes(d);
const minutes = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
/* The moment of a New York wall-clock time, in milliseconds. */
function at(date, time) {
  const want = minutes(time), guess = Date.parse(`${date}T${time}:00Z`);
  for (const offset of [4, 5]) { const ms = guess + offset * 36e5, e = eastern(ms); if (e.date === date && e.minutes === want) return ms; }
  throw Error(`No such New York time: ${date} ${time}`);
}
const firstTradingDayOfMonth = d => { let day = d.slice(0, 7) + '-01'; while (!isTradingDay(day)) day = addDays(day, 1); return day; };
function publishesOn(product, date) {
  if (product === 'weekly-outlook') return weekday(date) === 0;
  if (product === 'monthly-strategy') return firstTradingDayOfMonth(date) === date;
  if (product === 'special-reports') return false;
  return isTradingDay(date);
}
const timeOf = (settings, date) => settings.earlyCloseTime && isEarlyClose(date) ? settings.earlyCloseTime : settings.time;
/* Every scheduled slot between two moments, oldest first. */
function slots(config, from, to) {
  const out = [];
  for (let d = eastern(from).date; d <= eastern(to).date; d = addDays(d, 1))
    for (const [product, settings] of Object.entries(config.products)) {
      if (!settings.enabled || !settings.time || !publishesOn(product, d)) continue;
      const due = at(d, timeOf(settings, d));
      if (due >= from && due <= to) out.push({product, date: d, due, time: timeOf(settings, d)});
    }
  return out.sort((a, b) => a.due - b.due);
}
/* Reports that should be written now: from the lead time before each slot until its cut-off, unless one exists.
 * A report made after its slot is marked late, never backdated. After the cut-off the slot is missed. */
function dueNow(config, now, exists, horizon = 0) {
  const date = eastern(now).date, out = [];
  if (config.paused) return out;
  for (const [product, settings] of Object.entries(config.products)) {
    if (!settings.enabled || !settings.time || !publishesOn(product, date) || exists(product, date)) continue;
    const due = at(date, timeOf(settings, date)), end = at(date, settings.until);
    if (now + horizon >= due - (settings.leadMinutes || 0) * 6e4 && now <= end) out.push({product, date, due, late: now > due + 5 * 6e4});
  }
  return out.sort((a, b) => a.due - b.due);
}
const upcoming = (config, now, count = 8) => slots(config, now, now + 36 * 864e5).slice(0, count);
const missed = (config, now, exists, days = 3) => slots(config, now - days * 864e5, now).filter(s => {
  const settings = config.products[s.product]; return now > at(s.date, settings.until) && !exists(s.product, s.date);
});
const longDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', {weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'});
const shortDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'});
const monthName = d => new Date(d.slice(0, 7) + '-15T12:00:00Z').toLocaleDateString('en-US', {month: 'long', year: 'numeric', timeZone: 'UTC'});
const clock = ms => new Date(ms).toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York'}) + ' ET';
const stamp = ms => new Date(ms).toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York'}) + ', ' + clock(ms);
module.exports = {addDays, eastern, weekday, isTradingDay, isEarlyClose, previousTradingDay, nextTradingDay, firstTradingDayOfMonth, publishesOn, at, slots, dueNow, upcoming, missed, longDate, shortDate, monthName, clock, stamp};
