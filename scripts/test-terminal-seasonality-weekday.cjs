/* Readable hourly seasonality details from the same inputs used by the Terminal heatmap. */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
global.window = {FynxTerminalPlugins: []}; global.document = {head: {append() {}}};
const T = {el: () => ({style: {}, append() {}}), store: {get: () => null},
  finite: Number.isFinite, PANELS: {}, PANEL_DESC: {}, LINK_LABEL: {}, RENDER: {},
  EXTRA_GROUPS: [], TABBED: new Set(), DESK_ORDER: ['all'], DESK_DEFS: {all: {}}};
for (const f of ['quantlab.js', 'quantlab-research.js']) eval(fs.readFileSync(path.join(__dirname, '..', 'assets', 'js', 'terminal', f), 'utf8'));
for (const plug of window.FynxTerminalPlugins) plug(T, null);
const {weekdayHourRows: rows} = T.QuantResearch;
const fixture = {days:[1,2], hours:[9,10], avgA:.004, vol:[[{v:2,n:12},null],[{v:.5,n:8},{v:1,n:13}]],
  volu:[[{v:1.5},null],[{v:.5},{v:.9}]]};
test('rows preserve local hour order, exact counts, moves and relative volume', () => {
  assert.deepEqual(rows(fixture, 2), [
    {hour:9,n:8,move:.002,moveRatio:.5,volumeRatio:.5}, {hour:10,n:13,move:.004,moveRatio:1,volumeRatio:.9}
  ]);
});
test('hours below the coverage threshold and absent days are omitted', () => {
  assert.equal(rows(fixture, 1).length, 1);
  assert.deepEqual(rows({...fixture, vol:[[{v:2,n:7}, null]]}, 1), []);
  assert.deepEqual(rows(fixture, 3), []);
});
test('zero absolute moves remain numeric while unavailable volume stays unavailable', () => {
  const [item] = rows({...fixture, avgA:0, vol:[[{v:NaN,n:12}]], volu:null}, 1);
  assert.equal(item.move, 0);
  assert.equal(item.volumeRatio, undefined);
  assert.equal(Number.isNaN(item.moveRatio), true);
});

test('weekday direction splits the original samples, preserving exact zero and rejecting incomplete slots', () => {
  const {weekdayHourOutcomes: outcomes} = T.QuantResearch;
  const bars = (dow,tod,returns) => returns.map(r=>({dow,tod,r}));
  const analysis={...fixture,R:[
    ...bars(1,540,[.01,.01,.01,.01,-.02,-.02,-.02,0,0,0,-0,0]),
    ...bars(1,600,[0,0,0,0,0,0,0]), // sample threshold not met
    ...bars(2,540,[.01,.01,.01,.01,.01,.01,.01,.01]),
    ...bars(2,600,[0,0,0,0,0,0,0,0,0,0,0,0,NaN]), // inconsistent denominator
    {dow:1,tod:NaN,r:.01}
  ]};
  assert.deepEqual([...outcomes(analysis,1)],[[9,{up:4,down:3,flat:5}]]);
  assert.deepEqual([...outcomes(analysis,2)],[[9,{up:8,down:0,flat:0}]]);
  assert.deepEqual([...outcomes(analysis,3)],[]);
  assert.deepEqual([...outcomes(fixture,2)],[]);
  assert.equal(analysis.R[7].r,0);
});

for (const [choice,expected] of [
 ['hour',[9,10,11,12,13,14]], ['largest',[10,11,13,12,9,14]], ['smallest',[9,12,11,13,10,14]], ['invalid',[9,10,11,12,13,14]]
]) test('hours ' + choice + ' sort, with real zero, ties and missing moves distinct', () => {
  const input=Object.freeze([
    {hour:14,move:NaN}, {hour:12,move:.001}, {hour:9,move:0},
    {hour:13,move:.002}, {hour:11,move:.002}, {hour:10,move:.002001}
  ].map(Object.freeze));
  assert.deepEqual(T.QuantResearch.sortWeekdayHours(input,choice).map(r=>r.hour),expected);
  assert.deepEqual(input.map(r=>r.hour),[14,12,9,13,11,10]);
});

test('minimum coverage is inclusive, combines with move order and does not change the original rows', () => {
  const analysis={...fixture,vol:[[{v:1,n:19},{v:2,n:20}],[{v:3,n:39},{v:1,n:40}]]};
  const hours = records => records.map(r => r.hour);
  const sort = T.QuantResearch.sortWeekdayHours;
  assert.deepEqual(hours(rows(analysis,1,20)),[10]);
  assert.deepEqual(hours(sort(rows(analysis,2,20),'largest')),[9,10]);
  assert.deepEqual(hours(sort(rows(analysis,2,40),'largest')),[10]);
  assert.deepEqual(hours(rows(analysis,1,40)),[]);
  assert.deepEqual(rows(analysis,1,0),rows(analysis,1));
  assert.deepEqual(rows(analysis,1,NaN),rows(analysis,1));
  assert.deepEqual(hours(rows(analysis,1)),[9,10]);
});
