/* Fitted GARCH volatility band coverage. No network or price-feed dependencies. */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
global.window = {FynxTerminalPlugins: []};
global.document = {head: {append() {}}};
const T = {el: () => ({style: {}, append() {}}), store: {get: () => null},
  finite: v => typeof v === 'number' && Number.isFinite(v), PANELS: {}, PANEL_DESC: {}, LINK_LABEL: {}, RENDER: {},
  EXTRA_GROUPS: [], TABBED: new Set(), DESK_ORDER: ['all'], DESK_DEFS: {all: {}}};
for (const f of ['quantlab.js', 'quantlab-research.js']) eval(fs.readFileSync(path.join(__dirname,'..','assets','js','terminal',f), 'utf8'));
for (const plug of window.FynxTerminalPlugins) plug(T, null);
const {fittedBandCoverage: cover, fittedBandMisses: missed} = T.QuantResearch;
test('counts each tail, including boundary observations inside the band', () => {
  assert.deepEqual(cover([.021, -.026, .02, -.02, .008], [.01, .01, .01, .01, .01], 0, 5), {n:5,above:1,below:1,inside:3});
});
test('uses the latest dated positions and corresponding volatilities, centered on the fitted mean', () => {
  assert.deepEqual(cover([.20, .03, -.01], [.01, .01, .02], .018, 2), {n:2,above:0,below:0,inside:2});
});
test('invalid observations do not enter the numerator or denominator', () => {
  assert.deepEqual(cover([.03, NaN, -.07, -.032, .02], [.01, .01, Infinity, 0, .02], 0, 5), {n:2,above:1,below:0,inside:1});
});
test('insufficient history and a window with no usable vol are not reported as 0% inside', () => {
  assert.equal(cover([0], [.01], 0, 21), null);
  assert.equal(cover([0], [0], 0, 1), null);
  assert.equal(cover([0], [.01], NaN, 1), null);
});

test('ranked breaches apply the selected side and the chart range; band edges are inside', () => {
  const returns = [.99, .02, -.02, .03, -.05, .019, .08];
  const vols = [.01, .01, .01, .01, .01, .01, .04];
  const dates = ['a','b','c','d','e','f','g'];
  assert.deepEqual(missed(returns, vols, dates, 0, 6), [
    {date:'e',ret:-.05,bound:-.02,z:-5}, {date:'d',ret:.03,bound:.02,z:3}
  ]);
  assert.deepEqual(missed(returns, vols, dates, 0, 6, 'above').map(x => x.date), ['d']);
  assert.deepEqual(missed(returns, vols, dates, 0, 6, 'below').map(x => x.date), ['e']);
});

test('ties prefer the recent date, results are capped at five, and missing days are not invented', () => {
  const returns = [.05,.05,.05,.05,.05,.05,.05,NaN,.8];
  const vols = [.01,.01,.01,.01,.01,.01,.01,.01,0];
  const dates = ['a','b','c','d','e','f','g','h','i'];
  assert.deepEqual(missed(returns, vols, dates, 0, 10).map(x => x.date), ['g','f','e','d','c']);
  assert.deepEqual(missed(returns, vols, dates, 0, 10, 'below'), []);
});

test('ranking and band edges center on the fitted mean, not zero', () => {
  assert.deepEqual(missed([.04,-.02], [.01,.01], ['a','b'], .02, 2),
    [{date:'b',ret:-.02,bound:0,z:-4}]);
});

const {largeMoveTransitions: transitions} = T.QuantResearch;
test('large-move evidence counts both prior groups and matches the sample denominator', () => {
  assert.deepEqual(transitions([.01,.02,.03,.01,.02,.02], .02),
    {big:3,bigBig:2,other:2,otherBig:2,total:5,totalBig:4});
});
test('threshold ties count without assuming an overall 10% rate', () => {
  assert.deepEqual(transitions([.02,.02,.02], .02),
    {big:2,bigBig:2,other:0,otherBig:0,total:2,totalBig:2});
  assert.equal(transitions([0,.001,0], .02).totalBig,0);
});
test('gaps do not create synthetic adjacent observations', () => {
  assert.deepEqual(transitions([.03,NaN,.03,.01,-1,.03,Infinity,.02,.02], .02),
    {big:2,bigBig:1,other:0,otherBig:0,total:2,totalBig:1});
  assert.equal(transitions([.02,.03],NaN).total,0);
  assert.equal(transitions([.02],.02).total,0);
});
