'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const fs=require('node:fs'),path=require('node:path');
const base=process.env.NEWS_BASE||path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(base,file),'utf8');
const R=require(path.join(base,'assets/js/content-relevance.js'));
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const clips=[
  ['MLB Lockout Threatens 2027 Baseball Season',false,true],
  ['MLB players rally to share their plans',false,true],
  ['MLB lockout threatens $400 million in broadcast revenue',true,true],
  ['Movie star shares behind-the-scenes footage',false,false],
  ['Nasdaq stocks rally after quarterly earnings',true,false],
  ['Casino operator reports record quarterly earnings',true,false]
];
test('market videos require a financial connection, independent of the channel',async t=>{
  const dom=new JSDOM(read('video.html'),{url:'https://example.vercel.app/video',runScripts:'outside-only'});
  const w=dom.window,d=w.document;
  t.after(()=>w.close());
  const items=clips.map(([title],i)=>({id:'VoLeqPMZbU'+i,title,publishedAt:new Date().toISOString(),publisher:'Market channel'}));
  w.matchMedia=()=>({matches:true,addEventListener(){}});
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.fetch=async url=>({ok:true,json:async()=>({items:String(url).includes('live')?[]:items,fetchedAt:new Date().toISOString()})});
  w.eval(read('assets/js/content-relevance.js'));
  w.eval(read('assets/js/fx-desks.js'));
  for(let i=0;i<6;i++)await tick();
  const chip=label=>[...d.querySelectorAll('.fxv-chip')].find(x=>x.textContent===label);
  for(const [topic,col] of [['Markets',1],['Sports',2]]){
    assert.ok(chip(topic));chip(topic).click();
    const labels=Array.from(d.querySelectorAll('[data-video-results] .fxv-title'),x=>x.textContent);
    console.log(topic,labels.length,'inappropriate',labels.filter(s=>!clips.find(r=>r[0]===s)[col]).length);
    assert.deepEqual(labels.sort(),clips.filter(row=>row[col]).map(row=>row[0]).sort());
  }
  chip('All').click();d.querySelector('[data-video-search]').value='MLB Lockout';
  d.querySelector('[data-video-form]').dispatchEvent(new w.Event('submit',{cancelable:true}));
  assert.match(d.querySelector('[data-video-results]').textContent,/2027 Baseball Season/);
});
test('cached photo repair is non-destructive, idempotent and does not reject a casino business story',()=>{
  const original={title:'APTOPIX Federal Reserve Warsh',imageUrl:'https://example.com/photo.jpg',source:'Publisher'};
  const item=R.present(original);
  assert.match(item.title,/^Photo · Federal Reserve Warsh/);assert.equal(item.imageUrl,null);
  assert.equal(item.originalTitle,original.title);assert.deepEqual(R.present(item),item);
  assert.ok(original.imageUrl);assert.equal(R.present({...original,title:'Casino operator reports earnings',imageOrigin:'publisher-preview'}).imageUrl,null);
  assert.ok(R.present({...original,title:'Casino operator reports earnings',imageOrigin:'feed'}).imageUrl);
  assert.equal(R.present({...original,title:'Claim casino bonus with promo code WIN'}).recommend,false);
  assert.equal(R.present({...original,title:'Concert highlights',imageUrl:'https://cdn.example.com/bonus-casino-banner.png'}).imageUrl,null);
});
const article={id:'e'.repeat(64),title:'Auto supplier reports results',source:'CNBC',sourceUrl:'https://www.cnbc.com/fixture/auto-report.html',edition:'us',category:'all',
  publishedAt:new Date(Date.now()-3600000).toISOString(),preparedAt:new Date().toISOString(),coverageLevel:'publisher-excerpt',
  summary:'The supplier increased quarterly output by 5 percent as demand recovered.',keyPoints:[{text:'It shipped 8,000 vehicles in the previous quarter.'},{text:'Management plans to update analysts on Friday.'}]};
