'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {startOf,average,change,prepare,rank,longHistory} = require('../assets/js/terminal/chart-browser.js');
const {bars,sessions,matching} = require('../assets/js/terminal/chart-context.js');
const {compare} = require('../assets/js/terminal/exposure.js');

test('MTD, QTD and YTD start at the last close before the calendar boundary', () => {
  const dates = ['2023-12-29','2024-01-02','2024-03-28','2024-04-01','2024-04-30','2024-05-01','2024-05-22'];
  assert.deepEqual(['MTD','QTD','YTD'].map(p => startOf(dates,p)), [4,2,0]);
  assert.equal(startOf(dates.slice(1),'YTD'), -1);
  assert.equal(startOf(['2024-01-01','2024-05-22'],'MTD'), -1);
  assert.equal(startOf(['2024-02-29','2024-03-01','2024-03-31'],'1M'),0);
  assert.equal(startOf(['2023-03-01','2024-02-29'],'1Y'),0);
  assert.equal(startOf(['2024-01-05','2024-03-31'],'1Y'),-1);
});

test('a price gap is never a zero return or a complete moving average', () => {
  assert.deepEqual(average([5,3,null,2,8,0,10],2),[null,4,null,null,5,null,null]);
  assert.equal(change([1,null,2],1),null);
  assert.equal(change([1,null],0),null);
  assert.equal(change([2,3],0),50);
  assert.equal(change([2,3],1),null);
  assert.equal(change([2,3],-1),null);
});

test('ranking is stable and missing observations stay below both winners and losers', () => {
  const items = [{sym:'X',r:null},{sym:'D',r:-1},{sym:'A',r:-1},{sym:'W',r:1}];
  assert.deepEqual(rank(items,'r',true).map(r=>r.sym),['A','D','W','X']);
  assert.deepEqual(rank(items,'r',false).map(r=>r.sym),['W','A','D','X']);
  assert.equal(items[0].sym,'X');
  const doc = {dates:['2023-12-29','2024-01-04'],prices:{A:[2,3],D:[null,2]}};
  const {rows} = prepare(doc,{info:{A:{n:'Example',sec:'Energy'}}},new Map([['D',{sector:'Technology'}]]),p=>({last:p.at(-1)}));
  assert.equal(rows.get('D').sector,'Technology');
  assert.equal(rows.get('A').name,'Example');
  assert.equal(rows.get('A').YTD,50);
  assert.equal(rows.get('D').YTD,null);
});

test('long charts align by date, preserve missing listings and reject short histories', () => {
  const series = new Map([
    ['A',new Map([['2020-02-28',50],['2020-02-31',100],['2025-02-28',100]])],
    ['B',new Map([['2021-02-26',25],['2025-02-28',40]])]
  ]);
  const h=longHistory({series},['A','B','C'],'5Y');
  assert.deepEqual(h.dates,['2020-02-28','2021-02-26','2025-02-28']);
  assert.deepEqual(h.prices.get('A'),[50,null,100]);
  assert.deepEqual(h.prices.get('B'),[null,25,40]);
  assert.deepEqual(h.prices.get('C'),[null,null,null]);
  assert.equal(longHistory({series},['A'],'10Y'), null);
  assert.equal(longHistory(null,['A'],'3Y'), null);
});

test('daily bars reject weekly results, duplicates, reversed dates and invalid observations', () => {
  const d={interval:'1d',day:['2024-02-28','2024-02-29','2024-03-01'],c:[10,20,15],v:[100,null,300]};
  const rows=bars(d);
  assert.equal(rows[1].volume,null);
  assert.equal(sessions(rows,1)[0].move,-25);
  assert.deepEqual(sessions(rows,3).map(r=>r.move),[100,-25]);
  assert.equal(bars({...d,interval:'1wk'}),null);
  assert.equal(bars({...d,day:[...d.day].reverse()}),null);
  assert.equal(bars({...d,day:[d.day[0],d.day[0],d.day[2]]}),null);
  assert.equal(bars({...d,day:[d.day[0],'2024-02-30',d.day[2]]}),null);
  assert.equal(bars({...d,c:[10,null,20]}),null);
  assert.equal(bars({...d,c:[10,20]}),null);
});

test('chart context only links recent reports on the exact session date', () => {
  const f={filed:'2025-12-23',form:'10-Q/A',accession:'0000000001-25-000101'};
  assert.deepEqual(matching([f,{...f,form:'4'},{...f,accession:'bad'},{...f,filed:'2025-12-24'}],f.filed),[f]);
});

test('geographic shocks use the exact label, SEC issuer path and annual totals', () => {
  const row={member:'US',name:'United States',value:400,anchor:'tag 123'};
  const y={total:1000,end:'2025-12-31',rows:[row]};
  const c={ticker:'ABC',cik:123,filed:'2026-01-28',url:'https://www.sec.gov/Archives/edgar/data/123/000000012326000001/report.htm',
    years:[y,{...y,end:'2024-12-31',total:800}]};
  const key='US|United States';
  const [r]=compare([c],key,-10);
  assert.deepEqual([r.share,r.delta,r.impact,r.percent],[40,-10,-40,-4]);
  assert.equal(r.link,c.url+'#tag%20123');
  assert.deepEqual(compare([c],'US|Domestic',10),[]);
  assert.deepEqual(compare([c],key,-101),[]);
  assert.deepEqual(compare([{...c,cik:999}],key,10),[]);
  assert.deepEqual(compare([{...c,years:[{...y,rows:[row,row]}]}],key,10),[]);
  assert.deepEqual(compare([{...c,years:[{...y,total:1}]}],key,10),[]);
});
