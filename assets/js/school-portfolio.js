/* Self-contained classroom arithmetic. Student answers never leave this form. */
(() => {
  'use strict';
  const form = document.getElementById('class-portfolio');
  if (!form) return;
  const mix = form.querySelector('#class-mix');
  const move = form.querySelector('#class-move');
  const first = form.querySelector('#class-first');
  const total = form.querySelector('#class-total');
  const feedback = form.querySelector('#class-feedback');
  const dollars = new Intl.NumberFormat('en-US', { style:'currency', currency:'USD', maximumFractionDigits:0 });
  const budget = 10000, cash = 2000;

  function clear() {
    feedback.textContent = '';
  }
  form.addEventListener('input', clear);
  form.addEventListener('reset', clear);
  for (const control of [mix, move]) {
    control.addEventListener('change', () => {
      first.value = total.value = '';
      clear();
    });
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const a = Number(mix.value), b = budget - cash - a;
    const [rateA, rateB] = move.value.split(',').map(Number);
    // Whole-dollar examples. Multiply before dividing to avoid rounding the percentage factor.
    const afterA = a * (100 + rateA) / 100;
    const afterB = b * (100 + rateB) / 100;
    const end = afterA + afterB + cash;
    const correctA = first.valueAsNumber === afterA, correctTotal = total.valueAsNumber === end;
    const score = Number(correctA) + Number(correctTotal);
    const change = end - budget;
    const result = change === 0 ? 'No gain or loss' : (change > 0 ? 'Gain of ' : 'Loss of ') + dollars.format(Math.abs(change));
    feedback.textContent = [
      score + ' of 2 correct.',
      'Stock A is ' + (correctA ? 'correct.' : 'worth ' + dollars.format(afterA) + '.'),
      correctTotal ? 'Your total is correct.' : 'Recheck your total.',
      'A ' + dollars.format(afterA) + ' + B ' + dollars.format(afterB) + ' + cash ' + dollars.format(cash) + ' = ' + dollars.format(end) + '.',
      result + ' (' + change * 100 / budget + '%).'
    ].join(' ');
  });
  form.hidden = false;
})();
