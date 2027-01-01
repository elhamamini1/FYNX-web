// The working example at the top of the API home page. Every number comes from FynxLive.run(),
// the server's calculation code bundled in live-engine.js, so the page cannot drift from the API.
(() => {
  'use strict';
  const bench = document.getElementById('quickstart'), engine = window.FynxLive;
  if (!bench || !engine) return; // The page keeps its written example.
  const BASE = 'https://us-central1-fynx-c7a28.cloudfunctions.net/developerGateway/v1/';
  const get = id => document.getElementById(id);
  const usd = value => '$' + Number(value).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const whole = value => '$' + Math.round(Number(value)).toLocaleString('en-US');
  const trim = value => String(Number(value));
  const steps = (from, to, count) => Array.from({length: count + 1}, (_, i) => from + (to - from) * i / count);
  const answer = (route, body) => { const out = engine.run(route, body); return out.status === 200 ? out.result : null; };

  const CASES = {
    size: {
      route: 'risk/position-size',
      fields: [
        ['balance', 'Account balance', {value: 10000, min: 500, max: 100000, step: 500, show: whole}],
        ['risk', 'Risk per trade', {value: 1, min: 0.25, max: 5, step: 0.25, show: v => trim(v) + '%'}],
        ['stop', 'Stop distance', {value: 30, min: 5, max: 100, step: 1, show: v => v + ' pips'}]
      ],
      body: v => ({
        instrument_type: 'forex', symbol: 'EURUSD', account_currency: 'USD', contract_size: '100000',
        quote_to_account_rate: '1', lot_step: '0.01', minimum_lot: '0.01', account_balance: trim(v.balance),
        risk_percent: trim(v.risk), entry_price: '1.0850', stop_loss_price: (1.085 - v.stop / 10000).toFixed(4), direction: 'long'
      }),
      view: (r, v) => ({
        label: 'EUR/USD position with a ' + v.stop + ' pip stop',
        value: r.position_size + (r.position_size === '1' ? ' lot' : ' lots'),
        detail: r.position_size === '0' ? 'The budget is below the minimum 0.01 lot at this stop.' : 'Risks ' + usd(r.actual_risk_amount) + ' of a ' + usd(r.risk_amount) + ' budget'
      }),
      visual(v) {
        const xs = steps(5, 100, 95);
        return line({
          title: 'Position size at each stop distance', xs, at: v.stop, zero: true,
          series: [{values: xs.map(stop => Number(answer(this.route, this.body({...v, stop}))?.position_size))}],
          x: n => Math.round(n) + ' pips', y: n => trim(n.toFixed(2)) + ' lots', tick: n => trim(n.toFixed(n < 1 ? 2 : 1))
        });
      }
    },
    option: {
      route: 'options/price',
      fields: [
        ['type', 'Contract', {value: 'call', options: [['call', 'Call'], ['put', 'Put']]}],
        ['spot', 'Share price', {value: 100, min: 60, max: 140, step: 1, show: whole}],
        ['days', 'Days to expiry', {value: 30, min: 1, max: 365, step: 1, show: v => v + (v === 1 ? ' day' : ' days')}],
        ['vol', 'Volatility', {value: 25, min: 5, max: 100, step: 1, show: v => v + '%'}]
      ],
      body: v => ({option_type: v.type, spot: trim(v.spot), strike: '100', days_to_expiry: trim(v.days), volatility_percent: trim(v.vol), risk_free_rate_percent: '4', contracts: '1'}),
      view: (r, v) => ({
        label: '$100 strike ' + v.type + ', value per share',
        value: usd(r.price),
        detail: 'Delta ' + Number(r.greeks.delta).toFixed(2) + ', ' + Number(r.probability_in_the_money_percent).toFixed(1) + '% modeled chance to finish in the money'
      }),
      visual(v) {
        const xs = steps(60, 140, 80), sign = v.type === 'call' ? 1 : -1;
        return line({
          title: 'Option value across share prices', xs, at: v.spot, zero: true,
          series: [
            {name: 'Today', values: xs.map(spot => Number(answer(this.route, this.body({...v, spot}))?.price))},
            {name: 'At expiry', muted: true, values: xs.map(spot => Math.max(0, sign * (spot - 100)))}
          ],
          x: n => '$' + Math.round(n), y: usd, tick: n => '$' + Math.round(n)
        });
      }
    },
    ruin: {
      route: 'simulation/risk-of-ruin',
      fields: [
        ['win', 'Win rate', {value: 45, min: 25, max: 75, step: 1, show: v => v + '%'}],
        ['payoff', 'Average win', {value: 2, min: 0.5, max: 4, step: 0.1, show: v => trim(v.toFixed(1)) + ' × risk'}],
        ['trades', 'Trades', {value: 200, min: 50, max: 400, step: 50, show: String}]
      ],
      body: v => ({win_rate_percent: trim(v.win), average_win_r: trim(v.payoff.toFixed(1)), trades: v.trades, simulations: 1000, risk_percents: ['1', '2', '3', '5', '8'], max_acceptable_ruin_percent: '1'}),
      view: r => ({
        label: 'Highest tested risk with ruin at 1% or less',
        value: r.highest_risk_within_limit === null ? 'None' : trim(r.highest_risk_within_limit) + '% per trade',
        detail: 'Ruin means a drawdown of 50% or more in 1,000 simulated runs'
      }),
      visual: (v, r) => bars({
        title: 'Chance of ruin at each risk per trade',
        rows: r.table.map(row => ({label: trim(row.risk_percent) + '%', value: Number(row.probability_of_ruin_percent), chosen: row.risk_percent === r.highest_risk_within_limit}))
      })
    },
    plan: {
      route: 'plan/evaluate',
      fields: [
        ['risk', 'Risk per trade', {value: 1, min: 0.25, max: 4, step: 0.25, show: v => trim(v) + '%'}],
        ['target', 'Target distance', {value: 90, min: 15, max: 150, step: 5, show: v => v + ' pips'}],
        ['lost', 'Lost today', {value: 150, min: 0, max: 500, step: 25, show: whole}],
        ['news', 'Minutes to US CPI', {value: 25, min: 0, max: 120, step: 5, show: v => v + ' min'}]
      ],
      body: v => ({
        direction: 'long', account_balance: '10000', risk_percent: trim(v.risk), entry_price: '1.0850', stop_loss_price: '1.0820',
        take_profit_price: (1.085 + v.target / 10000).toFixed(4), value_per_point: '100000', lot_step: '0.01',
        rules: {max_risk_percent: '2', min_reward_risk: '1.5', today_pnl: trim(-v.lost), daily_loss_limit_percent: '5'},
        events: [{title: 'US CPI m/m', time: '2026-11-02T13:30:00Z', impact: 'high'}],
        at: new Date(Date.UTC(2026, 10, 2, 13, 30) - v.news * 60000).toISOString().replace('.000', '')
      }),
      view: r => ({label: 'EUR/USD long, 30 pip stop, $10,000 account', value: {go: 'Go', caution: 'Caution', no_go: 'No-go'}[r.verdict], detail: r.summary, bad: r.verdict === 'no_go'}),
      visual: (v, r) => checks(r.checks)
    },
    loan: {
      route: 'finance/loan-payment',
      fields: [
        ['amount', 'Loan amount', {value: 25000, min: 1000, max: 500000, step: 1000, show: whole}],
        ['rate', 'Annual rate', {value: 6.5, min: 0.5, max: 20, step: 0.1, show: v => trim(v.toFixed(1)) + '%'}],
        ['years', 'Term', {value: 5, min: 1, max: 30, step: 1, show: v => v + (v === 1 ? ' year' : ' years')}]
      ],
      body: v => ({principal: trim(v.amount), annual_rate_percent: trim(v.rate.toFixed(1)), term_months: v.years * 12}),
      view: r => ({label: 'Monthly payment', value: usd(r.monthly_payment), detail: usd(r.total_interest) + ' interest over ' + r.months_to_payoff + ' payments'}),
      visual(v) {
        const plan = answer(this.route, {...this.body(v), include_schedule: true})?.schedule || [];
        return line({
          title: 'Balance left after each payment', xs: [0, ...plan.map(row => row.month)], zero: true, at: 0,
          series: [{values: [v.amount, ...plan.map(row => Number(row.balance))]}],
          x: n => 'Month ' + Math.round(n), y: usd, tick: n => n >= 1000 ? '$' + trim((n / 1000).toFixed(1)) + 'K' : '$' + Math.round(n)
        });
      }
    }
  };

  // ----- drawing -----
  const NS = 'http://www.w3.org/2000/svg';
  const make = (tag, className, text) => { const el = document.createElement(tag); if (className) el.className = className; if (text !== undefined) el.textContent = text; return el; };
  const shape = (parent, tag, attributes, text) => {
    const el = document.createElementNS(NS, tag);
    for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
    if (text !== undefined) el.textContent = text;
    parent.append(el); return el;
  };
  const visual = get('bench-visual');
  function heading(title, readout) {
    const head = make('div', 'bench-caption'); head.append(make('span', '', title));
    if (readout) head.append(readout);
    return head;
  }
  function line({title, xs, series, at, x, y, tick}) {
    const readout = make('span', 'bench-readout'), W = Math.max(260, visual.clientWidth || 480), H = W < 420 ? 160 : 190, left = 2, right = W - 46, top = 10, bottom = H - 24;
    const finite = series.flatMap(s => s.values).filter(Number.isFinite), max = Math.max(...finite, 0) || 1;
    const px = n => left + (right - left) * (n - xs[0]) / ((xs.at(-1) - xs[0]) || 1), py = n => bottom - (bottom - top) * n / max;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('role', 'img');
    for (const part of [0, 0.5, 1]) {
      shape(svg, 'line', {x1: left, x2: right, y1: py(max * part), y2: py(max * part), class: 'grid'});
      shape(svg, 'text', {x: W, y: py(max * part) + 4, 'text-anchor': 'end'}, tick(max * part));
    }
    shape(svg, 'text', {x: left, y: H - 4}, x(xs[0]));
    shape(svg, 'text', {x: right, y: H - 4, 'text-anchor': 'end'}, x(xs.at(-1)));
    for (const s of [...series].reverse()) {
      shape(svg, 'path', {d: xs.map((n, i) => (i ? 'L' : 'M') + px(n).toFixed(1) + ' ' + py(s.values[i]).toFixed(1)).join(''), class: s.muted ? 'mark is-muted' : 'mark'});
    }
    const rule = shape(svg, 'line', {y1: top, y2: bottom, class: 'rule'}), dot = shape(svg, 'circle', {r: 5, class: 'dot'});
    const show = i => {
      rule.setAttribute('x1', px(xs[i])); rule.setAttribute('x2', px(xs[i]));
      dot.setAttribute('cx', px(xs[i])); dot.setAttribute('cy', py(series[0].values[i]));
      readout.textContent = x(xs[i]) + ', ' + y(series[0].values[i]) + (series[1] ? ', ' + y(series[1].values[i]) + ' at expiry' : '');
    };
    const nearest = value => xs.reduce((best, n, i) => Math.abs(n - value) < Math.abs(xs[best] - value) ? i : best, 0);
    const home = nearest(at);
    show(home);
    svg.setAttribute('aria-label', title + '. At ' + readout.textContent + '.');
    svg.addEventListener('pointermove', event => {
      const box = svg.getBoundingClientRect(), n = xs[0] + ((event.clientX - box.left) * W / box.width - left) / (right - left) * (xs.at(-1) - xs[0]);
      show(nearest(n));
    });
    svg.addEventListener('pointerleave', () => show(home));
    const out = [heading(title, readout), svg];
    if (series.length > 1) {
      const legend = make('div', 'bench-legend');
      for (const s of series) { const item = make('span', s.muted ? 'is-muted' : '', s.name); legend.append(item); }
      out.push(legend);
    }
    return out;
  }
  function bars({title, rows}) {
    const list = make('div', 'bench-bars'), max = Math.max(5, ...rows.map(row => row.value));
    for (const row of rows) {
      const item = make('div', row.chosen ? 'is-chosen' : ''), track = make('i'), fill = make('b');
      fill.style.width = Math.max(row.value ? 1 : 0, row.value / max * 100) + '%'; track.append(fill);
      item.append(make('span', '', row.label), track, make('span', '', row.value.toFixed(1) + '%')); list.append(item);
    }
    return [heading(title), list];
  }
  function checks(items) {
    const list = make('ul', 'bench-checks');
    for (const item of items) { const li = make('li', 'is-' + item.status); li.append(make('b', '', {pass: 'Pass', warn: 'Warn', fail: 'Fail', skipped: 'Skipped'}[item.status] || item.status), make('span', '', item.message)); list.append(li); }
    return [heading('Each rule, checked'), list];
  }

  // ----- controls -----
  const values = Object.fromEntries(Object.entries(CASES).map(([id, item]) => [id, Object.fromEntries(item.fields.map(([key, , o]) => [key, o.value]))]));
  const form = get('bench-inputs'), code = get('bench-json'), tabs = [...bench.querySelectorAll('[data-case]')], views = [...bench.querySelectorAll('[data-bench-view]')];
  let active = 'size', view = 'response', frame;
  function buildForm() {
    form.replaceChildren(...CASES[active].fields.map(([key, label, o]) => {
      const row = make('div', 'bench-field'), id = 'bench-' + key, name = make('label', '', label); name.htmlFor = id;
      if (o.options) {
        const select = make('select'); select.id = id;
        for (const [value, text] of o.options) select.append(new Option(text, value));
        select.value = values[active][key];
        select.addEventListener('change', () => { values[active][key] = select.value; update(); });
        row.append(name, select); return row;
      }
      const input = make('input'), shown = make('output', '', o.show(values[active][key]));
      Object.assign(input, {type: 'range', id, min: o.min, max: o.max, step: o.step}); input.value = values[active][key]; shown.htmlFor = id;
      const paint = () => {
        input.style.setProperty('--at', (input.value - o.min) / (o.max - o.min) * 100 + '%');
        shown.textContent = o.show(Number(input.value)); input.setAttribute('aria-valuetext', shown.textContent);
      };
      paint();
      input.addEventListener('input', () => {
        values[active][key] = Number(input.value); paint();
        clearTimeout(frame); frame = setTimeout(update, active === 'ruin' ? 140 : 0);
      });
      row.append(name, shown, input); return row;
    }));
  }
  function update() {
    const item = CASES[active], body = item.body(values[active]), out = engine.run(item.route, body), url = BASE + item.route;
    get('bench-route').textContent = 'POST /v1/' + item.route;
    if (out.status === 200) {
      const seen = item.view(out.result, values[active]), value = get('bench-value');
      get('bench-label').textContent = seen.label; get('bench-detail').textContent = seen.detail;
      value.textContent = seen.value; value.classList.toggle('is-bad', !!seen.bad);
      visual.replaceChildren(...item.visual(values[active], out.result));
    }
    code.textContent = view === 'response' ? JSON.stringify(out, null, 2) : window.FynxSnippets[view](url, body);
  }
  function choose(id, focus) {
    active = id;
    for (const tab of tabs) {
      const on = tab.dataset.case === id;
      tab.setAttribute('aria-selected', String(on)); tab.tabIndex = on ? 0 : -1;
      if (on) { get('bench-panel').setAttribute('aria-labelledby', tab.id); if (focus) tab.focus(); tab.scrollIntoView?.({block: 'nearest', inline: 'center'}); }
    }
    buildForm(); update();
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => choose(tab.dataset.case));
    tab.addEventListener('keydown', event => {
      const move = {ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1}[event.key];
      if (move === undefined) return;
      event.preventDefault(); choose(tabs[(move + tabs.length) % tabs.length].dataset.case, true);
    });
  });
  for (const button of views) button.addEventListener('click', () => {
    view = button.dataset.benchView;
    for (const other of views) other.setAttribute('aria-pressed', String(other === button));
    update();
  });
  form.addEventListener('submit', event => event.preventDefault());
  buildForm(); update();
  if (window.ResizeObserver) { let width = visual.clientWidth; new ResizeObserver(() => { if (visual.clientWidth !== width) { width = visual.clientWidth; update(); } }).observe(visual); }
})();
