'use strict';
// Run against a packaged release. Only allow requests to the loopback server.
const assert = require('node:assert/strict');
const {chromium,firefox,webkit} = require('playwright-core');
const {createServer} = require('./serve-static-preview.cjs');

async function verify(engine,base) {
  const browser=await ({chromium,firefox,webkit})[engine].launch({executablePath:process.env['FYNX_'+engine.toUpperCase()+'_PATH']});
  const failures=[];
  try {
    const p=await browser.newPage({viewport:{width:1440,height:920}});
    p.setDefaultTimeout(6500);
    p.on('pageerror',e=>failures.push(e.message));
    await p.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
    async function fits() {
      await p.evaluate(()=>document.fonts.ready);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),p.url());
    }
    async function go(path='') {
      const response=await p.goto(base+'/wiki'+path);
      assert.equal(response.status(),200, path);
      await fits();
    }
    await go();
    assert.equal(await p.locator('.spine').count(),7);
    const shelfHeight=await p.locator('#library').evaluate(el=>el.offsetHeight);
    await p.locator('.spine').first().focus();
    await p.keyboard.press('ArrowLeft');
    assert.equal(await p.locator('.selection:visible').getAttribute('href'),'/wiki/book/countries');
    assert.equal(await p.textContent('.volume-count'),'07 / 07');
    assert.equal(await p.locator('#library').evaluate(el=>el.offsetHeight),shelfHeight);
    await p.keyboard.press('Home');
    await p.keyboard.press('Enter');
    await p.waitForURL('**/wiki/book/personal-finance');
    await p.locator('.contents a').nth(1).click();
    await p.waitForURL('**/wiki/book/personal-finance/saving');
    await p.locator('.marginalia a[href="#term-emergency-fund"]').click();
    await p.waitForURL('**/saving#term-emergency-fund');
    await p.locator('#term-emergency-fund a[href="/personal-finance/savings-goals"]').waitFor();
    await go();
    await p.fill('#query','United States GDP');
    await p.waitForSelector('#match-0[href="/wiki/country/us"]');
    await p.keyboard.press('Escape');
    await p.click('.browse button:last-child');
    assert.equal(await p.locator('.selection:visible h3').textContent(),'Corporate finance');
    await p.click('.spine.v7');
    await p.waitForURL('**/wiki/book/countries');
    await p.fill('#country','U.S.');
    assert.equal(await p.locator('.economies a:visible').count(),1);
    await p.selectOption('#region',{label:'South Asia'});
    assert.equal(await p.locator('.economies a:visible').count(),0);
    await p.click('#clear-atlas');
    await p.fill('#country','Washington');
    await p.click('.economies a[href="/wiki/country/us"]');
    await p.waitForURL('**/wiki/country/us');
    const block='**/assets/data/wiki-atlas-*.json';
    await p.route(block,r=>r.abort());
    await p.click('.compare button');
    await p.waitForSelector('.compare [role=status]:text("Try again")');
    await p.unroute(block);
    await p.click('.compare button');
    await p.selectOption('.compare select','CA');
    assert.match(await p.textContent('[data-measure=gdp] td:last-child'),/2025/);
    assert.equal(await p.textContent('[data-measure=inflation] td:last-child'),'—');
    await p.selectOption('.compare select','');
    assert(await p.isHidden('.measures th:last-child'));
    // A short window used to turn the map branch into a second vertical scroll area.
    await p.setViewportSize({width:1230,height:555});
    await p.goto(base+'/finance-map/payback-period');
    await fits();
    assert.equal(await p.locator('.ft-side').evaluate(el=>el.scrollHeight<=el.clientHeight+1),true);
    await p.locator('.ft-reading').click();
    await p.waitForURL('**/wiki/book/corporate-finance#term-payback-period');
    await p.locator('.marginalia a[aria-current="location"][href="#term-payback-period"]').waitFor();
    await p.click('#theme');
    await p.emulateMedia({reducedMotion:'reduce'});
    for (const width of [1024,768,390,320]) {
      await p.setViewportSize({width,height:850});
      await go();
      await p.click('.browse button:last-child');
      assert.equal(await p.locator('.selection:visible .binding').evaluate(t=>getComputedStyle(t).animationName),'none');
      await p.click('.selection:visible');
      await p.waitForURL('**/wiki/book/corporate-finance');
      await fits();
      if (width<=900) {
        await p.click('.contents summary');
        await p.click('.contents [href$="capital-structure"]');
        await p.waitForURL('**/wiki/book/corporate-finance/capital-structure');
      }
      await go('/book/financial-system/india');
      await go('/book/countries');
      await go('/country/us?compare=CA#indicators');
      await p.waitForSelector('.measures th:last-child:text("Canada")');
      await fits();
      await go('/country/tw');
      assert.equal(await p.locator('.measures').count(),0);
      assert.equal(await p.locator('#institutions h3').count(),3);
    }
    assert.deepEqual(failures,[]);
    console.log(engine, browser.version(), 'Wiki library checks passed');
  } finally {await browser.close();}
}

(async()=>{
  const server=createServer({compress:true});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {
    for (const engine of (process.env.BROWSERS||'chromium').split(',')) {
      await verify(engine,'http://127.0.0.1:'+server.address().port);
    }
  } finally {server.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
