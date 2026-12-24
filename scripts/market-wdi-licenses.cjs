'use strict';
// Snapshot only series identifiers with an explicit open license in the WDI metadata.
// Run with node scripts/market-wdi-licenses.cjs to review changes before updating the catalogue.
const fs=require('node:fs');
const base='https://api.worldbank.org/v2/';
async function read(url) {
  const response=await fetch(base+url,{signal:AbortSignal.timeout(45000)});
  if(!response.ok)throw Error('World Bank HTTP '+response.status);
  return response.json();
}
async function build() {
  const [meta,list]=await read('indicator?source=2&format=json&per_page=3000');
  if(+meta.total!==list.length)throw Error('Incomplete WDI list');
  const open=new Set();
  for(let i=0;i<list.length;i+=30){
    const ids=list.slice(i,i+30).map(r=>r.id);
    const data=await read('sources/2/series/'+ids.map(encodeURIComponent).join(';')+'/metadata?format=json');
    for(const item of data.source[0].concept[0].variable){
      if(ids.includes(item.id)&&item.metatype.some(m=>m.id==='License_Type'&&m.value==='CC BY-4.0'))open.add(item.id);
    }
    console.log(i,open.size);
    await new Promise(resolve=>setTimeout(resolve,550));
  }
  if(open.size<800)throw Error('Review incomplete WDI license metadata');
  fs.writeFileSync('assets/config/market-wdi.json',JSON.stringify({verified:new Date().toISOString().slice(0,10),license:'CC BY-4.0',indicators:[...open].sort()},null,2)+'\n');
}
build().catch(e=>{console.error(e.message);process.exitCode=1;});
