#!/usr/bin/env node
'use strict';

// Offline import. Read a local copy of FYNX world-data/countries.json and
// only retain explicitly allowed World Bank fields. Never import news.
const fs = require('node:fs');
const path = require('node:path');
const {indicators, profiles} = require('../lib/wiki/atlas-data.cjs');

function snapshot(world) {
  if (world.version !== 1 || !Number.isFinite(Date.parse(world.indicatorsAt)) || Date.parse(world.indicatorsAt) > Date.now()) {
    throw Error('Missing or invalid World indicator snapshot');
  }
  const retrieved = new Date(world.indicatorsAt).toISOString().slice(0,10);
  const year = Number(retrieved.slice(0,4));
  const countries = {};
  const text = s => typeof s === 'string' && s.length && s.length < 120 && !/[<>\x00-\x1f]/.test(s);
  for (const code of Object.keys(world.countries).sort()) {
    const {iso2, iso3, name, region, income, capital, lat, lon, data} = world.countries[code];
    if (iso2 !== code || !/^[A-Z]{2}$/.test(code) || !text(name) || !text(region) ||
      ![income,capital].every(s => s === null || text(s))) throw Error('Bad World profile ' + code);
    const values = {};
    for (const key of Object.keys(indicators)) {
      if (!Object.hasOwn(data, key)) continue;
      const observation = data[key];
      if (!Number.isFinite(observation.value) || !Number.isInteger(observation.year) || observation.year > year) {
        throw Error('Bad World indicator ' + code + ' ' + key);
      }
      // Match the existing freshness horizon in scripts/place-summary.cjs.
      if (observation.year >= year - 4) values[key] = [observation.value, observation.year];
    }
    countries[code] = {iso3, name, region, income, capital, lat, lon, values};
  }
  const result = {retrieved, countries};
  const rows = profiles(result);
  if (Object.keys(countries).length < 217 || rows.filter(r => r.indicators.gdp).length < 200 ||
    Object.keys(indicators).some(key => !rows.some(r => r.indicators[key]))) {
    throw Error('Incomplete World snapshot. Check coverage before updating.');
  }
  return result;
}
if (require.main === module) {
  const result = snapshot(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')));
  const lines = Object.entries(result.countries).map(([code, row]) => '    "' + code + '": ' + JSON.stringify(row));
  fs.writeFileSync(path.resolve(__dirname, '../content/wiki-atlas.json'),
    '{\n  "retrieved": "' + result.retrieved + '",\n  "countries": {\n' + lines.join(',\n') + '\n  }\n}\n');
}
module.exports = {snapshot};
