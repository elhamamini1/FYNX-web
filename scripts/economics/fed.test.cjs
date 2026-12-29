'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {parseRelease, parseMortgages, collect} = require('./fed.cjs');

function series(name, attributes, rows) {
  const content = rows.map(([d, v, s = 'A']) =>
    '<frb:Obs TIME_PERIOD="' + d + '" OBS_VALUE="' + v + '" OBS_STATUS="' + s + '"/>').join('\n');
  return '<kf:Series ' + attributes + ' SERIES_NAME="' + name + '">' + content + '</kf:Series>';
}
function parse(key, ...blocks) {
  const xml = '<message:MessageGroup>' + blocks.join('\n') + '</message:MessageGroup>';
  // Split through arbitrary tag and attribute boundaries.
  return parseRelease(key, xml.match(/[\s\S]{1,13}/g));
}

const usd = 'FREQ="19" UNIT="Currency" UNIT_MULT="1000000" CURRENCY="USD"';
const rates = 'FREQ="9" UNIT="Percent:_Per_Year" UNIT_MULT="1"';

test('H.4.1 matches level code and scale, rejects invalid dates, ND and sentinel values but preserves zero', async () => {
  const rows = await parse('h41',
    series('RESPPA_N.WW', usd, [
      ['2026-02-11', 7100], ['2026-02-04', 0], ['2026-02-30', 9], ['2026-02-18', ''],
      ['2026-03-11', 100, 'ND'], ['2026-03-18', -9999], ['1999-06-02', 777]
    ]),
    series('RESPPLLDT_XAW_N.WW', usd, [['2026-02-11', 1000]]),
    series('RESPPLLDT_N.WW', usd.replace('USD', 'EUR'), [['2026-02-11', 1000]]));
  assert.deepEqual(rows.map(r => r.id), ['fed-assets']);
  assert.deepEqual(rows[0].points, [['2026-02-04', 0], ['2026-02-11', 7.1]]);
  assert.equal(rows[0].unit, 'USD bn');
  assert.equal(rows[0].url, 'https://www.federalreserve.gov/releases/h41/');
});

test('H.6 monthly M2 uses billions and G.17 carries the actual index base year without repeating tables', async () => {
  const [m2] = await parse('h6', series('M2.M', usd.replace('19', '129').replace('1000000', '1e+09'),
    [['1969-12-31', 2], ['1970-01-31', 3], ['2024-02-29', 5.3]]));
  assert.deepEqual(m2.points, [['1970-01-01', 3], ['2024-02-01', 5.3]]);
  const ip = series('IP.B50001.S', 'FREQ="129" UNIT="Index:_2022_100" UNIT_MULT="1"', [['2026-10-31', 105]]);
  const result = await parse('g17', ip, ip);
  assert.equal(result.length, 1);
  assert.match(result[0].description, /2022 = 100/);
});

test('H.15 matches dates before calculating spreads and skips missing legs', async () => {
  const d = '2026-12-24', before = '2026-12-23';
  const rows = await parse('h15',
    series('RIFLGFCY02_N.B', rates, [[before, 1], [d, 5.14]]),
    series('RIFLGFCY10_N.B', rates, [[d, 4.88], ['2026-12-25', 6]]),
    series('RIFSPPNAAD90_N.B', rates.replace('Percent:_Per_Year', 'Percent'), [[before, 4.32], [d, -9999, 'ND']]),
    series('RIFSGFSM03_N.B', rates, [[before, 4.12], [d, 4]]));
  assert.deepEqual(rows.find(r => r.id === 'yield-spread').points, [[d, -0.26]]);
  assert.deepEqual(rows.find(r => r.id === 'credit-spread').points, [[before, 0.2]]);
  assert.equal(rows.length, 4);
});

test('H.8 growth requires the observation exactly 364 days earlier', async () => {
  const rows = await parse('h8', series('B1001NCBA', usd, [
    ['2024-01-03', 10000], ['2024-12-25', 10900], ['2025-01-01', 10250]
  ]));
  assert.deepEqual(rows.find(r => r.id === 'credit-growth').points, [['2025-01-01', 2.5]]);
});

test('FHFA uses only national unsuppressed all-loan aggregates by count and labels the observation quarter', async () => {
  const prefix = 'NMDB,Quarterly,National,USA,United States,All Mortgages,';
  const text = [
    'SOURCE,FREQUENCY,GEOLEVEL,GEOID,GEONAME,MARKET,PERIOD,YEAR,QUARTER,MONTH,SUPPRESSED,SERIESID,VALUE1,VALUE2',
    prefix + '2025Q1,2025,1,3,0,AVE_INTRATE,4.3,4.8',
    prefix + '2025Q2,2025,2,6,1,AVE_INTRATE,6.3,6.8',
    prefix.replace('All Mortgages', 'Refinances') + '2025Q3,2025,3,9,0,AVE_INTRATE,6.1,6.2',
    prefix.replace('USA', 'GBR') + '2025Q4,2025,4,12,0,AVE_INTRATE,3.2,2.1',
    prefix + '2026Q2,2026,2,6,0,AVE_PAYMENT,1234,',
    prefix + '2026Q2,2026,2,6,0,TOT_UPB,12000,'
  ].join('\r\n');
  const rows = await parseMortgages(text.match(/[\s\S]{1,11}/g));
  assert.deepEqual(rows.map(r => [r.id, ...r.points]), [
    ['mortgage-rate', ['2025-01-01', 4.3]],
    ['mortgage-payment', ['2026-04-01', 1234]],
    ['mortgage-balance', ['2026-04-01', 12000]]
  ]);
  await assert.rejects(parseMortgages(['unknown,columns']), /Unknown FHFA/);
});

test('truncated archives fail closed and one failing release does not block independent releases', async t => {
  await assert.rejects(parseRelease('h15', ['<kf:Series ']), /Incomplete/);
  const warning = t.mock.method(console, 'warn', () => {});
  const rows = await collect(async key => {
    if (key === 'h41') throw Error('provider offline');
    return [{id: key, points: Array(key === 'h15' ? 10 : 24)}];
  });
  assert.deepEqual(rows.map(row => row.id), ['h6', 'h8', 'g17', 'fhfa']);
  assert.equal(warning.mock.calls.length, 2);
});
