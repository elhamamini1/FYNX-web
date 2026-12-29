/* With the local demo-fynx-trade emulators and a FYNX-web clean preview on :8953.
   Only the Firebase JS library and public price snapshot can leave the local machine. */
const {chromium,webkit}=require('playwright-core');
const fs=require('node:fs'), assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const url='http://127.0.0.1:8953', auth='http://127.0.0.1:9099', project='demo-fynx-trade';
const folder=process.env.TRADE_CAPTURE || 'output/playwright';
const email='trade-'+randomUUID()+'@example.invalid', password=randomUUID();
const browsers=[];
const scanner='https://raw.githubusercontent.com/EA-LA/FYNX-web/terminal-data/scanner.json';
const errors=[];
async function client(mobile) {
  const browser=mobile? await webkit.launch({executablePath:process.env.FYNX_WEBKIT_PATH}) : await chromium.launch({executablePath:process.env.FYNX_CHROMIUM_PATH});
  browsers.push(browser);
  const p=await browser.newPage({viewport:{width:mobile?390:1440,height:mobile?844:950},serviceWorkers:'block',reducedMotion:process.env.TRADE_REDUCE_MOTION?'reduce':'no-preference',
    ...(mobile? {isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1'}:{})});
  p.setDefaultTimeout(70000);
  p.on('pageerror',err=>errors.push([mobile?'WebKit':'Chrome',p.url(),err.message]));
  p.on('console',msg=>{if(msg.type()==='error' && !/Failed to load|blocked|fetch|WebChannel/.test(msg.text())) console.log('browser:',msg.text().slice(0,180));});
  await p.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.origin===url && u.pathname==='/auth/firebase.js') {
      const library='https://www.gstatic.com/firebasejs/10.12.5/firebase-';
      return route.fulfill({contentType:'application/javascript',body:
        "import {initializeApp} from '"+library+"app.js'; import {getAuth,connectAuthEmulator,signInWithEmailAndPassword,signOut} from '"+library+"auth.js'; import {getFirestore,connectFirestoreEmulator} from '"+library+"firestore.js';"+
        "export const app=initializeApp({apiKey:'development-only',projectId:'demo-fynx-trade',authDomain:'localhost'});export const auth=getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});connectFirestoreEmulator(getFirestore(app),'127.0.0.1',8089);export const authPersistenceReady=auth.authStateReady();export async function prepareSignIn(){};window.demoSignIn=(email,pass)=>signInWithEmailAndPassword(auth,email,pass).then(c=>c.user.emailVerified);window.demoSignOut=()=>signOut(auth);"});}
    if(u.hostname==='127.0.0.1'||u.hostname==='www.gstatic.com'&&u.pathname.startsWith('/firebasejs/')||u.href===scanner) return route.continue();
    return route.abort();
  });
  return p;
}
async function render(page,name) {
  await page.waitForSelector('a.fw-trade:visible, #phone-header a.phone-trade:visible');
  await page.waitForLoadState('load');
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
  await page.screenshot({path:folder+'/'+name+'.png',fullPage:true});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2), name+' has page overflow');
}
async function order(p,count) {
  await p.locator('[name=qty]').fill(String(count));
  await p.locator('#paper-form button[type=submit]').click();
}
(async()=>{
  fs.mkdirSync(folder,{recursive:true});
  const register=await fetch(auth+'/identitytoolkit.googleapis.com/v1/projects/'+project+'/accounts',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer owner'},body:JSON.stringify({email,password,emailVerified:true})});
  assert.equal(register.status,200);
  const desk=await client(false), phone=await client(true);
  for (const [p,name] of [[desk,'desktop'],[phone,'iphone']]) {
    await p.goto(url+'/',{waitUntil:'domcontentloaded'});
    const badge=p.locator('a.fw-trade:visible, #phone-header a.phone-trade:visible').first();
    await badge.waitFor();
    const box=await badge.boundingBox();
    assert.ok(box.x >= 0 && box.x+box.width<=(await p.viewportSize()).width);
    await p.screenshot({path:folder+'/'+name+'-home.png'});
    const target='https://www.fynxfunded.com/trade/demo';
    assert.equal(await badge.getAttribute('href'),target);
    const style=await badge.evaluate(a=>[getComputedStyle(a).backgroundColor,getComputedStyle(a).color]);
    assert.deepEqual(style,['rgba(0, 0, 0, 0)','rgb(255, 255, 255)']);
    // Stop at the real cross-origin request. Production auth never handles a test account.
    const local=p===phone && process.env.TRADE_LOCAL_WEBKIT==='1';
    const destination=local ? 'http://127.0.0.1:5189/trade/demo' : target;
    if(local) await badge.evaluate((a,origin)=>{a.href=origin+new URL(a.href).pathname;},new URL(destination).origin);
    let observed;
    await p.route(destination,r=>{observed=r.request().url();return r.fulfill({status:200,contentType:'text/html',body:'<title>Local navigation check</title>'});});
    await Promise.all([p.waitForURL(destination),local?badge.tap():badge.click()]);
    assert.equal(observed,destination);
    console.log('PASS '+name+' Trade action sends the first click to '+destination);
    await p.goto(url+'/trade',{waitUntil:'domcontentloaded'});
    await p.waitForSelector('#nt-plot svg');
    await render(p,name+'-trade');
    await p.getByRole('button',{name:'Forex',exact:true}).click();
    assert.match(await p.locator('#nt-demo').getAttribute('href'),/m=FX%3AEURUSD$/);
    const accountLink = new URL(await p.locator('#nt-login').getAttribute('href'));
    assert.equal(accountLink.searchParams.get('next'),'/trade/demo?m=FX%3AEURUSD');
    assert.match(await p.locator('#nt-performance').getAttribute('href'),/m=FX%3AEURUSD&panel=portfolio$/);
    await p.getByRole('button',{name:'Crypto',exact:true}).click();
    assert.match(await p.locator('#nt-demo').getAttribute('href'),/m=HL%3ABTC$/);
    await p.getByRole('button',{name:'Stocks',exact:true}).click();
  }
  for (const x of 'LSCLLSCSLL') await desk.locator('[data-move='+x+']').click();
  await desk.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}));
  await desk.locator('#nt-copy').click();
  const link=await desk.locator('#nt-link').inputValue();
  assert.match(link,/^http:\/\/127.0.0.1:8953\/trade#games\/SPX500\/\d{4}-\d\d-\d\d\/LSCLLSCSLL$/);
  await phone.goto(link);
  for(let i=0;i<10;i++) await phone.locator('[data-move=C]').click();
  assert.ok((await phone.locator('#nt-result').innerText()).includes(await desk.locator('#nt-value').innerText()));
  console.log('PASS visible responsive Trade buttons, equities/FX/crypto routing, 10-session head-to-head replay');
  await render(phone,'iphone-result');
  const other='room-'+randomUUID()+'@example.invalid';
  const second=await fetch(auth+'/identitytoolkit.googleapis.com/v1/projects/'+project+'/accounts',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer owner'},body:JSON.stringify({email:other,password,emailVerified:true})});
  assert.equal(second.status,200);
  assert.ok(await desk.evaluate(([a,b])=>window.demoSignIn(a,b),[email,password]));
  await desk.locator('#nt-room-create').click();
  await desk.locator('#nt-rank .nt-place').first().waitFor();
  await desk.locator('#nt-room-copy').click();
  const room=await desk.locator('#nt-room-url').inputValue();
  assert.match(room,/\/#?trade#league\/[A-Za-z0-9]{20}$/);
  await phone.goto(room);
  await phone.waitForFunction(()=>window.demoSignIn && document.querySelector('#nt-room-note').textContent.includes('Sign in'));
  assert.ok(await phone.evaluate(([a,b])=>window.demoSignIn(a,b),[other,password]));
  await phone.locator('#nt-rank .nt-place').first().waitFor();
  for(let i=0;i<10;i++) await phone.locator('[data-move=C]').click();
  await phone.locator('#nt-room-submit').click();
  await phone.locator('#nt-rank .nt-place').nth(1).waitFor();
  await desk.locator('#nt-room-reload').click();
  await desk.locator('#nt-rank .nt-place').nth(1).waitFor();
  for(const p of [desk,phone]){
    const standings=await p.locator('#nt-rank').innerText();
    assert.ok(!standings.includes('@'));
    assert.match(standings,p===desk?/Player 1 · You/:/Player 2 · You/);
    assert.ok(await p.locator('#nt-room-submit').isHidden());
    await render(p,p===desk?'desktop-league':'iphone-league');
    await p.evaluate(()=>window.demoSignOut());
    await p.waitForFunction(()=>!document.querySelector('#nt-rank').childElementCount);
  }
  console.log('PASS private invite, second verified player, identical standings, seat identification and sign-out');

  for (const [p,name] of [[desk,'desktop'],[phone,'iphone']]) {
    await p.goto(url+'/paper-trading?symbol=NVDA&kind=stock',{waitUntil:'domcontentloaded'});
    await p.waitForFunction(()=>window.demoSignIn && document.querySelector('#paper-sync').textContent.includes('Guest') && document.querySelector('[name=search]').value==='NVDA');
    if(p===desk){
      await order(p,1);
      await p.waitForFunction(()=>document.querySelector('#paper-status').textContent.includes('bought'));
    }
    assert.ok(await p.evaluate(([a,b])=>window.demoSignIn(a,b),[email,password]));
    await p.waitForFunction(()=>document.querySelector('#paper-sync').textContent.includes('Private'));
    assert.equal(await p.locator('#paper-account [aria-label="Sell all NVDA"]').count(),Number(p===phone));
    if (p===desk) {
      await order(p,2);
      await p.waitForFunction(()=>document.querySelector('#paper-status').textContent.includes('bought 2'));
    }
    await render(p,name+'-shares');
    console.log('PASS '+name+' private portfolio from real dated scanner, guest isolated');
  }
  await phone.locator('[aria-label="Sell all NVDA"]').click();
  await phone.waitForFunction(()=>document.querySelector('#paper-status').textContent.includes('Sold 2'));
  await order(desk,1);
  await desk.waitForFunction(()=>document.querySelector('#paper-sync').textContent.includes('not confirmed'));
  await desk.getByText('Reload saved account',{exact:true}).click();
  await desk.waitForFunction(()=>document.querySelector('#paper-account').innerText.includes('Closed trades') && document.querySelector('#paper-account').innerText.includes('NVDA'));
  assert.equal(await desk.locator('#paper-account [aria-label="Sell all NVDA"]').count(),0);
  await desk.evaluate(()=>window.demoSignOut());
  await desk.waitForFunction(()=>document.querySelector('#paper-sync').textContent.includes('Guest'));
  assert.equal(await desk.locator('#paper-account [aria-label="Sell all NVDA"]').count(),1);
  console.log('PASS phone sale, stale desktop write blocked, reload, sign-out returned to original guest holding');
  assert.deepEqual(errors,[]);
})().catch(async e=>{
  console.error(e,errors.slice(0,5));
  for(const [i,b] of browsers.entries()) {const p=b.contexts()[0]?.pages()[0];if(p){console.error(i,p.url(),await p.locator('#paper-status,#paper-sync,#nt-room-note,#nt-result').allTextContents()); await p.screenshot({path:folder+'/debug-'+i+'.png'}).catch(()=>{});}}
  process.exitCode=1;
}).finally(async()=>{for(const b of browsers) await b.close();});
