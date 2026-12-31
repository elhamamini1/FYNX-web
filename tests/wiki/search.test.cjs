'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {createIndex} = require('../../assets/js/wiki-search.js');

const row = (slug, title, extra) => Object.freeze({
  slug, title, aliases:[], categories:['markets'], language:'en', ...extra
});
const privateEquity = row('private-equity','Private equity', {
  level:'Beginner', categories:['private','investing'], aliases:['PE','Private equity investing'],
  definition:'Equity in privately held companies.', body:'Fund managers allocate distributions.',
  related:['lbo','unknown','lbo']
});
const rows = Object.freeze([
  row('lbo','Leveraged buyout',{aliases:['LBO'], categories:['private'],level:'Professional'}),
  row('margin','Margin loan',{aliases:['Margin','Borrowing on margin']}),
  row('profit','Profit margin',{aliases:['Margin'], categories:['corporate'], source:'FYNX Wiki'}),
  row('futures','Futures margin',{aliases:['Margin','Derivatives margin'], source:'FYNX Wiki'}),
  row('brokerage','Brokerage margin',{aliases:['Margin'],source:'FYNX Wiki'}),
  row('tax','Capital gains tax',{definition:'Tax treatment of a private equity distribution.'}),
  row('pe-fund','Private equity fund',{definition:'A type of partnership.'}),
  row('bond','Bond',{body:'Differences between a private equity fund and a corporate bond.'}),
  row('irr','Internal rate of return',{aliases:['IRR']}),
  row('ma','Mergers and acquisitions',{aliases:['M&A']}),
  privateEquity, privateEquity,
  row('es','Crédito al consumo',{language:'es'}),
  row('jp','金融政策',{language:'ja'})
]);
const find = createIndex(rows);
const ids = (q, options) => find(q,options).map(r => r.slug);

test('exact title and alias precede prefix, definition, body, then one-hop relations', () => {
  assert.deepEqual(ids('private equity'), ['private-equity','pe-fund','tax','bond','lbo']);
  assert.equal(find('PE')[0], privateEquity);
  assert.equal(find('priv equ')[0], privateEquity);
  assert.equal(find('fund allocat')[0], privateEquity);
  assert.deepEqual(ids('margin'), ['brokerage','futures','profit','margin']);
  assert.deepEqual(ids('margin',{category:'corporate'}), ['profit']);
  assert.deepEqual(ids('derivatives margin'), ['futures']);
});

test('match accented and non-Latin terms, compact abbreviations and respect language', () => {
  for (const q of ['i.r.r.', 'I R R','  IRR  ']) assert.deepEqual(ids(q), ['irr']);
  assert.deepEqual(ids('M&A'), ['ma']);
  assert.deepEqual(ids('P/E'), []);
  assert.deepEqual(ids('credito'), ['es']);
  assert.deepEqual(ids('crédito',{language:'en'}), []);
  assert.deepEqual(ids('金融',{language:'ja'}), ['jp']);
});

test('correct insertions, omissions, substitutions and swaps in names, not short acronyms', () => {
  for (const q of ['privaate equity','privte equity','privote equity','prviate eqiuty']) {
    assert.equal(find(q)[0], privateEquity, q);
  }
  assert.deepEqual(ids('IRX'), []);
  assert.deepEqual(ids('not-in-the-vocabulary'), []);
  assert.deepEqual(ids('---'), []);
});

test('empty queries browse alphabetically, apply filters and preserve the input', () => {
  assert.deepEqual(ids('',{category:'private'}), ['lbo','private-equity']);
  assert.deepEqual(ids(' ',{category:'investing',level:'Beginner'}), ['private-equity']);
  assert.deepEqual(ids('private equity',{level:'Professional'}), ['lbo']);
  assert.deepEqual(ids('',{language:'ja'}), ['jp']);
  assert.equal(find('margin',{limit:2}).length, 2);
  assert.equal(find('',{limit:0}).length, 0);
  assert.equal(find('').length, rows.length - 1);
  assert.equal(rows[0].slug,'lbo');
  assert.deepEqual(createIndex([])('equity'), []);
});

test('standalone browser script needs no network, storage or framework', () => {
  const sandbox = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('../../assets/js/wiki-search.js'),'utf8'),sandbox);
  const search = sandbox.WikiSearch.createIndex(rows);
  assert.equal(search('PE')[0], privateEquity);
});
