'use strict';
module.exports = `<section class="cm" aria-label="Corporate credit research">
  <div class="md-between cm-source">
    <p id="cm-source" role="status" class="md-meta">Reading SEC financial statements and Nasdaq listings…</p>
    <button type="button" id="cm-retry" hidden>Try again</button>
  </div>
  <noscript>Enable JavaScript to compare issuers. You can still open the sources and methodology below.</noscript>
  <div id="cm-work" hidden>
    <div class="md-tabs" role="group" aria-label="Credit monitor views">
      <button type="button" data-cm-mode="screen" aria-pressed="true">Screen</button>
      <button type="button" data-cm-mode="compare" aria-pressed="false">Compare &amp; stress</button>
      <button type="button" data-cm-mode="loss" aria-pressed="false">Portfolio loss</button>
    </div>
    <div id="cm-picker" class="md-tools">
      <label><span>Company or ticker</span><input type="search" id="cm-search" placeholder="Find an issuer" maxlength="80" autocomplete="off"></label>
      <button type="button" id="cm-filter-toggle" aria-expanded="false">Filters</button>
      <label><span>Sector</span><select id="cm-sector"><option value="">All sectors</option></select></label>
      <label><span>SEC frame year</span><select id="cm-year"><option value="">Latest</option></select></label>
      <label><span>Financial change</span><select id="cm-signal">
        <option value="">All issuers</option><option value="both">Debt up, liquidity down</option>
        <option value="rising">Higher debt share</option><option value="falling">Lower current ratio</option>
        <option value="shortfall">Current ratio under 1×</option><option value="negative">Operating cash turned negative</option>
      </select></label>
      <button type="button" id="cm-reset">Reset filters</button>
    </div>
    <div id="cm-basket" class="md-tools"></div>
    <p class="md-meta" id="cm-feedback" role="status"></p>
    <section id="cm-screen">
      <div class="md-stats" id="cm-counts"></div>
      <div class="md-between cm-head"><h2 tabindex="-1" id="cm-heading">Issuer monitor</h2>
        <div class="md-tools"><label><span>Order by</span><select id="cm-order">
          <option value="assets">Largest assets</option><option value="leverageChange">Largest debt share rise</option>
          <option value="currentChange">Largest liquidity drop</option><option value="current">Lowest current ratio</option>
          <option value="symbol">Ticker A–Z</option>
        </select></label><button type="button" id="cm-export">Export CSV</button></div>
      </div>
      <p id="cm-result" role="status" class="md-meta"></p>
      <div id="cm-list"></div>
      <div class="md-pager"><button type="button" id="cm-prev">Previous</button><button type="button" id="cm-next">Next</button></div>
    </section>
    <section id="cm-compare" hidden>
      <h2>Liquidity stress test</h2>
      <p>Apply the same hypothetical shock to each issuer’s latest balance sheet. A negative working capital balance means current liabilities exceed current assets.</p>
      <div class="md-tools">
        <label><span>Current assets lost (%)</span><input id="cm-cut" type="number" inputmode="decimal" step="any" min="0" max="100" value="0"></label>
        <label><span>Current liabilities added (%)</span><input id="cm-rise" type="number" inputmode="decimal" step="any" min="0" max="1000" value="0"></label>
        <button type="button" id="cm-restore">Clear shocks</button>
        <button type="button" id="cm-save-stress">Export comparison</button>
      </div>
      <details id="cm-memo">
        <summary>Build credit memo</summary>
        <p class="md-meta">Review the selected issuers and the liquidity shock above. Notes stay in this tab until you remove an issuer, clear the notes or leave the page. The text file excludes portfolio exposures and default assumptions.</p>
        <div id="cm-notes"></div>
        <div class="md-tools">
          <button type="button" class="md-primary" id="cm-save-memo">Download memo (.txt)</button>
          <button type="button" id="cm-clear-memo">Clear all notes</button>
        </div>
        <details id="cm-preview"><summary>Preview credit memo</summary><pre id="cm-draft" tabindex="0" translate="no" data-private></pre></details>
      </details>
      <div id="cm-analysis"></div>
    </section>
    <section id="cm-loss" hidden>
      <h2>One-year expected loss</h2>
      <p>Enter your exposure at default, one-year probability of default (PD) and loss given default (LGD) for each issuer. FYNX makes no assumptions about default odds. Entries stay in this tab until removed or reloaded.</p>
      <div id="cm-inputs"></div>
      <div class="md-tools">
        <label><span>Additional PD (percentage points)</span><input type="number" inputmode="decimal" min="0" max="100" step="any" id="cm-shock" value="0"></label>
        <button type="button" id="cm-clear-loss">Clear amounts &amp; assumptions</button>
        <button type="button" id="cm-save-loss">Export scenario</button>
      </div>
      <div id="cm-totals" aria-live="polite"></div>
    </section>
  </div>
  <section class="md-notes" aria-label="Credit monitor methodology">
    <div><h2>Issuer coverage</h2><p>FYNX matches <a href="https://www.nasdaq.com/market-activity/stocks/screener">Nasdaq listings</a> to <a href="https://www.sec.gov/search-filings/edgar-application-programming-interfaces">SEC XBRL frames</a> by symbol. Each SEC issuer appears once. Finance, real estate and unclassified listings are excluded because liquidity can require sector-specific measures.</p></div>
    <div><h2>Financial periods</h2><p>The SEC frame year groups annual results by calendar year. Balance-sheet changes use matching quarters a year apart. The latest available quarter can differ from fiscal year-end. A dash means a figure or a valid comparison is missing. Open the issuer’s filings for exact dates.</p></div>
    <div><h2>Measures</h2><p>The <a href="https://corporatefinanceinstitute.com/resources/accounting/current-ratio-vs-quick-ratio/">current ratio</a> divides current assets by current liabilities. Debt share divides reported long-term debt by total assets. Debt tags can include leases or individual notes. FYNX adds no separate short-term debt figure. Changes are year over year. One pp is one percentage point.</p></div>
    <div><h2>Scenario limits</h2><p>Expected loss equals exposure × PD × LGD. The extra shock raises each PD by the entered points, up to 100%. The <a href="https://www.bis.org/committees/bcbs/basel-framework/81370/chapter-no-footnotes.pdf">BIS expected loss framework</a> explains this measure. This educational calculation supplies no credit rating, default forecast, investment advice or regulatory capital assessment.</p></div>
  </section>
</section>`;
