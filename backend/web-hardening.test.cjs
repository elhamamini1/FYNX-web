'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {createFirestore, firebaseStubs, loadWith} = require('./test-support/memory-firestore.cjs');
const {allowedOrigins, RateLimiter, createQuantAPI} = require('./quant/api.cjs');
const {createEdgeAPI} = require('./edge/api.cjs');
const {currentSession} = require('./callable-session.cjs');

const authAt = 1700000000;
function session(uid = 'alice', auth_time = authAt) {
  return {auth: {uid, token: {auth_time, email_verified: true}}};
}
function fixture() {
  const db = createFirestore();
  const users = new Map(['alice','bob'].map(uid => [uid, {uid, email: uid + '@example.invalid', emailVerified: true, tokensValidAfterTime: new Date(authAt * 1000).toISOString()}]));
  const stubs = firebaseStubs(db, users);
  stubs['firebase-admin'].firestore.Timestamp = {fromMillis: ms => ms};
  const load = name => loadWith(path.join(__dirname, name), stubs);
  return {db, users, web: load('web-services.js'), business: load('business-public.cjs'), enterprise: load('enterprise-api.cjs'), ops: load('operations.js'), growth: load('growth-events.js')};
}

test('callable sessions use the current account and Firebase revocation boundary', () => {
  const {users} = fixture(), user = users.get('alice');
  assert.equal(currentSession(session().auth, user), true);
  for (const auth of [session('bob').auth, session('alice', authAt - 1).auth, session('alice', Number.MAX_SAFE_INTEGER).auth,
    {uid:'alice'}, {uid:'alice', token:{auth_time:authAt, firebase:{sign_in_provider:'anonymous'}}}]) {
    assert.equal(currentSession(auth, user), false);
  }
  assert.equal(currentSession(session().auth, {...user, tokensValidAfterTime:'invalid'}), false);
});

test('revoked or disabled callers cannot read, publish or change private records', async () => {
  const {db, users, web, business, enterprise} = fixture();
  for (const context of [session('alice', authAt - 1), session('alice', 0), session('bob')]) {
    users.get('bob').disabled = true;
    for (const [fn, action] of [[web.webLearning,'read'], [web.webReminders,'list'], [business.webProfileSharing,'set'], [enterprise.enterpriseConsole,'adminList']]) {
      await assert.rejects(fn({action, enabled:true}, context), {code:'unauthenticated'});
    }
  }
  users.get('alice').emailVerified = false;
  await assert.rejects(business.webProfileSharing({action:'set',enabled:true},session()), {code:'failed-precondition'});
  assert.equal(db._writes, 0);
  await assert.rejects(enterprise.enterpriseConsole({action:'adminList',admin:true},session()), {code:'permission-denied'});
});

test('only the signed-in owner can list and cancel a reminder and shared throttling remains active', async () => {
  const {db, web} = fixture(), now = Date.now();
  const {id} = await web.webReminders({action:'create',uid:'bob',id:'event',name:'Test',eventAt:now+90000,reminderAt:now+60000,emailConsent:true}, session());
  assert.equal((await web.webReminders({action:'list'}, session())).reminders[0].id,id);
  assert.deepEqual((await web.webReminders({action:'list',uid:'alice'}, session('bob'))).reminders,[]);
  await assert.rejects(web.webReminders({action:'cancel',id},session('bob')), {code:'not-found'});
  await web.webReminders({action:'cancel',id}, session());
  assert.equal(db._data.get('fynxWebReminders/'+id).status,'cancelled');
  await db.doc('fynxWebUsers/alice/internal/rate').set({count:60,start:Date.now()});
  await assert.rejects(web.webLearning({action:'read'},session()), {code:'resource-exhausted'});
  await assert.rejects(web.webReminders({action:'list'},session()), {code:'resource-exhausted'});
});

test('contact and reminder fields reject control characters, coercion and oversize input', () => {
  const {web, business} = fixture();
  const reminder = {name:'Meeting',eventAt:3000,reminderAt:2000,emailConsent:true};
  for (const extra of [{name:'A\nB'}, {eventAt:[3000]}, {note:[]}, {note:'a'.repeat(501)}]) {
    assert.throws(()=>web._test.validateReminder({...reminder,...extra},1000), {code:'invalid-argument'});
  }
  assert.throws(()=>business._test.waitlistInput({name:'Jo',email:'jo\0@example.invalid',consent:true}), {code:'invalid-argument'});
  const core = require('./enterprise-core.cjs');
  assert.throws(()=>core.email(['jo@example.invalid']), {code:'invalid-argument'});
  assert.throws(()=>core.email('jo\0@example.invalid'), {code:'invalid-argument'});
  assert.throws(()=>core.inquiry({name:['Jo']}), /Invalid inquiry field/);
});

