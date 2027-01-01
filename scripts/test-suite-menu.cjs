'use strict';
// One full-screen menu for every FYNX product: same top bar, the page's own links first, and every link leads to a page.
const {chromium, webkit, devices} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const NEWS = 'https://fynxnews.com', WORK = 'https://www.fynxfinanceworld.com', DATA = 'https://data.fynxfinanceworld.com';
const policy = JSON.parse(fs.readFileSync(path.join(root, 'data-site/firebase.json'), 'utf8')).hosting.headers[0].headers.find(h => h.key === 'Content-Security-Policy').value;
const types = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png'};
function find(address) {
  const url = new URL(address);
  if (![NEWS, WORK, DATA].includes(url.origin)) return null;
  const base = path.join(root, url.origin === DATA ? 'data-site/public' : '', url.pathname);
  return [base, base + '.html', path.join(base, 'index.html')].find(file => fs.existsSync(file) && fs.statSync(file).isFile());
}
const PRODUCTS = [[NEWS + '/fynx', 'FYNX', 0], [WORK + '/enterprise/', 'Enterprise', 6], [WORK + '/api/', 'API', 7], [WORK + '/api/docs', 'API', 7], [DATA + '/', 'Data', 5], [DATA + '/catalog', 'Data', 5]];
const TOGGLE = 'body > header :is(.menu-toggle,.ent-menu)';

(async () => {
  const safari = process.env.ENGINE === 'webkit';
  const executablePath = process.env.FYNX_CHROMIUM_PATH;
  const browser = await (safari ? webkit.launch() : chromium.launch(executablePath ? {executablePath} : {}));
  try {
    for (const [name, device] of [['iPhone', devices['iPhone 14']], ['small iPhone', {...devices['iPhone 14'], viewport: {width: 320, height: 568}}], ['tablet', {...devices['iPhone 14'], viewport: {width: 820, height: 1180}}]]) {
      const context = await browser.newContext(device);
      await context.route('**/*', route => {
        const file = find(route.request().url());
        if (!file) return route.abort();
        return route.fulfill({body: fs.readFileSync(file), contentType: types[path.extname(file)] || 'application/octet-stream',
          headers: route.request().url().startsWith(DATA) ? {'Content-Security-Policy': policy} : {}});
      });
      const page = await context.newPage(), problems = [];
      page.setDefaultTimeout(10000);
      page.on('pageerror', error => problems.push(error.message));
      for (const [address, tab, own] of PRODUCTS) {
        await page.goto(address);
        const where = name + ' ' + address, menu = page.locator('#fynx-suite-menu dialog'), rows = menu.locator('button.row');
        await page.waitForSelector(TOGGLE + '[aria-haspopup=dialog]');
        assert.equal(await page.locator('.fynx-family [aria-current]').innerText(), tab, where);
        const before = await page.locator(TOGGLE).boundingBox();
        await page.tap(TOGGLE);
        await menu.locator('.pill').first().waitFor();
        await page.waitForTimeout(350);
        const after = await menu.locator('.burger').boundingBox();
        for (const side of ['x', 'y']) assert(Math.abs(before[side] - after[side]) < 1.5, where + ': close sits where the menu button was');
        assert.equal(await page.locator('header nav.open, header.open').count(), 0, where + ': the short menu stays closed');
        assert.equal(await menu.locator('.here .place').count(), own, where + ': the page keeps its own links');
        assert.equal(await menu.locator('.row[aria-expanded=true]').count(), own ? 1 : 0);
        for (const row of await rows.all()) {
          if (await row.getAttribute('aria-expanded') === 'false') await row.tap();
          await page.waitForTimeout(420);
          assert.equal(await menu.locator('.row[aria-expanded=true]').count(), 1, where + ': one section at a time');
          const box = await row.boundingBox();
          assert(box.y >= 50 && box.y + box.height <= device.viewport.height, where + ': the opened row stays in view');
        }
        assert.equal(await menu.locator('.scroll').evaluate(s => s.scrollWidth <= s.clientWidth), true, where);
        for (const href of await menu.locator('a[href]').evaluateAll(all => all.map(a => a.href))) {
          const site = new URL(href).origin;
          if ([NEWS, WORK, DATA].includes(site)) assert(find(href), 'No page for ' + href);
        }
        await menu.locator('.burger').tap();
        await page.waitForFunction(() => !document.querySelector('#fynx-suite-menu').shadowRoot.querySelector('dialog').open);
        assert.equal(await page.locator(TOGGLE).getAttribute('aria-expanded'), 'false');
      }
      // From the menu to each product, in the same tab.
      for (const [section, place, url] of [['Business', 'Enterprise', WORK + '/enterprise/'], ['Developer', 'API overview', WORK + '/api/'], ['Business', 'Data', DATA + '/']]) {
        await page.goto(NEWS + '/fynx');
        await page.tap(TOGGLE);
        await page.locator('#fynx-suite-menu .row', {hasText: section}).tap();
        await page.waitForTimeout(350);
        await page.locator('#fynx-suite-menu .place').filter({has: page.locator('b', {hasText: new RegExp('^' + place + '$')})}).tap();
        await page.waitForURL(url);
        assert.equal(context.pages().length, 1);
      }
      for (const [tab, url] of [['API', WORK + '/api/'], ['Enterprise', WORK + '/enterprise/'], ['Data', DATA + '/'], ['FYNX', WORK + '/fynx']]) {
        await page.locator('.fynx-family a', {hasText: tab}).first().tap();
        await page.waitForURL(url);
      }
      // A link within the page closes the menu and goes to its section.
      await page.goto(WORK + '/enterprise/');
      await page.tap(TOGGLE);
      await page.locator('#fynx-suite-menu .place', {hasText: 'Solutions'}).first().tap();
      await page.waitForFunction(() => location.hash === '#solutions' && scrollY > 400);
      assert.equal(await page.locator('#fynx-suite-menu dialog[open]').count(), 0);
      assert.deepEqual(problems, [], name);
      await context.close();
    }
    console.log('Shared menu passed on FYNX, Enterprise, API and Data in ' + (safari ? 'WebKit.' : 'Chromium.'));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
