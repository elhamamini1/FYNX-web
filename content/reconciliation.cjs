'use strict';
const box = (key,title) => `<fieldset class="rc-side">
  <legend>${title}</legend>
  <label><span>Paste CSV or spreadsheet rows</span>
    <textarea id="rc-${key}" rows="5" placeholder="Transaction ID,Amount" autocomplete="off" autocapitalize="off" spellcheck="false" translate="no" data-private></textarea>
  </label>
  <div class="md-between">
    <label class="rc-check"><input type="checkbox" id="rc-${key}-header" checked><span>First row has headers</span></label>
    <p class="md-meta" id="rc-${key}-status" role="status"></p>
  </div>
  <div class="md-tools" id="rc-${key}-fields" hidden>
    <label><span>ID column</span><select id="rc-${key}-key"></select></label>
    <label><span>Amount column</span><select id="rc-${key}-amount"></select></label>
    <label><span>Currency column</span><select id="rc-${key}-currency"></select></label>
  </div>
</fieldset>`;

module.exports = `<section class="rc" aria-label="Ledger reconciliation">
  <p class="md-meta">This tool compares entries in the current tab. It does not upload or save pasted data. Remove sensitive fields before pasting.</p>
  <noscript>Enable JavaScript to check the two ledgers in your browser.</noscript>
  <div class="rc-pair">${box('left','Ledger A')}${box('right','Ledger B')}</div>
  <div class="md-tools rc-run">
    <label><span>Currency for both ledgers</span><input type="text" id="rc-code" value="USD" autocomplete="off" maxlength="3" spellcheck="false"></label>
    <label><span>Allowed difference per ID</span><input type="text" id="rc-tolerance" value="0.00" inputmode="decimal" autocomplete="off"></label>
    <button type="button" class="md-primary" id="rc-compare">Compare ledgers</button>
    <button type="button" id="rc-example">Try an example</button>
    <button type="button" id="rc-clear">Clear both</button>
  </div>
  <p class="md-meta" id="rc-status" role="status"></p>
  <section id="rc-results" hidden>
    <div class="md-stats" id="rc-summary"></div>
    <div class="md-tools rc-actions">
      <label><span>Show</span><select id="rc-filter">
        <option value="exceptions">Exceptions</option><option value="all">All transaction IDs</option>
        <option value="duplicate">Duplicate IDs</option><option value="mismatch">Amount differences</option>
        <option value="left">Only in A</option><option value="right">Only in B</option>
        <option value="tolerated">Within tolerance</option><option value="matched">Exact matches</option>
      </select></label>
      <label><span>Find transaction ID</span><input id="rc-search" type="search" autocomplete="off" spellcheck="false" maxlength="128" data-private></label>
      <button type="button" id="rc-export">Export filtered CSV</button>
    </div>
    <p class="md-meta" id="rc-range" role="status" tabindex="-1"></p>
    <div id="rc-list"></div>
    <div class="md-pager"><button type="button" id="rc-prev">Previous</button><button type="button" id="rc-next">Next</button></div>
  </section>
  <section class="md-notes" aria-label="Reconciliation rules">
    <div><h2>Prepare the columns</h2><p>Paste up to 5,000 data rows per side. Separate fields with commas or tabs. Check the selected columns. Use the same sign convention and one currency across both ledgers. A mapped currency column must match the three-letter code.</p></div>
    <div><h2>Amounts and tolerance</h2><p>Use a period for decimals and up to two decimal places. Quote fields containing commas in CSV. Use a minus sign or parentheses for a negative amount. Differences use A minus B. An absolute difference at or below the tolerance passes.</p></div>
    <div><h2>Investigate differences</h2><p>IDs are case-sensitive. Leading zeros count. Spaces around IDs are trimmed. Any repeated ID needs review, even if totals agree. Totals include all source rows. Exported results include the original line numbers for review.</p></div>
  </section>
</section>`;
