'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const {groups,desks}=require('../assets/js/public-sections.js');
const snapshot=require('./news-seed.json');
const {newsDesks}=require('./news-desks.cjs');
const {CITIES,PLACES,HUBS,accepts,placeOf}=require('../assets/js/local-news.js');
const packagedDesks=newsDesks(snapshot);
// Topics with a newer snapshot of their own (scripts/news-seed-topics.json).
const topicSnapshot=require('./news-seed-topics.json');
const {matchReports}=require('../fn/search.js');
const handler=require('../fn/world.js');
const sha=url=>createHash('sha256').update(url).digest('hex');
const source=readFileSync(require.resolve('../assets/js/coverage.js'),'utf8');
const at=Date.parse(snapshot.fetchedAt);
function feed(desk){
  if(topicSnapshot.desks[desk]){
    const {source,fetchedAt}=topicSnapshot;
    return {source,fetchedAt,reports:topicSnapshot.desks[desk].map(i=>topicSnapshot.reports[i]).map(r=>[...r,sha(r[2])])};
  }
  assert.ok(Array.isArray(packagedDesks[desk]),'Missing packaged desk: '+desk);
  const reports=packagedDesks[desk].map(i=>snapshot.reports[i]).map(r=>[...r,sha(r[2])]);
  return {reports,source:snapshot.source,fetchedAt:snapshot.fetchedAt};
}
function setup(fetch){
  const dom=new JSDOM('<html lang="en"><main></main></html>',{url:'https://www.fynxfinanceworld.com/news/sports',runScripts:'outside-only'});
  const w=dom.window;
  w.Date.now=()=>at;
  w.fetch=fetch;
  w.eval(source);
  return {api:w.FynxCoverage,w,close:()=>w.close()};
}
test('A small publisher response keeps current and previous-day reports with exact reader links',async()=>{
  const day=86400000,stamp=offset=>new Date(at-offset).toISOString();
  const row=(n,h)=>[stamp(h*3600000),'Stocks and market report '+n,'https://example.org/'+n,'en',sha('https://example.org/'+n)];
  const reports=[row('current',2),row('older',65),...Array.from({length:27},(_,i)=>row(i,25+i/2)),row('future',-3)];
  const {api,w,close}=setup(async()=>({ok:true,json:async()=>({...feed('all'),reports})}));
  try {
    const original={id:reports[0][4],title:'Stocks and market report current',url:reports[0][2],source:'Original',edition:'global',publishedAt:stamp(3600000)};
    let complete;
    w.FynxTerminalData={loadBriefing:()=>new Promise(resolve=>{complete=resolve;})};
    const early=[];
    const request=api.briefing({edition:'global',paint:result=>early.push(result)});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(early[0].items.length,20,'paint the local archive before the live call finishes');
    complete({items:[original],edition:'global',status:'fresh',schemaVersion:2});
    const {items}=await request;
    assert.equal(items.length,20);
    assert.equal(items[0],original);
    assert.equal(new Set(items.map(item=>item.url)).size,20);
    assert.ok(items.slice(1).every(item=>item.stale && at-Date.parse(item.publishedAt)<2*day));
    const url=new URL(api.href(items[1]),w.location.origin);
    assert.equal((await api.read(url.searchParams)).sourceUrl,items[1].url);
    w.FynxTerminalData.loadBriefing=async()=>{throw Error('offline')};
    w.fetch=async()=>{throw Error('offline')};
    const saved=await api.briefing({edition:'global',previous:items,force:true});
    assert.equal(saved.items.length,20);
    assert.equal(saved.items[0].publishedAt,original.publishedAt);
    assert.ok(saved.items.every(item=>item.stale));
    const switched=await api.briefing({edition:'uk',previous:items,force:true});
    assert.equal(switched.items.length,0);
  }finally{close();}
});
test('A hosted outage uses the single packaged briefing already requested at startup',async()=>{
  let downloads=0;
  const {api,w,close}=setup(async url=>{
    if(url.startsWith('https:'))throw Error('offline');
    downloads++;
    return {ok:true,json:async()=>feed('all')};
  });
  try {
    w.FynxTerminalData={loadBriefing:async()=>({items:[]})};
    const result=await api.briefing({edition:'us'});
    assert.equal(downloads,1);
    assert.ok(result.items.length>0);
    assert.ok(result.items.every(item=>item.stale));
  }finally{close();}
});
test('A complete briefing does not wait for or download the hosted index',async()=>{
  let hosted=0;
  const {api,w,close}=setup(async url=>{if(url.startsWith('https:'))hosted++;return {ok:false};});
  try{
    const items=Array.from({length:25},(_,i)=>({title:'Market '+i,url:'https://example.org/'+i,source:'Example',publishedAt:snapshot.fetchedAt}));
    w.FynxTerminalData={loadBriefing:async()=>({items,edition:'us'})};
    const result=await api.briefing();
    assert.equal(result.items.length,25);
    assert.equal(hosted,0);
  }finally{close();}
});
test('every newsroom destination has dated, credited, unique source records',()=>{
  const links=groups.flatMap(g=>g.entries.map(e=>e.path));
  assert.equal(links.length,new Set(links).size);
  assert.equal(snapshot.source,'https://www.gdeltproject.org/');
  for(const slug of Object.keys(desks)){
    const seen=new Set();
    const {reports,fetchedAt}=feed(slug);
    for(const [date,title,url,language] of reports){
      assert.ok(Date.parse(date)<=Date.parse(fetchedAt));
      assert.ok(title.trim() && ['en','es','fr'].includes(language));
      assert.equal(new URL(url).protocol,'https:');
      assert.ok(!seen.has(url));
      seen.add(url);
    }
    const place=placeOf(slug);
    if(place && !seen.size){
      // Never fill an empty place with unrelated stories just to meet a quota.
      assert.ok(!snapshot.reports.some(([,title,url,lang])=>lang==='en' && accepts({title,url},place.key||place.id)),
        'Missing matching reports for '+slug);
    }else if(!seen.size && ["asean-business","credit-unions","bank-regulation","payments-industry","mortgage-origination","mortgage-servicing","financial-fraud","cfo-briefing","medicare","inflation-prices"].includes(slug)){
      // A newly registered desk may have no matching story in an older snapshot.
      const relevance=require('../assets/js/content-relevance.js');
      assert.ok(!snapshot.reports.some(([,title,url,lang])=>lang==='en' && relevance.accepts({title,url},slug)), 'Missing matching reports for '+slug);
    }else assert.ok(seen.size,slug);
  }
});
test('packaged city feeds match by location and the hub combines collected and derived stories once',()=>{
  const reports=CITIES.map(({id,name})=>[snapshot.fetchedAt,(id==='new-york'?'New York City':name)+' city council meeting','https://example.org/'+id,'en']);
  reports.push([snapshot.fetchedAt,'Chicago and Boise councils meet','https://example.org/both','en']);
  const shared=CITIES.length;
  const derived=newsDesks({desks:{},reports});
  CITIES.forEach(({id},i)=>{
    const expected=['chicago','boise'].includes(id)?[i,shared]:[i];
    assert.deepEqual(derived['local-'+id],expected,id);
  });
  // The hub also reads the state desks, so both states are marked as collected here too.
  const collected={'local-chicago':[2],'local-boise':[],'state-illinois':[2],'state-idaho':[]};
  const mixed=newsDesks({desks:collected,reports});
  assert.deepEqual(mixed['local-chicago'],[2]);
  assert.deepEqual(mixed['local-boise'],[]);
  assert.ok(mixed['local-news'].includes(2));
  assert.ok(!mixed['local-news'].includes(shared));
  assert.equal(PLACES.length,HUBS['local-news'].length-CITIES.length+HUBS['country-news'].length);
  assert.deepEqual(derived['local-news'].slice().sort((a,b)=>a-b),reports.map((_,i)=>i));
  assert.deepEqual(newsDesks({desks:{'local-news':[shared]},reports})['local-news'],[shared]);
});
test('one in-flight request, no repeated tracking links, same internal story when reopened',async()=>{
  let count=0;
  const {api,close}=setup(async()=>{count++;return {ok:true,json:async()=>feed('sports')};});
  try{
    const archive=api.archive('sports','us');
    const [a,b]=await Promise.all([archive.fill([],10),archive.fill([],10)]);
    assert.equal(a.length,b.length);
    assert.ok(a.length>=30);
    assert.equal(count,1);
    assert.equal(archive.more,false);
    const url=new URL(a[0].url);
    url.searchParams.append('utm_source','fynx');
    const other={...a[1],url:url.href};
    assert.equal(api.unique([a[0],other]).length,1);
    const target=new URL(api.href(a[0]),'https://www.fynxfinanceworld.com');
    const current=await api.read(target.searchParams);
    assert.equal(current.title,a[0].title);
    assert.equal(current.sourceUrl,a[0].url);
    assert.ok(current.related.every(r=>r.id!==a[0].id));
    assert.equal(api.href({...a[0],readerUrl:a[0].url}),null);
    assert.equal(count,1);
  }finally{close();}
});
test('offline failures allow a retry and the packaged fallback is sufficient',async()=>{
  let available=false;
  const {api,close}=setup(async url=>({ok:available&&url.startsWith('/assets/world/news/'),json:async()=>feed('earth')}));
  try{
    const archive=api.archive('earth','us');
    await assert.rejects(archive.fill([],10));
    assert.equal(archive.more,true);
    available=true;
    assert.ok((await archive.fill([],10)).length>=10);
    assert.equal(archive.more,false);
  }finally{close();}
});
test('the search index and archive share identifiers and preserve original-language titles',()=>{
  for(const lang of ['en','es','fr']){
    const reports=feed('sports').reports.map(r=>[...r.slice(0,4),'sports']);
    const rows=matchReports(reports,'sports',lang,at);
    assert.ok(rows.length);
    assert.equal(rows[0].language,lang);
    assert.ok(rows.every(r=>r.id===sha(r.url)&&reports.some(row=>row[1]===r.title)));
  }
});
test('weather and sports reject invalid parameters before any upstream request',async()=>{
  for(const query of [{kind:'forecast',lat:'91',lon:'0'},{kind:'sun',lat:'0',lon:'181'},{kind:'football',league:'unknown'},{kind:'coverage',desk:'../'}]){
    const res={setHeader(){},status(code){this.code=code;return this;},json(){}};
    await handler({query,method:'GET'},res);
    assert.equal(res.code,400);
  }
});

