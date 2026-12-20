/* FYNX Ratings Engine core: breakpoint scaling, factor coverage, refusal to score on insufficient or stale data,
 * edge cases (losses, negative equity), and the append-only score history with plain-words change reasons. */
'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict');
const R = require('../assets/js/terminal/ratings-core.js');

const NOW = Date.parse('2026-12-18T21:00:00Z');
let acc = 0;
// Annual facts in the research service's parseFinancials shape.
function mkFin(years, cik = 320193, name = 'Example Corp') {
  const annual = {}, periods = [];
  for (const y of years) {
    const end = y.end, start = new Date(Date.parse(end) - 364 * 86400000).toISOString().slice(0, 10), filed = y.filed || new Date(Date.parse(end) + 35 * 86400000).toISOString().slice(0, 10);
    const accession = `0000320193-${end.slice(2, 4)}-${String(++acc).padStart(6, '0')}`, row = {};
    for (const [id, tag, instant] of [['revenue', 'Revenues'], ['income', 'NetIncomeLoss'], ['eps', 'EarningsPerShareDiluted'], ['operatingCash', 'NetCashProvidedByUsedInOperatingActivities'], ['capex', 'PaymentsToAcquirePropertyPlantAndEquipment'],
      ['cash', 'CashAndCashEquivalentsAtCarryingValue', 1], ['assets', 'Assets', 1], ['equity', 'StockholdersEquity', 1], ['longTermDebt', 'LongTermDebtNoncurrent', 1], ['currentDebt', 'LongTermDebtCurrent', 1]])
      if (typeof y[id] === 'number') row[id] = {value: y[id], start: instant ? null : start, end, filed, accession, tag, unit: id === 'eps' ? 'USD/shares' : 'USD'};
    annual[end] = row; periods.push(end);
  }
  periods.sort().reverse();
  return {version: 1, cik, name, periods, annual, fetchedAt: new Date(NOW).toISOString(), source: 'SEC EDGAR', stale: false};
}
// Business days from `from` to `to` with a gentle trend and wobble.
function mkCloses(from, to, start, drift, wobble = 0.01) {
  const out = []; let p = start, i = 0;
  for (let t = Date.parse(from); t <= Date.parse(to); t += 86400000) {
    const d = new Date(t); if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;
    p *= 1 + drift + wobble * Math.sin(i++ * 0.7); out.push({date: d.toISOString().slice(0, 10), close: Math.round(p * 100) / 100});
  }
  return out;
}
const healthyYears = [
  {end: '2026-09-26', revenue: 420e9, income: 105e9, eps: 7.0, operatingCash: 125e9, capex: 12e9, cash: 35e9, assets: 360e9, equity: 70e9, longTermDebt: 85e9, currentDebt: 12e9},
  {end: '2025-09-27', revenue: 395e9, income: 96e9, eps: 6.3, operatingCash: 118e9, capex: 11e9, cash: 30e9, assets: 350e9, equity: 62e9, longTermDebt: 90e9, currentDebt: 11e9},
  {end: '2024-09-28', revenue: 383e9, income: 94e9, eps: 6.0, operatingCash: 110e9, capex: 11e9, cash: 29e9, assets: 352e9, equity: 60e9, longTermDebt: 95e9, currentDebt: 10e9},
  {end: '2023-09-30', revenue: 365e9, income: 90e9, eps: 5.6, operatingCash: 105e9, capex: 10e9, cash: 24e9, assets: 340e9, equity: 58e9, longTermDebt: 100e9, currentDebt: 9e9},
  {end: '2022-09-24', revenue: 340e9, income: 80e9, eps: 5.0, operatingCash: 100e9, capex: 10e9, cash: 23e9, assets: 330e9, equity: 50e9, longTermDebt: 98e9, currentDebt: 10e9}];
const stockCloses = mkCloses('2025-06-01', '2026-12-18', 180, 0.0006);
const spyCloses = mkCloses('2025-06-01', '2026-12-18', 500, 0.0004, 0.006);

