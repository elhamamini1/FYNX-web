'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const root=path.resolve(__dirname,'..');
const {SCOPES}=require('../backend/developer-access.cjs');
const PREVIEW=['finance:calculate','options:calculate','journal:calculate','simulation:calculate','plan:calculate'];
const legacy=SCOPES.filter(scope=>!PREVIEW.includes(scope));
function workspace(extra={}){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'api/workspace.html'),'utf8'),{url:'https://www.fynxfinanceworld.com/api/workspace.html#keys',runScripts:'outside-only'});
 const w=dom.window;
 Object.assign(w,{app:{},auth:{currentUser:null},getFunctions:()=>({}),httpsCallable:()=>{throw Error('Unexpected network call');},onAuthStateChanged(){}});
 const source=fs.readFileSync(path.join(root,'api/workspace.js'),'utf8').replace(/^import .*;\n/gm,'').replace('await authPersistenceReady;','');
 w.eval(source+'\nwindow.testApi={setState:value=>{state=value;render();},render,chosenScopes,showKey,firstCall};');
 w.testApi.setState({profile:{name:'Test'},limits:{plan:'Free'},keys:[],...extra});
 return {dom,w,d:w.document};
}
test('predeployment backend keeps six existing scopes and excludes finance from requests',()=>{
 const {dom,w,d}=workspace();
 const form=d.getElementById('key-form');
 assert.deepEqual([...form.querySelectorAll('[name=scope]')].map(n=>n.value).sort(),[...legacy].sort());
 assert.deepEqual([...w.testApi.chosenScopes(form)].sort(),[...legacy].sort());
 form.querySelector('[value="risk:calculate"]').checked=false;
 assert(!w.testApi.chosenScopes(form).includes('finance:calculate'));
 assert.equal(w.testApi.chosenScopes(form).length,5);
 w.location.hash='playground';w.testApi.render();
 const routes=[...d.querySelectorAll('#run-form option')].map(n=>n.value);
 assert(routes.some(route=>route.startsWith('risk/')));
 assert(routes.some(route=>route.startsWith('markets/')));
 assert(routes.every(route=>!route.startsWith('finance/')&&!route.startsWith('options/')));
 assert.match(d.querySelector('#panel .notice').textContent,/Finance Tools, Options, Trade Journal Analytics, Strategy Lab,? and Pre-Trade Check are in preview/);
 dom.window.close();
});
test('finance-enabled backend reveals seven finance presets and preserves explicit selection',()=>{
 const {dom,w,d}=workspace({supported_scopes:[...SCOPES]});
 const form=d.getElementById('key-form');
 assert(form.querySelector('[value="finance:calculate"]'));
 assert.equal(w.testApi.chosenScopes(form),undefined,'all supported products retain the existing default');
 for(const input of form.querySelectorAll('[name=scope]'))input.checked=input.value==='finance:calculate';
 assert.deepEqual([...w.testApi.chosenScopes(form)],['finance:calculate']);
 w.location.hash='playground';w.testApi.render();
 assert.equal([...d.querySelectorAll('#run-form option')].filter(n=>n.value.startsWith('finance/')).length,7);
 assert.equal([...d.querySelectorAll('#run-form option')].filter(n=>n.value.startsWith('options/')).length,5);
 assert.equal(d.querySelector('#panel .notice'),null);
 dom.window.close();
});
test('explicit old capabilities and malformed metadata never enable preview products',()=>{
 for(const supported_scopes of [legacy,null,{},['risk:calculate','unknown:scope']]){
  const {dom,w,d}=workspace({supported_scopes});
  assert.equal(d.querySelector('[value="finance:calculate"]'),null);
  assert.equal(d.querySelector('[value="options:calculate"]'),null);
  w.location.hash='playground';w.testApi.render();
  assert([...d.querySelectorAll('#run-form option')].every(n=>!n.value.startsWith('finance/')&&!n.value.startsWith('options/')));
  dom.window.close();
 }
});
test('a backend that advertises finance but not options shows finance and keeps options in preview',()=>{
 const {dom,w,d}=workspace({supported_scopes:SCOPES.filter(s=>s!=='options:calculate')});
 assert(d.querySelector('[value="finance:calculate"]'));assert.equal(d.querySelector('[value="options:calculate"]'),null);
 assert.match(d.querySelector('#panel .notice').textContent,/^Options is in preview/);
 w.location.hash='playground';w.testApi.render();
 const routes=[...d.querySelectorAll('#run-form option')].map(n=>n.value);
 assert(routes.some(r=>r.startsWith('finance/')));assert(routes.every(r=>!r.startsWith('options/')));
 dom.window.close();
});
test('a new key comes with a ready-to-run first call for a product it can use',()=>{
 const {dom,w,d}=workspace({supported_scopes:[...SCOPES]});
 d.getElementById('key-dialog').showModal=function(){this.open=true;};d.getElementById('key-dialog').close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
 const key='fynx_test_'+'a'.repeat(64);
 w.testApi.showKey(key,['options:calculate']);
 const cmd=d.getElementById('first-call').textContent;
 assert.match(cmd,/^curl -sS -X POST 'https:\/\/us-central1-fynx-c7a28\.cloudfunctions\.net\/developerGateway\/v1\/options\/expected-move'/);
 assert(cmd.includes(`'Authorization: Bearer ${key}'`));assert(cmd.includes(`-d '{"spot":"100"`));
 assert.equal(d.getElementById('new-key').value,key);
 assert.match(w.testApi.firstCall(key,['propfirm:read']),/^curl -sS '[^']+\/v1\/propfirm\/accounts\/ACCOUNT_ID\/status' \\\n  -H 'Authorization/);
 assert.match(w.testApi.firstCall(key,undefined),/\/v1\/risk\/risk-reward/,'all-products keys start with Risk');
 d.getElementById('key-dialog').close();
 assert.equal(d.getElementById('new-key').value,'');assert.equal(d.getElementById('first-call').textContent,'','closing clears the secret everywhere');
 dom.window.close();
});
test('a preview product is never offered as the first call before activation',()=>{
 const {dom,w}=workspace();
 assert.match(w.testApi.firstCall('k',['options:calculate','markets:read']),/\/v1\/markets\/status/);
 dom.window.close();
});