test('missing delivery credentials never send an email or claim an existing reminder', async t => {
  const {web, enterprise, db} = fixture();
  const old = process.env.MAILGUN_API_KEY;
  delete process.env.MAILGUN_API_KEY;
  t.after(()=>{ if (old !== undefined) process.env.MAILGUN_API_KEY = old; });
  const outbound = t.mock.method(globalThis,'fetch',async()=>{throw Error('unexpected request');});
  await db.doc('fynxWebReminders/example').set({status:'pending',pendingAt:1});
  await assert.rejects(web.webReminderDelivery(),/not configured/);
  await assert.rejects(enterprise._test.sendInquiryEmail({}, {env:{}}),/not configured/);
  assert.equal(db._data.get('fynxWebReminders/example').status,'pending');
  assert.equal(outbound.mock.callCount(),0);
});

async function request(fn,{origin='https://www.fynxfinanceworld.com', method='POST', body={}, rawBody=Buffer.from(JSON.stringify(body)), url='/'}={}) {
  const headers={origin, 'user-agent':'Mozilla/5.0 Chrome/100.0 Safari/537.36'};
  const req={method,url,body,rawBody,ip:'192.0.2.1',headers,get:k=>headers[k.toLowerCase()],is:type=>type==='application/json'};
  const res={code:200,headers:{},set(k,v){this.headers[k]=v;},setHeader(k,v){this.set(k,v);},status(v){this.code=v;return this;},
    writeHead(v){this.code=v;},json(v){this.data=v;},end(v){if(v)this.data=JSON.parse(v);}};
  await fn(req,res);
  return res;
}

test('public forms and telemetry check exact origins and received bytes without a length header', async () => {
  const {db,business,enterprise,ops,growth} = fixture();
  for (const [fn,limit] of [[business.webWaitlist,2048],[enterprise.enterpriseInquiry,12000],[ops.webOperationalEvent,2048],[growth.webGrowthEvent,8192]]) {
    const denied = await request(fn,{origin:'https://unrelated.example'});
    assert.equal(denied.code,403);
    assert.equal(denied.headers['Access-Control-Allow-Origin'],undefined);
    const preflight=await request(fn,{method:'OPTIONS'});
    assert.equal(preflight.code,204);
    assert.equal(preflight.headers['Access-Control-Allow-Methods'],'POST');
    assert.equal((await request(fn,{rawBody:Buffer.alloc(limit+1)})).code,400);
  }
  assert.equal((await request(business.webSharedProfile,{method:'OPTIONS'})).headers['Access-Control-Allow-Methods'],'GET');
  assert.equal((await request(ops.webOperationalEvent,{body:{category:'constructor',operation:'runtime'}})).code,400);
  assert.equal(db._writes,0);
  const result=await request(business.webWaitlist,{body:{name:'Jo',email:'jo@example.invalid',consent:true}});
  assert.deepEqual(result.data,{accepted:true});
  assert.equal(result.headers['X-Content-Type-Options'],'nosniff');
});

test('production CORS defaults and explicit lists exclude localhost, wildcards and non-HTTPS sites', () => {
  assert(!allowedOrigins(undefined,'production').has('http://localhost:4174'));
  assert(allowedOrigins(undefined,'development').has('http://localhost:4174'));
  assert.deepEqual([...allowedOrigins('http://localhost:4174, https://fynxnews.com,*,https://*.example,https://127.0.0.1,https://[::1],null,http://test.example','production')],['https://fynxnews.com']);
});

test('research API error responses omit internal service details and preserve expected 403 responses',async()=>{
  const fail = async()=>{throw Object.assign(Error('private diagnostic'),{code:'private-code',status:503});};
  const quant = createQuantAPI({data:{markets:fail},jobs:{}});
  const edge = createEdgeAPI({service:{today:fail},protection:{handle:()=>false}});
  for(const [fn,url] of [[quant,'/api/quant/symbols'],[edge,'/api/edge/today']]){
    const privateError=await request(fn,{url,method:'GET',origin:''});
    assert.equal(privateError.code,503);
    assert.doesNotMatch(JSON.stringify(privateError.data),/private/);
    const denied=await request(fn,{url,method:'GET',origin:'https://unrelated.example'});
    assert.equal(denied.code,403);
    assert.equal(denied.data.code,'ORIGIN_FORBIDDEN');
  }
});

test('local rate counters stay bounded while preserving active limits and expiring old windows',()=>{
  let now=0;
  const limit = new RateLimiter({limit:1,windowMs:1000,now:()=>now});
  for(let i=0;i<10000;i++)limit.take(i);
  assert.throws(()=>limit.take('new'),{status:429});
  assert.equal(limit.clients.size,10000);
  assert.throws(()=>limit.take(1),{status:429});
  now=1000;
  limit.take('new');
  assert.equal(limit.clients.size,1);
});
