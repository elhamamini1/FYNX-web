'use strict';
const {createHash}=require('node:crypto');
function canonical(value){
 if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
 if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
 return JSON.stringify(value);
}
const payloadHash=value=>createHash('sha256').update(canonical(value)).digest('hex');
function validateInput(value){return value!==null&&typeof value==='object'&&!Array.isArray(value)&&Buffer.byteLength(JSON.stringify(value),'utf8')<=20000;}
const plans=require('./developer-plans.cjs');
// Paid plans apply only in the live environment and only while the billing check is fresh (fail closed to Free).
// The verified FYNX owner (owner-access.cjs) gets complimentary unlimited monthly calls with no overage billing.
// The per-second rate (infrastructure protection) stays at the highest standard plan's rate.
function ownerLimits(){const top=plans.limitsFor('business');return {...top,plan:'owner',name:'FYNX Owner',monthlyCalls:1e12,overage:false,overageBlockCents:null,monthlyPrice:0,unlimited:true,lifetime:true};}
// enterprise: limits from an active FYNX Enterprise agreement (enterprise-core.orgLimits), live environment only.
// They replace the member's personal plan: the allocation is the monthly ceiling and there is never billed overage.
function enterpriseLimits(e){return {plan:'enterprise',name:'Enterprise',monthlyCalls:e.monthlyCalls,rps:e.rps,overage:false,overageBlockCents:null,maxOverageMultiple:plans.MAX_OVERAGE_MULTIPLE,monthlyPrice:null,orgId:e.orgId||null};}
function entitlement(profile,env,now=Date.now(),{owner=false,enterprise=null}={}){
 if(owner===true)return ownerLimits();
 if(env==='live'&&enterprise&&Number.isSafeInteger(enterprise.monthlyCalls)&&enterprise.monthlyCalls>0&&Number.isSafeInteger(enterprise.rps)&&enterprise.rps>0)return enterpriseLimits(enterprise);
 const paid=env==='live'&&plans.isPlan(profile.plan)&&profile.plan!=='free'&&profile.planCheckedUntil>now;
 return plans.limitsFor(paid?profile.plan:'free');
}
// Monthly request ceiling. Without an explicit customer-saved cap it is the included allowance, so nobody is billed
// for overage they did not opt into. An explicit cap may exceed the allowance only on plans that sell overage.
function effectiveCap(profile,limits){
 const saved=Number.isSafeInteger(profile.requestCap)&&profile.requestCap>0?profile.requestCap:null;
 if(saved===null)return limits.monthlyCalls;
 return Math.min(saved,profile.requestCapExplicit&&limits.overage?plans.capCeiling(limits):limits.monthlyCalls);
}
module.exports={canonical,payloadHash,validateInput,entitlement,effectiveCap,ownerLimits,enterpriseLimits};
