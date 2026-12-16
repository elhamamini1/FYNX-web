'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(process.env.RISK_PAGE||path.resolve(__dirname,'../tools/risk-reward.html'),'utf8');
const source=html.match(/function scaleOutOutcomes\([^\n]+\n[\s\S]+?\n    }/);
const Decimal=require(process.env.DECIMAL_PATH||'../assets/vendor/decimal.js');
for(const [title,args,expected] of [
 ['long',['100','95','110','115','50'],['-1','0.5','2.5']],
 ['short',['100','105','90','85','25'],['-1','-0.25','2.75']],
 ['break-even partial',['100','94','118','124','25'],['-1','0','3.75']],
 ['sub-cent',['1.001','1.000','1.003','1.004','50'],['-1','0.5','2.5']],
 ['zero fraction',['100','95','110','115','0'],null],
 ['whole position',['100','95','110','115','100'],null],
 ['equal target',['100','95','110','110','50'],null],
 ['short target closer',['100','105','90','95','50'],null],
 ['wrong side',['100','95','110','90','50'],null],
 ['invalid stop',['100','100','110','115','50'],null]
]){
 test(title,()=>{
  a.ok(source,'calculator should include a two-target outcome model');
  const calc=vm.runInNewContext(source[0]+'\nscaleOutOutcomes',{Decimal}),actual=calc(...args);
  a.deepEqual(actual?Array.from(actual,String):null,expected);
 });
}
