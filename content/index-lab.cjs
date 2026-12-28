'use strict';

module.exports = `
<div id="desk-tool" class="il" tabindex="-1">
  <div class="md-between il-source">
    <p class="md-meta" role="status" id="il-status">Loading dated US price history…</p>
    <button type="button" id="il-refresh" data-no-auto-refresh>Refresh data ↻</button>
  </div>
  <div class="il-workspace">
    <form id="il-form" class="md-panel" novalidate aria-labelledby="il-editor">
      <div class="md-between"><h2 id="il-editor">Build your index</h2><button type="button" id="il-example">Reset example</button></div>
      <div class="il-search">
        <label><span>Find a stock or ETF</span><input type="search" id="il-find" placeholder="Ticker or name" list="il-list" autocomplete="off" maxlength="90"></label>
        <datalist id="il-list"></datalist><button type="button" id="il-add">Add</button>
      </div>
      <label><span>Symbol and relative weight</span><textarea id="il-weights" autocomplete="off" spellcheck="false" rows="5" maxlength="2000" aria-describedby="il-usage">AAPL 20
JPM 20
JNJ 20
XOM 20
KO 20</textarea></label>
      <p class="md-meta" id="il-usage">One per line, up to 50. Positive weights scale to 100%. A ticker alone counts as one part.</p>
      <div class="md-between il-row"><button type="button" id="il-equal">Equal weights</button><button type="button" id="il-clear">Clear</button></div>
      <label><span>Benchmark</span><select id="il-benchmark">
        <option value="SPY">SPY · US large caps</option><option value="VTI">VTI · US total market</option><option value="QQQ">QQQ · Nasdaq 100 fund</option><option value="IWM">IWM · US small caps</option><option value="RSP">RSP · Equal weight fund</option><option value="equal">Same names · Equal weight, hold</option>
      </select></label>
      <div class="il-options">
        <label><span>Lookback</span><select id="il-window"><option value="21">21 sessions</option><option value="63">63 sessions</option><option value="126">126 sessions</option><option value="all" selected>All available</option></select></label>
        <label><span>Rebalance</span><select id="il-cycle"><option value="hold">Buy and hold</option><option value="monthly" selected>Monthly</option><option value="quarterly">Quarterly</option></select></label>
      </div>
      <label><span>Cost per trade in basis points</span><input type="number" inputmode="decimal" id="il-cost" min="0" max="500" step="any" value="0" aria-describedby="il-bps"></label>
      <p class="md-meta" id="il-bps">10 basis points is 0.10% of each purchase and sale at rebalance.</p>
      <button type="submit" class="md-primary" id="il-run" disabled>Run analysis</button>
      <p class="md-meta">Illustrative starting mix. Your edits stay in this tab.</p>
    </form>
    <div class="il-main">
      <p role="alert" id="il-warning" class="md-warn"></p>
      <div id="il-results" aria-busy="true"></div>
    </div>
  </div>
  <div id="il-breakdown"></div>
  <noscript>Enable JavaScript to choose holdings and calculate an index.</noscript>
</div>
<section class="md-notes" aria-label="Index Lab methodology">
  <div><h2>Price history</h2>
    <p>FYNX uses delayed <a href="https://finance.yahoo.com/">Yahoo Finance</a> prices and current <a href="https://www.nasdaq.com/market-activity/stocks/screener">Nasdaq</a> sectors. ETFs stay grouped by fund type. The newest price may be intraday. Only dates with a price for every symbol and the benchmark count. No missing prices are filled in.</p>
    <p>Today’s coverage can exclude delisted companies and bias results. The data may contain gaps or corporate action errors. Cash dividends, interest and taxes are excluded.</p></div>
  <div><h2>Rebalancing and attribution</h2>
    <p>Each series starts at 100. Fractional holdings drift between resets. We restore target weights at the first shared price of a new month or quarter when another observation follows. Costs apply to purchases and sales at each reset. One-way turnover is half the combined value traded divided by pre-trade value. Initial setup and final liquidation are excluded.</p>
    <p>Each contribution sums changes in holding value due to price movement, in percentage points of starting value. Contributions less costs equal the index return before rounding.</p></div>
  <div><h2>Reading the risk figures</h2>
    <p>Drawdown measures the largest loss from a prior peak. Volatility and tracking error use sample deviations of index returns and return differences, scaled by √252. We require 20 daily returns with no known internal gaps. Effective holdings equal one divided by the sum of squared end weights.</p>
    <p>Hypothetical research only. This tool creates no orders or licensed benchmark. <a href="/risk-disclosure">Risk disclosure</a></p></div>
</section>`;
