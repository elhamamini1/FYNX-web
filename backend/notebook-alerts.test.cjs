'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const notebook = require('./notebook-alerts.cjs');
const NOW = Date.parse('2026-12-28T17:00:00Z');
const ago = minutes => new Date(NOW - minutes * 60000).toISOString();
const defaults = {emailVerified:true, email:'u@example.org'};
const rule = {action:'notebookSet',symbol:'SPY',direction:'above',move:2,threshold:102,consent:true,email:false,push:false};
const quote = (symbol, fields) => ({symbol, type:'ETF',currency:'USD',timezone:'America/New_York',
  price:102,previousClose:100,changePercent:2,asOf:ago(15),...fields});
const feed = (quotes, fields) => ({ok:true,json:async () => ({source:'Yahoo Finance (delayed)',fetchedAt:ago(1),quotes,...fields})});
const account = uid => 'fynxNotebookAlerts/' + uid;
function setup() {
  const docs = new Map(), calls = [], users = new Map();
  const env = {now:NOW-3600000, fetch: symbols => feed(Object.fromEntries(symbols.map(s => [s, quote(s)])))};
  const snap = path => ({id:path.split('/').at(-1),data:()=>docs.get(path)});
  const doc = path => ({path,get:async()=>snap(path),set:async d=>docs.set(path,d),delete:async()=>docs.delete(path)});
  function query(name, limit, after) {
    return {doc:id=>doc(name+'/'+id),orderBy:()=>query(name),limit:n=>query(name,n),startAfter:id=>query(name,limit,id),
      get:async()=>({docs:[...docs.keys()].filter(k=>k.startsWith(name+'/')).sort().map(snap)
        .filter(d=>!after||d.id>after).slice(0,limit)})};
  }
  // Serialize transaction commits so overlapping scheduler runs must recheck the stored rules.
  let tail = Promise.resolve();
  function runTransaction(fn) {
    const current = tail.then(async () => {
      const writes = new Map();
      const result = await fn({get:r=>r.get(),set:(r,d)=>writes.set(r.path,d),delete:r=>writes.set(r.path,null),
        create:(r,d)=>{assert(!docs.has(r.path) && !writes.has(r.path));writes.set(r.path,d);}});
      for (const [path,value] of writes) value ? docs.set(path,value) : docs.delete(path);
      return result;
    });
    tail = current.catch(()=>{});
    return current;
  }
  const firestore = () => ({doc,collection:query,runTransaction});
  firestore.FieldPath = {documentId:()=> 'id'};
  firestore.FieldValue = {serverTimestamp:()=> 'now'};
  const admin = {firestore,auth:()=>({getUser:async uid=>users.get(uid)||defaults})};
  const api = notebook({admin,clock:()=>env.now,fail:(code,msg)=>{throw Object.assign(Error(msg),{code});},
    fetcher:async (url,options)=>{
      calls.push(url);
      assert.equal(options.redirect,'error');
      assert(options.signal instanceof AbortSignal);
      return env.fetch(new URL(url).searchParams.get('symbols').split(','));
    }});
  const ask = (uid,data)=>api.handle({expectedUid:uid,...data},uid,users.get(uid)||defaults);
  return {...env,docs,calls,users,env,ask,set:(uid,fields)=>ask(uid,{...rule,...fields}),read:uid=>ask(uid,{action:'notebookRead'}),
    remove:(uid,symbol='SPY')=>ask(uid,{action:'notebookDelete',symbol}),
    prefs:(uid,d)=>docs.set('users/'+uid+'/account/notificationPreferences',d),
    notes:()=>[...docs].filter(([k])=>k.includes('/notifications/')).map(([,v])=>v),
    check:()=>{env.now=NOW;return api.deliver();}, run:api.deliver};
}