test('the three trader products appear with ready-to-run presets once the backend supports them',()=>{
 const {dom,w,d}=workspace({supported_scopes:[...SCOPES]});
 for(const scope of ['journal:calculate','simulation:calculate','plan:calculate'])assert(d.getElementById('key-form').querySelector(`[value="${scope}"]`),scope);
 w.location.hash='playground';w.testApi.render();
 const routes=[...d.querySelectorAll('#run-form option')].map(n=>n.value);
 assert.equal(routes.filter(r=>r.startsWith('journal/')).length,3);
 assert.equal(routes.filter(r=>r.startsWith('simulation/')).length,3);
 assert.deepEqual(routes.filter(r=>r.startsWith('plan/')),['plan/evaluate']);
 assert.equal(d.querySelector('#panel .notice'),null);
 dom.window.close();
});

test('reference data presets require server support and follow the published contract',()=>{
 const reference=require('../backend/developer-reference.cjs');
 const paths=JSON.parse(fs.readFileSync(path.join(root,'api/openapi.json'),'utf8')).paths;
 for(const name of reference.routes){
  const json=paths['/v1/markets/'+name].post.requestBody.content['application/json'];
  assert.doesNotThrow(()=>reference.validate(name,json.example));
 }
 const {dom,w,d}=workspace();
 w.location.hash='data';w.testApi.render();
 assert.equal(d.querySelectorAll('.public-records button').length,4);
 w.testApi.setState({profile:{name:'Test'},limits:{plan:'Free'},keys:[],referenceRoutes:['fx']});
 const select=d.querySelectorAll('.public-records button');
 assert.equal(select.length,5);
 select[4].click();w.testApi.render();
 assert.equal(d.querySelector('#run-form select').value,'markets/fx');
 assert(!d.querySelector('#run-form option[value="markets/revenue"]'));
 dom.window.close();
});

