'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const script=fs.readFileSync('assets/js/terminal-landing-live.js','utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
for(const kind of ['offline','hung']){
  test('briefing recovery with '+kind+' feeds and a partial quote panel', async t=>{
    const dom=new JSDOM(`<div id="fw-lead"></div>
      <button id="fw-retry" hidden>Retry</button>
      <div id="landingHeadlineGrid" aria-busy="true"></div><div id="landingHeadlineStatus"></div>
      <div id="landingLiveNews" aria-busy="true"></div><div id="landingNewsStatus"></div>
      <table><tbody id="landingQuoteRows"></tbody></table><div id="landingQuoteStatus"></div>`,
      {runScripts:'outside-only',url:'https://example.org',pretendToBeVisual:true});
    const w=dom.window,find=id=>w.document.getElementById(id),timers=new Map();
    t.after(()=>w.close());
    let clock=0,count=0,recovered=false;
    w.setTimeout=(fn,ms)=>{timers.set(fn,{at:clock+ms});return fn;};
    w.clearTimeout=fn=>timers.delete(fn);
    w.setInterval=()=>0;
    async function advance(ms){
      clock+=ms;
      for(const [fn,{at}] of timers)if(at<=clock){timers.delete(fn);fn();}
      await tick();
    }
    const failure=()=>kind==='hung'?new Promise(()=>{}):Promise.reject(Error('offline'));
    const story={title:'Fixture',url:'https://example.org/article',source:'Fixture Outlet',publishedAt:'2026-12-27T10:00Z'};
    w.Date.now=()=>Date.parse('2026-12-27T12:00Z')+clock;
    w.FynxCoverage={starter:failure,href:()=>'/news/article?id=fixture'};
    w.FynxTerminalData={instruments:[],loadQuotes:()=>Promise.reject(Error('no prices')),
      loadBriefing:()=>{count++;return recovered?Promise.resolve({schemaVersion:2,items:[story]}):failure();}};
    w.eval(script);
    await tick();
    w.dispatchEvent(new w.Event('fynx:news-updated'));
    await tick();
    if(kind==='hung')assert.equal(count,1);
    await advance(10000);
    const retry=find('fw-retry');
    console.log(kind,JSON.stringify({busy:find('landingLiveNews').getAttribute('aria-busy'),retry:!retry.hidden,elapsed:clock}));
    assert.equal(find('landingLiveNews').getAttribute('aria-busy'),'false');
    assert.equal(find('landingHeadlineGrid').getAttribute('aria-busy'),'false');
    assert.equal(retry.hidden,false);
    recovered=true;
    retry.click();await tick();
    const lead=find('fw-lead');
    assert.equal(retry.hidden,true);
    assert.equal(lead.querySelector('a').getAttribute('href'),'/news/article?id=fixture');
    const original=lead.textContent;
    assert.match(original,/Fixture Outlet.*2026/);
    recovered=false;
    w.dispatchEvent(new w.Event('fynx:news-updated'));await tick();await advance(10000);
    assert.equal(retry.hidden,false);
    assert.equal(lead.textContent,original);
    assert.match(find('landingHeadlineStatus').textContent,/previous reporting/);
    assert.equal(find('landingHeadlineGrid').querySelectorAll('article').length,1);
  });
}
