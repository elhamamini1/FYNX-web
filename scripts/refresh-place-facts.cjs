#!/usr/bin/env node
'use strict';
/* Copy the yearly World Bank figures and monthly state unemployment rates that FYNX already collects (world-data branch) into
 * content/place-facts.json, so the state and country pages carry them in their HTML. The live panels keep the newest values.
 * Usage: node scripts/refresh-place-facts.cjs [folder with the world-data files], then npm run build:site. */
const fs = require('node:fs'), path = require('node:path');
const {COUNTRIES, STATES} = require('../assets/js/places.js');
const DATA = 'https://raw.githubusercontent.com/elhamamini1/FYNX-web/world-data/', KEYS = ['population', 'gdp', 'gdpPerCapita', 'growth', 'inflation', 'unemployment'];
const folder = process.argv[2];
async function read(name) {
  if (folder) return JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8'));
  const r = await fetch(DATA + name, {signal: AbortSignal.timeout(20000)}); if (!r.ok) throw Error(`${name}: ${r.status}`); return r.json();
}
(async () => {
  const countries = {}, states = {}, world = await read('states.json');
  for (const c of COUNTRIES) {
    const data = (await read(c.key + '.json')).data || {}, row = {};
    for (const k of KEYS) if (Number.isFinite(data[k]?.value) && Number.isInteger(data[k].year)) row[k] = [data[k].value, data[k].year];
    countries[c.iso2] = row;
  }
  for (const s of STATES) {
    const jobs = (world.states?.[s.state]?.unemployment || []).filter(p => Number.isFinite(p?.value)), last = jobs.at(-1); if (!last) continue;
    const [y, m] = last.date.split('-'), before = jobs.find(p => p.date === `${y - 1}-${m}`);
    states[s.state] = {date: last.date, rate: last.value, ...(before ? {before: before.value} : {})};
  }
  if (Object.values(countries).filter(r => r.gdp).length < 80 || Object.keys(states).length < 50) throw Error('Too few figures. The old file was kept.');
  fs.writeFileSync(path.join(__dirname, '../content/place-facts.json'), JSON.stringify({retrieved: String(world.generatedAt).slice(0, 10), countries, states}) + '\n');
  console.log(`Place facts: ${Object.keys(countries).length} countries and ${Object.keys(states).length} states.`);
})().catch(e => { console.error(e.message); process.exitCode = 1; });