test('owner allowance uses server entitlement and honors a saved lower cap',()=>{
 const state={profile:{name:'Test'},limits:require('../backend/developer-core.cjs').ownerLimits(),
  keys:[],requests:[],month:'2026-12',usage:{calls:2}};
 const {dom,w,d}=workspace(state);
 w.location.hash='overview';w.testApi.render();
 assert.equal(d.querySelector('.quota strong').textContent,'Unlimited monthly requests');
 assert.equal(d.querySelector('.quota progress'),null);
 w.testApi.setState({...state,effectiveCap:100});
 assert.equal(d.querySelector('.quota strong').textContent,'98 of 100 requests left');
 assert.equal(d.querySelector('.quota progress').value,2);
 dom.window.close();
});

test('every advertised stateless operation has a playground preset and each key gets an allowed first request',()=>{
 const {dom,w,d}=workspace({supported_scopes:SCOPES,referenceRoutes:require('../backend/developer-reference.cjs').routes,treasury:true});
 w.location.hash='playground';w.testApi.render();
 const expected=Object.keys(require('../api/openapi.json').paths).filter(p=>!p.startsWith('/v1/propfirm/')).sort();
 assert.deepEqual([...d.querySelectorAll('#run-form option')].map(o=>'/v1/'+o.value).sort(),expected);
 for(const scope of SCOPES){
  const command=w.testApi.firstCall('placeholder',[scope]);
  const route=command.match(/developerGateway(\/v1\/[^']+)'/)[1];
  assert.equal(require('../backend/developer-access.cjs').required((command.includes('-X POST')?'':'GET ')+route),scope);
 }
 dom.window.close();
});

test('playground rejects malformed, oversized and secret-bearing requests before submission',()=>{
 const {dom,w,d}=workspace({supported_scopes:SCOPES});
 w.location.hash='playground';w.testApi.render();
 const input=d.querySelector('#request-input'),code=d.querySelector('#sample-code');
 for(const value of ['{','null','[]',JSON.stringify({v:'é'.repeat(10001)}),JSON.stringify({value:'fynx_test_'+'a'.repeat(64)})]){
  input.value=value;input.dispatchEvent(new w.Event('input'));
  assert.equal(input.getAttribute('aria-invalid'),'true');
  assert(d.querySelector('#copy-code').disabled);
  assert(!code.textContent.includes('fynx_test_'));
  d.querySelector('#run-form').dispatchEvent(new w.Event('submit',{cancelable:true}));
  assert.equal(d.activeElement,input);
 }
 d.querySelector('#reset-body').click();
 assert(!input.hasAttribute('aria-invalid'));
 for(const language of ['js','py','curl']){
  d.querySelector('[data-language="'+language+'"]').click();
  assert.match(code.textContent,/FYNX_API_KEY/);
  assert.match(code.textContent,/risk\/position-size/);
 }
 dom.window.close();
});

test('activity filters real UTC records without changing monthly quota totals',()=>{
 const state={profile:{name:'QA'},limits:{plan:'free',rps:10,monthlyCalls:1000},keys:[],usage:{calls:100},
  requests:[{route:'/v1/risk/margin',at:Date.now(),status:200,duration_ms:9},
   {route:'<b>unsafe</b>',at:Date.now()-10*86400000,status:422}]};
 const {dom,w,d}=workspace(state);
 w.location.hash='overview';w.testApi.render();
 const selector=d.querySelector('#activity select');
 assert.equal(d.querySelectorAll('.activity-day').length,7);
 assert.match(d.querySelector('.activity-body').textContent,/0 failed/);
 selector.value='14';selector.dispatchEvent(new w.Event('change'));
 assert.match(d.querySelector('.activity-body').textContent,/1 failed/);
 assert.match(d.querySelector('.activity-body').textContent,/9 ms avg/);
 assert.equal(d.querySelector('.route-row code b'),null);
 assert.equal(d.querySelector('.quota progress').value,100);
 dom.window.close();
});
