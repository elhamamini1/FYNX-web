'use strict';
// Serve only this checkout's public files. Block external traffic and account calls.
const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..'), origin = 'http://127.0.0.1:8909';
const output = path.join(root, 'output/playwright/calculators');
const changed = {
  growth: ['cost','0',/21\.00%/], dca: ['fee','200',/Average cost/],
  salary: ['weeks','0',/52,000/], liquidity: ['assets','-1',/70,000/],
  discount: ['years','2.5',/1,000/], profitability: ['sales','0',/15\.00%/],
  enterprise: ['cash','2000',/1,180/]
};
async function run() {
  const browser = await chromium.launch({executablePath:process.env.FYNX_CHROMIUM_PATH});
  try {
    fs.mkdirSync(output, {recursive:true});
    const page = await browser.newPage({serviceWorkers:'block'});
    const failures = [];
    page.setDefaultTimeout(10000);
    page.on('pageerror', error => failures.push([page.url(), error.message]));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin || !/^\/(assets\/|tools\/|corporate-finance\/|personal-finance\/|markets\/|news\/|calculator$|[\w.-]+\.(js|css|ico|png|svg)$)/.test(url.pathname)) return route.abort();
      let file = path.resolve(root, '.' + url.pathname);
      if (!path.extname(file)) file += '.html';
      if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.abort();
      return route.fulfill({path:file});
    });
    for (const width of [1360,390,320]) {
      await page.setViewportSize({width,height:920});
      async function fits(name) {
        await page.evaluate(() => document.fonts.ready);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(overflow <= 1, name + ' overflow by ' + overflow + 'px at ' + width);
      }
      await page.goto(origin + '/calculator', {waitUntil:'domcontentloaded'});
      const directory = page.locator('#financeShortcuts');
      const links = await directory.locator('a').evaluateAll(list => list.map(a=>a.getAttribute('href')));
      assert.equal(links.length,33);
      await page.locator('#searchInput').fill('dollar cost averaging');
      assert.equal(await directory.locator('a:visible').count(),1);
      await fits('directory');
      await page.locator('#clearSearch').click();
      await directory.locator('summary').click();
      await fits('expanded directory');
      if (width === 1360) await directory.screenshot({path:path.join(output,'directory.png')});
      const seen = new Set();
      for (const url of links) {
        const [,id] = url.split('#');
        if (width !== 1360 && !changed[id] && !['calc-gains','simple-interest','operating','cd-ladder'].includes(id)) continue;
        const response = await page.goto(origin + url,{waitUntil:'domcontentloaded'});
        if (response) assert.equal(response.status(),200,url);
        const block = id?.startsWith('calc-') ? page.locator(id === 'calc-gains' ? '[data-tax-calculators]' : '#ptCalc') :
          id ? page.locator('#'+id) : page.locator('h1').first();
        await block.waitFor({state:'visible'});
        if (id === 'simple-interest') {
          assert.equal(await block.locator('select[name=comp]').inputValue(), 'maturity');
          await block.locator('input[name=months]').fill('24');
          assert.match(await block.locator('.mn-figures').textContent(), /10,800/);
          assert.equal(await page.evaluate(() => localStorage.getItem('fynx_money_calc_deposit')), null);
          await fits(id);
        } else if (id === 'cd-ladder') {
          const dates = block.locator('[role=status] tbody tr');
          const months = block.locator('form [aria-label="Months"]');
          await block.locator('input[name=start]').fill('2024-01-31');
          await months.first().fill('1.5');
          assert.equal(await dates.count(),0);
          await months.first().fill('1');
          assert.match(await dates.first().textContent(), /Feb 29, 2024/);
          await months.nth(1).fill('1');
          assert.equal(await dates.count(),2);
          assert.match(await dates.first().textContent(), /6,666.67/);
          await block.getByRole('button',{name:'Add a CD'}).click();
          assert.equal(await dates.count(),0);
          await block.getByRole('button',{name:'Remove this row'}).last().click();
          assert.equal(await dates.count(),2);
          const downloaded = page.waitForEvent('download');
          await block.getByRole('button',{name:'Download individual CDs as CSV'}).click();
          const csv = fs.readFileSync(await (await downloaded).path(), 'utf8').trim().split(/\r?\n/);
          assert.equal(csv.length,4);
          assert.equal(csv.slice(1).reduce((sum, line) => sum + Math.round(Number(line.split(',')[5]) * 100), 0), 1000000);
          await fits(id);
          if (width !== 320) await block.screenshot({path:path.join(output, id+'-'+width+'.png')});
        } else if (id === 'operating') {
          await block.locator('input[name=fixed]').fill('120001');
          assert.match(await block.locator('.mn-figures').textContent(),/7,501 units/);
          await fits(id);
        } else if (id === 'calc-gains') {
          const field = key => block.locator('[name='+key+']');
          await field('year').selectOption('2025');
          await block.locator('.tx-error').waitFor();
          await field('sold').fill('2025-12-01');
          assert.match(await block.locator('.tx-headline').textContent(), /2025 US federal/);
          await field('jurisdiction').selectOption('other');
          assert.equal(await block.locator('.tx-headline').count(),0);
          await field('jurisdiction').selectOption('us-federal');
          await field('jurisdiction').blur();
          await fits('tax calculator');
          if (width === 1360) await block.screenshot({path:path.join(output,'gains.png')});
        } else if (id?.startsWith('calc-')) {
          await page.waitForFunction(key=>document.getElementById('ptCalc')?.value===key,id.slice(5));
          await page.getByRole('button',{name:'Fill example inputs'}).click();
        } else if (changed[id]) {
          const [key, bad, expected] = changed[id];
          const field = block.locator('form [name='+key+']').first();
          const initial = await field.inputValue();
          const figures = block.locator('.mn-figures');
          assert.match(await figures.textContent(), expected);
          await field.fill(bad);
          await figures.waitFor({state:'detached'});
          await field.fill(initial);
          await field.blur();
          assert.match(await figures.textContent(), expected);
          await fits(id);
          if ((width === 1360 || width === 390) && ['dca','salary','profitability'].includes(id)) {
            await block.screenshot({path:path.join(output,id+'-'+width+'.png')});
          }
          seen.add(id);
        }
      }
      assert.equal(seen.size,Object.keys(changed).length);
      console.log('Calculator directory, eight sections and tax year controls passed at '+width+'px.');
    }
    assert.deepEqual(failures, []);
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
