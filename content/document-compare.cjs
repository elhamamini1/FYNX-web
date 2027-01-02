'use strict';
module.exports = `
<form id="mi-report" class="md-panel" autocomplete="off">
  <div class="md-between"><h2>Source text</h2><div class="md-commands"><a href="/markets/filings">Find SEC filings ↗</a><button id="mi-example" type="button">Try an example</button><button type="reset">Clear</button></div></div>
  <div class="mi-pair">
    <label><span>Earlier report</span><input id="mi-file-a" type="file" aria-label="Earlier report file" accept=".txt,.md,text/plain"><textarea id="mi-a" aria-label="Earlier report text" maxlength="1000000" rows="8" placeholder="Paste the earlier text or choose a text file" required spellcheck="false"></textarea></label>
    <label><span>Later report</span><input id="mi-file-b" type="file" aria-label="Later report file" accept=".txt,.md,text/plain"><textarea id="mi-b" aria-label="Later report text" maxlength="1000000" rows="8" placeholder="Paste the later text or choose a text file" required spellcheck="false"></textarea></label>
  </div>
  <div class="md-tools"><label><span>Words or phrases, separated by commas</span><input id="mi-terms" maxlength="1010" value="liquidity, refinancing, margin" required></label><button class="md-primary">Compare reports</button></div>
  <p class="md-meta" id="mi-file-message" role="status">Text is processed in this tab. Each report can contain up to one million characters of plain text.</p>
</form>
<div id="mi-result"></div>
<section class="md-notes"><div><h2>Review the evidence</h2><p>Choose up to ten phrases. The comparison counts literal matches, including parts of longer words. It ignores case and repeated whitespace. The line numbers refer to the text you supplied.</p></div>
<div><h2>Reading a change</h2><p>Matching lines cancel in pairs even if reordered. Wrapping or editing a line can create two differences. Compare the surrounding passage and reporting period before interpreting a change.</p></div></section>
`;
