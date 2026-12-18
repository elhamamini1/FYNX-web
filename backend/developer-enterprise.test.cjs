// FYNX Enterprise allocations in the real gateway request path (runOperation) against an in-memory Firestore.
const {test}=require('node:test');const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const {entitlement,effectiveCap}=require('./developer-core.cjs');
function harness(profile,treasury){
 const docs=new Map(),flushes=[];
 const snap=p=>({exists:docs.has(p),id:p.split('/').pop(),data:()=>docs.get(p)});
 const ref=p=>({path:p,id:p.split('/').pop(),get:async()=>snap(p),set:async(v,o)=>docs.set(p,o?.merge?{...docs.get(p),...v}:v),collection:n=>col(p+'/'+n)});
 const col=p=>({doc:id=>ref(p+'/'+(id||Math.random().toString(36).slice(2))),limit:()=>({path:p}),orderBy:()=>col(p)});
 const db={collection:p=>col(p),runTransaction:async f=>{const writes=[];const out=await f({get:async r=>snap(r.path),set:(r,v,o)=>writes.push(()=>docs.set(r.path,o?.merge?{...docs.get(r.path),...v}:v)),create:(r,v)=>{if(docs.has(r.path))throw Error('exists '+r.path);writes.push(()=>docs.set(r.path,v));},update:(r,v)=>writes.push(()=>docs.set(r.path,{...docs.get(r.path),...v}))});writes.forEach(w=>w());return out;}};
 docs.set('fynxDevelopers/u',profile);
 class HttpsError extends Error{constructor(code,message){super(message);this.code=code;}}
 const fn={https:{HttpsError,onCall:f=>f,onRequest:f=>f}};
 const stubs={'firebase-functions/v1':{...fn,runWith:()=>fn},'firebase-functions/logger':{info(){},error(){},warn(){}},'firebase-admin':{firestore:Object.assign(()=>db,{FieldPath:{documentId:()=>'__id__'}}),auth:()=>({})},
  './developer-billing.cjs':{flushMeter:async uid=>{flushes.push(uid);return {reported:1};},refresh:async()=>({})}};
 if(treasury)stubs['./developer-treasury.cjs']=treasury;
 const dir=__dirname,module={exports:{}};
 vm.runInNewContext(fs.readFileSync(path.join(dir,'developer-api.cjs'),'utf8'),{module,exports:module.exports,require:n=>stubs[n]||require(n.startsWith('.')?path.join(dir,n):n),Date,Math,JSON,Buffer,console,process,setTimeout});
 const month=new Date().toISOString().slice(0,7);
 const usage=(env,calls,extra={})=>docs.set(`fynxDevelopers/u/environments/${env}/usage/${month}`,{calls,...extra});
 const run=(env='live',route='/v1/markets/exchanges',input={})=>module.exports._test.runOperation('u',env,route,input);
 const queue=env=>[...docs.keys()].filter(k=>k.startsWith(`fynxDevelopers/u/environments/${env}/meterQueue/`)).map(k=>({id:k.split('/').pop(),...docs.get(k)}));
 return {docs,flushes,usage,run,queue,month,reset:()=>{for(const k of [...docs.keys()])if(k.includes('/rate')||k.includes('/private/'))docs.delete(k);}};
}
const paid={plan:'developer',planCheckedUntil:Date.now()+3600000,stripeLiveCustomer:'cus_1',requestCap:27500,requestCapExplicit:true};
function member(h,{status='active',allocation=100,rps=50,closed=false}={}){
 h.docs.set('fynxUserOrgs/u',{orgId:'org1',role:'developer'});
 h.docs.set('fynxOrganizations/org1',{settings:{name:'Org'},contract:{status,seats:5,monthlyCalls:1000,rps,whiteLabel:false},closed});
 h.docs.set('fynxOrganizations/org1/members/u',{uid:'u',role:'developer',allocation});
}
test('an active agreement replaces the personal plan: the allocation is the live monthly ceiling and nothing is metered',async()=>{
 const h=harness(paid);member(h);
 h.usage('live',99);const r=await h.run();assert.equal(r.limit,100);assert.equal(r.remaining,0);
 h.reset();await assert.rejects(h.run(),/Monthly allowance or your saved request cap reached/);
 assert.equal(h.queue('live').length,0,'enterprise calls are never billed as overage');assert.equal(h.flushes.length,0);
});
test('test keys keep the free test allowance regardless of the agreement',async()=>{
 const h=harness(paid);member(h,{allocation:5});h.usage('test',10);
 const r=await h.run('test');assert.equal(r.limit,1000);
});
test('pending, suspended or closed organizations and zero allocations fall back to the personal plan',async()=>{
 for(const opts of [{status:'pending'},{status:'suspended'},{closed:true},{allocation:0}]){
  const h=harness(paid);member(h,opts);h.usage('live',100);
  const r=await h.run();assert.equal(r.limit,27500,JSON.stringify(opts));
 }
});
test('a user who left the organization keeps only their personal plan',async()=>{
 const h=harness(paid);member(h);h.docs.delete('fynxOrganizations/org1/members/u');h.usage('live',100);
 assert.equal((await h.run()).limit,27500);
});
test('entitlement: enterprise limits apply only live, never above the owner, with contract rps and no overage',()=>{
 const e={plan:'enterprise',monthlyCalls:5000,rps:40,orgId:'o'};
 const live=entitlement({},'live',Date.now(),{enterprise:e});
 assert.deepEqual([live.plan,live.monthlyCalls,live.rps,live.overage],['enterprise',5000,40,false]);
 assert.equal(entitlement({},'test',Date.now(),{enterprise:e}).plan,'free');
 assert.equal(entitlement({},'live',Date.now(),{owner:true,enterprise:e}).plan,'owner');
 assert.equal(entitlement({},'live',Date.now(),{enterprise:{monthlyCalls:0,rps:10}}).plan,'free');
 // A saved cap can lower the allocation but never raise it.
 assert.equal(effectiveCap({requestCap:3000,requestCapExplicit:true},live),3000);
 assert.equal(effectiveCap({requestCap:9000,requestCapExplicit:true},live),5000);
});