const weatherSource=readFileSync(require.resolve('../assets/js/world-weather.js'),'utf8');
const weatherAt=Date.parse('2026-12-13T12:30:00Z');
const weatherHour=(offset,wind=2)=>({time:new Date(weatherAt+offset*60000).toISOString(),temp:12,wind,humidity:60,rain:5,icon:'cloudy'});
async function weatherFixture(initial,check,alertFeed=[],cityFetch,savedState,solarFeed={}){
  const dom=new JSDOM('<main data-world-feature="weather"></main>',{url:'https://www.fynxfinanceworld.com/weather',runScripts:'outside-only'});
  const w=dom.window, requests=[];
  let forecast=initial;
  if(savedState!==undefined)w.localStorage.setItem('fynx-weather-v1',JSON.stringify(savedState));
  w.Date.now=()=>weatherAt;
  w.fetch=cityFetch||(()=>new Promise(()=>{})); // External map scripts do not execute in this fixture.
  w.FynxCoverage={load:async (params,force)=>{
    if(params.kind==='forecast'){requests.push(force===true);return forecast;}
    return params.kind==='alerts'?alertFeed:solarFeed;
  }};
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  try{
    w.eval(weatherSource);
    await settle();
    await check(w.document,requests,value=>{forecast=value;},settle);
  }finally{w.close();}
}
test('weather never labels distant future, expired, or malformed hours as current; Retry bypasses forecast cache',async()=>{
  for(const invalid of [null,{}, {hours:null}, {hours:[null]}, {hours:[weatherHour(61)]}, {hours:[weatherHour(-60)]}]){
    await weatherFixture(invalid,async(doc,requests,setForecast,settle)=>{
      assert.match(doc.querySelector('.wx-info').textContent,/Forecast unavailable/);
      assert.equal(doc.querySelector('.wx-temp'),null);
      assert.equal(doc.querySelector('.wx-outlook').children.length,0);
      setForecast({hours:[weatherHour(30)]});
      Array.from(doc.querySelectorAll('.wx-info button')).find(b=>b.textContent==='Retry').click();
      await settle();
      assert.deepEqual(requests,[false,true]);
      assert.match(doc.querySelector('.wx-info').textContent,/Current forecast/);
      assert.equal(doc.querySelector('.wx-temp').textContent.trim(),'☁️ 12°C');
    });
  }
});
test('weather preserves real calm winds and treats missing or invalid wind as unavailable',async()=>{
  for(const [wind,expected] of [[null,'—'],[undefined,'—'],['0','—'],[-1,'—'],[0,'0 km/h'],[2,'7 km/h']]){
    const h=weatherHour(30);h.wind=wind;
    await weatherFixture({hours:[null,{time:'invalid',temp:11},h,weatherHour(90)]},async(doc)=>{
      const readings=Array.from(doc.querySelectorAll('.wx-info dd')).map(n=>n.textContent);
      assert.equal(readings[0],expected);
      assert.equal(doc.querySelector('.wx-hours').children.length,2);
      assert.match(doc.querySelector('.wx-info').textContent,/Current forecast/);
      Array.from(doc.querySelectorAll('.wx-tools button')).find(b=>b.textContent==='°F').click();
      assert.equal(doc.querySelector('.wx-temp').textContent.trim(),'☁️ 54°F');
    });
  }
});

