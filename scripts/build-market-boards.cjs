#!/usr/bin/env node
'use strict';
/* Write the public market boards (/markets/stocks, /markets/futures …) in the shared market shell and register them.
 * Instruments: assets/js/desk/board-core.js. Quotes: terminal-data/boards.json. Safe to run again. */
const fs = require('node:fs'), path = require('node:path');
const {render, register} = require('./build-desk-pages.cjs');
const {BOARDS, sections} = require('../assets/js/desk/board-core.js');
const {UNIVERSE} = require('./refresh-terminal-markets.cjs');
const instruments = UNIVERSE.map(([symbol, name, group]) => ({symbol, name, group}));
const root = path.resolve(__dirname, '..'), V = '20261226-boards-3';
const read = f => fs.readFileSync(path.join(root, f), 'utf8'), write = (f, s) => fs.writeFileSync(path.join(root, f), s);
const esc = v => String(v).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
/* key, board, menu label, heading, title, description, news section, guides, further links */
const pages = [
  ['stocks', 'stocks', 'Stocks', 'Stocks', 'Stock prices today: large US companies', 'Prices for 30 large US companies, with the day’s move, changes over a week, a month and the year, and the 52-week range.', 'stocks', [
    ['What moves a share price?', 'Results, forecasts and news about the company, but also interest rates and the mood of the whole market. Compare a stock with its sector before deciding the news is about the company.'],
    ['How do you read the 52-week range?', 'The marker shows where today’s price sits between the lowest and highest price of the past year. Near the top is not “expensive” and near the bottom is not “cheap”. That depends on earnings and growth.'],
    ['Does the change include dividends?', 'No. These are price changes only. A stock that pays dividends returned more than the figure shown.']],
    [['Screener', '/screener'], ['Stock ideas', '/markets/stock-ideas'], ['Trending stocks', '/markets/trending'], ['Company rankings', '/markets/rankings'], ['Earnings calendar', '/earnings'], ['Company financials', '/tools/company-financials']]],
  ['indexes', 'indexes', 'Indexes', 'World indexes', 'World stock indexes today: Americas, Europe and Asia', 'Follow the S&P 500, Nasdaq, Dow, FTSE 100, DAX, Nikkei, Hang Seng and other indexes, with volatility gauges beside them.', 'markets', [
    ['Why do indexes in different regions show different days?', 'Exchanges open and close at different hours. Tokyo has finished before New York opens. Check the time in the last column before comparing two moves.'],
    ['What is the VIX?', 'It is worked out from S&P 500 option prices and shows how much movement traders expect over the next 30 days. A higher number means wider expected swings, not a falling market.'],
    ['Is the Dow the same as the market?', 'The Dow holds 30 companies and weights them by share price. The S&P 500 holds about 500 and weights them by size, so it describes the US market better.']],
    [['Market hours', '/tools/market-hours'], ['Market breadth', '/markets/breadth'], ['Volatility', '/markets/volatility'], ['World Monitor', '/world']]],
  ['futures', 'futures', 'Futures', 'Futures', 'Futures prices today: indexes, oil, gold, crops, bonds', 'Front-month futures for US stock indexes, energy, metals, farm goods, Treasuries and currencies, from CME, ICE and other exchanges.', 'commodities', [
    ['What is a futures contract?', 'An agreement to buy or sell something at a set price on a set date. Most traders close the contract before that date and never touch the oil or the wheat.'],
    ['What does “front month” mean?', 'The contract that expires soonest. When it expires, the quote switches to the next one, and the price can jump without anything having happened in the market.'],
    ['Why are futures risky?', 'You post a small deposit, called margin, for a much larger position. A small move against you can cost more than the deposit.']],
    [['Margin calculator', '/tools/margin'], ['Futures basics', '/learn/futures-howto'], ['Trader positions (COT)', '/markets/cot'], ['Overnight desk', '/markets/overnight']]],
  ['rates-bonds', 'rates-bonds', 'Rates & Bonds', 'Rates and bonds', 'US Treasury yields, bond futures and bond funds today', 'US Treasury yields from three months to 30 years, the yield curve, Treasury futures and the main bond funds in one place.', 'fixed-income', [
    ['Why do bond prices fall when yields rise?', 'A bond pays a fixed amount. When new bonds pay more, buyers will only take the older one at a lower price. Longer bonds move more.'],
    ['What is a basis point?', 'One hundredth of a percentage point. A yield that goes from 4.00% to 4.25% rose 25 basis points, written 25 bp. Every change on this page for a yield is in basis points.'],
    ['What does an inverted yield curve mean?', 'Short-term yields are above long-term ones. It often means investors expect rate cuts. It has come before several US recessions, but not on a fixed timetable.']],
    [['Bond calculator', '/tools/bond-calculator'], ['Money and rates', '/financial-system/money-and-rates'], ['Central bank rates', '/tools/interest-rates'], ['Bond basics', '/learn/bonds-howto']]],
  ['exchange-rates', 'currencies', 'Currencies', 'Currencies', 'Exchange rates today: major, cross and emerging currencies', 'Rates for the major currency pairs, crosses, emerging-market currencies and the US Dollar Index, with changes over a week, a month and the year.', 'forex', [
    ['How do you read a pair?', 'EUR/USD at 1.10 means one euro costs 1.10 dollars. When the number rises, the first currency got stronger against the second.'],
    ['Can you trade at these rates?', 'No. They are delayed market rates. A bank, card or broker adds its own margin. The money transfer tool shows what a real transfer costs.'],
    ['What is the Dollar Index?', 'It measures the dollar against six currencies. The euro makes up more than half of it, so it often moves opposite to EUR/USD.']],
    [['Currency converter', '/markets/currencies'], ['Currency strength meter', '/markets/currency-strength'], ['Money transfer cost', '/tools/money-transfer-cost'], ['Pip value', '/tools/pip'], ['Forex news', '/news/forex']]],
  ['commodities', 'commodities', 'Commodities', 'Commodities', 'Commodity prices today: oil, gold, metals and crops', 'Futures prices for energy, metals and farm goods, and the main commodity funds, with the day’s move and the 52-week range.', 'commodities', [
    ['Why are some prices in cents?', 'US exchanges quote grains, coffee, sugar and cattle in cents. Corn at 450 means $4.50 a bushel.'],
    ['Why does gold rise when people worry?', 'Gold pays no interest and depends on nobody’s promise to pay. Buyers turn to it when they doubt currencies or expect lower real rates. It can still fall sharply.'],
    ['Is a commodity fund the same as the commodity?', 'Not quite. Funds such as USO hold futures and must keep replacing them, which can make the fund lag the price of oil over time.']],
    [['Official commodity series', '/financial-system/commodity-prices'], ['Energy prices', '/markets/energy'], ['Trader positions (COT)', '/markets/cot'], ['Commodities news', '/news/commodities']]],
  ['energy', 'energy', 'Energy', 'Energy', 'Energy prices today: oil, natural gas and gasoline', 'Crude oil, natural gas, gasoline and heating oil futures, with energy funds, large producers and oil volatility.', 'energy', [
    ['What is the difference between WTI and Brent?', 'WTI is the US benchmark, delivered in Oklahoma. Brent comes from the North Sea and prices most of the oil sold worldwide. Brent is usually a few dollars higher.'],
    ['Why does natural gas move so much?', 'It is hard to store and heating demand depends on the weather. A change in the forecast can move the price by several percent in a day.'],
    ['When is US oil inventory data published?', 'The Energy Information Administration normally reports on Wednesday mornings, New York time. Holidays move it.']],
    [['Energy news', '/news/energy'], ['Commodity prices', '/markets/commodities'], ['Economic calendar', '/calendar'], ['Company emissions', '/tools/carbon-and-esg']]],
  ['sectors', 'sectors', 'Sectors', 'Sectors', 'Stock market sectors today: S&P 500 sectors and themes', 'See which parts of the stock market lead or lag, using the 11 S&P 500 sector funds and 16 funds for industries and themes.', 'markets', [
    ['What do these figures measure?', 'Each row is an exchange-traded fund that holds the companies of a sector. Its price follows the sector closely, minus a small fee.'],
    ['Why do sectors matter?', 'Companies in one sector share costs, customers and rules. If a bank falls 2% while financials fall 2%, the news is probably about banks, not that bank.'],
    ['What is sector rotation?', 'Money moving from one group of stocks to another, for example from technology to utilities when investors want steadier earnings.']],
    [['Sector heat map', '/markets/breadth'], ['Market heatmap', '/tools/research-heatmap'], ['Industry analysis', '/tools/industry-analysis'], ['Industries news', '/news/industries']]],
  ['etfs', 'etfs', 'ETFs', 'ETFs', 'ETF prices today: stock, bond, commodity and theme funds', 'Prices and changes for about 50 widely used US exchange-traded funds, grouped by what they hold.', 'etfs', [
    ['What is an ETF?', 'A fund that holds a basket of stocks, bonds or other assets and trades on an exchange like a share. One purchase buys a small piece of everything in the basket.'],
    ['What does an ETF cost?', 'A yearly fee, called the expense ratio, taken out of the fund, plus the gap between buying and selling prices. Compare both before choosing.'],
    ['Do these changes include payouts?', 'No. Bond and dividend funds return more than the price change shows, because they also pay income.']],
    [['Compare funds', '/tools/fund-comparison'], ['Compare investments', '/markets/compare'], ['ETF news', '/news/etfs'], ['Fund basics', '/learn/funds-howto']]]
].map(([key, board, label, h1, name, description, news, guides, links]) => ({key, board, label, h1, name, description, news, guides, links, file: 'markets/' + key + '.html', category: 'Markets', lead: description, body: '', how: '', sources: [], image: 'research',
  scripts: ['board-core', 'market-board'], keywords: [h1, label, 'prices quotes today market data', ...BOARDS[board].map(x => x.title)].join(' ')}));
