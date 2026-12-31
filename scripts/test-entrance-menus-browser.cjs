'use strict';
// Run against a clean-URL preview with Playwright. No external feeds or account required.
const assert = require('node:assert/strict');
const engines = require('playwright-core');
const { createServer } = require('./serve-static-preview.cjs');
const path = require('node:path');

async function check(browser, baseURL) {
  const page = await browser.newPage({baseURL, viewport:{width:1330,height:780}, reducedMotion:'reduce'});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(15000);
  await page.route('**/*', r => new URL(r.request().url()).origin === baseURL ? r.continue() : r.abort());
  await page.goto('/', {waitUntil:'domcontentloaded'});
  await page.waitForSelector('.terminal-masthead-ready');
  const menus = ['home', 'learn', 'tools', 'news'];
  const urls = new Set();
  const collect = async panel => {
    const found = await panel.locator('a').evaluateAll(links => links.map(a => a.pathname + a.search));
    found.forEach(url => urls.add(url));
    return found;
  };
  for (const key of menus) {
    const trigger = page.locator('#'+key+'Toggle'), panel = page.locator('#'+key+'Subnav');
    await trigger.hover();
    await panel.waitFor();
    assert.equal(await trigger.getAttribute('aria-expanded'), 'true');
    assert.equal(await page.locator('.entry-menu:visible').count(), 1);
    const rect = await panel.boundingBox();
    const header = await page.locator('#header').boundingBox();
    assert(Math.abs(rect.y - header.y - header.height) < 2, key + ' must sit below the masthead');
    assert(await panel.evaluate(el => el.scrollWidth <= el.clientWidth), key + ' fits');
    await trigger.click();
    await panel.waitFor();
    if (key === 'home') {
      await page.locator('#marketsToggle').click();
      assert.equal(await page.locator('#homeMarketsSubnav a:visible').count(), 9);
    }
    if (key === 'learn') {
      const tabs = panel.getByRole('tab');
      assert.equal(await tabs.count(), 9);
      for (const tab of await tabs.all()) {
        await tab.click();
        const topic = await tab.getAttribute('data-topic');
        assert.equal(await tab.getAttribute('aria-selected'), 'true');
        assert.deepEqual(await collect(panel), ['howto','quizzes','glossary'].map(view => '/learn/'+topic+'-'+view));
      }
      await tabs.last().press('ArrowRight');
      assert.equal(await tabs.first().getAttribute('aria-selected'), 'true');
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'learnHowTo');
    } else {
      const paths = await collect(panel);
      assert.equal(paths.length, { home:15, tools:25, news:4 }[key]);
    }
    await page.keyboard.press('Escape');
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
    assert.equal(await page.evaluate(() => document.activeElement.id), key+'Toggle');
    await trigger.press('Enter');
    assert(await panel.evaluate(el => el.contains(document.activeElement)), key+' keyboard entry');
    await page.keyboard.press('Escape');
  }
  await page.locator('#toolsToggle').click();
  await page.locator('#homeToggle').click();
  assert.equal(await page.locator('.entry-menu:visible').count(), 1);
  await page.mouse.click(12,710);
  assert.equal(await page.locator('.entry-menu:visible').count(), 0);

  assert.equal(urls.size, 67);
  for (const url of urls) {
    const response = await page.request.get(url, {maxRedirects:0});
    assert.equal(response.status(), 200, url);
    assert.match(response.headers()['content-type'], /text\/html/);
    assert.match(await response.text(), /<main\b/, url);
    await response.dispose();
  }
  await page.setViewportSize({ width:390, height:844 });
  await page.locator('#header .fw-menu').click();
  const mobile = page.locator('#fw-dialog .entry-directory');
  await mobile.waitFor();
  const phoneUrls = await mobile.locator('a').evaluateAll(links => links.map(a => a.pathname+a.search));
  assert.deepEqual(new Set(phoneUrls), urls);
  for (const section of await mobile.locator('summary').all()) {
    await section.click();
    assert(await mobile.locator('details[open] a:visible').count());
  }
  await page.keyboard.press('Escape');
  await page.locator('#fw-dialog').waitFor({state:'hidden'});

  for (const url of ['/news/news','/news/heatmap','/news/sentiment','/news/challenges','/tools/symbol-news']) {
    await page.goto(url, {waitUntil:'domcontentloaded'});
    await page.locator('.fw-compact.fw-header').waitFor();
    assert.equal(await page.locator('main h1').count(), 1, url);
    const language = page.locator('#fynx-products-launch .fynx-lang-btn');
    await language.waitFor();
    if (url === '/news/sentiment') {
      await language.click();
      await page.locator('.fynx-lang-pop .fynx-lang-search').waitFor();
      await page.keyboard.press('Escape');
      await page.locator('.fynx-lang-pop').waitFor({state:'hidden'});
    }
    for (const width of [320,390,768,1280]) {
      await page.setViewportSize({ width, height:840 });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), url+' fits '+ width);
    }
    if (url === '/news/heatmap') {
      for (const view of ['stocks','crypto','forex','etf']) {
        await page.locator('[data-view="'+view+'"]').click();
        assert.equal(await page.locator('#'+view+'Panel iframe:visible').count(), 1);
      }
      await page.getByRole('button',{name:'Retry chart'}).click({timeout:20000});
      assert.match(await page.locator('#etfPanel .embed-status').innerText(), /Loading/);
    }
    if (url === '/news/challenges') {
      await page.locator('[data-category=stocks]').click();
      await page.locator('#challengeGrid [data-action=log]').click();
      assert.equal(await page.locator('#challengeGrid [role=progressbar]').getAttribute('aria-valuenow'),'20');
    }
  }
  assert.deepEqual(errors, []);
  console.log('Four desktop disclosures, nine Learn tabs, 67 distinct clean URLs, mobile parity and News controls passed.');
}
(async () => {
  const server = createServer({ root:path.resolve(__dirname,'..') });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await engines[process.env.FYNX_TEST_BROWSER || 'chromium'].launch({executablePath:process.env.FYNX_TEST_EXECUTABLE});
    await check(browser,'http://127.0.0.1:'+server.address().port);
  } finally {
    await browser?.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
