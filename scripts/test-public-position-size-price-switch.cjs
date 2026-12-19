'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),{readFileSync}=require('node:fs'),{resolve}=require('node:path'),{runInNewContext}=require('node:vm');
const html=readFileSync(process.env.POSITION_SIZE_HTML||resolve(__dirname,'../tools/position-size.html'),'utf8');
const start=html.indexOf('    async function refreshPrice(){'),end=html.indexOf('    function startAutoUpdates(){',start);
assert.ok(start>=0&&end>start);
const code=html.slice(start,end);
function fixture(response){
 const state=runInNewContext(
  `let currentPrice=1.2,manualMode=false,priceRequest=0,referenceDate='';let clears=0,loading=false;
   const els={pair:{value:'GBP/CAD'},priceValue:{},priceStatus:{},manualPriceRow:{style:{}},manualPrice:{value:'1.3'}};
   const baseQuote=()=>({base:'GBP',quote:'CAD'}),isGoldPair=()=>false,displayedPrice=(_,p)=>String(p),readNumber=Number;
   const stopAutoUpdates=()=>{},setMessage=()=>{},setLoading=v=>{loading=v},clearResults=()=>{clears++};
   const fxConvert=async (...args)=>response(...args);
   ${code}
   ({refreshPrice,manualSwitch:()=>{manualMode=true;++priceRequest;currentPrice=1.3},get:()=>[currentPrice,clears,manualMode,loading]})`,
  {response});
 return state;
}
test('unchanged automatic reference retains the matching result',async()=>{
 const f=fixture(()=>1.2);await f.refreshPrice();assert.deepEqual(Array.from(f.get()),[1.2,0,false,false]);
});
test('changed automatic reference invalidates the previous sizing result',async()=>{
 const f=fixture(()=>1.25);await f.refreshPrice();assert.deepEqual(Array.from(f.get()),[1.25,1,false,false]);
});
test('fallback to manual discards a result based on the old reference',async()=>{
 const f=fixture(()=>{throw Error('offline')});await f.refreshPrice();assert.deepEqual(Array.from(f.get()),[1.3,1,true,false]);
});
test('discarded reference request cannot clear results from a newer mode',async()=>{
 let finish;const f=fixture(()=>new Promise(resolve=>{finish=resolve}));const pending=f.refreshPrice();
 f.manualSwitch();finish(1.25);await pending;assert.deepEqual(Array.from(f.get()).slice(0,3),[1.3,0,true]);
});

test('stop comparison CSV tracks displayed rows and cannot export after clearing',()=>{
 const start=html.indexOf('    const stopsExport ='),end=html.indexOf('    function clearResults()',start);
 const els={};
 const node=id=>els[id]??={isConnected:true,addEventListener(_,cb){this.click=cb}};
 let csv,filename;
 const document={getElementById:node,createElement(){return {click(){filename=this.download;},remove(){}}},body:{append(){}}};
 const URL={createObjectURL(blob){csv=blob.parts[0];return 'blob:test';},revokeObjectURL(){}};
 const globals={document,URL,Blob:class{constructor(parts){this.parts=parts;}},setTimeout:fn=>fn()};
 const {renderStopTable}=runInNewContext(`
   const fmt = (n,d)=>Number(n).toFixed(d);
   const positionSizeLots=(risk,stop,pip)=>Math.floor(risk/stop/pip*100)/100;
   ${html.slice(start,end)}
   ({renderStopTable})
 `,globals);
 renderStopTable(100,33,10,'EUR/USD');
 assert.equal(els.stopsExport.disabled,false);
 els.stopsExport.click();
 assert.equal(filename,'fynx-position-size-stop-comparison.csv');
 assert.match(csv,/EUR\/USD,33,yes,0\.30,99\.00,1\.00,modeled_before_costs/);
 assert.match(els.stopsRows.innerHTML,/<td>33 \(yours\)<\/td><td>0\.30<\/td><td>\$99\.00<\/td>/);
 assert.equal(csv.trimEnd().split('\r\n').length,11);
 renderStopTable(.1,33,10,'EUR/USD');
 els.stopsExport.click();
 assert.match(csv,/EUR\/USD,33,yes,,,,below_minimum_lot/);
 renderStopTable(0,0,0);
 assert.equal(els.stopsExport.disabled,true);
 assert.equal(els.stopsBox.hidden,true);
 assert.equal(els.stopsExportStatus.textContent,'');
 csv=undefined;
 els.stopsExport.click();
 assert.equal(csv,undefined);
});
