'use strict';
// CI only. Seal the disposable site build with ephemeral keys in memory. The
// private half never enters the browser, repository or production build.
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright-core');
const {protect}=require('./protect-membership.cjs');
const {access,unlock}=require('../backend/web-access.cjs');
const {createServer}=require('./serve-static-preview.cjs');

async function exercise(browser,base,privateKey,story,tier){
 const page=await browser.newPage(),uid='fixture-'+tier;
 const errors=[],opened=[];
 page.on('pageerror',err=>errors.push(err.message));
 await page.addInitScript(uid=>{
   window.testAuth={currentUser:{uid,emailVerified:true},authStateReady:async()=>{}};
   localStorage.setItem('fx-term-portfolio',JSON.stringify([{symbol:'NVDA',qty:1}]));
   sessionStorage.setItem('fynx.plan.v1',JSON.stringify({uid,tier:'pro',owner:true,at:Date.now()}));
 },uid);
 await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   const js=body=>route.fulfill({contentType:'text/javascript',headers:{'Access-Control-Allow-Origin':'*'},body});
   if(tier==='plus'&&url.pathname==='/api/research'){
     const fetchedAt=new Date().toISOString(),source='Test fixture',sourceURL='https://example.com/';
     const bars=Array.from({length:260},(_,i)=>({date:new Date(Date.now()-(260-i)*86400000).toISOString().slice(0,10),open:100,high:102,low:98,close:101}));
     const quote={symbol:'SPY',price:101,currency:'USD',asOf:fetchedAt,changePercent:1,basis:'Previous session',source,sourceURL};
     return route.fulfill({json:url.searchParams.get('action')==='history'?
       {symbol:'SPY',currency:'USD',adjusted:true,bars,source,sourceURL,fetchedAt}:
       {quotes:{SPY:quote},fetchedAt}});
   }
   if(url.pathname==='/auth/firebase.js')return js('export const auth=window.testAuth,app={},authPersistenceReady=Promise.resolve()');
   if(url.pathname.endsWith('/firebase-auth.js'))return js('export const onAuthStateChanged=(a,fn)=>{(window.listeners??=[]).push(fn);queueMicrotask(()=>fn(a.currentUser));return ()=>{}},signOut=()=>{}');
   if(url.pathname.endsWith('/firebase-functions.js'))return js('export const getFunctions=()=>({}),httpsCallable=(_,name)=>async data=>({data:await window.testCall(name,data)})');
   return url.origin===base ? route.continue() : route.abort();
 });
 await page.exposeFunction('testCall',async(name,data)=>{
   if(name==='fynxAccountSync'&&data.action==='read'){
     assert.equal(data.expectedUid,uid);
     return {records:[{id:'terminal-default',domain:'portfolios',revision:1,data:{holdings:[{symbol:'AAPL',units:2},{symbol:'MSFT',units:3}]}}]};
   }
   if(name!=='consumerLiveWorkspace')return {};
   if(data.action==='status')return {mode:'live',tier,access:access({tier})};
   if(data.action==='unlock'){
     assert.equal(data.accountUid,uid);
     const key=unlock({tier},data,{FYNX_WEB_CONTENT_KEY:privateKey});
     if(!key)throw Error('Permission denied');
     opened.push(data.scope);
     return {key};
   }
   return {};
 });
 try{
   await page.goto(base+story);
   await page.waitForSelector(tier?'#analysis':'.member-wall',{state:'attached'});
   assert.equal(await page.locator('#analysis').count(),tier?1:0);
   assert.deepEqual(opened,tier?['reading']:[]);
   if(tier){
     await page.evaluate(()=>{window.testAuth.currentUser=null;window.listeners.forEach(fn=>fn(null));});
     await page.waitForSelector('.member-wall');
     assert.equal(await page.locator('#analysis').count(),0,'sign-out removes the paid article');
   }
   await page.goto(base+'/terminal#port');
   if(tier==='pro'){
     await page.waitForFunction(()=>document.querySelector('#fx-page-name')?.textContent.includes('Portfolio'));
     await page.getByText('AAPL',{exact:true}).first().waitFor({state:'attached'});
     for(const symbol of ['AAPL','MSFT'])assert(await page.getByText(symbol,{exact:true}).count(),'saved holding '+symbol);
     assert.deepEqual(opened,['reading','terminal']);
   }else{
     await page.waitForSelector(tier==='plus'?'.plus-desk':'.member-wall');
     if(tier==='plus'){
       await page.waitForSelector('.plus-candles rect');
       await page.getByRole('button',{name:'21D'}).click();
       assert.equal(await page.locator('.plus-candles rect').count(),21);
       await page.locator('.plus-candles').press('Home');
       assert.equal(await page.locator('.plus-candles').getAttribute('aria-valuenow'),'1');
       await page.locator('[data-sym="QQQ"]').click();
       assert.equal(await page.locator('.plus-quote b').first().textContent(),'QQQ');
       await page.locator('.plus-board select').selectOption('gain');
       assert.equal(await page.locator('.plus-quote b').first().textContent(),'SPY');
     }else{
       await page.waitForFunction(()=>document.querySelector('.ftg-preview img')?.naturalWidth>0);
       assert.equal(await page.locator('.plus-desk').count(),0);
     }
     for(const width of [390,1366]){
       await page.setViewportSize({width,height:850});
       assert(await page.locator('.ftg-access').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
     }
     assert.equal(await page.locator('#fx-command').count(),0);
     assert.deepEqual(opened,tier==='plus'?['reading','markets']:tier?['reading']:[]);
   }
   assert.deepEqual(errors,[]);
   console.log('Reading, sign-out and Terminal permissions passed for '+(tier||'free'));
 }finally{await page.close();}
}
async function run(){
 const dir=path.resolve(__dirname,'../dist');
 const {publicKey,privateKey}=crypto.generateKeyPairSync('rsa',{modulusLength:3072});
 protect(dir,publicKey);
 const slug=JSON.parse(fs.readFileSync(path.join(dir,'intelligence/data/articles.json'),'utf8')).articles[0].slug;
 const story='/intelligence/'+slug+'/';
 assert.ok(!fs.existsSync(path.join(dir,'assets/js/terminal/app.js')));
 assert.ok(!fs.readFileSync(path.join(dir,story,'index.html'),'utf8').includes('id="analysis"'));
 const server=createServer({root:dir});
 const browser=await chromium.launch({headless:true,...(process.env.FYNX_CHROMIUM_PATH?{executablePath:process.env.FYNX_CHROMIUM_PATH}:{channel:'chrome'})});
 try{
   await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
   for(const tier of [null,'starter','plus','pro'])await exercise(browser,'http://127.0.0.1:'+server.address().port,privateKey,story,tier);
 }finally{server.close();await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
