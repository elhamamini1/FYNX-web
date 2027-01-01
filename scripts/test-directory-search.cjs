// Reuse the real header and directories. No analytics, member data or offsite requests.
'use strict';
const {chromium, devices} = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const origin = 'https://fynxnews.com';
const catalog = require('../content/company-products.cjs').flatMap(group => group.items);
const resources = require('../assets/resource-index.json');
// The site build reconciles Explore after collecting new desks. Run the
// same targeted step on isolated copies, never on the working directory.
function builtExplore() {
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'fynx-directory-'));
  try {
    fs.mkdirSync(path.join(tmp,'assets'));
    for (const file of ['explore.html','directory.html','assets/resource-index.json']) {
      fs.copyFileSync(path.join(root,file),path.join(tmp,file));
    }
    require('./build-discovery-links.cjs').build(tmp);
    return fs.readFileSync(path.join(tmp,'explore.html'),'utf8');
  } finally { fs.rmSync(tmp,{recursive:true,force:true}); }
}
const explore = builtExplore();
const queries = [
  ['Top 25 ETFs', '/markets/funds#etf-top'],
  ['After hours movers', '/markets/stock-lists?list=post'],
  ['College Scorecard', '/learn/business-schools'],
  ['Richest people', '/billionaires/'],
  ['RS line at new high', '/markets/stock-lists?list=relative'],
  ['Retirement accounts', '/personal-finance/retirement-accounts'],
  ['Stock trade risk', '/tools/stock'],
  ['Cross-market strength heatmap', '/tools/research-heatmap']
];

async function check(browser, mobile) {
  const page = await browser.newPage(mobile ? {...devices['iPhone 13'], viewport:{width:375,height:812}} : {viewport:{width:1360,height:970}});
  page.setDefaultTimeout(15000);
  await page.route('**/*', route => {
    const u = new URL(route.request().url());
    const name = u.pathname === '/' ? 'index.html' : u.pathname + (['/products','/topics','/explore'].includes(u.pathname) ? '.html' : '');
    const file = path.join(root, name);
    if (u.origin !== origin || !file.startsWith(root + path.sep)) return route.abort();
    if (u.pathname === '/explore') return route.fulfill({body:explore,contentType:'text/html'});
    if (/\.(js|css|json|html)$/.test(file) && fs.existsSync(file)) return route.fulfill({path:file});
    if (route.request().isNavigationRequest()) return route.fulfill({contentType:'text/html',body:'Destination'});
    return route.abort();
  });
  try {
    await page.goto(origin + (mobile ? '/' : '/products'));
    const scope = page.locator(mobile ? '#phone-products' : 'main');
    if (mobile) {
      await page.locator('#phone-header #mobileMenuBtn').tap();
      await page.locator('[aria-controls="phone-products"]').tap();
    }
    const input = scope.locator('[data-company-products-search]');
    const target = (area,href) => area.locator('a[href="'+href+'"]:visible');
    const fits = async () => assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.equal(await scope.locator('[data-product-item]').count(),catalog.length);
    for (const [query,href] of queries) {
      await input.fill(query);
      await target(scope,href).first().waitFor();
      assert.equal(await target(scope,href).count(),1,query);
      await fits();
    }
    await input.fill('');
    assert(await scope.locator('[data-product-item]:visible').count()<catalog.length,'The long tools group opens folded');
    await scope.locator('.fp-more').click();
    assert.equal(await scope.locator('[data-product-item]:visible').count(),catalog.length);
    assert.equal(await target(scope, '/tools/profit-loss').count(),0);
    await page.goto(origin+'/topics');
    for (const [query,href] of [['Quant Analyst','/quant-analyst'],['Yield curve','/macro-desk'],['Terminal','/terminal'],['Billionaires','/billionaires/']]) {
      await page.locator('#cp-topic').fill(query);
      await target(page.locator('#cp-topic-list'),href).waitFor();
    }
    await page.goto(origin+'/explore?q=After%20hours%20movers');
    const library = page.locator('.discovery-grid');
    await target(library,queries[1][1]).waitFor();
    await page.locator('#resource-query').fill('College Scorecard');
    await target(library,'/learn/business-schools').waitFor();
    await page.locator('#resource-query').fill('Billionaire rankings');
    await target(library,'/billionaires/').waitFor();
    await page.locator('#resource-query').fill('');
    assert.equal(await target(library,queries[1][1]).count(),0);
    await target(library,'/markets/stock-lists').waitFor();
    await fits();
    // Every published library title is still a suggestion for its canonical page.
    if (!mobile) {
      const missing = await page.evaluate(async rows=>{
        const {findTools} = await import('/assets/js/header-search.js');
        return rows.filter(r=>!findTools(rows,r.title).slice(0,4).some(hit=>hit.href===r.url)).map(r=>r.url);
      },resources);
      assert.deepEqual(missing,[]);
    }
    await page.goto(origin);
    if(mobile) await page.locator('#phone-header #mobileMenuBtn').tap();
    const search = page.locator(mobile ? '#phone-menu .terminal-header-search input' : '.fw-start form input');
    await search.fill('After hours movers');
    await target(page.locator('.fx-search-panel:visible'),queries[1][1]).waitFor();
    await search.press('Enter');
    await page.waitForURL(origin+queries[1][1]);
    console.log((mobile?'iPhone':'Desktop')+' product and tool search checks passed.');
  } finally { await page.close(); }
}
(async()=>{
  const executablePath=process.env.CHROMIUM_PATH || process.env.FYNX_CHROMIUM_PATH;
  const browser=await chromium.launch(executablePath ? {executablePath} : {channel:'chrome'});
  try { await check(browser,false); await check(browser,true); }
  finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
