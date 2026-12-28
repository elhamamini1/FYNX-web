/* /markets/funds. Only retrieve the data for the active view. */
(function () {
  'use strict';
  const D = window.FynxDesk, C = window.FynxFundCalendar;
  if (!D || !C || !document.querySelector('[data-fc="funds"]')) return;
  const {$, el, finite} = D, controls = $('#fc-controls'), status = $('#fc-status'), out = $('#fc-results');
  const tabs = [...document.querySelectorAll('.fc-tabs a')], cache = {};
  const pageSize = 25;
  let generation = 0;
  const money = v => finite(v) ? (v < 0 ? '−' : '') + '$' + D.compact(Math.abs(v), 2) : '—';
  const tone = v => !finite(v) || !v ? '' : v > 0 ? 'md-up' : 'md-down';
  const action = (text, onclick, disabled) => el('button', {type: 'button', disabled, onclick}, text);
  const link = (text, ids) => el('a', {href: '/markets/compare?symbols=' + encodeURIComponent(ids.join(','))}, text);
  function select(text, entries, onchange) {
    const input = el('select', {onchange}, entries.map(([value, title]) => el('option', {value}, title)));
    controls.append(el('label', null, el('span', null, text), input));
    return input;
  }
  const cell = (text, cls = '') => el('td', {class: cls}, text);
  const num = (text, v) => cell(text, 'md-num ' + tone(v));
  const note = text => el('p', {class: 'md-meta'}, text);
  function table(label, fields, data) {
    if (!data.length) return el('p', {class: 'md-empty'}, 'No funds match these filters. Try a wider selection.');
    // Keep every observation visible when the mobile layout stacks rows.
    for (const row of data) fields.forEach(([title], index) => { row.cells[index].dataset.label = title; });
    return el('div', {class: 'md-scroll', role: 'region', tabindex: '0', 'aria-label': label},
      el('table', {'aria-label': label, class: fields[0][0] === '#' ? 'fc-ranked' : null}, el('thead', null, el('tr', null, fields.map(([title, number]) =>
        el('th', {scope: 'col', class: number ? 'md-num' : ''}, title)))), el('tbody', null, data)));
  }
  function fundName(r, q) {
    const ticker = r.tickers.find(t => q && t.includes(q.toUpperCase().trim())) || r.tickers[0];
    const url = 'https://www.sec.gov/Archives/edgar/data/' + r.cik + '/' + r.filing.replaceAll('-', '') + '/' + r.filing + '-index.htm';
    return el('details', {class: 'fc-fund'},
      el('summary', null, r.name, el('small', null, ticker, r.tickers.length > 1 ? ' · ' + r.tickers.length + ' classes' : '')),
      el('small', null, '3-month returns to ' + r.date),
      Object.values(r.classes).includes(null) ? el('small', null, 'A dash means three complete monthly returns were unavailable.') : null,
      el('div', {class: 'fc-classes'}, r.tickers.map(t => el('span', null, t + ' ', el('b', {class: tone(r.classes[t])}, D.pct(r.classes[t]))))),
      D.link('SEC filing', url, true), ' · ', D.link('Compare costs', '/tools/fund-comparison'));
  }
  function mutual(source, top) {
    const rows = C.portfolios(source);
    const seen = new Set(), ambiguous = new Set();
    for (const r of rows) for (const ticker of r.tickers) {
      if (seen.has(ticker)) ambiguous.add(ticker);
      seen.add(ticker);
    }
    if (!rows.length) throw new Error('Missing portfolios');
    let page = 0;
    const reset = () => { page = 0; draw(); };
    const search = el('input', {type: 'search', placeholder: 'Ticker or fund name', maxlength: 80, oninput: reset});
    controls.append(el('label', null, el('span', null, 'Find a fund'), search));
    const toggle = action('Filters', () => {
      const shown = controls.classList.toggle('fc-expanded');
      toggle.setAttribute('aria-expanded', String(shown));
      toggle.textContent = shown ? 'Hide filters' : 'Filters';
      draw();
    });
    toggle.className = 'fc-toggle';
    toggle.setAttribute('aria-expanded', 'false');
    controls.className = 'md-tools fc-mutual';
    controls.append(toggle);
    const date = select('Report date', [['', 'All dates'], ...[...new Set(rows.map(r => r.date))].sort().reverse().map(d => [d, d])], reset);
    const size = select('Net assets', [[0, 'Any size'], [1e8, '$100M+'], [1e9, '$1B+'], [1e10, '$10B+'], [1e11, '$100B+']], reset);
    const trend = select('3-month flows', [['', 'Any direction'], ['in', 'Inflows'], ['out', 'Outflows']], reset);
    const order = !top && select('Order by', [['assets', 'Assets ↓'], ['in', 'Net flows ↓'], ['out', 'Net flows ↑'], ['name', 'Name A–Z']], reset);
    controls.append(action('Reset', () => {
      search.value = '';
      for (const item of controls.querySelectorAll('select')) item.selectedIndex = 0;
      reset();
    }));
    status.textContent = 'SEC N-PORT · Historical filings, ' + source.period + ' · Ticker directory ' + source.directory +
      ' · ' + rows.length.toLocaleString('en-US') + ' portfolios. Open a name for share classes and returns.';
    function draw() {
      const hits = C.mutual(rows, {top, date: date.value, search: search.value, size: Number(size.value), trend: trend.value, order: order?.value});
      const conflict = ambiguous.has(search.value.trim().toUpperCase());
      const filtered = [date.value, Number(size.value), trend.value, order && order.value !== 'assets'].filter(Boolean).length;
      if (!controls.classList.contains('fc-expanded')) toggle.textContent = filtered ? 'Filters (' + filtered + ')' : 'Filters';
      const first = pageSize * page;
      const range = hits.length ? (first + 1) + '–' + Math.min(hits.length, first + pageSize) + ' of ' + hits.length.toLocaleString('en-US') : '0 matches';
      const heading = top ? 'Top 25 by reported net assets' : 'Mutual fund screener';
      const move = step => { page += step; draw(); out.querySelector('h2').focus(); };
      out.replaceChildren(el('div', {class: 'md-pager'},
        el('h2', {tabindex: '-1'}, heading), el('p', {role: 'status'}, range),
        hits.length > pageSize ? [action('Previous', () => move(-1), !page), action('Next', () => move(1), first + pageSize >= hits.length)] : []),
        ...(conflict ? [note('More than one portfolio reports this ticker in the directory. Check the name and source filing.')] : []),
        table(heading, [['#'], ['Portfolio'], ['Net assets', true], ['3-month flows', true], ['Report date']],
          hits.slice(first, first + pageSize).map((r, i) => el('tr', null, cell(first + i + 1), cell(fundName(r, search.value)), num(money(r.assets)), num(money(r.flow), r.flow), cell(r.date)))));
    }
    draw();
  }
  function etfs(data, strategy) {
    controls.className = 'md-tools';
    const rows = C.etfs(data);
    if (!rows.length) throw new Error('Missing ETF snapshot');
    const asOf = data.etfs.asOf;
    const age = Date.now() - Date.parse(asOf);
    const older = data.etfs.stale || data.stale || !(age >= -300000 && age <= 36 * 3600000);
    status.textContent = 'Nasdaq · Delayed prices · ' + D.stamp(asOf) + (older ? ' · Older snapshot' : '') +
      ' · ' + rows.length.toLocaleString('en-US') + ' ETFs in the feed. Missing changes are excluded from rankings.';
    const period = select('Price change', [['day', 'One day'], ['year', 'One year']], draw);
    const labels = {gold: 'Gold', oil: 'Oil', bonds: 'Bonds', dividend: 'Dividend', leveraged: 'Leveraged and inverse', international: 'International', covered: 'Covered call', crypto: 'Crypto'};
    const theme = !strategy && select('Theme', [['', 'All themes'], ...(data.etfThemes || []).map(id => [id, labels[id] || data.themes?.find(t => t.id === id)?.label || id])], draw);
    const group = strategy && select('Strategy', C.strategies.map(([name], i) => [i, name]), draw);
    const base = strategy && select('Benchmark fund', [['SPY', 'SPY · S&P 500'], ['QQQ', 'QQQ · Nasdaq-100'], ['IWM', 'IWM · Russell 2000'], ['AGG', 'AGG · US bonds']], draw);
    function draw() {
      const [name, ids, explanation] = C.strategies[group?.value || 0];
      const hits = strategy ? C.compare(rows, ids, base.value, period.value) : C.leaders(rows, period.value, theme.value);
      const heading = strategy ? name : 'Top 25 by ' + (period.value === 'day' ? 'daily' : 'one-year') + ' price change';
      const selected = [...new Set([base?.value, ...hits.map(r => r.symbol)])];
      const columns = [['ETF'], ['Price', true], ['Day', true], ['1 year', true]];
      if (strategy) columns.push(['Gap vs ' + base.value, true]);
      else columns.unshift(['#']);
      out.replaceChildren(el('div', {class: 'md-pager'}, el('h2', null, heading), el('p', {role: 'status'}, hits.length + ' funds'),
        strategy && hits.length ? link('Compare on chart →', selected) : null),
        ...(strategy ? [note(explanation + ' The gap is the fund’s price change minus the benchmark’s, in percentage points over ' + (period.value === 'day' ? 'one session.' : 'one year.'))] : []),
        table(heading, columns, hits.map((r, i) => el('tr', null,
          strategy ? null : cell(i + 1),
          cell(el('div', {class: 'fc-etf'},
            strategy ? link(r.symbol, [...new Set([r.symbol, base.value])])
              : el('a', {href: '/markets/trending?symbol=' + encodeURIComponent(r.symbol)}, r.symbol),
            el('small', null, r.name))),
          num(D.money(r.price)), num(D.pct(r.day), r.day), num(D.pct(r.year), r.year),
          strategy ? num(finite(r.gap) ? D.num(r.gap) + ' pp' : '—', r.gap) : null))));
    }
    draw();
  }
  async function open(refresh = false) {
    const id = ++generation, hash = tabs.find(a => a.hash === location.hash)?.hash || '#mutual';
    for (const a of tabs) if (a.hash === hash) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    const funds = hash.startsWith('#mutual'), key = funds ? 'mutual' : 'etfs';
    const previous = cache[key];
    const selections = refresh ? [...controls.querySelectorAll('input,select')].map(n=>n.value) : [];
    const expanded = refresh && controls.classList.contains('fc-expanded');
    status.textContent = funds ? 'Reading SEC fund filings…' : 'Loading Nasdaq ETF prices…';
    controls.replaceChildren();
    controls.className = 'md-tools';
    out.replaceChildren();
    $('#fc-refresh').disabled = true;
    function show(source) {
      controls.replaceChildren();
      if (funds) mutual(source, hash === '#mutual-top');
      else etfs(source, hash === '#strategies');
      if (expanded) controls.querySelector('.fc-toggle')?.click();
      if (selections.length) {
        const fields = [...controls.querySelectorAll('input,select')];
        fields.forEach((field,index) => {
          const value = selections[index];
          if (field.tagName === 'INPUT' || [...field.options].some(o=>o.value===value)) field.value = value;
        });
        fields.at(-1)?.dispatchEvent(new Event('change'));
      }
    }
    try {
      const source = !refresh && previous ? previous : await (funds ?
        D.getJSON('/assets/data/mutual-funds.json') : D.snapshot('terminal-data','scanner.json'));
      if (generation !== id) return;
      if (!funds && previous && Date.parse(previous.etfs.asOf) <= Date.now() &&
          !(Date.parse(source.etfs.asOf) >= Date.parse(previous.etfs.asOf))) throw Error('Older prices');
      show(source);
      cache[key] = source;
    } catch (_) {
      if (generation !== id) return;
      if (previous) {
        show(previous);
        status.textContent = 'Could not refresh. Showing the last available data. ' + status.textContent;
      } else {
        controls.replaceChildren();
        status.textContent = (funds ? 'SEC fund data' : 'ETF prices') + ' unavailable. Refresh to try again or open a source below.';
      }
    } finally {
      if (generation === id) $('#fc-refresh').disabled = false;
    }
  }
  window.addEventListener('hashchange', () => open());
  $('#fc-refresh').addEventListener('click', () => open(true));
  open();
})();
