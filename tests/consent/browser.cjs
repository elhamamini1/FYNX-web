'use strict';
// The cookie banner and settings on the real website build, in Chrome, on five screen sizes. No live service is called.
//   DIST=dist node tests/consent/browser.cjs      SHOTS=folder saves pictures
const fs = require('node:fs'), path = require('node:path'), {chromium} = require(process.env.PLAYWRIGHT || 'playwright-core');
const DIST = path.resolve(process.env.DIST || 'dist'), SHOTS = process.env.SHOTS, SDK = process.env.FIREBASE_SDK_DIR, ORIGIN = 'https://fynxnews.com', KEY = 'fynx.consent.v1';
const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2'};
const SIZES = {phone: [390, 844, true], 'small phone': [320, 568, true], 'phone sideways': [844, 390, true], tablet: [820, 1180, true], desktop: [1440, 900, false]};
const PAGES = process.env.PAGES?.split(',') || ['/', '/home', '/news', '/news/markets', '/news/article', '/news/your-news', '/intelligence/', '/business-review', '/pro', '/terminal', '/calculator', '/tools/crypto', '/tools/pip', '/research', '/calendar', '/journal', '/learn', '/learn/lessons/forex/london-and-new-york-session-playbook', '/markets/crypto', '/video', '/audio', '/explore', '/products', '/about', '/contact', '/terms', '/risk-disclosure', '/finance-map', '/personal-finance', '/quant-analyst', '/edge-radar/', '/macro-desk', '/partnerships', '/financial-terminal', '/tools/saved-research-workspace', '/api/', '/enterprise/', '/es/calendar', '/fa/calendar', '/ja/market-memory'];
const NO_FOOTER = new Set(['/terminal', '/calculator']);
let failed = 0; const check = (name, ok, detail = '') => { if (!ok) failed++; if (!ok || process.env.VERBOSE) console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail !== '' ? ' — ' + detail : ''}`); return ok; };
const file = p => { for (const f of [p, p + '.html', path.join(p, 'index.html')]) { const at = path.join(DIST, f); if (at.startsWith(DIST) && fs.existsSync(at) && fs.statSync(at).isFile()) return at; } return null; };
async function context(browser, size, extra = {}) {
  const [width, height, touch] = SIZES[size], c = await browser.newContext({viewport: {width, height}, isMobile: touch, hasTouch: touch, ...(size.includes('phone') ? {userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'} : {}), ...extra}), counted = [];
  await c.addInitScript(() => { window.__FYNX_GROWTH_TEST__ = true; });
  await c.route('**/*', route => { const u = new URL(route.request().url());
    if (u.origin === ORIGIN) { const at = file(decodeURIComponent(u.pathname)); return at ? route.fulfill({path: at, contentType: TYPES[path.extname(at)] || 'application/octet-stream'}) : route.fulfill({status: 404, body: ''}); }
    if (u.hostname === 'www.gstatic.com' && u.pathname.startsWith('/firebasejs/')) return SDK ? route.fulfill({path: path.join(SDK, path.basename(u.pathname)), contentType: 'text/javascript', headers: {'access-control-allow-origin': '*'}}) : route.continue();
    if (u.pathname === '/webGrowthEvent') { counted.push(JSON.parse(route.request().postData())); return route.fulfill({status: 204, headers: {'access-control-allow-origin': '*'}}); }
    return route.abort(); }); return {c, counted}; }
const bar = p => p.locator('#fynx-consent .bar'), dialog = p => p.locator('#fynx-consent dialog'), shown = l => l.isVisible().catch(() => false), waits = (l, ms = 25000) => l.waitFor({state: 'visible', timeout: ms}).then(() => true, () => false);
const go = (p, url) => p.goto(ORIGIN + url, {waitUntil: 'load', timeout: 40000}), shot = async (p, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, {recursive: true}); await p.screenshot({path: path.join(SHOTS, name.replace(/[^a-z0-9]+/gi, '-') + '.png')}); } };
const saved = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY), stored = p => p.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)].filter(k => k.startsWith('fynx.measure.')));

// Where the banner sits: never on Ask FYNX, the header or the menu, small, and with a way to scroll everything clear of it.
const layout = p => p.evaluate(() => {
  const r = document.getElementById('fynx-consent').shadowRoot.querySelector('.bar').getBoundingClientRect(), hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom, seen = n => { if (!n) return false; const b = n.getBoundingClientRect(), s = getComputedStyle(n); return b.width > 0 && b.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0; };
  const ask = [...document.querySelectorAll('.fa-launch')].find(seen), head = [...document.querySelectorAll('#phone-header, header, .terminal-header, nav')].filter(n => seen(n) && n.getBoundingClientRect().top < 120 && n.getBoundingClientRect().height < 260);
  const top = [[.5, .5], [.1, .2], [.9, .9]].every(([x, y]) => document.elementFromPoint(r.left + r.width * x, r.top + r.height * y)?.id === 'fynx-consent');
  return {top, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, share: r.width * r.height / innerWidth / innerHeight, height: Math.round(r.height), ask: !!ask && hit(r, ask.getBoundingClientRect()), askThere: !!ask, askInside: !ask || ask.getBoundingClientRect().top >= 0 && ask.getBoundingClientRect().bottom <= innerHeight, head: head.some(n => hit(r, n.getBoundingClientRect())), sideways: document.documentElement.scrollWidth > innerWidth + 1, focus: document.activeElement?.id === 'fynx-consent', small: [...document.getElementById('fynx-consent').shadowRoot.querySelectorAll('.bar button')].some(b => b.getBoundingClientRect().height < 36 || b.scrollWidth > b.clientWidth + 1)};
});

(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox']});
  const only = process.env.ONLY?.split(','), sizes = Object.keys(SIZES).filter(s => !only || only.includes(s));
  for (const size of sizes) {
    // 1. Every kind of page, first visit.
    let clear = 0; const pages = size === 'small phone' || size === 'phone sideways' ? PAGES.filter((_, i) => i % 4 === 0 || ['/terminal', '/pro'].includes(PAGES[i])) : PAGES;
    for (const url of pages) {
      const {c, counted} = await context(browser, size), p = await c.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message)); const name = `${size} ${url}`;
      try {
        await go(p, url);
        // A page that asks visitors to sign in shows one question at a time; the banner follows when that is closed.
        if (await p.locator('.fx-gg').waitFor({state: 'visible', timeout: ['/journal', '/news/your-news'].includes(url) ? 9000 : 1}).then(() => true, () => false)) { await p.waitForTimeout(2500); const later = p.locator('.fx-gg').getByRole('button').last();
          if (!await later.count()) { check(`${name}: members-only page stays uncounted`, !counted.length && !await saved(p)); clear++; continue; } await later.click(); }
        if (!check(`${name}: banner appears`, await waits(bar(p)))) continue; await p.waitForTimeout(1700);
        const l = await layout(p); check(`${name}: placed well`, l.top && l.inside && !l.ask && l.askInside && !l.head && !l.focus && !l.small && l.share < (size === 'phone sideways' ? .42 : size === 'small phone' ? .4 : .28), JSON.stringify(l));
        if (['/', '/pro', '/terminal', '/news', '/tools/pip', '/fa/calendar'].includes(url)) await shot(p, `banner ${name}`);
        check(`${name}: nothing counted or stored before an answer`, !counted.length && !(await stored(p)).length && !await p.evaluate(() => !!window.FynxGrowth) && !await saved(p));
        if (!NO_FOOTER.has(url)) check(`${name}: footer leads to cookie settings`, await p.locator('footer a[href*="#cookie-settings"]').count() > 0);
        check(`${name}: no script error from the banner`, !errors.some(e => /consent|shadow/i.test(e)), errors.join(' | ').slice(0, 200)); clear++;
      } catch (e) { check(`${name}: opens`, false, e.message.slice(0, 160)); } finally { await c.close(); }
    }
    console.log(`${size}: ${clear} of ${pages.length} page types open with a well-placed banner`);
    // 2. The page keeps working behind the banner, and rejecting is final.
    { const {c, counted} = await context(browser, size), p = await c.newPage(); await go(p, '/tools/debt-payoff'); await waits(bar(p));
      await p.locator('#loanAmount').fill('12345'); check(`${size}: a tool can be used while the banner shows`, await p.locator('#calculateBtn').click({timeout: 8000}).then(() => true, () => false));
      await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(500); check(`${size}: the last line of the page can be scrolled clear`, await p.evaluate(() => { const top = document.getElementById('fynx-consent').shadowRoot.querySelector('.bar').getBoundingClientRect(), foot = [...document.querySelectorAll('footer')].at(-1).getBoundingClientRect(); return foot.bottom <= top.top + 1; }));
      check(`${size}: using and scrolling the page is not a yes`, !await saved(p) && !counted.length);
      await bar(p).getByRole('button', {name: 'Reject optional cookies'}).click(); check(`${size}: banner closes after Reject`, !await shown(bar(p)));
      for (const url of ['/', '/news', '/pro', '/tools/crypto', '/tools/debt-payoff']) { await go(p, url); await p.waitForTimeout(1800); check(`${size}: not asked again on ${url}`, !await shown(bar(p))); }
      check(`${size}: after Reject nothing is counted or remembered`, !counted.length && !(await stored(p)).length && !await p.evaluate(() => localStorage.getItem('fynx.recent-resources.v1') || localStorage.getItem('fynx.promotions.v1')));
      const q = await c.newPage(); await go(q, '/about'); await q.waitForTimeout(1800); check(`${size}: not asked in a new tab`, !await shown(bar(q))); await c.close(); }
    // 3. Accepting starts counting on this page, and it lasts.
    { const {c, counted} = await context(browser, size), p = await c.newPage(); await go(p, '/tools/pip'); await waits(bar(p)); await bar(p).getByRole('button', {name: 'Accept all cookies'}).click(); await p.waitForTimeout(5200);
      const events = counted.flatMap(b => b.events.map(e => e.e)); check(`${size}: Accept counts this visit once`, events.filter(e => e === 'visit').length === 1 && events.includes('page'), events.join(',')); check(`${size}: no banner after Accept`, !await shown(bar(p)));
      await go(p, '/pro'); await p.waitForTimeout(5500); check(`${size}: the next page counts without asking`, counted.flatMap(b => b.events).some(e => e.e === 'pro_view') && counted.flatMap(b => b.events).filter(e => e.e === 'visit').length === 1 && !await shown(bar(p)));
      await go(p, '/tools/crypto'); check(`${size}: recent pages are remembered after a yes`, await p.waitForFunction(() => localStorage.getItem('fynx.recent-resources.v1'), null, {timeout: 8000}).then(() => true, () => false));
      await p.waitForTimeout(4500);
      // 4. Changing it back from the footer.
      const before = counted.length; await p.locator('footer a[href*="#cookie-settings"]').first().click(); check(`${size}: settings open from the footer`, await waits(dialog(p))); await p.waitForTimeout(300); await shot(p, `settings ${size}`);
      const box = await dialog(p).evaluate(d => { const r = d.getBoundingClientRect(), s = d.querySelector('.foot .solid').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1 && s.bottom <= innerHeight; }); check(`${size}: settings fit the screen`, box);
      const analytics = dialog(p).getByRole('switch', {name: 'Analytics'}); check(`${size}: settings show the current choice`, await analytics.isChecked()); await analytics.focus(); await p.keyboard.press('Space'); check(`${size}: the switch works from the keyboard`, !await analytics.isChecked());
      await dialog(p).getByRole('button', {name: 'Save choices'}).click(); await p.waitForTimeout(300); const s = await saved(p); check(`${size}: analytics off, personalization kept`, s.analytics === false && s.personalization === true && !(await stored(p)).length);
      await p.waitForTimeout(4500); await go(p, '/news'); await p.waitForTimeout(5000); check(`${size}: counting stops at once`, counted.length === before, `${before} → ${counted.length}`); await c.close(); }
    // 5. Settings from the banner; Escape changes nothing and returns to where the reader was.
    { const {c} = await context(browser, size), p = await c.newPage(); await go(p, '/'); await waits(bar(p)); const button = bar(p).getByRole('button', {name: 'Manage preferences'}); await button.click(); await waits(dialog(p)); check(`${size}: both switches start off`, await dialog(p).getByRole('switch').evaluateAll(n => n.length === 2 && n.every(x => !x.checked)));
      await p.keyboard.press('Escape'); await p.waitForTimeout(200); check(`${size}: Escape closes the settings, saves nothing and gives focus back`, !await shown(dialog(p)) && await shown(bar(p)) && !await saved(p) && await button.evaluate(b => b.getRootNode().activeElement === b));
      await bar(p).getByRole('button', {name: 'Close and keep optional cookies off'}).click(); const s = await saved(p); check(`${size}: closing the banner is a no`, s.by === 'closed' && !s.analytics && !s.personalization); await go(p, '/'); await p.waitForTimeout(1800); check(`${size}: closing is remembered`, !await shown(bar(p))); await c.close(); }
    // 6. Ask FYNX works while the banner shows.
    { const {c} = await context(browser, size), p = await c.newPage(); await go(p, '/news'); await waits(bar(p)); await p.waitForTimeout(1800); const ask = p.locator('.fa-launch'); if (await shown(ask)) { await ask.click({timeout: 8000}).catch(() => {}); check(`${size}: Ask FYNX opens over the banner`, await waits(p.locator('.fa-panel'), 5000)); } else check(`${size}: Ask FYNX is there`, false); await c.close(); }
    { const {c} = await context(browser, size), p = await c.newPage(); await go(p, '/terminal'); await waits(bar(p)); await p.waitForTimeout(1700); const free = p.locator('.ftg-access').getByText('Create free account').first(); await shot(p, `terminal ${size}`);
      check(`${size}: every button on the locked Terminal can be reached behind the banner`, await free.click({trial: true, timeout: 8000}).then(() => true, () => false)); await c.close(); }
    // 7. Sign-in, checkout return and the policy page are left alone.
    { const {c} = await context(browser, size), p = await c.newPage(); for (const url of ['/auth/signup', '/auth/login', '/pro?checkout=complete', '/cookie-policy']) { await go(p, url); await p.waitForTimeout(2000); check(`${size}: no banner on ${url}`, !await shown(bar(p))); } await p.locator('[data-cookie-settings]').first().click(); check(`${size}: policy page opens the settings`, await waits(dialog(p))); await dialog(p).getByRole('button', {name: 'Accept all cookies'}).click(); check(`${size}: policy page shows the new choice`, await p.locator('[data-consent-state="analytics"]').textContent() === 'on'); await c.close(); }
  }
  await browser.close(); console.log(failed ? `${failed} checks failed` : 'All checks passed'); process.exit(failed ? 1 : 0);
})();
