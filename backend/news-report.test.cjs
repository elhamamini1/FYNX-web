'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const Reader=require('./news-reader.cjs');
const {createPublisher,publicEvidence}=require('./news-publisher.cjs');
const {createDeskReader}=require('./news-desk-reader.cjs');
const {report,eventRows,comparison,benchmarksFor}=require('./news-report.cjs');
const now=Date.parse('2026-12-21T07:00:00Z');
const when=n=>new Date(now+n).toISOString();
const link='https://news.google.com/rss/articles/'+'X'.repeat(40),url='https://example.org/market/test';
const item={link,title:'City transport authority expands rail project in Cornwall',source:'City Journal',pubDate:when(-3600000),edition:'us',category:'all'};
const body='The authority plans to add four stations to the Cornwall rail project. The two new platforms in Cornwall will open next May. The transport authority said the total cost rose to $300 million.';
const desc='The transport authority awarded a contract to build four more stations in Cornwall.';
const page=(meta='',content='<article><p>'+body+'</p></article>',title=item.title)=>'<html><head><title>'+title+'</title>'+meta+'</head><body><h1>'+title+'</h1>'+content+'</body></html>';
const meta='<meta name="description" content="'+desc+'">';
const fixture=(extra={})=>Reader.createBrief({...item,...extra},{now});

