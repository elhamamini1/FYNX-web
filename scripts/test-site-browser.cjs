'use strict';
// Real-browser acceptance checks against the packaged site and production
// redirect handler. Public Firebase SDK modules can load so the real signed-out
// guest gate runs; service requests remain blocked. No account is signed into,
// modified, created, or sent an email.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { products } = require('../content/product-seo.cjs');
const { canonicalPath } = require('./url-routing.cjs');
const tradingTitles = new Map(products.filter(p => p.title.includes('FYNX Trading Tools'))
  .map(p => [canonicalPath(p.file), p.title]));
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'output/playwright/site-quality');
const base = process.env.FYNX_TEST_URL || 'http://127.0.0.1:8787';
const routes = ['/', '/terminal', '/news', '/intelligence/', '/journal', '/calendar', '/research', '/research/studies', '/tools/research-desk', '/tools/research-score', '/pro', '/markets/', '/calculator', '/learn', '/explore', '/api/', '/auth/login'];

(async () => {
  fs.mkdirSync(output, {recursive: true});
  const browser = await chromium.launch({headless: true, ...(process.env.FYNX_CHROMIUM_PATH ? {executablePath: process.env.FYNX_CHROMIUM_PATH} : {channel: 'chrome'})});
  const context = await browser.newContext();
  const missing = new Set(), errors = [], checks = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === base) return route.continue();
    if (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/')) return route.continue();
    return route.abort();
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push({url: page.url(), message: error.message}));
  page.on('response', response => {
    if (response.url().startsWith(base) && response.status() === 404) missing.add(response.url());
  });
  try {
    for (const width of [1440, 390]) {
      await page.setViewportSize({width, height: 900});
      for (const route of routes) {
        const response = await page.goto(base + route, {waitUntil: 'load'});
        assert.equal(response.status(), 200, route);
        await page.waitForTimeout(150);
        if (route === '/research/studies') {
          // External data is blocked. The bundled archive must still support the whole study.
          await page.waitForSelector('#daily:visible');
          assert.match(await page.innerText('#freshness'), /Bundled history/);
          assert.match(await page.innerText('#finding'), /23 of 72/);
          await page.selectOption('#group', 'claims');
          await page.selectOption('#market', {index: 2});
          assert.match(await page.innerText('#finding'), /4 of 193/);
          assert.match(await page.getAttribute('#source', 'href'), /^https:\/\/oui\.doleta\.gov\//);
          await page.selectOption('#left', 'BTCUSD');
          await page.click('#pair button');
          await page.waitForSelector('#pair-output:visible');
          assert.equal(await page.locator('#pair-chart polyline').count(), 2);
          const [csv] = await Promise.all([page.waitForEvent('download'), page.click('#pair-file')]);
          const rows = fs.readFileSync(await csv.path(), 'utf8').trim().split(/\r?\n/);
          assert.equal(rows[0], 'date,BTCUSD,SPX500');
          assert.equal(rows.length, Number(await page.inputValue('#length')) + 2);
          await page.fill('#w0', '55');
          await page.click('#scenario button.rs-primary');
          assert.match(await page.innerText('#results'), /100%/);
          assert.equal(await page.isVisible('#path'), false);
        }
        if (route === '/tools/research-score') {
          assert.equal(await page.evaluate(() => typeof window.FynxRatings?.rate), 'function', 'Public score engine after membership packaging');
          await page.fill('#score-symbol', '123');
          await page.press('#score-symbol', 'Enter');
          await page.waitForSelector('#score-symbol:focus');
          assert.match(await page.innerText('#score-status'), /example AAPL/);
          await page.fill('#score-symbol', 'MSFT');
          assert.doesNotMatch(await page.innerText('#score-status'), /example AAPL/);
          assert.equal(await page.locator('#score-output [download],#score-output[aria-busy]').count(),0);
        }
        if (route === '/terminal') {
          await page.waitForFunction(() => !document.documentElement.classList.contains('ftg-checking'), null, {timeout: 20000});
          assert(await page.locator('.ftg-access .member-wall').isVisible(), 'Guests see the subscription options');
          assert.equal(await page.locator('#fx-command').count(),0,'The guest shell excludes the Terminal application');
          assert.match(await page.locator('.member-wall').innerText(), /\$9\.99 \/ month/);
        }
        if (tradingTitles.has(route)) assert.equal(await page.title(), tradingTitles.get(route), route);
        else assert.match(await page.title(), /^(?:FYNX Finance World \| .+|.+ \| FYNX)$/, route);
        assert.equal(await page.locator('head > title').count(), 1, route);
        assert.equal(await page.locator('meta[property="og:image"]').count(), 1, route);
        assert(await page.locator('body').isVisible(), route);
        const layout = await page.evaluate(() => ({width: innerWidth, scroll: document.documentElement.scrollWidth}));
        const allowedWidth = width + 1;
        assert(layout.scroll <= allowedWidth, `New horizontal overflow on ${route} at ${width}px`);
        checks.push({route, width, layout});
        if (['/', '/terminal', '/tools/research-desk', '/auth/login'].includes(route)) {
          await page.screenshot({path: path.join(output, `${route.replace(/\W/g, '') || 'home'}-${width}.png`)});
        }
        await page.reload({waitUntil: 'domcontentloaded'});
        assert.equal(new URL(page.url()).pathname, route, `Refresh changed ${route}`);
      }
    }

    // Old bookmarks retain the complete query and fragment through an HTTP
    // permanent redirect, including encoded nested sign-in destinations.
    const bookmark = '/terminal.html?view=workspace&returnTo=%2Fpro.html%3Ftool%3Dportfolio%23workbench#port';
    await page.goto(base + bookmark, {waitUntil: 'load'});
    assert.equal(new URL(page.url()).pathname, '/terminal');
    assert.equal(new URL(page.url()).search, new URL(base + bookmark).search);
    assert.equal(new URL(page.url()).hash, '#port');
    // Existing keys stay on the same origin and survive navigation and refresh.
    const holdings = JSON.stringify([{symbol: 'AAPL', qty: 2}, {symbol: 'MSFT', qty: 3}]);
    await page.evaluate(value => localStorage.setItem('fx-term-portfolio', value), holdings);
    await page.reload({waitUntil: 'load'});
    assert.equal(await page.evaluate(() => localStorage.getItem('fx-term-portfolio')), holdings);
    await page.waitForSelector('.ftg-access .member-wall');
    assert.equal(await page.getByText('AAPL', {exact:true}).count(),0,'Saved holdings stay private on signed-out deep links');
    const loginURL=new URL(await page.locator('.member-wall a[href^="/auth/login"]').getAttribute('href'),page.url());
    assert.equal(loginURL.searchParams.get('returnTo'),new URL(page.url()).pathname+new URL(page.url()).search+'#port');

    // Signup/reset navigation must retain a nested clean destination after the
    // legacy login entry point has redirected, even when the SDK is unavailable.
    const returnTo = '/pro?tool=portfolio#workbench';
    await page.goto(base + '/auth/login.html?returnTo=' + encodeURIComponent(returnTo), {waitUntil: 'load'});
    assert.equal(new URL(page.url()).pathname, '/auth/login');
    for (const route of ['/auth/signup', '/auth/forgot']) {
      const link = page.locator(`a[href*="${route.split('/').pop()}"]`).first();
      const target = new URL(await link.getAttribute('href'), page.url());
      assert.equal(target.pathname, route);
      assert.equal(target.searchParams.get('returnTo'), returnTo);
    }
    const notFound = await page.goto(base + '/not-a-real-page?test=1');
    assert.equal(notFound.status(), 404);
    assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex,follow');
    // Expected fallback endpoints depend on live services and are not assets.
    const missingAssets = [...missing].filter(url => !new URL(url).pathname.startsWith('/fn/') && /\.(?:js|css|png|svg|ico|woff2?)(?:\?|$)/.test(url));
    assert.deepEqual(missingAssets, [], 'Missing local browser assets');
    assert.deepEqual(errors, [], 'Uncaught page errors');
    fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify({passed: true, checks, missing: [...missing], errors, externalServices: 'Public Firebase SDK allowed; all other external requests blocked; fresh signed-out browser', savedPortfolio: 'preserved behind membership gate', legacyBookmark: 'query and fragment preserved'}, null, 2));
    console.log(`Browser acceptance passed: ${checks.length} desktop/mobile page checks, refresh, legacy bookmark, auth links, saved portfolio and 404.`);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
