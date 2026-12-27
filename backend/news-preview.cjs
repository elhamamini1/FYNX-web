'use strict';
// Projection at the final network boundary. The verified internal record and
// its original timestamps remain available to the authenticated reader.
const present=require('./news-presentation.cjs');
const fields=(row,keys)=>Object.fromEntries(keys.filter(k=>row[k]!==undefined).map(k=>[k,row[k]]));
const identity=['id','title','originalTitle','source','sourceUrl','publisherURL','publishedAt','preparedAt','updatedAt',
  'editorialUpdatedAt','edition','language','desk','category','editorialType','coverageLevel','coverageNote',
  'sourceAccess','method','schemaVersion','isCurrent','contentExpiresAt','readerUrl','reportingType','photoCaption',
  'reviewReason','recommend','imageUrl','imageError','imageWidth','imageHeight','imageOrigin','imageStatus',
  'imageCheckedAt','imageCredit','imageKind','imageProvider','imageProviderURL','imagePhotographerURL'];
const pointText=p=>typeof p?.text==='string'?p.text.trim():'';
function preview(input){
  const row=present(input);
  const limited=row.coverageLevel==='headline-only'||row.reportingType==='Photo';
  const points=limited?[]:(row.keyPoints||[]).filter(p=>pointText(p)&&pointText(p)!==row.summary);
  const report=row.report?.version===1?row.report:null;
  const comparisons=report?.comparisons||[],additional=report?.additional||[];
  const detail=points.find(p=>/\d/.test(p.text))||points[0];
  const result={...fields(row,identity),previewVersion:1,summary:limited?row.title:row.summary,
    keyPoints:detail?[{text:pointText(detail)}]:[],questions:[],terms:[],numbers:[],context:[],
    related:(row.related||[]).map(present).filter(r=>r.recommend).slice(0,5)
      .map(r=>fields(r,['articleId','title','source','sourceUrl','readerUrl','publishedAt','desk','edition'])),
    memberDetails:{points:Math.max(0,points.length-1),reports:additional.length,
      comparisons:comparisons.map(r=>({name:r.name,asOf:r.asOf})),terms:limited?[]:(row.terms||[]).map(t=>t.term)}};
  if(limited)result.coverageLevel='headline-only';
  // Preserve the report marker for the refresh/revision state machine.
  if(report)result.report={version:1};
  if(row.image)result.image=fields(row.image,['articleID','url','sourceURL','source','credit','license','licenseURL','expiresAt','width','height','kind','caption','sourcePage','alt']);
  return result;
}
// One image on three or more differently titled stories is a masthead logo or a
// banner, not a picture of any of them. Those stories get the text card instead.
function markShared(items){
  const titles=new Map(), key=row=>row.imageUrl||row.reader?.imageUrl||null;
  for(const row of items){const k=key(row);if(k)titles.set(k,(titles.get(k)||new Set()).add(String(row.title||'').trim().toLowerCase()));}
  return items.map(row=>(titles.get(key(row))?.size||0)>=3?{...row,imageShared:true}:row);
}
function publicResponse(data){
  if(data.article)return {...data,article:preview(data.article)};
  if(!Array.isArray(data.items))return data;
  const items=markShared(data.items).map(present).filter(r=>r.recommend).map(row=>{
    const reader=row.reader&&preview({...row.reader,...fields(row,['imageError','imageCredit','publisherURL','photoCaption','reviewReason'])});
    // Older caches can contain full reader fields at either level. Only pass
    // public feed identifiers, attribution and presentation metadata through.
    const card=fields(row,[...identity,'articleId','pubDate','url','link','kind','via','symbol','symbols',
      'sourceFetchedAt','sourceCached','sourceName','topic','topics','syndicated','sourceId','guid',
      'ticker','country','provider','region','languageCode','resolvedUrl','canonicalUrl','originalUrl']);
    if(reader?.image)card.image=reader.image;
    return {...card,...(reader?{reader}:{}),summary:reader?.summary||'',description:''};
  });
  return {...data,items,publishedAt:items[0]?.publishedAt||items[0]?.pubDate||null};
}
module.exports={publicResponse,preview,markShared};
