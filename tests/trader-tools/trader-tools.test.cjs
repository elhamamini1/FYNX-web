'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), {JSDOM} = require('jsdom');
const root = path.join(__dirname, '../..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const G = require('../../assets/js/desk/rule-guard-core.js'), E = require('../../assets/js/desk/event-lab-core.js'), C = require('../../assets/js/desk/trade-coach-core.js'), M = require('../../assets/js/market-memory-core.js');
const {pages, programs} = require('../../content/trader-tools.cjs'), url = p => '/' + p.file.replace('.html', '');
const base = {size: 100000, dayStart: 99400, equity: 97900, dailyPct: 5, maxPct: 10, trailing: false, peak: 100000, targetPct: 10, riskPct: 0.5, stop: 20, perUnit: 10, reservePct: 50, reward: 2};
test('Rule Guard: floors, room, size and losses', () => {
  const r = G.evaluate(base); assert.deepEqual([r.dayFloor, r.maxFloor, r.roomDay, r.roomMax, r.room, r.binding], [94400, 90000, 3500, 7900, 3500, 'day']);
  assert.deepEqual([r.lots, r.losses, r.status, r.afterLoss, r.toTarget > 12099 && r.toTarget < 12101, r.wins], [2.5, 6, 'ok', 3000, true, 13]);
  // The seventh loss would land exactly on the limit, which counts as reached.
  assert.equal(r.room - 7 * r.risk, 0);
});
test('Rule Guard: trailing limit, reserve, reached and invalid input', () => {
  const t = G.evaluate({...base, trailing: true, peak: 106000}); assert.equal(t.maxFloor, 96000); assert.equal(t.binding, 'max'); assert.equal(t.room, 1900);
  const low = G.evaluate({...base, equity: 95000}); assert.equal(low.capped, true); assert.equal(low.allowed, 300); assert.equal(low.lots, 1.5); assert.equal(low.losses, 1); assert.equal(low.status, 'careful');
  assert.equal(G.evaluate({...base, equity: 94800}).status, 'stop'); const out = G.evaluate({...base, equity: 94400}); assert.equal(out.status, 'reached'); assert.equal(out.lots, 0); assert.equal(out.losses, 0);
  assert.deepEqual(G.evaluate({...base, equity: NaN}).invalid, ['equity']); assert.deepEqual(G.evaluate({...base, trailing: true, peak: 90000}).invalid, ['peak']);
});
test('Rule Guard: programs repeat the verified prop firm file', () => {
  const rows = JSON.parse(read('content/prop-firms-index.json')).programs, list = Object.values(programs); assert.equal(list.length, rows.length);
  for (const [i, p] of list.entries()) { assert.match(rows[i].daily, new RegExp('^' + p.daily + '%')); assert.match(rows[i].maximum, new RegExp('^' + p.maximum + '%')); assert.equal(p.targets.length, 2); assert.equal(p.source, rows[i].source); assert.equal(p.checked, rows[i].checked); }
  const cfg = JSON.parse(read('config/prop-firms/ftmo-2-step.json')); assert.equal(cfg.dailyLoss.baseline, 'day-start-balance'); assert.equal(cfg.dailyLoss.amountBasis, 'initial-capital'); assert.equal(cfg.dailyLoss.fraction * 100, list[0].daily);
});
test('Event Lab: uses the close before the event and the high and low of the event day', () => {
  const bars = Array.from({length: 80}, (_, i) => ({time: new Date(Date.UTC(2025, 0, 1 + i)).toISOString(), open: 100, high: 101, low: 99, close: 100})); bars[70] = {...bars[70], high: 103, low: 98, close: 102};
  const date = bars[70].time.slice(0, 10), r = E.analyze(bars, [{date}]); assert.equal(r.event.n, 1); assert.ok(Math.abs(r.event.mean - 2) < 1e-9); assert.ok(Math.abs(r.days[0].up - 3) < 1e-9 && Math.abs(r.days[0].down + 2) < 1e-9);
  assert.deepEqual(E.stopTest(r.days, 2.5, 'buy'), {hit: 0, n: 1, share: 0}); assert.equal(E.stopTest(r.days, 2.5, 'sell').hit, 1); assert.equal(E.stopTest(r.days, 0, 'buy'), null);
  assert.equal(r.event.n, M.study(bars, [{date}], {horizons: ['1d']}).horizons[0].event.n);
});
test('Trade Coach: timing habits use only results known when the trade opened', () => {
  const t = (d, h, m, pl, x = {}) => ({symbol: 'EURUSD', date: `2026-09-${String(d).padStart(2, '0')}`, openTime: new Date(Date.UTC(2026, 8, d, h, 0)).toISOString(), closeTime: new Date(Date.UTC(2026, 8, d, h, m)).toISOString(), pl, volume: 1, sl: '1', ...x});
  const rows = []; for (let d = 1; d <= 6; d++) rows.push(t(d, 8, 10, -2), t(d, 9, 10, -2), t(d, 10, 10, -50), t(d, 14, 30, 40));
  const r = C.analyze(rows), hit = r.leaks.find(l => l.id === 'after2'); assert.equal(hit.n, 12, 'third and fourth trades follow two losses'); assert.equal(hit.net, -60); assert.equal(r.leaks.some(l => l.id === 'quick'), false);
  const overlap = C.analyze([t(1, 8, 59, -10), t(1, 8, 59, -10), ...Array.from({length: 10}, (_, i) => ({...t(1, 8, 50, -5), openTime: new Date(Date.UTC(2026, 8, 1, 8, 1)).toISOString()}))]); assert.equal(overlap.leaks.some(l => l.id === 'after2'), false);
  const c = C.curves(r.trades, hit.test).at(-1); assert.equal(c.actual, r.all.net); assert.equal(c.without, r.all.net + hit.cost);
  assert.equal(C.analyze([{pl: 'x'}, {pl: null, date: '2026-01-01'}]).trades.length, 0);
});
test('Trade Coach: the sample is fixed and every listed group really lost money', () => {
  assert.deepEqual(C.sample(), C.sample()); const r = C.analyze(C.sample()); assert.equal(r.trades.length, 90); assert.equal(r.leaks[0].id, 'after2'); for (const l of r.leaks) assert.ok(l.n >= C.MIN && l.net < 0 && l.avg < l.rest.avg);
});
test('the pages are complete, registered and in the menu row after Macro Desk', () => {
  const index = JSON.parse(read('assets/resource-index.json')), design = JSON.parse(read('scripts/design-inventory.json')), routes = JSON.parse(read('assets/config/url-routes.json')), sitemap = read('sitemap.xml');
  for (const p of pages) {
    const doc = new JSDOM(read(p.file)).window.document, u = url(p); assert.equal(doc.querySelectorAll('h1').length, 1); assert.equal(doc.querySelector('link[rel=canonical]').href, 'https://www.fynxfinanceworld.com' + u);
    const ids = [...doc.querySelectorAll('[id]')].map(n => n.id); assert.equal(new Set(ids).size, ids.length); for (const n of doc.querySelectorAll('main input, main select')) assert.ok(n.closest('label'), n.name || n.id);
    for (const s of doc.querySelectorAll('script[src^="/assets/js/"]')) assert.ok(fs.existsSync(path.join(root, s.getAttribute('src').split('?')[0])), s.src);
    assert.equal(index.filter(e => e.url === u).length, 1); assert.equal(design.filter(d => d.page === p.file).length, 1); assert.equal(routes['/' + p.file], u); assert.ok(sitemap.includes(`<loc>https://www.fynxfinanceworld.com${u}</loc>`));
    assert.equal(doc.querySelector('.terminal-navigation [aria-current]').getAttribute('href'), u); assert.match(doc.body.textContent, /Educational information, not investment advice\./);
  }
  for (const f of ['index.html', 'macro-desk.html', 'edge-radar/index.html', ...pages.map(p => p.file)]) {
    const links = [...new JSDOM(read(f)).window.document.querySelectorAll('.terminal-navigation a')].map(a => a.getAttribute('href')), at = links.indexOf('/macro-desk'); assert.deepEqual(links.slice(at + 1, at + 4), ['/event-lab', '/rule-guard', '/trade-coach'], f);
  }
});
test('Rule Guard never puts account numbers in the address', () => assert.doesNotMatch(read('assets/js/desk/rule-guard.js'), /pushState|replaceState|location\.(search|hash|href)\s*=/));
