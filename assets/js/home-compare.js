/* The selected goal lives only in this page. Never read account values,
 * infer interests from browsing history, or send a preference to a provider. */
(function () {
  'use strict';
  const root = document.getElementById('home-compare');
  if (!root || root.dataset.ready) return;
  const rates = window.FynxCompareRates;
  const groups = {
    'Grow my savings': [
      ['savings', 'Savings accounts', 'Compare APYs', 'sallie', 'Sallie Mae'],
      ['cd', '18-month CDs', 'Compare fixed terms', 'marcus', 'Marcus · $500 min.', 18],
      ['money-market', 'Money market', 'Check access and fees', 'sallie', 'Sallie Mae']
    ],
    'Cut everyday fees': [
      ['checking', 'Checking accounts', 'ATM fees and refunds'],
      ['cards', 'Credit cards', 'Annual fees and rewards'],
      ['brokers', 'Online brokers', 'Trading costs']
    ],
    'Borrow money': [
      ['mortgage', 'Mortgages', 'Points and payments'],
      ['personal', 'Personal loans', 'Interest and fees'],
      ['student', 'Student loans', 'Repayment costs']
    ],
    'Buy a car': [
      ['auto', 'Auto loans', 'Cost over the term'],
      ['insurance', 'Car insurance', 'Premium and deductible'],
      ['savings', 'Down payment', 'Interest after fees']
    ],
    'Protect my family': [
      ['life', 'Term life', 'Cost per $100k covered'],
      ['insurance', 'Auto insurance', 'One-claim scenario'],
      ['savings', 'Emergency fund', 'Compare bank accounts']
    ],
    'Run a business': [
      ['business-banking', 'Business banking', 'Service fees and waivers'],
      ['business', 'Business loans', 'Interest and fees'],
      ['payments', 'Payment processors', 'Online card costs']
    ],
    'Choose financial advice': [
      ['advisors', 'Financial advisors', 'Advice and fund expenses'],
      ['robo', 'Robo-advisors', 'Management fees'],
      ['wealth', 'Wealth management', 'Annual costs']
    ],
    'Start investing': [
      ['brokers', 'Online brokers', 'Cost per trade'],
      ['/tools/fund-comparison', 'Funds and ETFs', 'Fees and performance'],
      ['https://www.fynxfunded.com/trade/demo', 'FYNX Practice Trading', 'Practice with virtual cash']
    ]
  };
  const more = {
    'Run a business': [['software', 'Financial software']],
    'Choose financial advice': [['ira', 'Traditional IRAs']],
    'Start investing': [['platforms', 'Trading platforms'], ['exchanges', 'Crypto exchanges'], ['wallets', 'Crypto wallets']],
    'Cut everyday fees': [['credit', 'Credit reports and alerts'], ['tax', 'Tax preparation']],
    'Borrow money': [['debt', 'Debt management plans']],
    'Protect my family': [['home', 'Home insurance'], ['renters', 'Renters insurance'], ['pet', 'Pet insurance'], ['travel', 'Travel insurance'], ['warranty', 'Home warranties']]
  };
  function make(tag, text, cls) {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (cls) element.className = cls;
    return element;
  }
  const chooser = make('select');
  chooser.setAttribute('aria-label', 'My financial goal for this visit');
  for (const title of Object.keys(groups)) chooser.append(new Option(title, title));
  const main = make('div', '', 'hc-goal'), all = make('a', 'Compare products ↗︎');
  all.href = '/compare';
  main.append(all, chooser);
  const picks = make('div', '', 'hc-links'), status = make('small');
  picks.setAttribute('aria-live', 'polite');
  picks.setAttribute('aria-atomic', 'true');
  const extras = make('details');
  function render() {
    const cards = groups[chooser.value] || groups['Grow my savings'];
    let quoted = false;
    const anchors = cards.map(([product, label, description, id, provider, months]) => {
      const a = make('a');
      a.href = product.startsWith('/') || product === 'https://www.fynxfunded.com/trade/demo' ? product : '/compare?product=' + product;
      const apy = id && rates?.rateFor(product, {id}, months);
      a.append(make('span', label));
      if (Number.isFinite(apy)) {
        quoted = true;
        a.append(make('b', apy.toFixed(2) + '% APY'), make('small', provider));
      } else a.append(make('small', description + ' →'));
      return a;
    });
    status.textContent = quoted ? 'U.S. APYs observed ' + rates.checked + ' · Check terms and minimums with providers' : 'Choose a goal for this visit · U.S. products';
    picks.replaceChildren(...anchors);
    if (extras.dataset.goal !== chooser.value) {
      extras.dataset.goal = chooser.value;
      const options = more[chooser.value] || [];
      extras.open = false;
      extras.hidden = !options.length;
      extras.replaceChildren(make('summary', 'More for this goal'), ...options.map(([id, name]) => {
        const a = make('a', name);
        a.href = '/compare?product=' + id;
        return a;
      }));
    }
  }
  chooser.addEventListener('change', render);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
  window.addEventListener('pageshow', render);
  if (rates?.ratesValid()) setTimeout(render, Math.max(0, rates.expires - Date.now() + 1));
  root.dataset.ready = '1';
  root.replaceChildren(main, picks, status, extras);
  render();
})();
