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

// Exercise both *packaged* shells. The standalone Terminal harness loads the
// full set of scripts and cannot detect omissions in the protected Plus release.
async function iphoneMenu(page, base, tier, opened) {
 const plus=tier==='plus';
 const menu=page.locator('#fx-msheet');
 await page.goto(base+'/terminal');
 await page.waitForSelector('html.fi-ready');
 assert.deepEqual(opened,[plus?'markets':'terminal']);
 assert.equal(await page.locator('.fx-top .fi-profile').getAttribute('href'),'/profile');
 assert.equal(await page.locator('#fx-brand').textContent(),'FYNX Terminal');
 assert.equal(await page.locator('.fx-top > :visible').count(),3);
 const trade = page.locator('.fx-top #fx-practice');
 assert.equal(await trade.getAttribute('href'),'https://www.fynxfunded.com/trade/demo');
 assert.equal(await page.locator('.fx-deskbar:visible,#fx-cmd-form:visible,#tr-nav:visible,#fx-keys:visible,.fynx-lang:visible').count(),0);
 for(const [width,height] of [[320,568],[440,956],[844,390],[390,844]]){
   await page.setViewportSize({width,height});
   const rect=await page.locator('#fx-brand').boundingBox();
   assert.ok(Math.abs(rect.x+rect.width/2-width/2)<=1,'center brand at '+width);
   const demo = await trade.boundingBox(), account = await page.locator('.fx-top .fi-profile').boundingBox();
   assert.ok(demo && demo.width>=44 && demo.height>=44,'usable Trade target at '+width);
   assert.ok(rect.x+rect.width <= demo.x+1 && demo.x+demo.width <= account.x+1 && account.x+account.width <= width+1,'Trade fits beside Profile at '+width);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'fit workspace at '+width);
   await page.tap('#fx-mmenu');
   assert.ok(await menu.evaluate(n=>n.matches(':modal')));
   assert.equal(await menu.locator('#fx-deskbar-list .fx-desk:visible').count(),23);
   assert.equal(await menu.locator('#fx-deskbar-list .fx-pro-tab').count(),plus?22:0);
   assert.ok(await menu.locator('.fi-scroll').evaluate(n=>n.scrollWidth<=n.clientWidth+1),'fit menu at '+width);
   await page.tap('#fi-account');
   assert.ok(await menu.locator('#fx-plan').isVisible());
   assert.equal(await menu.locator('a[href="/account-settings"]').count(),1);
   await page.tap('#fi-close');
   assert.equal(await menu.isVisible(),false);
 }
 await page.tap('#fx-mmenu');
 await page.tap('#fx-deskbar-list .fx-desk:text-is("QUANT")');
 assert.equal(await menu.isVisible(),false);
 if(plus){
   await page.waitForFunction(()=>document.querySelector('dialog.fx-upgrade[open] img')?.naturalWidth>0);
   assert.equal(await page.textContent('#fx-upgrade-label'),'QUANT');
   assert.equal(await page.evaluate(()=>typeof window.FynxTerminalPlugins),'undefined');
   await page.tap('.fx-upgrade .fx-close');
   await page.waitForFunction(()=>document.activeElement.id==='fx-mmenu');
   await page.tap('#fx-mmenu');
   await page.tap('#fx-deskbar-note [data-panel="movers"]');
   assert.equal(await menu.isVisible(),false);
   assert.ok(await page.locator('#tp-movers').evaluate(n=>n.getBoundingClientRect().top<innerHeight));
   await page.tap('#fx-mmenu');
   await page.fill('#fx-command','QQQ');
   await page.tap('#fx-cmd-form button');
   await page.waitForFunction(()=>document.querySelector('#t-focus').textContent.includes('QQQ'));
 }else{
   await page.waitForSelector('#fx-main[data-desk="quant"]');
   assert.equal(await page.locator('.fx-upgrade,.fx-pro-tab,.fx-tour').count(),0);
   await page.tap('#fx-mmenu');
   await page.tap('#fi-tools');
   await page.tap('#fx-tour-btn');
   await page.waitForSelector('.fx-tour-card');
   await page.tap('.fx-tour-skip');
 }
 assert.equal(await menu.isVisible(),false);
 assert.deepEqual(opened,[plus?'markets':'terminal']);
 console.log('Packaged iPhone menu passed for '+tier);
}

