'use strict';

module.exports = `
<div id="desk-tool" tabindex="-1" class="tf">
  <div class="md-between tf-heading">
    <h2 id="partners">U.S. goods by trading partner</h2>
    <div class="md-commands"><a href="#tariff">Test a tariff change ↓</a><a href="#trade-methods">Sources &amp; methods</a></div>
  </div>
  <div id="tf-report">
    <p role="status" class="md-meta">Loading annual Census figures…</p>
    <noscript>Enable JavaScript for the interactive tables or download the source files below.</noscript>
  </div>
  <section id="tariff" class="md-panel" aria-labelledby="tf-cost-title">
    <div class="md-between">
      <h2 id="tf-cost-title">Tariff &amp; landed cost scenario</h2>
      <a href="/tools/trade-finance-calculator#landed">Trade finance calculator ↗︎</a>
    </div>
    <p>Compare two duty rates on one U.S. import shipment. Use your own figures in USD. The calculation runs in this tab.</p>
    <form id="tf-form" autocomplete="off">
      <fieldset class="tf-fields" disabled aria-label="Shipment and duty assumptions">
        <label><span>Customs value ($)</span><input name="customs" type="number" inputmode="decimal" min="0.01" max="1000000000000" step="0.01" required></label>
        <label><span>Freight &amp; other costs ($)</span><input name="logistics" type="number" inputmode="decimal" min="0" max="1000000000000" step="0.01" required></label>
        <label><span>Shipment units</span><input name="units" type="number" inputmode="numeric" min="1" max="1000000000" step="1" required></label>
        <label><span>Base duty (%)</span><input name="before" type="number" inputmode="decimal" min="0" max="1000" step="any" required></label>
        <label><span>Scenario duty (%)</span><input name="after" type="number" inputmode="decimal" min="0" max="1000" step="any" required></label>
      </fieldset>
      <div class="md-commands"><button type="submit" class="md-primary">Compare costs</button><button type="button" id="tf-example">Try an example</button><button type="reset">Clear</button></div>
    </form>
    <div id="tf-costs" role="status" aria-atomic="true"></div>
    <p class="md-meta">Assumes the customs value equals the goods cost. Duty applies to that value alone. Enter freight, insurance and any other costs once in the second field. Rates, additional duties, taxes and fees are never looked up. This estimate cannot determine the amount due at entry.</p>
  </section>
</div>
<section class="md-notes" id="trade-methods" aria-label="Sources and methods">
  <div><h2>Annual goods data</h2><p><a href="https://www.census.gov/foreign-trade/statistics/country/index.html">U.S. Census Bureau</a> annual merchandise values in current U.S. dollars. Select a five-digit end use for product detail. Codes can describe different products on each side of trade. These records exclude services and contain no shipment or supplier identities.</p>
    <p><a href="https://www.census.gov/foreign-trade/statistics/product/enduse/imports/enduse_imports.xlsx">Import workbook</a> · <a href="https://www.census.gov/foreign-trade/statistics/product/enduse/exports/enduse_exports.xlsx">Export workbook</a></p></div>
  <div><h2>Partner concentration</h2><p>Each share uses the full U.S. total for the selected flow and product. The <a href="https://www.justice.gov/atr/herfindahl-hirschman-index">Herfindahl–Hirschman index</a> (HHI) sums squared percentage shares across Census partner categories, including unidentified countries where reported. A higher score means greater concentration. A single partner would score 10,000.</p></div>
  <div><h2>Check the duty basis</h2><p>Census end-use codes cannot determine a tariff. Verify the product classification, country of origin and rate for the shipment date in the <a href="https://hts.usitc.gov/">U.S. tariff schedule</a>. Review <a href="https://www.help.cbp.gov/s/article/Article1126?language=en_US">Customs guidance on freight and insurance</a>. The separate trade finance calculator includes freight and insurance in its duty base.</p></div>
</section>`;
