'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright-core');
const {createServer}=require('./serve-static-preview.cjs');
const output=path.resolve('output/playwright/discovery');
fs.mkdirSync(output,{recursive:true});
const server=createServer({root:path.resolve(process.argv[2]||'dist'),compress:true});

async function run(name,base) {
  const browser=await ({chromium,webkit})[name].launch({executablePath:process.env['FYNX_'+name.toUpperCase()+'_PATH']});
  const failures=[],accessibility=[];
  try {
    const p=await browser.newPage({viewport:{width:1440,height:920},serviceWorkers:'block'});
    p.setDefaultTimeout(18000);
    p.on('pageerror',e=>failures.push(e.message));
    p.on('response',r=>{if(r.status()>=400&&r.url().includes('/wiki')) failures.push(r.url());});
    await p.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
    async function fits() {
      await p.evaluate(()=>document.fonts.ready);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),p.url());
    }
    async function go(route) {
      const response=await p.goto(base+route,{waitUntil:'domcontentloaded'});
      assert.equal(response.status(),200,route);
      assert.equal(await p.locator('main h1').count(),1,route);
      await fits();
    }
    async function capture(file,scan=false) {
      await fits();
      if(name!=='chromium') return;
      await p.screenshot({path:path.join(output,file+'.png')});
      if(scan&&process.env.WIKI_AXE) {
        await p.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
        const result=await p.evaluate(async()=>{
          const {violations,passes,incomplete}=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});
          return {passes:passes.length,manual:incomplete.map(x=>x.id),violations:violations.map(v=>[v.id,v.nodes.map(n=>n.target)])};
        });
        accessibility.push({file,...result});
        fs.writeFileSync(path.join(output,'accessibility.json'),JSON.stringify(accessibility,null,2));
      }
    }
    await go('/wiki');
    await p.locator('#daily-term').scrollIntoViewIfNeeded();
    await p.locator('#daily-label').getByText(/Term of the day/).waitFor();
    await p.locator('.daily a.button').click();
    await p.waitForURL('**/wiki/subjects');
    assert.equal(await p.locator('section.field').count(),47);
    await capture('subjects',true);
    await p.fill('#find-field','WACC');
    assert.equal(await p.locator('#corporate-finance:visible').count(),1);
    await p.fill('#find-field','xxx-nomatch');
    assert.equal(await p.locator('section.field:visible').count(),0);
    await p.click('#all-fields');
    const saved=p.locator('[data-save-resource]');
    await saved.click();
    await p.locator('[data-save-resource][aria-pressed=true]').waitFor();
    await p.reload({waitUntil:'domcontentloaded'});
    await p.locator('[data-save-resource][aria-pressed=true]').waitFor();
    await saved.click();
    await p.locator('[data-save-resource][aria-pressed=false]').waitFor();
    await p.goto(base+'/finance-map/wacc?private=omitted',{waitUntil:'domcontentloaded'});
    await p.getByRole('button',{name:'Save term',exact:true}).click();
    await p.locator('[data-wiki-term-controls][aria-pressed=true]').waitFor();
    assert.equal(await p.evaluate(()=>localStorage.getItem('fynx.recent-resources.v1')),null);
    await p.getByRole('link',{name:'Reading list',exact:true}).first().click();
    await p.locator('#reading-list [data-workspace-saved] a[href="/finance-map/wacc"]').waitFor();
    await p.waitForFunction(()=>!!window.FynxConsent?.choose);
    await p.evaluate(()=>window.FynxConsent.choose({personalization:true,analytics:false}));
    await go('/wiki/history?private=omitted');
    await p.waitForFunction(()=>localStorage.getItem('fynx.recent-resources.v1')?.includes('/wiki/history'));
    await go('/wiki#reading-list');
    await p.locator('#reading-list [data-workspace-recent] a[href="/wiki/history"]').waitFor();
    assert.equal(await p.evaluate(()=>localStorage.getItem('fynx.recent-resources.v1')),'["/wiki/history"]');
    await capture('reading-list',true);
    await p.waitForFunction(()=>!!window.FynxConsent?.choose);
    await p.evaluate(()=>window.FynxConsent.choose({personalization:false,analytics:false}));
    await p.locator('#reading-list [data-workspace-recent] a').waitFor({state:'detached'});
    assert.equal(await p.evaluate(()=>localStorage.getItem('fynx.recent-resources.v1')),null);
    await p.locator('#reading-list [data-workspace-saved] a[href="/finance-map/wacc"]').click();
    await p.locator('[data-wiki-term-controls][aria-pressed=true]').click();
    await p.locator('[data-wiki-term-controls][aria-pressed=false]').waitFor();
    await go('/wiki/search?q=What+is+WACC%3F');
    await p.locator('#wiki-answer a[href="/finance-map/wacc"]').waitFor();
    assert.equal(await p.locator('#results .item').first().getAttribute('href'),'/finance-map/wacc');
    await capture('assistant',true);
    await p.selectOption('#kind','tool');
    await p.locator('#results a[href^="/corporate-finance/cost-of-capital"]').first().waitFor();
    assert(await p.locator('#wiki-answer').isHidden());
    await go('/wiki/search?q=Compare+cost+of+equity+and+cost+of+debt');
    await p.locator('#wiki-answer a[href="/finance-map/cost-of-equity"]').waitFor();
    await p.locator('#wiki-answer a[href="/finance-map/cost-of-debt"]').waitFor();
    for (const concept of ['equity','debt']) {
      assert.equal(await p.locator('#results a[href="/finance-map/cost-of-'+concept+'"]').count(),1);
    }
    await go('/wiki/growth-2025');
    assert.equal(await p.locator('ol li').count(),198);
    await capture('study',true);
    await go('/wiki/history');
    await p.selectOption('#era','Currencies');
    assert.equal(await p.locator('[data-era]:visible').count(),3);
    await p.click('#theme');
    await capture('history-dark',true);
    for(const width of [768,390,320]){
      await p.setViewportSize({width,height:850});
      for(const route of ['/wiki/subjects','/wiki/history','/wiki/growth-2025','/wiki/professional','/wiki/search?q=What+is+WACC%3F']) {
        await go(route);
        if(route.includes('search'))await p.locator('#wiki-answer a').first().waitFor();
        await fits();
        if (width===390) await capture(route.split('/').pop().split('?')[0]+'-mobile',!route.includes('professional'));
      }
    }
    console.log(name,browser.version(),'wiki discovery flows',failures,'accessibility',accessibility.map(s=>[s.file,s.violations.length]));
    assert.deepEqual(failures,[]);
    assert.deepEqual(accessibility.flatMap(x=>x.violations),[]);
  } finally {await browser.close();}
}
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {for(const name of (process.env.BROWSERS||'chromium').split(','))await run(name,'http://127.0.0.1:'+server.address().port);}
  finally {server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
