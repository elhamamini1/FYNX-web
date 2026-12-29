'use strict';
// Exercise the real header, the compact drawer, and the iPhone navigation path.
// No remote data, accounts or credentials.
const {chromium,devices} = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const origin = 'https://fynxnews.com';
const fixtures = [
  {label:'Desktop', width:1440, height:900, input:'.fw-start form input'},
  {label:'Compact', width:360, height:740, button:'.fw-find', input:'#fw-dialog input'},
  {label:'iPhone layout', width:390, height:844, button:'#phone-header #mobileMenuBtn', input:'#phone-menu .terminal-header-search input', userAgent:devices['iPhone 13'].userAgent}
];
async function run(browser,{label,width,height,button,input,userAgent}) {
  const page = await browser.newPage({viewport:{width,height},userAgent});
  page.setDefaultTimeout(5000);
  const requests = [];
  const profileRequests = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const file = path.join(root,url.pathname === '/' ? 'index.html' : url.pathname);
    if (url.pathname.endsWith('/webResearchData') && url.searchParams.get('action') === 'directory') {
      requests.push(url.search);
      return route.fulfill({json:{companies:[{symbol:'RXA, RXB',name:'Example Search Holdings'},{symbol:'FAKE?X',name:'Invalid Co'}]}});
    }
    if (url.pathname.endsWith('/news-search-index.json')) return route.fulfill({json:{reports:[
      ['2026-01-12','NVDA report','https://example.org/market','en','markets']
    ]}});
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/assets/data/billionaires-search.json') {
      profileRequests.push(url.search);
      return route.fulfill({json:{people:[
        {name:'Jensen Huang',slug:'jensen-huang',business:'Nvidia',bio:'Profile fixture'},
        {name:'Amancio Ortega',slug:'amancio-ortega',business:'Inditex'},
        {name:'Broken link',slug:'../outside',business:'Inditex'}
      ]}});
    }
    if (url.pathname.startsWith('/billionaires/')) return route.fulfill({contentType:'text/html',body:'<p>Destination</p>'});
    if (['/company','/news/search','/explore','/tools/fair-value'].includes(url.pathname))
      return route.fulfill({contentType:'text/html',body:'<p>Destination</p>'});
    if (file.startsWith(root+path.sep) && /\.(js|css|json|html)$/.test(file) && fs.existsSync(file))
      return route.fulfill({path:file});
    return route.abort();
  });
  const box = page.locator(input);
  const panel = page.locator('.fx-search-panel:visible');
  const link = (href) => panel.locator('a[href="'+href+'"]');
  async function enter(q) {
    await page.goto(origin);
    if (button) await page.locator(button).click();
    await box.fill(q);
    await panel.waitFor();
  }
  try {
    await enter('NVDA');
    await link('/company?symbol=NVDA').waitFor();
    await link('/tools/fair-value?symbol=NVDA').waitFor();
    await link('/company?symbol=NVDA#annual').waitFor();
    await link('/tools/symbol-news?q=NVDA').waitFor();
    await link('/news/search?q=NVDA').waitFor();
    await panel.getByText('NVDA report').waitFor();
    assert.equal(await panel.evaluate(p => p.scrollWidth <= p.clientWidth + 1),true,label+' horizontal overflow');
    await box.press('ArrowDown');
    assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('href')), '/company?symbol=NVDA');
    await page.keyboard.press('Escape');
    assert.equal(await panel.count(),0);
    assert.equal(await box.evaluate(b => b===document.activeElement),true);
    await box.fill('Nvidia');
    await link('/company?symbol=NVDA').waitFor();
    await box.press('Enter');
    await page.waitForURL(origin+'/company?symbol=NVDA');
    if (!button) {
      await enter('Example Search');
      await link('/company?symbol=RXB').waitFor();
      await box.fill('rxb');
      await box.press('Enter');
      await page.waitForURL(origin+'/company?symbol=RXB');
      assert.deepEqual(requests,['?action=directory']);
      await enter('Warren Buffett');
      await link('/news/buffett').waitFor();
      await box.fill('Jensen Huang');
      await panel.getByText('Jensen Huang',{exact:true}).waitFor();
      await box.fill('Japan');
      await link('/news/country-japan').waitFor();
      await box.fill('AI');
      await link('/news/artificial-intelligence').waitFor();
      for (const [q,href] of [
        ['Portfolio notebook','/research/notebook'], ['Global risk','/research/global-risk'],
        ['Widgets','/tools/widgets'], ['Company research','/company'], ['Company Intelligence','/company'],
        ['Investment thesis','/research/notebook'],['Country intelligence','/research/global-risk']
      ]) {
        await box.fill(q);
        await link(href).waitFor();
      }
      await box.fill('Company research');
      await box.press('Enter');
      await page.waitForURL(origin+'/company');
      await enter('margin');
      await link('/tools/margin').waitFor();
      await box.press('Enter');
      await page.waitForURL(origin+'/explore?q=margin');
      await enter('no matching result');
      await box.press('Enter');
      await page.waitForURL(origin+'/news/search?q=no%20matching%20result');
      await enter('$nvda fair value');
      await box.press('Enter');
      await page.waitForURL(origin+'/tools/fair-value?symbol=NVDA');
    }
    await enter('billionaire');
    await link('/billionaires/').waitFor();
    await link('/news/billionaires').waitFor();
    await box.press('Enter');
    await page.waitForURL(origin+'/billionaires/');
    await enter('Inditex');
    await link('/billionaires/?person=amancio-ortega').waitFor();
    assert.equal(await panel.locator('a[href*="outside"]').count(),0);
    await box.fill('Jensen Huang net worth');
    await link('/billionaires/jensen-huang/').waitFor();
    await box.press('Enter');
    await page.waitForURL(origin+'/billionaires/jensen-huang/');
    assert.ok(profileRequests.length && profileRequests.every(s => !s), 'Profile searches must remain local');
    console.log(label+' search passed');
  } finally { await page.close(); }
}
(async()=>{
  const browser=await chromium.launch(process.env.CHROMIUM_PATH || process.env.FYNX_CHROMIUM_PATH
    ? {executablePath:process.env.CHROMIUM_PATH || process.env.FYNX_CHROMIUM_PATH} : {channel:'chrome'});
  try { for(const test of fixtures) await run(browser,test); }
  finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
