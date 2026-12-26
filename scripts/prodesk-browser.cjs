'use strict';
/* Runs the real Terminal in Chromium against fixtures. No request leaves the machine. Snapshots come from FYNX_DATA (a folder
 * with one sub-folder per data branch) when it is set, otherwise from small built-in samples. Used by test-prodesk-e2e.cjs. */
const fs = require('node:fs'), path = require('node:path'), F = require('./prodesk-fixtures.cjs');
let chromium; try { ({chromium} = require('playwright')); } catch { ({chromium} = require('playwright-core')); }
const root = path.resolve(__dirname, '..'), ORIGIN = 'https://www.fynxfinanceworld.com', TYPES = {'.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png'};
const executablePath = process.env.FYNX_CHROMIUM_PATH || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const html = () => fs.readFileSync(path.join(root, 'terminal.html'), 'utf8').replace(/<!-- terminal-gate:start -->[\s\S]*?<!-- terminal-gate:end -->/, '').replace(/<!-- FYNX ADSENSE VERIFICATION START -->[\s\S]*?<!-- FYNX ADSENSE VERIFICATION END -->/, '').replace(/<script type="module"[^>]*><\/script>/g, '');
async function open({width = 1440, height = 900, touch = false, samples = {}, market = {}, research = {}, before} = {}) {
  const browser = await chromium.launch({executablePath, args: ['--no-sandbox']}), ctx = await browser.newContext({viewport: {width, height}, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, acceptDownloads: true}), page = await ctx.newPage(), errors = [], calls = [];
  page.on('pageerror', e => errors.push(String(e.stack || e).slice(0, 500))); if (before) await page.addInitScript(before);
  await page.route('**/*', async route => {
    const u = new URL(route.request().url()), json = (body, status = 200) => route.fulfill({status, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)}), q = Object.fromEntries(u.searchParams);
    if (/\/fn\/market\.js$/.test(u.pathname)) { calls.push(q); const r = market[q.op]?.(q); return r ? json(r) : json({error: 'Market data is temporarily unavailable.'}, 502); }
    if (/\/fn\/research\.js$|webResearchData$/.test(u.pathname)) { calls.push(q); const r = research[q.action]?.(q); return r?.status ? json({error: r.error}, r.status) : r ? json(r) : json({error: 'unavailable'}, 502); }
    if (u.origin === ORIGIN) { if (/^\/terminal(\.html)?$/.test(u.pathname)) return route.fulfill({contentType: 'text/html', body: html()}); const file = path.join(root, decodeURIComponent(u.pathname)); if (file.startsWith(root) && fs.existsSync(file) && fs.statSync(file).isFile()) { let body = fs.readFileSync(file); if (file.endsWith('terminal/app.js')) body = body.toString().replace('CORE.PG = PG;', 'CORE.PG = PG; window.__T = CORE;'); return route.fulfill({contentType: TYPES[path.extname(file)] || 'application/octet-stream', body}); } return route.fulfill({status: 404, body: ''}); }
    const m = /\/FYNX-web\/([\w-]+)\/(.+)$/.exec(u.pathname) || /FYNX-web@([\w-]+)\/(.+)$/.exec(u.pathname); if (m) { const key = m[1] + '/' + m[2]; if (samples[key]) return json(samples[key]); if (samples[key] === undefined && process.env.FYNX_DATA) { const f = path.join(process.env.FYNX_DATA, m[1], m[2]); if (fs.existsSync(f)) return route.fulfill({contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: fs.readFileSync(f)}); } return json({}, 404); }
    return route.fulfill({status: 204, body: ''});
  });
  await page.goto(ORIGIN + '/terminal.html', {waitUntil: 'domcontentloaded'}); await page.waitForFunction(() => window.__T?.ProDesk?.functions, null, {timeout: 60000});
  const go = async (name, arg, ready) => { await page.evaluate(([n, a]) => window.__T.PG.open(n, a), [name, arg]); if (ready) await page.waitForSelector(ready, {timeout: 20000}); await page.waitForTimeout(350); };
  const spill = () => page.evaluate(() => { const b = document.getElementById('fx-page-body'), W = document.documentElement.clientWidth; return {doc: document.documentElement.scrollWidth - W, bad: [...b.querySelectorAll('.pd-page *')].filter(n => { const r = n.getBoundingClientRect(); if (!r.width || r.right <= W + 1) return false; for (let p = n.parentElement; p && p !== b; p = p.parentElement) if (/(auto|scroll|hidden)/.test(getComputedStyle(p).overflowX)) return false; return true; }).slice(0, 4).map(n => n.className + ':' + (n.textContent || '').slice(0, 40))}; });
  return {browser, page, errors, calls, go, spill, text: () => page.evaluate(() => document.getElementById('fx-page-body').innerText)};
}
module.exports = {open, F};
