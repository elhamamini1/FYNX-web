'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {parseFred,rsi,filingActivity,common}=require('../../assets/js/desk/discovery-core.js');
const {parse}=require('../../scripts/market-archive.cjs');

test('FRED export accepts missing values and aligns only actual dates',()=>{
  const series=parseFred('\uFEFF"observation_date","UNRATE","CPIAUCSL"\r\n2000-01-01,0,-4.2\r\n2000-02-01,1,.\r\n2000-03-01,3,1.6e2');
  assert.deepEqual(series[1].data,[['2000-01-01',-4.2],['2000-03-01',160]]);
  assert.deepEqual(common(series)[0].data,[['2000-01-01',0],['2000-03-01',3]]);
  for(const text of ['date,A\n2001-02-29,4\n2001-03-01,1','date,A\n2020-01-01,1\n2020-01-01,1','date,A\n2020-01-01,1\n2020-01-02,=1+1','date,A,A\n2020-01-01,1,2\n2020-01-02,3,4'])assert.throws(()=>parseFred(text));
});
test('Wilder RSI requires history and restarts after missing prices',()=>{
  const rising=Array.from({length:15},(_,i)=>100+i);
  assert.equal(rsi(rising),100);
  assert.equal(rsi([...rising].reverse()),0);
  assert.equal(rsi([...rising,101]),50);
  assert.equal(rsi([...rising,null,101]),null);
  assert.equal(rsi(rising.map(()=>100)),null);
  assert.equal(rsi(rising.slice(1)),null);
});
test('Historical indexes enforce quarter, CIK and path',()=>{
  const line='320193|Apple Inc.|10-K|2024-11-01|edgar/data/320193/0000320193-24-000123.txt';
  const doc=parse([line,line.replace('11-01','09-30'),line.replace('/320193/','/22/'),line.replace('edgar/','https://')].join('\r\n'),'2024Q4');
  assert.deepEqual(doc,{names:[[320193,'Apple Inc.']],rows:'0|10-K|2024-11-01|0000320193-24-000123',count:1});
  assert.throws(()=>parse(line,'2024Q2'));
});
test('Filing counts deduplicate by accession and match share classes',()=>{
  const r=[1,'Example','4','insider','0000000010-24-000011'];
  const a=filingActivity({tickers:{1:['ABC-A','ABC-B']},days:{today:[r,r,[...r.slice(0,4),'0000000010-24-000012']]}});
  assert.equal(a.get('ABC.A').filings,2);assert.equal(a.get('ABC.B').issuer,1);
});
test('Open indicator catalogue and market localization agree with the current registry',()=>{
  const list=require('../../assets/config/market-wdi.json'),labels=require('../../assets/config/market-labels.json');
  assert.equal(list.license,'CC BY-4.0');
  assert.equal(new Set(list.indicators).size,list.indicators.length);
  for(const series of ['NY.GDP.MKTP.CD','SP.POP.TOTL','FP.CPI.TOTL.ZG'])assert(list.indicators.includes(series));
  for(const lang of require('../../i18n/config.json').languages){
    assert.equal(labels[lang.code].length,labels.en.length,lang.code);
    assert(labels[lang.code].every(v=>typeof v==='string'&&v.trim()));
  }
});
