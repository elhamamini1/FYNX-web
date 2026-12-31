'use strict';
// A tapped search result must open its page on iPhone. Safari never focuses a tapped link: focus moves to the
// menu around it, and slower result lists can arrive while the finger is still down. Both used to lose the tap.
const {chromium, devices} = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const origin = 'https://fynxnews.com';
// The Wiki is added to the library when the site is packaged, so describe it here the same way.
const library = JSON.stringify([...require('../assets/resource-index.json'), {url:'/wiki', title:'FYNX Wiki', category:'FYNX Wiki', keywords:'Financial encyclopedia definitions glossary'}]);

(async () => {
  const executablePath = process.env.CHROMIUM_PATH || process.env.FYNX_CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? {executablePath} : {channel:'chrome'});
  try {
    const page = await browser.newPage({...devices['iPhone 13'], viewport:{width:390, height:844}});
    page.setDefaultTimeout(8000);
    let holdLibrary = null;
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      const file = path.join(root, url.pathname === '/' ? 'index.html' : url.pathname);
      if (url.origin !== origin) return route.abort();
      if (url.pathname === '/assets/resource-index.json') {
        if (holdLibrary) await holdLibrary;
        return route.fulfill({contentType:'application/json', body:library});
      }
      if (route.request().isNavigationRequest() && url.pathname !== '/') return route.fulfill({contentType:'text/html', body:'<p>Destination</p>'});
      if (file.startsWith(root + path.sep) && /\.(js|css|json|html)$/.test(file) && fs.existsSync(file)) return route.fulfill({path:file});
      return route.abort();
    });
    const box = page.locator('#phone-menu .terminal-header-search input');
    const panel = page.locator('#phone-menu .fx-search-panel');
    const search = async text => {
      await page.goto(origin);
      await page.locator('#phone-header #mobileMenuBtn').tap();
      await box.fill(text);
      await panel.waitFor();
    };
    // What Safari does between touching a link and sending the click.
    const safariFocus = () => page.evaluate(() => { const menu = document.getElementById('phone-menu'); menu.tabIndex = -1; menu.focus(); });

    await search('FYNX wiki');
    const wiki = panel.locator('a[href="/wiki"]').first();
    await wiki.waitFor();
    assert.equal(await page.locator('#phone-menu .fw-directory').isVisible(), false, 'Results replace the section list');
    await safariFocus();
    assert.equal(await panel.isVisible(), true, 'Results stay open when focus moves to the menu');
    await wiki.tap();
    await page.waitForURL(origin + '/wiki');

    // Results that arrive mid-tap wait until the tap is finished.
    let open;
    holdLibrary = new Promise(resolve => { open = resolve; });
    await search('margin');
    const row = panel.locator('ul a').first(), href = await row.getAttribute('href');
    const kept = await row.elementHandle();
    await kept.dispatchEvent('pointerdown', {bubbles:true});
    open();
    await page.waitForTimeout(500);
    assert.equal(await kept.evaluate(node => node.isConnected), true, 'The pressed row is not replaced');
    await page.evaluate(() => window.dispatchEvent(new Event('pointerup')));
    await panel.locator('a[href="/tools/margin"]').waitFor();
    await panel.locator(`a[href="${href}"]`).first().tap();
    await page.waitForURL(origin + href);
    holdLibrary = null;

    for (const [text, target] of [['FYNX wiki','/wiki'], ['wiki','/wiki'], ['FYNX Enterprise','/enterprise/']]) {
      await search(text);
      await panel.locator('.fx-search-best').waitFor();
      assert.equal(await panel.locator('.fx-search-best').getAttribute('href'), target, text + ' is marked');
      await box.press('Enter');
      await page.waitForURL(origin + target);
    }
    await search('FYNX data');
    assert.equal(await panel.locator('.fx-search-best').getAttribute('href'), 'https://data.fynxfinanceworld.com/');

    await page.locator('#phone-menu .fx-search-clear').tap();
    assert.equal(await box.inputValue(), '');
    assert.equal(await page.locator('#phone-menu .fw-directory').isVisible(), true, 'Clearing brings the sections back');
    console.log('Search results open on tap, stay still while pressed, and Return opens the marked result.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
