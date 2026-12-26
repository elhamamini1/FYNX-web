#!/usr/bin/env node
'use strict';
/* Write the market signals pages (/markets/technical-ratings, /options-activity …) in the shared market shell and register them.
 * Arithmetic: assets/js/desk/signals-core.js. Data: terminal-data and research-data. Safe to run again.
 * Usage: node scripts/build-market-signals.cjs, then npm run build:site. */
const fs = require('node:fs'), path = require('node:path');
const {render, register} = require('./build-desk-pages.cjs');
const root = path.resolve(__dirname, '..'), V = '20261226-signals-1';
const read = f => fs.readFileSync(path.join(root, f), 'utf8'), write = (f, s) => fs.writeFileSync(path.join(root, f), s);
const esc = v => String(v).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const YAHOO = 'Prices come from Yahoo Finance and are delayed. FYNX collects them several times a day, and the time is shown at the top.', ARCHIVE = 'Ten-year prices come from Dukascopy, with the latest days from Yahoo Finance, for 17 markets.';
/* key, tab, heading, page title, description, script, keywords, guides, sources, links */
const pages = [
  ['technical-ratings', 'Ratings', 'Technical ratings', 'Technical ratings for stocks, currencies, crypto and commodities', 'See whether price trends point up or down for about 670 markets, read every check behind the score, and see what followed the same rating in the past.', 'signals-ratings', 'technical analysis summary rating trend moving averages rsi macd buy sell signal scanner', [
    ['How is the score made?', 'Price is compared with its short, medium and long averages, and momentum is checked with RSI, MACD and the 20-session change. Each of the four groups counts equally. The score runs from −100, where every check points down, to +100, where every check points up.'],
    ['Is a strong uptrend a reason to buy?', 'No. The rating describes what the price has already done. Open a market with ten years of history and you will often see no clear difference between what followed a strong rating and what followed any other day.'],
    ['What does “stretched” mean?', 'The price has moved unusually far, unusually fast: RSI above 70 or below 30, or a close more than two standard deviations from its 20-session average. A trend can stay stretched for weeks.']],
    YAHOO + ' ' + ARCHIVE + ' Large US stocks use 23 daily and 53 weekly closes, so their longer averages are weekly.', [['Support and resistance zones', '/markets/technical-levels'], ['Market breadth', '/markets/breadth'], ['Screener', '/screener'], ['Strategy backtester', '/tools/strategy-backtester']]],
  ['technical-levels', 'Levels', 'Support and resistance zones', 'Support and resistance levels where several methods agree', 'Find the price zones where averages, past highs and lows, Fibonacci, pivots and round numbers meet, with how often a move that size happened within a week.', 'signals-levels', 'support resistance confluence pivot points fibonacci bollinger moving average levels', [
    ['Why group levels into zones?', 'Two methods rarely give the same number to the cent. When several land within half of a typical day’s move, they are drawn as one zone, and the zone gets stronger with each different kind of method.'],
    ['Does price turn at these zones?', 'Sometimes. A zone shows where many people are looking, not where the price must stop. Use it to plan where an idea would be wrong, not to predict a turn.'],
    ['What is a typical day?', 'The average size of the daily change over the last 60 sessions. A zone three typical days away is a much longer trip than one half a day away.']],
    YAHOO + ' Zones use daily closing prices, plus the high and low of the latest session.', [['Pivot calculator', '/tools/pivot'], ['Fibonacci calculator', '/tools/fibonacci'], ['ATR stop distance', '/tools/atr-stop'], ['Position size', '/tools/position-size']]],
  ['options-activity', 'Options activity', 'Options activity and gamma', 'Unusual options activity, gamma exposure and expected moves', 'See gamma by strike, the flip point, call and put walls, contracts trading above their open interest, and the move priced into each expiry for 18 US stocks and funds.', 'signals-options', 'unusual options activity gamma exposure gex max pain expected move put call ratio open interest skew', [
    ['What is gamma exposure?', 'An estimate of how many dollars of stock option dealers would trade when the price moves 1%. It assumes dealers bought the calls and sold the puts. Nobody publishes their real positions, so treat it as a rough picture.'],
    ['What is the flip point?', 'The price where the estimate changes from positive to negative. Above it, hedging tends to calm the market. Below it, hedging tends to add to moves.'],
    ['Is a busy contract a signal?', 'Not by itself. A large trade can be a bet, a hedge, or one leg of a bigger position. The volume does not say who bought.']],
    'Option quotes come from Cboe, delayed by 15 minutes. Open interest is counted once a day, before trading starts.', [['Options payoff', '/tools/options-payoff'], ['Option pricing and Greeks', '/tools/option-pricing'], ['Volatility', '/markets/volatility'], ['Options basics', '/learn/options-howto']]],
  ['seasonality', 'Seasonality', 'Seasonality', 'Seasonality charts: how each month has gone for 17 markets', 'Ten years of monthly changes for the S&P 500, gold, Bitcoin and the main currency pairs, with this year drawn against the average year.', 'signals-seasonality', 'seasonals seasonality monthly returns best month worst month average year history', [
    ['How should you read an average month?', 'Look at how often it rose, not only at the average. One very large year can lift the average of a month that usually did little.'],
    ['Does the pattern repeat?', 'Often it does not. With twelve months and ten years, some month will look special by chance alone. FYNX marks a month only when its average is large for how much it varies.'],
    ['Why ten years?', 'That is the history FYNX holds for these markets. It covers few complete market cycles, so it says little about rare events.']],
    ARCHIVE + ' They exclude dividends.', [['Market history', '/markets/historical-data'], ['Market studies', '/research/studies'], ['Market memory', '/market-memory'], ['Economic calendar', '/calendar']]],
  ['chart-replay', 'Chart replay', 'Chart replay', 'Chart replay: practice trading on real past charts', 'Step through real daily charts one bar at a time, buy or sell with practice money, and compare your result with simply holding. The market and dates stay hidden until the end.', 'signals-replay', 'bar replay practice trading simulator backtest candlestick blind chart rewind history', [
    ['Why hide the market and the dates?', 'If you know it is March 2020, you know what happens next. With the name, the dates and the real prices hidden, you decide from the chart alone.'],
    ['What does the result tell you?', 'Little from one run. Do at least twenty and look at the average against holding. Most people find it hard to beat holding, which is worth learning with practice money.'],
    ['How are trades filled?', 'At the closing price of the bar you see, with 0.05% taken each time you open or close. Every position uses the whole balance. Real trading adds gaps, wider spreads and the pull of real money.']],
    ARCHIVE, [['Paper trading at today’s prices', '/paper-trading'], ['Strategy backtester', '/tools/strategy-backtester'], ['Trading journal', '/journal'], ['Chart patterns', '/markets/patterns']]],
  ['ratios', 'Ratios', 'Market ratios', 'Market ratios: gold to silver, Dow to gold, copper to gold and more', 'Sixteen ratios that show which side of the market is winning, each with its place in its own history. Build your own from 180 markets.', 'signals-ratios', 'gold silver ratio dow gold ratio copper gold ratio bitcoin gold ratio relative strength intermarket spread', [
    ['What does a ratio show?', 'One price divided by another. When it rises, the first market is doing better, even if both are falling.'],
    ['Does a ratio return to its average?', 'Not always. Some ratios drift for decades because the world changed. An extreme reading is a reason to ask why, not a trade.'],
    ['Why are some shown as a gap?', 'Yields and the two oil prices are subtracted instead of divided, because the difference is what traders watch.']],
    YAHOO + ' ' + ARCHIVE, [['Compare investments', '/markets/compare'], ['Correlation', '/markets/correlation'], ['Commodity prices', '/markets/commodities'], ['Sectors', '/markets/sectors']]],
  ['currency-strength', 'Currency strength', 'Currency strength', 'Currency strength meter: eight major currencies ranked', 'See which major currencies are strongest and weakest over a day, a week or a year, how they got there, and how every pair moved.', 'signals-strength', 'currency strength meter forex heat map strongest weakest currency matrix', [
    ['How is strength measured?', 'Each currency’s move is compared with the average move of the other seven. The dollar gets a figure in the same way, so it is not just the other side of every pair.'],
    ['Why look at one currency, not a pair?', 'EUR/USD can rise because the euro is strong or because the dollar is weak. The ranking tells you which.'],
    ['Is this live?', 'No. It uses daily closing prices, so it suits people who hold for days or weeks. It will not follow a fast move after a news release.']],
    YAHOO, [['Exchange rates', '/markets/exchange-rates'], ['Trader positions (COT)', '/markets/cot'], ['Central bank rates', '/tools/interest-rates'], ['Pip value', '/tools/pip']]],
  ['crypto-sectors', 'Crypto sectors', 'Crypto sectors', 'Crypto sectors: which parts of the market are moving', 'Compare networks, finance tokens, AI, meme coins and six more groups by value, trading and change, then open the coins inside each one.', 'signals-crypto', 'crypto categories sectors heat map bitcoin dominance altcoin season defi ai meme layer 1 coins', [
    ['Why do the sectors add up to more than the market?', 'A coin can belong to several groups. Many finance tokens also run on Solana, for example, and count in both.'],
    ['What is Bitcoin’s share?', 'Bitcoin’s value divided by the value of the 500 coins covered here. Sites that count thousands of coins get a slightly lower figure.'],
    ['Why leave stablecoins out of the sectors?', 'They are built to stay at one dollar. Counting them would make a sector look calmer than its coins really are.']],
    'Coin prices, values and categories come from CoinGecko.', [['Crypto charts', '/markets/crypto'], ['Market value calculator', '/markets/crypto-what-if'], ['Crypto news', '/news/crypto-news'], ['Crypto basics', '/learn/crypto-howto']]],
  ['crypto-what-if', 'Crypto what if', 'Crypto market value calculator', 'What if a coin had Bitcoin’s market cap? Crypto price calculator', 'Work out a coin’s price if it reached the market value of Bitcoin, Ether or any other coin, and what your holding would be worth.', 'signals-crypto', 'market cap calculator what if price coin with market cap of bitcoin ethereum potential', [
    ['How does the sum work?', 'Price is market value divided by the number of coins. Take another coin’s market value, divide it by this coin’s supply, and you get the price.'],
    ['Why is a low price not the same as cheap?', 'A coin at $0.01 can already be worth billions if there are enough coins. The multiple shown here tells you how much bigger the whole coin would have to be.'],
    ['Can a small coin really reach Bitcoin’s size?', 'The calculator does not say. It shows how much money the market would have to believe the coin is worth, which is usually the useful part.']],
    'Coin prices and values come from CoinGecko.', [['Crypto sectors', '/markets/crypto-sectors'], ['Crypto profit', '/tools/crypto'], ['Impermanent loss', '/tools/defi-calculator'], ['Crypto charts', '/markets/crypto']]]
].map(([key, tab, h1, name, description, script, keywords, guides, sources, links]) => ({key, tab, h1, name, description, script, keywords: h1 + ' ' + keywords, guides, note: sources, links, file: 'markets/' + key + '.html', category: 'Markets', lead: description, body: '', how: '', sources: [], image: 'research', scripts: ['signals-core', 'signals-ui', script]}));
const url = p => '/' + p.file.replace(/\.html$/, '');
function main(p) {
  const nav = pages.map(x => `<a href="${url(x)}"${x === p ? ' aria-current="page"' : ''}>${esc(x.tab)}</a>`).join('');
  return `<main id="main" class="research-main md" data-signals="${p.key}">
  <nav class="md-nav" aria-label="Market signals">${nav}</nav>
  <div class="md-title"><div><h1>${esc(p.h1)}</h1><p>${esc(p.description)}</p></div>${p.key === 'chart-replay' ? '' : '<div class="md-commands"><button id="sg-refresh" type="button">Refresh ↻</button></div>'}</div>
  <p id="sg-status" class="md-meta" role="status">Loading…</p>
  <div id="desk-tool" tabindex="-1"><div id="sg-out"></div></div>
  <noscript>Enable JavaScript to see the latest figures. <a href="/data-sources">View FYNX sources</a></noscript>
  <section class="md-notes" aria-label="How to read this page">${p.guides.map(([q, a]) => `<div><h2>${esc(q)}</h2><p>${esc(a)}</p></div>`).join('')}</section>
  <section class="md-notes"><div><h2>About these figures</h2><p>${esc(p.note)} They are for information and education. Nothing here is investment advice. <a href="/data-sources">Data sources</a> · <a href="/risk-disclosure">Risk disclosure</a></p></div>
    <div><h2>Keep going</h2><nav aria-label="Related pages">${p.links.map(([t, h]) => `<a href="${h}">${esc(t)}</a>`).join('')}</nav></div></section>
</main>`;
}
function build() {
  const shell = read('tools/research-score.html');
  for (const p of pages) {
    const html = render(shell, p).replace(/<main[\s\S]*<\/main>/, () => main(p)).replace('<body ', '<body data-no-assistant ').replace(/<script src="\/assets\/js\/live-pulse\.js[^>]*><\/script>/, '')
      .replace('Skip to the tool', 'Skip to the figures')
      .replace(/<link rel="stylesheet" href="\/assets\/css\/desk-pages\.css[^>]*>/, `<link rel="stylesheet" href="/assets/css/market-discovery.css?v=20261224-discovery-2">\n<link rel="stylesheet" href="/assets/css/market-signals.css?v=${V}">`)
      .replace(/(\/assets\/js\/desk\/signals-[^"?]+\.js)\?v=[^"]+/g, '$1?v=' + V);
    write(p.file, html);
  }
  register(pages, url);
  console.log(`Market signals written: ${pages.length}`);
}
if (require.main === module) build();
module.exports = {pages, url, build};
