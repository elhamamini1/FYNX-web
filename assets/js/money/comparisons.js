/* Side-by-side comparisons in Insurance Manager and Retirement Accounts.
   Figures are entered by the reader and kept only for this page visit. */
(function () {
  'use strict';
  const guides = {
    car: {
      title: 'Car insurance', loss: 'Collision repair bill',
      guide: 'Match the drivers, vehicles and liability limits first. Check whether each quote includes collision and comprehensive coverage. Use the collision deductible for a crash and check the car’s covered value.',
      source: 'consumer/auto-insurance.htm'
    },
    pet: {
      title: 'Pet insurance', loss: 'Eligible vet bill',
      guide: 'Check waiting periods, exclusions for pre-existing conditions and whether exam fees count. Enter the deductible still due and the remaining benefit limit. Use this estimate for percentage reimbursement after the deductible.',
      source: 'insurance-topics/pet-insurance'
    },
    life: {
      title: 'Term life insurance',
      guide: 'Compare quotes for the same person and term. Confirm how long the premium is fixed and which riders are included. Use the life insurance estimate below to set a target.',
      source: 'consumer/life-insurance.htm'
    },
    travel: {
      title: 'Travel insurance', loss: 'Nonrefundable trip cost',
      guide: 'Choose one cancellation reason and check that each policy covers it. Deduct refunds and vouchers from the trip cost. Check purchase deadlines, medical expenses and evacuation limits separately.',
      source: 'article/should-i-get-travel-insurance'
    },
    home: {
      title: 'Home insurance', loss: 'Covered repair estimate',
      guide: 'Compare rebuilding limits and how the insurer values repairs. Check exclusions for flood and earthquake. If a separate wind deductible applies, convert it to a dollar amount using the policy’s stated basis.',
      source: 'consumer/homeowners-insurance.htm'
    },
    renters: {
      title: 'Renters insurance', loss: 'Value of lost belongings',
      guide: 'Check whether belongings are valued at replacement cost or after depreciation. Compare limits for valuables, temporary housing and liability. For one lost item, use the applicable item limit.',
      source: 'article/consumer-insight-rent-protecting-your-belongings-renters-insurance'
    },
    warranty: {
      title: 'Home warranty', loss: 'Repair estimate',
      guide: 'Check that the service contract lists the appliance and the cause of failure. Compare parts, labor, the fee for each visit and the repair limit. Check who selects the technician and what the manufacturer already covers.',
      source: 'https://consumer.ftc.gov/articles/extended-warranties-and-service-contracts'
    }
  };

  // Prices and bills are integer cents. Round the reimbursement once, after the deductible.
  function quote(type, shared, offer) {
    const base = offer.price * (offer.frequency || 1);
    if (type === 'life') return {
      base, benefit: offer.limit, gap: Math.max(0, shared.target - offer.limit),
      unit: Math.round(base * 100000 / offer.limit), term: base * shared.years
    };
    const service = type === 'warranty';
    const eligible = Math.max(0, shared.loss - (service ? 0 : offer.fee));
    const basisPoints = Math.round((offer.rate ?? 100) * 100);
    const paid = Math.min(offer.limit, Math.round(eligible * basisPoints / 10000));
    const own = shared.loss - paid + (service ? offer.fee : 0);
    return {base, paid, own, total: base + own};
  }

  function locationBudget({years}, place) {
    const spending = place.housing + place.care + place.other;
    const month = place.income - spending;
    return {spending, month, first: month * 12 - place.move, total: month * 12 * years - place.move};
  }

  function parse(raw, field) {
    const s = raw.trim();
    if (field.t === 't') return s;
    if (field.t === 'c') return Object.hasOwn(field.options, s) ? Number(s) : null;
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(s)) return null;
    const n = Number(s.replace(/,/g, ''));
    if (n < field.min || n > field.max || (field.whole && !Number.isInteger(n))) return null;
    return field.amount ? Math.round(n * 100) : n;
  }

  if (typeof module === 'object' && module.exports) {
    module.exports = {guides, quote, locationBudget, parse};
    return;
  }
  const U = window.FynxMoneyUI;
  const host = document.querySelector('[data-money="insurance"],[data-finance="retirement-accounts"]');
  if (!host || !U) return;
  const {D, el, note, control, field, showErrors, replace, table, button, store} = U;
  const places = host.dataset.finance === 'retirement-accounts';
  const key = places ? 'locations' : 'compare';
  const title = places ? 'Where to retire' : 'Compare insurance and home warranties';
  const price = (label, min = 0) => field(label, '', {min, max: 1000000000, amount: true});
  const years = label => field(label, '', {min: 1, max: 80, whole: true});
  const name = label => ({t: 't', label, max: 32});
  const format = cents => new Intl.NumberFormat('en-US', {
    style: 'currency', currency: store.settings.currency, currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: 2, maximumFractionDigits: 2
  }).format(cents / 100);

  function fields(type) {
    if (type === 'locations') return [
      {years: years('Years in each place')},
      {name: name('Place'), income: price('Monthly after-tax income'), housing: price('Housing and utilities'),
        care: price('Health care'), other: price('Other monthly costs'), move: price('One-time moving cost')}
    ];
    const trip = type === 'travel', service = type === 'warranty', life = type === 'life';
    const shared = life ? {years: years('Years of level premiums'), target: price('Coverage target', 0.01)}
      : {loss: price(guides[type].loss, 0.01)};
    const offer = {name: name('Provider'), price: price(trip ? 'Trip premium' : service ? 'Contract price' : 'Premium')};
    if (!trip) offer.frequency = {t: 'c', label: 'Payment period', options: {1: 'Annual', 2: 'Six months', 12: 'Monthly'}, value: 1};
    if (!life) offer.fee = price(service ? 'Service call fee' : 'Deductible');
    if (type === 'pet' || trip) offer.rate = field('Reimbursement, %', '', {max: 100});
    offer.limit = price(life ? 'Death benefit' : service ? 'Repair limit' : 'Payout limit', life ? 0.01 : 0);
    return [shared, offer];
  }

  function guide(type) {
    if (places) return [
      el('p', null, 'Enter monthly amounts for two places and the one-time cost of moving. Include property taxes and insurance in housing. Count transport, groceries, travel and other spending once. Use zero for costs that do not apply.'),
      note('For US locations, check ', D.link('Census housing data', 'https://www.census.gov/quickfacts/', true), ' and ',
        D.link('Medicare providers', 'https://www.medicare.gov/care-compare/', true), '. Consider access to family and care alongside cost.')
    ];
    const {title, guide: instructions, source} = guides[type];
    const ref = type === 'warranty' ? D.link('FTC service contract guide', source, true)
      : D.link('NAIC consumer guide', 'https://content.naic.org/' + source, true);
    return [
      el('h3', null, title), el('p', null, instructions, ' ', ref),
      type === 'life' ? note('Use level term quotes only. The cost assumes every payment is made for the full term.')
        : type === 'warranty' ? note('The estimate adds one service fee even if the contract covers the full repair. Enter a zero repair limit for an excluded repair.')
          : note('Model one claim. Use the maximum payable for this event, or zero if excluded. The estimate applies the deductible first, then any reimbursement percentage, then the payout limit.')
    ];
  }

  function comparison(type, shared, offers) {
    const labels = offers.map((o, i) => (i ? 'B' : 'A') + (o.name ? ' · ' + o.name : ''));
    const [a, b] = offers.map(o => places ? locationBudget(shared, o) : quote(type, shared, o));
    const rows = [];
    const row = (label, prop) => rows.push([label, format(a[prop]), format(b[prop])]);
    const savings = (prop, when) => {
      const delta = a[prop] - b[prop];
      return delta ? 'Offer ' + (delta < 0 ? 'A' : 'B') + ' costs ' + format(Math.abs(delta)) + ' less ' + when + '.'
        : 'Both offers cost the same ' + when + '.';
    };
    let headline, detail;
    if (places) {
      row('Monthly spending', 'spending');
      row('Monthly balance', 'month');
      row('First year after moving', 'first');
      if (shared.years > 1) row('After ' + shared.years + ' years', 'total');
      const duration = U.span(shared.years * 12), delta = a.total - b.total;
      headline = delta ? 'Location ' + (delta > 0 ? 'A' : 'B') + ' leaves ' + format(Math.abs(delta)) + ' more after ' + duration + '.'
        : 'Both locations have the same balance after ' + duration + '.';
      detail = (a.month < 0 || b.month < 0 ? 'A negative monthly balance means expenses exceed income. ' : '')
        + 'Income and expenses stay constant in this estimate. Moving costs apply once. Investment returns and inflation are excluded.';
    } else if (type === 'life') {
      row('Annual premium', 'base');
      row('Death benefit', 'benefit');
      row('Coverage shortfall', 'gap');
      row('Annual cost per 1,000 of cover', 'unit');
      row('Full term premiums', 'term');
      headline = savings('base', 'per year');
      detail = a.gap || b.gap ? 'At least one quote falls short of the target. Compare the coverage gap before choosing by price.' : 'Both quotes meet the coverage target you entered.';
    } else {
      row(type === 'travel' ? 'Trip premium' : 'Annual cost without a claim', 'base');
      row('Estimated payout', 'paid');
      row('Your share of the bill', 'own');
      row(type === 'travel' ? 'Trip cost with cancellation' : 'Annual cost with one claim', 'total');
      headline = savings('total', type === 'warranty' ? 'with one service call' : 'with one claim');
      detail = savings('base', type === 'warranty' ? 'without a service call' : 'without a claim') +
        ' Check exclusions and limits in the contract. These figures use only your entries.';
    }
    const result = table('Comparison results', [['Measure'], ...labels.map(s => [s, true])], rows);
    result.classList.add('mn-matrix');
    return [el('h3', null, headline), result, note(detail), button('Download results as CSV', () => {
      D.download('fynx-' + type + '-comparison.csv', D.csv([[places ? title : guides[type].title, store.settings.currency], ['Measure', ...labels], ...rows]));
    })];
  }

  function page(type) {
    const [common, individual] = fields(type);
    const out = el('div', {role: 'status', tabindex: '-1'}), specs = {};
    const inputs = (group, prefix) => Object.entries(group).map(([id, spec]) => {
      specs[prefix + id] = spec;
      return control(prefix + id, spec, spec.value);
    });
    const sides = ['A', 'B'].map(side => el('fieldset', null, el('legend', null, (places ? 'Location ' : 'Offer ') + side), inputs(individual, side)));
    const form = el('form', {class: 'mn-form', novalidate: true},
      el('div', {class: 'mn-fields'}, inputs(common, '')), el('div', {class: 'mn-sides'}, sides),
      el('div', {class: 'actions'}, el('button', {type: 'submit', class: 'primary'}, places ? 'Compare places' : 'Compare offers'),
        button('Clear entries', () => { form.reset(); showErrors(form, {}); replace(out); form.querySelector('input').focus(); })));
    function run(submit) {
      const errors = {}, raw = U.read(form);
      let incomplete = false;
      const read = (group, prefix) => Object.fromEntries(Object.keys(group).map(id => {
        const k = prefix + id, spec = specs[k], value = parse(raw[k], spec);
        if (value === null) {
          incomplete = true;
          if (submit || raw[k].trim()) errors[k] = spec.whole ? 'Enter 1 to 80 whole years.'
            : !spec.amount ? 'Enter a percentage from 0 to 100.'
              : 'Enter ' + (spec.min ? '0.01' : '0') + ' to 1 billion with up to two decimals.';
        }
        return [id, value];
      }));
      const shared = read(common, ''), offers = [read(individual, 'A'), read(individual, 'B')];
      showErrors(form, errors, submit);
      replace(out, incomplete ? [] : comparison(type, shared, offers));
      if (submit && !incomplete) {
        out.focus({preventScroll: true});
        out.scrollIntoView({block: 'center'});
      }
    }
    form.addEventListener('submit', e => { e.preventDefault(); run(true); });
    form.addEventListener('input', () => run(false));
    return el('div', null, guide(type), note('Enter all amounts in ' + store.settings.currency + '. These comparisons stay on this page only.'), form, out);
  }

  // Keep the existing manager in place. Direct links open the relevant comparison above it.
  const content = el('div'), panes = new Map();
  const nav = places ? null : el('nav', {class: 'mn-guides', 'aria-label': 'Insurance and warranty guides'},
    Object.entries(guides).map(([id, item]) => el('a', {href: '#compare-' + id}, item.title.replace(' insurance', ''))));
  const summary = el('summary', null, title, el('span', {'aria-hidden': 'true'}));
  const panel = el('details', {id: key, class: 'mn-comparisons'}, summary, nav, content);
  host.querySelector('.mn-where').after(panel);
  function show() {
    const hash = location.hash.slice(1);
    const topic = hash.startsWith('compare-') ? hash.slice(8) : '';
    const selected = !places && Object.hasOwn(guides, topic);
    const type = places ? 'locations' : selected ? topic : 'car';
    if (!panes.has(type)) panes.set(type, page(type));
    replace(content, panes.get(type));
    for (const link of nav?.children || []) {
      const active = link.hash === '#compare-' + type;
      if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
    }
    if (hash === key || selected) {
      panel.open = true;
      requestAnimationFrame(() => panel.scrollIntoView({block: 'start'}));
    }
  }
  const scope = () => [store.settings.currency, store.remote?.sync.uid].join('/');
  let owner = scope();
  store.subscribe(() => {
    if (owner !== scope()) {
      owner = scope();
      panes.clear();
      show();
    }
  });
  window.addEventListener('hashchange', show);
  show();
})();
