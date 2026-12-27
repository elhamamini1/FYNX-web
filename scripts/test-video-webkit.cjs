// Plays our own videos in WebKit, the engine behind iPhone Safari. Run on macOS: other builds lack Apple's decoders.
'use strict';
const {webkit,devices} = require('playwright');
const ORIGIN = process.env.FYNX_VIDEO_ORIGIN || 'https://fynxnews.com';
const setups = [
  ['tour as on the front page', {src:'/assets/media/fynx-terminal-tour-720.mp4',muted:true}],
  ['lesson, plain', {src:'/assets/media/course/02.mp4'}],
  ['lesson, no preload', {src:'/assets/media/course/02.mp4',preload:'none'}],
  ['lesson, no preload and captions', {src:'/assets/media/course/02.mp4',preload:'none',track:'/assets/media/course/02.vtt'}],
  ['lesson, muted', {src:'/assets/media/course/02.mp4',muted:true}],
  ['twelve-minute tour', {src:'/assets/media/course/36.mp4'}],
  ['tool card, 1080p', {src:'/assets/media/tools/mcvar.mp4'}]
];
// Every lesson: one nobody has opened yet is not in the CDN's cache, and that first answer must work too.
for (let i=1;i<36;i++) { const file='/assets/media/course/'+String(i).padStart(2,'0'); setups.push(['lesson '+i,{src:file+'.mp4',preload:'none',track:file+'.vtt'}]); }
(async()=>{
  const browser = await webkit.launch();
  const context = await browser.newContext({...devices['iPhone 14']});
  const page = await context.newPage(), failures = [];
  page.on('response',r=>{if(/\.(mp4|vtt)/.test(r.url()))console.log('    ',r.status(),r.request().headers().range||'no range',r.headers()['content-range']||'',r.headers()['content-length']||'','cache='+(r.headers()['cf-cache-status']||''),r.headers()['content-type']||'',r.url().slice(-30));});
  page.on('requestfailed',r=>{if(/\.(mp4|vtt)/.test(r.url()))console.log('     failed',r.url().slice(-30),r.failure()?.errorText);});
  await page.goto(ORIGIN + '/about',{waitUntil:'load'});
  for (const [name,o] of setups) {
    const result = await page.evaluate(o=>new Promise(done=>{
      const v=document.createElement('video');v.controls=true;v.playsInline=true;v.muted=!!o.muted;if(o.preload)v.preload=o.preload;
      document.body.prepend(v);
      const end=how=>{done({how,time:v.currentTime,size:v.videoWidth+'x'+v.videoHeight,ready:v.readyState,net:v.networkState,code:v.error?.code,message:v.error?.message});v.remove();};
      v.addEventListener('error',()=>end('error'));
      v.addEventListener('timeupdate',()=>{if(v.currentTime>.5)end('played');});
      if(o.track){const t=document.createElement('track');t.kind='captions';t.srclang='en';t.src=o.track;v.append(t);}
      v.src=o.src;
      const b=document.createElement('button');b.id='go';b.textContent='go';b.style.cssText='position:fixed;top:0;left:0;z-index:2147483647;width:90px;height:60px';b.onclick=()=>{b.remove();v.play().catch(e=>console.log(e.message));};document.body.append(b);
      setTimeout(()=>end('timeout'),20000);
      setTimeout(()=>b.click(),300);
    }),o).catch(e=>({how:'threw',message:e.message}));
    console.log((result.how==='played'?'ok   ':'FAIL ')+name,JSON.stringify(result));
    if(result.how!=='played')failures.push(name);
  }
  await browser.close();
  if(failures.length){console.error('Did not play in WebKit: '+failures.join('; '));process.exitCode=1;}
})();
