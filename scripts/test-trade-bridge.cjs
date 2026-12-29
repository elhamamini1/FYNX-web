/**
 * Start the sibling Trade app with FYNX_TRADE_DEV_RULES=../web/backend/rules/firestore.rules npm run dev:trade
 * Serve FYNX-web from 127.0.0.1:8953 with scripts/serve-static-preview.cjs.
 * node scripts/test-trade-bridge.cjs
 * With Vite on :5189 configured as in start.cjs, and ONLY demo-fynx-trade
 * emulators on :9099/:5009/:8089, run with Playwright installed. No user data
 * or account credentials leave loopback. Public market data is read-only.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { chromium } = require('playwright-core');

const auth = 'http://127.0.0.1:9099';
const email = 'practice-' + randomUUID() + '@example.invalid', password = 'Demo!' + randomUUID();
const output = process.env.TRADE_CAPTURE || 'output/playwright/bridge';
fs.mkdirSync(output, { recursive: true });
const log = (...items) => console.log(...items);
const errors = [];
const browsers = [];

async function client() {
  const browser = await chromium.launch({executablePath:process.env.FYNX_CHROMIUM_PATH});
  browsers.push(browser);
  const ctx = await browser.newContext({viewport:{width:1440,height:925},serviceWorkers:'block'});
  // Only loopback emulators handle identities. Forward public market URLs
  // through a fresh cookie-less request without any account headers.
  await ctx.route('**/*', async route => {
    const req = route.request(), u = new URL(req.url());
    if (u.origin === 'http://127.0.0.1:5189' && u.pathname === '/api/market' && req.method() === 'GET') {
      try {
        const r = await fetch('https://www.fynxfunded.com/api/market' + u.search);
        return route.fulfill({ status: r.status, contentType: 'application/json', body: await r.text() });
      } catch { return route.abort(); }
    }
    if(u.origin==='http://127.0.0.1:8953' && u.pathname==='/auth/firebase.js') {
      const library='https://www.gstatic.com/firebasejs/10.12.5/firebase-';
      return route.fulfill({contentType:'application/javascript',body:
        "import {initializeApp} from '"+library+"app.js'; import {getAuth,connectAuthEmulator,signInWithEmailAndPassword,signOut} from '"+library+"auth.js'; import {getFirestore,connectFirestoreEmulator} from '"+library+"firestore.js';"+
        "export const app=initializeApp({apiKey:'development-only',projectId:'demo-fynx-trade',authDomain:'localhost'});export const auth=getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});connectFirestoreEmulator(getFirestore(app),'127.0.0.1',8089);export const authPersistenceReady=auth.authStateReady();export async function prepareSignIn(){};window.demoSignIn=(email,pass)=>signInWithEmailAndPassword(auth,email,pass).then(c=>c.user.emailVerified);window.demoSignOut=()=>signOut(auth);"});}

    if(u.hostname==='www.gstatic.com'&&u.pathname.startsWith('/firebasejs/'))return route.continue();
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost' || u.hostname === 'api.hyperliquid.xyz') return route.continue();
    return route.abort();
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(65000);
  p.on('pageerror', err => errors.push(err.message));
  p.on('console', msg => { if (msg.type() === 'error' && /permission.denied|uncaught|internal assertion/i.test(msg.text())) log(msg.text().slice(0, 170)); });
  return p;
}

const btn = (page, name) => page.getByRole('button', { name, exact: true });
const show = async (page, shot) => {
  const dims = await page.evaluate(() => [document.documentElement.clientWidth, document.documentElement.scrollWidth]);
  assert.equal(dims[0], dims[1], shot + ' overflows');
  await page.screenshot({ path: output + '/' + shot + '.png', animations: 'disabled' });
};
const activate = async p => {
  await btn(p, 'Show live prices').click();
  await p.locator('[aria-label="Account summary"]').waitFor();
  await p.locator('[data-testid="chart-trade-bar"] button:enabled').filter({ hasText: 'Buy' }).waitFor();
  assert.equal(new URL(p.url()).searchParams.get('m'), 'HL:xyz:NVDA');
};
const portfolio = async p => {
  await btn(p, 'Portfolio').click();
  await p.getByRole('dialog', { name: 'Your portfolio' }).waitFor();
};
const fill = async p => {
  await p.getByLabel('Email', { exact: true }).fill(email);
  await p.getByLabel('Password', { exact: true }).fill(password);
};
const buy = async p => p.locator('[data-testid="chart-trade-bar"]').getByRole('button', { name: /^Buy/ }).click();
const count = async (p, n) => p.getByRole('heading', { name: 'Positions · ' + n }).waitFor();

