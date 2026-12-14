'use strict';
const fs=require('node:fs'),a=require('node:assert/strict'),{chromium}=require('playwright-core'),path=require('node:path');
const origin='https://fixture.invalid',read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const episode = (id, title, day) => ({
 id: String(id), title, audio: 'https://unused.invalid/'+id, duration: 33,
 publishedAt: '2026-12-'+String(day).padStart(2,'0')+'T00:00:00Z', description: 'Synthetic summary'
});
const fixture = {items:[
 {show:'Sample Markets',publisher:'Fixture publisher',id:'sample',
  episodes:Array.from({length:11},(_,i)=>({...episode(i,'Market episode '+(i+1),12-i),duration:[900,901,1800,1801,0][i%5]}))},
 {show:'Other Week',publisher:'Économie Actuelle',id:'other',episodes:[{...episode('other','Café & mercados',1), duration:900, description:'السُّوق'}]}
]};
const bootstrap = `<script>
 const directory=${JSON.stringify(fixture)};
 window.retryLoads=0;
 window.FynxTV={
  cached:()=>null, isSaved:()=>false,
  load:()=>++retryLoads===1 ? Promise.resolve(null) : new Promise((resolve,reject)=>{
   window.finishAudio=mode=>mode==='throw' ? reject(Error('fixture network')) : resolve(directory);
  })
 };
</script>`;
const shell=read('audio.html').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,s=>s.includes('/assets/js/audio.js')?s:'')
 .replace('</head>',bootstrap+'</head>');
(async()=>{const b=await chromium.launch({...(process.env.FYNX_CHROMIUM_PATH?{executablePath:process.env.FYNX_CHROMIUM_PATH}:{channel:'chrome'}),args:['--no-sandbox']});
try{for(const [width,mode] of [[1365,'success'],[390,'throws-retry'],[320,'focus-moved']]){
 const c=await b.newContext({viewport:{width,height:820},isMobile:width<500,hasTouch:width<500,serviceWorkers:'block'});
 try{
 await c.routeWebSocket('**/*',e=>e.close());
 await c.route('**/*',r=>{
  const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();
  if(u.pathname==='/audio')return r.fulfill({body:shell,contentType:'text/html'});
  if(u.pathname==='/assets/css/audio.css')return r.fulfill({body:read('assets/css/audio.css'),contentType:'text/css'});
  if(u.pathname==='/assets/js/audio.js')return r.fulfill({body:read('assets/js/audio.js'),contentType:'text/javascript'});
  return r.abort();
 });
 const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(5000);
 await p.goto(origin+'/audio');
 const retry=p.getByRole('button',{name:'Retry',exact:true}), search=p.getByRole('searchbox',{name:'Search episodes and publishers'}), show=p.getByRole('combobox',{name:'Filter by podcast'});
 await retry.waitFor();await retry.focus();await p.keyboard.press('Enter');
  a.equal(await retry.isVisible(),true);a.equal(await retry.getAttribute('aria-disabled'),'true');
  a.equal(await retry.evaluate(e=>e===document.activeElement),true);
  await p.keyboard.press('Enter');a.equal(await p.evaluate(()=>retryLoads),2);
  if(mode==='throws-retry'){
   await p.evaluate(()=>window.finishAudio('throw'));await p.getByText(/Podcasts are unavailable/).waitFor();
   a.equal(await retry.getAttribute('aria-disabled'),null);
   a.equal(await retry.evaluate(e=>e===document.activeElement),true);
   await p.keyboard.press('Enter');a.equal(await p.evaluate(()=>retryLoads),3);
  }
  const video=p.getByRole('link',{name:'Watch video ↗',exact:true});
  if(mode==='focus-moved')await video.focus();
  await p.evaluate(()=>window.finishAudio('success'));
  await retry.waitFor({state:'hidden'});a.equal(await search.isEnabled(),true);
  if(mode==='focus-moved')a.equal(await video.evaluate(e=>e===document.activeElement),true);
  else a.equal(await search.evaluate(e=>e===document.activeElement),true);
  await show.selectOption({label:'Other Week'});a.match(await p.getByRole('status').innerText(),/1 of 1 episodes/);
  await search.fill('CAFE');a.equal(await p.getByRole('heading',{name:'Café & mercados'}).count(),1);
  await search.fill('economie actuelle');a.equal(await p.getByRole('heading',{name:'Café & mercados'}).count(),1);
  await search.fill('السُّوق');a.equal(await p.getByRole('heading',{name:'Café & mercados'}).count(),1);
  await search.fill('السوق');a.match(await p.getByRole('status').innerText(),/No matches/);
  await show.selectOption({label:'Sample Markets'});
  await search.fill('cafe');a.match(await p.getByRole('status').innerText(),/No matches/);
  await show.selectOption({label:'Other Week'});a.equal(await p.getByRole('heading',{name:'Café & mercados'}).count(),1);
  await search.fill('does not match');a.match(await p.getByRole('status').innerText(),/No matches/);
  await search.fill('');await show.selectOption({label:'All shows'});
  await p.getByRole('button',{name:'Load more episodes'}).press('Enter');a.match(await p.getByRole('status').innerText(),/12 of 12 episodes/);
  a.equal(await p.evaluate(()=>document.querySelectorAll('[data-episodes] article').length),12);
  const length=p.getByRole('combobox',{name:'Filter by episode length'});
  const episodes=p.locator('[data-episodes] article');
  const titles=()=>episodes.locator('h2').allTextContents();
  await length.selectOption('short');
  a.deepEqual(await titles(),['Market episode 1','Market episode 6','Market episode 11','Café & mercados']);
  a.equal(await p.getByRole('button',{name:'Load more episodes'}).isVisible(),false);
  await length.selectOption('medium');
  a.deepEqual(await titles(),['Market episode 2','Market episode 3','Market episode 7','Market episode 8']);
  await length.selectOption('long');
  a.deepEqual(await titles(),['Market episode 4','Market episode 9']);
  await show.selectOption('other'); await search.fill('CAFE');
  a.match(await p.getByRole('status').innerText(),/No matches/);
  await length.selectOption('short'); a.deepEqual(await titles(),['Café & mercados']);
  await show.selectOption('sample'); await search.fill('episode 5');
  a.match(await p.getByRole('status').innerText(),/No matches/);
  await length.selectOption(''); a.deepEqual(await titles(),['Market episode 5']);
  a.equal(await length.evaluate(e=>e.getBoundingClientRect().right<=innerWidth+1),true);
  a.equal(await p.evaluate(()=>retryLoads),mode==='throws-retry'?3:2);

 a.deepEqual(errors,[]);
 console.log(width,mode,'passed');
 }finally{await c.close();}
}}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
