'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {collect, parseWTI} = require('./energy.cjs');

const cells = ['W', 20.50, '', '-', 'NA', '--', '&nbsp;', 0, 30.1, 21, 20.11, 10];
const row = (year, values = cells) => '<tr><td class="B4">&nbsp;&nbsp;' + year + '</td>' +
  values.map(v => '<td class="B3">' + v + '</td>').join('') + '</tr>';
const html = body => `<title>West Texas Intermediate First Purchase Price (Dollars per Barrel)</title>
  <table><thead><tr>${'Year Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ').map(h => '<th>' + h + '</th>').join('')}</tr></thead>
  <tbody><tr><td colspan="13"></td></tr>${body}</tbody></table>
  <td class="F2">Release Date: 2/4/2026</td><td>Next Release Date: 3/1/2026</td>`;

test('WTI first purchase keeps the original months, missing flags, zero and release attribution', () => {
  const s = parseWTI(html(row(2025)));
  assert.equal(s.id, 'wti-first-purchase');
  assert.equal(s.unit, 'USD/bbl');
  assert.match(s.source, /EIA-182 .*2026-02-04/);
  assert.deepEqual(s.points, [
    ['2025-02-01', 20.5], ['2025-08-01', 0], ['2025-09-01', 30.1],
    ['2025-10-01', 21], ['2025-11-01', 20.11], ['2025-12-01', 10]
  ]);
});

test('Reject unrelated pages, shifted dates, partial rows and duplicate years', () => {
  const valid = html(row(2025));
  for (const bad of [valid.replace('First Purchase', 'Spot'), valid.replace('Feb', 'Jan'),
    valid.replace('2/4/2026', '2/30/2026'), html(row(2025, cells.slice(1))),
    html(row(2025) + row(2025)), html(row(2026)), valid.replace('30.1', '30.1x')])
    assert.throws(() => parseWTI(bad), /EIA/);
});

test('Bound downloads and reject errors or severely truncated history', async () => {
  await assert.rejects(collect(async () => new Response('', {status: 503})), /503/);
  await assert.rejects(collect(async () => new Response('a'.repeat(131073))), /size/);
  await assert.rejects(collect(async () => new Response(html(row(2025)))), /Incomplete/);
  const [s] = await collect(async (url, options) => {
    assert.equal(new URL(url).searchParams.get('s'), 'F003048623');
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal instanceof AbortSignal);
    return new Response(html(Array.from({length: 20}, (_, i) => row(2006 + i, Array(12).fill(20))).join('')));
  });
  assert.equal(s.points.length, 240);
});
