'use strict';
// Explicit integration test. Requires local Firebase Auth and Firestore emulators.
// Only the published government data examples make outbound requests.
const assert = require('node:assert/strict');
const {createRequire} = require('node:module');
const backend = createRequire(require.resolve('../backend/package.json'));
const spec = require('../api/openapi.json');
const {JSDOM} = require('jsdom');
const fs = require('node:fs');
const {SCOPES} = backend('./developer-access.cjs');

function workspaceExamples(snapshot) {
  const dom = new JSDOM(fs.readFileSync(require.resolve('../api/workspace.html'),'utf8'),{
    url:'http://localhost/api/workspace#playground',runScripts:'outside-only'
  });
  try {
    const w=dom.window;
    Object.assign(w,{app:{},auth:{currentUser:null},getFunctions:()=>({}),onAuthStateChanged(){}});
    const source=fs.readFileSync(require.resolve('../api/workspace.js'),'utf8')
      .replace(/^import .*;\n/gm,'').replace('await authPersistenceReady;','');
    w.eval(source+'\nwindow.examples=s=>{state=s;render();return {firstCall,presets}}');
    const {firstCall,presets}=w.examples(snapshot);
    const routes=Array.from(w.document.querySelectorAll('#run-form select option'),o=>o.value);
    const first=SCOPES.map(scope=>{
      // Extract only the known request fields. Never execute a shell command.
      const command=firstCall('placeholder',[scope]);
      const route=command.match(/developerGateway(\/v1\/[^']+)'/)[1];
      const body=command.match(/ -d '(.*)'/);
      return {scope,route,body:body?JSON.parse(body[1]):undefined};
    });
    return {first,presets:routes.map(route=>[route,JSON.parse(JSON.stringify(presets[route]))])};
  } finally {dom.window.close();}
}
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
    const {first,presets}=workspaceExamples(snapshot);
    assert.deepEqual(presets.map(([route])=>'/v1/'+route).sort(),
      Object.keys(spec.paths).filter(p=>!p.includes('/propfirm/')).sort());
    for(const [route,body] of presets){
      const [product,operation]=route.split('/');
      const output=await api[product](operation,body);
      assert.equal(output.status,200,route);
      await pause(145);
    }
    for(const {scope,route,body} of first){
      const scoped=await workspace('createKey',{label:'First call',scopes:[scope]});
      try{
        const client=new Fynx(scoped.key,{baseUrl:api.baseUrl,maxRetries:0});
        const output=await client.request(body?'POST':'GET',route.replace('ACCOUNT_ID',account),body);
        assert.equal(output.status,200,scope);
      }finally{await workspace('revokeKey',{id:scoped.id});}
      await pause(145);
    }
    assert.equal((await workspace('bootstrap')).usage.calls,count+first.length+presets.length);
    console.log('Playground presets',presets.length,'and single-scope first calls',first.length,'passed.');
  } finally {
    await workspace('revokeKey',{id});
  }
}
verify().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
  server.close();
  await admin.app().delete();
});
