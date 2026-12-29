/* Runs only against the local Firestore emulator loaded with backend/rules/firestore.rules.
   FIRESTORE_EMULATOR_HOST=127.0.0.1:8377 node --test scripts/test-trade-rules.cjs */
const test = require('node:test');
const assert = require('node:assert/strict');
const host = process.env.FIRESTORE_EMULATOR_HOST;
const local = /^127\.0\.0\.1:\d+$/.test(host);
const project = process.env.GCLOUD_PROJECT === 'demo-fynx-trade' ? 'demo-fynx-trade' : 'demo-fynxnews';
const prefix = 'http://' + host + '/v1/projects/' + project + '/databases/(default)/documents/';
const encode = v => Buffer.from(JSON.stringify(v)).toString('base64url');
const stamp = Math.floor(Date.now() / 1000);
const alice = 'alice' + Date.now(), bob = 'bob' + Date.now();
async function api(uid, path, body, verified = true) {
  assert.ok(local);
  const token = [encode({alg:'none',typ:'JWT'}),encode({iss:'https://securetoken.google.com/'+project, aud:project,
    exp:stamp+3600, iat:stamp, auth_time:stamp, user_id:uid, sub:uid, email_verified:verified, firebase:{sign_in_provider:'password'}}),''].join('.');
  const res = await fetch((prefix + path).replace('documents/:commit','documents:commit'), {method:body ? 'POST' : 'GET', headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:body ? JSON.stringify(body) : undefined});
  return res.status;
}
function write(uid, path, value, verified, timestamp = false) {
  const fields = Object.fromEntries(Object.entries(value).map(([key,v]) => [key, typeof v === 'number' ? {integerValue:String(v)} : {stringValue:v}]));
  const update = {name: 'projects/'+project+'/databases/(default)/documents/'+path, fields};
  return api(uid, ':commit', {writes:[{update, updateMask:{fieldPaths:Object.keys(value)}, updateTransforms:timestamp ? [{fieldPath:'updatedAt',setToServerValue:'REQUEST_TIME'}] : []}]}, verified);
}
test('only a verified profile owner can save demo state without changing account privileges', {skip:!local}, async () => {
  const profile = 'users/'+alice;
  assert.equal(await write(alice,profile,{uid:alice}),200);
  assert.equal(await write(alice,profile,{fynxDemo:'{}'}),200);
  assert.equal(await write(bob,profile,{fynxDemo:'{}'}),403);
  assert.equal(await api(bob,profile),403);
  assert.equal(await write(alice,profile,{fynxDemo:'x'},false),403);
  for (const bad of [{fynxDemo:'x',kycStatus:'verified'}, {fynxDemo:123}, {fynxDemo:'x'.repeat(600001)}]) assert.equal(await write(alice,profile,bad),403);
});
test('private paper snapshots require a server timestamp and a strictly increasing revision', {skip:!local}, async () => {
  const book = 'users/'+alice+'/practice/shares', record={revision:1,snapshot:'{}'};
  assert.equal(await write(alice,book,record,true,true),200);
  assert.equal(await api(alice,book),200);
  assert.equal(await api(bob,book),403);
  assert.equal(await api(alice,book,false,false),403);
  assert.equal(await write(alice,book,record,true,true),403);
  record.revision=2;
  assert.equal(await write(alice,book,record,true,true),200);
  record.revision=3;
  assert.equal(await write(bob,book,record,true,true),403);
  assert.equal(await write(alice,book,{...record,cash:3000},true,true),403);
  assert.equal(await write(alice,book,record,false,true),403);
  assert.equal(await write(alice,book,record,true,false),403);
  assert.equal(await write(alice,book+'2',{...record,revision:1},true,true),403);
});
test('league entries append once per member, cannot claim someone else’s seat or add fields', {skip:!local}, async()=>{
  const id = require('node:crypto').randomBytes(10).toString('hex');
  const room='tradeLeagues/'+id;
  const name=p=>'projects/'+project+'/databases/(default)/documents/'+p;
  const first='LLLSSSCCCC', second='SLLLLSSSCC';
  function join(user, choices, {seat=user,extra={},verified=true,includeSeat=true}={}){
    const create=choices.length===1;
    const fields={entries:{arrayValue:{values:choices.map(stringValue=>({stringValue}))}},...extra};
    if(create) Object.assign(fields,{symbol:{stringValue:'BTCUSD'},day:{stringValue:'2025-11-19'}});
    const time=fieldPath=>[{fieldPath,setToServerValue:'REQUEST_TIME'}];
    const writes=[{update:{name:name(room),fields},updateMask:{fieldPaths:Object.keys(fields)},updateTransforms:create?time('createdAt'):[]}];
    if(includeSeat) writes.push({update:{name:name('users/'+seat+'/leagueSeats/'+id),fields:{player:{integerValue:String(choices.length)}}},updateTransforms:time('enteredAt')});
    return api(user,':commit',{writes},verified);
  }
  assert.equal(await join(alice,[first],{includeSeat:false}),403);
  assert.equal(await join(alice,[first],{verified:false}),403);
  assert.equal(await join(alice,[first]),200);
  assert.equal(await api(bob,room),200);
  assert.equal(await api(bob,room,null,false),403);
  assert.equal(await api(bob,'tradeLeagues'),403);
  assert.equal(await api(bob,'users/'+alice+'/leagueSeats/'+id),403);
  assert.equal(await join(alice,[first,second]),403);
  assert.equal(await join(bob,[first,second],{seat:'eve'}),403);
  assert.equal(await join(bob,[second,first]),403);
  assert.equal(await join(bob,[first,'1234567890']),403);
  assert.equal(await join(bob,[first,second],{extra:{score:{integerValue:'999'}}}),403);
  assert.equal(await join(bob,[first,second]),200);
});
