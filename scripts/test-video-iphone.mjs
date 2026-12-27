// Plays the public site's videos in Mobile Safari on an iPhone simulator (macOS runners only), then plays the course page
// from this checkout, with its videos passed through from the public site.
import {execFileSync,spawn} from 'node:child_process';
import {createServer} from 'node:http';
import fs from 'node:fs';import path from 'node:path';import {createRequire} from 'node:module';
const SITE='https://fynxnews.com',root=path.resolve(import.meta.dirname,'..'),wait=ms=>new Promise(r=>setTimeout(r,ms));
const failures=[];
// iPhones ask for media under this name; the edge must answer it like any other visitor.
for(const agent of ['AppleCoreMedia/1.0.0.23A341 (iPhone; U; CPU OS 26_0 like Mac OS X; en_us)','Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'])
  for(const file of ['course/02.mp4','course/05.mp4','fynx-terminal-tour-720.mp4']){const r=await fetch(SITE+'/assets/media/'+file,{headers:{'user-agent':agent,range:'bytes=0-1'}});const n=(await r.arrayBuffer()).byteLength;console.log(r.status===206&&n===2?'ok  ':'note',r.status,n,r.headers.get('content-type'),r.headers.get('cf-mitigated')||'',file,agent.slice(0,22));}
const list=JSON.parse(execFileSync('xcrun',['simctl','list','devices','available','-j']));
const phone=Object.entries(list.devices).filter(([k])=>k.includes('iOS')).sort(([a],[b])=>a.localeCompare(b,undefined,{numeric:true})).flatMap(([k,v])=>v.filter(d=>/^iPhone/.test(d.name)).map(d=>({...d,os:k.split('.').pop()}))).pop();
console.log('phone',phone.name,phone.os);
execFileSync('open',['-a','Simulator','--args','-CurrentDeviceUDID',phone.udid]);await wait(15000);try{execFileSync('xcrun',['simctl','boot',phone.udid],{stdio:'ignore'});}catch{}execFileSync('xcrun',['simctl','bootstatus',phone.udid,'-b'],{stdio:'ignore'});
const TYPES={'.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.html':'text/html','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.ttf':'font/ttf'};
const line=fs.readFileSync(path.join(root,'scripts/prodesk-browser.cjs'),'utf8').split('\n').find(l=>l.startsWith('const html = '));
const require=createRequire(import.meta.url);void require;
const html=new Function('fs','path','root',line+';return html;')(fs,path,root);
const server=createServer(async(q,s)=>{try{const p=decodeURIComponent(new URL(q.url,'http://x').pathname);
  if(p.startsWith('/assets/media/')){const r=await fetch(SITE+p,{headers:q.headers.range?{range:q.headers.range}:{}});const h={};for(const k of ['content-type','content-length','content-range','accept-ranges','etag','last-modified'])if(r.headers.get(k))h[k]=r.headers.get(k);if(/mp4$/.test(p))console.log('    ',r.status,q.headers.range||'-',(q.headers['user-agent']||'').slice(0,30),p.slice(-13));s.writeHead(r.status,h);if(r.body)for await(const c of r.body)if(!s.destroyed)s.write(c);return s.end();}
  if(/^\/terminal(\.html)?$/.test(p)){s.writeHead(200,{'content-type':'text/html'});return s.end(html().replace('</head>','<style>.ftg-wait{display:none}</style></head>'));}
  const f=path.join(root,p);if(f.startsWith(root)&&fs.existsSync(f)&&fs.statSync(f).isFile()){let b=fs.readFileSync(f);if(f.endsWith('terminal/app.js'))b=b.toString().replace('CORE.PG = PG;','CORE.PG = PG; window.__T = CORE;');s.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return s.end(b);}
  s.writeHead(404,{'content-type':'application/json'});s.end('{}');}catch{s.destroy();}}).listen(4180,'127.0.0.1');
