/* FACTORLOOP: rank IC maths and the research loop on synthetic stocks with a planted momentum effect. */
const fs = require('fs'), path = require('path');
global.window = {FynxTerminalPlugins: []}; global.document = {head: {append() {}}};
const stubEl = () => ({style: {}, append() {}});
const M = require('../assets/js/terminal/mllab-core.js'), r0 = M.rng(31);
const T = {el: stubEl, btn: stubEl, svg: stubEl, $: () => null, panel: stubEl, setText() {}, store: {get: () => null, set() {}}, empty() {}, finite: v => typeof v === 'number' && Number.isFinite(v), report() {},
  PANELS: {}, PANEL_DESC: {}, LINK_LABEL: {}, RENDER: {}, EXTRA_GROUPS: [['AI lab', []]], PAGE_NAMES: [], TABBED: new Set(), DESK_ORDER: ['all'], DESK_DEFS: {all: {}}, premium() {}};
const pages = {}; const PG = {add: (n, l, r) => { pages[n] = r; }, setHead() {}, rerender() {}};
for (const f of ['quantlab.js', 'quantlab-research.js', 'factorloop.js']) eval(fs.readFileSync(path.join(__dirname, '..', 'assets/js/terminal', f), 'utf8'));
for (const f of window.FynxTerminalPlugins) f(T, PG);
let fail = 0; const ok = (c, m) => { if (!c || process.env.VERBOSE) console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const F = T.FactorLoop;
const sortHeaderCases = [
  ['newest',0,'descending'], ['rank-ic',3,'ascending'], ['spread',4,'ascending'],
  ['stocks-most',2,'descending'], ['stocks-fewest',2,'ascending'], ['unknown',0,'descending']
];
ok(sortHeaderCases.every(([mode,col,direction])=>JSON.stringify(F.evidenceSortHeader?.(mode))===JSON.stringify([col,direction])),
  'evidence sort state identifies the active column and direction for assistive technology');
const breadthSample=[
 {through:'2025-03-01',ic:0.2,spread:0.04,n:20},
 {through:'2025-04-01',ic:0.1,spread:0.03,n:25},
 {through:'2025-05-01',ic:-0.2,spread:0.02,n:31},
 {through:'2026-01-01',ic:0.1,spread:0.03,n:35},
 {through:'2025-06-01',ic:0.1,spread:0.03,n:'35'}
];
ok(JSON.stringify(F.stockCountThresholds?.(breadthSample)) === '[25,31,35]', 'threshold options use observed whole counts except the minimum');
ok(JSON.stringify(F.stockCountThresholds?.([{n:20},{n:20},{n:-1},{n:25.5}])) === '[]', 'one usable stock count does not create a redundant filter');
ok(JSON.stringify(F.shownValidationWindows(breadthSample,'positive','positive','2025',25).map(w=>w.n)) === '[25]', 'inclusive minimum stock count intersects with the date and sign filters');
ok(F.shownValidationWindows(breadthSample,'all','all','all',36).length === 0 && F.shownValidationWindows(breadthSample,'all','all','all').length === 5, 'no matches is distinct from the default unfiltered evidence');

const visibleRows = F.shownValidationWindows(breadthSample,'all','positive','2025',25);
const typical = F.shownValidationMedians?.(visibleRows);
ok(typical?.count === 2 && Math.abs(typical.ic + 0.05) < 1e-12 && Math.abs(typical.spread - 0.025) < 1e-12,
  'displayed year, direction and count filters select the median cohort');
const invalidMedianRows = [{ic:0,spread:0},{ic:0.8,spread:NaN},{ic:2,spread:0.1},{ic:null,spread:0.1},{ic:-0.4,spread:1e308}];
ok(JSON.stringify(F.shownValidationMedians?.(invalidMedianRows)) === '{"count":1,"ic":0,"spread":0}',
  'both medians use the same paired windows, zero is valid, invalid metrics excluded');
ok(JSON.stringify(F.shownValidationMedians?.([])) === '{"count":0,"ic":null,"spread":null}',
  'empty matches do not show fake zero medians');
const sortSample = [
  {id:'new',ic:0.4,spread:0.03},
  {id:'tied-new',ic:-0.3,spread:-0.02},
  {id:'tied-old',ic:-0.3,spread:0},
  {id:'bad',ic:-8,spread:null},
  {id:'worst-spread',ic:0,spread:-0.2},
  {id:'overflow',ic:null,spread:-1e308}
];
const orderIds=mode=>F.orderValidationWindows?.(Object.freeze(sortSample),mode).map(w=>w.id).join(',');
ok(orderIds('rank-ic')==='tied-new,tied-old,worst-spread,new,bad,overflow','lowest usable IC first with newest ties and missing last');
ok(orderIds('spread')==='worst-spread,tied-new,tied-old,new,bad,overflow','lowest usable spread first with zero valid and unusable values last');
ok(orderIds('newest')==='new,tied-new,tied-old,bad,worst-spread,overflow' &&
   orderIds('unknown')===orderIds('newest'),'default and unknown order preserve newest-first rows without mutation');
ok(F.orderValidationWindows?.([],'spread').length===0,'empty filtered windows stay empty');
const bySize=Object.freeze([{id:'new-25',n:25},{id:'new-40',n:40},{id:'invalid',n:19},
  {id:'old-40',n:40},{id:'old-20',n:20},{id:'bad-type',n:'50'},{id:'missing'}]);
const sizeOrder=mode=>F.orderValidationWindows(bySize,mode).map(w=>w.id).join(',');
ok(sizeOrder('stocks-most')==='new-40,old-40,new-25,old-20,invalid,bad-type,missing',
  'largest sample sort preserves newest ties and puts unusable counts last');
ok(sizeOrder('stocks-fewest')==='old-20,new-25,new-40,old-40,invalid,bad-type,missing',
  'smallest sample sort preserves newest ties and puts unusable counts last');
const sampleMedian = [{ic:-1,spread:0.05},{ic:0.2,spread:-0.03},{ic:0.6,spread:0.02}];
const ordered = JSON.stringify(sampleMedian);
ok(JSON.stringify(F.shownValidationMedians?.(sampleMedian)) === '{"count":3,"ic":0.2,"spread":0.02}' &&
  JSON.stringify(sampleMedian) === ordered, 'odd medians sort independently without mutating table or export order');

ok(pages.factorloop && pages.rdagent && T.RENDER.factorloop && T.PAGE_NAMES.includes('FACTORLOOP'), 'FACTORLOOP page, aliases and panel registered');
ok(Math.abs(F.spearman([1, 2, 3, 4], [10, 20, 30, 40]) - 1) < 1e-12 && Math.abs(F.spearman([1, 2, 3, 4], [4, 3, 2, 1]) + 1) < 1e-12 && JSON.stringify(F.rank([3, 1, 3, 2])) === JSON.stringify([2.5, 0, 2.5, 1]), 'Spearman and tied ranks');
const dayAt = i => new Date(Date.UTC(2025,0,1+i*21)).toISOString().slice(0,10);
const validationSample = Array.from({length:20}, (_,i) => ({from:dayAt(i),through:dayAt(i+1),ic:i<14?-0.2:0.4,spread:i<14?-0.01:0.04}));
const reversed = [...validationSample].reverse(), comparison = F.recentValidationWindows(reversed);
ok(comparison.status === 'ready' && reversed[0] === validationSample[19] && comparison.previous.from === dayAt(8) &&
  comparison.previous.through === dayAt(14) && comparison.recent.from === dayAt(14) && comparison.recent.through === dayAt(20) &&
  comparison.previous.size === 6 && comparison.recent.size === 6 &&
  comparison.previous.positiveIC === 0 && comparison.recent.positiveIC === 6 &&
  comparison.previous.positiveSpread === 0 && comparison.recent.positiveSpread === 6 &&
  Math.abs(comparison.recent.meanIC - 0.4) < 1e-9 && Math.abs(comparison.previous.meanSpread + 0.01) < 1e-9,
  'latest chronological six windows vs the prior six without mutating the input');
const zeroRecency = F.recentValidationWindows(validationSample.map(w => ({...w,ic:0,spread:0})));
ok(zeroRecency.status === 'ready' && zeroRecency.recent.meanIC === 0 && zeroRecency.recent.meanSpread === 0 &&
  zeroRecency.recent.positiveIC === 0 && zeroRecency.recent.positiveSpread === 0, 'zero is usable, not positive or missing');
const invalidRecency = F.recentValidationWindows([...validationSample.slice(0,10), {...validationSample[10],from:'2025-02-30'},
  {...validationSample[11],ic:1.5}, {...validationSample[12],spread:NaN}]);
ok(invalidRecency.status === 'insufficient' && invalidRecency.omitted === 3 && !invalidRecency.recent, 'bad dates and nonfinite metrics are excluded');
ok(F.recentValidationWindows([...validationSample.slice(0,19), {...validationSample[18]}]).status === 'overlapping' &&
  F.recentValidationWindows([...validationSample.slice(0,19), {...validationSample[19],from:dayAt(18)}]).status === 'overlapping',
  'overlapping and duplicate windows are not presented as separate');
// 40 stocks: each has a slow-moving expected return (AR(1)), so past 126-day returns predict the next month
const N = 40, Tn = 1300, prices = [], dates = [];
for (let t = 0; t < Tn; t++) dates.push(new Date(Date.UTC(2021, 0, 1) + t * 86400000).toISOString().slice(0, 10));
for (let i = 0; i < N; i++) { let p = 100, mu = 0; const a = []; for (let t = 0; t < Tn; t++) { mu = 0.995 * mu + 0.00012 * M.gauss(r0); p *= Math.exp(mu + 0.015 * M.gauss(r0)); a.push(p); } prices.push(a); }
const D = F.prepare({symbols: Array.from({length: N}, (_, i) => 'S' + i), prices, dates});
const mom = F.evaluate(D, {parts: [{fam: 'mom', p: [126, 0]}]}, D.days), noise = F.evaluate(D, {parts: [{fam: 'skew', p: [63]}]}, D.days);
ok(mom.ic > 0.1 && mom.t > 3 && Math.abs(noise.ic) < 0.08, `planted momentum IC ${mom.ic.toFixed(3)} (t ${mom.t.toFixed(1)}), unrelated skew IC ${noise.ic.toFixed(3)}`);
const flipped = F.evaluate(D, {parts: [{fam: 'mom', p: [126, 0], s: -1}]}, D.days);
ok(Math.abs(flipped.ic + mom.ic) < 1e-9, 'a reversed part flips the IC exactly');
(async () => {
  const r = await F.loop(D, 7, 5);
  ok(r.tried >= 15 && r.log.every(l => l.say && l.key && l.origin), `loop ran ${r.tried} hypotheses with plain-English descriptions`);
  ok(['mom', 'high', 'steady'].includes(r.best.cand.parts[0].fam) && r.oos.ic > 0.05 && r.oos.t > 2, `loop found a trend factor (${r.best.key}); unseen IC ${r.oos.ic.toFixed(3)}, t ${r.oos.t.toFixed(1)}`);
  ok(r.all.every(a => new Set(a.cand.parts.map(p => p.fam + p.p.join(','))).size === a.cand.parts.length), 'no hypothesis repeats an ingredient');
  ok(r.bonf >= 0 && r.bonf <= 1 && Number.isFinite(r.corr), 'multiple-testing p and research→unseen correlation computed');
  ok(r.evidence.length === r.oos.n && r.evidence.every((w, i) => w.from === dates[D.oosDays[i]] && w.through === dates[D.oosDays[i] + 21] && w.n === N),
    'winner evidence shows the exact later-window close dates and counts');
  ok(Math.abs(r.evidence.reduce((n, w) => n + w.ic, 0) / r.oos.n - r.oos.ic) < 1e-12 &&
    r.evidence.every((w, i) => w.spread === r.oos.lsSeries[i]), 'window ICs and signed log spreads reconcile to summary');
  const csv = F.validationCsv(r).trimEnd().split('\r\n');
  ok(r.seed === 7 && r.rounds === 5 && csv.length === r.evidence.length + 1 &&
    csv[1].startsWith('7,5,') && csv.slice(1).every((row, i) => {
      const w = r.evidence[i];
      return row.endsWith([w.from, w.through, w.n, w.ic, w.spread].join(','));
    }), 'CSV exports every measured window, run identity and exact signed values in date order');
  const safe = F.validationCsv({...r, sign: -1, best: {key: '=typed,"formula"'}, evidence: [{from: '2026-11-01', through: '2026-11-22', n: 40, ic: -0.23, spread: NaN}]}).split('\r\n');
  ok(safe[1] === `7,5,"'=typed,""formula""",reversed,2026-11-01,2026-11-22,40,-0.23,`,
    'CSV protects text formulas, escapes quotes and keeps signed numbers and missing metrics distinct');
  const skip = D.oosDays[0], fixtures = [], sparse = {...D, fwd: {...D.fwd, [skip]: Array(N).fill(NaN)}};
  F.evaluate(sparse, r.best.cand, D.oosDays.slice(0, 2), fixtures);
  ok(fixtures.length === 1 && fixtures[0].from === dates[D.oosDays[1]], 'skipped windows never look like zero-return observations');
  console.log(fail ? `${fail} factor loop check(s) failed` : 'Factor research loop: IC maths, planted factor discovery and out-of-sample checks passed');


const sampleLog = {seed:7,rounds:3,best:{key:'winner'}};
const hypotheses = [
 {round:2,say:'Momentum, "fast"',key:'winner',origin:'seed',is:{ic:-0.0456,t:2.25},oos:{ic:NaN},kept:true},
 {round:1,say:'=bad',key:'other',origin:'mutation',is:{ic:0,t:null},oos:{ic:-0.1},kept:false},
 {round:2,say:'Slow',key:'kept',origin:'mutation',is:{ic:0.07,t:3},oos:{ic:0.008},kept:true}
];
const logCsv = typeof F.researchLogCsv === 'function' ? F.researchLogCsv(sampleLog,hypotheses) : '';
ok(logCsv.startsWith('loop_seed,rounds,round,hypothesis,formula,origin,research_rank_ic,research_t_stat,unseen_rank_ic,selection\r\n'), 'research CSV distinguishes research and unseen scores');
ok(logCsv.includes('7,3,2,"Momentum, ""fast""",winner,seed,-0.0456,2.25,,winner\r\n'), 'research CSV preserves precision and escapes text, leaving unavailable scores blank');
ok(logCsv.includes("7,3,1,'=bad,other,mutation,0,,-0.1,not kept\r\n"), 'research CSV encodes formula-like text as text, retaining real signed numbers');
ok(logCsv.indexOf('winner,seed')<logCsv.indexOf('other,mutation') && logCsv.endsWith('0.07,3,0.008,kept\r\n'), 'research CSV keeps supplied display order and selection roles');

  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
