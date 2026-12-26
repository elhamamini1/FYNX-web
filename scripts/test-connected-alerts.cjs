'use strict';
// Stand up the actual notebook DOM and modules behind a closed network boundary.
// Firebase is an in-memory fixture. No live accounts, writes or notification delivery.
const {chromium}=require('playwright-core');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=process.env.TEST_SITE_ROOT || path.resolve(__dirname,'..');
const origin='https://notebook.test';
const sdk='https://www.gstatic.com/firebasejs/10.12.5/';
const stubs={
  [origin+'/assets/js/safe-content.js']:'export const safeNotificationUrl=x=>x;',
  [origin+'/assets/js/account-ui.js']:'export function mountNotificationBell(){}',
  [origin+'/assets/js/account-system.js']:`
    export const auth=window.authFixture, bootstrapAccount=async()=>({notificationPreferences:{marketAlerts:false}}),
      saveNotificationPreferences=async(uid,prefs)=>{window.fixture.calls.push({uid,prefs});},
      listenNotifications=()=>{},markNotificationRead=()=>{},markAllNotificationsRead=()=>{},
      dismissNotification=()=>{},requestBrowserNotificationPermission=()=>{},showBrowserNotification=()=>{},
      ingestNewsNotifications=()=>{},countUnread=()=>0;`,
  [origin+'/auth/firebase.js']:'export const app={}, auth=window.authFixture;',
  [sdk+'firebase-auth.js']:`
    export function onAuthStateChanged(auth, next) {
      window.changeUser = id => {
        auth.currentUser = id ? {uid:id,isAnonymous:false} : null;
        next(auth.currentUser);
      };
      window.changeUser(null);
    }`,
  [sdk+'firebase-functions.js']:`
    export function getFunctions(app,region){return region;}
    export function httpsCallable(region,name) {
      if(region!=='us-central1'||name!=='webResearchAlerts') throw Error('Wrong callable');
      return async payload => {
        const f=window.fixture;
        f.calls.push(payload);
        if(f.offline) throw Error('Fixture unavailable');
        const data=await window.testCallable(payload,window.authFixture.currentUser?.uid,f.data);
        if(f.hold) await new Promise(resolve=>f.release=resolve);
        return {data};
      };
    }`
};
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || process.env.FYNX_CHROMIUM_PATH});
  try {
    const page=await browser.newPage({viewport:{width:360,height:800},serviceWorkers:'block'});
    page.setDefaultTimeout(4500);
    // Exercise the real growth callable handler with in-memory Firestore. No scheduler runs.
    const db=new Map();
    const firestore=()=>({
      doc:key=>key, collection:key=>({doc:id=>key+'/'+id}),
      runTransaction:fn=>fn({
        get:key=>({data:()=>db.get(key)}),
        set:(key,value)=>db.set(key,value),
        delete:key=>db.delete(key)
      })
    });
    const alerts=require('../backend/notebook-alerts.cjs')({
      admin:{firestore},clock:()=>10000,
      fetcher:()=>{throw Error('Network disallowed');},
      fail:(code,message)=>{throw Error(code+' '+message);}
    });
    await page.exposeFunction('testCallable',(payload,uid,permissions)=>{
      db.set('users/'+uid+'/account/notificationPreferences',{
        marketAlerts:permissions.enabled,emailEnabled:permissions.emailReady,pushEnabled:permissions.pushReady
      });
      return alerts.handle(payload,uid,{emailVerified:true,email:'fixture@example.test'});
    });
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      window.authFixture={};
      window.fixture={calls:[],data:{enabled:true,emailReady:false,pushReady:false}};
    });
    await page.route('**/*',route=>{
      const url=new URL(route.request().url()), key=url.origin+url.pathname;
      if(Object.hasOwn(stubs,key)) return route.fulfill({contentType:'application/javascript',body:stubs[key],
        headers:{'access-control-allow-origin':'*'}});
      if(url.origin!==origin) return route.abort();
      if(url.pathname==='/notifications') return route.fulfill({path:path.join(root,'notifications.html')});
      if(url.pathname==='/assets/js/notifications/preference-save.mjs') return route.fulfill({path:path.join(root,url.pathname),contentType:'application/javascript'});
      if(url.pathname==='/research/notebook') return route.fulfill({path:path.join(root,'research/notebook.html')});
      if(/^\/assets\/js\/(?:connected\/[a-z-]+|desk\/common)\.js$/.test(url.pathname) ||
        /^\/assets\/[a-z0-9/-]+\.css$/.test(url.pathname)){
        const file=path.join(root,url.pathname);
        if(fs.existsSync(file))return route.fulfill({path:file});
      }
      return route.abort();
    });
    const click=name=>page.getByRole('button',{name,exact:true}).click();
    const saved=page.locator('#cloud-alerts');
    const see=async text=>saved.filter({hasText:text}).waitFor();
    const calls=()=>page.evaluate(()=>window.fixture.calls);
    const review=()=>click('Review background alert');
    const draft=page.locator('[data-alert-draft]');
    const price=page.getByLabel('Alert price (USD)');
    await page.goto(origin+'/research/notebook');
    await see('Sign in');
    await page.fill('#symbol','NVDA');
    await page.fill('#units','9123');
    await click('Add position');
    await page.getByText('Two-condition alert',{exact:true}).click();
    await review();
    await draft.getByText(/sign-in/).waitFor();
    assert.deepEqual(await calls(),[]);
    await page.evaluate(()=>window.changeUser('alice'));
    await see('0 of 10');
    await review();
    await draft.getByText(/positive alert price/).waitFor();
    await price.fill('100');
    await page.getByLabel('Minimum absolute day move').fill('2');
    await page.getByLabel('Price rule').selectOption('below');
    await review();
    assert.equal(await draft.locator('option').count(),1);
    await price.fill('99.5');
    await click('Enable one-time alert for NVDA');
    await draft.getByText(/changed/).waitFor();
    assert.deepEqual(await calls(),[{action:'notebookRead',expectedUid:'alice'}]);
    await review();
    await click('Enable one-time alert for NVDA');
    await see('Saved NVDA');
    const expected={action:'notebookSet',symbol:'NVDA',threshold:99.5,move:2,direction:'below',
      email:false,push:false,consent:true,expectedUid:'alice'};
    assert.deepEqual((await calls()).at(-1),expected);
    await page.evaluate(()=>Object.assign(window.fixture.data,{emailReady:true,pushReady:true}));
    await click('Refresh saved alerts');
    await see('1 of 10');
    await review();
    await draft.locator('select').selectOption('both');
    await click('Replace one-time alert for NVDA');
    await see('In-app · email · push');
    assert.deepEqual((await calls()).at(-1),{...expected,email:true,push:true});
    await page.evaluate(()=>window.fixture.data.enabled=false);
    await click('Refresh saved alerts');
    await see('paused');
    await review();
    await draft.getByText(/notification preferences/).waitFor();
    page.once('dialog',d=>d.accept());
    await click('Remove NVDA alert');
    await see('Removed the saved alert');
    assert.deepEqual((await calls()).at(-1),{action:'notebookDelete',symbol:'NVDA',expectedUid:'alice'});
    await page.evaluate(()=>{window.fixture.data.enabled=true;window.fixture.offline=true;});
    await click('Refresh saved alerts');
    await see('Background alerts unavailable');
    await page.evaluate(()=>window.fixture.offline=false);
    await click('Refresh saved alerts');
    await see('0 of 10');
    await review();
    await page.fill('#rate','99');
    await page.evaluate(()=>window.fixture.hold=true);
    await click('Enable one-time alert for NVDA');
    await see('Saving your alert');
    await page.waitForFunction(()=>typeof window.fixture.release==='function');
    await page.evaluate(()=>{
      window.fixture.hold=false;
      window.changeUser('bob');
    });
    await see('0 of 10');
    await page.evaluate(()=>window.fixture.release());
    assert.deepEqual((await calls()).at(-1),{action:'notebookRead',expectedUid:'bob'});
    assert.doesNotMatch(await saved.innerText(),/NVDA/);
    assert.equal(await draft.count(),0);
    assert.equal(await page.locator('#positions').innerText(),'');
    assert.equal(await page.inputValue('#rate'),'25');
    assert.match(await page.locator('#notice').innerText(),/Account changed/);
    assert.equal(await saved.evaluate(node=>node.scrollWidth<=node.clientWidth+1),true);
    await page.goto(origin+'/notifications');
    await page.waitForFunction(()=>typeof window.changeUser==='function');
    await page.evaluate(()=>window.changeUser('alice'));
    const market=page.getByRole('switch',{name:'Market alerts',exact:true});
    const research=page.getByRole('switch',{name:'Research alerts',exact:true});
    await page.locator('[data-pref=marketResearch][aria-checked=true]').waitFor();
    assert.equal(await market.getAttribute('aria-checked'),'false');
    await market.click();
    await research.click();
    assert.equal(await market.getAttribute('aria-checked'),'true');
    assert.equal(await research.getAttribute('aria-checked'),'false');
    const updates=await calls();
    assert.deepEqual(updates,[{uid:'alice',prefs:{marketAlerts:true}},{uid:'alice',prefs:{marketResearch:false}}]);
    // The same production validator is used for notification preference writes.
    const account=require('../backend/account-sync-core.cjs');
    for(const change of updates) {
      const mutation={domain:'notificationPreferences',id:'default',expectedRevision:0,
        mutationId:'bf92adce-db2c-42c3-b8d6-2deef310b411',data:change.prefs};
      const request=account.request({action:'mutate',expectedUid:change.uid,mutations:[mutation]},change.uid);
      assert.deepEqual(request.mutations[0].data,change.prefs);
    }
    assert.deepEqual(errors,[]);
    console.log('Notebook background alerts passed: opt-in, preference gates, replacement, removal, retries and account isolation.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