const url = p => '/' + p.file.replace(/\.html$/, '');
function main(p) {
  const nav = pages.map(x => `<a href="${url(x)}"${x === p ? ' aria-current="page"' : ''}>${esc(x.label)}</a>`).join('');
  // Keep useful, price-free coverage in the document when the feed is slow or unavailable.
  const coverage = sections(p.board, instruments).map(group =>
    `<div><h2>${esc(group.title)}</h2><p>${group.rows.map(r => esc(r.name) + ' (' + esc(r.symbol) + ')').join(' · ')}</p></div>`).join('');
  return `<main id="main" class="research-main md" data-market-board="${p.board}">
  <nav class="md-nav" aria-label="Market data">${nav}</nav>
  <div class="md-title"><div><h1>${esc(p.h1)}</h1><p>${esc(p.description)}</p></div><div class="md-commands"><button id="mb-refresh" type="button" disabled>Refresh ↻</button></div></div>
  <div class="mb-tools" id="desk-tool" tabindex="-1"><label><span>Find on this page</span><input id="mb-filter" type="search" placeholder="Name or symbol" autocomplete="off" maxlength="60" disabled></label><p id="mb-status" class="md-meta" role="status"></p></div>
  <div id="mb-tables"><section class="md-notes" aria-label="Instruments covered">${coverage}</section></div>
  <noscript>Enable JavaScript to see the latest quotes. <a href="/data-sources">View FYNX sources</a></noscript>${p.key === 'stocks' ? '\n  <section id="mb-movers" hidden></section>' : ''}
  <section id="mb-news" data-desk="${p.news}" hidden><h2>Latest news</h2><ul></ul><p class="md-meta"><a href="/news/${p.news}">More on this subject</a></p></section>
  <section class="md-notes" aria-label="How to read this page">${p.guides.map(([q, a]) => `<div><h2>${esc(q)}</h2><p>${esc(a)}</p></div>`).join('')}</section>
  <section class="md-notes"><div><h2>About these quotes</h2><p>Prices come from Yahoo Finance and are delayed. FYNX collects them every 15 minutes while its data job runs, and shows the time of each one. They are for information, not for placing trades. Nothing here is investment advice. <a href="/data-sources">Data sources</a> · <a href="/risk-disclosure">Risk disclosure</a></p></div>
    <div><h2>Keep going</h2><nav aria-label="Related pages">${p.links.map(([t, h]) => `<a href="${h}">${esc(t)}</a>`).join('')}</nav></div></section>
</main>`;
}
function build() {
  const shell = read('tools/research-score.html');
  for (const p of pages) {
    const html = render(shell, p).replace(/<main[\s\S]*<\/main>/, () => main(p)).replace('<body ', '<body data-no-assistant ').replace(/<script src="\/assets\/js\/live-pulse\.js[^>]*><\/script>/, '')
      .replace('Skip to the tool', 'Skip to the quotes')
      .replace(/<link rel="stylesheet" href="\/assets\/css\/desk-pages\.css[^>]*>/, `<link rel="stylesheet" href="/assets/css/market-discovery.css?v=20261224-discovery-2">\n<link rel="stylesheet" href="/assets/css/market-board.css?v=${V}">`)
      .replace(/<script src="\/assets\/js\/desk\/common\.js[^>]*><\/script>\n/, '<script src="/assets/js/coverage.js?v=20261221-story-photos-1" defer></script>\n').replace(/(\/assets\/js\/desk\/[^"?]+\.js)\?v=[^"]+/g, '$1?v=' + V);
    write(p.file, html);
  }
  register(pages, url);
  console.log(`Market boards written: ${pages.length}`);
}
if (require.main === module) build();
module.exports = {pages, url, build};
