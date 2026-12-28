'use strict';
module.exports = `
<form id="mi-port" class="md-panel" autocomplete="off">
  <div class="md-between"><h2>Holdings</h2><div class="md-commands"><button id="mi-example" type="button">Try an example</button><button id="mi-template" type="button">CSV template</button><button id="mi-paste" type="button" aria-expanded="false" aria-controls="mi-import">Paste table</button><button type="reset">Clear</button></div></div>
  <p class="md-meta">Use one currency and scale throughout. Invested capital and distributions are yours. Enter full company earnings, debt and cash. Ownership is a percentage.</p>
  <div id="mi-import" hidden><label><span>Paste spreadsheet rows in the column order below</span><textarea rows="4" id="mi-data" maxlength="100000" spellcheck="false"></textarea></label><button id="mi-read" type="button">Replace holdings</button></div>
  <div id="mi-holdings"></div>
  <button id="mi-add" type="button">+ Add holding</button>
  <div class="md-tools"><label><span>EBITDA change (%)</span><input type="number" id="mi-growth" min="-100" max="1000" step="any" value="0" required></label><label><span>EV/EBITDA change (×)</span><input type="number" id="mi-delta" step="any" min="-100" max="100" value="0" required></label>
  <button class="md-primary">Run scenario</button></div>
  <p class="md-meta" id="mi-tip">Values stay in this tab. Up to 200 rows. Use the debt limit in your loan agreement or a hypothetical limit for this test.</p>
</form>
<div id="mi-result"></div>
<section class="md-notes"><div><h2>Equity value and returns</h2><p>Enterprise value equals nonnegative EBITDA times the chosen multiple. Subtract debt, add cash, floor equity at zero and apply ownership. Gross MOIC divides total distributions plus remaining equity value by invested capital. It excludes fees, carry and time value.</p></div>
<div><h2>Debt headroom</h2><p>The debt limit times stressed EBITDA less net debt gives the remaining borrowing room. Negative amounts exceed the modeled limit. Actual covenant definitions may differ.</p><p><a href="https://ilpa.org/resources-tools/private-equity-101/private-equity-glossary/">ILPA glossary</a> · <a href="/tools/private-fund-returns">Fund returns</a></p></div></section>
`;
