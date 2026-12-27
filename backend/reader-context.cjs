'use strict';
// Research from FYNX's own publication snapshot. Never dereference a reader URL
// or treat a headline or a related market move as proof of a causal link.
const INDEX='https://www.fynxfinanceworld.com/intelligence/data/articles.json';
const stops=new Set('about above after ahead amid among april august before below could december first friday from have into july june just last latest monday more news november october over september share shares should stock stocks sunday than that their this thursday today tuesday wednesday what when where which will with year your'.split(' '));
const tokens=s=>new Set((String(s||'').toLowerCase().match(/[a-z]{4,}/g)||[]).filter(w=>!stops.has(w)));
function analyze(rows,{title,id},now=Date.now()){
 const words=tokens(String(title||'').slice(0,600)), observations=new Map(),links=[];
 for(const row of rows){
  if(!row||!/^[a-z0-9-]{1,250}$/.test(row.slug)||typeof row.headline!=='string')continue;
  const at=Date.parse(row.publishedAt);
  if(!Number.isFinite(at)||at>now+300000||now-at>14*86400000)continue;
  const exact=typeof id==='string'&&/^[0-9a-f]{64}$/.test(id)&&row.articleIds?.includes(id);
  const shared=[...tokens(row.headline)].filter(w=>words.has(w)).length;
  if(exact||shared>=2)links.push({slug:row.slug,title:row.headline,at,score:exact?1000:shared});
  for(const q of row.stats||[]){
   const time=Date.parse(q.asOf);
   if(!Number.isFinite(time)||time>now+300000||now-time>5*86400000||q.stale||q.unit!=='%'||!Number.isFinite(q.day)||!Number.isFinite(q.m1)||!q.symbol||!q.name||!q.source)continue;
   const old=observations.get(q.symbol);
   if(old&&old.time>=time)continue;
   observations.set(q.symbol,{name:q.name,time,day:q.day,month:q.m1,source:q.source});
  }
 }
 const markets=[...observations.values()].sort((a,b)=>Math.abs(b.day)-Math.abs(a.day)).slice(0,4);
 return {markets,links:links.sort((a,b)=>b.score-a.score||b.at-a.at).slice(0,3)};
}
let cache;
async function coverage(data){
 // The caller has already authenticated and verified reading access.
 // Independent research failures must not discard a verified member brief.
 const article=data.previewVersion===1 ?
   require('./market-feed').memberArticle(data).catch(()=>null) : null;
 const now=Date.now();
 if(!cache||now-cache.at>300000){
  try{
   const response=await fetch(INDEX,{signal:AbortSignal.timeout(4000)});
   if(!response.ok)throw Error();
   const payload=await response.json();
   if(!Array.isArray(payload.articles)||payload.articles.length>2000)throw Error();
   cache={at:now,rows:payload.articles};
  }catch{ /* Access to the source brief does not depend on this comparison. */ }
 }
 return {...analyze(cache?.rows||[],data,now),...(article?{article:await article}:{})};
}
module.exports={analyze,coverage};
