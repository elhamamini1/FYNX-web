// Run with FYNX_BASE_URL pointed at the local site. Fixture values never enter a real account.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = new URL(process.env.FYNX_BASE_URL || 'http://127.0.0.1:47198');
assert.ok(['localhost','127.0.0.1'].includes(base.hostname));
async function run(){
  const browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH });
  try{
    for (const width of [320,390,1365]){
      const page=await browser.newPage({viewport:{width,height:880}});
      page.setDefaultTimeout(10000);
      const errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      await page.goto(new URL('/tools/portfolio-tracker.html',base).href,{waitUntil:'domcontentloaded'});
      await page.click('[data-expand]');
      const panel=page.locator('[data-exposure]');
      await panel.locator('[name=accounts]').fill('My account,X,50\nSecond,FUND,50');
      await panel.locator('[data-kind=funds]').setInputFiles({name:'funds.csv',mimeType:'text/csv',buffer:Buffer.from('fund,symbol,weight_pct\nFUND,X,30\nFUND,Y,40')});
      await page.waitForFunction(()=>document.querySelector('[name=funds]').value.includes('FUND,X,30'));
      await panel.locator('[name=models]').fill('One,X,100\nTwo,FUND,100');
      await panel.locator('[name=brand]').fill('Test <img src=x onerror=alert(1)>');
      await panel.locator('summary').filter({hasText:'Historical comparison'}).click();
      await panel.locator('[name=returns]').fill('2020-01,X,20\n2020-01,FUND,0\n2020-02,X,-20\n2020-02,FUND,0');
      await panel.locator('[name=benchmark]').fill('Mixed,FUND,100');
      const analyze=panel.locator('button[type=submit]');
      await analyze.click();
      assert.match(await panel.locator('[data-status]').innerText(),/duplicate accounts/);
      await panel.locator('[name=reviewed]').check();
      await analyze.click();
      assert.match(await panel.locator('[data-status]').innerText(),/comparison ready/);
      assert.match(await panel.locator('[data-matrix]').innerText(),/\$65\.00/);
      assert.match(await panel.locator('[data-matrix]').innerText(),/\$15\.00/);
      assert.match(await panel.locator('[data-proposal]').innerText(),/−?1\.00%/);
      assert.equal(await panel.locator('[data-proposal] img').count(),0);
      await panel.locator('[data-series]').selectOption('1');
      assert.equal(await panel.locator('[data-history] svg[role=img]').count(),1);
      await panel.locator('[data-history] summary').click();
      assert.match(await panel.locator('[data-history]').innerText(),/-1\.000 pp/);
      await panel.locator('[data-book]').selectOption('1');
      await panel.locator('[data-search]').fill('Y');
      assert.match(await panel.locator('[data-matrix]').innerText(),/-\$20\.00/);
      const [download] = await Promise.all([page.waitForEvent('download'),panel.locator('[data-export]').click()]);
      const report=fs.readFileSync(await download.path(),'utf8');
      assert.ok(report.includes('&lt;img')&&!report.includes('<img')&&report.includes('Linked contributions · TWO'));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Body overflows at '+width);
      assert.ok(await page.evaluate(()=>!JSON.stringify(localStorage).includes('Second,FUND')));
      if(process.env.FYNX_COMPARE_EVIDENCE)await panel.screenshot({path:process.env.FYNX_COMPARE_EVIDENCE+'/portfolio-'+width+'.png'});
      await panel.locator('[name=currentFee]').fill('1');
      assert.equal(await panel.locator('[data-proposal]').innerText(),'');
      await panel.locator('[type=reset]').click();
      assert.equal(await panel.locator('[name=accounts]').inputValue(),'');
      await page.fill('#portfolio-cash','125');
      await page.click('#cash-form button[type=submit]');
      await page.waitForFunction(()=>document.querySelector('#portfolio-output').innerText.includes('$125.00'));
      await analyze.click();
      assert.match(await panel.locator('[data-matrix]').innerText(),/USD.CASH/);
      await page.fill('#portfolio-cash','126');
      await page.click('#cash-form button[type=submit]');
      await page.waitForFunction(()=>document.querySelector('[data-status]').innerText.includes('portfolio changed'));
      assert.equal(await panel.locator('[data-proposal]').innerText(),'');
      assert.deepEqual(errors,[]);
      await page.close();
      console.log('Portfolio comparison passed at '+width+'px');
    }
  } finally{ await browser.close(); }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
