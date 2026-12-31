'use strict';
// Run with node --test scripts/test-compare-browser.cjs. Supply FYNX_WEBKIT_PATH
// to exercise the iPhone layout in WebKit, and FYNX_CHROMIUM_PATH for local Chrome.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {chromium, webkit, devices} = require('playwright-core');
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..'), origin = 'http://127.0.0.1:8809';
const cases = [
  ['desktop', chromium, {viewport: {width: 1360, height: 950}}, process.env.FYNX_CHROMIUM_PATH],
  ['iPhone', process.env.FYNX_WEBKIT_PATH ? webkit : chromium, devices['iPhone 13'], process.env.FYNX_WEBKIT_PATH || process.env.FYNX_CHROMIUM_PATH],
  ['narrow', chromium, {viewport: {width: 320, height: 720}}, process.env.FYNX_CHROMIUM_PATH]
];
for (const [name, engine, options, executablePath] of cases) {
  test('Compare · ' + engine.name() + ' · ' + name, async () => {
    const browser = await engine.launch({executablePath});
    try {
      const failures = [];
      const page = await browser.newPage({...options, serviceWorkers: 'block'});
      page.setDefaultTimeout(30000);
      page.on('pageerror', e => failures.push(e.message));
      await page.route('**/*', route => {
        const address = new URL(route.request().url());
        if (address.origin !== origin) return route.abort();
        const src = path.resolve(root, '.' + address.pathname + (address.pathname === '/compare' ? '.html' : ''));
        if (!src.startsWith(root + path.sep) || !fs.existsSync(src) || !fs.statSync(src).isFile()) return route.abort();
        return route.fulfill({path: src});
      });
      await page.clock.setFixedTime(new Date('2026-12-31T15:00:00Z'));
      await page.addInitScript(theme => {
        localStorage.setItem('fynx.consent.v1', JSON.stringify({v: 1, at: new Date().toISOString(), personalization: false, analytics: false}));
        localStorage.setItem('fynx_theme', theme);
      }, name === 'narrow' ? 'light' : 'dark');
      const expectText = async (selector, regex) => assert.match(await page.locator(selector).innerText(), regex);
      const sizeOK = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), page.url() + ' overflow');
      const navigate = async value => {
        if (name === 'desktop') await page.locator('.cmp-nav [href="?product=' + value + '"]').click();
        else await page.locator('.cmp-mobile select').selectOption(value);
        await sizeOK();
      };
      const button = name => page.getByRole('button', {name, exact: true});
      const amount = page.locator('.cmp-common input').first();
      // Test the actual home widget with neither the comparison app nor any data transport.
      await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><main id="fynx-main"><section id="home-compare"></section></main>');
      await page.addStyleTag({path: path.join(root, 'assets/css/home-compare.css')});
      for (const file of ['compare-rates', 'home-compare']) await page.addScriptTag({path: path.join(root, 'assets/js', file + '.js')});
      await sizeOK();
      await expectText('#home-compare .hc-links', /4.70% APY/);
      await page.locator('#home-compare select').selectOption('Protect my family');
      await page.locator('#home-compare summary').click();
      await page.locator('#home-compare a[href="/compare?product=pet"]').waitFor();
      await sizeOK();
      await page.locator('#home-compare select').selectOption('Start investing');
      assert.equal(await page.locator('#home-compare a[href="https://www.fynxfunded.com/trade/demo"]').count(), 1);
      await sizeOK();
      await page.goto(origin + '/compare', {waitUntil: 'domcontentloaded'});
      await amount.fill('10000');
      await expectText('.cmp-result', /35.00 higher/);
      await sizeOK();
      if (process.env.COMPARE_CAPTURE) await page.screenshot({path: path.join(process.env.COMPARE_CAPTURE, 'compare-' + name + '.png'), scale: 'css', fullPage: true});
      await button('Save to browser').click();
      await button('Reset inputs').click();
      await button('Reopen saved').click();
      await expectText('.cmp-result', /35.00 higher/);
      await amount.fill('-1');
      await expectText('.cmp-result', /Complete/);
      await navigate('cd');
      await amount.fill('2100');
      await expectText('.cmp-warnings', /Sallie/);
      await page.locator('.cmp-common input').last().fill('12');
      assert.equal(await page.locator('.cmp-fields input').first().inputValue(), '');
      await page.locator('.cmp-rates summary').click();
      await sizeOK();
      await button('Use Bask Bank 12 months in column A').click();
      await amount.fill('2500');
      await expectText('.cmp-result', /3.75 higher/);
      await page.locator('.cmp-provider select').last().selectOption('custom');
      await expectText('.cmp-result', /Complete/);
      for (const id of ['money-market', 'cards', 'personal', 'checking', 'auto', 'mortgage', 'student', 'life', 'debt', 'tax', 'credit', 'home', 'renters', 'pet', 'travel', 'warranty', 'insurance', 'brokers']) {
        await navigate(id);
        for (const field of await page.locator('.cmp-form input').all()) if (await field.inputValue() === '') await field.fill('15');
        await sizeOK();
        await expectText('.cmp-result', /Equal|higher|lower/);
        if (id === 'debt') {
          await amount.fill('12000');
          await expectText('.cmp-warnings', /fall short/);
          await expectText('.cmp-result', /Check the repayment/);
          await amount.fill('15');
          await button('Save to browser').click();
          await button('Reset inputs').click();
          await button('Reopen saved').click();
          assert.equal(await amount.inputValue(), '15');
        }
        if (id === 'mortgage') await page.locator('.cmp-benchmark').filter({hasText: /Saved data/}).waitFor();
      }
      await page.goBack();
      assert.ok(page.url().includes('?product=insurance'));
      await navigate('payments');
      const directory = page.locator('#provider-directory');
      await directory.locator('summary').click();
      await expectText('#provider-directory [role="status"]', /6 of 71/);
      await button('More profiles').click();
      await expectText('#provider-directory [role="status"]', /12 of 71/);
      await directory.locator('input').fill('missing profile');
      await expectText('#provider-directory [role="status"]', /No profiles match/);
      assert.equal(await button('More profiles').count(), 0);
      await button('Clear filters').click();
      await page.getByLabel('Product type', {exact: true}).selectOption('payments');
      await page.getByLabel('Sort profiles', {exact: true}).selectOption('date');
      await expectText('#provider-directory [role="status"]', /2 of 2/);
      await sizeOK();
      if (process.env.COMPARE_DIRECTORY_CAPTURE) {
        if (name === 'desktop') await page.evaluate(() => window.scrollTo(0, 0));
        else await directory.locator('[role="status"]').evaluate(el => el.scrollIntoView({block: 'start'}));
        await page.screenshot({path: path.join(process.env.COMPARE_DIRECTORY_CAPTURE, 'directory-' + name + '.png'), scale: 'css'});
      }
      await button('Use A · Stripe · Payment processors').click();
      assert.equal(await page.locator('.cmp-provider select').first().inputValue(), 'stripe');
      await directory.locator('summary').click();
      await button('Use B · Square · Payment processors').click();
      assert.equal(await page.locator('.cmp-provider select').last().inputValue(), 'square');
      for (const [index, value] of ['10000', '100', '2.9', '0.30', '0', '3.3', '0.30', '0'].entries()) {
        await page.locator('.cmp-form input').nth(index).fill(value);
      }
      await expectText('.cmp-result', /40.00 lower/);
      await sizeOK();
      await button('Save to browser').click();
      await button('Reset inputs').click();
      await button('Reopen saved').click();
      await expectText('.cmp-result', /40.00 lower/);
      if (process.env.COMPARE_DIRECTORY_CAPTURE) {
        await page.locator('#desk-tool').evaluate(el => el.scrollIntoView({block: 'start'}));
        await page.screenshot({path: path.join(process.env.COMPARE_DIRECTORY_CAPTURE, 'payments-' + name + '.png'), scale: 'css'});
      }
      await directory.locator('summary').click();
      page.once('dialog', dialog => dialog.dismiss());
      await button('Use A · Square · Payment processors').click();
      assert.equal(await page.locator('.cmp-provider select').first().inputValue(), 'stripe');
      await directory.locator('summary').click();
      for (const id of ['business', 'business-banking', 'software', 'platforms', 'ira', 'robo', 'wealth', 'advisors', 'wallets', 'exchanges']) {
        await navigate(id);
        for (const field of await page.locator('.cmp-form input').all()) if (await field.inputValue() === '') await field.fill('1');
        if (['robo', 'wealth', 'advisors'].includes(id)) {
          await expectText('.cmp-result', /minimum is unmet/);
          await amount.fill('500000');
        }
        await expectText('.cmp-result', /Equal|higher|lower/);
        await sizeOK();
      }
      // The old form loses focus during a same-page switch. Its blur handler
      // must never read APY inputs from a non-deposit comparison.
      await page.locator('.cmp-form input').first().focus();
      await page.evaluate(() => document.querySelector('.cmp-nav [href="?product=savings"]').click());
      await expectText('.cmp-title', /Savings accounts/);
      // Exercise the real My Money store with a local stand-in for its sync transport.
      await page.evaluate(() => {
        const users = new Map(), subscribers = new Set();
        const records = () => users.get(window.FynxIdentity.uid) || [];
        const sync = {uid: null, pending: [], conflicts: [], records, record: (_, id) => records().find(r => r.id === id)};
        window.FynxAccountSync = {
          sync, subscribe(fn) { subscribers.add(fn); fn(); },
          async saveMany(changes) {
            const updated = new Map(records().map(r => [r.id, r]));
            for (const row of changes) updated.set(row.id, row);
            users.set(sync.uid, [...updated.values()]);
            subscribers.forEach(fn => fn());
          }
        };
        window.compareUser = uid => {
          if (uid && !users.has(uid)) users.set(uid, [{id: 'money.settings', data: {items: [{id: 'default', currency: 'USD'}]}},
            ...(uid === 'first' ? [{id: 'money.assets', data: {items: [{id: 'cash', kind: 'cash', name: 'Trip', value: 7250}]}}] : [])]);
          sync.uid = uid;
          window.FynxIdentity = {uid};
          window.dispatchEvent(new Event('fynx:identity'));
          subscribers.forEach(fn => fn());
          window.dispatchEvent(new Event('fynx:account-sync'));
        };
        window.compareUser('first');
      });
      assert.equal(await amount.inputValue(), '');
      assert.equal(await button('Reopen saved').count(), 0);
      await button('Use a saved balance from My Money').click();
      await page.locator('.cmp-personal select').selectOption('0');
      assert.equal(await amount.inputValue(), '7250');
      await button('Save to account').click();
      await button('Reopen saved').waitFor();
      await page.evaluate(() => window.compareUser('second'));
      assert.equal(await amount.inputValue(), '');
      assert.equal(await button('Reopen saved').count(), 0);
      await page.evaluate(() => window.compareUser('first'));
      await button('Reopen saved').click();
      assert.equal(await amount.inputValue(), '7250');
      await page.evaluate(() => window.compareUser(null));
      assert.equal(await amount.inputValue(), '');
      await button('Reopen saved').click();
      assert.equal(await amount.inputValue(), '10000');
      assert.ok(!page.url().includes('10000'));
      await page.clock.setFixedTime(new Date('2027-01-10T06:00:00Z'));
      await page.reload({waitUntil: 'domcontentloaded'});
      await button('Reopen saved').click();
      assert.equal(await page.locator('.cmp-fields input').first().inputValue(), '');
      assert.doesNotMatch(await page.locator('#desk-tool').innerText(), /3.75% APY/);
      assert.deepEqual(failures, []);
    } finally { await browser.close(); }
  });
}
