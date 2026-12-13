'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { JSDOM } = require('jsdom');
const root=join(__dirname,'..');
const read=p=>readFileSync(join(root,p),'utf8');
const load=p=>read('assets/js/'+p+'.js');
const stamp=delta=>new Date(Date.now()-delta*86400000-1000).toISOString();
const id=i=>i.toString(16).padStart(64,'0');
const card=(n,language='en',edition='us')=>({ id:id(n), title:language+' primary '+n, language, edition,
  url:'https://primary.test/story/'+n, source:'Primary publisher', publishedAt:stamp(0), schemaVersion:2 });
const archived=(n,language='es',age=0,url='https://archive.test/story/'+n)=>[stamp(age),language+' archive '+n,url,language,id(n)];
const fetchData=reports=>({source:'https://www.gdeltproject.org/',fetchedAt:stamp(0),reports});
const settle=async()=>{for(let n=0;n<6;n++)await new Promise(setImmediate);};
function setup(t,{lang='es',primary,archive,desk='economics',raw}={}){
  const d=new JSDOM(read('news/'+desk+'.html'),{url:'https://www.fynxfinanceworld.com/news/'+desk+'?lang='+lang,runScripts:'outside-only'});
  t.after(()=>d.window.close());
  const {window:w}=d,doc=w.document,calls=[];let edition='us';
  w.setInterval=()=>1;
  w.FynxEdition={get:()=>edition};
  w.FynxTranslate={language:lang};
  w.FYNXMarketIntelligenceData={loadHeadlines:async(_cat,{edition:e})=>({status:'fresh',fetchedAt:stamp(0),items:primary?primary(e):Array.from({length:25},(_,n)=>card(n+1,'en',e))})};
  w.fetch=async url=>{
    calls.push(url);
    if(raw) return raw(url);
    if(String(url).startsWith('https://raw.githubusercontent.com/'))return {ok:true,json:async()=>fetchData(archive||[])};
    return {ok:false};
  };
  w.eval(load('coverage'));w.eval(load('newsroom-page'));
  const links=()=>[...doc.querySelectorAll('article.newsroom-story h2 a,article.newsroom-story h3 a')];
  return {calls,doc,links,readArticle:link=>w.FynxCoverage.read(new w.URL(link.href).searchParams),titles:()=>links().map(n=>n.textContent.trim()),
    button:doc.querySelector('[data-newsroom-more]'),setEdition(e){edition=e;doc.dispatchEvent(new w.Event('fynx:edition-change'));}};
}
const hosted=app=>app.calls.filter(url=>String(url).startsWith('https://raw.githubusercontent.com/'));
test('Spanish Economics starts with recent Spanish and then distinct primary fallbacks',async t=>{
  const reports=Array.from({length:8},(_,n)=>archived(n+100));
  // Same publisher URL with tracking parameters must not appear in both languages.
  reports.push(archived(111,'es',1,'https://primary.test/story/1?utm_source=fixture'),archived(112,'es',15),archived(113,'fr'));
  const p=setup(t,{archive:reports});await settle();
  assert.equal(p.links().length,10);
  assert.equal(p.titles().filter(x=>x.startsWith('es ')).length,9);
  assert.match(p.titles()[9],/^en primary 2\b/);
  assert.ok(p.links().slice(0,9).every(x=>x.href.includes('/news/article?')&&x.href.includes('lang=es')));
  const opened=await p.readArticle(p.links()[0]);
  assert.equal(opened.language,'es');
  assert.equal(opened.coverageLevel,'headline-only');
  assert.match(opened.sourceUrl,/^https:\/\/archive\.test\//);
  assert.equal(hosted(p).length,1);
  assert.match(p.doc.querySelector('[data-newsroom-status]').textContent,/section archive/);
  const first=p.links()[0];p.button.click();await settle();
  assert.equal(p.links().length,20);assert.equal(p.links()[0],first);
  p.button.click();await settle();assert.equal(p.links().length,30);
  assert.equal(new Set(p.titles()).size,30);assert.equal(hosted(p).length,1);
});
test('French Finance works without relabeling the original content',async t=>{
  const p=setup(t,{desk:'finance',lang:'fr',archive:[archived(120,'fr'),archived(121,'es'),archived(122,'en')]});await settle();
  assert.match(p.titles()[0],/^fr archive 120/);
  assert.match(p.links()[0].href,/lang=fr/);
  assert.match(p.titles()[1],/^en primary 1/);
  assert.doesNotMatch(p.titles().join(' '),/es archive|en archive/);
});
test('English and unsupported archive languages do not fetch an early hosted index',async t=>{
  for(const lang of ['en','de']){
    const p=setup(t,{lang,archive:[archived(130)]});await settle();
    assert.equal(hosted(p).length,0);assert.match(p.titles()[0],/^en primary 1/);assert.equal(p.links().length,10);
  }
});
test('ten preferred primary reports remain ahead without requesting the hosted archive',async t=>{
  const p=setup(t,{primary:()=>Array.from({length:22},(_,n)=>card(n+1,n%2?'es':'en'))});await settle();
  assert.equal(hosted(p).length,0);assert.ok(p.titles().every(x=>x.startsWith('es primary ')));
});
test('a missing archive preserves the primary feed and clears the busy state',async t=>{
  const p=setup(t,{raw:async()=>({ok:false})});await settle();
  assert.equal(hosted(p).length,1);assert.equal(p.links().length,10);
  assert.match(p.titles()[0],/^en primary 1/);
  assert.equal(p.doc.querySelector('[data-newsroom-stories]').getAttribute('aria-busy'),'false');
});
test('a saved archive headline remains labeled and dates older than seven days do not displace the lead',async t=>{
  const p=setup(t,{raw:async url=>String(url).startsWith('https://raw.githubusercontent.com/')
    ?{ok:true,json:async()=>({...fetchData([archived(122,'es',12),archived(123,'es',2)]),fetchedAt:stamp(1)})}:{ok:false}});await settle();
  assert.match(p.titles()[0],/^es archive 123/);
  assert.equal(p.doc.querySelector('article.newsroom-story .newsroom-saved-label')?.textContent,'Saved coverage');
  assert.match(p.titles()[1],/^en primary 1/);
});
test('a delayed archive cannot restore the previous edition after selection changes',async t=>{
  let respond;
  const pending=new Promise(r=>{respond=r;});
  const p=setup(t,{primary:ed=>Array.from({length:20},(_,n)=>card(n+(ed==='us'?1:30),ed==='us'?'en':'es',ed)),
    raw:async url=>String(url).startsWith('https://raw.githubusercontent.com/')?pending:{ok:false}});
  await settle();assert.equal(hosted(p).length,1);
  p.setEdition('uk');await settle();
  const first=p.links()[0];assert.match(first.textContent,/es primary 30/);
  respond({ok:true,json:async()=>fetchData([archived(140)])});await settle();
  assert.equal(p.links()[0],first);
});