test('the packaged briefing is dated and can still be opened after the online index changes',async()=>{
  const url='https://publisher.example/earnings',other='https://news.example/local';
  const saved={...feed('all'),reports:[
    [snapshot.fetchedAt,'Community event - Business News',other,'en',sha(other)],
    [snapshot.fetchedAt,'Bank earnings rise',url,'en',sha(url)]
  ]};
  const {api,close}=setup(async path=>({ok:true,json:async()=>path.startsWith('/assets/world/news/')?saved:{...saved,reports:[]}}));
  try{
    const page=await api.starter('all','uk');
    assert.equal(page.status,'cached');assert.equal(page.items.length,1);
    assert.equal(page.items[0].title,'Bank earnings rise');assert.equal(page.items[0].stale,true);
    const reader=new URL(api.href(page.items[0]),'https://www.fynxfinanceworld.com');
    assert.equal((await api.read(reader.searchParams)).sourceUrl,url);
    saved.fetchedAt=new Date(at-8*86400000).toISOString();
    assert.equal(await api.starter('all','uk'),null);
    assert.equal(await api.starter('../all','uk'),null);
  }finally{close();}
});

test('weather alerts distinguish incomplete records from a verified empty active list',async()=>{
  const active={headline:'Flood warning',description:'Check local guidance.',expires:new Date(weatherAt+60000).toISOString()};
  const expired={...active,expires:new Date(weatherAt).toISOString()};
  const incomplete='Some alert records could not be verified';
  const empty='NWS returned no active alerts';
  const cases=[
    [[],empty,[]],
    [[expired],empty,[]],
    [[active],null,['Flood warning']],
    [[{...active,expires:'invalid'}],incomplete,[]],
    [[null,active],incomplete,['Flood warning']],
    [[{...active,headline:''},active],incomplete,['Flood warning']],
    [[{...active,description:null}],incomplete,['Flood warning']],
    [null,'Alert feed unavailable',[]],
    [{},'Alert feed unavailable',[]]
  ];
  for(const [feed,message,headlines] of cases){
    await weatherFixture({hours:[weatherHour(30)]},async(doc)=>{
      const panel=doc.querySelector('.wx-alerts');
      assert.deepEqual(Array.from(panel.querySelectorAll('summary')).map(n=>n.textContent),headlines);
      if(message)assert.ok(panel.textContent.includes(message),panel.textContent);
      else assert.ok(!panel.querySelector('a'));
      if(message!==empty)assert.ok(!panel.textContent.includes(empty));
      if(message===incomplete||message==='Alert feed unavailable')assert.equal(panel.querySelector('a').href,'https://www.weather.gov/');
      if(feed?.[0]?.description===null)assert.match(panel.textContent,/Description unavailable/);
    },feed);
  }
});