test('breakpoint scaling is piecewise linear and clamped at both ends', () => {
  const pts = [[0, 0], [0.1, 50], [0.2, 100]];
  assert.equal(R.scale(-1, pts), 0); assert.equal(R.scale(0.05, pts), 25); assert.equal(R.scale(0.15, pts), 75); assert.equal(R.scale(9, pts), 100);
  assert.equal(R.scale(NaN, pts), null); assert.equal(R.scale(null, pts), null);
  assert.equal(R.scale(2, R.METRICS.debtToEquity.pts), R.scale(2, [[1.5, 35], [3, 0]]));
});

test('a company with full filings and prices gets an overall score, factor scores and evidence', () => {
  const r = R.rate({fin: mkFin(healthyYears), closes: stockCloses, spy: spyCloses, symbol: 'EXMP', now: NOW});
  assert.equal(r.blockers.length, 0, r.blockers.join(' '));
  assert.ok(Number.isInteger(r.overall) && r.overall >= 0 && r.overall <= 100);
  assert.equal(r.band, R.band(r.overall));
  assert.equal(r.factors.length, 12);
  assert.equal(r.coverage.factors, 10);
  for (const id of ['competitivePosition', 'management']) { const f = r.factors.find(x => x.id === id); assert.equal(f.score, null); assert.equal(f.weight, 0); assert.match(f.reason, /Not scored rather than estimated/); }
  // Every scored factor is exactly the mean of its scored inputs, so it can be recomputed from what is shown.
  for (const f of r.factors.filter(x => x.score !== null)) {
    const s = f.metrics.filter(m => m.score !== null).map(m => m.score);
    assert.ok(Math.abs(f.score - s.reduce((a, b) => a + b, 0) / s.length) < 0.11, f.id);
  }
  const growth = r.factors.find(f => f.id === 'revenueGrowth').metrics.find(m => m.id === 'revenueYoY');
  assert.ok(Math.abs(growth.value - (420 / 395 - 1)) < 1e-12);
  assert.ok(growth.evidence.every(e => /^\d{10}-\d\d-\d{6}$/.test(e.accession) && e.filed && e.tag));
  assert.equal(r.freshness.fiscalYearEnd, '2026-09-26'); assert.equal(r.freshness.priceDate, '2026-12-18');
  assert.match(r.disclaimer, /not a recommendation/);
});

test('one or two annual reports are not enough for an overall score, even with prices', () => {
  const r = R.rate({fin: mkFin(healthyYears.slice(0, 2)), closes: stockCloses, spy: spyCloses, now: NOW});
  assert.ok(r.coverage.factors >= 7, 'enough factors have data');
  assert.equal(r.overall, null); assert.ok(r.blockers.some(b => /Only 2 annual reports on file/.test(b)), r.blockers.join(' '));
  assert.ok(R.rate({fin: mkFin(healthyYears.slice(0, 3)), closes: stockCloses, spy: spyCloses, now: NOW}).overall !== null);
});

test('the score is deterministic for the same inputs', () => {
  const a = R.rate({fin: mkFin(healthyYears), closes: stockCloses, spy: spyCloses, now: NOW}), b = R.rate({fin: mkFin(healthyYears), closes: stockCloses, spy: spyCloses, now: NOW});
  assert.equal(a.overall, b.overall); assert.deepEqual(a.factors.map(f => f.score), b.factors.map(f => f.score));
});

test('insufficient data: no overall score, missing inputs are null rather than zero', () => {
  const r = R.rate({fin: mkFin([healthyYears[0]]), closes: [], now: NOW});
  assert.equal(r.overall, null); assert.equal(r.band, null);
  assert.ok(r.blockers.some(b => /scoreable factors had data/.test(b)));
  const growth = r.factors.find(f => f.id === 'revenueGrowth');
  assert.equal(growth.score, null); assert.match(growth.reason, /could be computed/);
  assert.equal(r.factors.find(f => f.id === 'momentum').score, null);
  const empty = R.rate({fin: null, closes: null, now: NOW});
  assert.equal(empty.overall, null); assert.ok(empty.blockers.some(b => /No annual US-GAAP/.test(b)));
});

