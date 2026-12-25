'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {OFFERS,announced,valid,offerFor,checkoutFields,trialAccepted}=require('./consumer-offers.cjs');
const {billingIssue,planForSubscription,PRODUCT,PRICES}=require('./consumer-live-policy.cjs'),{PLANS}=require('./consumer-core.cjs');
const trial={id:'trial-7',approved:true,kind:'trial',tiers:['plus'],days:7,starts:'2027-02-01',ends:'2027-03-01'},now=Date.parse('2027-02-10T12:00:00Z');
test('no offer is active without a reviewed approval',()=>{
 assert(OFFERS.every(o=>o.approved===false),'switching an offer on needs the owner\u2019s approval');assert.deepEqual(announced(now),[]);
 for(const bad of [{...trial,approved:false},{...trial,approved:'yes'},{...trial,days:0},{...trial,days:365},{...trial,tiers:['free']},{...trial,ends:'2027-01-01'},{...trial,kind:'coupon'},null])assert.equal(valid(bad),false);
 assert.equal(offerFor({tier:'plus',previousSubscriptions:[],now}),null);assert.deepEqual(checkoutFields(null),{});
});
test('an approved offer reaches first-time members of that plan inside its dates only',()=>{
 const offers=[trial],ask=x=>offerFor({tier:'plus',previousSubscriptions:[],now,offers,...x});
 assert.equal(ask().id,'trial-7');assert.deepEqual(announced(now,offers),[{kind:'trial',tiers:['plus'],days:7}]);assert.equal(ask({tier:'pro'}),null);assert.equal(ask({previousSubscriptions:[{}]}),null);assert.equal(ask({previousSubscriptions:undefined}),null);assert.equal(ask({now:Date.parse('2027-03-01T00:00:00Z')}),null);
 assert.equal(checkoutFields(trial).subscription_data.trial_period_days,7);assert.equal(checkoutFields(trial).payment_method_collection,'always');
 assert.deepEqual(checkoutFields({...trial,kind:'coupon',coupon:'WELCOME'}),{discounts:[{coupon:'WELCOME'}]});
});
test('a trial opens access only for the approved offer, plan and time',()=>{
 const sub={status:'trialing',trial_end:now/1000+60,metadata:{offer:'trial-7',tier:'plus'}};
 assert.equal(trialAccepted(sub,now,[trial]),true);assert.equal(trialAccepted(sub,now,[]),false);assert.equal(trialAccepted({...sub,trial_end:now/1000-1},now,[trial]),false);assert.equal(trialAccepted({...sub,metadata:{offer:'trial-7',tier:'pro'}},now,[trial]),false);
});
const base=(status,extra={})=>({status,customer:'cus',livemode:true,metadata:{product:PRODUCT,fynx_uid:'u',tier:'plus'},...extra});
test('billing problems are reported in fixed words for the right member only',()=>{
 for(const [status,reason] of [['past_due','payment-failed'],['unpaid','payment-failed'],['incomplete','payment-incomplete'],['paused','paused']])assert.deepEqual(billingIssue([base(status)],'u','cus'),{reason,tier:'plus'});
 for(const sub of [base('active'),base('canceled'),base('incomplete_expired'),base('past_due',{customer:'other'}),base('past_due',{livemode:false}),base('past_due',{metadata:{product:'other',fynx_uid:'u',tier:'plus'}})])assert.equal(billingIssue([sub],'u','cus'),null);
 assert.equal(billingIssue(undefined,'u','cus'),null);
});
test('an unapproved trial never opens paid access',()=>{
 const sub={...base('trialing'),trial_end:Date.now()/1000+9999,items:{data:[{quantity:1,price:{id:PRICES.plus,livemode:true,type:'recurring',unit_amount:PLANS.plus.cents,currency:'usd',recurring:{interval:'month',interval_count:1,usage_type:'licensed'}}}]},latest_invoice:{customer:'cus',livemode:true,status:'paid'}};
 assert.equal(planForSubscription(sub,'u','cus'),null);assert.equal(planForSubscription({...sub,status:'active'},'u','cus'),'plus');
});
