'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseBls, parseNipa, parseCensus, parseClaims, difference, sahmEstimate, collect } = require('./economy.cjs');
const byId = (list, id) => list.find(row => row.id === id);
const month = i => new Date(Date.UTC(2020, i, 1)).toISOString().slice(0,10);

test('BLS filters annual averages and withheld periods and derives changes across file boundaries', () => {
  const reply = (year, period, value) => ({ status: 'REQUEST_SUCCEEDED', Results: {
    series: ['LNS14000000', 'CES0000000001', 'CUUR0000SA0'].map(seriesID => ({
      seriesID, data: [{ year, period, value }, { year, period: 'M13', value: '999' }]
    }))
  } });
  const rows = parseBls([
    reply('2021','M03','110'), reply('2021','M02','-'), reply('2021','M01','105'),
    reply('2020','M12','102'), reply('2020','M01','100')
  ]);
  assert.deepEqual(byId(rows, 'unemployment').points, [[month(0),100],[month(11),102],[month(12),105],[month(14),110]]);
  assert.deepEqual(byId(rows, 'payrolls').points, [[month(12),3]]);
  assert.deepEqual(byId(rows, 'cpi-yoy').points, [[month(12),5]]);
  assert.deepEqual(difference([[month(0),0],[month(12),3]],true), []);
  assert.throws(() => parseBls([{ status: 'REQUEST_NOT_PROCESSED' }]), /BLS/);
});

test('Sahm-style estimate compares complete rolling windows with the prior twelve, omitting gaps', () => {
  const history = Array.from({ length: 15 }, (_, i) => [month(i), i < 12 ? 4 : 4.5]);
  assert.deepEqual(sahmEstimate(history), { gaps: [[month(14),0.5]], count: 12 });
  assert.deepEqual(sahmEstimate(history.filter((_,i) => i !== 6)), { gaps: [[month(14),0.5]], count: 9 });
  assert.deepEqual(sahmEstimate(history.filter((_,i) => i !== 12)).gaps, []);
  assert.deepEqual(sahmEstimate(history.filter((_,i) => i !== 3 && i !== 9)).gaps, []);
  assert.deepEqual(sahmEstimate(history.map(([d,v]) => [d, 8 - v])).gaps, [[month(14),-0.17]]);
});

test('BEA parses quoted millions, signed growth, price changes and quarter starts', () => {
  const file = [
    '%SeriesCode,Period,Value', 'A191RC,2024Q3,"29,100,111"', 'A191RL,2024Q3,"-1.3"',
    'A191RL,2024Q5,"17"', 'DPCERG,2025M02,"112"', 'DPCERG,2024M02,"100"',
    'DPCERG,2024M03,"..."', 'DPCERC,2024M03,"19,800,000"', 'A072RC,2024M13,"3"'
  ].join('\r\n');
  const q = parseNipa(file, 'Q'), m = parseNipa(file, 'M');
  assert.deepEqual(byId(q, 'gdp').points, [['2024-07-01',29100.111]]);
  assert.deepEqual(byId(q, 'gdp-growth').points, [['2024-07-01',-1.3]]);
  assert.deepEqual(byId(m, 'pce-yoy').points, [['2025-02-01',12]]);
  assert.deepEqual(byId(m, 'spending').points, [['2024-03-01',19800]]);
  assert.deepEqual(byId(m, 'saving-rate').points, []);
});

test('DOL isolates seasonally adjusted values and skips placeholders and non-calendar dates', () => {
  const file = '<week><weekEnded>12/05/2026</weekEnded><InitialClaims><SA>&#160;</SA></InitialClaims></week>' +
    '<week><weekEnded>11/28/2026</weekEnded><InitialClaims><NSA>7</NSA><SA>181,000</SA><SA4WK>1</SA4WK></InitialClaims>' +
    '<ContinuedClaims><SA>1,653,000</SA></ContinuedClaims><IUR><SA>1.1</SA></IUR></week>' +
    '<week><weekEnded>02/30/2026</weekEnded><InitialClaims><SA>99</SA></InitialClaims></week>';
  const rows = parseClaims(file);
  assert.deepEqual(byId(rows,'initial-claims').points, [['2026-11-28',181000]]);
  assert.deepEqual(byId(rows,'continued-claims').points, [['2026-11-28',1653000]]);
});

test('Census joins by release metadata, rejects wrong units and excludes unadjusted, error, and regional rows', () => {
  const csv = [
    'CATEGORIES\ncat_idx,cat_code\n8,44X72\n7,ASTARTS\n9,APERMITS',
    'GEO LEVELS\ngeo_idx,geo_code\n3,US',
    'DATA TYPES\ndt_idx,dt_code,dt_unit\n2,SM,MLN$\n1,TOTAL,K',
    'TIME PERIODS\nper_idx,per_name\n22,Sep-2024',
    'DATA\nper_idx,cat_idx,dt_idx,et_idx,geo_idx,is_adj,val\n22,8,2,0,3,1,713500\n22,8,2,1,3,1,15\n22,8,2,0,4,1,83\n22,8,2,0,3,0,99\n22,7,1,0,3,1,1200\n22,9,1,0,3,1,1300'
  ].join('\n\n');
  assert.deepEqual(byId(parseCensus(csv, 'MARTS'),'retail-sales').points, [['2024-09-01',713.5]]);
  const housing = parseCensus(csv, 'RESCONST');
  assert.deepEqual(byId(housing,'housing-starts').points, [['2024-09-01',1200]]);
  assert.deepEqual(byId(housing,'building-permits').points, [['2024-09-01',1300]]);
  assert.throws(() => parseCensus(csv.replace('MLN$', 'BLN$'), 'MARTS'), /Missing Census/);
  assert.throws(() => parseCensus('<html></html>', 'MARTS'), /Unknown Census/);
});

test('independent sources survive provider failures, with a bounded call count', async t => {
  t.mock.method(console, 'warn', () => {});
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(url);
    assert.ok(options.signal);
    if (url.endsWith('NipaDataQ.txt')) return new Response('A191RL,2024Q1,"2.5"');
    if (url.startsWith('https://api.bls.gov/')) return Response.json({ status: 'REQUEST_SUCCEEDED', Results: { series: [] } });
    return new Response('', { status: 503 });
  });
  const data = await collect();
  assert.deepEqual(data.map(row => row.id), ['gdp-growth']);
  assert.equal(calls.length, 8);
  assert.equal(calls.filter(url => url.startsWith('https://api.bls.gov/')).length, 3);
  assert.ok(calls.every(url => /^https:\/\/[a-z.]+\.gov\//.test(url)));
});
