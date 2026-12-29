'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path'), fs = require('node:fs');
const {chromium, webkit} = require('playwright-core');
const origin = 'http://127.0.0.1:4018', root = path.resolve(__dirname,'..');
const capture = process.env.GUIDE_CAPTURE;
const engines = [[chromium,1365,process.env.FYNX_CHROMIUM_PATH], [process.env.FYNX_WEBKIT_PATH ? webkit : chromium,375,process.env.FYNX_WEBKIT_PATH || process.env.FYNX_CHROMIUM_PATH]];
for (const [engine, width, executablePath] of engines) {
  test('Glossary quiz · ' + engine.name() + ' · ' + width + 'px', async () => {
    const browser = await engine.launch({executablePath});
    try {
      const phone = width < 600, failures = [];
      const page = await browser.newPage({viewport:{width,height:830}, serviceWorkers:'block', isMobile:phone, hasTouch:phone,
        ...(phone ? {userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1'} : {})});
      page.setDefaultTimeout(15000);
      page.on('pageerror', error => failures.push(String(error)));
      await page.route('**/*', async r => {
        const u = new URL(r.request().url());
        if (u.origin !== origin) return r.abort();
        const target = path.resolve(root,'.'+u.pathname+(/glossary$/.test(u.pathname)?'.html':''));
        if (!target.startsWith(root+path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) return r.abort();
        return r.fulfill({path:target});
      });
      await page.goto(origin+'/trading-glossary#glossary-quiz',{waitUntil:'domcontentloaded'});
      const quiz = page.locator('#glossary-quiz');
      await quiz.waitFor();
      const checkLayout = async () => {
        assert.ok(await quiz.evaluate(el=>el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth + 1));
      };
      await checkLayout();
      await page.selectOption('#gq-deck','Options');
      await page.selectOption('#gq-size','1');
      await page.click('#gq-start');
      await page.locator('.gq-answers button').first().click();
      assert.match(await page.locator('#gq-round a').first().getAttribute('href'),/^\/learn\/options-glossary#term-/);
      await checkLayout();
      if (capture) await quiz.screenshot({path:path.join(capture,'quiz-'+width+'.png')});
      await page.getByRole('button',{name:'See results'}).click();
      await quiz.getByRole('button',{name:'Choose a deck'}).click();
      await page.getByRole('button',{name:'Quiz this deck'}).click();
      assert.equal(await page.locator('.gq-answers button').count(),4);
      await checkLayout();
      assert.deepEqual(failures,[]);
    } finally { await browser.close(); }
  });
}