test('weather city search exits loading on failure and preserves usable rows in partial indexes',async()=>{
  const paris=['Paris','','FR','11',48.85341,2.3488,'Europe/Paris'];
  const badZone=['Broken','','FR','11',48,2,'Invalid/Zone'];
  const unavailable=/City search unavailable/;
  const cases=[
    [{ok:false,json:async()=>[paris]},unavailable,null],
    [{ok:true,json:async()=>{throw new Error('bad JSON');}},unavailable,null],
    [{ok:true,json:async()=>({})},unavailable,null],
    [{ok:true,json:async()=>[]},unavailable,null],
    [{ok:true,json:async()=>[null,badZone]},unavailable,null],
    [{ok:true,json:async()=>[null,paris,badZone]},/No match in available city records/,'Paris, FR'],
    [{ok:true,json:async()=>[paris]},/No city found/,'Paris, FR']
  ];
  for(const [response,missing,match] of cases){
    let release;
    const pending=new Promise(resolve=>{release=resolve;});
    await weatherFixture({hours:[weatherHour(30)]},async(doc,requests,setForecast,settle)=>{
      const input=doc.querySelector('.wx-search input'),list=doc.querySelector('.wx-results');
      const query=value=>{input.value=value;input.dispatchEvent(new doc.defaultView.Event('input',{bubbles:true}));};
      query('Paris');
      assert.match(list.textContent,/Loading cities/);
      release(response);
      await settle();
      if(match)assert.equal(list.querySelector('button')?.textContent,match);
      else assert.match(list.textContent,unavailable);
      query('unknown city');
      assert.match(list.textContent,missing);
      assert.doesNotMatch(list.textContent,/Loading cities/);
      if(match){query('Paris');list.querySelector('button').click();await settle();assert.equal(doc.querySelector('.wx-info h2').textContent,match);}
      else assert.match(doc.querySelector('.wx-info').textContent,/Current forecast/);
    },[],()=>pending);
  }
});

