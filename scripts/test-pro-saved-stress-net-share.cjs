'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const source=readFileSync(join(__dirname,'../assets/js/pro-workspace.js'),'utf8');
const start=source.indexOf('function savedPortfolioStressMetrics(');
const end=source.indexOf('function compareSavedPortfolioStress(',start);
assert.ok(start>=0&&end>start);
const metrics=runInNewContext(source.slice(start,end)+'\nsavedPortfolioStressMetrics',{
 portfolioDecimal:value=>String(value??'').trim()?Number(value):NaN
});
const scenario=(values,shock=-10)=>{
 const positions=values.map((value,i)=>({symbol:'FIXTURE'+i,value}));
 const netExposure=values.reduce((s,v)=>s+v,0),grossExposure=values.reduce((s,v)=>s+Math.abs(v),0);
 const scenarioPL=netExposure===0?0:netExposure*shock/100;
 return [{balance:1000,shock,positions},{rows:positions.map(p=>({...p,scenarioPL:p.value*shock/100})),netExposure,grossExposure,scenarioPL,scenarioEquity:1000+scenarioPL}];
};
for(const [name,values,share] of [
 ['all long',[200],100], ['all short',[-200],-100], ['net long with offset',[500,-300],25],
 ['net short with offset',[-500,300],-25], ['balanced long and short',[500,-500],0], ['empty exposure',[0],null],
 ['tiny nonzero offset',[1,-0.9999999999],(1-0.9999999999)/(1+0.9999999999)*100]
]){
 test(name,()=>assert.equal(metrics(...scenario(values)).netShare,share));
}
test('same shock loss can conceal very different long and short exposure',()=>{
 const a=metrics(...scenario([200])),b=metrics(...scenario([500,-300]));
 assert.equal(a.impact,-2);assert.equal(a.impact,b.impact);
 assert.equal(a.leverage,0.2);assert.equal(b.leverage,0.8);
 assert.equal(a.netShare,100);assert.equal(b.netShare,25);
});
test('legacy or inconsistent exposure does not enter the aggregate',()=>{
 const [input,result]=scenario([200]);delete result.grossExposure;
 assert.equal(metrics(input,result),null);
 result.grossExposure=201;
 assert.equal(metrics(input,result),null);
});
