(function () {
  'use strict';
  const D = globalThis.FynxDesk, C = globalThis.FynxOfferingBook;
  const root = document.getElementById('desk-tool');
  if (!root?.classList.contains('ob') || !D || !C) return;
  const {el} = D;
  const get = id => document.getElementById('ob-' + id);
  const keys = ['offered', 'existing', 'low', 'high', 'fee', 'fixed', 'price', 'book'];
  const output = get('output'), status = get('status'), example = get('example'), download = get('export');
  const dollars = cents => D.money(cents / 100);
  const integer = number => D.num(number, 0);
  const percent = value => value > 0 && value < .01 ? '<0.01%' : D.num(value) + '%';
  function cover(value) {
    if (value > 0 && value < .01) return '<0.01×';
    if (value !== 1 && D.num(value) === '1.00') return value > 1 ? '>1×' : '<1×';
    return D.num(value) + '×';
  }
  const stat = (name, value, foot) => el('div', {class: 'md-stat'}, el('span', {}, name), el('strong', {}, value), el('small', {}, foot));
  const note = text => el('p', {class: 'md-meta'}, text);
  const raw = () => Object.fromEntries(keys.map(key => [key, get(key).value]));
  let report;

  function clearOutput(message) {
    output.replaceChildren();
    report = null;
    download.disabled = true;
    example.disabled = keys.some(key => get(key).value !== '');
    status.className = 'md-meta';
    status.textContent = message;
  }

  function table(name, headers, rows) {
    const line = (values, head) => el('tr', {}, values.map((value, i) => el(head || i === 0 ? 'th' : 'td',
      {scope: head ? 'col' : i === 0 ? 'row' : null, class: i ? 'md-num' : ''}, value)));
    return el('div', {class: 'md-scroll', role: 'region', tabindex: '0', 'aria-label': name},
      el('table', {'aria-label': name}, el('thead', {}, line(headers, true)), el('tbody', {}, rows.map(row => line(row, false)))));
  }

  function render(book) {
    const prices = C.ladder(book);
    const stats = el('div', {class: 'md-stats'});
    const exposure = el('div', {class: 'ob-reliance'});
    const fills = el('section', {class: 'ob-fills'});
    const buttons = new Map();
    const maximum = Math.max(book.offered, ...prices.map(s => s.demand));
    function choose(s) {
      const rows = C.allocate(book, s.price);
      const largest = rows.reduce((n, row) => row.eligible ? Math.max(n, row.shares) : n, 0);
      const remaining = s.demand - largest;
      report = {book, prices, selected: s, rows, largest, remaining};
      download.disabled = false;
      get('price').value = (s.price / 100).toFixed(2);
      for (const [price, button] of buttons) button.setAttribute('aria-pressed', String(price === s.price));
      const state = s.excess ? 'Oversubscribed' : s.unsold ? 'Undersubscribed' : 'Fully covered';
      const balance = s.excess ? integer(s.excess) + ' excess shares requested' : integer(s.unsold) + ' unissued shares';
      status.textContent = state + ' at ' + dollars(s.price) + ' · ' + integer(s.count) + ' of ' +
        integer(rows.length) + ' orders eligible · ' + balance;
      stats.replaceChildren(
        stat('Demand at ' + dollars(s.price), integer(s.demand), cover(s.coverage) + ' coverage'),
        stat('New shares issued', integer(s.sold), integer(book.offered) + ' offered'),
        stat('Net proceeds', dollars(s.net), dollars(s.gross) + ' gross'),
        stat('Ownership dilution', percent(s.dilution), integer(s.sold + book.existing) + ' shares after issue'));
      exposure.replaceChildren(el('strong', {}, 'Demand concentration'), note(s.demand ?
        'The largest eligible order accounts for ' + percent(largest / s.demand * 100) +
        ' of demand. Without that order, coverage would be ' + cover(remaining / book.offered) +
        ' with ' + integer(Math.max(0, book.offered - remaining)) + ' shares unissued.' :
        'No order meets this price. Choose another price in the range to review eligible demand.'));
      fills.replaceChildren(el('h2', {}, 'Allocation at ' + dollars(s.price)),
        note('Variable fee ' + dollars(s.variable) + ' · Fixed costs ' + dollars(book.fixed) + '. Orders with limits below this price receive no shares.'),
        table('Hypothetical allocations', ['ID', 'Limit', 'Requested', 'Allocated', 'Fill', 'Value'],
          rows.map(r => [r.id, dollars(r.limit), integer(r.shares), integer(r.allocated),
            r.eligible ? percent(r.allocated / r.shares * 100) : 'Ineligible', dollars(r.allocated * s.price)])));
    }

    const ladder = table('Demand by indicative price', ['Price', 'Orders', 'Demand', 'Coverage', 'Issued', 'Net proceeds', 'Dilution'],
      prices.map(s => {
        const button = el('button', {type: 'button', class: 'md-ticker', 'aria-label': 'Test ' + dollars(s.price),
          onclick: () => choose(s)}, dollars(s.price));
        buttons.set(s.price, button);
        return [button, integer(s.count), el('div', {class: 'ob-demand'},
          el('meter', {min: 0, value: s.demand, max: maximum, 'aria-hidden': 'true'}), integer(s.demand)),
          cover(s.coverage), integer(s.sold), dollars(s.net), percent(s.dilution)];
      }));
    output.replaceChildren(stats, exposure, el('section', {class: 'ob-prices'},
      el('h2', {}, 'Demand by price'),
      note('Select a price to inspect allocations below. The table includes both endpoints, your test price and each distinct in-range limit.'),
      ladder), fills);
    choose(prices.find(s => s.price === book.price));
  }

  function analyze() {
    clearOutput('');
    let book;
    try {
      book = C.parse(raw());
    } catch (error) {
      status.className = 'md-warn';
      status.textContent = error.message;
      return;
    }
    render(book);
    output.focus({preventScroll: true});
    output.scrollIntoView({block: 'start'});
  }

  for (const key of keys) {
    get(key).addEventListener('input', () => clearOutput(report ? 'Inputs changed. Analyze again to update the results.' : ''));
    if (key !== 'book') get(key).addEventListener('keydown', e => { if (e.key === 'Enter') analyze(); });
  }
  get('run').addEventListener('click', analyze);
  get('reset').addEventListener('click', () => {
    for (const key of keys) get(key).value = '';
    clearOutput('All assumptions and results cleared.');
    get('offered').focus();
  });
  example.addEventListener('click', () => {
    const sample = {offered: '10000', existing: '90000', low: '10', high: '14', price: '12',
      fee: '4', fixed: '2500', book: 'A01, 6000, 14.00\nB02, 4500, 12.50\nC03, 3000, 12.00\nD04, 4000, 11.00'};
    for (const key of keys) get(key).value = sample[key];
    analyze();
  });

  download.addEventListener('click', () => {
    if (!report) return;
    const {book, prices, selected: s, rows, largest, remaining} = report;
    const usd = cents => (cents / 100).toFixed(2);
    const csv = [
      ['FYNX hypothetical offering', 'Primary shares only', 'USD'],
      ['Offered shares', 'Existing shares', 'Fee %', 'Fixed costs USD', 'Selected USD'],
      [book.offered, book.existing, book.bps / 100, usd(book.fixed), usd(s.price)], [],
      ['Price USD', 'Eligible orders', 'Demand', 'Coverage x', 'Issued', 'Unsold', 'Excess demand', 'Gross USD', 'Variable fee USD', 'Net USD', 'Dilution %'],
      ...prices.map(p => [usd(p.price), p.count, p.demand, p.coverage, p.sold, p.unsold, p.excess, usd(p.gross), usd(p.variable), usd(p.net), p.dilution]),
      [], ['Largest eligible order', 'Demand without it', 'Coverage without it x', 'Unissued without it'],
      [largest, remaining, remaining / book.offered, Math.max(0, book.offered - remaining)],
      [], ['Anonymous ID', 'Limit USD', 'Requested', 'Eligible', 'Allocated', 'Fill %', 'Value USD'],
      ...rows.map(r => [r.id, usd(r.limit), r.shares, r.eligible ? 'Yes' : 'No', r.allocated, r.allocated / r.shares * 100, usd(r.allocated * s.price)])
    ];
    D.download('fynx-hypothetical-offering.csv', D.csv(csv));
  });
})();
