'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict');
const {FakeDB} = require('./test-support/account-sync-fake-db.cjs');
const {terminalRoom} = require('./terminal-rooms.cjs');
const fail = (code,message) => { throw Object.assign(new Error(message),{code}); };
const at = Date.UTC(2026,10,17,23,59,0), post = {op:'post',text:'Watching $BTC and $xyz:GOLD',alias:'Scout',publish:true};
function harness() {
  const db = new FakeDB();
  const run = (data = {}, uid = 'private-owner', now = at) => terminalRoom({db,uid,fail,now,data:{op:'read',room:'perp:BTC',accountUid:uid,...data}});
  return {db,run};
}
test('room reads are non-mutating, use server time, and reject invalid scopes, IDs or changed credentials', async () => {
  const {run,db} = harness();
  assert.equal((await run()).day,'2026-11-17');
  assert.equal(db.data.size,0);
  for (const d of [{op:'read',room:'BTC'},{room:'perp:xyz:foo/../../users'},{room:'perp:'},{room:'perp:foo\n'},{op:'patch'},{op:'delete',id:{}},{op:'vote',vote:'unknown'}])
    await assert.rejects(run(d),{code:'invalid-argument'});
  await assert.rejects(run({accountUid:'attacker'}),{code:'unauthenticated'});
  assert.equal(db.data.size,0);
});
test('explicit public text only, contact and staff names blocked',async () => {
  const {run,db} = harness();
  for (const text of ['',null,'A'.repeat(281),'a@b.com','https://example.com','call +1-650-555-0100','0x'+'a'.repeat(40),'<a href=...>','two\nlines'])
    await assert.rejects(run({...post,text}),{code:'invalid-argument'});
  for (const alias of ['','123','FYNX_staff','moderator','siteAdmin','a@b','SupportTeam'])
    await assert.rejects(run({...post,alias}),{code:'invalid-argument'});
  await assert.rejects(run({...post,publish:false}),{code:'failed-precondition'});
  assert.equal(db.data.size,0);
});
test('ownership is server-side, no account or profile leakage, cross-room throttling and owner delete', async () => {
  const {run,db} = harness();
  const own = (await run({...post,at:1,uid:'override',email:'a@example.com'})).messages[0];
  assert.equal(own.mine,true); assert.equal(own.at,at);
  const other = await run({},'guest2');
  assert.equal(other.messages[0].mine,false); assert.match(other.messages[0].by,/^Scout·[0-9a-f]{5}$/);
  assert.ok(!JSON.stringify(other).includes(db.read('fynxAccountSyncUsers/private-owner/terminalRooms/member').key));
  assert.doesNotMatch(JSON.stringify(other),/private-owner|override|example|guest2/);
  assert.doesNotMatch(JSON.stringify(db.read('fynxTerminalRooms/perp:BTC')), /private-owner/);
  assert.deepEqual((await run({room:'main'})).messages,[]);
  await assert.rejects(run({...post,room:'main'}),{code:'resource-exhausted'});
  await assert.rejects(run({op:'delete',id:own.id},'guest2'),{code:'permission-denied'});
  assert.deepEqual((await run({op:'delete',id:own.id})).messages,[]);
});
test('daily ballots serialize, replacement and withdrawal affect only one room and one member',async () => {
  const {run} = harness();
  const vote = {op:'vote',vote:'bull'};
  await Promise.all([run(vote),run(vote),run(vote,'other')]);
  assert.deepEqual((await run()).counts,{bull:2,bear:0});
  assert.deepEqual((await run({...vote,vote:'bear'})).counts,{bull:1,bear:1});
  assert.deepEqual((await run({...vote,vote:null})).counts,{bull:1,bear:0});
  assert.deepEqual((await run({room:'perp:xyz:GOLD'})).counts,{bull:0,bear:0});
  const rollover = await run({},'other',at+60000);
  assert.equal(rollover.vote,null); assert.deepEqual(rollover.counts,{bull:0,bear:0});
});
test('latest fifty visible for up to one day',async () => {
  const {run} = harness();
  for (let i=0;i<52;i++) await run({...post,text:'row ' + i},'same',at+i*12000);
  const result = await run({},'same',at+52*12000);
  assert.equal(result.messages.length,50); assert.equal(result.messages[0].text,'row 2');
  assert.deepEqual((await run({},'same',at+52*12000+86400000)).messages,[]);
});

test('workspace callable checks current membership and shared rate limit before any room action',async () => {
  const vm = require('node:vm'), fs = require('node:fs');
  const module = {exports:{}}, db = new FakeDB(), uid = 'local-member';
  let tier = 'plus', verified = true;
  const env = {};
  const stubs = {
    'firebase-functions/v1':{https:{HttpsError:class extends Error {constructor(code,message) {super(message); this.code = code;}}},runWith:() => ({https:{onCall:f => f}})},
    'firebase-admin':{firestore:() => db,auth:() => ({getUser:async () => ({emailVerified:verified})})},
    'stripe':class { constructor() {throw Error('Unexpected billing call');} },
    './web-access.cjs':{...require('./web-access.cjs'),testPlan:() => tier}
  };
  vm.runInNewContext(fs.readFileSync(__dirname+'/consumer-live-workspace.cjs','utf8'),{
    module,exports:module.exports,process:{env},require:name => stubs[name] || require(name),Date,URL
  });
  const call = (extra = {}) => module.exports._test.handler({action:'terminalRoom',room:'main',accountUid:uid,op:'read',tier:'pro',...extra},
    {auth:{uid,token:{auth_time:Math.floor(Date.now()/1000)}}});
  for (tier of ['free','starter','plus']) await assert.rejects(call(post),{code:'permission-denied'});
  tier = 'pro'; verified = false;
  await assert.rejects(call(post),{code:'failed-precondition'});
  verified = true;
  await assert.rejects(call({...post,accountUid:'other'}),{code:'unauthenticated'});
  assert.equal(db.read('fynxTerminalRooms/main'),undefined);
  assert.equal((await call(post)).messages[0].mine,true);
  tier = 'plus'; await assert.rejects(call(),{code:'permission-denied'});
  tier = 'pro';
  db.seed('fynxConsumerLive/'+uid+'/internal/rate',{minute:Math.floor(Date.now()/60000),count:30});
  await assert.rejects(call(),{code:'resource-exhausted'});
});

test('room attendance is opt-in, unique, private and expires without a leave request',async () => {
  const {run} = harness();
  assert.equal((await run()).active,0);
  const join = {op:'join'};
  assert.equal((await run(join)).active,1);
  assert.equal((await run(join)).active,1);
  assert.equal((await run(join,'second')).active,2);
  const read = await run({},'third');
  assert.equal(read.active,2);
  assert.equal(read.presence,undefined);
  assert.equal((await run({op:'leave'},'second')).active,1);
  assert.equal((await run({room:'main'})).active,0);
  assert.equal((await run({},'third',at+120000)).active,0);
});
