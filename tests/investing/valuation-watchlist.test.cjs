'use strict';
// Test the existing worker with in-memory state and simulated delivery only.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const worker=readFileSync(require.resolve('../../assets/js/desk/market-alert-worker.js'),'utf8');

function fixture(){
  let stored={rules:{},state:{}},scan,fetches=0;
  const events={},deliveries=[];
  const self={
    location:{origin:'https://valuation.test'},
    addEventListener(name,callback){events[name]=callback;},
    registration:{
      async getNotifications(){return [];},
      async showNotification(title,{body}){deliveries.push([title,body]);}
    }
  };
  const permission={permission:'granted'};
  const context=vm.createContext({
    self,Notification:permission,AbortSignal,
    fetch:async()=>{fetches++;return {ok:true,json:async()=>scan};},
    memory:async action=>{const next=action(stored);if(next!==stored)stored=next;return stored;}
  });
  vm.runInContext(worker+'\nsettings=memory;',context);
  function send(type,price,time,rules){
    scan={stocks:{asOf:new Date(time).toISOString(),rows:[['AAPL','Example',price]]}};
    return new Promise((resolve,reject)=>events.message({origin:self.location.origin,data:{type,rules},ports:[{postMessage:resolve}],waitUntil(p){p.catch(reject);}}));
  }
  return {permission,send,deliveries,fetches:()=>fetches};
}
test('Watchlist target respects repeated, stale and crossing snapshots, replacement and opt-out',async()=>{
  const {permission,send,deliveries,fetches}=fixture();
  const t=Date.now()-60000,rule={AAPL:{side:'below',price:100}};
  assert.equal((await send('configure',101,t,rule)).alerts,0);
  assert.equal((await send('check',100,t+1000)).alerts,1);
  assert.equal((await send('check',99,t+1000)).alerts,0);
  assert.equal((await send('configure',99,t+2000,rule)).alerts,0);
  assert.equal((await send('check',101,t-37*3600000)).checked,0);
  assert.equal((await send('check',99,t+3000)).alerts,0);
  assert.equal((await send('check',101,t+4000)).alerts,0);
  assert.equal((await send('check',99,t+5000)).alerts,1);
  assert.equal((await send('configure',99,t+6000,{AAPL:{price:110,side:'above'}})).alerts,0);
  assert.equal((await send('check',111,t+7000)).alerts,1);
  const before=fetches();
  permission.permission='denied';
  assert.equal((await send('check',99,t+8000)).denied,true);
  assert.equal((await send('stop',99,t+9000)).idle,true);
  permission.permission='granted';
  assert.equal((await send('check',120,t+10000)).idle,true);
  assert.equal(fetches(),before);
  assert.equal(deliveries.length,3);
});
test('Scenario exposure counts only priced positions, compares covered values and preserves missing cases',()=>{
  const {exposure}=require('../../backend/valuation.js');
  const holdings=[{symbol:'A',price:20,value:200,modelCases:[null,22,30]},
    {symbol:'B',price:10,value:50,modelCases:[8,9,12]},
    {symbol:'Fund',price:100,value:250},{symbol:'Unknown',price:null,value:500}];
  const bear=exposure(holdings,0),base=exposure(holdings,1),bull=exposure(holdings,2);
  assert.equal(bear.coverage,10);
  assert.equal(bear.modeled,40);
  assert.equal(base.coverage,50);
  assert.equal(base.modeled,265);
  assert.ok(Math.abs(base.gap-6)<1e-8);
  assert.equal(bull.modeled,360);
  assert.deepEqual(base.excluded,['Fund','Unknown']);
  assert.equal(exposure(holdings.slice(2),1).modeled,null);
  assert.equal(exposure([],1).coverage,null);
  assert.throws(()=>exposure(holdings,3));
});