const driver=spawn('safaridriver',['-p','4555'],{stdio:'inherit'});
driver.on('exit',(c,g)=>console.log('safaridriver ended',c,g));
for(let i=0;i<40;i++){try{console.log('driver',await (await fetch('http://localhost:4555/status')).text());break;}catch{await wait(1500);}}
const call=async(method,url,body)=>{const r=await fetch('http://localhost:4555'+url,{method,headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined});const j=await r.json();if(j.value?.error)throw Error(j.value.error+': '+j.value.message);return j.value;};
let base='';
try{
  let made;for(let i=0;!made;i++)try{made=await call('POST','/session',{capabilities:{alwaysMatch:{browserName:'safari',platformName:'iOS','safari:useSimulator':true,'safari:deviceUDID':phone.udid}}});}catch(e){console.log('no session yet:',e.message.slice(0,200));if(i>4)throw e;await wait(10000);}
  console.log('Safari',made.capabilities.browserVersion);base='/session/'+made.sessionId;
  await call('POST',base+'/timeouts',{script:90000,pageLoad:120000});
  const run=(script,...args)=>call('POST',base+'/execute/sync',{script,args});
  const tap=async selector=>{const el=await call('POST',base+'/element',{using:'css selector',value:selector});await call('POST',`${base}/element/${Object.values(el)[0]}/click`,{});};
  const shot=async name=>fs.writeFileSync(path.join(process.env.RUNNER_TEMP||'/tmp',name+'.png'),Buffer.from(await call('GET',base+'/screenshot'),'base64'));
  const look=()=>run(`const v=document.querySelector('#t video,.crs-film video'),f=document.querySelector('.crs-fail');return {time:v.currentTime,ready:v.readyState,net:v.networkState,paused:v.paused,code:v.error&&v.error.code,message:v.error&&v.error.message,play:window.__play||'',note:f&&!f.hidden?f.textContent:''}`);
  const report=(name,r)=>{const ok=r.time>.3&&!r.code;console.log((ok?'ok   ':'FAIL ')+name,JSON.stringify(r));if(!ok)failures.push(name);};
  await call('POST',base+'/url',{url:SITE+'/about'});await wait(3000);
  // A separate button starts the video, so Safari's own controls cannot pause it again.
  for(const file of ['course/02.mp4','course/05.mp4','course/01.mp4','course/03.mp4','course/04.mp4','course/06.mp4','fynx-terminal-tour-720.mp4','terminal/markets-720.mp4','course/36.mp4','course/02.mp4','course/05.mp4']){
    await run(`document.getElementById('t')?.remove();const d=document.createElement('div');d.id='t';d.style.cssText='position:fixed;inset:0;z-index:2147483647;background:#000';const v=document.createElement('video');v.controls=true;v.playsInline=true;v.preload='none';v.style.width='100%';v.src='/assets/media/'+arguments[0];const b=document.createElement('button');b.id='go';b.textContent='Play';b.style.cssText='font-size:40px;padding:30px;display:block';window.__ev=[];window.__play='';const t0=()=>Math.round(performance.now()-window.__t);for(const e of ['loadstart','loadedmetadata','canplay','playing','stalled','suspend','abort','error','waiting'])v.addEventListener(e,()=>__ev.push(e+'@'+t0()));b.onclick=()=>{window.__t=performance.now();window.__play='asked';v.play().then(()=>window.__play='playing',e=>window.__play=e.name+' '+e.message);};d.append(v,b);document.body.append(d);`,file);
    await tap('#go').catch(e=>console.log('tap',e.message.slice(0,100)));await wait(400);if(await run(`if(window.__play)return 0;document.querySelector('#t video').muted=true;document.getElementById('go').click();return 1`))console.log('     tap missed; started without sound');let r;for(let i=0;i<45;i++){await wait(1000);r=await look();if(r.time>.3||r.code)break;}
    r.events=(await run('return __ev')).join(' ');report('live '+file,r);
  }
  await shot('iphone-live');
  await call('POST',base+'/url',{url:'http://127.0.0.1:4180/terminal.html'});
  for(let i=0;i<60&&!await run(`return !!(window.__T&&__T.ProDesk&&__T.ProDesk.functions)`);i++)await wait(1000);
  await wait(12000);
  await run(`for(const b of document.querySelectorAll('button'))if(/Reject optional cookies/.test(b.textContent)){b.click();break;}`);
  await run(`__T.run('COURSE 1')`);await wait(4000);await shot('iphone-course');
  await run(`const v=document.querySelector('.crs-film video');window.__play='';v.play().then(()=>window.__play='playing',e=>window.__play=e.name+' '+e.message);`);await wait(8000);
  const first=await look();if(/NotAllowed/.test(first.play)){await run(`const v=document.querySelector('.crs-film video');v.muted=true;v.play()`);await wait(8000);}
  report('course lesson 1',await look());
  for(const n of [2,3]){await tap('.crs-next').catch(async e=>{console.log('tap',e.message.slice(0,120));await run(`document.querySelector('.crs-next').click()`);});await wait(9000);report('course lesson '+n,await look());await shot('iphone-lesson-'+n);}
}finally{if(base)await call('DELETE',base).catch(()=>{});driver.kill();server.close();server.closeAllConnections?.();}
if(failures.length){console.error('Did not play: '+failures.join(', '));process.exitCode=1;}
