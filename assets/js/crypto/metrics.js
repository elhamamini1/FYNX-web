/* Crypto Desk: every on-chain series the desk uses, with its name, unit and a plain explanation.
 * Read by the browser pages and by scripts/refresh-crypto-desk.cjs, so both always agree.
 * `series` is the id at bitview.space. `unit`: usd, price, btc, x (multiple), pct, count, hash, diff, ratio, days.
 * `lines` are levels with a fixed meaning (1 = break-even), never forecasts. */
(function (root) {
  'use strict';
  const GROUPS = {value: 'Valuation', profit: 'Profit and loss', holders: 'Holders', use: 'Network use', mining: 'Mining and supply'};
  const m = (id, group, name, unit, series, text, read, more = {}) => ({id, group, name, unit, series, text, read, ...more});
  const LIST = [
    m('price', 'value', 'Bitcoin price', 'price', 'price', 'The price of one bitcoin in US dollars at the end of each day.', 'Every other chart on this desk is best read next to the price.', {log: true}),
    m('mvrv', 'value', 'MVRV ratio', 'x', 'mvrv', 'Market value divided by realized value. Realized value adds up every coin at the price when it last moved, so this compares today’s price with what holders paid on average.', 'At 1, the average holder breaks even. Far above 1, holders sit on large paper gains and have more reason to sell. Below 1, the average holder is at a loss.', {lines: [[1, 'Average holder breaks even']]}),
    m('mvrv-z', 'value', 'MVRV Z-score', 'ratio', 'mvrv_z', 'The gap between market value and realized value, measured against how much market value normally swings.', 'High readings came near past cycle tops and readings close to zero or below came near past lows. Each cycle’s peak has been lower than the one before.', {lines: [[0, 'Market value equals realized value']]}),
    m('realized-price', 'value', 'Realized price', 'price', 'realized_price', 'The average price at which all coins last moved. It works as the market’s average cost.', 'When the price is under this line, the average holder is at a loss.', {log: true, withPrice: true}),
    m('sth-realized-price', 'value', 'Short-term holder cost', 'price', 'sth_realized_price', 'The average cost of coins that moved in about the last five months.', 'Recent buyers react fastest. The price often struggles at this line in a falling market and finds support there in a rising one.', {log: true, withPrice: true}),
    m('lth-realized-price', 'value', 'Long-term holder cost', 'price', 'lth_realized_price', 'The average cost of coins that have not moved for about five months or more.', 'The price has rarely stayed under this line for long, and only in deep bear markets.', {log: true, withPrice: true}),
    m('active-price', 'value', 'Active investor cost', 'price', 'active_price', 'The average cost of coins that take part in the economy, leaving out coins that are probably lost or stored for good.', 'It sits above the realized price because very old, cheap coins count for less.', {log: true, withPrice: true}),
    m('nupl', 'value', 'NUPL', 'ratio', 'nupl', 'Net unrealized profit and loss: paper gains minus paper losses, as a share of market value.', 'Above 0, holders are ahead overall. At 0.5, half of bitcoin’s market value is paper profit. Below 0, holders are behind overall.', {lines: [[0, 'Gains equal losses'], [.5, 'Half of value is profit']]}),
    m('200w-ratio', 'value', 'Price vs 200-week average', 'x', 'price_sma_200w_ratio', 'Today’s price divided by its average over the last 200 weeks, about four years.', 'At 1 the price equals its four-year average.', {lines: [[1, 'Price equals its average']]}),
    m('nvt', 'value', 'NVT signal', 'x', 'nvt_signal', 'Market value divided by the dollar value that moves over the network, smoothed over 90 days. It is a little like a price-to-sales ratio.', 'High means the price is large compared with network use. Trading through ETFs and exchanges does not show on the network, so old levels may not apply.'),
    m('puell', 'value', 'Puell multiple', 'x', 'puell_multiple', 'What miners earn in a day compared with their average over the last year.', 'Low readings mean miners earn far less than usual, and some may switch off or sell reserves.', {lines: [[1, 'Miners earn their yearly average']]}),
    m('reserve-risk', 'value', 'Reserve risk', 'ratio', 'reserve_risk', 'The price compared with the conviction of long-term holders, measured by the coins they choose not to spend.', 'Low means holders are patient while the price is modest. High means the price is up and old coins are being spent.', {log: true}),
    m('drawdown', 'value', 'Fall from the record high', 'pct', 'price_drawdown', 'How far the price is below its highest point so far.', 'Past bear markets ended after falls of 75% to 85%. That is history, not a rule.', {lines: [[0, 'Record high']]}),

    m('sopr', 'profit', 'Adjusted SOPR', 'x', 'adjusted_sopr_24h', 'What coins were worth when they were spent, divided by what was paid for them. Coins held for less than an hour are left out.', 'Above 1, people who moved coins did so at a profit. Below 1, at a loss.', {lines: [[1, 'Spent at cost']], smooth: 7}),
    m('sth-sopr', 'profit', 'Short-term holder SOPR', 'x', 'sth_sopr_24h', 'The same ratio, only for coins held for less than about five months.', 'A return to 1 is the test: recent buyers can leave at cost, and what they do next matters.', {lines: [[1, 'Spent at cost']], smooth: 7}),
    m('lth-sopr', 'profit', 'Long-term holder SOPR', 'x', 'lth_sopr_24h', 'The same ratio, only for coins held for about five months or more.', 'Below 1, even patient holders are selling at a loss, which has been rare.', {lines: [[1, 'Spent at cost']], smooth: 7, log: true}),
    m('realized-profit', 'profit', 'Realized profit in a day', 'usd', 'realized_profit_sum_24h', 'The total gain on coins that moved that day.', 'Peaks show holders taking profit. Moves between a person’s own wallets are counted too.', {smooth: 7}),
    m('realized-loss', 'profit', 'Realized loss in a day', 'usd', 'realized_loss_sum_24h', 'The total loss on coins that moved that day.', 'Spikes mark days when many holders gave up.', {smooth: 7}),
    m('net-realized', 'profit', 'Net realized profit and loss', 'usd', 'net_realized_pnl_sum_24h', 'Gains minus losses on coins that moved that day.', 'Above 0, new money pays holders more than they paid. Below 0, money leaves at a loss.', {lines: [[0, 'Gains equal losses']], smooth: 7}),
    m('in-profit', 'profit', 'Supply in profit', 'pct', 'supply_in_profit_share', 'The share of all coins that are worth at least what was paid for them.', 'Above 95% almost everyone is in profit. Near 50%, half of all coins are held at a loss.', {lines: [[50, 'Half of all coins']]}),
    m('sth-mvrv', 'profit', 'Short-term holder MVRV', 'x', 'sth_mvrv', 'The average gain or loss of recent buyers. 0.86 means they are down 14%.', 'Recent buyers sell faster than others, so this turns quickly.', {lines: [[1, 'Recent buyers break even']]}),
    m('lth-mvrv', 'profit', 'Long-term holder MVRV', 'x', 'lth_mvrv', 'The average gain of patient holders. 2 means their coins doubled in value.', 'High values give long-term holders a reason to sell.', {lines: [[1, 'Long-term holders break even']], log: true}),
    m('realized-cap', 'profit', 'Realized value', 'usd', 'realized_cap', 'The value of every coin at the price when it last moved. It estimates the money stored in bitcoin.', 'A rising line means new money is coming in. A flat or falling line means it is not.', {log: true}),

    m('lth-supply', 'holders', 'Long-term holder supply', 'btc', 'lth_supply', 'Coins that have not moved for about five months or more.', 'It grows while people wait and shrinks when they sell to new buyers.'),
    m('sth-supply', 'holders', 'Short-term holder supply', 'btc', 'sth_supply', 'Coins that moved in about the last five months.', 'It swells late in a rising market, when old coins change hands.'),
    m('unmoved-1y', 'holders', 'Unmoved for a year', 'btc', 'age_over_1y_supply', 'Coins that have not moved for at least one year.', 'A high level means few coins are ready for sale. Lost coins are included.'),
    m('liveliness', 'holders', 'Liveliness', 'ratio', 'liveliness', 'The share of all holding time that has been spent. It falls when people hold and rises when old coins move.', 'Watch the direction: down is saving, up is spending.'),
    m('coindays', 'holders', 'Coin days destroyed', 'count', 'coindays_destroyed_sum_24h', 'Each coin gathers one coin day for every day it rests. Spending it destroys them.', 'A spike means old coins moved. That can be a sale or only a new wallet.', {smooth: 7}),
    m('addr-1', 'holders', 'Addresses with 1 BTC or more', 'count', 'balance_over_1_btc_address_count', 'The number of addresses that hold at least one bitcoin.', 'An address is not a person. One person can have many, and one exchange address can hold coins for many people.'),
    m('addr-1k', 'holders', 'Addresses with 1,000 BTC or more', 'count', 'balance_over_1k_btc_address_count', 'The number of very large addresses, often called whales. Exchanges and funds are among them.', 'Changes can come from an exchange moving its own coins.'),

    m('active', 'use', 'Active addresses', 'count', 'active_address_count', 'Addresses that sent or received bitcoin during the day.', 'More activity usually means more interest. Payments bundled by exchanges lower the number.', {smooth: 7}),
    m('new-addr', 'use', 'New addresses', 'count', 'new_address_count_sum_24h', 'Addresses used for the first time that day.', 'Growth points to new users or new wallets.', {smooth: 7}),
    m('tx', 'use', 'Transactions', 'count', 'tx_count_sum_24h', 'Bitcoin transactions confirmed in a day.', 'Small data entries can push this up without any new payments.', {smooth: 7}),
    m('volume', 'use', 'Value moved', 'usd', 'transfer_volume_sum_24h_usd', 'The dollar value of all bitcoin that moved in a day, including change sent back to the sender.', 'Useful for direction. It overstates real payments.', {smooth: 7, log: true}),
    m('fees', 'use', 'Fees paid', 'usd', 'fees_sum_24h_usd', 'What users paid to have transactions confirmed in a day.', 'High fees mean people compete for space. Low fees mean blocks have room.', {smooth: 7, log: true}),
    m('funded', 'use', 'Addresses with a balance', 'count', 'funded_address_count', 'All addresses that hold any bitcoin.', 'A slow measure of adoption. It counts addresses, not people.'),

    m('hashrate', 'mining', 'Hash rate', 'hash', 'hashrate_sma_1m', 'The computing power that secures the network, averaged over a month.', 'A falling line means machines are being switched off, often because mining does not pay.', {log: true}),
    m('hashrate-2m', 'mining', 'Hash rate, two-month average', 'hash', 'hashrate_sma_2m', 'The same power averaged over two months.', 'When the one-month line falls under this one, miners are leaving. See the mining page.', {log: true}),
    m('difficulty', 'mining', 'Mining difficulty', 'diff', 'difficulty', 'How hard it is to find a block. The network resets it about every two weeks so that blocks keep coming every ten minutes.', 'It follows the hash rate with a short delay.', {log: true}),
    m('hashprice', 'mining', 'Hash price', 'price', 'hash_price', 'What one petahash of computing power earns in a day, before costs.', 'The main number for miners. Compare it with the cost of power.', {log: true}),
    m('miner-revenue', 'mining', 'Miner revenue', 'usd', 'coinbase_sum_24h_usd', 'New coins plus fees earned by all miners in a day.', 'New coins are halved about every four years, so miners need a higher price or more fees.', {smooth: 7, log: true}),
    m('fee-share', 'mining', 'Fees as a share of revenue', 'pct', 'fee_share_24h', 'The part of miner revenue that comes from fees.', 'It has to grow over time, because the reward in new coins keeps shrinking.', {smooth: 7}),
    m('supply', 'mining', 'Bitcoin in circulation', 'btc', 'circulating_supply', 'All bitcoin created so far, without coins that can never be spent.', 'The limit is 21 million.'),
    m('inflation', 'mining', 'Supply growth in a year', 'pct', 'inflation_rate', 'How fast new coins add to the supply.', 'It halves about every four years.')
  ];
  // Groups of addresses by balance, and coins by time since they last moved. Shown on the holders page.
  const BALANCES = [['10m_to_100m_sats', '0.1 to 1 BTC'], ['1_to_10_btc', '1 to 10 BTC'], ['10_to_100_btc', '10 to 100 BTC'], ['100_to_1k_btc', '100 to 1,000 BTC'], ['1k_to_10k_btc', '1,000 to 10,000 BTC'], ['10k_to_100k_btc', '10,000 to 100,000 BTC'], ['over_100k_btc', 'More than 100,000 BTC']]
    .map(([id, name]) => ({id: 'bal-' + id, name, series: `balance_${id}_supply`, count: `balance_${id}_address_count`}));
  const AGES = [['1y', 'one year'], ['2y', 'two years'], ['3y', 'three years'], ['5y', 'five years'], ['10y', 'ten years']].map(([id, name]) => ({id: 'age-' + id, name: 'More than ' + name, series: `age_over_${id}_supply`}));
  // The heatmap on the cycle page. `flip` marks a series where a low reading, not a high one, came near past tops.
  const HEAT = ['mvrv', 'mvrv-z', 'nupl', '200w-ratio', 'in-profit', 'puell', 'reserve-risk', 'sth-mvrv', 'lth-mvrv', 'sopr', 'nvt', 'realized-profit'];
  const byId = Object.fromEntries(LIST.map(x => [x.id, x]));
  const api = {GROUPS, LIST, BALANCES, AGES, HEAT, byId};
  root.FynxCryptoMetrics = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis === 'undefined' ? this : globalThis);