test('weather restores only valid saved cities and keeps stored preferences unchanged on load',async()=>{
  const paris=['Paris','','FR','11',48.85341,2.3488,'Europe/Paris',['paris']];
  const london=['London','','GB','ENG',51.5072,-0.1276,'Europe/London'];
  const invalid=[
    ['Broken','','US','NY',40,-74,'Invalid/Zone'],
    ['Broken','','US','NY',91,-74,'America/New_York'],
    ['Broken','','US','NY',40,181,'America/New_York'],
    ['Broken','','US','NY',40,-74],
    ['','','US','NY',40,-74,'America/New_York'],
    ['Broken',null,'US','NY',40,-74,'America/New_York']
  ];
  for(const broken of invalid){
    const state={unit:'F',favorites:[broken,paris,london]};
    await weatherFixture({hours:[weatherHour(30)]},async(doc,requests,setForecast,settle)=>{
      assert.equal(doc.querySelector('.wx-info h2').textContent,'Paris, FR');
      assert.equal(doc.querySelector('.wx-temp').textContent.trim(),'☁️ 54°F');
      const saved=Array.from(doc.querySelectorAll('.wx-saved button'));
      assert.deepEqual(saved.map(b=>b.textContent),['Paris, FR','London, GB']);
      assert.equal(doc.defaultView.localStorage.getItem('fynx-weather-v1'),JSON.stringify(state));
      saved[1].click();await settle();
      assert.equal(doc.querySelector('.wx-info h2').textContent,'London, GB');
      assert.deepEqual(requests,[false,false]);
    },[],undefined,state);
  }
  const state={unit:'F',favorites:invalid};
  await weatherFixture({hours:[weatherHour(30)]},async(doc,requests)=>{
    assert.equal(doc.querySelector('.wx-info h2').textContent,'New York City, NY, US');
    assert.equal(doc.querySelector('.wx-temp').textContent.trim(),'☁️ 54°F');
    assert.equal(doc.querySelectorAll('.wx-saved button').length,0);
    assert.equal(doc.defaultView.localStorage.getItem('fynx-weather-v1'),JSON.stringify(state));
    assert.deepEqual(requests,[false]);
  },[],undefined,state);
});

test('weather only displays valid humidity and precipitation percentages across forecast views',async()=>{
  for(const [reading,expected] of [[null,'—'],[undefined,'—'],['50','—'],[NaN,'—'],[Infinity,'—'],[-0.1,'—'],[100.1,'—'],[0,'0%'],[49.6,'50%'],[100,'100%']]){
    const first={...weatherHour(30),humidity:reading,rain:reading};
    const second={...weatherHour(90),rain:undefined};
    await weatherFixture({hours:[first,second]},async(doc)=>{
      const readings=Array.from(doc.querySelectorAll('.wx-info dd')).map(n=>n.textContent);
      assert.equal(readings[1],expected);
      assert.equal(readings[2],expected);
      assert.equal(doc.querySelector('.wx-hours > div > small:last-child').textContent,expected);
      assert.equal(doc.querySelector('.wx-days > div > span:last-child').textContent,expected);
      assert.match(doc.querySelector('.wx-outlook > .world-note').textContent,/A dash means the provider supplied no usable value \(missing or invalid\)\./);
    });
  }
  const hours=[{...weatherHour(30),rain:0},{...weatherHour(90),rain:101},{...weatherHour(150),rain:32.7},{...weatherHour(210),rain:-2}];
  await weatherFixture({hours},async(doc)=>{
    assert.deepEqual(Array.from(doc.querySelectorAll('.wx-hours > div > small:last-child'),n=>n.textContent),['0%','—','33%','—']);
    assert.equal(doc.querySelector('.wx-days > div > span:last-child').textContent,'33%');
  });
});

