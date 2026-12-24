#!/usr/bin/env node
'use strict';
/* Ask the World Bank for everything the country pages need, with the same requests, and report coverage and speed. Run in CI. */
const sets = require('../content/country-data.cjs'), WB = 'https://api.worldbank.org/v2/', since = Date.now(), log = (...a) => console.log(((Date.now() - since) / 1000).toFixed(1) + 's', ...a);
const get = async url => { const t = Date.now(), r = await fetch(WB + url, {signal: AbortSignal.timeout(45000)}), d = await r.json(); return {d, ms: Date.now() - t, cors: r.headers.get('access-control-allow-origin')}; };
(async () => {
  let bad = 0;
  for (const [name, set] of Object.entries(sets)) {
    const all = [...Object.keys(set.series), ...(set.parts || []).flatMap(p => Object.keys(p[1]))];
    try {
      const {d: [meta, rows], ms, cors} = await get(`country/USA;DEU;BRA/indicator/${all.join(';')}?format=json&source=2&date=1980:2026&per_page=20000`), has = rows.filter(r => r.value !== null), last = {};
      for (const r of has) (last[r.indicator.id] ||= {})[r.countryiso3code] ||= `${r.date}=${(+r.value).toFixed(1)}`;
      log(name, `${ms} ms, CORS ${cors}, ${meta.total} rows, ${has.length} with values, pages ${meta.pages}`); for (const c of all) { console.log('  ', c, rows.find(r => r.indicator.id === c)?.indicator.value, JSON.stringify(last[c] || {})); if (!last[c]) bad++; }
      const rank = await get(`country/all/indicator/${set.pick}?format=json&source=2&mrnev=1&per_page=400`); log('  ranking', set.pick, `${rank.ms} ms`, rank.d[1].length, 'places');
    } catch (e) { bad++; log(name, 'FAILED', e.message); }
  }
  if (bad) { console.error(`${bad} series or requests need a look`); process.exit(1); }
})();
