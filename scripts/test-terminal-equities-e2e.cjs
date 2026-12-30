'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {open} = require('./prodesk-browser.cjs');

// Deterministic browser fixtures, served only by the isolated terminal harness.
const stamp = '2026-06-24T16:00:00.000Z';
const symbols = ['AAPL', 'MSFT', 'NVDA'];
const rows = Array.from({length: 230}, (_, i) => ({
  date: new Date(Date.UTC(2026, 5, 24) - (229 - i) * 86400000).toISOString().slice(0, 10),
  open: 90 + i / 10,
  high: 92 + i / 10,
  low: 89 + i / 10,
  close: 91 + i / 10,
  volume: 100000 + i
}));
const sample = {
  samples: {
    'terminal-data/scanner.json': {
      version: 1,
      generatedAt: stamp,
      stocks: {
        asOf: stamp,
        fields: ['symbol', 'name', 'price', 'changePct', 'volume'],
        rows: [
          ['MSFT', 'Two', 200, -4, 300],
          ['AAPL', 'One', 112, 3, 80],
          ['NVDA', 'Three', 138, 0, 700]
        ]
      }
    }
  },
  market: {
    chart: ({symbol}) =>
      symbols.includes(symbol)
        ? {
            symbol,
            name: symbol + ' example',
            rows,
            price: 113.9,
            previousClose: 110,
            changePercent: 3.55,
            dayHigh: 115,
            dayLow: 109,
            asOf: stamp,
            currency: 'USD'
          }
        : null,
    search: ({q}) => ({
      news: [{publisher: 'Example', title: q + ' article', publishedAt: stamp, url: 'https://example.com/' + q}]
    }),
    quotes: () => ({quotes: {}}),
    actions: () => ({dates: ['2025-12-30'], splits: [], dividends: []})
  },
  research: {
    directory: () => ({companies: symbols.map((symbol, i) => ({symbol, name: symbol, cik: i + 100}))}),
    filings: ({cik}) => ({
      cik,
      filings: [
        ['10-K', 'annual'],
        ['4', 'insider'],
        ['UPLOAD', 'other']
      ].map(([form, group]) => ({
        group,
        form,
        filed: '2026-01-01',
        description: 'Report ' + cik,
        items: [],
        index: 'https://www.sec.gov/Archives/' + cik
      })),
      secURL: 'https://www.sec.gov/'
    }),
    equity: ({symbol}) => ({symbol, read: {ratings: stamp}, ratings: {consensus: 'Example consensus', brokers: []}})
  }
};
for (const width of [1440, 390]) {
  test('Equities · keyboard, linked groups, indicators, saved layout and research at ' + width, async (t) => {
    const {page, browser, errors} = await open({...sample, width, height: 920, touch: width === 390});
    t.after(() => browser.close());
    page.setDefaultTimeout(6000);
    await page
      .getByRole('button', {name: 'Reject optional cookies'})
      .first()
      .click({timeout: 2600})
      .catch(() => {});
    const root = page.locator('.eq-root'),
      panel = (k) => root.locator('.eq-pane[data-kind=' + k + ']');
    const button = (label) => root.getByRole('button', {name: label, exact: true}).first();
    const select = (label, v) => root.getByLabel(label, {exact: true}).first().selectOption(v);
    const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('fx-term-equities-v1')));
    if (width === 1440) {
      await page.locator('#fx-tb-markets').click();
      await page.locator('#fx-tb-markets-menu').getByText('Equities workspace', {exact: true}).click();
    } else await page.evaluate(() => window.__T.run('EQUITIES AAPL'));
    await root.locator('canvas').waitFor();
    assert.equal(await root.locator('.eq-pane').count(), 6);
    assert.ok(await root.evaluate((n) => n.scrollWidth <= n.clientWidth + 1));
    assert.ok(await root.locator('canvas').evaluate((c) => c.width > 140 && c.height > 50));
    assert.match(page.url(), /#equities\/AAPL$/);
    await button('Saved layouts').click();
    await root.getByLabel('Layout name').fill('Default AAPL');
    await button('Save layout').click();
    await button('Open layout Default AAPL').waitFor();
    await button('Saved layouts').click();
    await select('Price chart link group', 'pin');
    await button('Link MSFT').click();
    assert.match(page.url(), /#equities\/MSFT$/);
    await panel('news').getByText('MSFT article', {exact: true}).waitFor();
    assert.match(await panel('chart').locator('.eq-head').textContent(), /AAPL/);
    assert.match(await panel('company').locator('.eq-head').textContent(), /MSFT/);
    await select('Filing type', 'letters');
    assert.equal(await root.locator('.eq-filing').count(), 1);
    assert.match(await root.locator('.eq-filing').textContent(), /UPLOAD.*Report 101/);
    await select('Rank movers', 'Active');
    await root.locator('button.eq-mrow').first().waitFor();
    assert.match(await root.locator('button.eq-mrow').first().innerText(), /NVDA/);
    await button('Link mover NVDA').click();
    await select('Company view', 'analysts');
    await panel('company').getByText('Example consensus').waitFor();
    await root.getByLabel('Filter news').fill('article');
    await select('Chart style', 'Area');
    assert.equal(await root.getByLabel('Filter news').inputValue(), 'article');
    await root.locator('summary').click();
    await root.getByLabel('Bollinger 20 ±2σ', {exact: true}).check();
    await button('Favorite Bollinger 20 ±2σ').click();
    await button('Show favorite studies').click();
    assert.equal(await root.locator('.eq-study[data-study]:visible').count(), 1);
    await button('Show favorite studies').click();
    await root.getByLabel('Custom average', {exact: true}).check();
    await select('Average type', 'EMA');
    await root.getByLabel('Average period').fill('16');
    await select('Lower study', 'macd');
    await button('Apply studies').click();
    await root.locator('.eq-legend').getByText(/MACD/).waitFor();
    assert.match(await root.locator('.eq-legend').innerText(), /BB\+/);
    await root.locator('canvas').press('ArrowLeft');
    assert.match(await root.locator('.eq-read').innerText(), /2026-06-23/);
    await button('Expand Price chart').click();
    assert.equal(await root.locator('.eq-pane').count(), 1);
    await button('Restore Price chart').click();
    await select('News link group', 'B');
    await select('Watchlist link group', 'B');
    await button('Link AAPL').click();
    assert.match(await panel('news').locator('.eq-head').innerText(), /AAPL/);
    assert.match(page.url(), /#equities\/NVDA$/);
    await button('Remove Movers').click();
    assert.equal(await root.locator('.eq-pane').count(), 5);
    await button('Undo workspace change').click();
    assert.equal(await root.locator('.eq-pane').count(), 6);
    await button('Redo workspace change').click();
    await select('Add pane', 'movers');
    await button('Edit pane layout').click();
    await select('Workspace theme', 'contrast');
    await button('Move Price chart earlier').click();
    await button('Edit pane layout').click();
    if (width === 1440) {
      const w = await panel('chart').evaluate((n) => n.clientWidth);
      await root.getByRole('separator', {name: 'Resize columns'}).first().press('ArrowRight');
      assert.ok((await panel('chart').evaluate((n) => n.clientWidth)) > w);
      await root.getByRole('separator', {name: 'Resize row'}).first().press('ArrowDown');
      assert.ok((await stored()).heights[0] > 250);
    }
    const saved = await stored();
    assert.equal(saved.theme, 'contrast');
    assert.equal(saved.panes[0].kind, 'chart');
    assert.equal(saved.panes[0].pin, 'AAPL');
    assert.equal(saved.panes[0].period, 16);
    assert.equal(saved.panes[0].average, 'EMA');
    assert.equal(saved.panes[0].lower, 'macd');
    assert.equal(saved.panes[0].style, 'Area');
    assert.equal(saved.groups.A, 'NVDA');
    assert.equal(saved.groups.B, 'AAPL');
    assert.equal(await root.evaluate((n) => n.scrollWidth - n.clientWidth), 0);
    await page.reload({waitUntil: 'domcontentloaded'});
    await root.locator('canvas').waitFor();
    assert.equal(await root.locator('.eq-pane').first().getAttribute('data-kind'), 'chart');
    assert.match(await panel('chart').locator('.eq-head').innerText(), /AAPL/);
    await panel('news').locator('.eq-story').first().click();
    await page.locator('.pg-article').waitFor();
    await page.goBack();
    await root.locator('canvas').waitFor();
    assert.match(page.url(), /#equities\/NVDA$/);
    await button('Saved layouts').click();
    await button('Open layout Default AAPL').click();
    assert.match(page.url(), /#equities\/AAPL$/);
    assert.equal(await root.locator('.eq-pane').first().getAttribute('data-kind'), 'company');
    await button('Undo workspace change').click();
    assert.match(page.url(), /#equities\/NVDA$/);
    await button('Saved layouts').click();
    await button('Remove layout Default AAPL').click();
    await button('Confirm removal').click();
    assert.equal(await button('Open layout Default AAPL').count(), 0);
    assert.deepEqual(errors, []);
  });
}

test('Equities · missing sources fail independently, watchlist changes never leak into a ticker link', async (t) => {
  const {browser, page, errors, go} = await open({
    ...sample,
    width: 1180,
    research: {...sample.research, filings: () => null, equity: () => null},
    before: () => {
      localStorage.setItem(
        'fx-term-mywl',
        JSON.stringify({lists: [{name: 'Private', items: [{s: 'AAPL', n: 'private note'}, {s: 'MSFT'}]}]})
      );
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (s) => {
            window.link = s;
          }
        }
      });
    }
  });
  t.after(() => browser.close());
  page.setDefaultTimeout(5500);
  await page
    .getByRole('button', {name: 'Reject optional cookies'})
    .first()
    .click({timeout: 2600})
    .catch(() => {});
  await go('equities', 'AAPL');
  const root = page.locator('.eq-root');
  await root.getByText('SEC filing index unavailable.').waitFor();
  await root.getByLabel('Company view').selectOption('analysts');
  await root.getByText('Nasdaq analyst data unavailable.').waitFor();
  await root.locator('canvas').waitFor();
  await root.getByText('AAPL article', {exact: true}).waitFor();
  await root.getByRole('button', {name: 'Link MSFT', exact: true}).click();
  await root.getByRole('button', {name: 'Copy ticker link without private settings'}).click();
  await root.getByText('MSFT link copied').waitFor();
  assert.equal(await page.evaluate(() => window.link), 'https://www.fynxfinanceworld.com/terminal.html#equities/MSFT');
  assert.doesNotMatch(await page.evaluate(() => localStorage.getItem('fx-term-equities-v1')), /private/i);
  assert.deepEqual(errors, []);
});

test('Equities · historical N-PORT lookup keeps the ticker when issuer files are unavailable', async (t) => {
  const {browser, page, go} = await open({...sample, research: {...sample.research, equity: () => null}});
  t.after(() => browser.close());
  page.setDefaultTimeout(7500);
  await go('equities', 'AAPL');
  await page.locator('.eq-root').getByLabel('Company view').selectOption('funds');
  await page.getByText('iShares holdings unavailable.').waitFor();
  const link = page.getByRole('link', {name: /SEC funds reporting AAPL/});
  const url = new URL(await link.getAttribute('href'), page.url());
  assert.equal(url.pathname + url.search + url.hash, '/markets/funds?holding=AAPL#holdings');
  // The local harness serves files directly, without the clean-URL router.
  url.pathname += '.html';
  await page.goto(url.href, {waitUntil: 'domcontentloaded'});
  await page.getByRole('heading', {name: 'Funds reporting AAPL'}).waitFor();
  assert.equal(await page.locator('#fc-controls input').inputValue(), 'AAPL');
  const first = page.locator('#fc-results tbody tr').first();
  assert.match(await first.textContent(), /AAPL/);
  assert.match(
    await first.getByText('SEC filing', {exact: false}).first().getAttribute('href'),
    /^https:\/\/www\.sec\.gov\/Archives\//
  );
});
