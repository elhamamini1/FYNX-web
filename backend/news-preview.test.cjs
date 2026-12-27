'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {publicResponse,preview}=require('./news-preview.cjs');
const {createBrief}=require('./news-reader.cjs');
const {memberArticle,_test:api}=require('./market-feed');
const {coverage}=require('./reader-context.cjs');
const present=require('./news-presentation.cjs');
const full=createBrief({title:'Manufacturing figures announced',link:'https://www.cnbc.com/fixture/manufacturing',source:'CNBC',
  pubDate:new Date(Date.now()-3600000).toISOString(),category:'all',edition:'us',
  description:'Manufacturing output increased by 5 percent this quarter. Shipments totaled 8,000 in the prior quarter. Management plans to update analysts on Friday.'});
const item={...full,report:{version:1,comparisons:[{name:'Sample observation',asOf:full.preparedAt,text:'Member chart'}],additional:[{source:'Fixture',text:'Member comparison'}]},private:'Internal draft'};
test('limited public evidence and no paid fragments in the article, feed or nested reader',()=>{
 const response=publicResponse({article:item}).article;
 const feed=publicResponse({items:[{title:item.title,reader:item}]}).items[0];
 assert.match(response.summary,/5 percent/);assert.match(response.keyPoints[0].text,/8,000/);
 assert.doesNotMatch(JSON.stringify({response,feed}),/Friday|Member chart|Member comparison|Internal draft/);
 assert.equal(response.memberDetails.points,1);assert.equal(response.memberDetails.comparisons.length,1);
 assert.match(item.keyPoints[1].text,/Friday/);
 const limited=preview({...item,coverageLevel:'headline-only'});
 assert.equal(limited.summary,item.title);assert.deepEqual(limited.keyPoints,[]);
});
test('authenticated coverage obtains only server-owned material and rejects URL selectors',async t=>{
 const oldFetch=global.fetch;
 const images=require('./news-images.cjs'),enrich=images.enrich;
 t.after(()=>{images.enrich=enrich;});images.enrich=async rows=>rows;
 t.after(()=>{global.fetch=oldFetch;api.articleRecords.clear();});
 global.fetch=async()=>{throw Error('Offline fixture');};
 const article={title:item.title,link:item.sourceUrl,pubDate:item.publishedAt,category:'all',edition:'us',source:item.source,
  description:[item.summary,...item.keyPoints.map(p=>p.text)].join(' ')};
 api.articleRecords.set('us:all::'+item.id,{item:article,seenAt:Date.now()});
 const result=await coverage({id:item.id,edition:'us',category:'all',previewVersion:1,symbol:null,desk:null,title:'Client claim',url:'https://untrusted.example/'});
 assert.equal(result.article?.sourceUrl,item.sourceUrl);assert.equal(result.article.title,item.title);
 assert.match(JSON.stringify(result.article),/Friday/);
 assert.equal(await memberArticle({id:'https://untrusted.example/'}),null);
});
test('replaying old caches preserves article identity and separates original, revision and retrieval',()=>{
 const now=Date.parse('2026-12-27T00:00:00Z');
 const xml='<feed><entry><title>New policy announcement from a central bank</title><published>2026-12-26T04:00:00Z</published><updated>2026-12-26T05:00:00Z</updated><link href="https://example.org/announcement"/></entry></feed>';
 const parsed=api.parseFeed(xml,now,{})[0],brief=preview(createBrief(parsed,{now}));
 assert.equal(brief.publishedAt,'2026-12-26T04:00:00.000Z');
 assert.equal(brief.editorialUpdatedAt,'2026-12-26T05:00:00.000Z');
 assert.equal(brief.preparedAt,new Date(now).toISOString());
});
test('the browser and standalone service apply identical projections',()=>{
 const browser=require('../assets/js/content-relevance.js');
 for(const title of ['APTOPIX Policy event','Casino operator reports record quarterly earnings','Coupon code for sign-up bonus']){
  const input={title,imageOrigin:'publisher-preview',imageUrl:'https://cdn.example/photo.jpg'};
  assert.deepEqual(present(input),browser.present(input));
 }
});
test('legacy outer feed fields cannot bypass preview or serialize private report contents',()=>{
 const mixed={...item,link:item.sourceUrl,pubDate:item.publishedAt,reader:item,private:'Internal draft'};
 const shown=publicResponse({items:[mixed]}).items[0];
 assert.equal(shown.link,mixed.link);
 assert.match(shown.reader.summary,/5 percent/);
 assert.doesNotMatch(JSON.stringify(shown),/Friday|Member chart|Member comparison|Internal draft/);
});
test('publisher photos survive while a graphic reused across unrelated stories becomes a text card',()=>{
 // Shape and proportions of the live feed on 27 December 2026: link previews have no credit field.
 const row=(n,url)=>({id:String(n),title:'Distinct market report number '+n,source:'Publisher '+n,imageOrigin:'publisher-preview',imageUrl:url,imageStatus:'available'});
 const own=Array.from({length:20},(_,n)=>row(n,'https://img.example/?v='+n));
 const logo=Array.from({length:4},(_,n)=>row(100+n,'https://img.example/?v=logo'));
 const pair=[row(200,'https://img.example/?v=pair'),row(201,'https://img.example/?v=pair')];
 const items=publicResponse({items:[...own,...logo,...pair]}).items;
 assert.equal(items.length,26,'every story stays in the feed');
 assert.equal(items.filter(i=>i.imageUrl).length,22);
 assert.ok(items.filter(i=>i.title.includes('number 10')&&/number 10[0-3]$/.test(i.title)).every(i=>!i.imageUrl&&i.reviewReason==='repeated-graphic'));
});