test('rejects invalid or unconsented rules and account switches, stores only whitelisted fields', async () => {
  const x = setup();
  for (const bad of [{consent:false},{consent:1},{threshold:0},{threshold:1e8+1},{threshold:'102'},
    {move:-1},{move:10001},{move:NaN},{direction:'over'},{symbol:'^VIX'},{symbol:'BTC-USD'},
    {push:1},{email:null},{symbol:'AAPL,MSFT'}])
    await assert.rejects(x.set('a',bad), e=>e.code==='invalid-argument');
  for (const action of ['notebookRead','notebookDelete','notebookSet'])
    await assert.rejects(x.ask('a',{...rule,action,expectedUid:'b'}),e=>e.code==='permission-denied');
  assert.equal(x.docs.size,0);
  const got = await x.set('a',{symbol:'brk.b',notes:'private',units:55});
  assert.equal(got.rules[0].symbol,'BRK-B');
  assert.equal(got.rules[0].id,undefined);
  const saved = x.docs.get(account('a')).rules[0];
  assert(!('notes' in saved) && !('units' in saved));
  await x.set('a',{symbol:'BRK-B'});
  assert.equal(x.docs.get(account('a')).rules[0].id,saved.id);
  assert.equal((await x.read('b')).rules.length,0);
  await x.remove('b','BRK-B');
  assert.equal((await x.read('a')).rules.length,1);
  for(let i=1;i<10;i++) await x.set('a',{symbol:'X'+i});
  await assert.rejects(x.set('a'), e=>e.code==='resource-exhausted');
  assert.equal((await x.set('a',{symbol:'X1',move:0})).rules.length,10);
});

test('requires channels to be eligible, observes paused settings, permits removal while paused', async () => {
  const x = setup();
  await assert.rejects(x.set('u',{email:true}), /preferences/);
  await assert.rejects(x.set('u',{push:true}), /preferences/);
  x.users.set('u',{...defaults,emailVerified:false});
  x.prefs('u',{emailEnabled:true});
  await assert.rejects(x.set('u',{email:true}), /preferences/);
  await x.set('u');
  for(const key of ['inAppEnabled','marketAlerts','marketResearch']){
    x.prefs('u',{[key]:false});
    assert.equal((await x.read('u')).enabled,false);
    await assert.rejects(x.set('u'),/preferences/);
    assert.equal((await x.check()).notified,0);
  }
  x.prefs('u',{});
  x.users.set('u',{disabled:true});
  assert.equal((await x.check()).notified,0);
  assert.equal((await x.read('u')).rules.length,1);
  x.prefs('u',{marketAlerts:false});
  await x.remove('u');
  assert.equal(x.docs.has(account('u')),false);
});

test('both conditions inclusive, isolated accounts, deduplicated symbols, atomic single delivery and explicit re-arm',async()=>{
  const x = setup();
  x.prefs('a',{emailEnabled:true,pushEnabled:true});
  await x.set('a',{email:true,push:true});
  await x.set('b',{move:2.01});
  await x.set('c',{threshold:102.01});
  await x.set('d',{direction:'below',symbol:'NVDA',threshold:98});
  await x.set('e',{direction:'below',symbol:'NVDA',threshold:97});
  x.prefs('a',{emailEnabled:false,pushEnabled:true});
  x.env.fetch=()=>feed({SPY:quote('SPY'),NVDA:quote('NVDA',{type:'EQUITY',price:98,changePercent:-2})});
  const runs=await Promise.all([x.check(),x.check()]);
  assert.equal(runs.reduce((n,o)=>n+o.notified,0),2);
  assert.equal(runs.reduce((n,o)=>n+o.failed,0),0);
  assert.equal(x.calls[0],'https://fynxfinanceworld.vercel.app/fn/market.js?op=quotes&symbols=NVDA,SPY');
  const [one,two]=x.notes();
  assert.equal(one.userId,'a');
  assert.deepEqual(one.deliveryChannels,['push']);
  assert.equal(one.asOf,ago(15));
  assert.match(one.message,/Yahoo Finance \(delayed\)/);
  assert.equal(two.userId,'d');
  assert.deepEqual(two.deliveryChannels,[]);
  assert.equal((await x.read('d')).rules.length,0);
  for(const uid of ['b','c','e']) assert.equal((await x.read(uid)).rules.length,1);
  await x.set('a');
  assert.equal((await x.check()).notified,0,'quote predates reactivation');
  x.env.fetch=()=>feed({SPY:quote('SPY',{asOf:ago(0)})},{fetchedAt:ago(0)});
  assert.equal((await x.check()).notified,1);
  assert.equal(x.notes().length,3);
});