test('weather solar and update labels reject unusable timestamps without changing valid local times',async()=>{
  const valid='2026-12-13T12:30:00Z';
  for(const reading of [null,undefined,'','invalid',{},[],true,42,valid,'2026-12-13T13:30:00+01:00']){
    await weatherFixture({hours:[weatherHour(30)],updated:reading},async(doc)=>{
      const zone='America/New_York';
      const format=options=>typeof reading==='string'&&Number.isFinite(Date.parse(reading))
        ?new doc.defaultView.Date(reading).toLocaleString([],{timeZone:zone,...options}):'—';
      const readings=Array.from(doc.querySelectorAll('.wx-info dd'),n=>n.textContent);
      assert.equal(readings[3],format({hour:'numeric',minute:'2-digit'}));
      assert.equal(readings[4],format({hour:'numeric',minute:'2-digit'}));
      assert.equal(doc.querySelector('.wx-info .world-note').textContent,'Updated '+format({dateStyle:'medium',timeStyle:'short'}));
      assert.equal(doc.querySelector('.wx-temp').textContent.trim(),'☁️ 12°C');
    },[],undefined,undefined,{sunrise:{time:reading},sunset:{time:reading}});
  }
});


test('weather late solar readings preserve expanded forecast controls and keyboard focus',async()=>{
  const at='2026-12-13T12:30:00Z';
  const hours=Array.from({length:9},(_,i)=>weatherHour(30+i*1440));
  for(const valid of [true,false]){
    let finish;
    const delayed=new Promise(resolve=>{finish=resolve;});
    await weatherFixture({hours},async(doc,requests,setForecast,settle)=>{
      const button=doc.querySelector('.wx-outlook button');
      const daily=doc.querySelector('.wx-days');
      button.focus();
      button.click();
      assert.equal(button.textContent,'Seven days');
      finish(valid?{sunrise:{time:at},sunset:{time:at}}:{sunrise:{time:'invalid'},sunset:{time:null}});
      await settle();
      const expected=valid?new doc.defaultView.Date(at).toLocaleString([],{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'}):'—';
      assert.equal(doc.querySelector('.wx-outlook button'),button);
      assert.equal(doc.querySelector('.wx-days'),daily);
      assert.equal(doc.activeElement,button);
      assert.ok(daily.classList.contains('extended'));
      assert.equal(button.textContent,'Seven days');
      assert.equal(doc.querySelectorAll('.wx-info dd')[3].textContent,expected);
      assert.equal(doc.querySelectorAll('.wx-info dd')[4].textContent,expected);
      assert.equal(doc.querySelector('.wx-temp').textContent.trim(),'☁️ 12°C');
    },[],undefined,undefined,delayed);
  }
});


test('changing temperature units preserves forecast controls and converts all readings in place',async()=>{
  const hours=Array.from({length:9},(_,i)=>({...weatherHour(30+i*1440),temp:12+i}));
  await weatherFixture({hours},async(doc,requests)=>{
    const more=doc.querySelector('.wx-outlook button'),daily=doc.querySelector('.wx-days'),hourly=doc.querySelector('.wx-hours');
    const [c,f]=Array.from(doc.querySelectorAll('.wx-tools button')).filter(b=>/^°[CF]$/.test(b.textContent));
    more.click(); f.focus(); f.click();
    assert.equal(doc.activeElement,f);
    assert.equal(doc.querySelector('.wx-outlook button'),more);
    assert.equal(doc.querySelector('.wx-days'),daily);
    assert.equal(doc.querySelector('.wx-hours'),hourly);
    assert.ok(daily.classList.contains('extended'));
    assert.equal(more.textContent,'Seven days');
    assert.match(doc.querySelector('.wx-temp').textContent,/54°F/);
    assert.equal(hourly.querySelector('b').textContent,'54°F');
    assert.equal(daily.lastElementChild.querySelector('b').textContent,'68°F / 68°F');
    assert.equal(f.getAttribute('aria-pressed'),'true');
    assert.equal(c.getAttribute('aria-pressed'),'false');
    c.click();
    assert.equal(daily.lastElementChild.querySelector('b').textContent,'20°C / 20°C');
    assert.equal(JSON.parse(doc.defaultView.localStorage.getItem('fynx-weather-v1')).unit,'C');
    assert.deepEqual(requests,[false]);
  });
});

test('the generated public Weather script receives its own release cache identity',()=>{
  const {ASSETS,ASSET_VERSIONS,rewriteReferences}=require('./build-release-assets.cjs');
  const asset='assets/js/world-weather.js',version='20261219-weather-forecast-disclosure-1';
  assert.ok(ASSETS.includes(asset));
  assert.equal(ASSET_VERSIONS[asset],version);
  const source='<script defer src="/'+asset+'"></script><script src="/assets/js/newsroom-page.js?v=existing"></script>';
  const expected=source.replace(asset+'"',asset+'?v='+version+'"');
  const targets=new Set([asset]);
  const result=rewriteReferences(source,'weather.html',targets);
  assert.equal(result,expected);
  assert.equal(rewriteReferences(result,'weather.html',targets),result);
});

test('weather search Escape restores result focus and late city-index responses respect dismissal',async()=>{
  const paris=['Paris','','FR','11',48.85341,2.3488,'Europe/Paris'];
  for(const success of [true,false]){
    for(const dismiss of ['escape','blur','none']){
      let release;
      const pending=new Promise(resolve=>{release=resolve;});
      await weatherFixture({hours:[weatherHour(30)]},async(doc,requests,setForecast,settle)=>{
        const input=doc.querySelector('.wx-search input'),list=doc.querySelector('.wx-results');
        const query=()=>{input.value='Paris';input.dispatchEvent(new doc.defaultView.Event('input',{bubbles:true}));};
        const escape=target=>{
          const e=new doc.defaultView.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true});
          target.dispatchEvent(e);return e;
        };
        input.focus();query();
        assert.match(list.textContent,/Loading cities/);
        if(dismiss==='escape'){
          assert.equal(escape(input).defaultPrevented,true);
          assert.equal(doc.activeElement,input);
        }else if(dismiss==='blur'){
          Array.from(doc.querySelectorAll('.wx-tools button')).find(b=>b.textContent==='°F').focus();
        }
        assert.equal(list.hidden,dismiss!=='none');
        release({ok:success,json:async()=>[paris]});
        await settle();
        assert.equal(list.hidden,dismiss!=='none');
        assert.equal(input.value,'Paris');
        input.focus();query();
        assert.equal(list.hidden,false);
        if(success){
          const result=list.querySelector('button');
          assert.equal(result.textContent,'Paris, FR');
          result.focus();
          assert.equal(escape(result).defaultPrevented,true);
          assert.equal(doc.activeElement,input);
          assert.equal(list.hidden,true);
        }else assert.match(list.textContent,/City search unavailable/);
      },[],()=>pending);
    }
  }
});

