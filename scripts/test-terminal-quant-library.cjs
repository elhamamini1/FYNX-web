'use strict';
const {test, before} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = name => JSON.parse(fs.readFileSync(path.join(__dirname, '../assets/data/terminal-quant', name + '.json')));
let models, simulate, practice, symbolsFor;
before(async () => {
  ({models, simulate, practice, symbolsFor} = await import('../assets/js/terminal/quant-library-engine.js'));
});

test('each language contains a connected study path, strategy collection, model links and prompts', () => {
  const exported = read('python');
  assert.equal(Object.keys(models).length, 13);
  assert.deepEqual(Object.keys(exported).sort(), Object.keys(models).sort());
  for (const py of Object.values(exported)) {
    assert.match(py, /MIT License/);
    assert.match(py, /held\.shift\(1\)\.fillna\(0\.0\) \* asset_rets/);
    assert.doesNotMatch(py, /sys\.path|from qtlib import|subprocess/);
  }
  for (const lang of ['en','ja','zh-CN']) {
    const {docs, prompts} = read(lang);
    const guides = Object.entries(docs).filter(([,d]) => d.idea);
    assert.equal(guides.length, 44);
    assert.equal(new Set(guides.map(([k]) => k.split('/')[1])).size, 7);
    assert.deepEqual(new Set(guides.map(([,d]) => d.model).filter(Boolean)), new Set(Object.keys(models)));
    for (const [,d] of guides) assert.equal(d.content.filter(x => x[0] === 'h2').length, 8, d.title);
    assert.equal(prompts.length, 100);
    assert.equal(new Set(prompts.map(p => p[1])).size, 100);
    const checks = key => JSON.stringify(docs[key]).match(/\[ \]/g).length;
    assert.equal(checks('learning-map/30-day-plan.md'), 30);
    assert.equal(checks('backtesting/checklist.md'), 25);
    assert.equal(docs['glossary.md'].content.filter(x => x[0] === 'ul').reduce((s, l) => s + l.length - 1, 0), 91);
    function visit(x) {
      if (typeof x === 'string') return;
      if (x[0] === 'page') assert(Object.hasOwn(docs, x[1]) || ['strategies','prompts'].includes(x[1]), x[1]);
      if (x[0] === 'external') assert.equal(new URL(x[1]).protocol, 'https:');
      if (x[0] === 'draft') assert(x[1].length);
      x.slice(1).forEach(visit);
    }
    for (const d of Object.values(docs)) d.content.forEach(visit);
  }
});

test('every model produces deterministic finite returns, with costs charged only on traded weight', () => {
  for (const [id, [defaults]] of Object.entries(models)) {
    const syms = symbolsFor(id, defaults);
    const series = practice(syms.length, id === 'crypto_trend');
    const base = simulate(id, series, {bps: 0, years: 5});
    const paid = simulate(id, series, {bps: 12, years: 5});
    assert(paid.turnover > 0, id);
    assert(base.full.total > paid.full.total, id);
    assert.equal(paid.cut, Math.floor(paid.rows.length * .7));
    assert.equal(paid.test.curve.length, paid.rows.length - paid.cut);
    assert(paid.test.dd <= 0 && paid.test.dd >= -1);
    paid.rows.forEach((x, i) => {
      assert.equal(x.gross, base.rows[i].gross, id);
      assert.equal(x.net, x.gross - x.turn * 12 / 10000, id);
      assert(Number.isFinite(x.net) && Number.isFinite(x.bench), id);
    });
    const heldout = paid.rows.slice(paid.cut).reduce((v, x) => v * (1 + x.net), 1);
    assert.equal(paid.test.total, heldout - 1);
    // Alter future prices without changing the session calendar.
    const at = paid.rows[paid.cut].day;
    for (const s of series) s.c = s.c.map((x, i) => s.day[i] >= at ? x * 1.01 : x);
    const changed = simulate(id, series, {bps: 12, years: 5});
    assert.deepEqual(changed.rows.slice(0, paid.cut), paid.rows.slice(0, paid.cut), id);
  }
});

test('lagged fills pay entry cost at the next close and earn their first return after it', () => {
  const [s] = practice(1, false);
  s.c = s.c.map((_, i) => 100 + i);
  const run = simulate('gtaa_trend_filter', [s], {bps: 5});
  const [fill, earned] = run.rows;
  const i = s.day.indexOf(fill.day);
  assert.notEqual(fill.day.slice(0, 7), s.day[i - 1].slice(0, 7));
  assert.equal(fill.turn, 1);
  assert.equal(fill.gross, 0);
  assert.equal(fill.net, -.0005);
  assert.equal(earned.gross, s.c[i + 1] / s.c[i] - 1);
  assert.equal(earned.cost, 0);
});