test('stale filings or stale prices withhold what they cannot support', () => {
  const old = healthyYears.map(y => ({...y, end: String(Number(y.end.slice(0, 4)) - 3) + y.end.slice(4)}));
  const r = R.rate({fin: mkFin(old), closes: stockCloses, spy: spyCloses, now: NOW});
  assert.equal(r.overall, null); assert.ok(r.blockers.some(b => /days old/.test(b)));
  const lagged = stockCloses.filter(c => c.date <= '2026-11-30');
  const s = R.rate({fin: mkFin(healthyYears), closes: lagged, spy: spyCloses, now: NOW});
  assert.equal(s.factors.find(f => f.id === 'momentum').score, null);
  assert.equal(s.factors.find(f => f.id === 'businessRisk').score, null);
  assert.equal(s.factors.find(f => f.id === 'valuation').score, null);
  // Seven factors still have data and 73% of the weight, but valuation is a required factor, so no overall score.
  assert.equal(s.overall, null); assert.ok(s.blockers.some(b => /Required factor not scored: valuation/.test(b)), s.blockers.join(' '));
});

test('losses and negative equity score at the bottom instead of being skipped', () => {
  const years = healthyYears.map((y, i) => ({...y, income: -5e9 - i * 1e9, eps: -0.4, equity: -10e9, operatingCash: -2e9}));
  const r = R.rate({fin: mkFin(years), closes: stockCloses, spy: spyCloses, now: NOW});
  const m = id => r.factors.flatMap(f => f.metrics).find(x => x.id === id);
  assert.equal(m('debtToEquity').score, 0); assert.match(m('debtToEquity').detail, /negative/);
  assert.equal(m('debtToOcf').score, 0);
  assert.equal(m('earningsYield').score, 0); assert.match(m('earningsYield').detail, /loss/);
  assert.equal(m('profitableShare').score, 0);
  assert.equal(m('roe').value, null, 'ROE is undefined with negative average equity');
  assert.ok(r.overall === null || r.overall < 40);
});

test('history is append-only, explains changes and never rewrites earlier entries', () => {
  const a = R.snapshot(R.rate({fin: mkFin(healthyYears.slice(1)), closes: stockCloses.filter(c => c.date <= '2025-12-01'), spy: spyCloses, now: Date.parse('2025-12-02T00:00:00Z')}));
  let {history, added} = R.appendHistory([], a); assert.ok(added); assert.deepEqual(history[0].changes, ['First rating on record.']);
  const frozen = JSON.stringify(history[0]);
  // Same inputs two days later: nothing material, not appended.
  ({history, added} = R.appendHistory(history, {...a, date: '2025-12-04'})); assert.equal(added, false); assert.equal(history.length, 1);
  // A new 10-K and a price move a year later.
  const b = R.snapshot(R.rate({fin: mkFin(healthyYears), closes: stockCloses, spy: spyCloses, now: NOW}));
  ({history, added} = R.appendHistory(history, b)); assert.ok(added); assert.equal(history.length, 2);
  assert.equal(JSON.stringify(history[0]), frozen);
  assert.ok(history[1].changes.some(c => /New annual report: fiscal year ended 2026-09-26/.test(c)), history[1].changes.join(' | '));
  assert.ok(history[1].changes.some(c => /Share price moved up/.test(c)));
  // An entry dated on or before the last one is refused rather than inserted out of order.
  ({added} = R.appendHistory(history, {...a})); assert.equal(added, false);
});

test('the published methodology lists every weighted input with its breakpoints', () => {
  const ids = R.METHOD.factors.flatMap(f => f.metrics.map(m => m.id));
  assert.deepEqual(new Set(ids), new Set(Object.keys(R.METRICS)));
  for (const f of R.METHOD.factors) { if (f.weight > 0) assert.ok(f.metrics.length && f.metrics.every(m => /→/.test(m.breakpoints))); else assert.ok(f.structural); }
  assert.equal(R.METHOD.minFactors, 7); assert.ok(R.METHOD.steps.length >= 5);
});
