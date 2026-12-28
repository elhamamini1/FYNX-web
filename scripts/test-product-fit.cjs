'use strict';

// Run against the packaged preview. No external API calls or account credentials.
const assert = require('node:assert/strict');
const { chromium, webkit, devices } = require('playwright-core');
const base = new URL(process.env.FYNX_TEST_URL || 'http://127.0.0.1:8787').origin;
const routes = [
  '/', '/products', '/topics', '/news', '/news/region-mena', '/learn/paths',
  '/calculator', '/tools/position-size', '/tools/stock', '/tools/compound',
  '/tools/retirement', '/tools/portfolio-checkup', '/tools/company-financials',
  '/markets/stocks', '/markets/funds', '/markets/options-calendar',
  '/personal-finance/insurance', '/research/market-intelligence', '/research/index-lab',
  '/research/credit-monitor', '/learn/business-schools', '/tools/required-withdrawals'
];

async function measure(frame, mobile, label) {
  const result = await frame.evaluate(checkFields => {
    const doc = document.documentElement;
    const small = [...document.querySelectorAll('main input, main select, main textarea')]
      .filter(el => checkFields && !['checkbox','radio','range','hidden','file','color','button','submit'].includes(el.type)
        && el.offsetWidth && el.offsetHeight && getComputedStyle(el).visibility === 'visible'
        && parseFloat(getComputedStyle(el).fontSize) < 16)
      .map(el => el.id || el.name || el.tagName);
    return {width:doc.clientWidth, content:doc.scrollWidth, small};
  }, mobile);
  assert(result.width > 0 && result.content <= result.width + 1, label + ' document width ' + JSON.stringify(result));
  assert.deepEqual(result.small, [], label + ' small controls can cause iPhone focus zoom');
}

async function check(widths, mobile) {
  const engine = mobile ? webkit : chromium;
  const executablePath = mobile ? process.env.FYNX_WEBKIT_PATH : process.env.FYNX_CHROMIUM_PATH;
  const browser = await engine.launch({headless:true, ...(executablePath ? {executablePath} : {})});
  try {
    const context = await browser.newContext({...(mobile ? devices['iPhone 13'] : {}), serviceWorkers:'block', deviceScaleFactor:1});
    await context.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(page.url() + ' ' + error.message));
    for (const width of widths) {
      await page.setViewportSize({width, height:mobile ? 844 : 900});
      for (const route of routes) {
        const label = width + 'px ' + route;
        const response = await page.goto(base + route);
        assert.equal(response.status(), 200, label);
        await page.evaluate(() => document.fonts.ready.then(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done())))));
        assert.equal(await page.evaluate(()=>innerWidth), width, label + ' viewport');
        await measure(page, mobile, label);
        if (route === '/calculator') {
          const embed = page.frameLocator('iframe[src*="position-size"]').locator('body.terminal-position-embedded');
          await embed.waitFor({state:'visible', timeout:5000});
          const frame = page.frames().find(f => f.url().includes('/tools/position-size'));
          assert(frame, label + ' position sizing form');
          assert.equal(await frame.locator('.fw-header:visible').count(), 0, label + ' duplicate navigation');
          await measure(frame, mobile, label + ' position sizing frame');
        }
      }
      console.log(engine.name(), width, routes.length, 'layouts checked');
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

(async () => {
  await check([320, 430], true);
  await check([1024, 1440], false);
})().catch(error => { console.error(error); process.exitCode = 1; });
