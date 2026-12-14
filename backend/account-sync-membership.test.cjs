'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {FakeDB}=require('./test-support/account-sync-fake-db.cjs');
const {createMembership}=require('./account-sync-membership.cjs');
const {PRODUCT,PRICES}=require('./consumer-live-policy.cjs');
const {PLANS}=require('./consumer-core.cjs');
const now=1800000000000;
function subscription(tier,id){
 return {id,customer:'cus_a',status:'active',livemode:true,metadata:{product:PRODUCT,fynx_uid:'alice',tier},
  items:{data:[{quantity:1,price:{id:PRICES[tier],type:'recurring',livemode:true,currency:'usd',unit_amount:PLANS[tier].cents,recurring:{interval:PLANS[tier].interval,interval_count:1,usage_type:'licensed'}}}]},
  latest_invoice:{livemode:true,customer:'cus_a',status:'paid'}};
}
function setup(pages){
 const db=new FakeDB().seed('fynxConsumerLive/alice',{customer:'cus_a'}),requests=[];
 const get=createMembership({db,now:()=>now,stripe:()=>({subscriptions:{list:async params=>{
  requests.push({...params});
  const page=pages[requests.length-1];if(!page)throw Error('Stripe unavailable');return page;
 }}})});
 return {get,requests};
}
test('web membership sync selects the highest verified paid tier irrespective of provider order',async()=>{
 const lo=subscription('starter','sub_low'),hi=subscription('pro','sub_high'),mid=subscription('plus','sub_mid');
 for(const data of [[lo,hi,mid],[mid,lo,hi],[hi,mid,lo]]){
  const {get}=setup([{data,has_more:false}]);const r=await get('alice');
  assert.equal(r.webTier,'pro');assert.equal(r.capabilities.webSimulation,true);assert.equal(r.capabilities.nativePro,false);
 }
});
test('web membership sync checks later pages before selecting a tier',async()=>{
 const {get,requests}=setup([{data:[subscription('starter','sub_low')],has_more:true},{data:[subscription('pro','sub_high')],has_more:false}]);
 const r=await get('alice');assert.equal(r.webTier,'pro');assert.equal(r.status,'verified');
 assert.equal(requests.length,2);assert.equal(requests[1].starting_after,'sub_low');
 assert.deepEqual(requests[1].expand,['data.latest_invoice']);
});
test('incomplete web subscription history is partial and never grants Stripe-derived paid capabilities',async()=>{
 const page={data:[subscription('starter','sub_low')],has_more:true};
 for(const pages of [[page,null],[page,page],[{data:[],has_more:true}],Array.from({length:10},(_,i)=>({data:[subscription('pro','sub_'+i)],has_more:true}))]){
  const {get,requests}=setup(pages);const r=await get('alice');
  assert.equal(r.status,'partial');assert.equal(r.webTier,null);
  assert.equal(r.capabilities.webAnalytics,false);assert.equal(r.capabilities.webSimulation,false);
  assert.ok(requests.length<=10);
 }
});
test('complete history preserves single-tier access and ignores unverified higher tiers',async()=>{
 const {get}=setup([{data:[subscription('plus','sub_mid'),{...subscription('pro','sub_high'),status:'past_due'}],has_more:false}]);
 const r=await get('alice');assert.equal(r.webTier,'plus');assert.equal(r.capabilities.webPortfolioTools,true);assert.equal(r.capabilities.webSimulation,false);
 const empty=await setup([{data:[],has_more:false}]).get('alice');assert.equal(empty.status,'verified');assert.equal(empty.webTier,null);
});
test('private web testers take precedence over owner flags without granting native benefits',async()=>{
 const db=new FakeDB();
 let tester='plus';
 const get=createMembership({db,now:()=>now,ownerOf:async()=>true,testerOf:async()=>tester});
 const result=await get('alice');
 assert.equal(result.webTier,'plus');assert.equal(result.nativeTier,'free');assert.ok(!result.owner);
 assert.equal(result.capabilities.webPortfolioTools,true);assert.equal(result.capabilities.webSimulation,false);
 tester='free';
 assert.equal((await get('alice')).webTier,null);
 tester=null;
 assert.equal((await get('alice')).webTier,'pro');
});

test('a verified Professional subscription supersedes a complimentary web seat',async()=>{
 const db=new FakeDB().seed('fynxConsumerLive/alice',{customer:'cus_a'});
 const get=createMembership({db,now:()=>now,testerOf:async()=>'plus',
  stripe:()=>({subscriptions:{list:async()=>({data:[subscription('pro','sub_pro')],has_more:false})}})});
 const result=await get('alice');
 assert.equal(result.webTier,'pro');assert.ok(!result.webTest);
 assert.equal(result.capabilities.webSimulation,true);
});