test('overnight and intraday pay two fills independently and compound to the benchmark before costs', () => {
  const s = practice(1, false), r = simulate('overnight_vs_intraday', s);
  for (const x of r.rows) {
    assert.equal(x.turn, 2);
    assert.equal(x.cost, .002);
    assert(Math.abs((1 + x.gross) * (1 + x.intraday + x.cost) - (1 + x.bench)) < 1e-12);
  }
});

test('aligned history uses the intersection, rejects invalid bars and handles flat series', () => {
  const [a,b] = practice(2, false);
  const gap = a.day[800];
  b.day.splice(800, 1); b.c.splice(800, 1);
  assert(!simulate('risk_parity', [a,b]).rows.some(x => x.day === gap));
  assert.throws(() => simulate('pairs_trading', [a]));
  assert.throws(() => simulate('time_series_momentum', [a], {bps: NaN}));
  assert.throws(() => simulate('time_series_momentum', [a], {bps: -2}));
  assert.throws(() => simulate('time_series_momentum', [{day: [], c: []}]), /360/);
  assert.throws(() => symbolsFor('pairs_trading', 'spy SPY'));
  assert.throws(() => symbolsFor('pairs_trading', 'SPY =1+1'));
  b.c[4] = 0;
  assert.throws(() => simulate('pairs_trading', [a,b]), /Invalid/);
  a.c.fill(10);
  const flat = simulate('volatility_targeting', [a]);
  assert.equal(flat.full.sharpe, null);
  assert.equal(flat.turnover, 0);
  assert.equal(flat.full.total, 0);
});

test('published cache identities include both library modules and their stylesheet', () => {
  const {ASSETS, SCOPED_ASSET_VERSIONS:release, rewriteReferences}=require('./build-release-assets.cjs');
  for (const file of ['js/terminal/quant-library.js','js/terminal/quant-library-engine.js','css/terminal-quant-library.css']) {
    const asset = 'assets/' + file;
    const importer = file.includes('engine') ? 'quant-library' : 'quantlab-strategy';
    const sourcePath = 'assets/js/terminal/' + importer + '.js';
    const source = fs.readFileSync(path.join(__dirname, '..', sourcePath), 'utf8');
    const managed = new Set(ASSETS);
    assert(release[asset] && managed.has(asset), 'Release manifest includes ' + asset);
    const packaged = rewriteReferences(source, sourcePath, managed);
    assert(packaged.includes(path.basename(file) + '?v=' + release[asset]), 'Packaged reference uses the pin for ' + asset);
    assert.equal(rewriteReferences(packaged, sourcePath, managed), packaged, 'Packaging is idempotent');
  }
});

test('growth chart shows the same saved holdout rows, rebased before the first holdout return', async () => {
  const {backtestChartView}=await import('../assets/js/terminal/quant-library.js');
  for(const id of ['time_series_momentum','overnight_vs_intraday','crypto_trend']){
    const syms=symbolsFor(id,models[id][0]);
    const result=simulate(id,practice(syms.length,id==='crypto_trend'),{bps:12,holdout:40,ann:id==='crypto_trend'?365:252});
    const full=backtestChartView(result,false), holdout=backtestChartView(result,true), rows=result.rows;
    assert.equal(full.dates.length,rows.length);
    assert.deepEqual(full.strategy,result.full.curve);
    assert.equal(full.shade[0].from,result.cut);
    assert.deepEqual(holdout.dates,rows.slice(result.cut).map(row=>row.day));
    assert.equal(holdout.strategy[0],1+rows[result.cut].net);
    assert.equal(holdout.benchmark[0],1+rows[result.cut].bench);
    assert.deepEqual(holdout.shade,[]);
    assert.equal(holdout.strategy.at(-1)-1,result.test.total);
    assert.equal(holdout.benchmark.at(-1)-1,result.benchTest.total);
    assert.deepEqual(backtestChartView(result,false),full);
  }
});

