'use strict';
module.exports = `
<form id="mi-power" class="md-panel" autocomplete="off">
<div class="md-between"><h2>Annual energy model</h2><div class="md-commands"><button id="mi-example" type="button">Try an example</button><button type="reset">Clear</button></div></div>
<div class="mi-pair" id="mi-assumptions"></div>
<div class="md-between"><p class="md-meta" id="mi-tip">Enter your own estimates in constant dollars, or explore a hypothetical project.</p><button class="md-primary">Compare costs</button></div></form>
<div id="mi-result"></div>
<section class="md-notes"><div><h2>Facility demand</h2><p>Average IT demand times power usage effectiveness (PUE) times 8,760 hours gives annual energy use. Grid emissions apply to the full purchased-power case. See the <a href="https://www.energy.gov/sites/default/files/2024-07/best-practice-guide-data-center-design.pdf#page=38">U.S. Department of Energy guide</a>.</p></div>
<div><h2>Generation economics</h2><p>Levelized cost divides discounted capital and operating costs by discounted output. The comparison nets generation against consumption over the year with no value for excess. It omits hourly matching, outages, storage, transmission, financing fees, tax and degradation. Annual coverage cannot guarantee continuous power.</p><p><a href="https://www.nlr.gov/analysis/tech-lcoe-documentation">Cost methodology</a> · <a href="/tools/carbon-and-esg">Company emissions</a></p></div></section>
`;
