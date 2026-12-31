'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {locator} = require('../../lib/wiki/atlas-map.cjs');
const {countries} = require('../../lib/wiki/atlas-data.cjs');
const topology = require('../../assets/data/world/countries-110m.json');
const australia = {code:'AU', name:'Australia', lat:-35.3, lon:149.1};
const gold = /<path fill="#eab758"[^>]* d="M[^"]+z"/;

test('Atlas locators omit missing or invalid inputs and escape the accessible name', () => {
  assert.equal(locator(null), '');
  for (const invalid of [
    {lat:null}, {lon:null}, {lat:NaN}, {lon:Infinity}, {lat:91}, {lon:-181},
    {lat:'34.2'}, {code:'AU" onclick="x'}, {name:' '}, {name:null}
  ]) assert.equal(locator({...australia, ...invalid}), '');
  const svg = locator({...australia, name:'A & B "><script>'});
  assert.match(svg, /aria-label="Approximate location of A &amp; B &quot;&gt;&lt;script&gt;"/);
  assert.doesNotMatch(svg, /<script/);
});

test('Orthographic projection hides land on the back of the globe and preserves the date line', () => {
  const local = locator(australia);
  assert.match(local, gold);
  assert.equal(locator(australia), local);
  assert.doesNotMatch(locator({...australia, lat:35.3, lon:-30.9}), gold);
  assert.match(locator({code:'FJ', name:'Fiji', lat:-18.11, lon:178.4}), gold);
  for (const lat of [-90, 0, 90]) {
    const at = lon => locator({...australia, lat, lon});
    assert.doesNotMatch(at(180) + at(-180), /NaN|Infinity|undefined/);
  }
});

test('Every geocoded profile has a compact inline globe, including places without 110m shapes', () => {
  const codes = new Set(topology.objects.countries.geometries.map(g => g.properties.iso2));
  for (const country of countries()) {
    const svg = locator(country);
    if (country.lat == null || country.lon == null) {
      assert.equal(svg, '', country.name);
      continue;
    }
    assert.match(svg, /viewBox="0 0 320 200" role="img" aria-label="Approximate location of /, country.name);
    assert.match(svg, /<circle r="11"/, country.name);
    assert.equal(gold.test(svg), codes.has(country.code), country.name);
    assert.doesNotMatch(svg, /NaN|Infinity|undefined|<script|<style|<image|<text| href=| style=/i);
    assert.ok(Buffer.byteLength(svg) <= 20 * 1024, country.name);
  }
});
