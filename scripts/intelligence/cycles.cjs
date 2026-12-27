'use strict';
// Cache only aggregate counters. Failed runs never need to write to main.
const fs=require('node:fs');
function next(previous,result,success) {
  const increment = n=>Number.isSafeInteger(n)&&n>=0?n+1:1;
  return {
    failed:success ? 0 : increment(previous.failed),
    empty:success && result?.created===0 ? increment(previous.empty) : 0,
  };
}
if (require.main===module) {
  const read=file=>fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{};
  const [file,report]=process.argv.slice(2);
  const result=read(report);
  const state=next(read(file),result,process.env.RESULT==='success' && Number.isInteger(result.created));
  fs.writeFileSync(file,JSON.stringify(state));
  const message='Intelligence cycles · consecutive failures '+state.failed+' · consecutive successful checks with no new brief '+state.empty;
  console.log((state.failed || state.empty>=3?'::warning::':'')+message);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,message+'\n\n\x60'+JSON.stringify(result)+'\x60\n');
}
module.exports={next};
