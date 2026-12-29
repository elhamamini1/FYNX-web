'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path'), fs = require('node:fs');
const {chromium, webkit} = require('playwright-core');
const origin = 'http://127.0.0.1:4018', root = path.resolve(__dirname,'..');
const capture = process.env.GUIDE_CAPTURE;
const online = process.env.GUIDE_LIVE === '1';
const engines = [[chromium,1365,process.env.FYNX_CHROMIUM_PATH], [process.env.FYNX_WEBKIT_PATH ? webkit : chromium,375,process.env.FYNX_WEBKIT_PATH || process.env.FYNX_CHROMIUM_PATH]];
for (const [engine, width, executablePath] of engines) {
  test('Guide desks · ' + engine.name() + ' · ' + width + 'px' + (online ? ' · public feed' : ''), async () => {
    const browser = await engine.launch({executablePath});
    try {
      const phone = width < 600, failures = [];
      const page = await browser.newPage({viewport:{width,height:830}, serviceWorkers:'block', isMobile:phone, hasTouch:phone,
        ...(phone ? {userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1'} : {})});
      page.setDefaultTimeout(15000);
      page.on('pageerror', error => failures.push(String(error)));
      await page.route('**/*', async r => {
        const u = new URL(r.request().url());
        if (!online && u.pathname === '/research/data/index.json') {
          return r.fulfill({json:{reports:['monthly-strategy','closing-note'].map((product,i) => ({
            id:product + '/2026-01-0' + (i + 1), product, publishedAt:new Date(Date.now() - 50000).toISOString(),
            symbols:[], sectors:[], open:!i, status:'published', headline:'Test ' + product
          }))}});
        }
        if (u.origin !== origin) return r.abort();
        if (u.pathname === '/api/market-feed') {
          if (online) {
            const res = await r.fetch({url:'https://us-central1-fynx-c7a28.cloudfunctions.net/webMarketFeed'+u.search, timeout:14000});
            return r.fulfill({response:res});
          }
          const edition = u.searchParams.get('edition'), category = u.searchParams.get('category');
          if (category === 'forex') return r.fulfill({status:503,body:'offline'});
          const items = Array.from({length:6}, (_, i) => ({
            title:'Fixture ' + category + ' ' + i + (category === 'stocks' && i === 0 ? ' NVDA' : ''), source:'Test publisher', articleId:(category === 'crypto' ? 'b' : 'a').repeat(63)+i,
            publishedAt:new Date(Date.now() - 60000 - i * 1000).toISOString(), url:'https://example.org/'+category+'/'+i
          }));
          return r.fulfill({json:{items, category, edition, fetchedAt:new Date().toISOString(), stale:category === 'crypto'}});
        }
        const target = path.resolve(root,'.'+u.pathname+(/^\/(advisor|briefings)$/.test(u.pathname)?'.html':''));
        if (!target.startsWith(root+path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) return r.abort();
        return r.fulfill({path:target});
      });
      const checkLayout = async name => {
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(overflow <= 1, name + ' horizontal overflow ' + overflow);
        if (capture) {
          await page.evaluate(() => { window.scrollTo(0,0); document.activeElement?.blur(); });
          if (online || name.endsWith('-dark')) {
            await page.screenshot({path:path.join(capture, name+'-'+width+'.png'), fullPage:true});
            await page.screenshot({path:path.join(capture, name+'-'+width+'-top.png')});
          }
        }
      };
      await page.goto(origin + '/advisor?guide=fees');
      assert.equal(await page.locator('#ad-title').textContent(),'Fees and service');
      assert.equal(await page.locator('#ad-agenda li').count(),6);
      await page.locator('#ad-time').selectOption('60');
      await page.locator('#ad-guide').selectOption('risk');
      await page.locator('#ad-pick input').first().uncheck();
      assert.equal(await page.locator('#ad-agenda li').count(),5);
      await page.locator('#ad-clients').fill('120');
      assert.match(await page.locator('#ad-result').innerText(), /over budget/);
      await checkLayout('advisor');
      if (engine === chromium) {
        const [file] = await Promise.all([page.waitForEvent('download'),page.locator('#ad-download').click()]);
        const text = fs.readFileSync(await file.path(), 'utf8');
        assert.match(text,/Portfolio review/);
        assert.doesNotMatch(text,/What has changed in the household/);
        await page.emulateMedia({media:'print'});
        assert.equal(await page.locator('#capacity').isVisible(),false);
        assert.equal(await page.locator('#ad-paper').isVisible(),true);
        await page.emulateMedia({media:'screen'});
      }
      await page.locator('#ad-clients').fill('');
      assert.match(await page.locator('#ad-result').innerText(), /whole number/);
      const checked = await page.locator('#ad-pick input:checked').count();
      for (let i = 0; i < checked; i++) {
        await page.locator('#ad-pick input:checked').first().uncheck();
      }
      assert.ok(await page.locator('#ad-download').isDisabled());
      await page.locator('#ad-reset').click();
      assert.equal(await page.locator('#ad-agenda li').count(),6);
      await page.evaluate(() => localStorage.setItem('fynx_your_news_v1', JSON.stringify({version:1, topics:['stocks']})));
      if (!online) await page.addInitScript(() => {
        Object.defineProperty(window, 'speechSynthesis', {value:{
          getVoices:() => [{lang:'en-US', localService:true}], speak:u => { window.fixtureSpeech = u; },
          cancel:() => { window.fixtureSpeech = null; }
        }, configurable:true});
        Object.defineProperty(window, 'SpeechSynthesisUtterance', {value:class { constructor(text){ this.text = text; } }, configurable:true});
      });
      await page.goto(origin + '/briefings');
      await page.waitForSelector('#br-stories[aria-busy="false"]',{state:'attached',timeout:20000});
      assert.equal(await page.locator('#br-stories li').count(),5,await page.locator('#br-status').innerText());
      assert.match(await page.locator('#br-stories h3 a').first().getAttribute('href'),/^\/(news\/article\?id=|intelligence\/)/);
      assert.match(await page.locator('#br-stories p a').first().getAttribute('href'),/^https:\/\//);
      await checkLayout('briefings');
      await page.locator('#br-limit').selectOption('3');
      assert.equal(await page.locator('#br-stories li').count(),3);
      if (!online) {
        await page.waitForSelector('#br-reports li a');
        assert.match(await page.locator('#br-reports li a').first().innerText(), /closing-note/);
        await page.locator('#br-period [data-horizon=long]').click();
        assert.match(await page.locator('#br-reports li a').first().innerText(), /monthly-strategy/);
        await page.locator('#br-open-poll').click();
        await page.waitForSelector('#heVote a[href*="home"]');
        await page.locator('#br-listen').click();
        assert.match(await page.evaluate(() => window.fixtureSpeech?.text),/Fixture stocks/);
        await page.evaluate(() => window.fixtureSpeech.onend());
        assert.match(await page.locator('#br-audio').innerText(), /headline 2/);
        await page.locator('#br-desks [data-feed="crypto"]').click();
        assert.equal(await page.evaluate(() => window.fixtureSpeech), null);
        await page.waitForSelector('#br-stories[aria-busy="false"]',{state:'attached'});
        assert.match(await page.locator('#br-status').innerText(),/saved or partial/);
        assert.match(await page.locator('#br-stories').innerText(),/Fixture crypto/);
        assert.equal(await page.locator('#br-resources a').last().getAttribute('href'),'https://www.fynxfunded.com/trade/demo?m=HL%3ABTC');
        await page.locator('#br-desks [data-feed="forex"]').click();
        await page.waitForSelector('#br-stories[aria-busy="false"]',{state:'attached'});
        assert.equal(await page.locator('#br-stories li').count(),0);
        assert.ok(await page.locator('#br-empty').isVisible());
        await page.evaluate(() => {
          document.documentElement.dataset.theme = 'dark';
          window.FYNXYourNews.setCompanies(['NVDA']);
        });
        await page.locator('#br-desks [data-feed="personal"]').click();
        await page.waitForSelector('#br-stories[aria-busy="false"]',{state:'attached'});
        assert.equal(await page.locator('#br-stories .br-practice').first().getAttribute('href'),'https://www.fynxfunded.com/trade/demo?m=HL%3Axyz%3ANVDA');
        assert.equal(await page.locator('#br-stories .br-practice').count(),1);
        await checkLayout('briefings-dark');
        await page.evaluate(() => {
          window.FYNXYourNews.setCompanies([]);
          window.FYNXYourNews.setTopics([]);
        });
        assert.equal(await page.locator('#br-stories li').count(),0);
        assert.match(await page.locator('#br-status').innerText(), /Add topics/);
        if (engine === chromium) {
          const [calendar] = await Promise.all([page.waitForEvent('download'),page.locator('#br-calendar').click()]);
          assert.match(fs.readFileSync(await calendar.path(),'utf8'), /RRULE:FREQ=WEEKLY/);
        }
      }
      assert.deepEqual(failures, []);
    } finally { await browser.close(); }
  });
}
