'use strict';

module.exports = `
<div id="desk-tool" class="ob" tabindex="-1">
  <section class="md-panel" aria-labelledby="ob-title">
    <div class="md-between"><h2 id="ob-title">Hypothetical primary offering</h2>
      <div class="md-commands"><button id="ob-example" type="button">Use fictional example</button><button id="ob-reset" type="button">Clear</button></div>
    </div>
    <p>Use fictional orders only. Keep names, client details and confidential terms out of this exercise. Entries stay in this tab until cleared or reloaded. Nothing is sent to a broker.</p>
    <div class="ob-editor">
      <div class="ob-fields">
        <label><span>New shares offered</span><input id="ob-offered" type="number" min="1" max="1000000000" step="1" inputmode="numeric" autocomplete="off"></label>
        <label><span>Existing shares</span><input id="ob-existing" type="number" min="1" max="1000000000" step="1" inputmode="numeric" autocomplete="off"></label>
        <label><span>Range low ($)</span><input id="ob-low" type="number" min="0.01" max="50000" step="0.01" inputmode="decimal" autocomplete="off"></label>
        <label><span>Range high ($)</span><input id="ob-high" type="number" min="0.01" max="50000" step="0.01" inputmode="decimal" autocomplete="off"></label>
        <label><span>Variable fee (%)</span><input id="ob-fee" type="number" min="0" max="100" step="0.01" inputmode="decimal" autocomplete="off"></label>
        <label><span>Fixed costs ($)</span><input id="ob-fixed" type="number" min="0" step="0.01" inputmode="decimal" autocomplete="off"></label>
      </div>
      <div class="ob-book">
        <label><span>Anonymous ID, quantity, limit price ($)</span>
          <textarea id="ob-book" rows="6" maxlength="18000" autocomplete="off" spellcheck="false" autocorrect="off" aria-describedby="ob-format" placeholder="A01, 250, 12.50"></textarea>
        </label>
        <small id="ob-format">One row per order, up to 300. Use codes like A01 or B02. Separate fields with commas, tabs or spaces. Omit headers and thousands separators.</small>
      </div>
    </div>
    <div class="md-tools ob-run"><label><span>Test price ($)</span><input id="ob-price" type="number" min="0.01" max="50000" step="0.01" inputmode="decimal" autocomplete="off"></label>
      <button type="button" class="md-primary" id="ob-run">Analyze demand</button>
      <button type="button" id="ob-export" disabled>Export scenario CSV</button>
    </div>
    <p id="ob-status" class="md-meta" role="status" aria-atomic="true"></p>
    <noscript>Enable JavaScript to calculate hypothetical allocations.</noscript>
  </section>
  <div id="ob-output" tabindex="-1"></div>
</div>
<section class="md-notes" aria-label="Offering assumptions">
  <div><h2>Demand at each price</h2><p>A limit is the most an order would pay. Demand includes all quantities at or above the test price. Coverage divides that demand by offered shares. Above 1× the book is oversubscribed. Below 1×, this model leaves unfilled shares unissued.</p></div>
  <div><h2>Whole-share allocations</h2><p>Each eligible order receives its proportional share of available stock, rounded down. Remaining shares go to the largest fractional remainders, with ties settled by row order. This is one hypothetical allocation rule. The tool makes no pricing recommendation and cannot place, route or settle orders.</p></div>
  <div><h2>Ownership &amp; costs</h2><p>Ownership dilution is new shares issued divided by total shares after issue. The variable fee applies to gross proceeds, rounded to cents. Fixed costs apply even if no shares sell. All amounts are USD. Explore the <a href="/corporate-finance/raising-capital#ipo">IPO calculator</a> for secondary shares and first-day performance or read the <a href="https://www.sec.gov/files/ipo-investorbulletin.pdf">SEC’s IPO guide</a>.</p></div>
</section>`;
