#!/usr/bin/env node
'use strict';
const fs=require('node:fs/promises'), path=require('node:path');
const S=require('../assets/js/terminal/situations.js');
const ref=require('../assets/data/world/intel-layers.json');
const read=async(dir,name)=>dir ? fs.readFile(path.join(dir,name+'.json'),'utf8').then(JSON.parse).catch(()=>null) : null;
const write=(dir,name,data)=>fs.writeFile(path.join(dir,name+'.json'),JSON.stringify(data));
async function get(url) {
  const res=await fetch(url,{headers:{'User-Agent':'FYNX Finance World Research (+https://www.fynxfinanceworld.com/contact)'},signal:AbortSignal.timeout(15000)});
  if(!res.ok)throw Error('HTTP '+res.status);
  return res.json();
}
// The FAA ArcGIS service publishes chart boundaries, not activation times.
// Retrieve the two Caribbean views together and keep the source timestamp.
const airspace='https://services6.arcgis.com/ssFJjBXIUyZDrSYZ/arcgis/rest/services/Special_Use_Airspace/FeatureServer/0/query?'+new URLSearchParams({
  where:'1=1',geometry:'-90,3,-58,30',geometryType:'esriGeometryEnvelope',inSR:4326,spatialRel:'esriSpatialRelIntersects',
  outFields:'NAME,TYPE_CODE',outSR:4326,maxAllowableOffset:0.01,geometryPrecision:3,f:'json'
});
function boundaries(response,now){
  if(response?.exceededTransferLimit || !Array.isArray(response?.features))throw Error('Incomplete FAA boundaries');
  const items=[];
  for(const {attributes:a,geometry:g} of response.features) {
    const rings=(g?.rings || []).filter(r=>r.length>=4 && r.every(([x,y])=>Number.isFinite(x) && Number.isFinite(y) && Math.abs(x)<=180 && Math.abs(y)<=90));
    if(a?.NAME && rings.length)items.push({name:String(a.NAME).slice(0,80),code:String(a.TYPE_CODE || '').slice(0,8),rings});
  }
  if(!items.length)throw Error('No usable FAA boundaries');
  return {at:now,items};
}
async function publish(out,prev,getJSON=get,now=Date.now()){
  const [ships,countries,history,oldAir]=await Promise.all([read(out,'ships'),read(out,'countries'),read(prev,'situations'),read(prev,'aviation')]);
  const data=S.observations(ships,countries,ref,history,now);
  try {
    const list=await getJSON('https://tfr.faa.gov/tfrapi/getTfrList');
    if(!Array.isArray(list) || !list.length)throw Error('Missing FAA list');
    const items=list.filter(r=>/^\d\/\d{4}$/.test(r.notam_id) && r.description).map(r=>({
      id:r.notam_id,state:String(r.state || '').slice(0,8),type:String(r.type || '').slice(0,36),title:String(r.description).slice(0,360)}));
    if(!items.length)throw Error('No readable FAA notices');
    data.tfr={at:now,items};
  } catch(e){console.warn('FAA:',e.message); if(history?.tfr)data.tfr={...history.tfr,stale:true};}
  if(history?.sua && now-history.sua.at < 86400000 && !history.sua.stale)data.sua=history.sua;
  else try {data.sua=boundaries(await getJSON(airspace),now);}
  catch(e){console.warn('FAA airspace:',e.message);if(history?.sua)data.sua={...history.sua,stale:true};}
  await write(out,'situations',{version:1,...data});
  // Keep ADSB.lol data and derived counts in a separate, openly published
  // ODbL database. Historical samples retain aggregate counts only.
  try {
    const a=S.air(await getJSON('https://api.adsb.lol/v2/mil'),now);
    if(a.at<oldAir?.at)throw Error('Older aircraft snapshot');
    const values={};
    for(const p of a.aircraft)if(typeof p.alt==='number')for(const k of ['All',p.kind,p.region,p.region+'|'+p.kind])values[k]=(values[k] || 0)+1;
    await write(out,'aviation',{version:1,...a,license:'https://opendatacommons.org/licenses/odbl/1-0/',history:S.append(oldAir?.history,a.at,values,now+60000)});
  } catch(e){console.warn('ADSB.lol:',e.message);if(oldAir)await write(out,'aviation',{...oldAir,stale:true});}
}
if(require.main===module)publish(...process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={publish,boundaries};
