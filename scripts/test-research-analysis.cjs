'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../assets/js/research/analysis-core.js'),'utf8');
const ready=import('data:text/javascript;charset=utf-8,'+encodeURIComponent(source));
const a={value:30,unit:'USD',start:'2021-01-01',end:'2021-12-31',accession:'A'};
const b={...a,value:60};
test('SEC calculations require matched dates, filings and units',async()=>{
  const {calculate}=await ready;
  for (const [op,value] of [['pct',50],['minus',-30],['plus',90],['ratio',.5]]) assert.equal(calculate(a,op,b),value);
  for(const bad of [{start:null},{end:'2022-12-31'},{accession:'B'},{unit:'shares'},{value:NaN},{value:0},{value:-3}])
    assert.equal(calculate(a,'pct',{...b,...bad}),null);
  assert.equal(calculate(a,'ratio',{...a,value:0}),null);
  assert.equal(calculate(a,'__proto__',a),null);
  assert.equal(calculate(null,'ratio',a),null);
});
test('Saved checks distinguish a new match, missing observations and equality',async()=>{
  const {thresholdState}=await ready;
  assert.equal(thresholdState(3,1,'above',2),'New match');
  assert.equal(thresholdState(3,null,'above',2),'In range');
  assert.equal(thresholdState(2,1,'above',2),'Outside range');
  assert.equal(thresholdState(1,2,'below',2),'New match');
  assert.equal(thresholdState(null,2,'below',2),'Unavailable');
});
test('Paired input never fills blanks, sorts dates or interprets formulas',async()=>{
  const {seriesFromCSV,calculate}=await ready;
  const head='date,a,b\r\n2023-10-19,0,1\r\n';
  const samples=seriesFromCSV(head+'2023-11-01,-4.5,2');
  assert.equal(calculate(samples[0].a,'ratio',samples[0].b),0);
  assert.equal(calculate(samples[1].a,'ratio',samples[1].b),-2.25);
  for (const bad of ['2023-10-19,1,2','2023-11-31,1,2','2023-11-25,3,','2023-12-01,=2+2,2','2099-01-01,1,2','2023-12-01,1,2,3'])
    assert.throws(()=>seriesFromCSV(head+bad));
  assert.throws(()=>seriesFromCSV('date,b,a\n2023-01-01,1,5\n2023-02-02,2,3'));
});
test('Transcript search preserves source line numbers and limits extracted text',async()=>{
  const {excerpts}=await ready;
  const text='Header\r\nDemand rises\r\n\r\nRising demand today\nOther';
  assert.deepEqual(excerpts(text,'demand rising'),[{line:4,text:'Rising demand today'}]);
  assert.equal(excerpts('a\n'.repeat(100),'a').length,30);
  assert.equal(excerpts(text,'(demand.*)').length,0);
  assert.ok(excerpts('a'.repeat(6000)+'end','end')[0].text.includes('end'));
  assert.throws(()=>excerpts(text,'a b c d e f g h i'));
});
test('Comparison passes only known tickers and supported metric keys',async()=>{
  const {chartIntent}=await ready, directory=[{symbol:'AAPL'},{symbol:'MSFT'},{symbol:'GOOG, GOOGL'}];
  const match=q=>chartIntent(q,directory,'AAPL');
  assert.deepEqual(match('Compare AAPL and MSFT revenue growth'),{symbols:'AAPL,MSFT',metric:'revenue',basis:'growth'});
  assert.deepEqual(match('AAPL GOOGL AAPL free cash flow indexed'),{symbols:'AAPL,GOOGL',metric:'freeCash',basis:'index'});
  assert.throws(()=>match('MSFT XYZ profit'));
  assert.throws(()=>match('AAPL $FAKE EPS'));
  assert.throws(()=>match('Where is my portfolio?'));
});
