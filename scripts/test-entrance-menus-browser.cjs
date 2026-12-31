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
  // Follow the site's original controls, including its separate Markets
  // and Learn submenus. There must be just one entry per action in each row.
  const urls = new Set();
  async function collect(selector, expected) {
    const targets = await page.locator(selector+' a').evaluateAll(links => links.map(a => a.pathname + a.search));
    assert.equal(targets.length, expected, selector);
    assert.equal(new Set(targets).size, expected, selector+' contains duplicate links');
    for (const url of targets) urls.add(url);
    return targets;
  }
  for (const key of ['home','learn','tools','news']) {
    const trigger = page.locator('#'+key+'Toggle');
    assert.equal(await trigger.count(), 1);
    await trigger.click();
    const id = '#'+key+'Subnav';
    await page.locator(id+'[aria-hidden=false]').waitFor();
    if (key === 'learn') {
      const topics = page.locator('#learnSubnav button[data-topic]');
      assert.equal(await topics.count(), 9);
      for (const button of await topics.all()) {
        const topic = await button.getAttribute('data-topic');
        await button.click();
        const paths = await collect('#learnDetailSubnav', 3);
        assert.deepEqual(paths, ['howto','quizzes','glossary'].map(view => '/learn/'+topic+'-'+view));
      }
    } else {
      await collect(id, {home:6, tools:24, news:4}[key]);
      if (key === 'home') {
        await page.locator('#marketsToggle').click();
        await page.locator('#homeMarketsSubnav[aria-hidden=false]').waitFor();
        await collect('#homeMarketsSubnav', 9);
      }
    }
  }
  assert.equal(urls.size, 66);
  for (const url of urls) {
    const response = await page.request.get(url, {maxRedirects:0});
    assert.equal(response.status(), 200, url);
    assert.match(response.headers()['content-type'], /text\/html/);
    assert.match(await response.text(), /<main\b/, url);
    await response.dispose();
  }
  for (const path of ['/learn/options-glossary', '/learn/topic?topic=options&section=glossary']) {
    await page.setViewportSize({width:320, height:800});
    await page.goto(path);
    const filter = page.locator('.study-filter');
    await filter.waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path);
    assert.equal(await page.locator('.term-link[href="#term-theta"]').count(), 1);
    await filter.fill('Theta');
    assert.equal(await page.locator('.term-link:visible').count(), 1);
    await page.locator('.term-link:visible').click();
    assert.equal(new URL(page.url()).hash, '#term-theta');
  }
  for (const slug of ['economic-calendar', 'recent-topics-discussed']) {
    await page.goto('/tools/'+slug, {waitUntil:'domcontentloaded'});
    const actions = page.locator('body > header .nav-actions a, main .resource-wayfinding nav a');
    assert.equal(await actions.filter({hasText:/^\s*Home\s*$/}).count(), 1, slug+' home');
    assert.equal(await actions.filter({hasText:/^\s*Back\s*$/}).count(), 1, slug+' back');
  }
  for (const url of ['/news/news','/news/heatmap','/news/sentiment','/news/challenges','/tools/symbol-news']) {
    await page.goto(url, {waitUntil:'domcontentloaded'});
    await page.locator('.fw-compact.fw-header').waitFor();
    assert.equal(await page.locator('main h1').count(), 1, url);
    if (url === '/tools/symbol-news') {
      assert.equal(await page.locator('header #symbolNewsBack').count(), 1);
    }
    if (url === '/news/sentiment') {
      assert.equal(await page.locator('a[href=heatmap]').count(), 1);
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
  console.log('Four original menus, nine Learn topics, 66 distinct desktop destinations and News controls passed.');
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
