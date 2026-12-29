/* Public, dated agency data only. Imported files and user preferences never enter the research context. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object' && module.exports) module.exports=api;
  else root.FynxEconomics=api;
})(globalThis,function(){
  'use strict';
  const DAY=86400000;
  const ages={Daily:8,Weekly:24,Monthly:95,Quarterly:200};
  const isOld=(s,now=Date.now())=>Boolean(s.stale) || !Number.isFinite(Date.parse(s.retrieved))
    || now-Date.parse(s.retrieved)>72*3600000 || now-Date.parse(s.data.at(-1)[0])>ages[s.frequency]*DAY;
  function official(url) {
    try {
      const u=new URL(url);
      return u.protocol==='https:' && !u.username && !u.password && /(^|\.)(bls\.gov|treasury\.gov|federalreserve\.gov|newyorkfed\.org|bea\.gov|census\.gov|doleta\.gov|dol\.gov|eia\.gov|fhfa\.gov)$/.test(u.hostname);
    } catch { return false; }
  }
  function prepare(doc, now=Date.now()) {
    const today=new Date(Math.min(now,Number.isFinite(Date.parse(doc?.generatedAt))?Date.parse(doc.generatedAt):now)).toISOString().slice(0,10);
    const valid=(row,i,rows)=>{
      if(!Array.isArray(row)||row.length!==2 || typeof row[0]!=='string')return false;
      const [d,v]=row;
      return d<=today && /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) &&
      new Date(d).toISOString().slice(0,10)===d && Number.isFinite(v) && (!i || rows[i-1][0]<d);
    };
    const list=[];
    for(const s of Object.values(doc?.series || {})) {
      if(!s || typeof s.id!=='string' || !official(s.url) || !Object.hasOwn(ages,s.frequency) || !/^[a-z0-9-]+$/i.test(s.id) ||
         !Array.isArray(s.data) || s.data.length<2 || !s.data.every(valid)) continue;
      const backfill=official(s.backfill?.url) && Array.isArray(s.backfill.data) && s.backfill.data.every(valid) ? s.backfill : null;
      const prior=backfill ? backfill.data.filter(([d])=>d<s.data[0][0]) : [];
      list.push({...s,revisions:Array.isArray(s.revisions)?s.revisions.filter(r=>r && Number.isFinite(r.from)&&Number.isFinite(r.to)&&Number.isFinite(Date.parse(r.seen))&&Number.isFinite(Date.parse(r.date))):[],stale:Boolean(doc.stale || s.stale),backfill:prior.length ? {...backfill,through:prior.at(-1)[0]} : null,
        data:prior.concat(s.data)});
    }
    return list;
  }
  function notice(s) {
    if(s.url.includes('bls.gov/'))return 'BLS.gov cannot vouch for the data or analyses derived from these data after the data have been retrieved from BLS.gov.';
    if(s.url.includes('newyorkfed.org/'))return 'The '+s.name+' is subject to the Terms of Use posted at newyorkfed.org. The New York Fed is not responsible for publication of the '+s.name+' by FYNX, does not sanction or endorse any particular republication, and has no liability for your use.';
    return '';
  }
  function change(s,mode) {
    if(mode!=='delta' && mode!=='year') return s;
    if(mode==='year'&&!['Monthly','Quarterly'].includes(s.frequency))return {...s,data:[]};
    const months=mode==='year'?12:s.frequency==='Quarterly'?3:1;
    const values=new Map(s.data), data=[];
    for(let i=1;i<s.data.length;i++){
      const [date,v]=s.data[i], t=new Date(date);
      if(s.frequency==='Weekly') t.setUTCDate(t.getUTCDate()-7);
      else t.setUTCMonth(t.getUTCMonth()-months);
      const prev=s.frequency==='Daily'?s.data[i-1][1]:values.get(t.toISOString().slice(0,10));
      if(Number.isFinite(prev) && (mode!=='year'||prev>0))
        data.push([date,mode==='year'?(v/prev-1)*100:v-prev]);
    }
    return {...s,data};
  }
  const periods={crisis:['2007-01-01','2010-12-31'],pandemic:['2019-01-01','2021-12-31']};
  function windowed(lines,range) {
    if(Object.hasOwn(periods,range)){
      const [start,end]=periods[range];
      return lines.map(l=>({...l,data:l.data.filter(([d])=>d>=start&&d<=end)}));
    }
    if(!['1','3','5'].includes(range) || lines.some(l=>!l.data.length))return lines;
    const date=new Date(lines.map(l=>l.data.at(-1)[0]).sort()[0]);
    date.setUTCFullYear(date.getUTCFullYear()-Number(range));
    const since=date.toISOString().slice(0,10);
    return lines.map(l=>({...l,data:l.data.filter(([d])=>d>=since)}));
  }
  // Exact dates at equal frequency. At mixed frequencies use the final
  // observation in each shared month or quarter, never a forward fill.
  function align(items,mode,range,C){
    const mixed=items.some(s=>s.frequency!==items[0].frequency ||
      (s.frequency==='Weekly' && new Date(s.data.at(-1)[0]).getUTCDay()!==new Date(items[0].data.at(-1)[0]).getUTCDay()));
    const quarter=items.some(s=>s.frequency==='Quarterly');
    const lines=windowed(items.map(s=>change(s,mode)),range);
    const grouped=lines.map(line=>{
      const dates=new Map(), values=new Map();
      for(const [d,v] of line.data){
        const bucket=!mixed ? d : quarter ? d.slice(0,5)+String(1+3*Math.floor((Number(d.slice(5,7))-1)/3)).padStart(2,'0')+'-01' : d.slice(0,7)+'-01';
        values.set(bucket,v); dates.set(bucket,d);
      }
      return {...line,data:[...values],dates};
    });
    const common=C.common(grouped,mode==='index'?'index':'level');
    const bucket=mixed?(quarter?'quarter':'month'):'';
    if(mode!=='standard')return {lines:common,bucket};
    const normalized=[];
    for(const series of common){
      const mean=series.data.reduce((sum,r)=>sum+r[1],0)/series.data.length;
      const sd=Math.sqrt(series.data.reduce((sum,r)=>sum+(r[1]-mean)**2,0)/series.data.length);
      if(!sd || !Number.isFinite(sd))return {lines:[],bucket};
      normalized.push({...series,data:series.data.map(([date,value])=>[date,(value-mean)/sd])});
    }
    return {lines:normalized,bucket};
  }
  function exportData(items,lines,unit,mode,bucket,now=Date.now()){
    const rows=[];
    for(const [index,l] of lines.entries()){
      const original=items[index];
      const old=isOld(original,now);
      for(const [period,value] of l.data){
        const date=l.dates.get(period);
        const origin=original.backfill && date<=original.backfill.through?original.backfill:original;
        const stale=old||origin.stale||now-Date.parse(origin.retrieved)>72*3600000;
        rows.push({period,date,id:l.id,series:l.name,mode,unit,value,frequency:l.frequency,
          source:origin.source,url:origin.url,retrieved:origin.retrieved,status:stale?'Older snapshot':'Published snapshot',notice:notice(origin)});
      }
    }
    return {alignment:bucket||'date',observations:rows};
  }
  function observation(s){
    const [date,value]=s.data.at(-1);
    return {date,value,revision:s.revisions?.[0]?.seen || ''};
  }
  function updated(s,saved){
    const last=observation(s);
    return !!saved && !s.stale && (last.date>saved.date || (last.date===saved.date &&
      (last.value!==saved.value || last.revision>(saved.revision||''))));
  }
  function cited(answer,facts) {
    if(typeof answer!=='string' || answer.length>1600 || /https?:|\b(?:buy|sell|hold|guaranteed)\b/i.test(answer))return false;
    const refs=[...answer.matchAll(/\[(\d+)\]/g)].map(m=>Number(m[1]));
    if(!refs.length || refs.some(n=>!facts[n-1]))return false;
    const numbers=text=>text.replace(/\[\d+\]/g,'').match(/[+−-]?\d[\d,]*(?:\.\d+)?%?/g)||[];
    const allowed=new Set(refs.flatMap(n=>numbers(facts[n-1])));
    return numbers(answer).every(n=>allowed.has(n));
  }
  return {align,change,exportData,isOld,official,prepare,notice,observation,updated,cited};
});
