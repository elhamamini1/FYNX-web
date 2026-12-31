'use strict';
// Run explicitly with node --test tests/investing/retirement-scope.browser.cjs
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const {chromium} = require('playwright-core');
const root = path.resolve(__dirname, '../..'), origin = 'http://127.0.0.1:8809';

for (const width of [320, 1360]) {
  test('retirement scope switches clear results and support keyboard selection at ' + width, async t => {
    const browser = await chromium.launch({executablePath: process.env.FYNX_CHROMIUM_PATH || chromium.executablePath()});
    t.after(() => browser.close());
    const page = await browser.newPage({viewport: {width, height: 850}, serviceWorkers: 'block'});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(6000);
    await page.route('**/*', route => {
      const u = new URL(route.request().url());
      if (u.origin !== origin) return route.abort();
      const file = path.resolve(root, '.' + u.pathname + (route.request().isNavigationRequest() ? '.html' : ''));
      if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.abort();
      return route.fulfill({path:file});
    });
    for (const [slug, id, value, unsupported] of [
      ['social-security','social','retirement',['survivor','family','disability','other']],
      ['required-withdrawals','rmd','owner',['inherited','spouse','plan','roth','other']]
    ]) {
      await page.goto(origin + '/tools/' + slug);
      const select = page.locator('#' + id + '-form select'), result = page.locator('#' + id + '-output');
      const noOverflow = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), slug + ' page overflow');
      await noOverflow();
      assert.equal(await result.innerText(), '');
      await select.focus();
      await select.press('m');
      assert.equal(await select.inputValue(), value);
      await result.locator('table').first().waitFor();
      await noOverflow();
      for (const option of unsupported) {
        await select.selectOption(option);
        assert.equal(await result.locator('table,button').count(), 0);
        assert.equal(await page.locator('#' + id + '-form button').isVisible(), false);
        await page.locator('#' + id + '-status a').waitFor();
        await noOverflow();
        await select.selectOption(value);
        await result.locator('table').first().waitFor();
      }
      await page.locator('#' + id + '-form input[name=birthYear]').fill('1960');
      await page.locator('#' + id + '-form button').click();
      await result.locator('table').first().waitFor();
    }
    assert.deepEqual(errors, []);
  });
}
