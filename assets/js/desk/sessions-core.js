/* US equity sessions on the 23/5 schedule that began December 6, 2026 (New York time).
 * Night 9:00 PM–4:00 AM, pre-market 4:00–9:30 AM, regular 9:30 AM–4:00 PM, after hours 4:00–8:00 PM.
 * The night session runs only into a trading day. Holidays match the NYSE calendar used on Market Hours. */
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.FynxSessions = api; })(typeof globalThis === 'undefined' ? this : globalThis, function () {
  'use strict';
  const CLOSED = ['2026-11-26', '2026-12-25', '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24', '2028-01-17', '2028-02-21', '2028-04-14', '2028-05-29', '2028-06-19', '2028-07-04', '2028-09-04', '2028-11-23', '2028-12-25'];
  const EARLY = ['2026-11-27', '2026-12-24', '2027-11-26', '2028-07-03', '2028-11-24'];
  const FROM = '2026-12-06', UNTIL = '2028-12-31';
  const fmt = new Intl.DateTimeFormat('en-CA', {timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'});
  function eastern(ms) { const p = Object.fromEntries(fmt.formatToParts(new Date(ms)).map(x => [x.type, x.value])); return {date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute)}; }
  const addDays = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const weekday = d => new Date(d + 'T12:00:00Z').getUTCDay();
  const tradingDay = d => weekday(d) % 6 !== 0 && !CLOSED.includes(d);
  function sessionAt(date, m) {
    if (m < 240) return tradingDay(date) ? 'night' : 'closed';
    if (m >= 1260) return tradingDay(addDays(date, 1)) ? 'night' : 'closed';
    if (!tradingDay(date)) return 'closed';
    const early = EARLY.includes(date), close = early ? 780 : 960, end = early ? 1020 : 1200;
    return m < 570 ? 'pre' : m < close ? 'regular' : m < end ? 'post' : 'closed';
  }
  // Orders from 9 PM carry the next trading day's date.
  const tradeDate = (date, m) => m >= 1260 ? addDays(date, 1) : date;
  function now(ms) {
    const {date, minutes} = eastern(ms); if (date < FROM || date > UNTIL) return {session: 'unknown', date, minutes};
    const session = sessionAt(date, minutes); let d = date, m = minutes, left = 0;
    while (left < 7 * 1440) { left++; m++; if (m === 1440) { m = 0; d = addDays(d, 1); } if (sessionAt(d, m) !== session) break; }
    return {session, date, minutes, next: sessionAt(d, m), minutesLeft: left, tradeDate: session === 'closed' ? null : tradeDate(date, minutes), early: EARLY.includes(date)};
  }
  const LABEL = {night: 'Night session', pre: 'Pre-market', regular: 'Regular session', post: 'After hours', closed: 'Closed', unknown: 'Outside the published calendar'};
  return {CLOSED, EARLY, LABEL, eastern, tradingDay, sessionAt, tradeDate, now, addDays};
});
