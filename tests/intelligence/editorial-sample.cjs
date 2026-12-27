'use strict';
// Machine-labelled regression set. Only previously published headlines and synthetic controls.
const cases = [
  ['Citi recommends buying the dollar against the euro and Australian dollar after the Fed meeting', ['EURUSD=X','AUDUSD=X']],
  ['Bank of America strategist sees EUR/USD and AUD/USD gains', ['EURUSD=X','AUDUSD=X']],
  ['Citigroup reports higher earnings as deposits grow', ['C']],
  ['Nvidia shares rebound ahead of earnings', ['NVDA']],
  ['Visa rules tighten for foreign students', []],
  ['Apple growers see record sales after harvest', []],
  ['Target practice returns to local sports club', []],
  ['The CAT sat on the mat', []],
  ['Canadian CPI eases as housing costs retreat', []],
  ['Australian dollar weakens against US dollar', ['AUDUSD=X']],
  ['European stocks fall as Wall Street Journal reports vote', []],
  ['(NASDAQ: NVDA) reports third quarter profit', ['NVDA']],
  ['(NYSE: NVDA) reports third quarter profit', []],
  ['Gold prices reach a record high', ['GC=F']],
  ['Indian rupee rises against euro', ['INR=X','EURUSD=X']],
  ['China unemployment rate rises in December', []],
  ['Pakistan rupee hits new low', []],
];
const titles = [
  'bp Signs North Louisiana Natural Gas Deal With SOCAR',
  "BP's US shale unit reaches agreement with SOCAR for natural gas assets",
  'bpx energy and SOCAR reach agreements for US natural gas development',
  'Regulator approves BP and SOCAR natural gas deal in Louisiana',
  'BP denies SOCAR natural gas deal in Louisiana',
  'Nvidia reports Q1 earnings growth on record chip sales',
  'Nvidia reports Q2 earnings growth on record chip sales',
  'Nvidia reports Q2 earnings decline on record chip sales',
  'Nvidia reports Q2 earnings growth of $5 billion on record chip sales',
  'Nvidia reports Q2 earnings growth of $8 billion on record chip sales',
];
function measure() {
  const B = require('../../scripts/build-intelligence.cjs'), E = require('../../scripts/intelligence/entities.cjs');
  const quotes = Object.fromEntries(['EURUSD=X','AUDUSD=X','^AXJO','^TNX','^GSPC','^IXIC','INR=X','^NSEI','GC=F','DX-Y.NYB','XLRE'].map(symbol => [symbol,{}]));
  quotes.NVDA = {exchange:'Nasdaq'};
  const summary = {correct:0, unsupported:0, missing:0, duplicateCards:0, wrongMerges:0};
  const results = cases.map(([title, expected]) => {
    const linked = E.linkStory(title, {quotes});
    const got = [...linked.markets.map(m=>m.symbol),...linked.companies.map(c=>c.ticker)];
    summary.correct += expected.filter(t=>got.includes(t)).length;
    summary.missing += expected.filter(t=>!got.includes(t)).length;
    summary.unsupported += got.filter(t=>!expected.includes(t)).length;
    return {title, expected, got};
  });
  const now = Date.parse('2026-12-13T23:00Z');
  const groups = B.cluster(titles.map((title,i)=>({title,link:'https://example.org/'+i,source:'Outlet '+i,pubDate:new Date(now).toISOString(),i})),now).map(g=>g.items.map(x=>x.i));
  summary.duplicateCards = groups.filter(g=>g.some(i=>i<3)).length - 1;
  // The first three rows are one transaction. A Q2 report that prints no amount
  // may join one that does. Every other pair is a different event.
  const same = (a,b) => (a<3 && b<3) || (a===6 && (b===8 || b===9));
  summary.wrongMerges = groups.reduce((sum,g)=>sum + g.reduce((n,a,i)=>n + g.slice(i+1).filter(b=>!same(Math.min(a,b),Math.max(a,b))).length,0),0);
  return {summary,results,groups};
}
module.exports = measure;
if (require.main === module) console.log(JSON.stringify(measure(),null,2));
