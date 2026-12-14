'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const base='https://www.fynxfinanceworld.com', enabled={FYNX_AUTH_HELPER:'enabled'};
test('the popup checks session storage independently of durable Firebase login storage',async()=>{
 const code=fs.readFileSync('auth/firebase.js','utf8').replace(/^import .*;$/gm,'').replaceAll('export ','');
 const window={localStorage:{setItem(){},removeItem(){}},sessionStorage:{setItem(){throw Error('blocked');}}};
 const prepare=vm.runInNewContext(code+'\nprepareSignIn',{window,initializeApp:()=>({}),getAuth:()=>({authStateReady:async()=>{}})});
 await prepare();
 await assert.rejects(prepare({popup:true}),{code:'auth/missing-initial-state'});
 window.sessionStorage=window.localStorage;
 await prepare({popup:true});
});
test('Firebase helper is opt-in, canonical only and serves only reserved paths',async()=>{
 const {firebaseHelper}=await import('../cloudflare/firebase-helper.mjs');
 const fail=()=>assert.fail('unexpected upstream call');
 for(const path of ['/__/auth/handler','/auth/firebase.js']){
  assert.equal(await firebaseHelper(new Request(base+path),{},fail),null);
  assert.equal(await firebaseHelper(new Request('https://example.org'+path),enabled,fail),null);
 }
 for(const path of ['/__/auth/unknown','/auth/login','/__/auth/handler/extra']){
  assert.equal(await firebaseHelper(new Request(base+path),enabled,fail),null);
 }
 const req=new Request(base+'/__/auth/handler?state=example',{method:'POST',body:'code=example',headers:{Cookie:'private',Authorization:'private'}});
 const response=await firebaseHelper(req,enabled,async forwarded=>{
  assert.equal(forwarded.url,'https://fynx-c7a28.firebaseapp.com/__/auth/handler?state=example');
  assert.equal(forwarded.method,'POST');assert.equal(await forwarded.text(),'code=example');
  assert.equal(forwarded.headers.get('cookie'),null);assert.equal(forwarded.headers.get('authorization'),null);
  assert.equal(forwarded.redirect,'manual');
  return new Response('helper',{headers:{'Set-Cookie':'private'}});
 });
 assert.equal(response.headers.get('set-cookie'),null);
 assert.match(response.headers.get('cache-control'),/no-store/);
 assert.equal(await response.text(),'helper');
});
test('enabled configuration uses the registered FYNX host and drops stale validators',async()=>{
 const {firebaseHelper}=await import('../cloudflare/firebase-helper.mjs');
 const config=fs.readFileSync('auth/firebase.js','utf8');
 const response=await firebaseHelper(new Request(base+'/auth/firebase.js?v=1'),enabled,
  async()=>new Response(config,{headers:{'content-type':'text/javascript',etag:'old'}}));
 assert.match(await response.text(),/authDomain: "www\.fynxfinanceworld\.com"/);
 assert.equal(response.headers.get('etag'),null);
});
