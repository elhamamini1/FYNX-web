'use strict';
// Explicit integration test. Requires local Firebase Auth and Firestore emulators.
// Only the published government data examples make outbound requests.
const assert = require('node:assert/strict');
const {createRequire} = require('node:module');
const backend = createRequire(require.resolve('../backend/package.json'));
const spec = require('../api/openapi.json');
const projectId = 'demo-fynx-workspace';
for (const variable of ['FIRESTORE_EMULATOR_HOST', 'FIREBASE_AUTH_EMULATOR_HOST']) {
  assert.match(process.env[variable] || '', /^127\.0\.0\.1:\d+$/, 'Use loopback emulators only');
}
Object.assign(process.env, {GCLOUD_PROJECT:projectId, FIREBASE_CONFIG:JSON.stringify({projectId})});
delete process.env.FYNX_API_STRIPE_SECRET_KEY;
const admin = backend('firebase-admin');
admin.initializeApp({projectId});
const {developerGateway,developerWorkspace} = backend('./developer-api.cjs');
const express = backend('express');
const server = express().use(express.json()).use('/gateway', developerGateway).listen(0, '127.0.0.1');
const pause = ms => new Promise(resolve => setTimeout(resolve,ms));

async function verify() {
  const user = await admin.auth().createUser({email:crypto.randomUUID()+'@example.test',emailVerified:true});
  const workspace = (action, data = {}) => developerWorkspace.run({action,...data,environment:'test'},
    {auth:{uid:user.uid,token:{email:user.email,email_verified:true}}});
  await workspace('bootstrap');
  const {id,key} = await workspace('createKey',{label:'OpenAPI regression'});
  const {Fynx} = await import('../api/sdk/fynx.mjs');
  const api = new Fynx(key,{baseUrl:'http://127.0.0.1:'+server.address().port+'/gateway',maxRetries:0,timeoutMs:30000});
  let rule, account, count=0, successes=0;
  const errors=[];
  try {
    for (const [path,item] of Object.entries(spec.paths)) {
      for (const [verb,operation] of Object.entries(item)) {
        const method=verb.toUpperCase();
        const input=structuredClone(operation.requestBody?.content['application/json'].example);
        if (path.endsWith('/accounts')) input.rule_set_id=rule;
        if (input?.event_type) input.timestamp=new Date().toISOString();
        const route=path.replace('{account_id}',account);
        count++;
        try {
          const data=await api.request(method,route,input);
          assert.ok(data.status===200 && data.request_id && data.result, 'Expected a successful response envelope');
          if (data.result.rule_set_id) rule=data.result.rule_set_id;
          if (data.result.account_id) account=data.result.account_id;
          if (input?.event_type) {
            const replay=await api.request(method,route,input);
            assert.equal(replay.duplicate,true);
          }
          successes++;
        } catch(e) {
          errors.push([method,path,e.status,e.message]);
        }
        await pause(145);
      }
    }
    const snapshot=await workspace('bootstrap');
    console.log('Gateway operations',successes,'of',count,'metered',snapshot.usage.calls);
    assert.deepEqual(errors,[]);
    assert.equal(snapshot.usage.calls,count);
  } finally {
    await workspace('revokeKey',{id});
  }
}
verify().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
  server.close();
  await admin.app().delete();
});
