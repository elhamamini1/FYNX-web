'use strict';
// "FYNX <page>" in the masthead (assets/js/page-name.js, FynxSections.nameFor): every public address has a short, readable name.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const {groups, nameFor} = require('../assets/js/public-sections.js');
const routes = Object.values(JSON.parse(fs.readFileSync(path.join(root, 'assets/config/url-routes.json'), 'utf8')));

test('Every page is named, and every name fits a phone header', () => {
  for (const route of routes) {
    const name = nameFor(route);
    if (route === '/' || route === '/404') { assert.equal(name, '', route); continue; }
    assert.ok(name && name.length <= 26, route + ' = ' + name);
    assert.doesNotMatch(name, /^FYNX|-(?=[a-z])(?!even)|undefined/, route + ' = ' + name);
  }
});
test('Menu pages use their menu label, with a shorter name only where one is set', () => {
  for (const [route, name] of [['/news/business', 'Business'], ['/news/business.html', 'Business'], ['/news/options', 'Options'], ['/home', 'Home'], ['/markets/', 'Markets'],
    ['/news', 'News'], ['/tools/pip', 'Pip Value'], ['/learn/bonds-howto', 'Bonds Guide'], ['/markets/etf-flows', 'ETF Flows'], ['/finance-api', 'Finance API'],
    ['/intelligence/any-story-1a2b3c/', 'Intelligence'], ['/finance-map/contingent-convertible-bond', 'Finance Map'], ['/research/closing-note/2026-12-24', 'Research']]) assert.equal(nameFor(route), name, route);
  for (const entry of groups.flatMap(g => g.entries).filter(e => e.build && e.label.length <= 26)) assert.ok(nameFor(entry.path), entry.path);
});
test('The desktop, compact and iPhone mastheads all use the shared name', () => {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  assert.match(read('assets/js/public-menu.js'), /namePage\(brand\)/);
  assert.match(read('assets/js/iphone-navigation.js'), /namePage\(pageBrand\)/);
});