test('a public reader supplies credit, source and evidence through sign-in and revocation',async t=>{
  const url='https://example.org/news/article?id='+article.id+'&edition=us&category=all';
  const dom=new JSDOM(read('news/article.html'),{url,runScripts:'outside-only'}),w=dom.window;
  const q=s=>w.document.querySelector(s);
  t.after(()=>w.close());
  let change,requests=0;
  const guest={signedIn:false};
  w.FYNXPlan={ready:async()=>guest,onChange:cb=>change=cb,server:async()=>{requests++;return {links:[]};}};
  w.FYNXNewsReaderData={getCachedArticle:()=>null,loadArticle:async()=>article};
  for(const file of ['content-relevance','membership','news-reader'])w.eval(read('assets/js/'+file+'.js'));
  await tick();
  console.log('Guest preview',!!q('[data-reader-preview]'),'Original',!!q('[data-reader-original]'));
  assert.equal(q('[data-reader-original]')?.href,article.sourceUrl);
  assert.match(q('[data-reader-preview]').textContent,/5 percent/);
  assert.doesNotMatch(q('[data-reader-preview]').textContent,/Friday/);
  assert.equal(q('[data-reader-loaded]').hidden,true);assert.equal(requests,0);
  assert.equal(q('.member-offers'),null);assert.equal(q('[data-member-brief]').querySelectorAll('a[href^="/pro"]').length,1);
  change({signedIn:true,uid:'test',verified:true,tier:'free',access:{}});
  assert.equal(requests,0);
  for(const tier of ['starter','plus','pro']){
    change({signedIn:true,uid:'test',verified:true,tier,access:{reading:true}});await tick();
    assert.equal(q('[data-reader-loaded]').hidden,false);
    assert.match(q('[data-reader-loaded]').textContent,/Friday/);
    change(guest);
    assert.equal(q('[data-reader-loaded]').hidden,true);
    assert.doesNotMatch(q('[data-reader-loaded]').textContent,/Friday/);
  }
  assert.equal(requests,3);
});
test('a licensed earnings photo with a casino subject survives, a promotional banner does not',()=>{
 const photo={title:'Casino operator posts earnings',image:{url:'https://example.org/casino-hotel.jpg',licenseURL:'https://example.org/license',credit:'Fixture'},imageCredit:'Fixture',imageOrigin:'publisher-preview'};
 assert.equal(R.present(photo).image?.url,photo.image.url);
 assert.equal(R.present({...photo,image:{...photo.image,alt:'Claim your bonus banner'}}).image,null);
});

test('a saved story outside the recent edition is reachable in the archive, including on Back',async t=>{
  const key='fynx_intel_saved_v1', saved={id:'a'.repeat(12),url:'/intelligence/older-story/'};
  async function listing(url,archive) {
    const filter=archive?'':'<button data-intel-filter="all">All</button><button data-intel-filter="saved">Saved</button><a href="/intelligence/archive/">Archive</a>';
    const old=archive?'<li data-intel-item data-search="older story"><a href="'+saved.url+'">Older</a></li>':'';
    const dom=new JSDOM('<label><input data-intel-search></label>'+filter+'<p data-intel-count></p><p data-intel-empty hidden>No results</p>'+
      '<ol><li data-intel-item data-search="new story"><a href="/intelligence/new-story/">New</a></li>'+old+'</ol>',{url,runScripts:'outside-only'});
    const w=dom.window;
    t.after(()=>w.close());
    w.localStorage.setItem(key,JSON.stringify([saved]));
    await tick();
    w.eval(read('assets/js/intelligence.js'));
    return w;
  }
  const hub=await listing('https://example.org/intelligence/?class=saved&q=older',false);
  const link=hub.document.querySelector('[data-intel-empty] a');
  assert.equal(link.href,'https://example.org/intelligence/archive/?class=saved&q=older');
  const archive=await listing(link.href,true), d=archive.document;
  assert.equal(d.querySelector('[aria-pressed=true]').textContent,'Saved');
  assert.equal(d.querySelector('li:not([hidden]) a').pathname,saved.url);
  assert.equal(d.querySelector('[data-intel-count]').textContent,'1 story matching “older”');
  const changes=new archive.MutationObserver(()=>{});
  changes.observe(d.querySelector('ol'),{subtree:true,attributes:true,attributeFilter:['hidden']});
  d.querySelector('input').dispatchEvent(new archive.Event('input'));
  assert.equal(changes.takeRecords().length,0,'An unchanged query must not rewrite every hidden story');
  archive.localStorage.removeItem(key);
  archive.dispatchEvent(new archive.PageTransitionEvent('pageshow',{persisted:true}));
  assert.equal(d.querySelectorAll('li:not([hidden])').length,0);
  d.querySelector('input').value='';
  d.querySelector('[data-intel-filter=all]').click();
  assert.equal(d.querySelectorAll('li:not([hidden])').length,2);
  assert.equal(archive.location.search,'');
});

test('Opinion restores a shared topic and keeps keys, focus, URL and panel in sync',async t=>{
  const dom=new JSDOM(read('opinion.html'),{url:'https://example.org/opinion?topic=culture',runScripts:'outside-only'});
  const w=dom.window,d=w.document;
  t.after(()=>w.close());
  w.fetch=async()=>({ok:false});
  w.eval(read('assets/js/fx-desks.js'));
  await tick();
  const selected=()=>d.querySelector('.fxo-tab[aria-selected=true]');
  assert.equal(selected().textContent,'Culture');
  for(const [key,topic,param] of [['ArrowLeft','Technology & Ideas','technology-ideas'],['Home','All',null],['ArrowLeft','Culture','culture'],['ArrowRight','All',null],['End','Culture','culture']]){
    selected().dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
    assert.equal(selected().textContent,topic);
    assert.equal(new URL(w.location.href).searchParams.get('topic'),param);
    assert.equal(d.activeElement,selected());
    assert.equal(d.querySelectorAll('.fxo-tab[tabindex="0"]').length,1);
    assert.equal(d.getElementById(selected().getAttribute('aria-controls')).getAttribute('aria-labelledby'),selected().id);
  }
});
