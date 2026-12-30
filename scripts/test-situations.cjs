'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs/promises'),os=require('node:os'), path=require('node:path');
const S=require('../assets/js/terminal/situations.js'), {publish,boundaries}=require('./refresh-situations.cjs');
const now=Date.parse('2026-11-02T17:00:00Z'),day=86400000;
const vessel={mmsi:112233445,lat:26,lon:56,sog:4,kind:'tanker'};
test('Traffic counts one observation per MMSI, distinguishes missing speeds and leaves uncovered changes blank',()=>{
  const bounds=S.areas().chok[0][1];
  const t=S.activity([vessel,vessel,{...vessel,mmsi:2,sog:0},{...vessel,mmsi:3,sog:null},{...vessel,mmsi:4,nav:5},{...vessel,mmsi:5,lat:80}],bounds);
  assert.equal(t.total,4);assert.equal(t.waiting,2);assert.equal(t.moving,1);assert.equal(t.ratio,.5);assert.equal(t.moored,1);
  assert.equal(S.activity([],bounds).ratio,null);
  const ships={vessels:[vessel],generatedAt:new Date(now).toISOString()}, obs=S.observations(ships,null,null,{},now);
  assert.deepEqual(obs.sea[0].values.Hormuz,[1,0,1,1]);assert.equal(obs.sea[0].values.Panama,undefined);
  assert.equal(S.observations(ships,null,null,obs,now+day).sea.length,1);
});
test('Headline breadth removes duplicates and invalid links, dates and future observations',()=>{
  const news={title:'China trade news',url:'https://example.com/1',publishedAt:new Date(now-1).toISOString()};
  const countries={US:{news:{items:[news,news,{...news,title:'Other',url:'javascript:x'},{...news,title:'Future',publishedAt:new Date(now+1).toISOString()},{...news,title:'Old',publishedAt:new Date(now-2*day).toISOString()}]}}};
  assert.deepEqual(S.headlines({countries},now),[news]);
  const list=[news,{title:'China sanctions'},{title:'China attack'},{title:'Trade update'}];
  const history=Array.from({length:7},(_,i)=>({at:now-(i+1)*day,values:{China:.375}}));
  const find=h=>S.attention(list,h,now).find(r=>r.name==='China');
  assert.equal(find(history).spike,2);assert.equal(find(history).score,54);assert.equal(find(history.slice(1)).score,null);
  assert.equal(find([]).spike,null);assert.equal(find([]).samples,0);
});
test('Aircraft validation excludes stale and non-aircraft rows, keeps ground distinct and validates a sample timestamp',()=>{
  const a={hex:'aee221',r:'REG',t:'C17',lat:40,lon:-85,alt_baro:'ground',seen_pos:0};
  const feed={now,ac:[a,a,{...a,hex:'aee222',seen_pos:600},{...a,hex:'aee223',t:'TWR'},{...a,hex:'aee224',lat:null}]};
  const {aircraft}=S.air(feed,now);assert.equal(aircraft.length,1);assert.equal(aircraft[0].alt,'Ground');assert.equal(aircraft[0].kind,'Transport');
  assert.throws(()=>S.air(feed,now+day));assert.throws(()=>S.air(feed,now-day));
});
test('Outages retain dated FAA and aviation files, and history never stores aircraft identities',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'fynx-situations-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const polygon={features:[{attributes:{NAME:'Boundary',TYPE_CODE:'W'},geometry:{rings:[[[-80,24],[-80,25],[-79,25],[-80,24]]]}}]};
  assert.throws(()=>boundaries({...polygon,exceededTransferLimit:true},now));
  const get=async url=>url.includes('arcgis.com')?polygon:url.includes('faa.gov')?[{notam_id:'1/2345',description:'Sample',state:'FL'}]:{now,ac:[{hex:'ace123',r:'TEST',t:'P8',lat:41,lon:15,alt_baro:8000,seen_pos:4}]};
  await publish(dir,null,get,now);await publish(dir,dir,async()=>{throw Error('Unavailable');},now+day);
  const air=JSON.parse(await fs.readFile(path.join(dir,'aviation.json'))), s=JSON.parse(await fs.readFile(path.join(dir,'situations.json')));
  assert.equal(s.sua.at,now);assert.equal(s.sua.stale,true);assert.equal(s.sua.items[0].name,'Boundary');
  assert.equal(air.at,now);assert.equal(air.stale,true);assert.equal(s.tfr.at,now);assert.equal(s.tfr.stale,true);
  assert.equal(air.history[0].values.ISR,1);assert.doesNotMatch(JSON.stringify(air.history),/TEST|ace123/);
});

test('Airborne comparison uses same-time counts with at least seven covered days',()=>{
  const history=Array.from({length:8},(_,i)=>({at:now-i*day,values:{ISR:i?4:6}}));
  const data={at:now,history};
  assert.equal(S.airBaseline(data,'ISR').multiple,1.5);
  assert.equal(S.airBaseline(data,'Tanker').multiple,null);
  history[1].at+=3*3600000;
  assert.equal(S.airBaseline(data,'ISR').mean,null);
});
