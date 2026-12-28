'use strict';
module.exports = `
<form class="md-panel" id="mi-id-form">
  <div class="md-tools">
    <label><span>Company, ticker or Central Index Key</span><textarea id="mi-query" rows="2" maxlength="8000" placeholder="One per line or separated by commas" spellcheck="false" autocomplete="off"></textarea></label>
    <label><span>Exchange</span><select id="mi-exchange"><option value="">All exchanges</option></select></label>
    <button class="md-primary" disabled>Look up</button>
    <button type="button" id="mi-example">Try a list</button><button type="reset">Clear</button>
  </div>
  <p class="md-meta">Look up to 100 entries together. Leave the field empty to browse the directory.</p>
</form>
<p class="md-meta" id="mi-stamp" role="status">Reading the SEC directory…</p>
<div id="mi-result"></div>
<section class="md-notes"><div><h2>How matching works</h2><p>A CIK identifies a filer. Several securities can share that CIK. Exact ticker matches take priority within the selected exchange. Periods and hyphens are interchangeable in tickers. Partial name and prefix matches are suggestions. Confirm the issuer before joining data.</p></div>
<div><h2>Reference coverage</h2><p>The <a href="https://www.sec.gov/files/company_tickers_exchange.json">SEC ticker directory</a> is a dated snapshot. Exchanges and symbols can change. Missing exchange names are marked unknown. Use the filing link to verify a company’s latest reports.</p></div></section>
`;
