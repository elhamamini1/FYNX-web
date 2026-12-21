'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const D = require('../assets/js/sports-data.js');
const directory = require('../assets/js/public-sections.js');
const R = require('../assets/js/content-relevance.js');
const {parse,refresh} = require('./boxing-calendar.cjs');
const read = file => fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const desks = directory.groups.find(g=>g.title==='Sports').entries.map(e=>e.slug);
const day = '2026-01-03T05:00Z';
const wait = () => new Promise(done=>setImmediate(done));
const team = (name,score) => ({team:{displayName:name},score});
function schedule(key,game) {
  return D.scoreboard({events:[{name:'Fixture',date:day,competitions:[game],
    links:[{href:'javascript:alert(1)'}]}]},key)[0];
}
function open(desk,get=()=>({})) {
  const dom=new JSDOM('<main data-newsroom-page="'+desk+'"><div data-world-feature="sports"></div></main>',
    {url:'https://fynxnews.com/news/'+desk,runScripts:'outside-only'});
  const w=dom.window;
  w.FynxSportsData=D;
  w.FynxSections=directory;
  w.FynxRelevance=R;
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.fetch=async url=>({ok:true,json:async()=>get(new URL(url,w.location.href))});
  w.FynxCoverage={archive:()=>({first:async()=>({items:[]})}),href:r=>r.url};
  w.eval(read('assets/js/sports-photos.js'));
  w.eval(read('assets/js/sports.js'));
  return w;
}
test('Every Sports menu destination has its own introduction, working controls and credited local photos',async()=>{
  assert.deepEqual(Object.keys(D.desks).sort(),[...desks].sort());
  for(const desk of desks) {
    const w=open(desk);
    try {
      const [intro,leagues,...examples]=D.desks[desk];
      assert.ok(intro && examples.length>=2);
      assert.equal(w.document.querySelectorAll('.sport-controls select:first-child option').length,leagues.length,desk);
      assert.equal(w.document.querySelectorAll('.sport-search input').length,1);
      for(const key of leagues)assert.ok(D.leagues[key]?.[0],key);
      for(const photos of Object.values(w.FynxSportsPhotos))for(const photo of photos) {
        assert.ok(photo.artist && photo.license && photo.source.startsWith('https://commons.wikimedia.org/wiki/File:'));
        assert.ok(fs.statSync(path.join(__dirname,'../assets/img/sports',photo.file)).size>10000);
      }
      const story={title:'Latest report',url:'https://example.org/a'};
      const a=w.FynxSports.photo(story,'lead'), b=w.FynxSports.photo({...story,url:story.url+'2'},'secondary');
      assert.match(a.querySelector('img').src,/\/assets\/img\/sports\//);
      assert.notEqual(a.querySelector('img').src,b.querySelector('img').src,desk);
      assert.equal(a.outerHTML,w.FynxSports.photo(story,'lead').outerHTML);
      await wait();
    } finally {w.close();}
  }
});
test('Current, scheduled and canceled games preserve actual zero scores and date-only events',()=>{
  const game={competitors:[team('A','0'),team('B','0')],timeValid:false};
  for(const type of [{state:'pre',name:'STATUS_SCHEDULED'},{state:'post',completed:false,description:'Canceled'}]) {
    const row=schedule('mlb',{...game,status:{type}});
    assert.equal(row.date,'2026-01-03');
    assert.equal(row.lines[0][1],'');
    assert.equal(row.url,'');
  }
  const row=schedule('nba',{...game,status:{type:{state:'in'}}});
  assert.ok(row.live);
  assert.equal(row.lines[0][1],'0');
  assert.deepEqual(D.scoreboard({events:[{}]},'ipl'),[]);
});
test('Tennis sets, golf scores, race positions, cricket innings and MMA outcomes use distinct formats',()=>{
  const status={type:{state:'post',completed:true}};
  const player={athlete:{displayName:'Player'},score:'-6',winner:true,order:1,linescores:[{value:6},{value:7}]};
  const match={status,competitors:[player,{...player,winner:false}]};
  const tennis=D.scoreboard({events:[{name:'Open',date:day,groupings:[{competitions:[match]}]}]},'atp');
  assert.equal(tennis[0].lines[0][1],'6  7');
  assert.equal(schedule('pga',match).lines[0][1],'-6');
  assert.equal(schedule('f1',match).lines[0][1],'P1');
  assert.equal(schedule('ufc',match).lines[0][1],'Win');
  assert.equal(schedule('tests',{status,competitors:[team('A','240/2'),team('B','362')]}).lines[0][1],'240/2');
});
test('The boxing calendar unfolds names and rejects canceled events and untrusted URLs',()=>{
  const event='BEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20270101\r\nSUMMARY:A vs.\r\n  B\r\nURL:https://www.cageside.nl/event/boxing-a-b\r\nEND:VEVENT\r\n';
  const rows=parse(event+event.replace('SUMMARY','STATUS:CANCELLED\r\nSUMMARY')+event.replace('www.cageside.nl','example.com'));
  assert.deepEqual(rows,[{date:'2027-01-01',title:'A vs. B',url:'https://www.cageside.nl/event/boxing-a-b'}]);
});
test('Boxing publishes a dated backup on first failure, keeps later snapshots and resumes on recovery',async t=>{
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'fynx-boxing-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const target=path.join(dir,'boxing.json');
  const contents=()=>JSON.parse(fs.readFileSync(target,'utf8'));
  const seed=JSON.parse(read('assets/world/boxing.json'));
  const unavailable=async()=>({ok:false,status:503});
  await refresh(target,target,unavailable);
  assert.deepEqual(contents(),{...seed,stale:true});
  const w=open('boxing',()=>contents());
  try {
    await wait();
    assert.match(w.document.querySelector('.sport-credit').textContent,/Saved calendar|No events listed/);
  } finally {w.close();}
  const previous={...seed,fetchedAt:new Date(Date.now()-86400000).toISOString(),events:seed.events.slice(-1)};
  fs.writeFileSync(target,JSON.stringify(previous));
  await refresh(target,target,async()=>({ok:true,text:async()=>'<html>Unavailable</html>'}));
  assert.deepEqual(contents(),{...previous,stale:true});
  await refresh(target,target,async()=>({ok:true,text:async()=>
    'BEGIN:VEVENT\nSUMMARY:A vs. B\nDTSTART;VALUE=DATE:20270101\nURL:https://www.cageside.nl/event/boxing-a-b\nEND:VEVENT'}));
  const fresh=contents();
  assert.equal(fresh.stale,undefined);
  assert.equal(fresh.events[0].title,'A vs. B');
  assert.ok(Date.parse(fresh.fetchedAt)>Date.parse(previous.fetchedAt));
  let calls=0;
  await refresh(target,target,async()=>{calls++;return unavailable();});
  assert.equal(calls,0);
  assert.deepEqual(contents(),fresh);
});
test('Search retains older matching clips and news during an audio outage and ignores a late prior search',async()=>{
  let release;
  const w=open('basketball',async url=>{
    if(url.hostname==='itunes.apple.com')throw Error('offline');
    if(!url.hostname.startsWith('site.web') || !url.searchParams.has('query'))return {};
    const name=url.searchParams.get('query');
    if(name==='First Player')await new Promise(resolve=>{release=resolve;});
    const hit={displayName:name,date:day,link:{web:'https://www.espn.com/story'}};
    return {results:[{type:'article',contents:[hit,{...hit,displayName:'Other Player'}]},
      {type:'clips',contents:[hit,{...hit,link:{web:'https://espn.com.fake.test/'}},
        {...hit,link:{web:'https://www.espn.com/expired'},timeRestrictions:{expirationDate:day}}]}]};
  });
  try {
    const doc=w.document,field=doc.querySelector('input');
    for(const name of ['First Player','Second Player']){
      field.value=name;
      doc.querySelector('form').dispatchEvent(new w.Event('submit',{cancelable:true}));
      await wait();
    }
    release();await wait();
    const results=doc.querySelector('.sport-results');
    assert.match(results.textContent,/Second Player/);
    assert.doesNotMatch(results.textContent,/First Player|Other Player/);
    assert.match(results.textContent,/Archive/);
    assert.match(results.textContent,/Podcast search unavailable/);
    assert.equal(results.querySelectorAll('.sport-matches a').length,2);
    assert.equal(D.matches("Kylian Mbappé scores","mbappe"),true);
    assert.equal(D.matches("Summer League","mer"),false);
    assert.ok(D.archivedClips('Virat Kohli','cricket').length);
    assert.equal(D.archivedClips('Virat Kohli','basketball').length,0);
  } finally {w.close();}
});
test('Irrelevant retail offers and franchise or crash reports stay off the sports desks',()=>{
  for(const [desk,title] of [['boxing','Boxing Week Deals'],['sports','Boxing Week sales'],
    ['sports-investment','Fitness franchise ownership'],['sports-investment','Police crash team investigates a collision'],
    ['cricket','A century of history'],['cricket','Bank reports loss involving BCCI accounts']])assert.equal(R.accepts(title,desk),false,title);
  assert.ok(R.accepts('New stadium listed for sale','sports-investment'));
  assert.ok(R.accepts('Cricket team takes four wickets','cricket'));
});
test('Short given names resolve only with a matching surname and archived reports require the athlete ID',async()=>{
  assert.ok(D.nameMatches('Stephen Curry','Steph Curry'));
  assert.ok(!D.nameMatches('Stephen Jackson','Steph Curry'));
  assert.ok(!D.nameMatches('Stephen Curry','Ste'));
  const uid='s:40~l:46~a:101';
  const w=open('basketball',url=>{
    if(url.pathname.endsWith('/overview'))return {news:[uid,uid+'9'].map((id,i)=>({
      headline:i?'Incorrect match':'Career retrospective',published:day,type:'Story',
      links:{web:{href:'https://www.espn.com/story/'+i}},categories:[{type:'athlete',uid:id}]
    }))};
    if(url.pathname.endsWith('/search/v2'))return {results:[{type:'player',contents:[{
      uid,displayName:'Stephen Curry',sport:'basketball',defaultLeagueSlug:'nba',type:'player',id:'101'
    }]}]};
    return {};
  });
  try {
    w.document.querySelector('input').value='Steph Curry';
    w.document.querySelector('form').dispatchEvent(new w.Event('submit',{cancelable:true}));
    await wait();
    assert.equal(w.document.querySelector('.sport-profile h3').textContent,'Stephen Curry');
    const results=w.document.querySelector('.sport-matches').textContent;
    assert.match(results,/Career retrospective/);
    assert.doesNotMatch(results,/Incorrect match/);
  } finally {w.close();}
});
