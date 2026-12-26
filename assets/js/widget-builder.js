(() => {
  'use strict';
  const options = document.getElementById('widget-options');
  const code = document.getElementById('widget-code');
  const status = document.getElementById('widget-status');
  const copy = document.getElementById('widget-copy');
  const source = '/assets/widgets/calculator.htm';
  function render() {
    const position = options.elements.tool.value === 'position';
    const params = new URLSearchParams({
      tool: position ? 'position' : 'growth',
      theme: ['light', 'dark'].includes(options.elements.theme.value) ? options.elements.theme.value : 'auto',
      currency: ['USD','EUR','GBP'].includes(options.elements.currency.value) ? options.elements.currency.value : 'USD'
    });
    const frame = document.createElement('iframe');
    frame.title = position ? 'FYNX share position size calculator' : 'FYNX compound growth calculator';
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.referrerPolicy = 'no-referrer';
    frame.loading = 'lazy';
    frame.width = '100%';
    frame.height = '500';
    frame.style.border = '0';
    frame.src = 'https://fynxnews.com' + source + '?' + params;
    code.value = frame.outerHTML;
    // Preview this release on its own host. Published embeds always use the production origin.
    frame.src = source + '?' + params;
    document.getElementById('widget-preview').replaceChildren(frame);
    document.getElementById('widget-description').textContent = position
      ? 'The calculator rounds down to whole shares and limits the cost to available cash. It assumes a long position with a stop below entry.'
      : 'The calculator compounds a fixed annual rate monthly and adds each deposit at month end. Currency changes the label only.';
    status.textContent = '';
    copy.disabled = false;
  }
  copy.addEventListener('click', async () => {
    const snippet = code.value;
    try {
      await navigator.clipboard.writeText(snippet);
      if (code.value === snippet) status.textContent = 'HTML copied.';
    } catch {
      code.focus();
      code.select();
      status.textContent = 'Select Copy in your browser to copy the HTML.';
    }
  });
  options.addEventListener('change', render);
  render();
})();
