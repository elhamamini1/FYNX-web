'use strict';
const Reader=require('./news-reader.cjs');
const Publisher=require('./news-publisher.cjs');
const HOUR=3600000;
const series=[
  [/\b(?:S&P\s*\/\s*)?ASX\s*200\b/i,'^AXJO','S&P/ASX 200'],
  [/\bS&P\s*500\b/i,'^GSPC','S&P 500'],
  [/\bNasdaq Composite\b/i,'^IXIC','Nasdaq Composite'],
  [/\b(?:Dow Jones Industrial Average|DJIA)\b/i,'^DJI','Dow Jones Industrial Average'],
  [/\bNikkei(?:\s*225)?\b/i,'^N225','Nikkei 225'],
  [/\bKOSPI\b/i,'^KS11','KOSPI'],
  [/\bHang Seng\b/i,'^HSI','Hang Seng'],
  [/\bFTSE\s*100\b/i,'^FTSE','FTSE 100'],
  [/\bDAX\s*(?:40)?\b/i,'^GDAXI','DAX'],
  [/\b(?:BTC|bitcoin)\b/i,'BTC-USD','Bitcoin'],
  [/\b(?:ETH|ethereum)\b/i,'ETH-USD','Ether']
];
// Only unambiguous company names qualify for an equity comparison.
const companies=[
  [/\b(?:Nvidia|NVDA)\b/i,'NVDA','Nvidia'],
  [/\b(?:Microsoft|MSFT)\b/i,'MSFT','Microsoft'],
  [/\b(?:Tesla|TSLA)\b/i,'TSLA','Tesla'],
  [/\b(?:Broadcom|AVGO)\b/i,'AVGO','Broadcom'],
  [/\b(?:Netflix|NFLX)\b/i,'NFLX','Netflix'],
  [/\b(?:Alphabet Inc\.?|Google|GOOGL)\b/i,'GOOGL','Alphabet Class A'],
  [/\b(?:Amazon\.com|AMZN)\b/i,'AMZN','Amazon'],
  [/\b(?:Meta Platforms|Facebook)\b/i,'META','Meta Platforms'],
  [/\b(?:Apple Inc\.?|AAPL)\b/i,'AAPL','Apple'],
  [/\b(?:Robinhood Markets|NASDAQ:\s*HOOD)\b/i,'HOOD','Robinhood Markets']
];
const referenceGroups=[
  [/\b(?:Asian? (?:equities|stocks|shares|markets)|(?:stocks|shares|markets) in Asia)\b/i,['^N225','^KS11']],
  [/\b(?:stock|index|equity) futures\b/i,['^GSPC'],/\b(?:Wall Street|U\.?S\.?|American)\b/i],
  [/\b(?:crude|oil futures|oil prices?)\b/i,['BZ=F','CL=F']],
  [/\bgold (?:prices?|futures)\b/i,['GC=F']],
  [/\b(?:Tokyo|Japanese|Japan) (?:stocks|shares|equities)\b/i,['^N225']],
  [/\b(?:Seoul|South Korean) (?:stocks|shares|equities)\b/i,['^KS11']]
];
const contracts={'BZ=F':'Brent crude futures','CL=F':'WTI crude futures','GC=F':'Gold futures'};
function benchmarksFor(title){
  const direct=series.filter(([pattern])=>pattern.test(title));
  if(direct.length)return direct.slice(0,2);
  for(const [test,symbols,also] of referenceGroups){
    if(!test.test(title)||also&&!also.test(title))continue;
    return symbols.map(s=>[null,s,contracts[s]||series.find(row=>row[1]===s)[2],true]);
  }
  return companies.filter(([pattern])=>pattern.test(title)).slice(0,2).map(([re,sym,name])=>[re,sym,name,true]);
}
const charts=new Map();
function chart(symbol) {
  const old=charts.get(symbol);
  if(old?.until>Date.now())return old.job;
  const url='https://fynxfinanceworld.vercel.app/fn/market.js?'+new URLSearchParams({op:'chart',symbol,range:'1mo'});
  const job=Reader.boundedFetch(url,{timeoutMs:1200,maxBytes:64000,accept:'application/json'})
    .then(({text})=>JSON.parse(text)).catch(()=>null);
  charts.set(symbol,{job,until:Date.now()+120000});
  return job;
}
const number=n=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const pct=n=>n===0?'was unchanged':(n>0?'rose ':'fell ')+number(Math.abs(n))+'%';
function comparison(article,[,symbol,name,reference],data,now) {
  const published=Date.parse(article.publishedAt),at=Date.parse(data?.asOf),checked=Date.parse(data?.fetchedAt);
  const crypto=symbol.endsWith('-USD');
  if(!data||data.symbol!==symbol||data.range!=='1mo'||data.source!=='Yahoo Finance (delayed)'||
     !Array.isArray(data.rows)||data.rows.length<4||data.rows.length>34||
     ![at,checked,published].every(Number.isFinite)||at>checked+300000||checked>now+300000||
     now-checked>HOUR||now-at>(crypto?1:96)*HOUR||Math.abs(at-published)>96*HOUR||now-published>24*HOUR)return null;
  const rows=data.rows.slice(-4);
  for(const [i,row] of rows.entries()){
    const t=Date.parse(row?.date);
    if(!row||!/^\d{4}-\d\d-\d\d$/.test(row.date)||!Number.isFinite(t)||t>at+86400000||at-t>10*86400000||
       !Number.isFinite(row.close)||row.close<=0||i&&row.date<=rows[i-1].date)return null;
  }
  const [start,,,last]=rows,prior=rows[2],price=last.close;
  if(!Number.isFinite(data.price)||Math.abs(data.price-price)>price*.0005||Math.abs(at-Date.parse(last.date))>36*HOUR)return null;
  const contract=!!contracts[symbol],equity=companies.some(row=>row[1]===symbol);
  if((contract||crypto||equity)&&data.currency!=='USD')return null;
  const unit=crypto||contract||equity?'$':'',one=(price/prior.close-1)*100,three=(price/start.close-1)*100;
  const stamp=date=>new Date(date).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
  const futures=/\bfutures\b/i.test(article.title);
  let text='The '+name+' '+pct(one)+' from '+unit+number(prior.close)+' on '+stamp(prior.date)+' to '+unit+number(price)+' on '+stamp(last.date)+'. ';
  if(crypto||contract||equity)text=text.replace(/^The /,'');
  text+='Over the three sessions since '+stamp(start.date)+', it '+pct(three)+' from '+unit+number(start.close)+'.';
  // Reported index levels and a later vendor snapshot can differ. Show
  // the size of that difference without claiming a correction or catalyst.
  if(!reference&&symbol.startsWith('^')&&!futures&&at>published&&at-published<6*HOUR){
    const suffix=article.title.split(series.find(row=>row[1]===symbol)[0]).at(-1);
    const level=/^\s+(?:rises?|rose|fell|falls?|gains?|gained|drops?|dropped|climbs?|climbed)\s+(?:by\s+)?\d+(?:\.\d+)?%\s+to\s+(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d{3,6}(?:\.\d+)?)(?=\s|$)/i.exec(suffix);
    const quoted=Number(level?.[1].replace(/,/g,'')),gap=price-quoted;
    if(Number.isFinite(quoted)&&Math.abs(gap)>=.01&&Math.abs(gap)<price*.1)
      text+=' The later reading is '+number(Math.abs(gap))+' points '+(gap>0?'above':'below')+' the '+number(quoted)+' level in the headline.';
  }
  if(reference)text='For comparison, '+text.replace(/^The /,'the ');
  if(futures&&symbol.startsWith('^'))text+=' These readings track the underlying cash index. Futures trade on a separate schedule and can move while that market is closed.';
  return {symbol,name,asOf:data.asOf,source:data.source,text,from:start.date,to:last.date,price,previous:prior.close,base:start.close,observations:rows.map(({date,close})=>({date,close}))};
}