test('weather city search stays open during internal focus changes and closes when focus leaves',async()=>{
  const paris=['Paris','','FR','11',48.85341,2.3488,'Europe/Paris'];
  const london=['London','','GB','ENG',51.5072,-0.1276,'Europe/London'];
  await weatherFixture({hours:[weatherHour(30)]},async(doc)=>{
    const input=doc.querySelector('.wx-search input'),list=doc.querySelector('.wx-results');
    const outside=Array.from(doc.querySelectorAll('.wx-tools button')).find(b=>b.textContent==='°F');
    input.focus();
    input.value='Paris';
    input.dispatchEvent(new doc.defaultView.Event('input',{bubbles:true}));
    const result=list.querySelector('button');
    assert.ok(result);
    result.focus();
    assert.equal(doc.activeElement,result);
    assert.equal(list.hidden,false);
    input.focus();
    assert.equal(list.hidden,false);
    result.focus();
    outside.focus();
    assert.equal(doc.activeElement,outside);
    assert.equal(list.hidden,true);
    assert.equal(input.value,'Paris');
    input.focus();
    input.value='London';
    input.dispatchEvent(new doc.defaultView.Event('input',{bubbles:true}));
    assert.equal(list.hidden,false);
    assert.equal(list.querySelector('button').textContent,'London, GB');
  },[],async()=>({ok:true,json:async()=>[paris,london]}));
});