test('visible reporting stays on the exact page and ignores unrelated content',()=>{
  const evidence=publicEvidence(page('','<article><p hidden>Hidden material is never a news source for a report.</p><p>'+body+'</p><aside><p>Other unrelated news stories go in the sidebar.</p></aside><p data-nosnippet>Excluded material belongs outside this article report.</p></article><article><h1>Other news</h1><p>Not an eligible story about the rail project.</p></article>'),item);
  assert.equal(evidence.sourceText,body);
  assert.equal(publicEvidence(page(meta,undefined,'Cornwall wins international sailing trophy'),item),null);
  assert.equal(publicEvidence(page(meta+'<meta property="article:published_time" content="2025-01-01">'),item),null);
});
test('respect snippet and subscription controls, even with embedded body text',()=>{
  for(const flag of ['nosnippet','noindex','max-snippet: 0','max-snippet:50','noarchive']){
    assert.equal(publicEvidence(page(meta),item,{'x-robots-tag':flag}),null);
    assert.equal(publicEvidence(page(meta+'<meta name=robots content="'+flag+'">'),item),null);
  }
  for(const block of ['<div class="paywall"></div>','<script>{"isAccessibleForFree":false}</script>']){
    const value=publicEvidence(page(meta+block),item);
    assert.equal(value.sourceAccess,'public-description');
    assert.equal(value.sourceText,desc);
    assert.equal(publicEvidence(page(block),item),null);
  }
  assert.equal(publicEvidence(page('','<script type="application/ld+json">'+body+'</script>'),item),null);
});
test('verified publisher lookup coalesces, refuses external input and obeys robots before a page read',async()=>{
  const calls=[];
  const run=allow=>createPublisher({clock:()=>now,locate:()=>url,request:async (address,settings)=>{
    assert.equal(settings.redirects,false);calls.push(address);
    const robot=address.endsWith('robots.txt');
    return {status:200,url:address,headers:{'content-type':robot?'text/plain':'text/html'},body:Buffer.from(robot?'User-agent: *\nDisallow: '+(allow?'/other':'/'):page())};
  }});
  const read=run(true);
  assert.equal(await read({...item,link:url}),null);
  assert.equal(await run(false)(item),null);assert.equal(calls.length,1);
  const [a,b]=await Promise.all([read(item),read(item)]);
  assert.equal(a.id,Reader.articleId(link));assert.equal(a.sourceUrl,link);
  assert.equal(a.coverageLevel,'source-text');assert.deepEqual(a,b);assert.deepEqual(await read(item),a);
  assert.equal(calls.length,3);
  assert.equal(await read({...item,title:'Unrelated event on the other side of the country'}),null);
  assert.equal(calls.length,4);
});
test('only a server-owned, recent index entry whose URL hashes to the requested ID can open a section report',async()=>{
  const id=Reader.articleId(url),data={source:'https://www.gdeltproject.org/',fetchedAt:when(-1),reports:[[item.pubDate,item.title,url,'en',id]]};
  let calls=0;
  const lookup=createDeskReader({clock:()=>now,load:async desk=>{calls++;assert.equal(desk,'technology');return data;}});
  await assert.rejects(lookup('../other',id,'us'),{status:400});assert.equal(calls,0);
  const hit=await lookup('technology',id,'us');assert.equal(hit.article.sourceUrl,url);
  data.reports[0][2]=url+'/wrong';await assert.rejects(lookup('technology',id,'us'),{status:404});
  data.reports[0][2]=url;data.reports[0][0]=when(-8*86400000);await assert.rejects(lookup('technology',id,'us'),{status:404});
});
test('keep the snapshot level, time and instrument distinct from the reported level',()=>{
  const a=fixture({title:'S&P/ASX 200 Rises 0.93% to 8,870.10 as banks gain ground'});
  const pick=benchmarksFor(a.title)[0];
  const chart={symbol:'^AXJO',range:'1mo',price:8875.3,asOf:when(-5000),fetchedAt:when(-1000),source:'Yahoo Finance (delayed)',
    rows:[16,17,18,21].map((d,i)=>({date:'2026-12-'+d,close:[8721.8,8724.4,8788.3,8875.3][i]}))};
  const details=comparison(a,pick,chart,now);
  assert.match(details.text,/0.99%/);assert.match(details.text,/5.20 points above/);
  assert.equal(comparison(a,pick,{...chart,symbol:'ES=F'},now),null);
  assert.equal(comparison(a,pick,{...chart,rows:[...chart.rows].reverse()},now),null);
  assert.equal(comparison(a,pick,{...chart,asOf:when(-5*86400000)},now),null);
  assert.equal(comparison(a,pick,{...chart,price:7000},now),null);
  assert.doesNotMatch(comparison(a,pick,{...chart,asOf:when(-3600001)},now).text,/points above/);
  assert.deepEqual(benchmarksFor('ASX futures after a Wall Street rally'),[]);
  assert.deepEqual(benchmarksFor('A new chip factory opens in Sydney'),[]);
});
test('other coverage is independently credited, recent and substantive, with no broad Wall Street matches',async()=>{
  const article=fixture({title:'S&P 500 futures steady as Wall Street bets on holiday rally'});
  const row={...item,link:url,source:'Evening Post',title:'Nasdaq and S&P 500 futures tick up after gains',description:'S&P 500 futures advanced after technology companies recovered earlier losses on Friday.'};
  const other={...row,link:url+'2',title:'Wall Street sees oil stocks surge ahead of holiday rally'};
  assert.deepEqual(eventRows(article,[other,{...row,pubDate:when(-23*3600000)},{...row,edition:'uk'},row],now),[row]);
  const output=await report(article,{now,pool:[row],expand:async()=>null,getChart:async()=>null});
  assert.equal(output.coverageLevel,'headline-only');assert.equal(output.report.additional[0].source,row.source);
  assert.equal(output.report.additional[0].text,row.description);
  assert.equal(output.summary,article.title);
});
test('optional stalled calls do not hold up or corrupt an issued report',async()=>{
  const article=fixture(),never=()=>new Promise(()=>{}),start=Date.now();
  const output=await report(article,{now,until:start+50,pool:never(),expand:never});
  assert.ok(Date.now()-start<700);assert.equal(output.summary,item.title);
  assert.deepEqual(output.report,{version:1,comparisons:[],additional:[]});
  const wrong=await report(article,{now,expand:async()=>fixture({link:url,description:body})});
  assert.equal(wrong.coverageLevel,'headline-only');
});
test('promotions and unrelated site descriptions cannot become key evidence',()=>{
  assert.equal(publicEvidence(page('<meta name="description" content="Get the latest sport and celebrity headlines in your inbox today.">',''),item),null);
  const evidence=publicEvidence(page('','<article><p>'+body+'</p><p>Stream Cornwall News for free, 24/7, wherever you are.</p></article>'),item);
  assert.equal(evidence.sourceText,body);
});
test('a stalled second publisher cannot discard useful reporting from another source',async()=>{
  const a=fixture();
  const row={...item,source:'Daily Press',title:'Cornwall transport authority starts rail project construction',link:url+'1',description:desc};
  const other={...item,source:'Gazette',title:'Cornwall rail project expands at local station',link:url+'2'};
  const peers=eventRows(a,[other,row],now);
  assert.equal(peers.length,2);
  const output=await report(a,{now,pool:peers,until:Date.now()+700,expand:row=>row.link===other.link?new Promise(()=>{}):null});
  assert.equal(output.report.additional.length,1);assert.equal(output.report.additional[0].source,row.source);
});
test('syndicated coverage can add a credited fact without sending the reader back to the same headline',async()=>{
 const article=fixture(),row={...item,link:url,source:'Second edition',description:desc};
 const output=await report(article,{now,pool:[row],expand:async()=>null,getChart:async()=>null});
 assert.equal(output.report.additional[0].text,desc);assert.equal(output.report.additional[0].source,row.source);
 assert.equal(output.related.length,0);
});
test('only specific company and exchange names add benchmarks',()=>{
 assert.deepEqual(benchmarksFor('Apple farmers report higher prices in Washington'),[]);
 assert.equal(benchmarksFor('Nvidia reveals new chip designs')[0][1],'NVDA');
 assert.equal(benchmarksFor('Tokyo stocks open higher')[0][1],'^N225');
 assert.deepEqual(benchmarksFor('Tokyo opens a new train station'),[]);
});
