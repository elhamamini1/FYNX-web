'use strict';
// Run against an already packaged release, including language editions and
// membership walls. Usage: node scripts/test-platform-fit.cjs dist 375 1440
// Supply data-site/public as the first argument to check the separate Data site.
const fs = require('node:fs');
const path = require('node:path');
const {chromium, webkit, devices} = require('playwright-core');
const {createServer} = require('./serve-static-preview.cjs');
const {canonicalPath} = require('./url-routing.cjs');

const root = path.resolve(process.argv[2] || 'dist');
const widths = process.argv.length > 3 ? process.argv.slice(3).map(Number) : [375, 1440];
const output = path.resolve('output/playwright/platform-fit', path.basename(root));
const routes = fs.readdirSync(root, {recursive:true}).filter(file => file.endsWith('.html')).map(canonicalPath).sort();
const documents = new Set(routes);
if (!routes.length || widths.some(n => !Number.isInteger(n) || n <= 0)) throw Error('Expected a published directory and positive viewport widths');
if (routes.length !== documents.size) throw Error('Multiple HTML files map to the same public URL');
fs.mkdirSync(output, {recursive:true});

// Limit data requests to the local preview. A static preview cannot serve the
// API, Firebase or edge functions. Record their status separately from assets.
const server = createServer({root});
server.prependListener('request', (req, res) => {
  res.setHeader('Content-Security-Policy', "default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'; connect-src 'self'; frame-src 'self'; object-src 'none'; form-action 'self'");
  if (/\.(js|css|woff2?|png|svg|jpg|webp)(\?|$)/.test(req.url)) res.setHeader('Cache-Control', 'public,max-age=900');
});

async function measure() {
  await document.fonts.ready;
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const root = document.documentElement;
  const visible = selector => [...document.querySelectorAll(selector)].filter(el => el.offsetWidth && el.offsetHeight);
  const brand = visible('#phone-header .phone-brand, .fw-header > .terminal-brand, .fw-header > .nav-logo')[0];
  const controls = visible('.fw-header .fw-menu, .fw-header .fw-find, .fw-header .fw-trade, #phone-header .phone-icon, #phone-header .phone-trade');
  const overlap = [];
  if (brand) {
    const a = brand.getBoundingClientRect();
    for (const control of controls) {
      const b = control.getBoundingClientRect();
      // Compare rectangles in both directions, including right-to-left editions.
      if (Math.min(a.right,b.right) > Math.max(a.left,b.left) + 1 &&
          Math.min(a.bottom,b.bottom) > Math.max(a.top,b.top) + 1) overlap.push(control.className);
    }
  }
  const gate = root.classList.contains('fynx-auth-pending') ? 'session'
    : document.querySelector('[data-member-read]') ? 'reader'
    : document.querySelector('.member-wall,.ftg-access') ? 'plan' : '';
  return {
    destination:location.pathname, title:document.title, gate,
    viewport:root.clientWidth, scroll:root.scrollWidth,
    content:!!document.body.innerText.trim() || !!visible('main img,main video,main canvas').length,
    brandOverflow:brand ? Math.max(0, brand.scrollWidth - brand.clientWidth) : null, overlap
  };
}

async function sweep(width, base) {
  const phone = width < 768;
  const browser = await (phone ? webkit : chromium).launch({
    executablePath:phone ? process.env.FYNX_WEBKIT_PATH : process.env.FYNX_CHROMIUM_PATH
  });
  const file = path.join(output, width + '.jsonl');
  fs.writeFileSync(file, '');
  let count = 0;
  const options = {...(phone ? devices['iPhone 13'] : {}), viewport:{width,height:phone ? 812 : 900},
    deviceScaleFactor:1, serviceWorkers:'block', baseURL:base};
  async function worker(queue, retry) {
    let context, page, row, used = 0;
    const failures = [];
    try {
      while (queue.length) {
        // Reserve a route before yielding to another worker during page creation.
        const route = queue.shift();
        if (!page || page.isClosed() || used >= 75) {
          await context?.close();
          context = await browser.newContext(options);
          page = await context.newPage();
          used = 0;
          page.on('pageerror', error => row.errors.push(error.message));
          page.on('response', response => {
            const url = new URL(response.url());
            if (url.origin !== base || response.status() < 400) return;
            const list = /^(?:\/api\/|\/fn\/)/.test(url.pathname) && !documents.has(url.pathname) ? row.services : row.missing;
            if (!list.includes(url.pathname)) list.push(url.pathname);
          });
        }
        row = {route, width, retry, errors:[], missing:[], services:[], issues:[]};
        used++;
        try {
          const response = await page.goto(route, {waitUntil:'load', timeout:25000});
          row.status = response?.status();
          if (retry) await page.waitForTimeout(400);
          // The shared menu may be mounted while WebKit is still loading the
          // phone navigation. Wait for the final header or its built-in fallback.
          await page.waitForFunction(() => !document.documentElement.matches('.phone-boot,.masthead-boot') ||
            !document.querySelector('script[src*="terminal-header.js"]'), null, {timeout:6000});
          Object.assign(row, await page.evaluate(measure));
          if (row.status !== 200) row.issues.push('document');
          if (!row.title || (!row.content && !row.gate)) row.issues.push('empty');
          if (row.viewport > width + 1 || row.scroll > row.viewport + 1) row.issues.push('overflow');
          if (row.brandOverflow > 1 || row.overlap.length) row.issues.push('header');
          if (row.errors.length) row.issues.push('runtime');
          if (row.missing.length) row.issues.push('assets');
        } catch (error) {
          row.issues.push('navigation');
          row.failure = error.message.slice(0, 220);
          used = 75;
        }
        if (row.issues.length) failures.push(route);
        fs.appendFileSync(file, JSON.stringify(row) + '\n');
        if (!retry && ++count % 250 === 0) console.log(width, count, '/', routes.length);
      }
    } finally { await context?.close(); }
    return failures;
  }
  try {
    const queue = routes.slice();
    const first = (await Promise.all([worker(queue, false), worker(queue, false)])).flat();
    const failed = first.length ? await worker(first.slice(), true) : [];
    console.log(width, browser.version(), {routes:routes.length, rechecked:first.length, failed:failed.length}, file);
    if (failed.length) {
      console.error(failed.slice(0,20));
      process.exitCode = 1;
    }
  } finally { await browser.close(); }
}

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    for (const width of widths) await sweep(width, 'http://127.0.0.1:' + server.address().port);
  } finally { server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
