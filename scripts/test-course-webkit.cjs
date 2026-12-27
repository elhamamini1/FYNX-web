// Opens the Terminal course as an iPhone does and plays a lesson. The page comes from this checkout; videos come from the public site.
'use strict';
const fs=require('fs'),path=require('path');const {webkit,devices}=require('playwright');
const root=path.resolve(__dirname,'..'),ORIGIN='https://fynxnews.com';
const TYPES={'.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.html':'text/html','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.ttf':'font/ttf'};
const line=fs.readFileSync(path.join(__dirname,'prodesk-browser.cjs'),'utf8').split('\n').find(l=>l.startsWith('const html = '));
const html=eval('(()=>{'+line.replace(/;\s*$/,'')+';return html;})()');
(async()=>{
  const browser=await webkit.launch(),failures=[];
  for(const [device,name] of [['iPhone 14','iPhone'],['Desktop Safari','Mac']]){
    const context=await browser.newContext({...devices[device]}),page=await context.newPage();
    page.on('pageerror',e=>console.log('     page error',e.message.slice(0,160)));
    page.on('response',r=>{if(/course\/.*\.(mp4|vtt|webp)/.test(r.url()))console.log('    ',r.status(),r.request().headers().range||'',r.url().slice(-12));});
    page.on('requestfailed',r=>{if(/course\//.test(r.url()))console.log('     failed',r.url().slice(-12),r.failure()?.errorText);});
    await page.route('**/*',async route=>{const u=new URL(route.request().url());
      if(u.pathname.startsWith('/assets/media/'))return route.continue();
      if(u.origin!==ORIGIN)return route.abort();
      if(/^\/terminal(\.html)?$/.test(u.pathname))return route.fulfill({contentType:'text/html',body:html().replace('</head>','<style>.ftg-wait{display:none}</style></head>')});
      const f=path.join(root,decodeURIComponent(u.pathname));
      if(f.startsWith(root)&&fs.existsSync(f)&&fs.statSync(f).isFile()){let b=fs.readFileSync(f);if(f.endsWith('terminal/app.js'))b=b.toString().replace('CORE.PG = PG;','CORE.PG = PG; window.__T = CORE;');return route.fulfill({contentType:TYPES[path.extname(f)]||'application/octet-stream',body:b});}
      return route.fulfill({status:404,contentType:'application/json',body:'{}'});});
    await page.goto(ORIGIN+'/terminal.html',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__T?.ProDesk?.functions,null,{timeout:60000});
    await page.waitForFunction(()=>!document.getElementById('fx-setup'),null,{timeout:20000}).catch(()=>{});
    await page.waitForTimeout(6000);
    await page.evaluate(()=>{for(const b of document.querySelectorAll('button'))if(/Reject optional cookies/.test(b.textContent)){b.click();break;}});
    const look=()=>page.evaluate(()=>{const v=document.querySelector('.crs-film video'),f=document.querySelector('.crs-fail');return {phone:[...document.documentElement.classList,...document.body.classList].join(' '),src:v?.currentSrc.slice(-30),time:v?.currentTime,ready:v?.readyState,net:v?.networkState,code:v?.error?.code,message:v?.error?.message,note:f&&!f.hidden?f.textContent:''};});
    for(const [step,act] of [['open the course',()=>page.evaluate(()=>__T.run('COURSE 1'))],['press play',()=>page.evaluate(()=>document.querySelector('.crs-film video').play().catch(e=>console.log(e.message)))],['next lesson',()=>page.evaluate(()=>document.querySelector('.crs-next').click())],['next lesson again',()=>page.evaluate(()=>document.querySelector('.crs-next').click())]]){
      await act();await page.waitForTimeout(7000);const r=await look();const ok=step==='open the course'?!r.note:r.time>.3&&!r.code;console.log((ok?'ok   ':'FAIL ')+name+': '+step,JSON.stringify(r));if(!ok)failures.push(name+': '+step);
    }
    await page.screenshot({path:path.join(process.env.RUNNER_TEMP||'/tmp',name+'.png')});await context.close();
  }
  await browser.close();if(failures.length){console.error(failures.join('; '));process.exitCode=1;}
})().catch(e=>{console.error(e);process.exit(1);});
