'use strict';
// Use the public lookup and listing together. A timeout, incomplete proof or
// an unconfirmed seller never turns into a listing or a delisting claim.
const identity = {id:6752357210, bundle:'com.elhamamini.FYNX', seller:null};
const check = {date:'2026-12-27', storefront:'US', status:404, resultCount:0};
function availability(result, expected=identity) {
  if (!result || result.storefront!=='US' || !/^\d{4}-\d\d-\d\d$/.test(result.date)) return 'unknown';
  if (result.status===404 && result.resultCount===0) return 'missing';
  if (result.status!==200 || result.resultCount!==1 || !result.app) return 'unknown';
  const {trackId,bundleId,sellerName}=result.app;
  if (trackId!==expected.id || bundleId!==expected.bundle ||
      (expected.seller && sellerName!==expected.seller)) return 'mismatch';
  return expected.seller && sellerName===expected.seller ? 'available' : 'unknown';
}
function panel(result=check, expected=identity) {
  const state=availability(result,expected);
  const message={
    available:'<a href="https://apps.apple.com/us/app/id'+Number(expected.id)+'">Download FYNX on the US App Store ↗</a>',
    missing:'The US App Store listing was unavailable when checked on '+result?.date+'. Availability elsewhere may differ.',
    mismatch:'The listing did not match the FYNX app. Use the website while we check the details.',
    unknown:'We could not verify US App Store availability. You can still use FYNX on the web.'
  }[state];
  return '<section class="cp-section" id="iphone"><h2>FYNX for iPhone</h2><p>'+message+'</p>'+
    '<p><a href="/home"><strong>Open the web workspace →</strong></a> for news, calculators and your journal. Already installed? Open FYNX from your Home Screen. For Apple billing, use Settings → your name → Subscriptions. <a href="/help#billing">Billing help</a> · <a href="/contact">Get support</a></p>'+
    '<p><a href="https://site.fynxnews.com/">View the mobile feature tour ↗</a> on our separate product site. Store links there may be unavailable.</p></section>';
}
module.exports={identity,check,availability,panel};
