/* Event Lab calculations on top of the Market Memory statistics engine (market-memory-core.js).
 * Adds how far price travelled inside the event day, and how often that would have reached a stop. Pure functions. */
(function (root, factory) {
  const memory = typeof module === 'object' && module.exports ? require('../market-memory-core.js') : root.FynxMarketMemory, api = factory(memory);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.FynxEventLab = api;
})(typeof self !== 'undefined' ? self : this, function (M) {
  'use strict';
  /* Event choices taken from what the published history contains. */
  function sets(data) {
    const fed = (data?.fomc?.events || []).filter(e => e.kind !== 'other'), out = [], claims = data?.claims?.events || [];
    if (fed.length) out.push({id: 'fed', label: 'All Fed decisions', one: 'Fed decision', many: 'Fed decisions', events: fed});
    for (const [k, label, one] of [['cut', 'Fed cuts', 'Fed rate cut'], ['hike', 'Fed hikes', 'Fed rate hike'], ['hold', 'Fed holds', 'Fed hold']]) { const events = fed.filter(e => e.decision === k); if (events.length) out.push({id: k, label, one, many: one + 's', events}); }
    if (claims.length) out.push({id: 'claims', label: 'Jobless claims', one: 'jobless claims release', many: 'jobless claims releases', events: claims});
    return out;
  }
  function analyze(bars, events, horizon = '1d') {
    const study = M.study(bars, events, {horizons: ['1d', horizon]}); if (study.status !== 'ok') return {status: study.status};
    const s = M.series(bars), pick = id => study.horizons.find(h => h.id === id), h = pick(horizon);
    // High and low of the event day against the close before it.
    const days = pick('1d').rows.map(r => { const b = s[M._internal.firstOnOrAfter(s, r.date)]; return {date: r.date, up: (b.h / r.base - 1) * 100, down: (b.l / r.base - 1) * 100}; });
    return {status: h.status, from: study.from, to: study.to, rows: h.rows, event: h.event, baseline: h.baseline, ratio: h.sizeRatio, p: h.test?.p ?? null, days, sentence: (market, name) => M.sentence(h, market, name)};
  }
  /* Share of event days on which price moved at least `pct` against a position opened at the previous close. */
  function stopTest(days, pct, side) {
    if (!(pct > 0) || !days.length) return null;
    const hit = days.filter(d => side === 'sell' ? d.up >= pct : d.down <= -pct).length;
    return {hit, n: days.length, share: hit / days.length};
  }
  return {sets, analyze, stopTest};
});
