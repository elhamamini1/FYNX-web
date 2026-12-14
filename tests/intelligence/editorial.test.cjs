'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Q=require('../../scripts/intelligence/editorial.cjs');
const A=require('../../scripts/intelligence/analysis.cjs');
const {scenario}=require('../../assets/js/observation-range.js');
const {panel}=require('../../scripts/intelligence/observation.cjs');
const now=Date.parse('2026-06-10T12:00:00Z');
const stamp=new Date(now-60000).toISOString();
function record() {
  const sources=['one','two'].map(publisher=>({publisher,url:'https://'+publisher+'.example/report',title:'Synthetic release '+publisher,publishedAt:stamp}));
  const stats=[{symbol:'TEST',unit:'%',name:'Test index',price:100,day:-2,priceText:'100',dayText:'-2%',m1:3,asOf:stamp,source:'Test data',historyStart:'2026-01-01',
    high:{date:'2026-05-02',value:125,text:'125'},low:{date:'2026-01-20',value:80,text:'80'}}];
  return {slug:'fixture-a',headline:'Synthetic release for the test series',method:'data',sources,stats,
    facts:['Fixture fact'],dataPoints:[{text:'Fixture result'}],publishedAt:stamp,updatedAt:stamp};
}
test('decisions require source and originality checks and are bound to exact content',()=>{
  const r=record(), pending=Q.review(r,[],now);
  assert.equal(pending.status,'pending-review');
  const event={reviewer:'test-fixture',at:new Date(now).toISOString(),reason:'test only',status:'approved',digest:pending.digest};
  assert.throws(()=>Q.review(r,[event],now),/lacks/);
  event.originalContributionChecked=true;
  event.checkedSources=r.sources.map(s=>s.url);
  event.correction='Fixture correction <example>';
  const approved=Q.review(r,[event],now);
  assert.equal(approved.status,'approved');
  assert.match(panel(r,approved),/Fixture correction &lt;example&gt;/);
  assert.equal(Q.review({...r,summary:'Changed'},[event],now).status,'pending-review');
  assert.throws(()=>Q.review(r,[event,event],now),/Invalid/);
  for (const status of ['rejected','draft','pending-review']) {
    const row=Q.inventory([r],now,{[r.slug]:[{...event,status,correction:undefined}]}).get(r.slug);
    assert.equal(row.status,status);
    assert.equal(row.advertising,false);
    assert.equal(row.index,status==='pending-review');
  }
});
test('same report, tracking links and repeated calculations retain a single search entry',()=>{
  const r=record(), second=structuredClone(r);
  second.slug='fixture-b';
  second.sources[0].url+='?utm_campaign=feed';
  const rows=Q.inventory([second,r],now,{});
  assert.equal(rows.size,2);
  assert.equal(rows.get(r.slug).index,true);
  assert.deepEqual(rows.get(second.slug).issues,['duplicate report','repeated calculation']);
  assert.equal(rows.get(second.slug).index,false);
  assert.ok(Q.screening()({...r,sources:r.sources.slice(0,1)}).issues.includes('single source'));
  assert.ok(Q.screening()({...r,headline:'Best online betting sites'}).issues.includes('promotional or listing'));
});
test('reject missing sources, incomplete work, unsafe or future dates, and invalid observations',()=>{
  const r=record();
  assert.deepEqual(Q.errors(r,now),[]);
  for(const changes of [{facts:[]},{sources:[]},{dataPoints:[]},{stats:[]},{updatedAt:'2027-01-01T00:00:00Z'}])
    assert.throws(()=>Q.inventory([{...r,...changes}],now,{}));
  for(const url of ['javascript:void(0)','https://user:pass@example.com','http://127.0.0.1/']) assert.equal(Q.sourceKey({...r.sources[0],url}),null);
  for(const changes of [{price:0},{price:Infinity},{day:null},{m1:NaN},{source:''},{price:130},{stale:true}])
    assert.equal(Q.validObservation({...r.stats[0],...changes},now),false);
});
test('inverse recovery and yield shifts use different denominators and reject invalid ranges',()=>{
  assert.equal(scenario(100,50,150,false,0).rank,50);
  assert.equal(scenario(100,50,100,false,-20).gap,25);
  assert.equal(scenario(4,3,5,true,25).value,4.25);
  assert.equal(scenario(4,3,5,true,25).gap,75);
  assert.equal(scenario(4,3,5,true,-125).rank,-12.5);
  for(const args of [[10,10,10,false,1],[0,0,1,false,0],[100,80,120,false,-100],[10,0,12,true,NaN]]) assert.equal(scenario(...args),null);
});
test('history windows exclude stale extremes, reject unsorted inputs and distinguish a 1.4× swing',()=>{
  const history=Array.from({length:260},(_,i)=>[new Date(now-(260-i)*86400000).toISOString().slice(0,10),i===0?400:100]);
  const quote={history,price:100,name:'Example',changePercent:1.4,vol20:1,asOf:stamp};
  const stat=A.instrumentStats('TEST',quote);
  assert.equal(stat.high.value,100);
  assert.match(A.dataAnalysis([stat],[]).points[0].text,/1\.4×/);
  assert.equal(A.instrumentStats('TEST',{...quote,history:[...history].reverse()}),null);
  assert.equal(A.instrumentStats('TEST',{...quote,history:history.slice(-35)}).m3,null);
  assert.equal(A.instrumentStats('^TNX',quote).dayText,'—');
});

test('mechanical repairs are dated once and do not assert human approval',()=>{
  const repair=require('../../content/intelligence-volatility-repair.json');
  const r=record(),time=Date.parse(repair.at);
  r.slug=repair.slugs[0];
  Object.assign(r.stats[0],{day:1.4,sigma:1,zscore:1.4});
  r.dataPoints=[{symbol:'TEST',text:'Moved within one typical daily swing.'}];
  Q.correctVolatility(r,time);
  Q.correctVolatility(r,time+5000);
  assert.equal(r.updatedAt,repair.at);
  assert.match(r.dataPoints[0].text,/about 1\.4×/);
  assert.equal(Q.review(r,[],time).status,'pending-review');
  assert.equal(Q.review(r,[],time).corrections.length,1);
});
