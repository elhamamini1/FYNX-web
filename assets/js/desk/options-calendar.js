/* /markets/options-calendar. The OCC schedule works independently of the delayed contracts feed. */
(function () {
  'use strict';
  const D = window.FynxDesk, C = window.FynxFundCalendar;
  if (!D || !C || !document.querySelector('[data-fc="options-calendar"]')) return;
  const {$, el} = D, results = $('#fc-results'), status = $('#fc-status'), refresh = $('#fc-refresh');
  const view = $('#fc-view'), symbol = $('#fc-symbol'), period = $('#fc-period'), save = $('#fc-export');
  let snapshot = null, loading = false, rows = [];
  const selected = () => view.value === 'monthly' ? '' : symbol.value;
  const old = time => !Number.isFinite(Date.parse(time)) || Date.now() - Date.parse(time) > 36 * 3600000;
  function periods() {
    const current = period.value;
    const dates = C.expirations(snapshot, {today: ''}).map(r => r.date);
    const years = [...new Set(dates.map(d => d.slice(0, 4)))];
    period.replaceChildren(el('option', {value: ''}, 'Upcoming'));
    for (const year of years) {
      const months = [...new Set(dates.filter(d => d.startsWith(year)).map(d => d.slice(0, 7)))];
      period.append(el('optgroup', {label: year}, el('option', {value: year}, 'All of ' + year),
        months.map(value => el('option', {value}, new Date(value + '-01').toLocaleDateString('en-US', {month: 'long', year: 'numeric', timeZone: 'UTC'})))));
    }
    if ([...period.options].some(x => x.value === current)) period.value = current;
  }
  function draw() {
    const today = C.eastern(), active = selected();
    symbol.disabled = !snapshot || view.value === 'monthly';
    rows = C.expirations(snapshot, {view: view.value, symbol: active, period: period.value, today});
    save.disabled = !rows.length;
    const dateNote = 'OCC · 2026–27 monthly schedule. ';
    const quoteNote = loading ? 'Loading Cboe data…' : snapshot
      ? 'Cboe · Delayed snapshot ' + D.stamp(snapshot.generatedAt) + (old(snapshot.generatedAt) || snapshot.stale ? ' · Older snapshot.' : '.')
      : 'Listed dates are unavailable. Refresh to retry.';
    status.textContent = dateNote + quoteNote + ' ' + rows.length + (rows.length === 1 ? ' date' : ' dates') + ' shown.';
    if (!rows.length) {
      results.replaceChildren(el('p', {class: 'md-empty'}, loading ? 'Waiting for contracts…' : 'No published dates in this view. Change the period or select another view.'));
      return;
    }
    results.replaceChildren(el('div', {class: 'fc-agenda'}, rows.map(({date, monthly, listings}) => {
      const diff = (Date.parse(date) - Date.parse(today)) / 86400000;
      const countdown = diff === 0 ? 'Today · ET' : diff < 0 ? 'Past date' : diff === 1 ? 'Tomorrow · ET' : 'In ' + diff + ' days';
      const older = listings.some(x => x.stale || old(x.asOf));
      return el('section', {class: 'fc-date' + (diff === 0 ? ' fc-today' : '')},
        el('div', null, el('h2', null, el('time', {datetime: date}, D.day(date))), el('small', null, countdown)),
        el('div', null,
          el('strong', null, monthly ? 'Standard monthly' : 'Listed expiration'),
          el('small', null, monthly ? 'OCC schedule' : 'Cboe chain'),
          older ? el('small', {class: 'md-warn'}, 'Older quotes marked *') : null),
        el('div', {class: 'fc-links'}, listings.length ? listings.map(item => {
          const label = item.id + (item.stale || old(item.asOf) ? ' *' : '');
          const title = item.id + ' options activity · ' + D.stamp(item.asOf);
          return el('a', {href: '/markets/options-activity?symbol=' + item.id, title, 'aria-label': title}, label);
        }) : el('a', {href: 'https://infomemo.theocc.com/infomemos?number=' + (date.startsWith('2027') ? '60537' : '57897')}, 'OCC schedule ↗')));
    })));
  }
  async function load() {
    const previous = symbol.value;
    refresh.disabled = loading = true;
    draw();
    try {
      const data = await D.snapshot('terminal-data', 'options.json');
      const symbols = [...new Set(C.expirations(data, {view: 'listed', today: ''}).flatMap(r => r.listings.map(x => x.id)))].sort();
      if (!symbols.length) throw new Error('No reported options');
      snapshot = data;
      symbol.replaceChildren(el('option', {value: ''}, 'All symbols'), ...symbols.map(s => el('option', {value: s}, s)));
      if (symbols.includes(previous)) symbol.value = previous;
    } catch (_) {
      snapshot = null;
      symbol.replaceChildren(el('option', {value: ''}, 'Unavailable'));
    }
    refresh.disabled = loading = false;
    periods();
    draw();
  }
  for (const select of [period, view, symbol]) select.addEventListener('change', draw);
  refresh.addEventListener('click', load);
  save.addEventListener('click', () => D.download('fynx-options.ics', C.calendar(rows), 'text/calendar;charset=utf-8'));
  periods();
  load();
})();
