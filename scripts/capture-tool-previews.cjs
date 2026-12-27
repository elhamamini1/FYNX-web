'use strict';
// Run on the protected local package with no personal state, remote requests or telemetry.
// Capture the actual tool headings and controls. Never substitute another tool's image.
const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const {JSDOM}=require('jsdom');
const {createServer}=require('./serve-static-preview.cjs');
const root=path.resolve(__dirname,'..'),dist=path.resolve(process.argv[2]||'dist');
const doc=new JSDOM(fs.readFileSync(path.join(root,'calculator.html'))).window.document;
const targets=[...doc.querySelectorAll('#toolsGrid article a')].map(a=>a.getAttribute('href'));
async function main(){
 const server=createServer({root:dist});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
  browser=await chromium.launch(process.env.FYNX_CHROMIUM_PATH?{executablePath:process.env.FYNX_CHROMIUM_PATH}:{channel:'chrome'});
  async function capture(){
   while(targets.length){
    const href=targets.shift().replace(/\/$/, '');
    assert.match(href,/^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/);
    const filename=path.join(root,'assets/img/previews',href.slice(1).replaceAll('/','-')+'.webp');
    if(fs.existsSync(filename))continue;
    const page=await browser.newPage({viewport:{width:1000,height:800},deviceScaleFactor:1,serviceWorkers:'block',reducedMotion:'reduce'});
    try{
     await page.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(base+'/')?r.continue():r.abort());
     await page.addInitScript(()=>{localStorage.setItem('fynx.consent.v1',JSON.stringify({v:1,analytics:false,personalization:false,at:new Date().toISOString()}))});
     const res=await page.goto(base+href,{waitUntil:'domcontentloaded'});
     assert.equal(res.status(),200,href);
     await page.waitForTimeout(450);
     const h=page.locator('h1:visible,main h2:visible').first();
     const box=await h.boundingBox({timeout:5000});
     assert.ok(box,href);
     const title=await h.innerText();
     assert.doesNotMatch(title,/sign in|access required|page not found/i);
     const cdp=await page.context().newCDPSession(page);
     const {data}=await cdp.send('Page.captureScreenshot',{format:'webp',quality:84,captureBeyondViewport:true,clip:{x:0,y:Math.max(0,Math.floor(box.y)-55),width:1000,height:500,scale:.8}});
     const buffer=Buffer.from(data,'base64');
     assert.ok(buffer.length>1024);
     fs.writeFileSync(filename,buffer,{flag:'wx'});
     console.log(href,title,buffer.length);
    }finally{await page.close()}
   }
  }
  await Promise.all([capture(),capture()]);
 }finally{await browser?.close();server.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
