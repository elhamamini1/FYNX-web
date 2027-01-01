'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const baseline=process.env.RATES_BASELINE==='1';
const row=(area,value,observationDate)=>({area,value,observationDate,definition:'Synthetic published rate'});
const rates=[row('US',4.25,'2026-06-27'),row('XM',2.5,'2026-06-26'),row('GB',5,'2026-06-25')];
const flush=()=>new Promise(resolve=>setImmediate(resolve));
async function open(t,{failed=false,indicators=false}={}){
 const page=indicators?'tools/economic-indicators-heatmap.html':baseline?'rates-baseline.html':'tools/interest-rates.html';
 const dom=new JSDOM(read(page),{url:'https://www.fynxfinanceworld.com/'+page,runScripts:'outside-only'});
 t.after(()=>dom.window.close());
 const w=dom.window,d=w.document,id=x=>d.getElementById(x),calls=[],pairs=[];
 Object.defineProperty(w.AbortSignal,'timeout',{value:()=>new w.AbortController().signal,configurable:true});
 let fail=failed;
 w.fetch=async url=>{
  calls.push(url);
  return {ok:!fail,json:async()=>({fetchedAt:'2026-06-28T12:00:00Z',rows:indicators?[
   {country:'USA',indicator:'NY.GDP.MKTP.KD.ZG',year:2025,value:2},
   {country:'EMU',indicator:'NY.GDP.MKTP.KD.ZG',year:2025,value:0}
  ]:rates})};
 };
 d.addEventListener('fynx:rate-difference',event=>pairs.push(event.detail));
 w.eval(read(baseline?'macro-baseline.js':'assets/js/macro-data.js'));
 await flush();
 return {w,d,id,calls,pairs,fail:()=>{fail=true;},update(idName,kind,value){
  const target=id(idName);target.focus();target.value=value;
  target.dispatchEvent(new w.Event(kind,{bubbles:true}));
  assert.equal(d.activeElement,target);
 }};
}
test('one named atomic status contains the current rate gap and both sourced dates',async t=>{
 const app=await open(t),diff=app.id('rateDifference'),dates=app.id('differenceDates');
 const group=diff.closest('[role="status"]');
 assert.ok(group);assert.equal(group.getAttribute('aria-atomic'),'true');
 assert.equal(group.getAttribute('aria-label'),'Published rate comparison');
 assert.equal(dates.closest('[role="status"]'),group);
 assert.equal(diff.textContent,'1.750 percentage points');
 assert.match(dates.textContent,/USD: 2026-06-27 · EUR: 2026-06-26/);
 app.update('quoteCurrency','change','GBP');
 assert.equal(diff.textContent,'-0.750 percentage points');
 assert.match(dates.textContent,/USD: 2026-06-27 · GBP: 2026-06-25/);
 assert.equal(app.pairs.at(-1).quoteRate,5);
 assert.equal(app.calls.length,1);
});
test('economy search leaves the rate result and the carry event alone',async t=>{
 const app=await open(t);
 let writes=0;const observer=new app.w.MutationObserver(()=>writes++);
 observer.observe(app.id('rateDifference'),{childList:true});observer.observe(app.id('differenceDates'),{childList:true});
 t.after(()=>observer.disconnect());
 app.update('macroSearch','input','Japan');await flush();
 assert.equal(app.id('macroRows').querySelectorAll('article').length,1);
 assert.equal(writes,0);
 assert.equal(app.pairs.length,1);
 assert.equal(app.calls.length,1);
});
test('first failure and later stale refresh keep explicit comparison status',async t=>{
 const blank=await open(t,{failed:true});
 assert.equal(blank.id('rateDifference').textContent,'Comparison unavailable');
 assert.equal(blank.id('differenceDates').textContent,'Both published numerical observations are required.');
 const app=await open(t);
 app.fail();app.id('refreshData').focus();app.id('refreshData').click();await flush();
 assert.equal(app.d.activeElement,app.id('refreshData'));
 assert.equal(app.id('rateDifference').textContent,'1.750 percentage points');
 assert.match(app.id('differenceDates').textContent,/Refresh unavailable; comparison uses previously retrieved observations/);
});
test('shared script leaves the separate World Bank comparison available, including zero',async t=>{
 const app=await open(t,{indicators:true});
 assert.equal(app.id('macroYearCompare').hidden,false);
 app.update('macroCompareYear','change','2025');
 const values=[...app.id('macroCompareRows').querySelectorAll('td')].map(node=>node.textContent);
 assert.ok(values.includes('0%'));
 assert.ok(values.includes('2%'));
 assert.equal(app.pairs.length,0);
});

test('a stale or failed service uses a newer Macro Desk snapshot, and only a newer one',async t=>{
 const areas=['US','XM','GB','JP','CH','CA','AU','NZ'],now=Date.now(),iso=ms=>new Date(ms).toISOString();
 const day=iso(now-3*86400000).slice(0,10),old=iso(now-9*86400000);
 const snapshot=(extra={})=>({rates:{retrievedAt:iso(now-3600000),stale:false,rows:areas.map(area=>({area,value:area==='US'?4:1,observationDate:day})),...extra}});
 const served={fetchedAt:old,cacheStatus:'stale',rows:areas.map(area=>({area,value:3,observationDate:old.slice(0,10),definition:'Target range midpoint'}))};
 const visit=async(service,saved)=>{
  const dom=new JSDOM(read('tools/interest-rates.html'),{url:'https://www.fynxfinanceworld.com/tools/interest-rates.html',runScripts:'outside-only'}),w=dom.window;
  t.after(()=>w.close());
  Object.defineProperty(w.AbortSignal,'timeout',{value:()=>new w.AbortController().signal,configurable:true});
  w.fetch=async url=>{const body=url.includes('desk.json')?saved:service;return {ok:!!body,json:async()=>body};};
  w.eval(read('assets/js/macro-data.js'));await flush();await flush();
  return {gap:w.document.getElementById('rateDifference').textContent,dates:w.document.getElementById('differenceDates').textContent,status:w.document.getElementById('macroStatus').textContent,cards:w.document.getElementById('macroRows').textContent};
 };
 const fresh=await visit(served,snapshot());
 assert.equal(fresh.gap,'3.000 percentage points');
 assert.match(fresh.status,/^Retrieved /);
 assert.doesNotMatch(fresh.dates,/previously retrieved/);
 assert.match(fresh.cards,/Target range midpoint/,'keeps the published definition');
 assert.equal((await visit(null,snapshot())).gap,'3.000 percentage points');
 for(const saved of [null,snapshot({stale:true}),snapshot({retrievedAt:iso(now-10*86400000)}),snapshot({rows:[]})]){
  const kept=await visit(served,saved);
  assert.equal(kept.gap,'0.000 percentage points');
  assert.match(kept.status,/^Refresh unavailable/);
 }
 assert.equal((await visit({...served,cacheStatus:'cached'},snapshot())).gap,'0.000 percentage points','a current service is used as is');
});
