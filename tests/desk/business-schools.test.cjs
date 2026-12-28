'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), {JSDOM} = require('jsdom');
const C = require('../../assets/js/desk/business-schools-core.js');
const data = require('../../assets/data/business-schools.json');
const body = require('../../content/business-schools.cjs');

test('Scorecard snapshot covers operating US main schools once per OPE ID and credential', () => {
  assert.equal(data.cip, '5202');
  assert.deepEqual(data.fields.slice(6), ['DEBT_ALL_STGP_EVAL_MDN', 'DEBT_ALL_STGP_EVAL_N',
    ...[1, 4, 5, 7].flatMap(y => [`EARN_MDN_${y}YR`, `EARN_COUNT_WNE_${y}YR`])]);
  assert.ok(data.sources.every(url => url.startsWith('https://ed-public-download.scorecard.network/downloads/')));
  for (const [degree, n, medians] of [['masters', 1110, 778], ['bachelors', 1448, 1083]]) {
    const rows = C.read(data, degree, 4);
    assert.equal(rows.length, n);
    assert.equal(new Set(rows.map(r => r.ope)).size, n);
    assert.equal(new Set(rows.map(r => r.id)).size, n);
    assert.equal(new Set(rows.map(r => r.state)).size, 51);
    assert.equal(C.filter(rows, {minimum: 1}).length, medians);
  }
  assert.throws(() => C.read(data, 'masters', 3));
  assert.throws(() => C.read({...data, cip: '0101'}, 'masters', 4));
});

test('direct source checks separate credential, year, borrower count and working graduate count', () => {
  // Most-Recent-Cohorts-Field-of-Study_10152026.zip, CIP 5202, UNITID 134130.
  for (const [year, earn, count] of [[1, 105942, 947], [4, 137404, 799], [5, 140439, 856], [7, 156174, 742]]) {
    const record = C.read(data, 'masters', year).find(r => r.id === '134130');
    assert.deepEqual([record.earn, record.count, record.debt, record.borrowers], [earn, count, 35062, 598]);
  }
  const record = C.read(data, 'bachelors', 4).find(r => r.id === '134130');
  assert.deepEqual([record.earn, record.count, record.debt, record.borrowers], [82615, 422, 11341, 261]);
});

test('privacy suppressions and unavailable values stay nonnumeric in searches, thresholds and sorting', () => {
  const all = C.read(data, 'masters', 4);
  const withheld = all.find(r => r.id === '110635');
  assert.equal(withheld.earn, 'PS');
  assert.equal(withheld.debt, 'PS');
  assert.equal(C.filter(all, {query: 'university florida gainesville', state: 'FL', type: '1', minimum: '100'})[0].id, '134130');
  assert.equal(C.filter(all, {query: '001535'})[0].id, '134130');
  assert.deepEqual(C.filter(all, {query: '110635', minimum: 1}), []);
  const testRows = [withheld, {...all[0], earn: null, debt: null}, all[0], all[2]];
  for (const sort of ['earn', 'debt']) {
    const ordered = C.filter(testRows, {sort});
    assert.ok(Number.isFinite(ordered[0][sort]));
    assert.ok(!Number.isFinite(ordered.at(-1)[sort]));
  }
});

test('offer calculations require tuition, validate dollars, retain cents and cap aid at direct cost', () => {
  assert.equal(C.offer(['', '100']), null);
  assert.deepEqual(C.offer(['25,000.15', '2500', '20.01', '10000.99']),
    {values: [25000.15, 2500, 20.01, 10000.99], cash: 22520.16, total: 32521.15});
  assert.equal(C.offer(['0', '50', '', '200']).total, 200);
  assert.equal(C.offer(['4200']).cash, 4200);
  for (const amount of ['-300', '3,20', '1e3', '3.502', '=SUM(A1)', '1000000001']) assert.ok(C.offer([amount]).error);
});

async function mount(t, offline = false) {
  const dom = new JSDOM('<main class="md">' + body + '</main>', {runScripts: 'outside-only', url: 'https://fynxnews.com/learn/business-schools'});
  const w = dom.window;
  t.after(() => w.close());
  const load = file => w.eval(fs.readFileSync(path.join(__dirname, '../../assets/js/desk/' + file + '.js'), 'utf8'));
  ['common', 'business-schools-core'].forEach(load);
  const calls = [], files = [];
  w.FynxDesk.getJSON = async url => { calls.push(url); if (offline) throw Error('offline'); return data; };
  w.FynxDesk.download = (name, csv) => files.push({name, csv});
  const q = s => w.document.querySelector(s);
  const input = (s, v) => {
    const el = q(s);
    el.value = v;
    el.dispatchEvent(new w.Event(el.tagName === 'SELECT' ? 'change' : 'input', {bubbles: true}));
  };
  load('business-schools');
  await new Promise(resolve => setImmediate(resolve));
  return {q, input, files, calls, reconnect: () => { offline = false; }};
}

test('compare up to three across searches, preserve offers under year changes, isolate degree levels and verify CSV', async t => {
  const {q, input, calls, files} = await mount(t);
  assert.match(q('#bs-count').textContent, /1,110 records/);
  for (const id of ['134130', '104151', '110635']) {
    input('#bs-search', id);
    q(`[data-choice="${id}"]`).click();
  }
  assert.match(q('#bs-output').textContent, /Withheld/);
  q('#bs-reset').click();
  assert.ok(q('[data-choice]').disabled);
  q('#bs-view').click();
  assert.equal(q('.bs-cards').children.length, 3);
  assert.match(q('.bs-cards').textContent, /137,404/);
  assert.equal(q('.bs-cards a').href, 'https://collegescorecard.ed.gov/school/?134130');
  input('.bs-cards input', '44000');
  input('.bs-cards input[aria-label^="Grants"]', '1425');
  input('#bs-year', '1');
  assert.match(q('.bs-cards').textContent, /105,942/);
  assert.match(q('.bs-estimate').textContent, /42,575.00/);
  assert.match(q('#bs-cohort').textContent, /2020–21 and 2021–22/);
  q('#bs-save').click();
  assert.match(files[0].name, /masters-1yr-offers/);
  assert.match(files[0].csv, /105942,947,35062,598,44000,1425,0,0,42575,42575/);
  assert.match(files[0].csv, /Withheld/);
  q('[data-bs-degree="bachelors"]').click();
  assert.ok(q('#bs-view').disabled);
  assert.equal(q('.bs-cards'), null);
  q('#bs-reset').click();
  assert.match(q('#bs-count').textContent, /1,448 records/);
  input('#bs-state', 'FL');
  input('#bs-min', '100');
  input('#bs-search', '134130');
  q('#bs-save').click();
  assert.match(files[1].csv, /82615,422,11341,261/);
  assert.doesNotMatch(files[1].csv, /42575|User input/);
  assert.equal(calls.length, 1);
  assert.match(calls[0], /^\/assets\/data\/business-schools.json/);
});

test('empty input results and failed snapshots have a recovery path', async t => {
  const {q, reconnect, input} = await mount(t, true);
  assert.match(q('#bs-output').textContent, /unavailable/);
  reconnect(); q('#bs-output button').click();
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(q('#bs-output table'));
  input('#bs-search', 'zzzzztestmissing');
  assert.match(q('#bs-output').textContent, /No matching schools/);
  assert.ok(q('#bs-save').disabled);
  q('#bs-output button').click();
  assert.ok(q('#bs-output table'));
});
