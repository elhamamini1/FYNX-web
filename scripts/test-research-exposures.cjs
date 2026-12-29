const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = fs.readFileSync(path.join(__dirname,'../assets/js/research/exposures-core.js'),'utf8');
const ready = import('data:text/javascript;charset=utf-8,' + encodeURIComponent(core));

// Synthetic fixtures only. Match the Swift worksheet regression cases.
const input={
  include:true, reviewed:true, portfolio:{complete:true,cash:0,rows:[{symbol:'X',value:50},{symbol:'FUND1',value:300}]},
  accounts:'account,symbol,value_usd\r\nCash book,USD.CASH,50\r\nBroker,FUND2,100',
  funds:'fund,symbol,weight_pct\nFUND1,X,40\nFUND1,Y,20\nFUND2,X,80\nFUND2,Z,20',
  models:'Proposal,FUND2,90\nProposal,USD.CASH,10\nAlternative,OTHER,100',
  currentFee:'1.2', modelFee:'.7', knownFunds:['FUND1','FUND2','OTHER']
};

test('Direct + indirect weights, residual value, pairwise overlap and constant-balance fees',async()=>{
  const { analyzeExposure }=await ready;
  const r=analyzeExposure(input);
  assert.equal(r.total,500);
  assert.equal(r.accounts.size,3);
  assert.equal(r.current.unknown,120);
  const x=r.current.rows.get('X');
  assert.equal(x.amount,250);
  assert.equal(x.direct,50);
  assert.equal(x.via.get('FUND1'),120);
  assert.equal(x.via.get('FUND2'),80);
  assert.equal(r.current.ranking.reduce((v,row)=>v+row.amount,0)+r.current.unknown,500);
  assert.deepEqual(r.pairs,[{a:'FUND1',b:'FUND2',count:1,overlap:40,partial:true}]);
  assert.equal(r.comparisons.length,3);
  assert.equal(r.comparisons[1].rows.get('X').amount,360);
  assert.equal(r.comparisons[2].unknown,500);
  assert.deepEqual(r.current.fee,{pct:1.2,usd:6});
  assert.deepEqual(r.comparisons[1].fee,{pct:0.7,usd:3.5});
});

test('No incomplete marks, ambiguous imports, duplicate accounts, recursion or silent normalization',async()=>{
  const { analyzeExposure }=await ready;
  for (const change of [
    {reviewed:false},{portfolio:{complete:false}},{accounts:'A,X,1e20'},{currentFee:'-.5'},
    {funds:'FUND1,FUND1,50'},{funds:'FUND1,FUND2,100\nFUND2,X,100'},
    {funds:'FUND1,X,80\nFUND1,Y,30'},{funds:'MISSING,Y,70'},{models:'Test,X,98'},
    {models:'M1,X,100\nM2,X,100\nM3,X,100\nM4,X,100\nM5,X,100'},
    {funds:'FUND1,X,50\nfund1,x,20'},{accounts:'A,=cmd,20'},{accounts:'A,X,0'},
    {accounts:'A,X,10\nA,X,10'},{funds:'FUND1,X,101'},{funds:'FUND1,X,-2'}
  ]) assert.throws(()=>analyzeExposure({...input,...change}),Error,JSON.stringify(change));
});

test('An isolated household never includes tracked data. Unknown annual fees remain unavailable',async()=>{
  const { analyzeExposure }=await ready;
  const solo=analyzeExposure({portfolio:input.portfolio,accounts:'"A","XYZ","100"'});
  assert.equal(solo.total,100);
  assert.equal(solo.current.fee,null);
  assert.deepEqual([...solo.current.rows.keys()],['XYZ']);
});

test('Monthly rebalancing, blended benchmarks, drawdowns and linked contributions reconcile', async()=>{
  const {analyzeExposure}=await ready;
  const data={accounts:'A,X,50\nA,Y,50',models:'All Y,Y,100',benchmark:'Blend,Y,50\nBlend,Z,50',
    returns:'month,symbol,return_pct\n2020-01,X,20\n2020-01,Y,0\n2020-01,Z,2\n2020-02,X,-20\n2020-02,Y,0\n2020-02,Z,4'};
  const [benchmark,current,model]=analyzeExposure(data).history;
  assert.ok(Math.abs(benchmark.total-3.02)<1e-6);
  assert.ok(Math.abs(current.total+1)<1e-6);
  assert.ok(Math.abs(current.worst+10)<1e-6);
  assert.equal(current.periods[1].excess,-12);
  assert.equal(current.volatility,null);
  assert.ok(Math.abs([...current.contribution.values()].reduce((x,y)=>x+y,0)+1)<1e-6);
  assert.equal(model.total,0);
  for(const returns of ['', '2020-01,X,5', '2020-01,X,-101', '2099-01,X,0',data.returns+'\n2020-01,X,20', data.returns.replaceAll('2020-02','2020-03')]){
    assert.throws(()=>analyzeExposure({...data,returns}));
  }
  const year=Array.from({length:12},(_,i)=>{
    const month='2020-'+String(i+1).padStart(2,'0');
    return month+',X,'+(i+1)+'\n'+month+',Y,0\n'+month+',Z,0';
  }).join('\n');
  const volatility=analyzeExposure({...data,returns:year}).history[1].volatility;
  assert.ok(Math.abs(volatility-Math.sqrt(39))<1e-6);
});
