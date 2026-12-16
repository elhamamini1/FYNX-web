'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {access,unlock,testPlan}=require('./web-access.cjs');
const {analyze}=require('./reader-context.cjs');
const {seal}=require('../scripts/protect-membership.cjs');
const {publicKey,privateKey}=crypto.generateKeyPairSync('rsa',{modulusLength:3072});
const env={FYNX_WEB_CONTENT_KEY:privateKey};
test('each paid artifact can only be opened for its authorized purpose',()=>{
 for(const scope of ['reading','markets','terminal']){
  const data=seal(scope,'member data',publicKey);
  if(scope==='terminal')assert.equal(unlock({tier:'plus'},{...data,scope:'markets'},env),null);
  for(const [tier,expected] of [[null,[]],['starter',['reading']],['plus',['reading','markets']],['pro',['reading','markets','terminal']]]){
   const key=unlock({tier},{...data,scope},env);
   assert.equal(!!key,expected.includes(scope));
   if(key){
    const encrypted=Buffer.from(data.payload,'base64'),dec=crypto.createDecipheriv('aes-256-gcm',Buffer.from(key,'base64'),encrypted.subarray(0,12));
    dec.setAuthTag(encrypted.subarray(-16));
    assert.equal(Buffer.concat([dec.update(encrypted.subarray(12,-16)),dec.final()]).toString(),'member data');
   }
   if(scope!=='reading')assert.equal(unlock({tier},{...data,scope:'reading'},env),null);
  }
 }
 assert.equal(access({tier:'starter',legacy:true}).terminal,'full');
 assert.equal(access({tier:null,legacy:true}).terminal,null);
});
test('tester bindings require enabled verified accounts and matching UID and email',()=>{
 const u={uid:'a',email:'tester@example.invalid',emailVerified:true};
 const id=crypto.createHash('sha256').update(u.uid+'\0'+u.email).digest('hex');
 const config={FYNX_WEB_TEST_PLANS:JSON.stringify({[id]:'plus'})};
 assert.equal(testPlan(u,config),'plus');
 for(const v of [{emailVerified:false},{email:'changed@example.invalid'},{uid:'b'},{disabled:true}])assert.equal(testPlan({...u,...v},config),null);
});
test('market comparison excludes stale snapshots, invalid observations, unrelated matches and unsafe links',()=>{
 const now=Date.now(),at=new Date(now-60000).toISOString();
 const stat={symbol:'A',name:'Example',day:2,m1:4,unit:'%',source:'Fixture',asOf:at};
 const row={headline:'Oil demand outlook cut',slug:'oil-demand',publishedAt:at,stats:[stat,{...stat,stale:true,symbol:'B'},{...stat,m1:null,symbol:'C'}]};
 const result=analyze([row,{...row,slug:'../other'},{...row,slug:'stocks',headline:'New listing'}],{title:'Global oil demand outlook lowered'},now);
 assert.deepEqual(result.links.map(x=>x.slug),[row.slug]);assert.equal(result.markets.length,1);
});
