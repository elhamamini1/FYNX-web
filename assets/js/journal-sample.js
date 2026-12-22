/* Sample journal entry on /tools/trading-journal. Runs in the page only: it does not
 * read an account, store a value or send anything. */
(function () {
  'use strict';
  const form = document.getElementById('journal-sample-form');
  const result = document.getElementById('journal-sample-result');
  if (!form || !result) return;
  const read = name => {
    const field = form.elements[name], text = field.value.trim();
    return text && !field.validity.badInput && Number.isFinite(Number(text)) ? Number(text) : null;
  };
  const amount = value => (value < 0 ? '−' : '+') + '$' + Math.abs(value).toLocaleString('en-US', {minimumFractionDigits:2, maximumFractionDigits:2});

  function review({entry, stop, target, planned, result: closed}) {
    if ([entry, stop, target].some(value => !(value > 0))) return 'Enter an entry, stop and target above 0.';
    if (entry === stop) return 'The stop must differ from the entry.';
    const long = stop < entry;
    if (target === entry || (target > entry) !== long) return `For a ${long ? 'long' : 'short'} trade, the target goes ${long ? 'above' : 'below'} the entry.`;
    // Same price ratio as the Journal form. Trim binary noise such as 1.9999999999.
    const ratio = Math.abs(target - entry) / Math.abs(entry - stop);
    const plan = `${long ? 'Long' : 'Short'} trade. The plan aimed for ${ratio.toFixed(2)} times the risk.`;
    if (closed === null) return plan + ' Enter the realized result to compare it with the plan.';
    if (!(planned > 0)) return `${plan} You recorded ${amount(closed)}.`;
    const multiple = closed / planned;
    return `${plan} You recorded ${amount(closed)}, which is ${multiple < 0 ? 'a loss of ' : ''}${Math.abs(multiple).toFixed(2)} times the amount you planned to risk.`;
  }

  const update = () => {
    result.textContent = review({entry:read('entry'), stop:read('stop'), target:read('target'), planned:read('planned'), result:read('result')});
  };
  form.addEventListener('submit', event => event.preventDefault());
  form.addEventListener('input', update);
  update();
})();
