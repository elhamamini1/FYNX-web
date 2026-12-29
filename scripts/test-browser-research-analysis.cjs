// Run against the local research dev server. No login, remote AI or portfolio upload.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {chromium}=require('playwright');
const base=new URL(process.env.FYNX_BASE_URL||'http://127.0.0.1:47198');
assert.ok(['localhost','127.0.0.1'].includes(base.hostname));
async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{
    for(const width of [390,1365]){
      const page=await browser.newPage({viewport:{width,height:890}});
      const errors=[],requests=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.on('request',r=>requests.push(r.url()+' '+(r.postData()||'')));
      page.setDefaultTimeout(18000);
      await page.goto(new URL('/tools/financial-research-assistant.html',base).href,{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>document.querySelector('#assistant-context')?.innerText.includes('Annual period')&&document.querySelector('#storage-status')?.innerText.length);
      await page.locator('#chart-request').fill('Compare AAPL and MSFT revenue growth');
      await page.click('#chart-prompt button');
      const url=new URL(await page.locator('#chart-result a').getAttribute('href'),base);
      assert.equal(url.searchParams.get('symbols'),'AAPL,MSFT');
      assert.equal(url.searchParams.get('basis'),'growth');
      await page.click('#formulas summary');
      await page.selectOption('#formula-side','above');
      await page.fill('#formula-limit','10');
      await page.click('#formula-add');
      await page.locator('#formula-saved button').first().waitFor();
      await page.click('#formula-add');
      assert.equal(await page.locator('#formula-saved .actions').count(),1);
      assert.match(await page.innerText('#formula-saved'),/above 10/);
      assert.ok(await page.locator('#formula-out svg rect').count()>0);
      await page.click('#formula-out details summary');
      assert.ok(await page.locator('#formula-out a[href^="https://www.sec.gov/Archives/"]').count()>0);
      const [file]=await Promise.all([page.waitForEvent('download'),page.click('#formula-export')]);
      assert.match(fs.readFileSync(await file.path(),'utf8'),/SEC CIK 320193/);
      await page.click('#formula-out details summary');
      if(process.env.FYNX_COMPARE_EVIDENCE)await page.locator('#formulas').screenshot({path:process.env.FYNX_COMPARE_EVIDENCE+'/formula-'+width+'.png'});
      await page.setInputFiles('#formula-file',{name:'series.csv',mimeType:'text/csv',buffer:Buffer.from('date,a,b\n2022-12-31,5,2\n2023-12-31,2,0')});
      await page.waitForFunction(()=>document.getElementById('formula-out').innerText.includes('1 of 2 dates'));
      await page.click('#formula-clear');
      await page.click('#doc-review summary');
      await page.fill('#doc-text','private-marker-817\nLine about demand <img src=x onerror=alert(1)>\n\nAdditional demand');
      await page.fill('#doc-query','demand');
      assert.match(await page.innerText('#doc-output'),/Line 4/);
      assert.equal(await page.locator('#doc-output img').count(),0);
      await page.check('#doc-share');
      await page.click('#doc-clear');
      assert.equal(await page.innerText('#doc-output'),'');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.goto(new URL('/tools/portfolio-tracker.html',base).href,{waitUntil:'domcontentloaded'});
      await page.click('[data-expand]');
      await page.locator('[data-exposure] summary').first().click();
      await page.fill('[data-query]','ARKK');
      await page.click('[data-check]');
      const add=page.locator('[data-disclosure] button');
      await add.waitFor();
      assert.match(await page.innerText('[data-disclosure]'),/SEC report/);
      assert.equal(await page.inputValue('[name=funds]'),'');
      await add.click();
      assert.match(await page.inputValue('[name=funds]'),/^fund,symbol,weight_pct\nARKK,/);
      await page.uncheck('[name=include]');
      await page.fill('[name=accounts]','Local,ARKK,100');
      await page.check('[name=reviewed]');
      await page.click('[data-exposure] [type=submit]');
      assert.match(await page.innerText('[data-proposal]'),/Partial SEC holdings/);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.click('[data-exposure] [type=reset]');
      assert.equal(await page.inputValue('[name=funds]'),'');
      assert.equal(await page.innerText('[data-proposal]'),'');
      assert.ok(!requests.some(r=>r.includes('private-marker-817')||r.includes('Local,ARKK,100')));
      assert.deepEqual(errors,[]);
      await page.close();
      console.log('PASS · '+width+'px · live SEC inputs, comparison, formula, thresholds, export, local document and fund disclosure review');
    }
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
