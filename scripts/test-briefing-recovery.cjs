'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const script=fs.readFileSync('assets/js/terminal-landing-live.js','utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const now=Date.parse('2026-12-27T12:00Z');
const story={title:'Bank earnings rise',url:'https://example.org/earnings',source:'Fixture Outlet',publishedAt:'2026-12-27T10:00Z'};
const feed=(item=story,edition='us')=>({schemaVersion:2,items:[{...item,edition}],edition,fetchedAt:new Date(now).toISOString()});
function page(t){
  const dom=new JSDOM(`<div id="fw-lead"><a href="/intelligence/">Intelligence</a></div>
    <div id="landingHeadlineGrid"><a href="/news/markets">Markets</a></div>
    <p id="landingHeadlineStatus" role="status"></p>
    <div id="landingLiveNews"><a href="/news">Newsroom</a></div>
    <p id="landingNewsStatus" role="status"></p>
    <table><tbody id="landingQuoteRows"></tbody></table><div id="landingQuoteStatus"></div>`,
    {runScripts:'outside-only',url:'https://fynxnews.com/',pretendToBeVisual:true});
  const w=dom.window,find=id=>w.document.getElementById(id),timers=new Map();
  t.after(()=>w.close());
  let clock=0,edition='us';
  w.setTimeout=(fn,ms)=>{timers.set(fn,clock+ms);return fn;};
  w.clearTimeout=fn=>timers.delete(fn);
  w.setInterval=()=>0;
  w.Date.now=()=>now+clock;
  w.FynxEdition={get:()=>edition,editions:[{id:'us',label:'US'},{id:'uk',label:'UK'}]};
  w.FynxTerminalData={instruments:[],loadQuotes:async()=>({quotes:{}})};
  w.FYNXNewsReaderData={href:()=>'/news/article?id=fixture'};
  return {w,find,grid:find('landingHeadlineGrid'),status:find('landingHeadlineStatus'),desk:find('landingLiveNews'),
    start:async()=>{w.eval(script);await tick();},
    change:async code=>{edition=code;w.document.dispatchEvent(new w.Event('fynx:edition-change'));await tick();},
    event:async name=>{w.dispatchEvent(new w.Event(name));await tick();},
    advance:async ms=>{
      clock+=ms;
      for(const [fn,at] of timers)if(at<=clock){timers.delete(fn);fn();}
      await tick();
    }};
}
for(const kind of ['offline','hung']){
  test('bounded '+kind+' state keeps useful desks, recovers online and preserves dated reporting',async t=>{
    const {w,find,grid,status,desk,start,advance,event}=page(t);
    const failure=()=>kind==='hung'?new Promise(()=>{}):Promise.reject(Error('offline'));
    let calls=0,recovered=false;
    w.FynxCoverage={starter:failure};
    w.FynxTerminalData.loadBriefing=()=>{calls++;return recovered?Promise.resolve(feed()):failure();};
    await start();
    if(kind==='hung'){
      assert.match(status.textContent,/Loading market headlines/);
      assert.equal(grid.getAttribute('aria-busy'),'true');
      await event('fynx:news-updated');
      assert.equal(calls,1);
    }
    await advance(10000);
    assert.equal(desk.getAttribute('aria-busy'),'false');
    assert.equal(grid.getAttribute('aria-busy'),'false');
    assert.equal(grid.querySelector('a').getAttribute('href'),'/news/markets');
    assert.equal(desk.querySelector('a').getAttribute('href'),'/news');
    assert.doesNotMatch(w.document.body.textContent,/retry|15 minutes|loading/i);
    recovered=true;
    await event('online');
    for(const box of [find('fw-lead'),grid,desk]){
      assert.equal(box.querySelector('a').getAttribute('href'),'/news/article?id=fixture');
      assert.match(box.textContent,/Fixture Outlet/);
      assert.match(box.textContent,/2026/);
    }
    const card=grid.querySelector('article');
    recovered=false;
    await event('fynx:news-updated');
    await advance(10000);
    assert.equal(grid.querySelector('article'),card);
    assert.equal(grid.querySelector('time').dateTime,story.publishedAt);
    assert.match(status.textContent,/Saved coverage/);
    assert.match(find('landingNewsStatus').textContent,/Saved coverage/);
    assert.doesNotMatch(w.document.body.textContent,/retry|15 minutes|loading/i);
  });
}