test('compact run CSV preserves exact sample boundaries and metrics without recalculating', async () => {
  const {backtestSummaryCsv} = await import('../assets/js/terminal/quant-library.js');
  const id = 'overnight_vs_intraday', syms = ['SPY'], opts = {bps: 8.25, years: 3, holdout: 40};
  const result = simulate(id, practice(1, false), opts);
  const csv = backtestSummaryCsv(result, {id, syms, opts, benchmark: 'SPY'});
  const [header, ...lines] = csv.split('\r\n');
  const fields = header.split(',');
  const rows = lines.map(line => Object.fromEntries(line.split(',').map((cell, i) =>
    [fields[i], cell.startsWith('"') ? cell.slice(1, -1) : cell])));
  assert.equal(rows.length, 8);
  const [before, test, intraday, benchmark] = ['Before holdout', 'Holdout', 'Intraday holdout', 'Benchmark holdout']
    .map(sample => rows.find(row => row.sample === sample));
  assert.equal(before.last_date, result.rows[result.cut - 1].day);
  assert.equal(test.first_date, result.rows[result.cut].day);
  assert.equal(test.last_date, result.rows.at(-1).day);
  assert.equal(+test.observations, result.rows.length - result.cut);
  assert.equal(+test.cagr_fraction, result.test.cagr);
  assert.equal(+intraday.total_return_fraction, result.intradayTest.total);
  assert.equal(+benchmark.max_drawdown_fraction, result.benchTest.dd);
  assert.equal(+benchmark.cost_bps_per_side, opts.bps);
  assert.equal(+benchmark.history_years_requested, opts.years);
  assert.equal(benchmark.benchmark_no_fees, 'SPY');
  assert.equal(benchmark.source, 'Yahoo Finance daily history');
});

test('compact run CSV keeps unavailable ratios blank and true zero numeric', async () => {
  const {backtestSummaryCsv} = await import('../assets/js/terminal/quant-library.js');
  const metric = { total: 0, cagr: 0, vol: 0, sharpe: null, t: NaN, dd: 0, hit: 0 };
  const rows = [{day:'2026-01-02'}, {day:'2026-01-05'}];
  const result = { rows, cut: 1, ann: 252, full: metric, gross: metric, train: metric, test: metric, bench: metric, benchTest: metric };
  const csv = backtestSummaryCsv(result, {id:'demo',syms:['=SYNTHETIC'],opts:{bps:0,years:0,holdout:30},benchmark:'TEST "NAME"'});
  assert.equal(csv.split('\r\n').length, 7);
  // Formula-shaped strings cannot be interpreted as formulas by a sheet.
  assert.match(csv, /"'=SYNTHETIC"/);
  assert.match(csv, /"TEST ""NAME"""/);
  assert.match(csv, /,"All available",0,30,252,/);
  assert.match(csv, /,0,0,0,,,0,0$/);
});

test('cost review matches an actual rerun for the same fixed trades, full and holdout', async () => {
  const {backtestCostReview} = await import('../assets/js/terminal/quant-library.js');
  for (const [id, [defaults]] of Object.entries(models)) {
    const syms = symbolsFor(id, defaults);
    const series = practice(syms.length, id === 'crypto_trend');
    const opts = {years:5, holdout:40, ann:id === 'crypto_trend' ? 365 : 252};
    const run = simulate(id, series, {...opts, bps:12});
    for (const bps of [0, 12, 37.5, 500]) {
      let expected;
      try { expected = simulate(id, series, {...opts, bps}); }
      catch (error) {
        assert.match(error.message, /exhausted capital/);
        // The comparison represents only the primary series, not the secondary intraday leg.
        if (id !== 'overnight_vs_intraday') assert.deepEqual(backtestCostReview(run,bps), {unavailable:true});
        continue;
      }
      assert.deepEqual(backtestCostReview(run,bps), {full:expected.full.total, holdout:expected.test.total}, id);
    }
    assert.deepEqual(backtestCostReview(run,12), {full:run.full.total, holdout:run.test.total});
  }
  for (const value of [-1, 501, NaN, Infinity]) assert.equal(backtestCostReview({},value),null);
  assert.deepEqual(backtestCostReview({rows:[{gross:-.98,turn:1}],cut:0},500),{unavailable:true});
});

test('drawdown chart tracks independent peaks and resets to one before the holdout', async () => {
  const {backtestDrawdownCurve,backtestChartView} = await import('../assets/js/terminal/quant-library.js');
  assert.deepEqual(backtestDrawdownCurve([.75,1.25,.625,1.25,2,1.5]),[-.25,0,-.5,0,0,-.25]);
  assert.deepEqual(backtestDrawdownCurve([1,1,1]),[0,0,0]);
  const id='time_series_momentum', syms=symbolsFor(id,models[id][0]);
  const run=simulate(id,practice(syms.length,false),{years:5,holdout:40,bps:10});
  for (const held of [false,true]) {
    const {strategy,benchmark,dates}=backtestChartView(run,held);
    const strat=backtestDrawdownCurve(strategy), bench=backtestDrawdownCurve(benchmark);
    assert.equal(strat.length, dates.length);
    assert.equal(bench.length, dates.length);
    assert.equal(Math.min(...strat),(held?run.test:run.full).dd);
    assert.equal(Math.min(...bench),(held?run.benchTest:run.bench).dd);
    assert.equal(strat[0],Math.min(0,strategy[0]-1));
    assert.ok([...strat,...bench].every(x=>x<=0&&x>=-1));
  }
});

