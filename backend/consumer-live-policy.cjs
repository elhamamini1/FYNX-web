'use strict';
const {PLANS}=require('./consumer-core.cjs');
const {trialAccepted}=require('./consumer-offers.cjs');
const PRODUCT='fynx_consumer_live';
const LEGACY_PRICES=Object.freeze({starter:'price_1UKRLQKF1DV2t1wM2UGmB0Y6',plus:'price_1UKRMFKF1DV2t1wMgCkO7SlM',pro:'price_1UKRN0KF1DV2t1wM1yPmZJ6L'});
const CATALOG='web-202612';
const PRICES=Object.freeze({starter:'price_1UmIRTKF1DV2t1wMy3XB06Gw',plus:'price_1UmIRUKF1DV2t1wMz83EX5oY',pro:'price_1UmIRVKF1DV2t1wMpmR9ay95'});
const LEGACY_CENTS=Object.freeze({starter:599,plus:1099,pro:3099});
function priceMatches(price,tier,legacy=false){
 const plan=Object.hasOwn(PLANS,tier)?PLANS[tier]:null;
 return !!(plan&&price?.id===(legacy?LEGACY_PRICES:PRICES)[tier]&&price.livemode===true&&price.currency==='usd'&&price.unit_amount===(legacy?LEGACY_CENTS[tier]:plan.cents)&&price.type==='recurring'&&price.recurring?.interval===(legacy?'month':plan.interval)&&price.recurring.interval_count===1&&price.recurring.usage_type==='licensed');
}
function planForSubscription(sub,uid,customer){
 if(!sub||!customer||sub.customer!==customer||(sub.status!=='active'&&!trialAccepted(sub))||sub.livemode!==true||sub.metadata?.product!==PRODUCT||sub.metadata.fynx_uid!==uid||sub.pause_collection)return null;
 const tier=sub.metadata.tier,items=sub.items,invoice=sub.latest_invoice;
 // An incomplete or malformed item list cannot prove that this is exactly one paid plan.
 if(!Array.isArray(items?.data)||items.data.length!==1||items.has_more===true)return null;
 const item=items.data[0];
 if(item?.quantity!==1||(!priceMatches(item.price,tier)&&!priceMatches(item.price,tier,true)))return null;
 // Read expanded invoice data from Stripe; browser return URLs never confer access.
 // Basil removed the legacy paid boolean; paid status remains authoritative.
 if(!invoice||typeof invoice!=='object'||invoice.livemode!==true||invoice.customer!==customer||invoice.status!=='paid'||(invoice.paid!==undefined&&invoice.paid!==true))return null;
 return tier;
}
// Why a member with a FYNX subscription has no access. Only fixed words leave this function.
const ISSUES=Object.freeze({past_due:'payment-failed',unpaid:'payment-failed',incomplete:'payment-incomplete',paused:'paused'});
function billingIssue(list,uid,customer){
 for(const sub of Array.isArray(list)?list:[]){
  if(!Object.hasOwn(ISSUES,sub?.status)||sub.livemode!==true||sub.customer!==customer||sub.metadata?.product!==PRODUCT||sub.metadata.fynx_uid!==uid||!Object.hasOwn(PLANS,sub.metadata.tier))continue;
  return {reason:ISSUES[sub.status],tier:sub.metadata.tier};
 }
 return null;
}
module.exports={billingIssue,PRODUCT,CATALOG,LEGACY_PRICES,PRICES,priceMatches,planForSubscription};
