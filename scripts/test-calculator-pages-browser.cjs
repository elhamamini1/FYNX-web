'use strict';
// Start the site's local static server and set FYNX_TEST_URL to its origin.
// Playwright exercises the actual page scripts. External rates are blocked.
const assert = require('node:assert/strict');
const { chromium, webkit } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = new URL(process.env.FYNX_TEST_URL || 'http://127.0.0.1:8767').origin;
const engine = process.env.FYNX_TEST_BROWSER === 'webkit' ? webkit : chromium;
const theme = process.env.FYNX_TEST_THEME === 'light' ? 'light' : 'dark';

const cases = [
  ['position-size', { balance:1000, riskPercent:1, stopPips:25, manualPrice:1.1 }, '#lotsOut', '0.04'],
  ['margin', { lotSize:1, contractSize:100000, entryPrice:1.1, leverage:30 }, '#requiredMarginValue', '3,666.67'],
  ['pip', { lots:1, pipMove:20 }, '#yourOut', '10.00 USD'],
  ['risk-reward', { entry:100, sl:90, tp:120 }, '#rrOut', '2.00'],
  ['atr-stop', { entry:1.1, atrValue:0.004 }, '#stopOut', '1.09400'],
  ['liquidation-guard', { riskAllocation:250, leverage:10 }, '#notionalValue', '2,500'],
  ['stock', { accountSize:10000, riskPercent:1, entryPrice:150, stopLoss:145 }, '#sharesValue', '20 shares'],
  ['crypto', { capital:1000, entryPrice:100, exitPrice:110, feePercent:0.1 }, '.big-result', '$97.90'],
  ['options', { strikePrice:100, premium:4, stockPrice:112, contracts:1 }, '.big-result', '$800.00'],
  ['breakeven', { entry:1.1, spread:1, commission:7 }, '#be', '1.10017'],
  ['compound', { startingBalance:1000, monthlyDeposit:200, years:1, annualRate:0 }, '#endingBalance', '3,400'],
  ['debt-payoff', { loanAmount:1000, interestRate:0, monthlyPayment:100 }, '#monthsValue', '10 months'],
  ['fibonacci', { swingHigh:120, swingLow:100 }, '#rangeValue', '20.0'],
  ['pivot', { high:120, low:100, close:110 }, '#resultArea', 'PP: 110.00'],
  ['currency', { amount:100, customRate:1.1 }, '.big-result', '110.00 EUR'],
  ['correlation', { seriesA:'1,2,3,4,5', seriesB:'2,4,6,8,10' }, '#corrValue', '1.0000'],
  ['forex']
];

async function check(page, [slug, fields, output, expected]) {
  await page.setViewportSize({ width:390, height:844 });
  const response = await page.goto(origin + '/tools/' + slug + '.html', { waitUntil:'load' });
  assert.equal(response.status(), 200, slug);
  assert.equal(await page.locator('main h1').count(), 1, slug);
  assert.equal(await page.locator('.calculator-sections,.calculator-back').count(), 0, slug + ' has no second navigation strip');
  const back = page.locator('body > header .nav a').filter({ hasText: /^\s*Back\s*$/ });
  assert.equal(await back.count(), slug === 'breakeven' ? 0 : 1, slug + ' keeps its original Back control');
  const home = page.locator('body > header .nav a,main .resource-wayfinding a').filter({ hasText: /^\s*Home\s*$/ });
  assert.equal(await home.count(), 1, slug + ' has one Home link');
  assert.equal(await home.getAttribute('href'), '/', slug + ' preserves the breadcrumb');
  assert.ok(await page.locator('#themeToggle').count() <= 1, slug + ' has no duplicate theme control');
  if (slug === 'forex') {
    const urls = await page.locator('.forex-tool-link').evaluateAll(els => els.map(el => el.pathname));
    assert.deepEqual(urls, ['/tools/position-size', '/tools/pip']);
  } else {
    if (slug === 'position-size') {
      await page.locator('#manualPrice').waitFor({ state:'visible' });
      assert.equal(await page.locator('#priceStatus').innerText(), 'Manual', 'offline price source');
    }
    for (const [id, value] of Object.entries(fields)) await page.locator('#' + id).fill(String(value));
    if (slug !== 'atr-stop') await page.locator('#calcBtn,#calculateBtn').click();
    await page.locator(output).waitFor({ state:'visible' });
    const actual = await page.locator(output).innerText();
    assert.ok(actual.includes(expected), slug + ' expected ' + expected + ', received ' + actual);
  }
  for (const width of [320,390,768,942,1280]) {
    await page.setViewportSize({ width, height:844 });
    const overflow = await page.evaluate(() => {
      const controls = document.querySelectorAll('main input,main select,main textarea,main button,body > header .nav a');
      return [...controls].filter(el => {
        const box = el.getBoundingClientRect();
        return box.width > 0 && (box.left < -1 || box.right > window.innerWidth + 1);
      }).map(el => el.id || el.textContent);
    });
    assert.deepEqual(overflow, [], slug + ' controls at ' + width);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), slug + ' page at ' + width);
  }
}

(async () => {
  const browser = await engine.launch({ executablePath: process.env.FYNX_TEST_EXECUTABLE });
  try {
    const page = await browser.newPage({ isMobile:true, hasTouch:true, locale:'en-US', serviceWorkers:'block' });
    await page.addInitScript(mode => localStorage.setItem('fynx_theme', mode), theme);
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const errors = [];
    page.on('pageerror', error => errors.push([page.url(), error.message]));
    for (const sample of cases) await check(page, sample);
    assert.deepEqual(errors, []);
    console.log('Calculator pages passed in ' + engine.name() + ' (' + theme + '), ' + cases.length + ' routes at five widths');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