test('stale, future, unsupported, mismatched, unpriced and malformed quotes leave rules armed through provider outages',async()=>{
  const x=setup();
  await x.set('u');
  const quotes={SPY:quote('SPY')};
  const responses=[()=>{throw Error('timeout');},()=>({ok:false,status:503}),()=>({ok:true,json:async()=>{throw Error('bad JSON');}}),
    ...[{source:'unknown'},{saved:true},{stale:true},{fetchedAt:ago(31)},{fetchedAt:ago(-1)},{errors:{SPY:'unavailable'}}].map(v=>()=>feed(quotes,v)),
    ...[{symbol:'DIA'},{currency:'EUR'},{timezone:'UTC'},{type:'INDEX'},{asOf:ago(31)},{asOf:ago(-1)},{asOf:null},
      {asOf:'2026-12-28'},{price:0},{price:-1},{price:Infinity},{previousClose:0},{changePercent:null},{changePercent:2.5},
      {price:'102'},{stale:true},{saved:true}].map(v=>()=>feed({SPY:quote('SPY',v)}))];
  for(const fetch of responses){
    x.env.fetch=fetch;
    assert.equal((await x.check()).unavailable,1);
  }
  assert.equal(x.notes().length,0);
  x.env.fetch=()=>feed(quotes);
  assert.equal((await x.check()).notified,1);
});

test('an in-flight fetch cannot consume a replaced or removed rule',async()=>{
  const x=setup();
  await x.set('a');
  await x.set('b');
  x.env.fetch=async()=>{
    await x.remove('a');
    await x.set('b',{move:1});
    return feed({SPY:quote('SPY')});
  };
  assert.equal((await x.check()).notified,0);
  assert.equal((await x.read('b')).rules[0].move,1);
  assert.equal((await x.read('a')).rules.length,0);
});

test('bounded batches advance past failed providers, rotate users and skip closed sessions',async()=>{
  const x=setup();
  for (let i=0;i<26;i++) for(const prefix of ['A','B']) await x.set('u'+String(i).padStart(2,'0'),{symbol:prefix+i});
  const provider=x.env.fetch;
  x.env.fetch=symbols=>{if(symbols[0].startsWith('A')) throw Error('timeout');return provider(symbols);};
  for(const time of ['2026-12-26T17:00:00Z','2026-12-28T14:29:00Z','2026-12-28T21:31:00Z']){
    x.env.now=Date.parse(time);
    assert.equal((await x.run()).accounts,0);
  }
  assert.equal(x.calls.length,0);
  assert.deepEqual(await x.check(),{accounts:25,symbols:50,unavailable:25,notified:25,failed:0});
  assert.equal(x.calls.length,2);
  x.env.fetch=provider;
  assert.equal((await x.check()).accounts,1);
  assert.equal((await x.check()).notified,25);
  assert.equal(x.notes().length,52);
});

test('closed US holidays and dates outside the published trading calendar skip all market requests', async () => {
  const x = setup();
  await x.set('u');
  for (const date of ['2026-12-25','2027-03-26','2027-07-05','2028-07-04','2029-01-03']) {
    x.env.now = Date.parse(date + 'T16:00:00Z');
    assert.equal((await x.run()).accounts, 0, date);
  }
  assert.equal(x.calls.length, 0);
});

test('only the scheduler gets 30 minutes after the regular or early close, including daylight saving time', async () => {
  // 13:00 ET in winter and summer, followed by a normal 16:00 ET close.
  for (const stamp of ['2027-11-26T18:00:00Z','2028-07-03T17:00:00Z','2028-07-05T20:00:00Z']) {
    const x = setup(), close = Date.parse(stamp);
    x.env.now = close - 3600000;
    await x.set('u');
    x.env.now = close + 31 * 60000;
    assert.equal((await x.run()).accounts, 0, stamp);
    assert.equal(x.calls.length, 0);
    x.env.now = close + 30 * 60000;
    const prices = asOf => feed({SPY:quote('SPY',{asOf})}, {fetchedAt:new Date(x.env.now).toISOString()});
    x.env.fetch = () => prices(new Date(close + 1000).toISOString());
    assert.equal((await x.run()).unavailable, 1, 'a post-market quote cannot trigger a rule');
    x.env.fetch = () => prices(stamp);
    assert.equal((await x.run()).notified, 1, 'the closing print is eligible through the grace period');
  }
});
