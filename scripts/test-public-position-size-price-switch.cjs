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
