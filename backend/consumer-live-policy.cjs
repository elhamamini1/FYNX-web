'use strict';
const {PLANS}=require('./consumer-core.cjs');
const {trialAccepted}=require('./consumer-offers.cjs');
const PRODUCT='fynx_consumer_live';
const catalog=require('./consumer-catalog.cjs');
const byTier=list=>Object.freeze(Object.fromEntries(list.map(p=>[p.tier,p.price])));
const LEGACY_PRICES=byTier(catalog.LEGACY);
const CATALOG=catalog.active.id;
// Each plan's default price in the catalog on sale.
const PRICES=byTier(['starter','plus','pro'].map(t=>catalog.offered(t)).filter(Boolean));
function priceMatches(price,tier,legacy=false){
 return Object.hasOwn(PLANS,tier)&&catalog.recognised(price,tier,legacy);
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
