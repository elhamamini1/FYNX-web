'use strict';
// The course in a browser: no skipping, complete only after watching, sealed certificate, files, profile page, account menu.
const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs'),path=require('node:path'),{open}=require('./prodesk-browser.cjs');
const out=process.env.SHOTS||'';const shot=async(p,n)=>{if(out)await p.screenshot({path:path.join(out,n+'.png')});};
const done=(n,extra={})=>{const d={};for(let i=1;i<=n;i++)d[i]=1798300000000+i*60000;return JSON.stringify({v:2,uid:'',done:d,far:{},last:1,cert:null,...extra});};
// Browsers only seek a video that is served in byte ranges, as the live site does.
const ranges=async route=>{const f=path.join(__dirname,'..',new URL(route.request().url()).pathname),size=fs.statSync(f).size,m=/bytes=(\d+)-(\d*)/.exec(route.request().headers().range||'bytes=0-'),a=Number(m[1]),b=Math.min(m[2]?Number(m[2]):size-1,size-1),h=fs.openSync(f),buf=Buffer.alloc(b-a+1);fs.readSync(h,buf,0,buf.length,a);fs.closeSync(h);return route.fulfill({status:206,headers:{'content-type':'video/mp4','accept-ranges':'bytes','content-range':`bytes ${a}-${b}/${size}`},body:buf});};
const start=async(o,state)=>{const r=await open({...o,before:`localStorage.setItem('fx-term-course',${JSON.stringify(state)});window.FynxTerminalUser='Jordan Rivera';`});await r.page.route('**/assets/media/course/*.mp4',ranges);await r.page.waitForTimeout(3500);await r.page.evaluate(()=>{document.querySelectorAll('.ftg-wait').forEach(n=>n.remove());});await r.page.locator('button:has-text("Reject optional")').first().click({timeout:4000}).catch(()=>{});return r;};
const st=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('fx-term-course')));
for(const [name,o] of [['desktop',{width:1440,height:900}],['phone',{width:390,height:844,touch:true}]]){
 test(name+': a lesson cannot be skipped, and completes only after it has played',async()=>{const {page,browser,errors}=await start(o,done(0));try{
  await page.evaluate(()=>__T.run('COURSE 2'));await page.waitForTimeout(800);
  const text=()=>page.textContent('.crs-done');assert.equal(await text(),'Watch to complete');await shot(page,name+'-1-start');
  await page.$eval('.crs-done',n=>n.click());assert.deepEqual((await st(page)).done,{});assert.match(await page.textContent('.crs-say'),/Watch the whole video/);
  await page.evaluate(async()=>{const v=document.querySelector('.crs-film video');v.muted=true;await v.play();});await page.waitForTimeout(3500);
  await page.evaluate(()=>{document.querySelector('.crs-film video').currentTime=80;});await page.waitForTimeout(1200);
  assert.ok(await page.evaluate(()=>document.querySelector('.crs-film video').currentTime)<12,'a jump ahead returns');assert.match(await page.textContent('.crs-say'),/Watch this part first/);
  assert.equal(await page.evaluate(()=>{const v=document.querySelector('.crs-film video');v.playbackRate=4;return new Promise(r=>setTimeout(()=>r(v.playbackRate),200));}),1.5);
  await page.click('.crs-next');await page.waitForTimeout(500);assert.deepEqual((await st(page)).done,{},'Next does not complete an unwatched lesson');
  assert.deepEqual(errors,[]);}finally{await browser.close();}});
 test(name+': the last seconds of a watched lesson open the Complete button',async()=>{const {page,browser,errors}=await start(o,done(0,{far:{2:97}}));try{
  await page.evaluate(()=>__T.run('COURSE 2'));await page.waitForTimeout(500);assert.match(await page.textContent('.crs-done'),/9\d% watched/);
  await page.evaluate(()=>{const v=document.querySelector('.crs-film video');v.muted=true;return v.play();});await page.waitForFunction(()=>document.querySelector('.crs-done').textContent==='Complete lesson',null,{timeout:20000});await shot(page,name+'-2-ready');
  await page.click('.crs-done');assert.ok((await st(page)).done[2]);assert.equal(await page.textContent('.crs-done'),'Completed');assert.match(await page.textContent('.crs-cert'),/35 lessons to go/);
  await page.click('.crs-cert');await page.waitForTimeout(400);assert.match(await page.textContent('.crs-award'),/sealed/);await shot(page,name+'-3-sealed');assert.match(page.url(),/#course\/certificate/);
  assert.deepEqual(errors,[]);}finally{await browser.close();}});
 test(name+': the certificate opens after every lesson and can be saved',async()=>{const {page,browser,errors}=await start(o,done(36));try{
  await page.evaluate(()=>__T.run('COURSE'));await page.waitForTimeout(500);assert.match(await page.textContent('.crs-cert'),/Ready to open/);await page.$eval('.crs-cert',n=>n.scrollIntoView({block:'center'}));await shot(page,name+'-4-open-button');
  await page.click('.crs-cert');await page.waitForTimeout(300);await shot(page,name+'-5-name');assert.equal(await page.inputValue('#crs-name'),'Jordan Rivera');
  await page.fill('#crs-name','Jordan <b>Rivera');await page.click('.crs-name-f [type=submit]');await page.waitForFunction(()=>document.querySelector('.crs-paper img')?.naturalWidth>0,null,{timeout:15000});await page.waitForTimeout(450);await shot(page,name+'-6-reveal');await page.waitForTimeout(2200);
  const c=(await st(page)).cert;assert.match(c.id,/^FYNX-TC-[0-9A-F]{8}$/);assert.equal(c.name,'Jordan <b>Rivera');
  for(const [label,magic,ext] of [['Save picture','89504e47','png'],['Save PDF','25504446','pdf']]){const [d]=await Promise.all([page.waitForEvent('download'),page.click(`.crs-award button:has-text("${label}")`)]);assert.ok(d.suggestedFilename().endsWith('.'+ext));const f=path.join(out||require('node:os').tmpdir(),name+'-file.'+ext);await d.saveAs(f);assert.equal(fs.readFileSync(f).subarray(0,4).toString('hex'),magic);}
  await page.click('.crs-award button:has-text("Fix the name")');await page.fill('#crs-name','Jordan Rivera');await page.click('.crs-name-f [type=submit]');await page.waitForTimeout(800);const again=(await st(page)).cert;assert.equal(again.id,c.id);assert.equal(again.at,c.at);assert.equal(again.name,'Jordan Rivera');await shot(page,name+'-7-certificate');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no sideways scroll');assert.deepEqual(errors,[]);}finally{await browser.close();}});
 test(name+': the profile page draws the member card, and Exit goes to FYNX',async()=>{const {page,browser,errors}=await start(o,done(12));try{
  await page.evaluate(()=>__T.run('PROFILE'));await page.waitForTimeout(1200);assert.equal(await page.inputValue('#prf-first'),'Jordan');assert.equal(await page.inputValue('#prf-last'),'Rivera');
  await page.fill('#prf-username','jordan');await page.fill('#prf-headline','Swing trader, Boise');await page.fill('#prf-bio','I trade two currency pairs and plan every position the evening before. Risk first, always. Learning options this year.');await page.selectOption('#prf-experienceLevel','intermediate');await page.click('.prf-chip:has-text("Forex")');await page.click('.prf-chip:has-text("Stocks")');await page.waitForTimeout(1500);
  await page.evaluate(()=>{const b=document.getElementById('fx-page-body');b.scrollTop=0;});await shot(page,name+'-8-profile');assert.ok(await page.$eval('.prf-card',n=>n.naturalWidth>0));
  await page.click('.prf-end [type=submit]');await page.waitForTimeout(300);assert.match(await page.textContent('.prf-end .prf-msg'),/not connected/);
  assert.equal(await page.getAttribute('#fx-classic','href'),'/');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(name==='desktop'){await page.click('#fx-tb-account');await page.waitForTimeout(200);await shot(page,name+'-9-account');const t=await page.textContent('#fx-tb-account-menu');assert.match(t,/Jordan Rivera/);assert.match(t,/Exit to FYNX/);}
  assert.deepEqual(errors,[]);}finally{await browser.close();}});
}

// The same account on two devices, with the account service replaced by a small stand-in.
const fake=(profile,progress)=>`const rows=new Map(${JSON.stringify([['profile\ndefault',profile],['progress\nterminal-course',progress]])});const subs=[];let rev=1;window.SAVES=[];
const merge=(a,b)=>{const n={...a};for(const k in b)n[k]=b[k]&&typeof b[k]==='object'&&!Array.isArray(b[k])?merge(n[k]||{},b[k]):b[k];return n;};
export const sync={uid:'member-1',ready:true,status:'synced',record:(d,i='default')=>rows.get(d+'\\n'+i)?{revision:rev,data:rows.get(d+'\\n'+i)}:null};
export const connected=Promise.resolve();export const subscribe=f=>{subs.push(f);f(sync);return()=>{};};export const accountData=(d,i='default')=>rows.get(d+'\\n'+i)||null;
export const save=async(d,i,data)=>{SAVES.push([d,i,data]);rows.set(d+'\\n'+i,merge(rows.get(d+'\\n'+i)||{},data));rev++;subs.forEach(f=>f(sync));};`;
test('account: the profile fills in by itself, saves back, and lessons from another device count',async()=>{
 const lessons={};for(let i=1;i<=20;i++)lessons[i]=1798200000000+i;const mine={};for(let i=15;i<=36;i++)mine[i]=1798300000000+i;
 const r=await open({width:1440,height:900,before:`localStorage.setItem('fx-term-course',${JSON.stringify(JSON.stringify({v:2,uid:'',done:mine,far:{},last:3,cert:null}))});`}),{page,browser,errors}=r;
 try{ // The page had already asked for the real service, so load it again with the stand-in.
  await page.route('**/assets/js/account-sync.js*',x=>x.fulfill({contentType:'text/javascript',body:fake({displayName:'Maria Lopez Diaz',username:'mlopez',bio:'Saved on the website.',country:'United States',experienceLevel:'advanced',preferredMarkets:['crypto']},{done:lessons})}));
  await page.route('**/auth/firebase.js*',x=>x.fulfill({contentType:'text/javascript',body:"export const app={};export const auth={currentUser:{uid:'member-1',displayName:'Maria Lopez Diaz',metadata:{creationTime:'Tue, 03 Mar 2026 10:00:00 GMT'}}};"}));
  await page.route('**/firebase-auth.js',x=>x.fulfill({contentType:'text/javascript',body:'export const updateProfile=async(u,p)=>{window.AUTH=p;};export const onAuthStateChanged=()=>{};export const signOut=()=>{};'}));
  await page.reload();await page.waitForFunction(()=>window.__T?.ProDesk?.functions,null,{timeout:30000});await page.waitForTimeout(2500);await page.evaluate(()=>{document.querySelectorAll('.ftg-wait').forEach(n=>n.remove());});await page.keyboard.press('Escape');
  assert.equal(Object.keys((await st(page)).done).length,36,'both devices together');const sent=await page.evaluate(()=>SAVES.find(s=>s[0]==='progress'));assert.equal(Object.keys(sent[2].done).length,36);
  await page.evaluate(()=>__T.run('PROFILE'));await page.waitForTimeout(900);const v=id=>page.inputValue('#prf-'+id);
  assert.deepEqual([await v('first'),await v('last'),await v('username'),await v('bio'),await v('country'),await v('experienceLevel')],['Maria Lopez','Diaz','mlopez','Saved on the website.','United States','advanced']);assert.equal(await page.getAttribute('.prf-chip.on','aria-pressed'),'true');
  await page.fill('#prf-headline','Options trader');await page.fill('#prf-website','nope');await page.click('.prf-end [type=submit]');assert.match(await page.textContent('.prf-end .prf-msg'),/https/);
  await page.fill('#prf-website','https://example.com');await page.click('.prf-end [type=submit]');await page.waitForFunction(()=>/^Saved/.test(document.querySelector('.prf-end .prf-msg').textContent),null,{timeout:8000});
  const [d,i,data]=await page.evaluate(()=>SAVES.find(s=>s[0]==='profile'));assert.equal(d+i,'profiledefault');assert.equal(data.displayName,'Maria Lopez Diaz');assert.equal(data.nativeData.web.headline,'Options trader');
  require('../backend/account-sync-core.cjs').validateData?.('profile',data);await page.waitForTimeout(300);assert.equal(await page.evaluate(()=>window.AUTH?.displayName),'Maria Lopez Diaz');
  await page.evaluate(()=>__T.run('COURSE'));await page.waitForTimeout(500);await page.click('.crs-cert');assert.equal(await page.inputValue('#crs-name'),'Maria Lopez Diaz');await page.click('.crs-name-f [type=submit]');await page.waitForTimeout(1500);
  assert.ok(await page.evaluate(()=>SAVES.some(s=>s[0]==='progress'&&s[2].cert?.name==='Maria Lopez Diaz')),'the certificate is kept in the account');assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
