'use strict';
// Optional local Playwright run against npm run preview:wiki. No live account or mail delivery.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {chromium,firefox,webkit} = require('playwright-core');
const base = 'http://127.0.0.1:'+Number(process.env.PORT || 8788);
const output = 'output/playwright/wiki';
const engines = {chromium,firefox,webkit};

async function check(engine) {
  const executablePath=process.env['FYNX_'+engine.toUpperCase()+'_PATH'];
  const b=await engines[engine].launch({executablePath});
  try {
    const p=await b.newPage({viewport:{width:1440,height:1000}});
    p.setDefaultTimeout(7500);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
    const go=async(path='')=>{
      const response=await p.goto(base+'/wiki'+path);
      assert.equal(response.status(),200);
      await p.evaluate(()=>document.fonts.ready);
      assert.equal(await p.locator('h1').count(),1);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path);
    };
    const capture=async name=>{
      if (engine==='chromium') await p.screenshot({path:output+'/'+name+'.png'});
    };
    await p.addInitScript(()=>{
      window.metrics={cls:0};
      for (const type of ['largest-contentful-paint','layout-shift']) {
        if (!PerformanceObserver.supportedEntryTypes.includes(type)) continue;
        new PerformanceObserver(list=>{
          for (const entry of list.getEntries()) {
            if (type==='largest-contentful-paint') window.metrics.lcp=entry.startTime;
            else if (!entry.hadRecentInput) window.metrics.cls+=entry.value;
          }
        }).observe({type,buffered:true});
      }
    });
    await go();
    await p.waitForTimeout(500);
    console.log(engine,b.version(),await p.evaluate(()=>window.metrics));
    await capture('desktop');
    await p.keyboard.press('/');
    assert(await p.locator('#query').evaluate(n=>n===document.activeElement));
    await p.keyboard.type('prviate eqiuty');
    await p.locator('#match-0[href="/wiki/private-equity"]').waitFor();
    await p.keyboard.press('ArrowDown');
    assert.equal(await p.getAttribute('#query','aria-activedescendant'),'match-0');
    await p.keyboard.press('Enter');
    await p.waitForURL('**/wiki/private-equity');
    await p.waitForLoadState('load');
    await capture('article');
    await p.click('aside a[href="#part-3"]');
    assert(p.url().endsWith('#part-3'));
    await p.locator('#part-3 sup a').first().click();
    assert(p.url().includes('#source-'));
    await p.click('.correction');
    await p.waitForURL('**/wiki/suggest?article=private-equity');
    assert.equal(await p.inputValue('[name=topic]'),'private equity');
    assert.equal(await p.inputValue('[name=kind]'),'Correction');
    await p.click('#suggest button.button');
    assert(await p.locator('textarea:invalid').count());
    await go();
    await p.fill('#query','margin');
    await p.waitForSelector('#match-0');
    await p.keyboard.press('Escape');
    assert(await p.isHidden('#matches'));
    await p.keyboard.press('Enter');
    await p.waitForURL('**/wiki/search?q=margin');
    await p.waitForSelector('#results .item');
    assert.match(await p.textContent('#count'),/Several meanings/);
    await capture('search');
    await p.selectOption('#category','accounting');
    await p.waitForSelector('#results a[href="/wiki/profit-margin"]');
    assert.equal(await p.locator('#results a[href="/wiki/futures-margin"]').count(),0);
    await go('/search?q=unfindabletermxyz');
    await p.waitForSelector('#results p');
    assert.match(await p.textContent('#count'),/^0 results/);
    await go('/search');
    await p.click('#more');
    assert.equal(await p.locator('#results .item').count(),48);
    await go('/a-z');
    await p.click('.alphabet a[href$="#P"]');
    await p.waitForURL('**/a-z#P');
    await p.click('#P a[href="/wiki/private-equity"]');
    await p.waitForURL('**/wiki/private-equity');
    await p.click('#theme');
    await go();
    assert.equal(await p.getAttribute('html','data-theme'),'dark');
    await capture('dark');
    await p.click('#theme');
    for (const width of [768,390,320]) {
      await p.setViewportSize({width,height:width===768?1024:850});
      await go();
      await capture('home-'+width);
      await p.click('#toggle');
      await p.click('#nav a[href="/wiki/categories"]');
      await p.waitForURL('**/wiki/categories');
      await p.click('a.discipline[href="/wiki/category/private"]');
      await p.waitForURL('**/wiki/category/private');
      for (const path of ['/private-equity','/suggest','/category/markets','/search?q=IRR','/compare/private-equity-vs-venture-capital']) await go(path);
    }
    await p.route('**/assets/data/wiki-*.json',route=>route.abort());
    await go('/search?q=IRR');
    await p.waitForSelector('#results button');
    await p.unroute('**/assets/data/wiki-*.json');
    await p.click('#results button');
    await p.waitForSelector('#results a[href="/wiki/internal-rate-of-return"]');
    assert.deepEqual(errors,[]);
    console.log(engine,'Wiki browser checks passed');
  } finally {await b.close();}
}
fs.mkdirSync(output,{recursive:true});
(async()=>{
  for (const engine of (process.env.BROWSERS||'chromium').split(',')) await check(engine);
})().catch(e=>{console.error(e);process.exitCode=1;});