let demoControls;
async function exercise(browser,base,privateKey,story,tier,iphone=false){
 const page=await browser.newPage(iphone?{
   viewport:{width:390,height:844},isMobile:true,hasTouch:true,
   userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'
 }:{}),uid='fixture-'+tier;
 const errors=[],opened=[];
 let verifiedTier=tier;
 page.on('pageerror',err=>errors.push(err.message));
 await page.addInitScript(uid=>{
   window.testAuth={currentUser:{uid,emailVerified:true},authStateReady:async()=>{}};
   localStorage.setItem('fx-term-portfolio',JSON.stringify([{symbol:'NVDA',qty:1}]));
   sessionStorage.setItem('fynx.plan.v1',JSON.stringify({uid,tier:'pro',owner:true,at:Date.now()}));
 },uid);
 await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   const js=body=>route.fulfill({contentType:'text/javascript',headers:{'Access-Control-Allow-Origin':'*'},body});
   if(tier==='pro'&&url.pathname.endsWith('/market-discovery-data/history.json')){
     const dates=Array.from({length:366},(_,i)=>new Date(Date.UTC(2024,0,i+1)).toISOString().slice(0,10));
     return route.fulfill({headers:{'access-control-allow-origin':'*'},json:{
       version:1,generatedAt:'2024-12-31T23:00:00Z',dates,indices:{ndx:['AAPL'],sp500:['AAPL']},
       prices:{AAPL:dates.map((_,i)=>100+i/10)}
     }});
   }
   if(tier==='plus'&&url.pathname.endsWith('/terminal-data/markets.json')){
     const today=new Date().toISOString().slice(0,10);
     const yesterday=new Date(Date.now()-86400000).toISOString().slice(0,10);
     return route.fulfill({headers:{'access-control-allow-origin':'*'},json:{version:1,quotes:{QQQ:{history:[[yesterday,102],[today,103]]}}}});
   }
   if(tier==='plus'&&url.pathname==='/api/research'){
     const fetchedAt=new Date().toISOString(),source='Test fixture',sourceURL='https://example.com/';
     const bars=Array.from({length:260},(_,i)=>({date:new Date(Date.now()-(260-i)*86400000).toISOString().slice(0,10),open:100,high:102,low:98,close:101}));
     const quote={symbol:'SPY',price:101,currency:'USD',asOf:fetchedAt,changePercent:1,basis:'Previous session',source,sourceURL};
     return route.fulfill({json:url.searchParams.get('action')==='history'?
       {symbol:'SPY',currency:'USD',adjusted:true,bars,source,sourceURL,fetchedAt}:
       {quotes:{SPY:quote,QQQ:{...quote,symbol:'QQQ',price:103,changePercent:-1}},fetchedAt}});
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
   if(data.action==='status')return {mode:'live',tier:verifiedTier,access:access({tier:verifiedTier})};
   if(data.action==='unlock'){
     assert.equal(data.accountUid,uid);
     const key=unlock({tier:verifiedTier},data,{FYNX_WEB_CONTENT_KEY:privateKey});
     if(!key)throw Error('Permission denied');
     opened.push(data.scope);
     return {key};
   }
   return {};
 });
 try{
   if(iphone){
     await iphoneMenu(page,base,tier,opened);
     assert.deepEqual(errors,[]);
     return;
   }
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
   let plusControls;
   const navigation=()=>page.evaluate(()=>['#fx-deskbar-list','.tr-nav-list','#fx-modebar','#fx-keys'].map(id=>
     [...document.querySelector(id).children].map(item=>item.textContent.trim())));
   if(tier==='pro'){
     await page.waitForFunction(()=>document.querySelector('#fx-page-name')?.textContent.includes('Portfolio'));
     await page.getByText('AAPL',{exact:true}).first().waitFor({state:'attached'});
     for(const symbol of ['AAPL','MSFT'])assert(await page.getByText(symbol,{exact:true}).count(),'saved holding '+symbol);
     // Exercise the real packaged application with the command input. This
     // catches missing dependencies and script order changes after protection.
     for(const [command,selector] of [
       ['EQUITIES AAPL','.eq-pane[data-kind=chart]'],['BROWSE ndx','.cb-tile .cb-plot svg'],['SIGNALS','.tsg-bands'],
       ['EXPOSURE US','.cb-mat tr td'],['MODEL','.fm-model .fm-statements']
     ]){
       await page.locator('#fx-command').fill(command);
       await page.locator('#fx-command').press('Enter');
       await page.waitForSelector('#fx-page-body '+selector,{timeout:10000});
     }
     assert.deepEqual(opened,['reading','terminal']);
   }else{
     await page.waitForSelector(tier==='plus'?'#fx-main':'.member-wall');
     if(tier==='plus'){
       // A direct link to a Professional tool offers an upgrade in the real
       // Terminal shell, without loading the Professional router.
       await page.waitForSelector('dialog.fx-upgrade[open]');
       assert.equal(await page.locator('dialog .fx-get-pro').getAttribute('href'),'/pro?plan=pro#plans');
       await page.getByRole('button',{name:'Back to Markets'}).click();
       assert.equal(await page.locator('#fx-main .tp:not(.fx-preview)').count(),4);
       assert.equal(await page.locator('#fx-main .fx-preview button[aria-haspopup="dialog"]').count(),3);
       assert.equal(await page.locator('#fx-page,#fx-picker,#fx-editbar').count(),0);
       assert.equal(await page.evaluate(()=>typeof window.FynxTerminalPlugins),'undefined');
       plusControls=await navigation();
       assert.deepEqual(plusControls.map(row=>row.length),[23,11,3,15]);
       assert.deepEqual(plusControls[0].slice(0,4),['ALL','LIVE','PERPS','MONITOR']);
       await page.locator('#fx-deskbar-list').getByText('PERPS',{exact:true}).click();
       await page.waitForFunction(()=>document.querySelector('dialog[open] img[src*="terminal-demo/perps.jpg"]')?.naturalWidth>=1000);
       assert.equal(await page.locator('#fx-upgrade-label').textContent(),'PERPS');
       assert.equal(await page.evaluate(()=>typeof window.FynxPerpTraders),'undefined');
       await page.keyboard.press('Escape');
       const locks=page.locator('.fx-pro-tab');
       assert.equal(await page.locator('#fx-build.fx-pro-tab,#fx-edit.fx-pro-tab,#fx-find-btn.fx-pro-tab,#fx-scan-btn.fx-pro-tab').count(),4);
       await locks.evaluateAll(buttons=>{
         for(const b of buttons) {
           b.click();
           const dialog=document.querySelector('dialog.fx-upgrade[open]');
           if(!dialog?.querySelector('a[href="/pro?plan=pro#plans"]')||!dialog.querySelector('h2').textContent)throw Error(b.outerHTML);
           dialog.close();
         }
       });
       await page.waitForSelector('#b-focus .fx-chart');
       await page.locator('#focus-tabs').getByText('1M',{exact:true}).click();
       assert.match(await page.locator('#b-focus svg').getAttribute('aria-label'),/21 sessions/);
       await page.locator('#b-focus svg').press('Home');
       assert.match(await page.locator('.fx-readout').textContent(),/O 100/);
       await page.locator('#b-mkts').getByText('QQQ',{exact:true}).click();
       await page.waitForSelector('#b-focus svg[aria-label*="Nasdaq"]');
       await page.getByRole('button',{name:'☆ Pin QQQ'}).click();
       assert.equal(await page.locator('#b-mkts .fx-sym b').first().textContent(),'★ QQQ');
       await page.getByRole('button',{name:'Sort by change'}).click();
       assert.equal(await page.locator('#b-mkts .fx-sym b').first().textContent(),'SPY');
       await page.locator('#fx-command').fill('SPY');
       await page.locator('#fx-command').press('Enter');
       assert.match(await page.locator('#t-focus').textContent(),/^SPY/);
       const quant=page.locator('#fx-deskbar-list').getByText('QUANT',{exact:true});
       await quant.click();
       await page.waitForFunction(()=>document.querySelector('dialog[open] img[src$="terminal-panic.webp"]')?.naturalWidth>0);
       assert.equal(await page.locator('#fx-upgrade-label').textContent(),'QUANT');
       await page.keyboard.press('Escape');
       await page.waitForFunction(()=>document.activeElement?.textContent==='QUANT');
       assert.match(await page.locator('#b-focus svg').getAttribute('aria-label'),/21 sessions/);
       await page.keyboard.press('F11');
       await page.locator('dialog[open]').getByText('OPTIONS',{exact:true}).waitFor();
       await page.mouse.click(5,5);
       await page.locator('dialog[open]').waitFor({state:'detached'});
       await page.locator('#fx-command').fill('BTEST');
       await page.locator('#fx-command').press('Enter');
       await page.waitForSelector('dialog.fx-upgrade[open]');
       await page.keyboard.press('Escape');
     }else{
       const film=page.locator('.ftg-film video');
       assert.equal(await film.count(),1);
       assert.equal(await page.locator('.ftg-preview img').count(),0);
       assert(await film.evaluate(v=>v.muted&&v.loop&&v.playsInline),'the cover film starts as a silent inline loop');
       const files=await film.evaluate(v=>[v.getAttribute('poster'),...[...v.querySelectorAll('source')].map(n=>n.getAttribute('src'))]);
       assert.equal(files.length,3);
       for(const file of files)assert.equal((await page.request.get(base+file)).status(),200,file);
       if(!tier){
         const [gallery]=await Promise.all([
           page.waitForEvent('popup'),
           page.locator('.ftg-caption a').click()
         ]);
         try{
           await gallery.waitForLoadState();
           const images=gallery.locator('main img');
           assert.equal(await images.count(),7);
           assert.equal(await gallery.locator('script[src],iframe').count(),0);
           for(const width of [390,1366]){
             await gallery.setViewportSize({width,height:844});
             assert(await gallery.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
             for(const image of await images.all()){
               await image.scrollIntoViewIfNeeded();
               assert(await image.evaluate(async img=>{
                 await img.decode();
                 const rect=img.getBoundingClientRect();
                 return img.naturalWidth===3420 && rect.width===document.documentElement.clientWidth &&
                   Math.abs(rect.height-rect.width*img.naturalHeight/img.naturalWidth)<1;
               }),'full-width, uncropped screenshot at '+width);
             }
           }
         }finally{await gallery.close();}
       }
       await page.locator('.ftg-intro [data-try]').click();
       const demo = page.frameLocator('.ftd iframe');
       await demo.locator('#b-focus svg.fx-chart').waitFor();
       assert.equal(await demo.locator('#fx-main .tp-b').count(),10);
       assert.equal(await demo.locator('.demo-preview').count(),6);
       assert.equal(await demo.locator('#fx-page,[data-full],[data-markets]').count(),0);
       demoControls=await demo.locator('body').evaluate(body=>['#fx-deskbar-list','.tr-nav-list','#fx-modebar','#fx-keys'].map(id=>
         [...body.querySelector(id).children].map(item=>item.textContent.trim())));
       await demo.locator('.fx-desk:text-is("WORLD")').click();
       await demo.locator('.demo-locked [data-upgrade]').click();
       assert.equal(await page.locator('#fx-command,#fx-main').count(),0);
       assert.equal(await page.locator('.member-next').getAttribute('href'),'/pro?plan=pro#plans');
       await page.locator('.member-option').first().click();
       assert.equal(await page.locator('.member-next').getAttribute('href'),'/pro?plan=plus#plans');
     }
     for(const width of [320,390,768,1366]){
       await page.setViewportSize({width,height:850});
       if(tier==='plus' && width<760){
         assert(await page.locator('#fx-keys').evaluate(keys=>{
           const rows=[...keys.children].map(k=>k.getBoundingClientRect().top);
           return rows.length===15 && new Set(rows).size===5 && keys.scrollWidth<=keys.clientWidth+1;
         }),'phone shortcuts fit in five rows');
       }
       assert(await page.locator(tier==='plus'?'body':'.ftg-access').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'width '+width);
     }
     assert.deepEqual(opened,tier==='plus'?['reading','markets']:tier?['reading']:[]);
   }
   if(tier==='plus'){
     // The same identity can change plans while a Terminal tab is open.
     // The server response, not browser storage or a return URL, owns the switch.
     await page.setViewportSize({width:1366,height:850});
     async function changePlan(next){
       verifiedTier=next;
       await Promise.all([page.waitForEvent('load'),page.evaluate(()=>{void window.FYNXPlan.refresh();})]);
     }
     await changePlan('pro');
     await page.waitForFunction(()=>document.querySelector('#fx-page-name')?.textContent.includes('Portfolio'));
     assert.equal(await page.locator('.fx-preview').count(),0);
     assert.equal(await page.locator('#fx-build').count(),1);
     assert.deepEqual(await navigation(),plusControls,'Plus retains every Professional navigation label');
     assert.deepEqual(await navigation(),demoControls,'Demo retains every Professional navigation label');
     assert.equal(await page.locator('.fx-pro-tab').count(),0);
     await changePlan('starter');
     await page.waitForSelector('.member-wall');
     assert.equal(await page.locator('#fx-command,#fx-page,#fx-main').count(),0);
     assert.deepEqual(opened,['reading','markets','terminal']);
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
 for (const file of ['terminal/app.js','terminal/equities.js','terminal/equities-company.js','terminal/market-panels.js','markets-desk.js'])
   assert.ok(!fs.existsSync(path.join(dir,'assets/js',file)),file+' must be encrypted');
 assert.ok(!fs.readFileSync(path.join(dir,story,'index.html'),'utf8').includes('id="analysis"'));
 const server=createServer({root:dir});
 const browser=await chromium.launch({headless:true,...(process.env.FYNX_CHROMIUM_PATH?{executablePath:process.env.FYNX_CHROMIUM_PATH}:{channel:'chrome'})});
 try{
   await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
   const base='http://127.0.0.1:'+server.address().port;
   for(const tier of [null,'starter','plus','pro'])await exercise(browser,base,privateKey,story,tier);
   for(const tier of ['plus','pro'])await exercise(browser,base,privateKey,story,tier,true);
 }finally{server.close();await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
