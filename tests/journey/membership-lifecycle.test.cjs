'use strict';
// Exercises the same in-memory database, Stripe simulator and webhook controller
// as run.cjs. Only a minimal local Auth lookup is needed for this server test.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const http = require('node:http');
const {active} = require('../../backend/consumer-catalog.cjs');
const {start} = require('./backend.cjs');
const fakeStripe = require('./fake-stripe.cjs');

test('explicit payment, duplicate requests, revocation, recovery and plan changes at period end', async t => {
  const uid = 'fixture-member';
  const fixture = {localId:uid,email:'member@example.test',emailVerified:true,createdAt:'1600000000000',validSince:'1'};
  const identity = http.createServer((req,res)=>res.end(JSON.stringify({users:[fixture]})));
  await new Promise(resolve=>identity.listen(0,'127.0.0.1',resolve));
  t.after(()=>identity.close());
  const api = await start({root:path.join(__dirname,'../..'),emulator:'http://127.0.0.1:'+identity.address().port,project:'demo-fynx',fakeStripe});
  t.after(()=>api.close());
  const claims = {user_id:uid,auth_time:Math.floor(Date.now()/1000)};
  const token = 'fixture.'+Buffer.from(JSON.stringify(claims)).toString('base64url')+'.fixture';
  const ask = (action,opts={})=>api.call('consumerLiveWorkspace',{action,accountUid:uid,...opts},token);
  async function request(...args) {
    const reply = await ask(...args);
    assert.equal(reply.status,200,reply.body.error?.message);
    return reply.body.result;
  }
  const checkout = tier=>request('checkout',{tier,catalog:active.id,tool:'analytics'});
  const {actions,charged} = api.stripe;
  const free = await request('status');
  assert.equal(free.tier,null);
  const ledger=[];
  for (const [tier,terminal] of [['starter',null],['plus','markets'],['pro','full']]) {
    const {url} = await checkout(tier);
    assert.equal((await checkout(tier)).url,url);
    const customer = api.customer(uid);
    const session = new URL(url).pathname.split('/').at(-1);
    const price = active.prices.find(p=>p.tier===tier && p.interval!=='year');
    assert.equal(actions.summary(session).cents,price.cents);
    assert.equal(actions.summary(session).trial,0);
    assert.deepEqual(charged(customer),ledger);
    await actions.pay(session,{declined:true});
    assert.equal((await request('status')).tier,null);
    assert.deepEqual(charged(customer),ledger);
    await actions.pay(session);
    ledger.push(price.cents);
    assert.equal(await actions.replayLast(),200);
    assert.deepEqual(charged(customer),ledger);
    const status = await request('status');
    assert.equal(status.tier,tier);
    assert.equal(status.access.terminal,terminal);
    assert.equal(status.access.reading,true);
    assert.equal((await ask('checkout',{tier:'plus',catalog:active.id,tool:'analytics'})).status,400);
    await actions.periodEnds(customer,{fail:true});
    assert.equal((await request('status')).tier,null);
    assert.equal(new URL((await request('portal')).url).hostname,'billing.stripe.com');
    await actions.fixCard(customer);
    ledger.push(price.cents);
    assert.equal((await request('status')).tier,tier);
    await actions.cancelAtEnd(customer);
    const ending = await request('status');
    assert.equal(ending.subscription.cancelAtPeriodEnd,true);
    assert.equal(ending.tier,tier);
    await actions.periodEnds(customer);
    assert.equal((await request('status')).tier,null);
    assert.deepEqual(charged(customer),ledger);
    t.diagnostic(tier+' passed from free through renewal failure, recovery and expiration');
  }
});
