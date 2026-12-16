'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const {Store} = require('../assets/js/account-sync-core.js');

test('profile edits use the last acknowledged revision, survive reload and stay with their owner', async t => {
  const html = fs.readFileSync(path.join(__dirname, '../account-settings.html'), 'utf8');
  let stored, requests = 0, mirrorFailure = false;
  const cache = new Map();
  const sync = new Store({
    storage: {getItem:key=>cache.get(key), setItem:(key,value)=>cache.set(key,value)},
    uuid:()=>String(++requests),
    async call(request) {
      if (request.action === 'read') return {records:stored ? [stored] : []};
      const [mutation] = request.mutations;
      assert.equal(mutation.expectedRevision, stored?.revision ?? 0);
      stored = {...mutation,revision:mutation.expectedRevision+1,updatedAt:Date.now(),deleted:false};
      return {records:[stored], applied:[mutation.mutationId]};
    }
  });
  async function open() {
    const dom = new JSDOM(html,{url:'https://example.test/account-settings',runScripts:'outside-only'});
    t.after(()=>dom.window.close());
    const {window:w} = dom, doc=w.document;
    const auth = {currentUser:{uid:'A',displayName:'Reader'}};
    await sync.switchUser('A','user-A');
    let change, ready;
    const imports = {
      auth, sync, subscribe:()=>{}, mountNotificationBell:()=>{},
      bootstrapAccount:async user=>({profile:user.uid==='A' ? sync.record('profile','default')?.data || {} : {}}),
      saveUserProfile:(_,data,options)=>sync.save('profile','default',data,options),
      updateAuthProfile:async()=>{if(mirrorFailure)throw Error('mirror');},
      onAuthStateChanged:(_,cb)=>{change=cb;ready=cb(auth.currentUser);}
    };
    const script = Array.from(doc.scripts).find(s=>s.textContent.includes('function setForm(profile)'));
    new w.Function(...Object.keys(imports),script.textContent.replace(/^ *import .*$/gm,''))(...Object.values(imports));
    await ready;
    const submit = async () => {
      doc.querySelector('#accountForm').dispatchEvent(new w.Event('submit',{cancelable:true}));
      await new Promise(resolve=>setImmediate(resolve));
      return doc.querySelector('#saveStatus').textContent;
    };
    return {w,doc,submit,signIn:user=>change(auth.currentUser=user)};
  }

  const first=await open();
  first.doc.querySelector('#bio').value='One';
  first.doc.querySelector('[data-market=crypto]').click();
  assert.match(await first.submit(), /Saved to your account/);
  first.doc.querySelector('#country').value='Canada';
  mirrorFailure=true;
  assert.match(await first.submit(), /Profile saved/);
  assert.equal(stored.revision,2);
  const next=await open();
  const bio=next.doc.querySelector('#bio');
  assert.equal(bio.value,'One');
  assert.equal(next.doc.querySelector('#country').value,'Canada');
  assert.ok(next.doc.querySelector('[data-market=crypto].on'));
  Object.defineProperty(next.w.navigator,'onLine',{value:false});
  bio.value='Offline edit';
  bio.dispatchEvent(new next.w.Event('input',{bubbles:true}));
  assert.match(await next.submit(),/offline/);
  assert.equal(stored.data.bio,'One');
  assert.equal(bio.value,'Offline edit');
  await next.signIn({uid:'B',displayName:'New reader'});
  assert.equal(bio.value,'');
  assert.equal(next.doc.querySelector('.market-pill.on'),null);
});
