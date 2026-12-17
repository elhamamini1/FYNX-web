'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const js=fs.readFileSync(path.join(__dirname,'../assets/js/terminal/markets-dash.js'),'utf8');
function open(t, permitted=true){
 const dom=new JSDOM('<section></section>',{runScripts:'outside-only'}),w=dom.window,doc=w.document,requests=[];
 t.after(()=>w.close());
 const group=(name,quadrant,score)=>({name,quadrant,score,cap:1e10,rs3m:2,momentum:1,leaders:[]});
 const groups=[group('Alpha','Leading',90),group('Beta','Lagging',80),group('Gamma','Leading',70),group('Delta',null,60)];
 const hooks={finite:Number.isFinite,pref:(_,fallback)=>fallback,setPref(){},pct:n=>String(n),signed:n=>String(n),tone:()=>'',SHORT_SECTOR:{},
  T:{report(){}},PG:{pageTabs:()=>doc.createElement('div')},
  el:(tag,cls='',text='')=>Object.assign(doc.createElement(tag),{className:cls,textContent:text}),
  btn:(label,cls,click)=>Object.assign(doc.createElement('button'),{textContent:label,className:cls,onclick:click}),
  svg:(tag,attr={})=>{const item=doc.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attr).forEach(([k,v])=>item.setAttribute(k,v));return item;}};
 Object.assign(w,hooks);
 w.FYNXPlan={server:async args=>{requests.push(args);if(!permitted)throw Object.assign(Error('blocked'),{code:'permission-denied'});return {groups,benchmark:{},generatedAt:'2026-12-15T00:00:00Z'};}};
 const inner=js.slice(js.indexOf('  const QUAD ='),js.indexOf("  T.PAGE_NAMES.push('OVERVIEW'"));
 w.eval(inner+"\nadvanced(document.querySelector('section'),()=>true);");
 const ready=new Promise(resolve=>setImmediate(resolve));
 const change=value=>{const sel=doc.querySelector('select');sel.value=value;sel.dispatchEvent(new w.Event('change'));return sel;};
 const visible=()=>[...doc.querySelectorAll('.ia-table tr')].filter(x=>!x.hidden&&x.firstElementChild?.tagName==='TD').map(r=>[r.firstElementChild.textContent,r.children[1].textContent]);
 return {doc,requests,ready,change,visible};
}
test('filter keeps original ranks, full map, focus, and no extra backend calls',async t=>{
 const f=open(t);await f.ready;
 const select=f.doc.querySelector('[aria-label="Filter ranked table by rotation"]');
 assert.ok(select);select.focus();
 const points=f.doc.querySelectorAll('.ia-map circle').length;
 f.change('Leading');assert.deepEqual(f.visible(),[['1','Alpha'],['3','Gamma']]);
 assert.equal(f.doc.querySelectorAll('.ia-map circle').length,points);
 assert.equal(f.doc.activeElement,select);
 assert.match(f.doc.querySelector('[role="status"]').textContent,/Showing 2 of 4/);
 f.change('Weakening');assert.deepEqual(f.visible(),[]);
 assert.match(f.doc.querySelector('[role="status"]').textContent,/No groups match/);
 f.change('');assert.deepEqual(f.visible().map(x=>x[1]),['Alpha','Beta','Gamma','Delta']);
 assert.equal(f.requests.length,1);
});
test('denied plan retains the existing lock and has no filter or ranking',async t=>{
 const f=open(t,false);await f.ready;
 assert.match(f.doc.body.textContent,/part of FYNX Pro/);
 assert.equal(f.doc.querySelector('select'),null);
 assert.equal(f.doc.querySelector('.ia-table'),null);
});
