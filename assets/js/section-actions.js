(() => {
  'use strict';
  const panel = document.querySelector('details.section-action');
  if (!panel) return;
  function reveal() {
    if (location.hash !== '#' + panel.id) return;
    panel.open = true;
    panel.scrollIntoView({block:'start'});
  }
  window.addEventListener('hashchange', reveal);
  reveal();
  const search = panel.querySelector('#listing-search'), compare = panel.querySelector('#listing-compare');
  if (!search || !compare) return;
  search.addEventListener('submit', event => {
    const zip = search.querySelector('#listing-zip').value;
    if (!/^[0-9]{5}$/.test(zip)) return event.preventDefault();
    search.action = 'https://www.realtor.com/realestateandhomes-search/' + zip;
  });
  compare.querySelector('button').disabled = false;
  const output = compare.querySelector('output');
  const dollars = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD'});
  compare.addEventListener('input', () => { output.textContent = ''; });
  compare.addEventListener('submit', event => {
    event.preventDefault();
    const prices = ['A','B'].map(id => compare.querySelector('#price' + id).valueAsNumber / compare.querySelector('#area' + id).valueAsNumber);
    if (!prices.every(value => Number.isFinite(value) && value > 0)) {
      output.textContent = 'Enter both prices and both floor areas as positive numbers.';
      return;
    }
    const [a,b] = prices, gap = Math.abs(a-b);
    output.textContent = 'A ' + dollars.format(a) + '/sq ft · B ' + dollars.format(b) + '/sq ft. ' +
      (gap < 0.005 ? 'The difference is under one cent per sq ft.' :
        'Home ' + (a < b ? 'A' : 'B') + ' costs ' + dollars.format(gap) + ' less per sq ft.');
  });
})();
