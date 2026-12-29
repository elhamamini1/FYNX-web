'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {combine,record}=require('./publish.cjs');
const E=require('../../assets/js/desk/economics.js');
const C=require('../../assets/js/desk/discovery-core.js');
const now=Date.parse('2026-12-04T10:00:00Z'),retrieved=new Date(now).toISOString();
const dates=Array.from({length:12},(_,i)=>['2026-'+String(i+1).padStart(2,'0')+'-01',10+i]);
const incoming={id:'m2',name:'M2',group:'Liquidity',frequency:'Monthly',unit:'USD bn',source:'Federal Reserve Board H.6',url:'https://www.federalreserve.gov/releases/h6/',points:dates};
const s=combine({}, {},[incoming],now).series.m2;
test('A missing, invalid, truncated or regressing refresh never replaces earlier coverage',()=>{
  for(const points of [[],dates.slice(2),dates.map(([date,n])=>[date,n===18?null:n]),[...dates,['2026-12-05',9]],
    [...dates,['2026-12-01',22]], [...dates.slice(0,11),['2026-11-30',2]], [null,...dates.slice(1)]]){
    const stale=combine({}, {m2:s},[{...incoming,points}],now+1000).series.m2;
    assert.equal(stale.stale,true);
    assert.deepEqual(stale.data,dates);
    assert.equal(stale.retrieved,retrieved);
  }
});
test('New observations and changes carry distinct dates and a bounded revision trail',()=>{
  const data=[...dates.slice(0,-1),['2026-12-01',21.5],['2027-01-01',22]];
  const next=record({...s,data},s,now+1000);
  assert.deepEqual(next.revisions,[{date:'2026-12-01',from:21,to:21.5,seen:new Date(now+1000).toISOString()}]);
  assert.equal(record(next,next,now+3000).revisions.length,1);
  assert.equal(record(next,{...s,url:'https://www.bea.gov/'},now+2000).revisions.length,0);
  assert.equal(record(next,{...s,revisions:Array(200).fill(next.revisions[0])},now+1000).revisions.length,200);
});
test('Longer government releases add earlier dates without replacing more current Treasury observations',()=>{
  const treasury={...s,id:'DGS10',frequency:'Daily',source:'US Treasury',url:'https://home.treasury.gov/',unit:'%'};
  const points=dates.map(([date,n])=>[date.replace('2026','2008'),n]);
  const combined=combine({DGS10:treasury},{},[{...incoming,id:'treasury-10y',frequency:'Daily',unit:'%',points:[...points,...dates.slice(0,10)]}],now);
  const [series]=E.prepare(combined,now);
  assert.equal(series.data.length,24);
  assert.equal(series.data.at(-1)[0],'2026-12-01');
  const {lines,bucket}=E.align([series],'level','crisis',C);
  const exported=E.exportData([series],lines,'%', 'level',bucket,now);
  assert.equal(exported.observations[0].url,incoming.url);
  assert.equal(exported.observations[0].status,'Published snapshot');
  assert.equal(E.exportData([{...series,stale:true}],lines,'%', 'level',bucket,now).observations[0].status,'Older snapshot');
});
test('Reject non-agency origins, unexpected shape, impossible and future dates independently',()=>{
  const malformed=[null,['2026-02-29',2],['2027-01-01',1],['2026-12-03',''],['2026-12-02',Infinity]];
  const series=[s,{...s,url:'https://fred.stlouisfed.org/'},{...s,url:'https://www.bea.gov.invalid/'},
    ...malformed.map(point=>({...s,data:[...s.data,point]}))];
  assert.deepEqual(E.prepare({series},now).map(v=>v.id),['m2']);
});
test('Changes do not cross gaps and quarterly annual changes use the same quarter',()=>{
  const weekly={frequency:'Weekly',data:[['2026-01-01',3],['2026-01-08',5],['2026-01-22',10]]};
  const quarter={frequency:'Quarterly',data:[['2025-01-01',100],['2025-10-01',0],['2026-01-01',125]]};
  assert.deepEqual(E.change(weekly,'delta').data,[['2026-01-08',2]]);
  assert.deepEqual(E.change(weekly,'year').data,[]);
  assert.deepEqual(E.change(quarter,'year').data,[['2026-01-01',25]]);
  assert.deepEqual(E.change(quarter,'delta').data,[['2026-01-01',125]]);
});
test('Mixed series preserve source dates and aggregate only shared months or quarters',()=>{
  const daily={...s,id:'DGS2',frequency:'Daily',data:[['2026-01-02',5],['2026-01-30',6],['2026-03-16',7]]};
  const {lines,bucket}=E.align([s,daily],'level','10',C);
  assert.equal(bucket,'month');
  assert.deepEqual(lines[1].data,[['2026-01-01',6],['2026-03-01',7]]);
  assert.equal(lines[1].dates.get('2026-01-01'),'2026-01-30');
  assert.equal(E.align([s,{...s,frequency:'Quarterly'}],'level','10',C).bucket,'quarter');
  assert.equal(E.align([{...s,frequency:'Weekly'},{...daily,frequency:'Weekly'}],'level','10',C).bucket,'month');
});
test('Nonpositive starts can be standardized. Constant inputs do not produce an invented line',()=>{
  const x={...s,data:[['2026-01-01',-2],['2026-02-01',2]]};
  assert.deepEqual(E.align([x],'index','10',C).lines,[]);
  assert.deepEqual(E.align([x],'standard','10',C).lines[0].data.map(r=>r[1]),[-1,1]);
  assert.deepEqual(E.align([{...x,data:x.data.map(([d])=>[d,2])}],'standard','10',C).lines,[]);
});
test('Change alerts ignore carried snapshots and recognize an earlier-period revision',()=>{
  const saved=E.observation(s),changed={...s,revisions:[{seen:retrieved}]};
  assert.equal(E.updated(s,saved),false);
  assert.equal(E.updated(changed,saved),true);
  assert.equal(E.updated({...changed,stale:true},saved),false);
  assert.equal(E.updated(changed,E.observation(changed)),false);
});
test('Research answers require valid citations and matching numbers',()=>{
  assert.ok(E.cited('The reading was 2.5% [1].',['Reading 2.5%']));
  for(const text of ['It is now 5% [1].','2.5% [2]','2.5%','Buy this [1]','https://invalid [1]'])assert.equal(E.cited(text,['Reading 2.5%']),false);
});
