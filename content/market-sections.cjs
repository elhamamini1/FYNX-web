'use strict';
/* Reference material for sections whose stories already had their own feed before the topic sections: same shape as
 * content/topic-sections.cjs. Their story rules stay where they were (assets/js/content-relevance.js, "subjects"). */
module.exports = {
  forex: {
    deck: 'The dollar, the euro, the yen and other currencies, and the policies that move them.',
    points: [['Stronger against what?', 'A currency can rise against one and fall against another on the same day. Check the pair.'], ['Rates or fear?', 'Currencies follow expected interest rates, but in a scare money often moves to the dollar, the franc or the yen.'], ['Market or official rate?', 'Some countries set or manage their rate. The rate people really pay can differ.']],
    terms: [['Pair', 'Two currencies quoted together. The first is priced in the second.'], ['Pip', 'The small unit used to measure a move in a pair.'], ['Carry trade', 'Borrowing in a low-rate currency to hold a high-rate one.'], ['Intervention', 'A central bank buying or selling its own currency.']],
    sources: [['Federal Reserve H.10', 'Official US exchange rates.', 'https://www.federalreserve.gov/releases/h10/current/'], ['ECB reference rates', 'Daily euro rates.', 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html'], ['BIS data portal', 'Exchange rates and policy rates by country.', 'https://data.bis.org/']],
    tools: [['Exchange rates', 'Major, cross and emerging currencies.', '/markets/exchange-rates'], ['Currency converter', 'Convert at the daily reference rate.', '/markets/currencies'], ['Central bank rates', 'Compare policy rates and their dates.', '/tools/interest-rates']]
  },
  stocks: {
    deck: 'Share prices, company results and the mood of the market. Compare a move with the whole sector before drawing a conclusion.',
    points: [['Company or market?', 'If the whole sector moved as much, the reason is probably not the company.'], ['Compared with what?', 'Good results can still disappoint. Shares react to the difference from what investors expected.'], ['How much traded?', 'A big move on few shares says less than the same move on heavy trading.']],
    terms: [['Market value', 'Share price times the number of shares.'], ['Earnings per share', 'Profit divided by the number of shares.'], ['Guidance', 'A company’s own forecast of its results.'], ['Dividend', 'Profit paid out to shareholders.']],
    sources: [['SEC EDGAR', 'Company filings and results.', 'https://www.sec.gov/search-filings'], ['Investor.gov', 'Plain guides and warnings from the SEC.', 'https://www.investor.gov/'], ['FINRA BrokerCheck', 'Records of brokers and firms.', 'https://brokercheck.finra.org/']],
    tools: [['Stock prices', 'Large US companies and today’s movers.', '/markets/stocks'], ['Screener', 'Search every US stock and ETF.', '/screener'], ['Earnings calendar', 'Who reports, and what they filed.', '/earnings']]
  },
  commodities: {
    deck: 'Oil, gas, gold, metals and crops, from supply and weather to storage and shipping.',
    points: [['Which contract?', 'A price for delivery next month can differ from one for next year. Check which one is quoted.'], ['Supply or demand?', 'A price can rise because less is produced or because more is used. The effect on the economy is not the same.'], ['In which currency?', 'Most commodities are priced in dollars. A stronger dollar makes them dearer elsewhere.']],
    terms: [['Futures', 'Contracts to buy or sell later at a price set now.'], ['Inventory', 'The amount in storage. Falling stocks often push prices up.'], ['Contango', 'Later delivery costs more than delivery now.'], ['Benchmark', 'A widely used reference price, such as Brent for oil.']],
    sources: [['Energy Information Administration', 'US oil, gas and power data.', 'https://www.eia.gov/'], ['Department of Agriculture', 'Crop reports and farm prices.', 'https://www.usda.gov/'], ['CFTC positions', 'How large traders are positioned.', 'https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm']],
    tools: [['Commodity futures', 'Energy, metals and farm goods today.', '/markets/commodities'], ['Official price series', 'Energy, metals and farm prices over time.', '/financial-system/commodity-prices'], ['Trader positions', 'Weekly CFTC figures.', '/markets/cot']]
  },
  weekend: {
    deck: 'Slower reading for days off: travel, food, books, film, music and art.',
    points: [['Is it still on?', 'Exhibitions, shows and menus change. Check the date and the venue’s own page before you go.'], ['Who paid for it?', 'Some travel and food stories come from invited trips. Look for a note that says so.'], ['Is it a review?', 'A review is one person’s view. Read two before you spend much.']],
    terms: [['Shoulder season', 'The quieter weeks before and after the busiest travel time.'], ['Embargo', 'A date before which reviews may not appear.'], ['Retrospective', 'An exhibition of an artist’s whole career.'], ['First edition', 'The first printing of a book.']],
    sources: [['Library of Congress', 'Books, maps, film and music collections.', 'https://www.loc.gov/'], ['National Park Service', 'Parks, opening times and alerts.', 'https://www.nps.gov/'], ['US travel advice', 'Safety and entry rules by country.', 'https://travel.state.gov/']],
    tools: [['Weekly Edition', 'The week in one page.', '/news/weekly-edition'], ['Puzzles & Games', 'A daily challenge, trivia and sudoku.', '/news/puzzles'], ['Weather', 'Forecasts for any city.', '/weather']]
  }
};