test('selecting a Weather search result returns focus to the visible search input',async()=>{
  const paris=['Paris','','FR','11',48.85341,2.3488,'Europe/Paris'];
  for(const method of ['result','input-enter']){
    await weatherFixture({hours:[weatherHour(30)]},async(doc,requests,setForecast,settle)=>{
      const input=doc.querySelector('.wx-search input'),list=doc.querySelector('.wx-results');
      input.focus();
      input.value='Paris';
      input.dispatchEvent(new doc.defaultView.Event('input',{bubbles:true}));
      const result=list.querySelector('button');
      assert.ok(result);
      if(method==='result'){
        result.focus();
        assert.equal(doc.activeElement,result);
        result.click();
      }else{
        input.dispatchEvent(new doc.defaultView.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
      }
      await settle();
      assert.equal(doc.activeElement,input);
      assert.equal(list.hidden,true);
      assert.equal(input.value,'');
      assert.equal(doc.querySelector('.wx-info h2').textContent,'Paris, FR');
      assert.deepEqual(requests,[false,false]);
      input.value='Paris';
      input.dispatchEvent(new doc.defaultView.Event('input',{bubbles:true}));
      assert.equal(list.hidden,false);
      assert.equal(list.querySelector('button').textContent,'Paris, FR');
    },[],async()=>({ok:true,json:async()=>[paris]}));
  }
});

test('choosing a saved Weather city preserves focused favorite controls until the list changes',async()=>{
  const paris=['Paris','','FR','11',48.85341,2.3488,'Europe/Paris'];
  const london=['London','','GB','ENG',51.5072,-0.1276,'Europe/London'];
  const rome=['Rome','','IT','62',41.9,12.5,'Europe/Rome'];
  const state={favorites:[paris,london],unit:'C'};
  await weatherFixture({hours:[weatherHour(30)]},async(doc,requests,setForecast,settle)=>{
    const saved=doc.querySelector('.wx-saved');
    const [first,second]=saved.querySelectorAll('button');
    const input=doc.querySelector('.wx-search input');
    const save=Array.from(doc.querySelectorAll('.wx-tools button')).find(b=>b.textContent==='Remove location');
    second.focus();second.click();
    await settle();
    assert.equal(doc.activeElement,second);
    assert.equal(saved.querySelectorAll('button')[0],first);
    assert.equal(saved.querySelectorAll('button')[1],second);
    assert.equal(doc.querySelector('.wx-info h2').textContent,'London, GB');
    assert.equal(save.textContent,'Remove location');
    assert.deepEqual(JSON.parse(doc.defaultView.localStorage.getItem('fynx-weather-v1')),state);
    input.focus();input.value='Rome';
    input.dispatchEvent(new doc.defaultView.Event('input',{bubbles:true}));
    doc.querySelector('.wx-results button').click();
    await settle();
    assert.equal(doc.activeElement,input);
    assert.equal(saved.querySelectorAll('button')[1],second);
    assert.equal(save.textContent,'Save location');
    save.click();
    assert.equal(saved.querySelectorAll('button').length,3);
    assert.equal(save.textContent,'Remove location');
    assert.deepEqual(JSON.parse(doc.defaultView.localStorage.getItem('fynx-weather-v1')).favorites,[paris,london,[...rome,['rome, it','']]]);
    save.click();
    assert.equal(saved.querySelectorAll('button').length,2);
    assert.equal(save.textContent,'Save location');
    assert.deepEqual(JSON.parse(doc.defaultView.localStorage.getItem('fynx-weather-v1')),state);
    assert.deepEqual(requests,[false,false,false]);
  },[],async()=>({ok:true,json:async()=>[paris,london,rome]}),state);
});


test('weather daily forecast disclosure exposes its expanded state and controlled region',async()=>{
  for(const days of [1,7,9]){
    const hours=Array.from({length:days},(_,i)=>weatherHour(30+i*1440));
    await weatherFixture({hours},async(doc,requests)=>{
      const more=doc.querySelector('.wx-outlook button'),daily=doc.querySelector('.wx-days');
      assert.equal(more.hidden,days<=7);
      assert.equal(more.getAttribute('aria-expanded'),'false');
      assert.equal(doc.getElementById(more.getAttribute('aria-controls')),daily);
      if(days<=7)return;
      more.focus();more.click();
      assert.equal(doc.activeElement,more);
      assert.equal(more.getAttribute('aria-expanded'),'true');
      assert.ok(daily.classList.contains('extended'));
      const fahrenheit=Array.from(doc.querySelectorAll('.wx-tools button')).find(b=>b.textContent==='°F');
      fahrenheit.click();
      assert.equal(doc.querySelector('.wx-outlook button'),more);
      assert.equal(more.getAttribute('aria-expanded'),'true');
      more.focus();more.click();
      assert.equal(doc.activeElement,more);
      assert.equal(more.getAttribute('aria-expanded'),'false');
      assert.ok(!daily.classList.contains('extended'));
      assert.deepEqual(requests,[false]);
    });
  }
});
