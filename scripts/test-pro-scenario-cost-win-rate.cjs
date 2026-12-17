'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const src=fs.readFileSync(path.join(__dirname,'../assets/js/pro-workspace.js'),'utf8');
const start=src.indexOf('function modeledScenarioWinRate('),end=src.indexOf('function scenarioCostNumberFormat(')>0?src.indexOf('function scenarioCostNumberFormat('):src.indexOf('function renderScenarioCost(');
const calc=start>=0?vm.runInNewContext(src.slice(start,end)+'\nmodeledScenarioWinRate'):()=>null;
const check=(units,lossAtStop,profitAtTarget,rate)=>calc({units,lossAtStop,profitAtTarget},rate);
for(const [title,args,kind,expected] of [
 ['no costs',[50,100,200,0],'rate',100/3],
 ['per-unit cost',[50,100,200,1],'rate',50],
 ['only target breaks even',[50,100,200,4],'target-only'],
 ['target is negative',[50,100,200,5],'unreachable'],
 ['decimal cancellation',[3,1,.3,.1],'target-only'],
 ['zero position',[0,100,200,1],'missing'],
 ['zero gross reward',[50,100,0,0],'missing'],
 ['unavailable gross stop',[50,undefined,200,0],'missing'],
 ['unsupported negatives',[50,100,200,-1],'missing'],
 ['cost overflow',[1e308,100,200,2],'missing'],
 ['stable ratio without overflowing sum',[1,1e308,1e308,0],'rate',50],
 ['interior near zero',[1,1e-12,1,0],'rate',1e-10],
 ['interior near 100 percent',[1,1,1e-10,0],'rate',99.99999999],
]){
 test(title,()=>{
  const result=check(...args);a.equal(result?.kind,kind);
  if(expected!==undefined){a.ok(Number.isFinite(result.percent));a.ok(Math.abs(result.percent-expected)<Math.max(1e-15,Math.abs(expected)*1e-14));}
 });
}

for(const [locale,example,valid,invalid] of [
 ['ar-EG','٠٫٠٥',['٠٫٠٥','0٫05','٫٠٥','٠٫0٥'],['٠.٠٥','١٬٠٠٠','−٠٫٠٥','٠٫٠٥٠٠٠٠٠','١٢٣٤٥٦٧٨٩٠','٠٫٠٫٥','٠٫٠٥\u200f']],
 ['fa-IR','۰٫۰۵',['۰٫۰۵','0٫05','٫۰۵'],['۰.۰۵','۱٬۰۰۰','-۰٫۰۵','۰٫۰۵۰۰۰۰۰']],
 ['de-DE','0,05',['0,05',',05'],['0.05','1.000','-0,05','0,0500000']],
 ['en-US','0.05',['0.05','.05'],['0,05','1,000','-0.05','0.0500000','0e5','+0.05','']],
]){
 test('scenario cost input and example in '+locale,()=>{
  const parser=vm.runInNewContext(src.slice(end,src.indexOf('function renderScenarioCost('))+'\nscenarioCostNumberFormat');
  const {parse,example:shown,decimal}=parser(new Intl.NumberFormat(locale));
  a.equal(shown,example);
  for(const input of valid) a.equal(parse(input),.05,input);
  for(const input of invalid) a.equal(parse(input),null,input);
  a.equal(parse('0'),0);
  a.equal(parse('123456789'+decimal+'012345'),123456789.012345);
 });
}

test('long localized paste is validated in full instead of truncated by the control',()=>{
 const field=src.slice(src.indexOf('function renderScenarioCost('),src.indexOf('function renderRiskIncrement('));
 a.doesNotMatch(field,/\.maxLength\s*=|setAttribute\(['"]maxlength/i);
 const formatter=new Intl.NumberFormat('en-US-u-nu-mathbold',{useGrouping:false,minimumFractionDigits:6});
 const parser=vm.runInNewContext(src.slice(end,src.indexOf('function renderScenarioCost('))+'\nscenarioCostNumberFormat');
 const {parse}=parser(formatter),limit='𝟏𝟐𝟑𝟒𝟓𝟔𝟕𝟖𝟗.𝟎𝟏𝟐𝟑𝟒𝟓';
 a.equal(limit.length,31);
 a.equal(parse(limit),123456789.012345);
 a.equal(parse(limit+'𝟔'),null);
 a.equal(parse('𝟏'+limit),null);
 a.equal(parse('0'.repeat(20000)),null);
});
