// Runs in a sandboxed frame. No persistence, network requests or parent messaging.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const options = new URLSearchParams(location.search);
  const position = options.get('tool') === 'position';
  const currency = ['USD', 'EUR', 'GBP'].includes(options.get('currency')) ? options.get('currency') : 'USD';
  const dark = options.get('theme') === 'dark' ||
    (options.get('theme') !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  $('title').textContent = position ? 'Share position size' : 'Compound growth';
  $('currency').textContent = currency;
  $('limits').textContent = position
    ? 'Long positions only, capped at available cash. Gaps, slippage and fees can increase losses.'
    : 'Monthly compounding and end-of-month deposits. Constant nominal rate, before fees, inflation and taxes. An illustration only.';
  const fields = position ? [
    ['Available cash', 10000, 0.01, 1e9],
    ['Risk (%)', 1, 0.01, 100],
    ['Entry price', 50, 0.01, 1e9],
    ['Stop price', 48, 0, 1e9]
  ] : [
    ['Starting balance', 1000, 0, 1e9],
    ['Monthly deposit', 100, 0, 1e9],
    ['Annual rate (%)', 5, -100, 100],
    ['Years', 10, 1, 100, 1]
  ];
  const inputs = fields.map(([name,value,min,max,step = 0.01]) => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    label.textContent = name;
    Object.assign(input, {type:'number', inputMode:step === 1 ? 'numeric' : 'decimal', value, required:true, min, max, step});
    input.addEventListener('input', update);
    label.append(input);
    $('fields').append(label);
    return input;
  });
  const money = new Intl.NumberFormat('en-US', {style:'currency', currency}).format;
  function display(summary, result, detail) {
    $('summary').textContent = summary;
    $('result').textContent = result;
    $('detail').textContent = detail;
  }
  function update() {
    inputs.forEach(i => i.removeAttribute('aria-invalid'));
    const bad = inputs.findIndex(i => !i.validity.valid);
    if (bad >= 0) {
      const input = inputs[bad];
      input.setAttribute('aria-invalid', 'true');
      display('Check ' + fields[bad][0].toLowerCase(), '', 'Enter ' + input.min + ' to ' + input.max +
        (input.step === '1' ? ' in whole years.' : ' with up to two decimal places.'));
      return;
    }
    const values = inputs.map(input => input.valueAsNumber);
    if (position) {
      // Integer cents and basis points avoid a floating-point off-by-one share.
      const [cash, bps, entry, stop] = values.map(value => Math.round(value * 100));
      if (stop >= entry) {
        inputs[3].setAttribute('aria-invalid','true');
        display('Check stop price', '', 'Use a stop below the entry price.');
        return;
      }
      const risk = Math.floor(cash * bps / 10000);
      const shares = Math.min(Math.floor(cash / entry), Math.floor(risk / (entry - stop)));
      display('Whole shares', shares.toLocaleString('en-US'),
        money(shares * entry / 100) + ' cost · ' + money(shares * (entry - stop) / 100) + ' loss at stop');
    } else {
      const [start, payment, rate, years] = values;
      let balance = start;
      for (let i = 0; i < years * 12; i++) balance = balance * (1 + rate / 1200) + payment;
      if (balance * 100 > Number.MAX_SAFE_INTEGER) {
        display('Estimate outside supported range', '', 'Reduce the horizon, rate or deposits.');
        return;
      }
      const deposits = start + payment * years * 12;
      display('Illustrative ending balance', money(balance), money(deposits) + ' deposited · ' +
        money(balance - deposits) + ' growth');
    }
  }
  update();
})();
