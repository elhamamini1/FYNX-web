'use strict';
// Run against the release directory. Pass a different artifact root as argv[2].
// Only loopback requests are allowed. A fresh browser context never signs in.
const {chromium,webkit,firefox}=require('playwright-core');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {createServer}=require('./serve-static-preview.cjs');
const {PATHS}=require('../assets/js/desk/learn-paths-data.js');
const root=path.resolve(process.argv[2]||'dist');
const folder=path.resolve('output/playwright/learning');
const courses=PATHS.slice(12);
async function check(engine,base) {
  const browser=await ({chromium,webkit,firefox})[engine].launch({executablePath:process.env['FYNX_'+engine.toUpperCase()+'_PATH']});
  const p=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce',serviceWorkers:'block'});
  p.setDefaultTimeout(7500);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  const fit=async(width,height)=>{
    await p.setViewportSize({width,height});
    await p.evaluate(()=>document.fonts.ready);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),engine+' layout at '+width);
  };
  const view=p.locator('#path-view');
  try {
    const response=await p.goto(base+'/learn/paths',{waitUntil:'domcontentloaded'});
    assert.equal(response.status(),200);
    await p.locator('#course-level').waitFor();
    for(const level of ['Beginner','Intermediate','Advanced','Professional','']) {
      await p.selectOption('#course-level',level);
      const visible=await p.locator('#path-list article:visible h3').allTextContents();
      assert.deepEqual(visible,PATHS.filter(x=>!level||x.level===level).map(x=>x.title));
    }
    for(const c of courses) {
      await p.goto(base+'/learn/paths#'+c.id);
      await view.getByRole('heading',{name:c.title,exact:true}).waitFor();
      assert.equal(await view.locator('[data-step]').count(),c.steps.length);
      assert.equal(await view.locator('fieldset').count(),4);
      for(const [i,x] of c.steps.entries()){
        const a=view.locator('.dk-steps > li').nth(i).locator('details a');
        assert.equal(await a.getAttribute('href'),x.url);
      }
    }
    console.log(engine,'verified',courses.length,'workshops and four filter levels');
    await view.getByText('All courses',{exact:true}).click();
    await p.selectOption('#course-level','Beginner');
    await p.getByRole('button',{name:'Start Financial literacy',exact:true}).click();
    const bookmark=view.locator('[data-bookmark=cash]');
    await bookmark.click();
    assert.equal(await bookmark.getAttribute('aria-pressed'),'true');
    await view.locator('[data-step=cash]').click();
    await p.reload({waitUntil:'domcontentloaded'});
    await bookmark.waitFor();
    assert.equal(await bookmark.getAttribute('aria-pressed'),'true');
    assert.equal(await view.locator('[data-step=cash]').getAttribute('aria-pressed'),'true');
    await p.getByText('Saved lessons (1)',{exact:true}).click();
    await p.locator('a[href="#literacy/cash"]').click();
    await p.waitForFunction(()=>document.activeElement?.textContent.includes('Reconcile the month'));
    const resume=p.locator('a[href="#literacy/reserve"]');
    await resume.click();
    await p.waitForFunction(()=>document.activeElement?.textContent.includes('Plan for an interruption'));
    const cards=view.locator('[data-flashcards]');
    await cards.locator('summary').click();
    await cards.getByText('Reveal answer').click();
    assert.match(await cards.innerText(),/450/);
    await cards.getByText('Next card').click();
    assert.match(await cards.innerText(),/Card 2 of 4/i);
    assert.equal(await cards.locator('button').first().getAttribute('aria-expanded'),'false');
    for(const [width,height] of [[1440,1000],[768,980],[390,844],[320,750]]) {
      await fit(width,height);
      const focus=width===1440?cards:view;
      await focus.evaluate(el=>window.scrollBy({top:el.getBoundingClientRect().top-16,behavior:'instant'}));
      if(engine==='chromium' && [1440,390].includes(width)) {
        await p.screenshot({path:path.join(folder,width===1440?'desktop.png':'mobile.png')});
      }
    }
    const quiz=view.locator('.dk-quiz');
    const submit=quiz.locator('button[type=submit]');
    await submit.click();
    assert.match(await quiz.innerText(),/Answer question 1 first/);
    for(const [i,a] of [1,2,0,1].entries()) await quiz.locator('[name=q'+i+'][value="'+a+'"]').check();
    await submit.click();
    assert.match(await quiz.innerText(),/0 of 4 right/);
    assert.equal(await view.locator('.dk-certificate').count(),0);
    for(const [i,a] of [0,1,2,0].entries()) await quiz.locator('[name=q'+i+'][value="'+a+'"]').check();
    await submit.click();
    assert.match(await quiz.innerText(),/4 of 4 right/);
    assert.match(await view.locator('[data-cert]').innerText(),/Mark every step/);
    for(const id of ['reserve','borrowing','balance']) await view.locator('[data-step='+id+']').click();
    assert.match(await view.locator('.dk-certificate').innerText(),/Not a professional/);
    await view.locator('[data-cert] input').fill('Practice Reader');
    assert.equal(await p.evaluate(()=>localStorage.getItem('fynx.desk.paths.v1').includes('Practice Reader')),false);
    await bookmark.click();
    assert.equal(await bookmark.getAttribute('aria-pressed'),'false');
    await p.reload({waitUntil:'domcontentloaded'});
    await view.locator('.dk-certificate').waitFor();
    assert.equal(await view.locator('[data-cert] input').inputValue(),'');
    assert.equal(await bookmark.getAttribute('aria-pressed'),'false');
    assert.deepEqual(errors,[]);
    console.log('PASS',engine,browser.version(),'bookmark, reload, resume, flashcards, incomplete and failed quizzes, passing, certificate and four widths');
  } catch(error) {
    console.error(engine,p.url(),errors);
    await p.screenshot({path:path.join(folder,'debug-'+engine+'.png')}).catch(()=>{});
    throw error;
  } finally { await browser.close(); }
}
(async()=>{
  fs.mkdirSync(folder,{recursive:true});
  const server=createServer({root,compress:true});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {
    const base='http://127.0.0.1:'+server.address().port;
    const exercises=new Set(courses.flatMap(c=>c.steps.map(x=>x.url)));
    for(const url of exercises) {
      assert.equal(new URL(url,base).origin,base);
      const response=await fetch(base+url,{redirect:'manual'});
      assert.equal(response.status,200,url);
      assert.match(await response.text(),/<h1[ >]/i,url);
    }
    console.log('PASS',exercises.size,'distinct exercise pages');
    for(const engine of (process.env.BROWSERS||'chromium').split(',')) await check(engine,base);
  } finally {server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