async function run() {
  const check = await fetch(auth + '/emulator/v1/projects/demo-fynx-trade/oobCodes');
  assert.ok(check.ok, 'Start auth emulator before using this script');
  const desktop = await client();
  const home = await desktop.context().newPage();
  home.setDefaultTimeout(70000);
  home.on('pageerror',e=>errors.push(e.message));
  await home.goto('http://127.0.0.1:8953/');
  const tradeButton = home.locator('a.fw-trade:visible').first();
  await tradeButton.waitFor();
  assert.equal(await tradeButton.getAttribute('href'),'https://www.fynxfunded.com/trade/demo');
  await home.goto('http://127.0.0.1:8953/trade?market=NVDA');
  await home.waitForFunction(()=>window.demoSignIn && document.querySelector('#nt-demo').href.includes('m=HL'));
  const selected = new URL(await home.locator('#nt-demo').getAttribute('href'));
  assert.equal(selected.origin,'https://www.fynxfunded.com');
  assert.equal(selected.pathname,'/trade/demo');
  assert.equal(selected.searchParams.get('m'),'HL:xyz:NVDA');
  assert.deepEqual([...selected.searchParams.keys()],['m']);
  log('PASS FYNX News Start with email resolved to demo with only the selected contract parameter. Switching host to local Trade emulator.');
  await desktop.goto('http://127.0.0.1:5189'+selected.pathname+selected.search);
  await btn(desktop, 'Get my demo account').waitFor();
  await show(desktop, 'desktop-signup');
  await fill(desktop);
  await btn(desktop, 'Get my demo account').click();
  await btn(desktop, 'I confirmed it, open my demo').waitFor();
  const codes = await (await fetch(check.url)).json();
  const code = codes.oobCodes.find(row => row.email === email && row.requestType === 'VERIFY_EMAIL');
  assert.ok(code && code.oobCode);
  const verify = await fetch(auth + '/identitytoolkit.googleapis.com/v1/accounts:update?key=development-only', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ oobCode: code.oobCode }),
  });
  assert.ok(verify.ok);
  await btn(desktop, 'I confirmed it, open my demo').click();
  await activate(desktop);
  await desktop.locator('[aria-label="Account summary"]').getByText('$100,000.00', { exact: true }).first().waitFor();
  log('Verified account and $100K balance, selected NVDA retained.');
  await home.bringToFront();
  assert.ok(await home.evaluate(([a,b])=>window.demoSignIn(a,b),[email,password]));
  await home.waitForFunction(()=>document.querySelector('#nt-description').textContent.includes('0 positions'),null,{polling:250});
  log('PASS signed-in News page saw a new terminal account with zero positions.');
  await desktop.bringToFront();
  await buy(desktop);
  await desktop.locator('[aria-label="Open trades"] li').first().waitFor();
  await show(desktop, 'desktop-trade');
  await portfolio(desktop);
  await count(desktop, 1);
  log('Desktop stock contract bought.');
  await home.bringToFront();
  await home.waitForFunction(()=>document.querySelector('#nt-description').textContent.includes('1 position'),null,{polling:250});
  assert.ok((await home.locator('#nt-demo').innerText()).includes('Continue'));
  const balance = await home.locator('#nt-balance').innerText();
  assert.ok(balance.includes('$'));
  await show(home,'saved-demo');
  await home.evaluate(()=>window.demoSignOut());
  await home.waitForFunction(()=>document.querySelector('#nt-demo').textContent.includes('Start with email'));
  assert.ok(!(await home.locator('#nt-description').innerText()).includes('Saved demo balance'));
  assert.deepEqual(errors,[]);
  log('PASS new terminal profile, 1 open position and balance automatically visible without reload at the FYNX News hub after separate verified sign-in. Sign-out removed account details.');
}
run().catch(async e => {
  console.error(e.stack?.slice(0,310), errors);
  for (const [i, browser] of browsers.entries()) {
    const page = browser.contexts()[0].pages()[0];
    console.error('Page', i, new URL(page.url()).pathname);
    await page.screenshot({ path: output + '/failed-' + i + '.png' });
  }
  process.exitCode = 1;
}).finally(async () => { for (const b of browsers) await b.close(); });
