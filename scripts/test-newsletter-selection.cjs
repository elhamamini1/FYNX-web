'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {JSDOM}=require('jsdom');
const source=readFileSync(require.resolve('../assets/js/world-features.js'),'utf8');
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
function setup(){
  const dom=new JSDOM('<main data-world-feature="newsletters"></main>',{url:'https://www.fynxfinanceworld.com/news/newsletters',runScripts:'outside-only'});
  const w=dom.window,calls=[];
  const desks=Object.fromEntries(['world','finance','sports'].map(slug=>[slug,{slug,label:slug,path:'/news/'+slug}]));
  w.FynxSections={desks};
  w.FynxCoverage={archive:slug=>({first:()=>new Promise((resolve,reject)=>calls.push({slug,resolve,reject}))}),href:()=>'/news/article'};
  w.localStorage.setItem('fynx-newsletters-v1','["world","finance"]');
  w.eval(source);
  const form=w.document.querySelector('form');
  return {w,calls,close:()=>w.close(),
    select(slugs){for(const input of form.querySelectorAll('input'))input.checked=slugs.includes(input.value);form.dispatchEvent(new w.Event('submit',{cancelable:true}));},
    sections:()=>[...w.document.querySelectorAll('.world-briefs section h2')].map(n=>n.textContent),
    text:()=>w.document.querySelector('.world-briefs').textContent};
}
for(const action of ['switch','clear','edition','stale-success']){
  test('obsolete newsletter request cannot append sections: '+action,async()=>{
    const a=setup();
    try{
      if(action==='clear')a.select([]);
      else if(action==='edition')a.w.document.dispatchEvent(new a.w.Event('fynx:edition-change'));
      else a.select(['sports']);
      if(action==='stale-success')a.calls[0].resolve({items:[]});
      else a.calls[0].reject(new Error('offline'));
      await flush();
      const expected=action==='clear'?[]:action==='edition'?['world']:['sports'];
      assert.deepEqual(a.sections(),expected);
      assert.deepEqual(a.calls.map(c=>c.slug),['world',...expected]);
      if(action==='clear')assert.equal(a.w.localStorage.getItem('fynx-newsletters-v1'),'[]');
      if(action==='switch')assert.equal(a.w.localStorage.getItem('fynx-newsletters-v1'),'["sports"]');
      if(expected.length){
        a.calls[1].resolve({items:[]});await flush();
        if(action==='edition'){assert.equal(a.calls[2].slug,'finance');a.calls[2].resolve({items:[]});await flush();}
        assert.deepEqual(a.sections(),action==='edition'?['world','finance']:expected);
        assert.match(a.text(),/No matching reports available/);
      }
    }finally{a.close();}
  });
}
test('current newsletter failure still reports an error and continues to the next desk',async()=>{
  const a=setup();
  try{
    a.calls[0].reject(new Error('offline'));await flush();
    assert.deepEqual(a.sections(),['world','finance']);
    assert.match(a.text(),/Reporting unavailable/);
    assert.equal(a.calls[1].slug,'finance');
    a.calls[1].resolve({items:[{title:'Finance report',source:'Publisher',publishedAt:Date.UTC(2026,11,12)}]});await flush();
    assert.match(a.text(),/Finance report/);
    assert.equal(a.w.document.querySelector('.world-briefs section:last-child div a').getAttribute('href'),'/news/article');
  }finally{a.close();}
});
