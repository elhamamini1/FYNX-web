'use strict';
// Run against the packaged localhost preview. Only Firebase's public JS modules
// leave the browser. Login and workspace responses are isolated fixtures.
const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright-core');
const { SCOPES } = require('../backend/developer-access.cjs');
const { limitsFor } = require('../backend/developer-plans.cjs');
const base = new URL(process.env.FYNX_TEST_URL || 'http://127.0.0.1:8787');
assert.ok(['127.0.0.1', 'localhost'].includes(base.hostname), 'Use a local preview server.');

async function check(engine, constrained = false) {
  const browser = await engine.launch(engine === chromium
    ? process.env.FYNX_CHROMIUM_PATH ? { executablePath: process.env.FYNX_CHROMIUM_PATH } : { channel: 'chrome' }
    : { executablePath: process.env.FYNX_WEBKIT_PATH });
  try {
    const page = await browser.newPage({ serviceWorkers: 'block' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const user = {
      localId: 'fixture', displayName: 'Test developer', email: 'dev@qa.invalid', emailVerified: true,
      providerUserInfo: [{ providerId: 'password', email: 'dev@qa.invalid' }]
    };
    const iat = Math.floor(Date.now() / 1000);
    const claims = Buffer.from(JSON.stringify({ sub: user.localId, iat, exp: iat + 3600 })).toString('base64url');
    const session = { ...user, idToken: 'e30.' + claims + '.fixture', refreshToken: 'fixture', expiresIn: '3600' };
    const headers = {
      'access-control-allow-origin': base.origin,
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'POST, GET, OPTIONS'
    };
    await page.route('**/*', route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin === base.origin || (url.origin === 'https://www.gstatic.com' &&
          url.pathname.startsWith('/firebasejs/') && request.method() === 'GET')) return route.continue();
      if (request.method() === 'OPTIONS') return route.fulfill({ headers, status: 200 });
      if (url.hostname === 'identitytoolkit.googleapis.com') {
        if (url.pathname.endsWith(':signInWithPassword')) return route.fulfill({ headers, json: session });
        if (url.pathname.endsWith(':lookup')) return route.fulfill({ headers, json: { users: [user] } });
      }
      if (url.hostname.endsWith('.cloudfunctions.net') && request.method() === 'POST') {
        const action = request.postDataJSON()?.data?.action;
        const result = action === 'bootstrap' ? {
          profile: { name: 'Sandbox', plan: 'free' }, usage: { calls: 0 }, limits: limitsFor('free'),
          billing_mode: 'test', emailVerified: true, supported_scopes: SCOPES,
          keys: [], requests: [], accounts: [], rules: []
        } : {};
        return route.fulfill({ headers, json: { result } });
      }
      return route.abort();
    });
    if (constrained) {
      // Safari-like fallback when IDB cannot open. Tiny availability probes
      // fit, but the larger Firebase session record cannot be written.
      await page.addInitScript(() => {
        const original=Storage.prototype.setItem;
        // Start near capacity instead of claiming a zero quota at boot.
        Object.defineProperty(window, 'indexedDB', {value:undefined});
        Storage.prototype.setItem=function(key,value) {
          if (this===window.localStorage && String(value).length>150 && !String(key).startsWith('fixture-')) {
            throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
          }
          return original.call(this,key,value);
        };
      });
    } else {
      // Without network access the board must label the historical ECB snapshot.
      await page.goto(base.origin + '/api/');
      await page.locator('#fx-pairs button').nth(1).click();
      assert.match(await page.innerText('#fx-date'), /Historical sample/);
      await page.click('[data-limit="20"]');
      assert.deepEqual(JSON.parse(await page.innerText('#fx-json')), {quote:'GBP', limit:20});
      await page.click('#fx-response');
      assert.ok(JSON.parse(await page.innerText('#fx-json')).date);
      const download = page.waitForEvent('download');
      await page.click('#fx-csv');
      const file = await download;
      assert.match(file.suggestedFilename(), /^ECB-EUR-GBP-/);
      assert.equal(require('node:fs').readFileSync(await file.path(), 'utf8').trim().split('\n').length, 21);
      await page.click('[data-filter="Market data"]');
      assert.equal(await page.locator('.catalog-card:visible').count(), 1);
      await page.click('[data-filter="all"]');
      assert.equal(await page.locator('.catalog-card:visible').count(), 10);
      const initial = await page.locator('html').getAttribute('data-theme');
      await page.click('.api-appearance');
      await page.goto(base.origin + '/api/docs');
      assert.equal(await page.locator('html').getAttribute('data-theme'),initial === 'dark' ? 'light' : 'dark');
      await page.click('#external-sdk summary');
      await page.locator('#operation').waitFor();
      assert.equal(await page.locator('#operation option').count(), 77);
    }
    await page.goto(base.origin + '/api/workspace');
    await page.locator('#google-signin').waitFor();
    // Fill only this disposable context. A tiny write during bootstrap can
    // succeed even when the signed-in user's much larger record won't fit.
    if(constrained) {
      await page.evaluate(()=>localStorage.setItem('fixture-unsynced', 'private'.repeat(200)));
    } else {
      const quotaReached = await page.evaluate(() => {
        localStorage.setItem('fynx_market_intelligence_v4_us_all', 'x'.repeat(66000));
        localStorage.setItem('fixture-unsynced', 'private'.repeat(200));
        for (let size = 524288; size >= 8; size /= 2) {
          try {
            for (let i = 0; i < 32; i++) localStorage.setItem(size + '-' + i, 'x'.repeat(size));
          } catch (e) {
            if (e.name !== 'QuotaExceededError') throw e;
          }
        }
        try { localStorage.setItem('probe', 'x'.repeat(2048)); }
        catch (e) { return e.name === 'QuotaExceededError'; }
        return false;
      });
      assert.equal(quotaReached, true);
    }
    await page.goto(base.origin + '/auth/login?returnTo=%2Fapi%2Fworkspace%23keys');
    if(constrained){
      await page.evaluate(()=>{
        const set=Storage.prototype.setItem;
        Storage.prototype.setItem=function(key,value){
          if(this===window.sessionStorage&&String(value).length>150&&window.blockSession){
            throw new DOMException('No room','QuotaExceededError');
          }
          return set.call(this,key,value);
        };
        window.blockSession=true;
      });
    }
    await page.fill('input[name=email]', user.email);
    await page.fill('input[name=password]', 'Local-testing@620');
    await page.click('#emailLoginForm [type=submit]');
    if(constrained){
      await page.locator('#authStatus').filter({hasText:'Allow site data'}).waitFor({timeout:8000});
      await page.evaluate(()=>{window.blockSession=false;});
      await page.click('#emailLoginForm [type=submit]');
    }
    await page.locator('#key-form').waitFor({timeout:8000}).catch(async error=>{
      throw Error(await page.locator('#authStatus').textContent({timeout:1500}).catch(()=>error.message));
    });
    if (!constrained) assert.equal(await page.evaluate(()=>localStorage.getItem('fynx_market_intelligence_v4_us_all')), null);
    assert.equal(await page.evaluate(()=>localStorage.getItem('fixture-unsynced')), 'private'.repeat(200));
    assert.equal(new URL(page.url()).hash, '#keys');
    await page.reload();
    await page.locator('#key-form').waitFor();
    await page.click('#signout');
    await page.locator('#auth-submit').waitFor();
    assert.equal(await page.locator('#panel').innerText(), '');
    await page.fill('#email', user.email);
    await page.fill('#password', 'Local-testing@620');
    await page.click('#auth-submit');
    await page.locator('#key-form').waitFor();
    assert.deepEqual(errors, []);
    console.log(engine.name(), constrained ? 'Restricted IndexedDB, quota recovery, saved data and reload passed' : 'FX, CSV, catalog, theme, SDK, full storage, shared login, return path, reload, sign-out and API login passed');
  } finally {
    await browser.close();
  }
}
(async () => {
  for (const engine of [chromium, webkit]) { await check(engine,true); await check(engine); }
})().catch(error => { console.error(error); process.exitCode = 1; });
