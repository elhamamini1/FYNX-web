'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const study = require('../assets/js/research/studies-core.js');
const { series } = require('../assets/js/market-memory-core.js');
const dates = require('../assets/data/decision-dates.json');
const prices = study.matched(
  study.keys.map((k) => series(require('../assets/data/research/bars/' + k + '-D1.json').bars)),
  Date.UTC(2026, 11, 1)
);

test('published findings reproduce from closing prices and the release archive', () => {
  for (const [group, counts] of Object.entries({
    fed: [
      [23, 72, 444, 2258],
      [30, 72, 527, 2258],
      [6, 72, 75, 2258]
    ],
    claims: [
      [65, 193, 239, 803],
      [33, 193, 158, 803],
      [4, 193, 27, 803]
    ]
  })) {
    const { stats, events, rows } = study.compare(prices, dates, group);
    assert.deepEqual(
      stats.map((r) => [r.hits, r.total, r.otherHits, r.otherTotal]),
      counts
    );
    assert.equal(new Set(events.map((r) => r.d)).size, events.length);
    if (group === 'fed')
      assert.equal(
        rows.some((r) => r.d === '2020-03-16'),
        false
      );
    assert.ok(rows.every((r) => r.d < (group === 'claims' ? '2026-11' : '2026') && r.prev < r.d));
  }
  const [gold] = study.compare(prices, dates, 'fed', 1, true).stats;
  assert.deepEqual([gold.hits, gold.total, gold.otherHits, gold.otherTotal], [20, 64, 378, 2007]);
  for (const [action, n, hits] of [
    ['cut', 10, 3],
    ['hike', 18, 10],
    ['hold', 44, 17]
  ]) {
    const s = study.compare(prices, dates, action);
    assert.equal(s.stats[1].total, n);
    assert.equal(s.stats[1].hits, hits);
    assert.equal(s.stats[1].otherTotal, 2258, 'other decisions cannot enter baseline');
  }
  for (const t of [0.5, 1, 2]) assert.equal(study.hit({ values: [-t] }, 0, t), true);
  assert.throws(() => study.compare(prices, dates, 'all'));
  assert.throws(() => study.compare(prices, dates, 'fed', 0));
});

test('only positive, completed shared weekday closes qualify', () => {
  const a = ['2024-03-01', '2024-03-02', '2024-03-04', '2024-03-05', '2024-03-06'].map((d) => ({ d, c: 1 }));
  assert.deepEqual(
    study.matched([a, a.slice(1), a], Date.parse('2024-03-05T12:00Z')).map((r) => r.d),
    ['2024-03-04']
  );
  assert.equal(study.matched([a, a, a.map((r) => ({ ...r, c: 0 }))]).length, 0);
  assert.equal(study.validDate('2024-02-31'), false);
});
test('daily measures use no future observations and flag undefined correlations', () => {
  const p = prices.slice(0, 21).map(({ d }, i) => ({ d, closes: [100 + i, 200 + i * 2, 300] }));
  const b = study.brief(p, p[20].d);
  assert.equal(b.up, 2);
  assert.ok(Math.abs(b.markets[0].change - 20) < 1e-10);
  assert.ok(Math.abs(b.markets[0].correlations[1] - 1) < 1e-10);
  assert.equal(b.markets[2].correlations[0], null);
  assert.deepEqual(study.brief([...p, prices[21]], p[20].d), b);
  assert.throws(() => study.brief(p, p[19].d));
});
test('stress replay accounts for costs, peak, recovery and deterministic resampling', () => {
  const p = prices.slice(0, 22).map(({ d }, i) => ({ d, closes: [i === 1 ? 80 : 100, 1, 1] }));
  const a = study.stress(p, [100, 0, 0], 0, 5);
  assert.ok(Math.abs(a.drawdown + 20) < 1e-10);
  assert.deepEqual([a.from, a.bottom, a.recovery], [0, 1, 2]);
  assert.deepEqual(a, study.stress(p, [100, 0, 0], 0, 5));
  assert.ok(a.high >= a.median && a.median >= a.low);
  const b = study.stress(p, [0, 50, 50], 10, 5);
  assert.ok(Math.abs(b.change - 100 * (0.999 ** 21 - 1)) < 1e-9);
  assert.equal(b.recovery, -1);
  for (const weights of [
    [-1, 1, 100],
    [1, 2, 3],
    [NaN, 50, 50]
  ])
    assert.throws(() => study.stress(p, weights, 0, 5));
  assert.throws(() => study.stress(p, [40, 40, 20], -1, 5));
});
test('lesson exercises are distinct and published research is linked from the homepage', () => {
  const lessons = require('../content/product-seo.cjs').products.filter((p) => p.file.startsWith('learn/lessons/'));
  assert.equal(new Set(lessons.map((p) => p.audience)).size, lessons.length);
  const home = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  for (const id of ['events', 'lab', 'brief', 'methods']) assert.ok(home.includes('/research/studies#' + id));
});

test('all available instruments support the longest paired window and rebasing', () => {
  const markets = require('../assets/data/research/manifest.json').markets;
  const base = series(require('../assets/data/research/bars/SPX500-D1.json').bars);
  for (const { symbol } of markets) {
    const rows = series(require('../assets/data/research/bars/' + symbol + '-D1.json').bars);
    const aligned = study.matched([rows, base], Date.UTC(2026, 11, 1), 2).slice(-757);
    const { paths, corr } = study.pairStats(aligned, 756);
    assert.ok(corr >= -1.0000001 && corr <= 1.0000001);
    paths.forEach((p, i) => {
      assert.equal(p.curve[0], 1);
      assert.ok(Math.abs(p.curve.at(-1) - aligned.at(-1).closes[i] / aligned[0].closes[i]) < 1e-10);
      assert.ok(p.drawdown <= 0 && p.from <= p.bottom);
    });
  }
  assert.throws(() => study.pairStats([], 20));
});