test('Terminal drawdown episode reports the first deepest session and recovery in range', async () => {
  const {backtestDrawdownCurve, backtestDrawdownEpisode,backtestChartView} = await import('../assets/js/terminal/quant-library.js');
  const dates = ['2026-01-02','2026-01-05','2026-01-06','2026-01-07','2026-01-08'];
  const episode = curve => backtestDrawdownEpisode(dates, backtestDrawdownCurve(curve));
  assert.deepEqual(episode([1.25,.625,.625,1.25,1]), {depth:-.5,trough:dates[1],recovery:dates[3]});
  assert.deepEqual(episode([.5,.75,1,.95,1]), {depth:-.5,trough:dates[0],recovery:dates[2]});
  assert.deepEqual(episode([1,1,1,1,1]), {depth:0});
  assert.deepEqual(episode([1,1,.75,.75,.875]), {depth:-.25,trough:dates[2],recovery:null});
  assert.equal(backtestDrawdownEpisode([], []), null);
  assert.equal(backtestDrawdownEpisode(dates, [NaN]), null);
  assert.equal(backtestDrawdownEpisode(dates, [0,0,0,-.5,NaN]), null);
  assert.equal(backtestDrawdownEpisode(dates, [0,0,0,.1,0]), null);
  const result = {rows:dates.map(day=>({day})), cut:2,
    full:{curve:[2,1,1.25,1.5,1.75]}, bench:{curve:[1,2,2,2,2]},
    test:{curve:[1.25,1.5,1.75]}, benchTest:{curve:[1,.75,1]}};
  const view = backtestChartView(result, true);
  assert.deepEqual(backtestDrawdownEpisode(view.dates, backtestDrawdownCurve(view.strategy)), {depth:0});
  assert.deepEqual(backtestDrawdownEpisode(view.dates, backtestDrawdownCurve(view.benchmark)),
    {depth:-.25,trough:dates[3],recovery:dates[4]});
});

test('101 Quant set adds only new strategies, with working links, sources and license', () => {
  const {docs, overlap} = read('quant101'), core = read('en').docs;
  const entries = Object.entries(docs);
  assert.equal(entries.length, 75);
  assert.equal(Object.keys(overlap).length, 26);
  // Every upstream strategy is either imported or mapped to what the Terminal already had.
  assert.deepEqual([...entries.map(([, d]) => d.number), ...Object.keys(overlap).map(Number)].sort((a, b) => a - b),
    Array.from({length: 101}, (_, i) => i + 1));
  for (const target of Object.values(overlap)) assert(Object.hasOwn(core, target) || ['BTEST', 'OPTIM', 'PAIRS'].includes(target), target);
  const titles = new Set(Object.values(core).map(d => d.title.toLowerCase()));
  for (const [key, d] of entries) {
    assert(!Object.hasOwn(core, key) && !titles.has(d.title.toLowerCase()), key);
    assert.equal(d.set, 'quant101');
    assert(d.idea && d.markets && d.origin && !d.model, key);
    assert.match(d.source, /^https:\/\/github\.com\/ruuOnChain\/101-Quant-Strategies\/blob\/[0-9a-f]{40}\/src\//);
    assert.deepEqual(d.content.filter(x => x[0] === 'h2').map(x => x[1]), ['Why might it work?', 'The rules', 'Setup',
      'How it fails (read this twice)', "Author's test results", 'Research source', 'Related strategies', 'Run it in Python', 'Strategy code']);
    assert.match(JSON.stringify(d.content), /not independently verified by FYNX/);
    // Search skips the last two blocks, which must stay the code.
    assert.equal(d.content.at(-1)[0], 'pre');
    (function visit(x) {
      if (typeof x === 'string') { assert.doesNotMatch(x, /undefined|\bNone\b(?! of)/); return; }
      if (x[0] === 'page') assert(Object.hasOwn(core, x[1]), x[1]);
      x.slice(1).forEach(visit);
    })(d.content.slice(0, -1));
  }
  assert.equal(new Set(entries.map(([, d]) => d.title)).size, 75);
  assert.match(fs.readFileSync(path.join(__dirname, '../assets/data/terminal-quant/LICENSE-quant101.txt'), 'utf8'), /MIT License[\s\S]*RuuOnChain/);
  const guides = Object.values(core).filter(d => d.idea).length + entries.length;
  assert(fs.readFileSync(path.join(__dirname, '../assets/js/terminal/quantlab-strategy.js'), 'utf8').includes(guides + ' strategy guides'));
});
