'use strict';
// Opens every FYNX Data page in a real browser with the production security policy.
// Usage: node scripts/test-data-site-browser.cjs [webkit|chromium]. WebKit is the engine in iPhone Safari.
// Set FYNX_DATA_URL to check a deployed site instead of the local files.
const assert = require('node:assert/strict');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const playwright = require('playwright');
const engine = process.argv[2] || 'webkit', root = path.join(__dirname, '../data-site/public'), shots = process.env.RUNNER_TEMP || require('node:os').tmpdir();
const policy = JSON.parse(fs.readFileSync(path.join(root, '../firebase.json'), 'utf8')).hosting.headers[0].headers[0].value;
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.xml': 'text/xml', '.txt': 'text/plain' };
const TENORS = ['1M', '3M', '6M', '1Y', '2Y', '3Y', '5Y', '7Y', '10Y', '20Y', '30Y'], hour = 3600000;
const day = i => new Date(Date.now() - i * 24 * hour).toISOString().slice(0, 10);

// Small stand-ins with the published shape, so this test does not depend on the feeds being up.
const history = Array.from({ length: 40 }, (_, i) => ({ date: day(39 - i), values: Object.fromEntries(TENORS.map((t, k) => [t, 3 + k * .15 + Math.sin(i / 6 + k) * .1])) }));
const curve = { history, sourceURL: 'https://example.com', latest: day(0) };
const months = Array.from({ length: 120 }, (_, i) => [`${2015 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`, i % 40 / 10]);
const stamp = { generatedAt: new Date(Date.now() - hour / 4).toISOString(), updatedAt: new Date(Date.now() - hour / 4).toISOString(), fetchedAt: new Date(Date.now() - hour / 4).toISOString() };
const market = (key, spec, long, short) => [key, { key, label: key + ' future', spec, history: [{ date: day(7), oi: 1000, [spec]: [200, 210] }, { date: day(0), oi: 1000, [spec]: [long, short] }] }];
const FEEDS = {
  'desk.json': { ...stamp, curves: { US: curve, EA: curve } },
  'cot.json': { ...stamp, latest: day(0), sourceURL: 'https://example.com', markets: Object.fromEntries([market('EUR', 'leveraged', 300, 100), market('GBP', 'leveraged', 100, 480), market('GC', 'managedMoney', 400, 100), market('ES', 'leveraged', 10, 300), market('BTC', 'leveraged', 100, 101)]) },
  'policy.json': { ...stamp, stale: true, sourceURL: 'https://example.com', areas: { US: { area: 'US', bank: 'Federal Reserve', history: months }, JP: { area: 'JP', bank: 'Bank of Japan', history: months.map(([m]) => [m, -.1]) } } }
};

async function main() {
  const live = process.env.FYNX_DATA_URL?.replace(/\/$/, '');
  const server = http.createServer((q, r) => {
    const name = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    let file = path.join(root, name === '/' ? 'index.html' : path.extname(name) ? name : name + '.html'), code = 200;
    if (!file.startsWith(root) || !fs.existsSync(file)) { file = path.join(root, '404.html'); code = 404; }
    r.writeHead(code, { 'Content-Type': types[path.extname(file)], 'Content-Security-Policy': policy });
    r.end(fs.readFileSync(file));
  });
  if (!live) await new Promise(done => server.listen(0, '127.0.0.1', done));
  const base = live || 'http://127.0.0.1:' + server.address().port;
  const browser = await playwright[engine].launch({ executablePath: process.env.FYNX_BROWSER_PATH });
  const pages = ['/', '/catalog', '/sources', '/status', '/docs', ...fs.readdirSync(path.join(root, 'datasets')).map(f => '/datasets/' + f.replace('.html', ''))];
  try {
    for (const [name, device] of [['phone', { viewport: { width: 390, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ['small phone', { viewport: { width: 320, height: 600 }, hasTouch: true }], ['desktop', { viewport: { width: 1440, height: 860 } }]]) {
      const context = await browser.newContext({ ...device, colorScheme: 'dark' }), problems = [];
      if (!live) await context.route(u => u.origin !== base, r => {
        const url = r.request().url(), feed = Object.keys(FEEDS).find(f => url.endsWith('/' + f));
        if (url.includes('fynxDataStatus') || !url.includes('raw.githubusercontent.com')) return r.abort();
        return r.fulfill({ json: feed ? FEEDS[feed] : stamp, headers: { 'access-control-allow-origin': '*' } });
      });
      const page = await context.newPage();
      page.on('pageerror', e => problems.push(e.message));
      page.on('console', m => { if (/Content Security Policy|Refused to/i.test(m.text())) problems.push(m.text()); });
      for (const route of pages) {
        const answer = await page.goto(base + route);
        assert.equal(answer.status(), 200, route);
        await page.waitForTimeout(route.startsWith('/datasets') ? 60 : 400);
        const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        assert.ok(over <= 0, `${name} ${route} is ${over}px too wide`);
      }
      await page.goto(base + '/');
      await page.waitForFunction(() => document.querySelectorAll('.scenes button').length === 3, null, { timeout: 15000 });
      const ink = () => page.evaluate(() => { const c = document.querySelector('#field canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0, mint = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 40) { n++; if (d[i + 1] > d[i] + 40) mint++; } return { n, mint }; });
      for (const i of [1, 2, 3]) {
        await page.click(`.scenes button:nth-child(${i})`);
        await page.waitForTimeout(2600);
        const seen = await ink();
        assert.ok(seen.n > 1500, `${name} picture ${i} is drawn`);
        if (i > 1) assert.ok(seen.mint > 50, `${name} picture ${i} is highlighted`);
        await page.screenshot({ path: path.join(shots, `data-${engine}-${name.replace(' ', '-')}-${i}.png`) });
      }
      await page.locator('#live-chart').scrollIntoViewIfNeeded();
      await page.waitForSelector('#live-chart .plot path.now');
      for (const [kind, mark] of [['positioning', 'path.pos'], ['policy', 'path.now']]) { await page.click(`[data-kind=${kind}]`); await page.waitForSelector(`#live-chart .plot ${mark}`); }
      assert.ok(!/NaN|undefined/.test(await page.innerHTML('#live-chart')));
      await page.goto(base + '/datasets/yield-curve');
      await page.waitForSelector('.plot path.now');
      const before = await page.getAttribute('.plot path.now', 'd');
      await page.locator('.chart input[type=range]').evaluate(el => { el.value = 3; el.dispatchEvent(new Event('input', { bubbles: true })); });
      assert.notEqual(await page.getAttribute('.plot path.now', 'd'), before);
      await page.goto(base + '/status');
      await page.waitForFunction(() => document.querySelectorAll('#list .row').length === 17, null, { timeout: 20000 });
      await page.screenshot({ path: path.join(shots, `data-${engine}-${name.replace(' ', '-')}-status.png`) });
      if (name === 'phone') {
        await page.goto(base + '/');
        await page.tap('.menu-toggle');
        await page.tap('#fynx-suite-menu .place[href$="/catalog"]');
        await page.waitForURL('**/catalog');
        await page.waitForSelector('#list .row');
        await page.goto(base + '/');
        await page.waitForSelector('#stats .stat');
        await page.fill('#lookup', 'treasury');
        await page.tap('#matches a');
        await page.waitForURL('**/datasets/**');
      }
      assert.deepEqual(problems, [], name);
      console.log(`ok ${engine} ${name}: ${pages.length} pages`);
      await context.close();
    }
  } finally { await browser.close(); server.close(); }
}
main().catch(e => { console.error(e); process.exit(1); });
