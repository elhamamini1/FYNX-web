'use strict';
const Reader=require('./news-reader.cjs');
const base='https://raw.githubusercontent.com/elhamamini1/FYNX-web/world-data/news-';
const day=86400000;
const validDesk=desk=>typeof desk==='string'&&/^[a-z][a-z0-9-]{0,47}$/.test(desk);
function createDeskReader({load=async desk=>JSON.parse((await Reader.boundedFetch(base+desk+'.json',
  {maxBytes:2500000,timeoutMs:1350,accept:'application/json,text/plain'})).text),clock=Date.now}={}){
  const cache=new Map();
  return async function read(desk,id,edition) {
    if(!validDesk(desk)||!/^[a-f0-9]{64}$/.test(id))throw Object.assign(Error('Invalid article selector'),{status:400});
    const now=clock();
    if(!(cache.get(desk)?.until>now)){
      if(cache.size>=8)cache.delete(cache.keys().next().value);
      const task=load(desk).then(data=>{
        const at=Date.parse(data?.fetchedAt);
        if(data?.source!=='https://www.gdeltproject.org/'||!Number.isFinite(at)||at>now+300000||now-at>7*day||
            !Array.isArray(data.reports)||data.reports.length>10000)throw Error('Section index unavailable');
        return data;
      });
      cache.set(desk,{until:now+300000,task});
      task.catch(()=>{if(cache.get(desk)?.task===task)cache.delete(desk);});
    }
    const data=await cache.get(desk).task;
    const row=data.reports.find(r=>Array.isArray(r)&&r[4]===id);
    const [date,title,url,language]=row||[],published=Date.parse(date);
    // Never accept a publisher address, timestamp or headline from the browser.
    if(!row||!['en','es','fr'].includes(language)||Reader.articleId(url)!==id||
        !Number.isFinite(published)||published>now+300000||published<=now-7*day||
        typeof title!=='string'||!title.trim()||title.length>600)
      throw Object.assign(Error('This story is outside the current section.'),{status:404});
    const item={title,source:new URL(url).hostname.replace(/^www\./,''),link:Reader.safeURL(url),category:'all',edition,pubDate:date};
    const article=Reader.createBrief(item,{now});
    const deskPool=[];
    for(const entry of data.reports){
      if(!Array.isArray(entry)||entry[3]!=='en'||Math.abs(Date.parse(entry[0])-published)>12*3600000||
         entry[4]===id||typeof entry[1]!=='string'||entry[1].length>600||!entry[4]||Reader.articleId(entry[2])!==entry[4])continue;
      deskPool.push({title:entry[1],link:entry[2],source:new URL(entry[2]).hostname.replace(/^www\./,''),edition,
        pubDate:entry[0],category:'all',desk,verifiedDesk:true});
      if(deskPool.length===160)break;
    }
    return {deskPool,kind:'article',fetchedAt:data.fetchedAt,freshForMs:300000,article:{...article,desk,language,
      contentExpiresAt:new Date(published+7*day).toISOString()}};
  };
}
module.exports={validDesk,createDeskReader,read:createDeskReader()};
