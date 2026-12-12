'use strict';
// Exercise the same clean-URL transition a visitor follows. Use the existing
// Playwright dependency and a fresh local context with no external requests.
const { chromium, devices } = require('playwright-core');
const { createServer } = require('./serve-static-preview.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');

async function check(browser, baseURL) {
  async function openPage(device) {
    const page = await browser.newPage({ ...device, baseURL, reducedMotion: 'reduce' });
    await page.route('**/*', r => new URL(r.request().url()).origin === baseURL ? r.continue() : r.abort());
    await page.goto('/');
    await page.waitForSelector('.terminal-masthead-ready');
    return page;
  }

  // Collect actual destinations, including hidden desktop and drawer links.
  // Toggle-only hrefs and the state-dependent account entry are checked separately.
  const original = await openPage({ viewport: { width: 390, height: 844 } });
  assert.equal(await original.locator('#phone-header').count(), 0);
  const inventory = await original.evaluate(() => {
    const controls = ['#header', '#mobileDrawer', '#homeSubnav', '#homeMarketsSubnav',
      '#toolsSubnav', '#newsSubnav', '.terminal-navigation', '.terminal-topic-nav', '#fynx-products-dialog'];
    const links = [...document.querySelectorAll(':is(' + controls.join(',') + ') a[href]')];
    const destinations = links.filter(a => !a.matches('#homeToggle,#learnToggle,#toolsToggle,#newsToggle')
      && !['/auth/login', '/profile'].includes(a.pathname)).map(a => a.href);
    for (const topic of document.querySelectorAll('.learn-pill[data-topic]')) {
      topic.click();
      for (const a of document.querySelectorAll('#learnDetailSubnav a')) destinations.push(a.href);
    }
    return [...new Set(destinations)].sort();
  });
  assert(inventory.length > 120, 'Expected news, products, resources, markets, tools and lessons');
  await original.context().close();

  const page = await openPage(devices['iPhone 14']);
  const header = page.locator('#phone-header');
  const dialog = page.locator('#phone-menu');
  const trigger = header.locator('#mobileMenuBtn');
  async function closed() {
    await trigger.waitFor();
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
    assert.equal(await dialog.isVisible(), false);
    assert.equal(await page.locator('html.phone-menu-open').count(), 0);
    assert.equal(await page.locator('.terminal-masthead:visible, .terminal-utility:visible, .terminal-topic-nav:visible, .terminal-navigation:visible, .nav-menu:visible').count(), 0);
    assert.equal(await header.locator('.phone-member').innerText(), 'Sign in');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    const height = (await header.boundingBox()).height;
    assert(height >= 44 && height < 70);
    assert.equal(await page.locator('.terminal-ticker-host').evaluate(el => Math.round(el.getBoundingClientRect().top + scrollY)), height);
  }
  async function open() {
    await trigger.tap();
    await dialog.waitFor();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'mobileCloseBtn');
    assert.equal(await dialog.locator('nav').count(), 1);
    assert.equal(await dialog.locator('form[role=search] input[name=q]').count(), 1);
    assert.equal(await dialog.locator('a[href="/notifications"]').count(), 1);
    const links = await dialog.locator('a[href]').evaluateAll(all => all.map(a => a.href));
    assert.deepEqual(inventory.filter(url => !links.includes(url)), []);
    assert.equal(await dialog.locator('[data-product-item] a').count(), await page.evaluate(() =>
      window.FynxCompanyProducts.flatMap(group => group.items).length));
    for (const toggle of await dialog.locator('.phone-group:visible > button').all()) {
      await toggle.tap();
      assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
      const panel = dialog.locator('#' + await toggle.getAttribute('aria-controls'));
      assert(await panel.locator('a:visible').count(), 'Each disclosure reveals links');
      await toggle.tap();
    }
  }

  await closed();
  await open();
  await page.keyboard.press('Escape');
  await closed();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'mobileMenuBtn');
  await page.getByRole('link', { name: 'Open Your Workspace', exact: true }).tap();
  await page.waitForURL(baseURL + '/home');
  await closed();
  await open();
  assert.equal(await dialog.locator('a[aria-current=page]').getAttribute('href'), '/home');
  await dialog.locator('.phone-list > a[href="/calculator"]').tap();
  await page.waitForURL(baseURL + '/calculator');
  await closed();
  await page.reload();
  await closed();
  await page.goBack();
  await closed();
  await page.goForward();
  await closed();
  console.log('iPhone navigation passed on landing, workspace, Calculator, refresh and history. Compared ' + inventory.length + ' destinations.');
}

(async () => {
  const server = createServer({ root: path.resolve(__dirname, '..') });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch(process.env.FYNX_CHROMIUM_PATH
      ? { executablePath: process.env.FYNX_CHROMIUM_PATH } : { channel: 'chrome' });
    await check(browser, 'http://127.0.0.1:' + server.address().port);
  } finally {
    await browser?.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
