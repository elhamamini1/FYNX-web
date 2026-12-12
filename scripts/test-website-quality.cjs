'use strict';
// Local browser checks. All provider requests are intercepted, including audio.
const { chromium, devices } = require('playwright-core');
const { createServer } = require('./serve-static-preview.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');

async function check(browser, baseURL) {
  const page = await browser.newPage({ ...devices['iPhone 14'], baseURL });
  page.setDefaultTimeout(6000);
  let media = 0, directory = 0;
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.clock.setFixedTime(new Date('2026-12-12T18:00:00Z'));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/research' && url.searchParams.get('action') === 'quotes') {
      const quotes = {};
      for (const symbol of ['SPY','QQQ','DIA']) {
        quotes[symbol] = {symbol, price:100, currency:'USD', asOf:'2026-12-11T21:00:00Z',
          changePercent:1, source:'Fixture', sourceURL:'https://example.org/', basis:'Previous close'};
      }
      return route.fulfill({json:{quotes,fetchedAt:'2026-12-12T17:59:00Z'}});
    }
    if (url.searchParams.get('kind') === 'podcasts') {
      if (!directory++) return route.fulfill({json:{items:[]},headers:{'Access-Control-Allow-Origin':'*'}});
      const episodes = [1,2].map(id => ({id, title:'Episode '+id, publishedAt:'2026-12-11T19:00:00Z',
        audio:'https://example.org/'+id+'.mp3',duration:80}));
      return route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},
        json:{items:[{id:'show',show:'Test show',publisher:'Test publisher',episodes}]}});
    }
    if (url.hostname === 'example.org' && url.pathname.endsWith('.mp3')) media++;
    return url.origin === baseURL ? route.continue() : route.abort();
  });
  await page.goto('/audio');
  await page.locator('#phone-header').waitFor();
  await page.locator('.audio-ask').tap();
  await page.locator('.fa-close').tap();
  await page.waitForFunction(() => document.activeElement.matches('.audio-ask'));
  const links = await page.locator('#fynx-footer a').evaluateAll(nodes => nodes.map(a => a.getAttribute('href')));
  assert(links.includes('/audio') && links.includes('/home') && links.includes('/news'));
  assert(links.includes('/risk-disclosure') && links.includes('/privacy'));
  assert(links.includes('https://site.fynxfinanceworld.com/') && links.includes('https://www.fynxfunded.com/'));
  for (const url of new Set(links.filter(s => s.startsWith('/')))) {
    const res = await page.request.get(url);
    assert.equal(res.status(),200,url);
    await res.dispose();
  }
  const toggle = page.locator('.terminal-ticker-toggle');
  await toggle.waitFor();
  assert.match(await page.locator('.terminal-ticker-item').first().innerText(),/Last close/i);
  assert.equal(await page.locator('.terminal-ticker-inner[aria-hidden] a:not([tabindex="-1"])').count(),0);
  await toggle.tap();
  const state = () => document.querySelector('.terminal-ticker-lane').getAnimations()[0]?.playState;
  assert.equal(await page.evaluate(state),'paused');
  await toggle.tap();
  assert.equal(await page.evaluate(state),'running');
  await page.emulateMedia({reducedMotion:'reduce'});
  await toggle.waitFor({state:'hidden'});
  assert.equal(await page.locator('.terminal-ticker-item').count(),3);

  await page.locator('[data-retry]').click();
  const play = page.locator('[data-episode]');
  await play.first().waitFor();
  assert.equal(media,0);
  assert.equal(await play.count(),2);
  await page.locator('.audio-filter input').fill('Episode 2');
  assert.equal(await play.count(),1);
  await play.first().click();
  const retry = page.locator('.ftv-speed button');
  await retry.waitFor();
  assert(media > 0);
  const previous = media;
  await retry.click();
  await retry.waitFor();
  assert(media > previous);
  assert.equal(await page.locator('audio').count(),1);
  await page.locator('[data-ftv-close]').click();
  await page.locator('audio').waitFor({state:'detached'});

  await page.locator('#fynx-footer').evaluate(n => n.scrollIntoView({block:'center',behavior:'instant'}));
  await page.locator('.fa-launch').waitFor({state:'hidden'});
  const opener = page.locator('.ff-ask');
  await opener.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));
  const y = await page.evaluate(() => scrollY);
  assert(y > 0);
  await opener.tap();
  await page.locator('#fa-panel:modal').waitFor();
  const input = page.locator('#fa-input');
  await input.fill('First line\nSecond line');
  await page.evaluate(() => {
    Object.defineProperties(visualViewport,{offsetTop:{value:42,configurable:true},height:{value:360,configurable:true}});
    visualViewport.dispatchEvent(new Event('resize'));
  });
  await page.waitForFunction(() => document.querySelector('.fa-head').getBoundingClientRect().top >= 42 &&
    document.querySelector('.fa-form').getBoundingClientRect().bottom <= 402);
  assert(await page.locator('html.fa-locked').count());
  await page.evaluate(() => {
    delete visualViewport.offsetTop;
    delete visualViewport.height;
    visualViewport.dispatchEvent(new Event('resize'));
  });
  await page.locator('.fa-close').tap();
  await page.waitForFunction(() => document.activeElement.matches('.ff-ask'));
  await page.waitForFunction(y => Math.abs(y-scrollY)<2,y);
  await opener.tap();
  assert.equal(await input.inputValue(),'First line\nSecond line');
  await page.locator('.fa-new').tap();
  assert.equal(await input.inputValue(),'');
  await page.keyboard.press('Escape');
  await page.locator('.fa-panel').waitFor({state:'hidden'});
  assert.deepEqual(errors,[]);
  console.log('Passed footer links, ticker motion and closure, audio retries, Assistant viewport, scroll, focus and draft restoration.');
}

(async () => {
  const server = createServer({root:path.resolve(__dirname,'..')});
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  let browser;
  try {
    browser = await chromium.launch(process.env.FYNX_CHROMIUM_PATH
      ? {executablePath:process.env.FYNX_CHROMIUM_PATH} : {channel:'chrome'});
    await check(browser,'http://127.0.0.1:'+server.address().port);
  } finally {
    await browser?.close();
    server.close();
  }
})().catch(error => {console.error(error);process.exitCode=1;});
