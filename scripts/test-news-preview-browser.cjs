'use strict';
// No HTTP listener or external network. Both layouts run the same fake public
// CNBC-shaped feed through the real membership and reader scripts.
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const base=process.env.NEWS_BASE||path.resolve(__dirname,'..');
const baseline=!!process.env.NEWS_BASE;
const output=process.env.NEWS_PROOF||path.resolve(__dirname,'../output/playwright/news');
fs.mkdirSync(output,{recursive:true});
const {createBrief}=require('../backend/news-reader.cjs');
const {preview}=require('../backend/news-preview.cjs');
const now=Date.parse('2026-12-27T07:00:00Z');
const record=createBrief({title:'Auto supplier reports quarterly production gains',source:'CNBC',link:'https://www.cnbc.com/fixture/auto-report.html',
 pubDate:new Date(now-3600000).toISOString(),edition:'us',category:'all',
 description:'The supplier increased quarterly output by 5 percent as demand recovered. It shipped 8,000 vehicles in the previous quarter. Management plans to update analysts on Friday.'},{now});
const item=baseline?record:preview(record);
const origin='https://reader.example.org';
const id=record.id;
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.FYNX_CHROMIUM_PATH||'/usr/bin/chromium'});
 try{
 for(const width of [320,390,1440]){
   const context=await browser.newContext({viewport:{width,height:width===320?568:900},timezoneId:'America/Boise'});
   const errors=[];
   await context.route('**/*',route=>{
     const url=new URL(route.request().url());
     if(url.origin!==origin)return route.fulfill({status:200,body:''});
     const file=url.pathname==='/news/article'?'news/article.html':url.pathname.slice(1);
     if(file==='assets/data/reader-discovery.json')return route.fulfill({json:{stories:[],quotes:[]}});
     if(file.endsWith('.js')&&!/\/(?:news-reader|membership|content-relevance)\.js$/.test(file))return route.fulfill({contentType:'application/javascript',body:''});
     if(fs.existsSync(path.join(base,file)))return route.fulfill({path:path.join(base,file)});
     return route.fulfill({status:404,body:''});
   });
   await context.addInitScript(({now,item,record})=>{
     Date.now=()=>now;
     let article=item;
     window.offline=()=>{article=null;};
     window.FYNXNewsReaderData={
       getCachedArticle:()=>null,loadArticle:async()=>{if(!article)throw Error('Offline');return article;},
       resolveArticle:async()=>({...item,coverageLevel:'headline-only',summary:item.title,keyPoints:[],memberDetails:null})};
     window.FYNXPlan={ready:async()=>({signedIn:false}),onChange:fn=>window.change=fn,
       server:async()=>({links:[],article:record})};
   },{now,item,record});
   const page=await context.newPage();
   page.on('pageerror',e=>errors.push(e.message));
   const pathName=origin+'/news/article?id='+id;
   await page.goto(pathName+'&edition=us&category=all');
   await page.locator(baseline?'.member-offers':'[data-reader-preview]').waitFor({timeout:6000});
   const source=page.locator('[data-reader-original]');
   const proof=await page.evaluate(()=>({width:document.documentElement.scrollWidth,source:!!document.querySelector('[data-reader-original]'),brief:document.body.innerText.includes('5 percent'),private:document.body.innerText.includes('Friday'),planSelector:!!document.querySelector('.member-offers')}));
   console.log(width,proof);
   await page.screenshot({path:path.join(output,'reader-'+(baseline?'before-':'after-')+width+'.png'),fullPage:true});
   if(!baseline){
     assert.equal(proof.width,width);assert.ok(proof.source&&proof.brief&&!proof.private&&!proof.planSelector);
     assert.equal(await source.getAttribute('href'),record.sourceUrl);
     await source.focus();await source.scrollIntoViewIfNeeded();
     const click=page.waitForEvent('popup',{timeout:5000});await page.keyboard.press('Enter');
     const popup=await click;await popup.waitForLoadState();assert.equal(popup.url(),record.sourceUrl);await popup.close();
     await page.evaluate(()=>window.change({uid:'fixture',signedIn:true,verified:true,tier:'starter',access:{reading:true}}));
     await page.locator('[data-reader-loaded]').filter({hasText:'Friday'}).waitFor({timeout:3000});
     await page.evaluate(()=>window.change({signedIn:false}));
     assert.ok(!await page.evaluate(()=>document.body.textContent.includes('Friday')));
     await page.goto(pathName);
     await page.locator('[data-reader-preview]').filter({hasText:'Only the headline'}).waitFor({timeout:3000});
     assert.equal(await page.locator('[data-member-brief] a[href^="/pro"]').count(),0);
     assert.equal(await source.getAttribute('href'),record.sourceUrl);
     await page.evaluate(()=>{window.offline();});
   }
   assert.deepEqual(errors,[]);await context.close();
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
