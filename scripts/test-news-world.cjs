'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const {groups,desks}=require('../assets/js/public-sections.js');
const snapshot=require('./news-seed.json');
const {matchReports}=require('../fn/search.js');
const handler=require('../fn/world.js');
const sha=url=>createHash('sha256').update(url).digest('hex');
const source=readFileSync(require.resolve('../assets/js/coverage.js'),'utf8');
const at=Date.parse(snapshot.fetchedAt);
function feed(desk){
  const reports=snapshot.desks[desk].map(i=>snapshot.reports[i]).map(r=>[...r,sha(r[2])]);
  return {reports,source:snapshot.source,fetchedAt:snapshot.fetchedAt};
}
function setup(fetch){
  const dom=new JSDOM('<html lang="en"><main></main></html>',{url:'https://www.fynxfinanceworld.com/news/sports',runScripts:'outside-only'});
  const w=dom.window;
  w.Date.now=()=>at;
  w.fetch=fetch;
  w.eval(source);
  return {api:w.FynxCoverage,close:()=>w.close()};
}
test('every newsroom destination has dated, credited, unique source records',()=>{
  const links=groups.flatMap(g=>g.entries.map(e=>e.path));
  assert.equal(links.length,new Set(links).size);
  assert.equal(snapshot.source,'https://www.gdeltproject.org/');
  for(const slug of Object.keys(desks)){
    const seen=new Set();
    for(const [date,title,url,language] of feed(slug).reports){
      assert.ok(Date.parse(date)<=at);
      assert.ok(title.trim() && ['en','es','fr'].includes(language));
      assert.equal(new URL(url).protocol,'https:');
      assert.ok(!seen.has(url));
      seen.add(url);
    }
    assert.ok(seen.size,slug);
  }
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
