#!/usr/bin/env node
'use strict';
/* Ask the World Bank for every indicator the country pages use, the same way the pages do, and report coverage. Run in CI. */
const sets = require('../content/country-data.cjs');
(async () => {
  let bad = 0; const codes = new Set(Object.values(sets).flatMap(s => [...Object.keys(s.series), ...(s.parts || []).flatMap(p => Object.keys(p[1]))]));
  for (const code of codes) {
    try { const r = await fetch(`https://api.worldbank.org/v2/country/all/indicator/${code}?format=json&source=2&mrnev=1&per_page=400`, {signal: AbortSignal.timeout(30000)}), [, rows] = await r.json(), years = rows.map(x => +x.date).sort(); console.log(code, rows[0]?.indicator?.value, '|', rows.length, 'places, middle year', years[years.length >> 1], '| CORS', r.headers.get('access-control-allow-origin')); if (rows.length < 40) bad++; }
    catch (e) { bad++; console.log(code, 'FAILED', e.message); }
    await new Promise(r => setTimeout(r, 300));
  }
  const list = Object.keys(sets['public-finance'].series).join(';'), [meta, rows] = await (await fetch(`https://api.worldbank.org/v2/country/USA;DEU;BRA/indicator/${list}?format=json&source=2&date=1990:2026&per_page=20000`)).json();
  console.log('several at once:', meta.total, 'rows', new Set(rows.map(r => r.indicator.id)).size, 'indicators', JSON.stringify(rows.find(r => r.value !== null)));
  if (bad) { console.error(bad + ' indicators need a look'); process.exit(1); }
})();
