'use strict';
// EDGAR master indexes are public. Store only typed filing metadata, never document bodies.
const {promises:fs}=require('node:fs'),path=require('node:path'),{gunzipSync,gzipSync}=require('node:zlib');
const agent='FYNX Finance World Research (+https://www.fynxfinanceworld.com/contact)';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function parse(text,key) {
  const names=[],ids=new Map(),lines=[];
  for(const line of text.split(/\r?\n/)) {
    const [cik,name,form,day,file]=line.split('|');
    if(!/^\d{1,10}$/.test(cik)||!name||!form||!/^\d{4}-\d\d-\d\d$/.test(day))continue;
    const acc=/^edgar\/data\/(\d+)\/(\d{10}-\d\d-\d{6})\.txt$/.exec(file);
    if(!acc||+acc[1]!==+cik||day.slice(0,4)+'Q'+Math.ceil(+day.slice(5,7)/3)!==key)continue;
    const id=cik+'|'+name;
    if(!ids.has(id)) {ids.set(id,names.length);names.push([+cik,name]);}
    lines.push(ids.get(id)+'|'+form+'|'+day+'|'+acc[2]);
  }
  if(!lines.length)throw Error('No valid records');
  return {names,rows:lines.join('\n'),count:lines.length};
}
async function build(dir,now) {
  await fs.mkdir(dir,{recursive:true});
  let manifest={quarters:{}};
  const location=path.join(dir,'manifest.json');
  try{manifest=JSON.parse(await fs.readFile(location));}catch{}
  const quarter=now.getUTCFullYear()*4+Math.floor(now.getUTCMonth()/3);
  const keys=Array.from({length:quarter-2001*4+1},(_,i)=>Math.floor((quarter-i)/4)+'Q'+((quarter-i)%4+1));
  for(const [i,key] of keys.entries()) {
    const file=path.join(dir,key+'.json.gz'),old=manifest.quarters[key];
    if(i>1&&old&&await fs.stat(file).then(s=>s.size===old.bytes).catch(()=>false))continue;
    const url='https://www.sec.gov/Archives/edgar/full-index/'+key.slice(0,4)+'/QTR'+key.at(-1)+'/master.gz';
    for(let attempt=1;attempt<=3;attempt++) {
      await wait(1200*attempt);
      try{
        const r=await fetch(url,{headers:{'User-Agent':agent},signal:AbortSignal.timeout(42000)});
        if(r.status===403||r.status===429)throw Error('SEC requested a pause. HTTP '+r.status);
        if(!r.ok)throw Error('HTTP '+r.status);
        const raw=gunzipSync(new Uint8Array(await r.arrayBuffer()),{maxOutputLength:100000000});
        const text=new TextDecoder('windows-1252').decode(raw);
        const data=parse(text,key);
        if((i>1&&data.count<20000)||(old&&data.count<old.count*.98))throw Error('Unexpectedly short index');
        const blob=gzipSync(JSON.stringify({names:data.names,rows:data.rows}));
        await fs.writeFile(file,blob);
        manifest.quarters[key]={count:data.count,bytes:blob.length,url,asOf:/Last Data Received:\s*([A-Za-z]+ \d+, \d{4})/.exec(Buffer.from(text.slice(0,2048)).toString())?.[1]||null};
        await fs.writeFile(location,JSON.stringify(manifest)+'\n');
        console.log(key,data.count,blob.length);
        break;
      }catch(e){
        console.warn(key,e.message);
        if(e.message.includes('pause'))throw e;
        if(attempt===3&&(old||i>0))process.exitCode=1;
      }
    }
  }
}
if(require.main===module)build(process.argv[2],new Date()).catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={parse};
