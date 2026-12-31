'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {countries, indicators, retrieved, license, profiles} = require('../../lib/wiki/atlas-data.cjs');
const {snapshot} = require('../../scripts/wiki-atlas.cjs');
const data = require('../../content/wiki-atlas.json');
const wdi = require('../../assets/config/market-wdi.json');
const {CURRENCY} = require('../../content/place-context.cjs');
const rows = countries(), byCode = new Map(rows.map(r => [r.code, r]));

test('profiles cover World economies and existing FYNX Places without duplicate names or codes', () => {
  assert.equal(new Set(rows.map(r => r.name)).size, rows.length);
  assert.equal(new Set(rows.map(r => r.iso3)).size, rows.length);
  assert.equal(byCode.size, rows.length);
  assert.equal(rows.length, 219);
  assert.equal(new Set(rows.map(r => r.region)).size, 7);
  for (const c of rows) {
    assert.match(c.currency, /^[A-Z]{3}$/);
    assert.ok(Number.isFinite(c.lat) && Math.abs(c.lat) <= 90);
    assert.ok(Number.isFinite(c.lon) && Math.abs(c.lon) <= 180);
    assert.ok(c.name && c.region && (c.capital === null || c.capital.length));
  }
  for (const [code, currency] of Object.entries(CURRENCY)) assert.equal(byCode.get(code).currency, currency);
  for (const code of ['VA','TW']) assert.deepEqual(byCode.get(code).indicators, {});
  assert.equal(byCode.get('SX').currency, 'XCG');
  assert.equal(byCode.get('PW').capital, 'Ngerulmud');
});

test('each observed value retains its source year, unit, series and CC BY license', () => {
  assert.equal(license,'https://creativecommons.org/licenses/by/4.0/');
  assert.equal(wdi.license, 'CC BY-4.0');
  assert.equal(Object.keys(indicators).length, 9);
  const year = Number(retrieved.slice(0, 4));
  for (const {code, indicators:values} of rows) {
    for (const [key, point] of Object.entries(values)) {
      const series = indicators[key];
      assert.ok(series.label && series.unit && wdi.indicators.includes(series.code));
      assert.equal(series.url, 'https://data.worldbank.org/indicator/' + series.code);
      assert.ok(point.year >= year - 4 && point.year <= year);
      assert.deepEqual([point.value,point.year], data.countries[code].values[key]);
    }
  }
  assert.equal(rows.filter(r => r.indicators.gdp).length, 209);
  assert.deepEqual(byCode.get('US').indicators.inflation, {value:2.95,year:2024});
  assert.deepEqual(byCode.get('US').indicators.currentAccount, {value:-3.825,year:2025});
  assert.equal(byCode.get('KP').indicators.gdp, undefined);
});

test('import strips news, unknown series and old observations and rejects malformed snapshots', () => {
  const world = {version:1, indicatorsAt:retrieved + 'T00:00:00.000Z', countries:{}};
  for (const [iso2, {values, ...metadata}] of Object.entries(data.countries)) {
    world.countries[iso2] = {...metadata, iso2, data:Object.fromEntries(
      Object.entries(values).map(([key,[value,year]]) => [key,{value, year}]))};
  }
  world.countries.US.news = {items:[{title:'Excluded'}]};
  world.countries.US.data.other = {value:1, year:2025};
  world.countries.KP.data.gdp = {value:1, year:1990};
  assert.deepEqual(snapshot(world), data);
  world.countries.US.data.gdp.value = null;
  assert.throws(() => snapshot(world), /Bad World indicator/);
  assert.throws(() => snapshot({...world,countries:{}}), /Incomplete/);
  assert.throws(() => profiles({...data,retrieved:'unknown'}), /Invalid atlas date/);
});
