'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const C = require('./i18n/core.cjs');
const {withStoryTitles} = require('./i18n/story-titles.cjs');
const page = title => ({kind:'story', route:'/intelligence/example-story/', html:`<!doctype html><html><head><title>${title}</title></head><body></body></html>`});
const headline = 'Example shares rise 10% after results', french = 'Les actions Example gagnent 10% après les résultats';
const saved = (en, t) => ({[C.key(en)]: {en, t, at:'2026-12-02T00:00:00Z'}});

test('a translated headline survives when only the brand moves', () => {
  const dict = saved('FYNX Finance World | ' + headline, 'FYNX Finance World | ' + french);
  const title = headline + ' | FYNX', result = withStoryTitles(page(title), C, dict, 'fr');
  assert.equal(result[C.key(title)].t, french + ' | FYNX');
});
test('a changed headline is never treated as translated', () => {
  const dict = saved('FYNX Finance World | ' + headline, 'FYNX Finance World | ' + french);
  assert.equal(withStoryTitles(page('Example shares fall 10% after results | FYNX'), C, dict, 'fr'), dict);
});
