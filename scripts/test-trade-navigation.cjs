// Local static preview. Never creates a real account or submits a registration.
const {chromium,webkit}=require('playwright-core');
const fs=require('node:fs');
const assert=require('node:assert/strict');
// Set TRADE_CHECK_GUEST=1 to follow the public header link on desktop and phone
// in fresh browser contexts. This mode only issues GETs to the Trade origin.
const base='http://127.0.0.1:' + (process.env.TRADE_PREVIEW_PORT || '8953'), terminal='https://www.fynxfunded.com/trade/demo';
const dir=process.env.TRADE_CAPTURE || 'output/playwright/trade-nav';
fs.mkdirSync(dir,{recursive:true});
(async()=>{
for(const [width,phone,useWebKit] of [[1440,false],[390,true],[390,true,true],[320,true,true],[768,false],[1024,false]]){
 // An isolated emulator can use a local Trade origin. Always assert the published href first.
 const local=useWebKit && process.env.TRADE_LOCAL_WEBKIT==='1';
 const destination=local ? 'http://127.0.0.1:5189/trade/demo' : terminal;
 console.log(useWebKit?'WebKit':'Chromium',width,'navigation target',destination);
 const browser=await (useWebKit?webkit.launch({executablePath:process.env.FYNX_WEBKIT_PATH}):chromium.launch(process.env.FYNX_CHROMIUM_PATH?{executablePath:process.env.FYNX_CHROMIUM_PATH}:{channel:'chrome'}));
 try {
  const page=await browser.newPage({viewport:{width,height:phone?844:930},serviceWorkers:'block',...(phone?{isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1'}:{})});
  page.setDefaultTimeout(60000);
  let sent='',via=[],followGuest=false;
  const site=new URL(terminal).origin;
  await page.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(req.isNavigationRequest()&&req.frame()===page.mainFrame())via.push(u.href);
   if(u.origin===base)return r.continue();
   if(followGuest && u.origin===site && req.method()==='GET')return r.continue();
   if(u.href===destination){sent=req.url();return r.fulfill({status:200,contentType:'text/html',body:'<title>Local navigation check</title>'})}
   return r.abort();
  });
  for (const path of width===390||width===1440?['/','/trade','/compare','/tools/stock']:['/']){
   await page.goto(base+path,{waitUntil:'domcontentloaded'});
   const button=page.locator('a.fw-trade:visible, #phone-header a.phone-trade:visible');
   await button.first().waitFor();
   assert.equal(await button.count(),1);
   await page.waitForLoadState('load');
   await page.evaluate(()=>document.fonts.ready);
   const data=await button.evaluate(a=>{
    const h=a.closest('.fw-header,#phone-header'),b=a.getBoundingClientRect(),s=getComputedStyle(a);
    const profile=Array.from(h.querySelectorAll('.terminal-account-profile,.phone-member,[data-account-compact],#publicAccountLinks a:last-child,#avatarInitials,a[href="/profile"]')).find(e=>e.offsetWidth);
    const r=profile?.getBoundingClientRect();
    return {href:a.href,fg:s.color,bg:s.backgroundColor,shadow:s.boxShadow,height:b.height,left:b.left,right:b.right,gap:r?Math.round(r.left-b.right):null,profile:r?getComputedStyle(profile).color:null};
   });
   console.log(width,path,JSON.stringify(data));
   assert.equal(data.href,terminal);
   assert.equal(data.bg,'rgba(0, 0, 0, 0)');
   assert.equal(data.fg,'rgb(255, 255, 255)');
   assert.equal(data.shadow,'none');
   assert.ok(data.height>=44 && data.right<=width && data.left>=0);
   if(path==='/') {
    await page.screenshot({path:dir+'/home-'+width+'.png'});
    await page.locator('.fw-header:visible,#phone-header:visible').first().screenshot({path:dir+'/header-'+width+'.png'});
    assert.ok(data.gap!==null && data.gap>=0 && data.gap<=26,JSON.stringify(data));
   }
   assert.ok(!await page.locator('a[href="/trade"]').filter({hasText:/^\s*(?:FYNXnews )?Trade\s*$/}).count());
   assert.equal(await button.getAttribute('referrerpolicy'),'no-referrer');
   followGuest=process.env.TRADE_CHECK_GUEST==='1' && !local && path==='/' && (width===1440||width===390);
   if(followGuest){
    via=[];
    const signup=u=>u.origin===site && u.pathname==='/signup' && u.searchParams.get('next')==='/trade/demo';
    await Promise.all([page.waitForURL(signup),phone?button.tap():button.click()]);
    assert.equal(via[0],terminal,'The first document must be the public Trade demo');
    assert.ok(via.every(u=>new URL(u).origin===site));
    await page.getByRole('button',{name:'Get my demo account'}).waitFor();
    await page.locator('input[type=email]').first().waitFor();
    await page.locator('input[type=password]').first().waitFor();
    console.log('PASS direct guest signup with demo return',width,page.url());
    followGuest=false;
    continue;
   }
   if(local) await button.evaluate((a,origin)=>{a.href=origin+new URL(a.href).pathname;},new URL(destination).origin);
   sent='';via=[];
   await Promise.all([page.waitForURL(destination),phone?button.tap():button.click()]);
   assert.equal(sent,destination);
   assert.deepEqual(via,[destination]);

  }
 }finally{await browser.close()}
}
console.log('PASS Trade links have the external URL and navigate in one action to the recorded test destinations.');
})().catch(e=>{console.error(e);process.exitCode=1;});
