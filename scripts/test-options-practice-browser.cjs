'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path'), fs = require('node:fs');
const {chromium, webkit} = require('playwright-core');
const origin = 'http://127.0.0.1:4018', root = path.resolve(__dirname,'..');
const capture = process.env.GUIDE_CAPTURE;
const snapshot = process.env.OPTIONS_CAPTURE, expiry = new Date(Date.now() + 4 * 86400000).toISOString().split('T')[0];
const engines = [[chromium,1365,process.env.FYNX_CHROMIUM_PATH], [process.env.FYNX_WEBKIT_PATH ? webkit : chromium,375,process.env.FYNX_WEBKIT_PATH || process.env.FYNX_CHROMIUM_PATH]];
for (const [engine, width, executablePath] of engines) {
  test('Options practice · ' + engine.name() + ' · ' + width + 'px' + (snapshot ? ' · public chain' : ''), async () => {
    const browser = await engine.launch({executablePath});
    try {
      const phone = width < 600, failures = [];
      const page = await browser.newPage({viewport:{width,height:830}, serviceWorkers:'block', isMobile:phone, hasTouch:phone,
        ...(phone ? {userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1'} : {})});
      page.setDefaultTimeout(15000);
      page.on('pageerror', error => failures.push(String(error)));
      await page.route('**/*', async r => {
        const u = new URL(r.request().url());
        if (u.pathname.endsWith('/terminal-data/options.json')) {
          const asOf = new Date(Date.now()-1800000).toISOString();
          const data = snapshot ? JSON.parse(fs.readFileSync(snapshot,'utf8')) : {
            generatedAt:asOf,underlyings:{SPY:{symbol:'SPY',price:100,status:'fresh',asOf,
              expiries:[{date:expiry,dte:4,chain:[{strike:100,call:{bid:1,ask:1.2},put:{bid:2,ask:2.2}}]}]}}
          };
          return r.fulfill({json:data,headers:{'access-control-allow-origin':'*'}});
        }
        if (u.origin !== origin) return r.abort();
        const target = path.resolve(root,'.'+u.pathname+(u.pathname === '/markets/options-activity'?'.html':''));
        if (!target.startsWith(root+path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) return r.abort();
        return r.fulfill({path:target});
      });
      await page.goto(origin+'/markets/options-activity#practice',{waitUntil:'domcontentloaded'});
      const ticket = page.locator('#practice'), book = page.locator('#op-book');
      await ticket.locator('.op-primary').waitFor({timeout:6500}).catch(async e => {throw Error([e.message,failures,await ticket.innerText()].join(' '));});
      await page.locator('#op-type').selectOption('Put');
      await page.fill('#op-qty','2');
      if (!snapshot) assert.match(await ticket.innerText(),/440.00/);
      await ticket.locator('.op-primary').click();
      assert.match(await book.innerText(),/Cboe ask/);
      await page.reload({waitUntil:'domcontentloaded'});
      await book.getByText(/Cboe bid/).waitFor();
      await book.getByText('Practice close').click();
      assert.match(await book.innerText(),/Practice P\/L/);
      if (!snapshot) assert.match(await book.innerText(),/40.00/);
      await ticket.getByText('Enter a manual scenario').click();
      await page.fill('#op-date',expiry);
      await page.fill('#op-manual-strike','97.5');
      await page.fill('#op-premium','0.3');
      await ticket.locator('.op-primary').click();
      await book.locator('input').fill('0');
      assert.ok(await ticket.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      if (capture) await ticket.screenshot({path:path.join(capture,'options-'+width+'.png')});
      await book.getByText('Practice close').click();
      assert.match(await book.innerText(),/Closed positions · 2/);
      assert.deepEqual(failures,[]);
    } finally { await browser.close(); }
  });
}
