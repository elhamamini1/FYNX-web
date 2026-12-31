'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {AREAS, fetchPolicy, parseBulk} = require('./refresh-positioning.cjs');

const head = 'STRUCTURE,STRUCTURE_ID,ACTION,FREQ:Frequency,REF_AREA:Reference area,TIME_PERIOD:Time period or range,OBS_VALUE:Observation Value,TITLE:Title';
const row = (freq, area, date, value) => `dataflow,BIS:WS_CBPOL(1.0),I,${freq},${area}: Name,${date},${value},"Policy rate, end of period"`;
const areas = Object.keys(AREAS);
const bulk = [head, ...areas.flatMap(a => [row('M: Monthly', a, '2026-11', 2.5), row('M: Monthly', a, '2026-10', 2.75), row('M: Monthly', a, '2014-12', 9), row('M: Monthly', a, '2026-12', ''), row('D: Daily', a, '2026-11-03', 8)]), row('M: Monthly', 'ZZ', '2026-11', 1)].join('\n');

test('policy rates fall back to the BIS bulk file when the API is down', async () => {
  const {areas: out} = await fetchPolicy({text: async () => { throw new Error('HTTP 503'); }, bulk: async () => bulk});
  assert.deepEqual(Object.keys(out).sort(), [...areas].sort());
  assert.deepEqual(out.US.history, [['2026-10', 2.75], ['2026-11', 2.5]], 'monthly values since 2015, oldest first, no blanks');
});

test('policy rates use the API alone when it answers', async () => {
  const csv = ['REF_AREA,TIME_PERIOD,OBS_VALUE', ...areas.map(a => `${a},2026-11,3`)].join('\n');
  const {areas: out} = await fetchPolicy({text: async () => csv, bulk: async () => assert.fail('bulk file not needed')});
  assert.deepEqual(out.GB.history, [['2026-11', 3]]);
});

test('a changed bulk layout is rejected rather than published', () => {
  assert.throws(() => parseBulk('A,B\n1,2'), /unexpected columns/);
});
