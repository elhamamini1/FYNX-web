'use strict';
// Offline browser test of the genuine Earnings renderer with synthetic SEC and price history.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const asset = process.env.FYNX_EARNINGS_ASSET || path.join(__dirname, '../assets/js/terminal/earnings.js');
(async () => {
  const browser = await chromium.launch({executablePath: process.env.FYNX_CHROMIUM_PATH, args: ['--no-sandbox']});
  try {
    for (const width of [1365, 390, 320]) {
      const page = await browser.newPage({viewport: {width, height: 800}, acceptDownloads: true});
      await page.route('**/*', route => route.abort());
      await page.setContent('<main></main>');
      await page.evaluate(() => {
        const day = Array.from({length: 300}, (_, i) => new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10));
        const rows = [[55, 'before open'], [110, 'during market'], [160, 'after close'], [210, 'unknown']];
        const el = (tag, cl, t) => { const n = document.createElement(tag); if (cl) n.className = cl; if (t) n.textContent = t; return n; };
        const note = t => el('p', '', t);
        window.calls = 0;
        window.FX = {
          el, svg: tag => document.createElementNS('http://www.w3.org/2000/svg', tag), btn: (t, cl, click) => { const b = el('button', cl, t); b.onclick = click; return b; },
          finite: Number.isFinite, S: {}, store: {get: () => '', set: () => {}},
          report: (tag, err) => { throw err; },
          QuantLab: {kpis: () => {}},
          QuantResearch: {
            loadBars: async () => ({day, c: day.map((_, i) => 100 + i), v: day.map((_, i) => i === 161 ? 400 : 100)}),
            ui: {note, label: () => {}, frame: () => ({w: innerWidth, h: 240, s: document.createElementNS('http://www.w3.org/2000/svg', 'svg')}), card: (title, ...ns) => { const n = el('section'); n.append(el('h2', '', title), ...ns); return n; }, chartBox: () => el('div'), lineChart: () => {}, symbolBox: () => el('input'), chips: () => el('div')}
          },
          loadDirectory: async () => [], findCompany: () => ({name: 'Synthetic AAPL', cik: 1}),
          getJSON: async () => { window.calls++; return {source: 'Synthetic', releases: rows.map(([i, session]) => ({filed: day[i], session})), surprises: rows.slice(0, 3).map(([i]) => ({date: day[i], surprisePct: 10}))}; },
          PANELS: {}, PANEL_DESC: {}, LINK_LABEL: {}, RENDER: {}, PAGE_NAMES: [], EXTRA_GROUPS: [],
          PAGES: {setHead: () => {}, add: (name, _, fn) => { if (name === 'earnprev') window.renderEarnings = fn; }}
        };
      });
      await page.addScriptTag({path: asset});
      await page.evaluate(() => { window.FynxTerminalPlugins[0](window.FX, window.FX.PAGES); return window.renderEarnings(document.querySelector('main'), 'AAPL'); });
      const timing = page.getByLabel('SEC filing session', {exact: true});
      await timing.waitFor({timeout: 1500});
      const csvButton = page.getByRole('button', {name: 'Download shown releases (CSV)'});
      assert.equal(await page.locator('tbody tr').count(), 4);
      const volume = page.getByText(/^Reaction-day volume:/);
      assert.match(await volume.innerText({timeout:1500}), /1\.00×.*4 of 4 releases/);
      await timing.focus();
      // Native macOS selects do not change value on End. Use keyboard
      // type-ahead for "Filing time unavailable" and verify the actual filter.
      await timing.press(process.platform === 'darwin' ? 'f' : 'End');
      await page.waitForFunction(() => document.querySelector('[aria-label="SEC filing session"]').value === 'unknown');
      assert.equal(await page.locator('tbody tr').count(), 1);
      await timing.selectOption('after close');
      await page.getByLabel('Reaction day vs S&P 500', {exact: true}).selectOption('flat');
      assert.match(await page.locator('tbody').innerText(), /after close/);
      assert.equal(await page.locator('tbody tr').count(), 1);
      assert.match(await volume.innerText(), /4\.00×.*1 of 1 release/);
      const [download] = await Promise.all([page.waitForEvent('download'), csvButton.click()]);
      assert.equal(download.suggestedFilename(), 'fynx-earnings-AAPL-all-flat-after-close.csv');
      const lines = (await fs.readFile(await download.path(), 'utf8')).trim().split('\r\n');
      assert.equal(lines.length, 2);
      assert.match(lines[1], /,after close,/);
      await page.getByLabel('Filter by EPS surprise').selectOption('miss');
      assert.equal(await page.locator('tbody tr').count(), 0);
      assert.equal(await csvButton.isDisabled(), true);
      assert.equal(await volume.isVisible(), false);
      assert.equal(await page.evaluate(() => window.calls), 1);
      console.log(width + ': keyboard, combined filters, empty state, CSV, single research request passed');
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