// Group reporting only by a specific shared subject, in the same news cycle.
// A common geography or "Wall Street" by itself must never join two stories.
const generic=new Set('rally gains rise rises rising higher lower high low hits drop drops fall falls rallying slide week year today friday monday tuesday wednesday thursday saturday sunday december january global asia asian american amid ahead optimism investors watch bank banks surge tech back focus over near economy outlook update open opens data day forecasts record next plans says announces news report analyst analysts risks forecast profits results earnings share shares revenue first second quarter extends weekly winning addresses industry business unusual company companies billion million president federal national political percentage percent'.split(' '));
const subjects=s=>new Set([...Publisher.words(s)].filter(w=>!generic.has(w)&&!/^\d+$/.test(w))
  .map(w=>w.replace(/^(experiment|environment|government|development)al$/,'$1')));
function eventRows(article,pool,now=Date.now()){
  const stamp=Date.parse(article.publishedAt),wanted=subjects(article.title);
  const named=series.filter(([pattern])=>pattern.test(article.title));
  const session=referenceGroups.slice(0,2).find(([test,,also])=>test.test(article.title)&&(!also||also.test(article.title)));
  const wireKey=row=>Reader.headlineKey({...row,title:row.title.split(/\s+[–|]\s+/)[0]});
  const key=wireKey(article);
  const rows=[],sources=new Set([article.source.toLowerCase()]),titles=new Set();
  for(const row of pool){
    const url=Reader.safeURL(row.link),id=Reader.articleId(url),at=Date.parse(row.pubDate);
    if(!id||!row.source||id===article.id||row.edition!==article.edition||!Reader.isNewsworthy(row)||
       !Number.isFinite(at)||at>now+300000||now-at>24*HOUR||Math.abs(at-stamp)>12*HOUR)continue;
    const title=Reader.titleWithoutPublisher(row),terms=subjects(title);
    const shared=[...terms].filter(w=>wanted.has(w));
    const match=named.some(([pattern])=>pattern.test(title));
    const sameFutures=/\bfutures\b/i.test(article.title)===/\bfutures\b/i.test(title);
    const stockIndex=match&&named.some(([re,sym])=>sym.startsWith('^')&&re.test(title));
    const syndicated=wireKey(row)===key&&wanted.size>=3;
    const namedTopic=shared.filter(w=>/^[a-z]{8,}$/.test(w)).length>=2&&
      shared.some(w=>companies.some(([pattern])=>pattern.test(w)))&&Math.abs(at-stamp)<3*HOUR;
    const substantial=syndicated||namedTopic||shared.length>=3&&shared.length>=Math.min(terms.size,wanted.size)*.45;
    const sameSession=session&&session[0].test(title)&&(!session[2]||session[2].test(title))&&Math.abs(at-stamp)<4*HOUR;
    if(!substantial&&!sameSession&&!(stockIndex&&sameFutures&&Math.abs(at-stamp)<6*HOUR&&
       !/\b(?:forecast|outlook|prediction|202[7-9]|target)\b/i.test(title+' '+article.title)))continue;
    const tier=Reader.editorialTier(row);
    // Prefer a source we can actually quote, then a distinct account. Two
    // syndications with the same headline cannot add independent evidence.
    const hasText=row.description&&Reader.createBrief(row,{now}).coverageLevel!=='headline-only';
    const knownPublisher=Reader.approvedPageURL(row);
    const variation=Publisher.matches(title,article.title)&&Publisher.words(title).size===Publisher.words(article.title).size;
    if(syndicated&&article.coverageLevel!=='headline-only')continue;
    rows.push({row,score:shared.length+(match?3:0)+tier+(hasText?5:0)+(knownPublisher?3:0)-(variation?2:0)-Math.abs(at-stamp)/(12*HOUR)});
  }
  const result=[];
  for(const {row} of rows.sort((a,b)=>b.score-a.score)){
    const source=row.source.toLowerCase(),title=wireKey(row);
    if(titles.has(title)||sources.has(source))continue;
    sources.add(source);titles.add(title);result.push(row);
    if(result.length===3)break;
  }
  return result;
}
function within(job,until,fallback=null){
  let timer;
  return Promise.race([Promise.resolve(job).catch(()=>fallback),new Promise(resolve=>{
    timer=setTimeout(()=>resolve(fallback),Math.max(1,until-Date.now()));
  })]).finally(()=>clearTimeout(timer));
}
async function report(article,{pool=[],expand=Publisher.expand,getChart=chart,until=Date.now()+2900,now=Date.now()}={}) {
  const item={link:article.sourceUrl,title:article.title,pubDate:article.publishedAt,source:article.source,category:article.category,edition:article.edition,verifiedDesk:!!article.desk};
  if(Reader.articleId(item.link)!==article.id||Date.parse(item.pubDate)<=now-7*24*HOUR)return article;
  const benchmarks=benchmarksFor(article.title);
  const context=Promise.all(benchmarks.map(async row=>comparison(article,row,await within(getChart(row[1]),until),now))).then(list=>list.filter(Boolean));
  const primary=article.coverageLevel==='headline-only'&&(!article.language||article.language==='en')?within(expand(item,until),until):null;
  const peers=Promise.resolve(pool).then(rows=>eventRows(article,rows,now)).catch(()=>[]);
  const other=peers.then(async rows=>{
    // Reserve time to return successful peers when one publisher stalls.
    const peerDeadline=until-100;
    const details=await Promise.all(rows.slice(0,3).map(async row=>{
      let detail=Reader.createBrief(row,{now});
      if(detail.coverageLevel==='headline-only'&&peerDeadline-Date.now()>450)
        detail=await within(expand(row,peerDeadline),peerDeadline)||detail;
      if(detail.id!==Reader.articleId(row.link)||detail.sourceUrl!==Reader.safeURL(row.link)||detail.publishedAt!==row.pubDate||detail.source!==row.source||detail.title!==Reader.titleWithoutPublisher(row)||detail.coverageLevel==='headline-only')return null;
      return {id:detail.id,source:detail.source,title:detail.title,text:detail.summary,publishedAt:detail.publishedAt,sourceUrl:detail.sourceUrl};
    }));
    return details.filter(Boolean);
  });
  const [brief,comparisons,more,near]=await Promise.all([primary,within(context,until,[]),within(other,until),within(peers,until,[])]);
  const result={...article};
  if(brief&&brief.id===article.id&&brief.title===article.title&&brief.source===article.source&&brief.sourceUrl===article.sourceUrl&&brief.publishedAt===article.publishedAt){
    for(const k of ['coverageLevel','coverageNote','sourceAccess','summary','keyPoints','terms','numbers','context','intelligence','preparedAt','updatedAt','sources'])result[k]=brief[k];
  }
  const additional=[],known=[result.summary,...result.keyPoints.map(k=>k.text)];
  for(const detail of more||[]){
    if(known.some(s=>Publisher.matches(s,detail.text))||!detail.text||detail.text.length<35)continue;
    additional.push(detail);known.push(detail.text);
    if(additional.length===2)break;
  }
  result.report={version:1,comparisons,additional};
  // A public version of a syndicated item can supply a credited detail
  // without presenting the identical headline as another suggested story.
  result.related=near.filter(row=>!Publisher.matches(article.title,row.title)).map(row=>({articleId:Reader.articleId(row.link),title:Reader.titleWithoutPublisher(row),source:row.source,sourceUrl:row.link,publishedAt:row.pubDate,...(row.desk?{desk:row.desk,edition:row.edition,
    readerUrl:'/news/article?'+new URLSearchParams({desk:row.desk,edition:row.edition,id:Reader.articleId(row.link),category:'all'})}:{readerUrl:Reader.readerUrl(row)})}));
  return result;
}
module.exports={report,within,eventRows,comparison,series,benchmarksFor};
