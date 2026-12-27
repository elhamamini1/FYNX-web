'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {identity,check,availability,panel}=require('../content/iphone.cjs');
const expected={...identity,seller:'Fixture Studio'};
const success={...check,status:200,resultCount:1,app:{trackId:expected.id,bundleId:expected.bundle,sellerName:expected.seller}};
test('US download requires listing, matching id, bundle and approved seller',()=>{
  assert.equal(availability(success,expected),'available');
  assert.match(panel(success,expected), /apps\.apple\.com\/us\/app\/id6752357210/);
  assert.equal(availability(check),'missing');
  for(const [input,state] of [[success,'unknown'],[{...success,status:503},'unknown'],[{...check,status:429},'unknown']]){
    assert.equal(availability(input),state);
    assert.doesNotMatch(panel(input),/apps\.apple\.com/);
  }
  for(const wrong of [{trackId:1},{bundleId:'com.example'},{sellerName:'Other'}]){
    const result={...success,app:{...success.app,...wrong}};
    assert.equal(availability(result,expected),'mismatch');
    assert.doesNotMatch(panel(result,expected),/apps\.apple\.com/);
  }
});
test('signed-out recovery and QR use owned routes',()=>{
  assert.match(panel(), /href="\/home"/);
  assert.ok(fs.readFileSync('apps.html','utf8').includes(panel()));
  assert.match(fs.readFileSync('script.js','utf8'), /https:\/\/fynxnews.com\/apps#iphone/);
  for(const file of ['index.html','apps.html','open-app.html','profile.html','account-settings.html','shared-profile.html','assets/js/iphone-navigation.js'])
    assert.doesNotMatch(fs.readFileSync(file,'utf8'),/apps\.apple\.com|apple-itunes-app/);
});