test('a matching edition cache renders before fresh data, without a second network provider',async t=>{
  const {w,grid,status,start,advance}=page(t);
  const result=Promise.withResolvers();
  let archiveCalls=0;
  w.FYNXMarketIntelligenceData={
    getCachedHeadlines:(desk,{edition})=>desk==='all'&&edition==='us'?feed():null,
    loadHeadlines:()=>result.promise
  };
  w.FynxCoverage={archive:()=>{archiveCalls++;return {first:async()=>null};}};
  await start();
  assert.equal(grid.querySelector('h3').textContent,story.title);
  assert.equal(grid.getAttribute('aria-busy'),'false');
  assert.match(status.textContent,/US edition.*Saved coverage/);
  await advance(3000);
  assert.equal(archiveCalls,0);
  result.resolve(feed({...story,title:'New reporting'}));
  await tick();
  assert.equal(grid.querySelector('h3').textContent,'New reporting');
  assert.doesNotMatch(status.textContent,/Saved coverage/);
});

test('a slow primary feed uses the shared global archive, then yields to the requested edition',async t=>{
  const {w,grid,status,start,advance}=page(t);
  const result=Promise.withResolvers(),requests=[];
  w.FYNXMarketIntelligenceData={loadHeadlines:()=>result.promise};
  const id='a'.repeat(64),published='2026-12-27T09:00Z';
  w.fetch=async url=>{
    requests.push(url);
    return {ok:true,json:async()=>({source:'https://www.gdeltproject.org/',fetchedAt:published,
      reports:[[published,'Bank earnings rise','https://www.publisher.example/earnings','en',id]]})};
  };
  w.eval(fs.readFileSync('assets/js/coverage.js','utf8'));
  await start();
  await advance(2000);
  assert.deepEqual(requests,[]);
  await advance(500);
  assert.equal(requests.length,1);
  assert.match(requests[0],/world-data\/news-all.json$/);
  const link=new URL(grid.querySelector('h3 a').href);
  assert.equal(link.pathname,'/news/article');
  assert.equal(link.searchParams.get('id'),id);
  assert.equal(link.searchParams.get('desk'),'all');
  assert.equal(grid.querySelector('time').dateTime,published);
  assert.match(grid.textContent,/publisher.example/);
  assert.match(status.textContent,/Global.*Saved/i);
  result.resolve(feed({...story,title:'Edition reporting'}));
  await tick();
  assert.match(grid.textContent,/Edition reporting/);
  assert.match(status.textContent,/US edition/);
  assert.doesNotMatch(status.textContent,/Saved/);
});

test('edition changes discard stale replies, wrong-edition cache entries and expired archives',async t=>{
  const {w,grid,status,start,change,advance}=page(t);
  const first=Promise.withResolvers();
  w.FYNXMarketIntelligenceData={
    getCachedHeadlines:()=>feed(story,'us'),
    loadHeadlines:(_,{edition})=>edition==='us'?first.promise:Promise.resolve({items:[]})
  };
  w.FynxCoverage={starter:async()=>({items:[{...story,publishedAt:'2026-12-20T12:00Z'}]})};
  await start();
  assert.match(grid.textContent,/Bank earnings/);
  await change('uk');
  first.resolve(feed({...story,title:'Out of order'}));
  await advance(10000);
  assert.equal(grid.textContent,'Markets');
  assert.doesNotMatch(w.document.body.textContent,/Out of order|Bank earnings/);
  assert.equal(grid.getAttribute('aria-busy'),'false');
  assert.match(status.textContent,/by topic/);
});

test('a fresh response just after the loading deadline replaces the topic links',async t=>{
  const {w,grid,status,start,advance}=page(t);
  const late=Promise.withResolvers();
  w.FYNXMarketIntelligenceData={loadHeadlines:()=>late.promise};
  await start();
  await advance(10000);
  assert.equal(grid.getAttribute('aria-busy'),'false');
  assert.equal(grid.textContent,'Markets');
  late.resolve(feed());
  await tick();
  assert.equal(grid.querySelector('h3').textContent,story.title);
  assert.doesNotMatch(status.textContent,/Saved|Loading|unavailable/);
});

test('reusing a fresh local snapshot preserves its saved label until the next retrieval',async t=>{
  const {w,grid,status,start,find}=page(t);
  w.FYNXMarketIntelligenceData={getCachedHeadlines:()=>feed(),loadHeadlines:async()=>feed()};
  await start();
  assert.match(status.textContent,/Saved coverage/);
  assert.match(find('fw-lead').textContent,/Saved coverage/);
  assert.equal(grid.querySelector('time').dateTime,story.publishedAt);
  w.FYNXMarketIntelligenceData.loadHeadlines=async()=>({...feed(),fetchedAt:new Date(now+1000).toISOString()});
  w.dispatchEvent(new w.Event('fynx:news-updated'));
  await tick();
  assert.doesNotMatch(status.textContent,/Saved coverage/);
  assert.doesNotMatch(find('fw-lead').textContent,/Saved coverage/);
});
