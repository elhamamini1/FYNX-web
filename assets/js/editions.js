/* Daily and Weekly Edition: a dated collection built hourly by scripts/build-editions.cjs, with an archive,
   date navigation, a table of contents, reading mode and a print layout. Stories open on the publisher's site. */
(function (root) {
  'use strict';
  const URL_DATA = 'https://raw.githubusercontent.com/elhamamini1/FYNX-web/world-data/editions.json';
  const ZONE = 'America/New_York';
  const node = (tag, text, cls) => { const n = document.createElement(tag); if (text != null && text !== '') n.textContent = text; if (cls) n.className = cls; return n; };
  const ext = (label, href, cls) => { const a = node('a', label, cls); a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };
  const safe = href => /^https:\/\//.test(href || '') ? href : null;
  const longDay = day => new Intl.DateTimeFormat('en-US', {weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC'}).format(new Date(day + 'T12:00:00Z'));
  const shortDay = day => new Intl.DateTimeFormat('en-US', {weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC'}).format(new Date(day + 'T12:00:00Z'));
  const clock = iso => new Intl.DateTimeFormat('en-US', {hour: 'numeric', minute: '2-digit', timeZone: ZONE, timeZoneName: 'short'}).format(new Date(iso));
  const stamp = iso => new Intl.DateTimeFormat('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: ZONE, timeZoneName: 'short'}).format(new Date(iso));
  const today = () => new Intl.DateTimeFormat('en-CA', {timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date());
  const range = (from, to) => {
    const f = new Intl.DateTimeFormat('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'});
    return f.format(new Date(from + 'T12:00:00Z')) + ' – ' + f.format(new Date(to + 'T12:00:00Z')) + ', ' + to.slice(0, 4);
  };

  function value(rate, v) {
    if (rate.unit === 'percent') return v.toFixed(2) + '%';
    if (rate.unit === 'usd') return '$' + v.toFixed(2);
    return v.toFixed(rate.id === 'DEXJPUS' ? 2 : 4);
  }
  function change(rate) {
    if (!Number.isFinite(rate.prior)) return '—';
    const d = rate.value - rate.prior;
    if (rate.unit === 'percent') return (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d).toFixed(2) + ' pts';
    const pct = rate.prior ? d / rate.prior * 100 : 0;
    return (pct > 0 ? '+' : pct < 0 ? '−' : '') + Math.abs(pct).toFixed(2) + '%';
  }

  function ratesTable(rates, caption) {
    const wrap = node('div', '', 'ed-table-wrap');
    const table = node('table', '', 'ed-rates');
    table.append(node('caption', caption, 'ed-visually-hidden'));
    const head = node('tr');
    ['Series', 'Level', 'Change', 'As of'].forEach(h => { const th = node('th', h); th.scope = 'col'; head.append(th); });
    const thead = node('thead'); thead.append(head); table.append(thead);
    const body = node('tbody');
    for (const r of rates) {
      const tr = node('tr');
      const name = node('th'); name.scope = 'row'; name.append(ext(r.label, 'https://fred.stlouisfed.org/series/' + r.id));
      const delta = node('td', change(r)); delta.className = !Number.isFinite(r.prior) || r.value === r.prior ? '' : r.value > r.prior ? 'is-up' : 'is-down';
      const since = r.priorDate ? 'vs ' + shortDay(r.priorDate) : '';
      tr.append(name, node('td', value(r, r.value)), delta, node('td', shortDay(r.date) + (since ? ' · ' + since : '')));
      body.append(tr);
    }
    table.append(body); wrap.append(table);
    return wrap;
  }

  function eventsList(events, empty) {
    if (!events?.length) return node('p', empty, 'ed-empty');
    const list = node('ol', '', 'ed-events');
    for (const e of events) {
      const li = node('li');
      const when = node('time', new Intl.DateTimeFormat('en-US', {weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: ZONE, timeZoneName: 'short'}).format(new Date(e.time)));
      when.dateTime = e.time;
      const title = node('span', '', 'ed-event-title');
      title.append(node('b', e.currency), document.createTextNode(' ' + e.title));
      const facts = [e.actual && 'Actual ' + e.actual, e.forecast && 'Forecast ' + e.forecast, e.previous && 'Previous ' + e.previous].filter(Boolean).join(' · ');
      li.append(when, title, node('span', (e.impact === 'high' ? 'High impact' : 'Medium impact') + (facts ? ' · ' + facts : ''), 'ed-event-facts'));
      list.append(li);
    }
    return list;
  }

  function deskSections(desks, prefix) {
    const grid = node('div', '', 'ed-desks');
    for (const desk of desks) {
      const sec = node('section', '', 'ed-desk'); sec.id = prefix + desk.id;
      sec.append(node('h3', desk.title));
      const list = node('ol');
      for (const s of desk.stories) {
        const href = safe(s.url); if (!href) continue;
        const li = node('li');
        li.append(ext(s.title, href, 'ed-story'));
        const meta = [s.source, s.at ? stamp(s.at) : '', s.publishers > 1 ? 'reported by ' + s.publishers + ' publishers' : ''].filter(Boolean).join(' · ');
        li.append(node('span', meta, 'ed-story-meta'));
        list.append(li);
      }
      sec.append(list); grid.append(sec);
    }
    return grid;
  }

  function toc(items) {
    const nav = node('nav', '', 'ed-toc'); nav.setAttribute('aria-label', 'In this edition');
    nav.append(node('span', 'In this edition', 'ed-toc-label'));
    for (const [label, id] of items) { const a = node('a', label); a.href = '#' + id; nav.append(a); }
    return nav;
  }

  function toolbar(kind, list, index, go) {
    const bar = node('div', '', 'ed-bar'); bar.id = 'print';
    const nav = node('div', '', 'ed-nav');
    const older = node('button', '‹ Earlier', 'ed-step'); older.type = 'button';
    const newer = node('button', 'Later ›', 'ed-step'); newer.type = 'button';
    older.disabled = index >= list.length - 1; newer.disabled = index <= 0;
    older.setAttribute('aria-label', kind === 'daily' ? 'Previous Daily Edition' : 'Previous Weekly Edition');
    newer.setAttribute('aria-label', kind === 'daily' ? 'Next Daily Edition' : 'Next Weekly Edition');
    older.onclick = () => go(index + 1); newer.onclick = () => go(index - 1);
    const pick = node('select'); pick.setAttribute('aria-label', kind === 'daily' ? 'Choose an edition date' : 'Choose an edition week');
    list.forEach((e, i) => {
      const o = node('option', kind === 'daily' ? shortDay(e.date) + ', ' + e.date.slice(0, 4) : 'Week of ' + range(e.from, e.to));
      o.value = String(i); if (i === index) o.selected = true; pick.append(o);
    });
    pick.onchange = () => go(Number(pick.value));
    nav.append(older, pick, newer);
    const actions = node('div', '', 'ed-actions');
    const reading = node('button', 'Reading mode', 'ed-reading'); reading.type = 'button';
    const isReading = () => document.documentElement.classList.contains('ed-reading-mode');
    reading.setAttribute('aria-pressed', String(isReading()));
    reading.onclick = () => {
      document.documentElement.classList.toggle('ed-reading-mode');
      reading.setAttribute('aria-pressed', String(isReading()));
      reading.textContent = isReading() ? 'Exit reading mode' : 'Reading mode';
      try { sessionStorage.setItem('fynx.edition.reading', isReading() ? '1' : ''); } catch {}
    };
    const print = node('button', 'Print / Save PDF', 'ed-print'); print.type = 'button'; print.onclick = () => root.print();
    const other = node('a', kind === 'daily' ? 'Weekly Edition →' : 'Daily Edition →');
    other.href = kind === 'daily' ? '/news/weekly-edition' : '/news/daily-edition';
    actions.append(reading, print, other);
    bar.append(nav, actions);
    return bar;
  }

  function renderDaily(app, data, index, go) {
    const days = data.daily;
    const ed = days[index];
    const live = ed.date === today();
    const count = ed.desks.reduce((n, d) => n + d.stories.length, 0);
    app.replaceChildren(toolbar('daily', days, index, go));
    const mast = node('header', '', 'ed-mast');
    mast.append(node('p', 'FYNX Daily Edition', 'ed-kicker'), node('h2', longDay(ed.date)),
      node('p', [live ? 'Updated ' + clock(ed.updatedAt) + ' · updates hourly' : 'Final edition · last updated ' + stamp(ed.updatedAt),
        count + ' stories from ' + ed.desks.length + ' desks'].join(' · '), 'ed-meta'));
    app.append(mast, toc([...ed.desks.map(d => [d.title, 'ed-' + d.id]), ['Rates & oil', 'ed-rates'], ['Calendar', 'ed-calendar']]));
    app.append(node('h3', 'Top developments', 'ed-part'), deskSections(ed.desks, 'ed-'));
    const rates = node('section', '', 'ed-block'); rates.id = 'ed-rates';
    rates.append(node('h3', 'Rates, currencies and oil'));
    if (ed.rates?.length) rates.append(ratesTable(ed.rates, 'Rates, currencies and oil on ' + ed.date));
    else rates.append(node('p', 'Rate data was not available when this edition was built.', 'ed-empty'));
    const stocks = node('p', 'Official daily series; each row shows its own observation date (markets closed on weekends and holidays). ', 'ed-note');
    const q = node('a', 'Stock and crypto quotes →'); q.href = '/tools/research-heatmap'; stocks.append(q);
    rates.append(stocks);
    const cal = node('section', '', 'ed-block'); cal.id = 'ed-calendar';
    cal.append(node('h3', 'Economic calendar'), eventsList(ed.events, 'No high- or medium-impact releases were scheduled for this day.'));
    if (live && ed.next?.length) cal.append(node('h4', 'Next on the calendar'), eventsList(ed.next, ''));
    const calNote = node('p', 'Schedule: ' + (data.calendarSource?.name || 'FYNX economic calendar') + '. Release times can change. ', 'ed-note');
    const full = node('a', 'Full calendar →'); full.href = '/calendar'; calNote.append(full);
    cal.append(calNote);
    app.append(rates, cal, method());
  }

  function renderWeekly(app, data, index, go) {
    const weeks = data.weekly;
    const ed = weeks[index];
    const current = ed.from <= today() && today() <= ed.to;
    app.replaceChildren(toolbar('weekly', weeks, index, go));
    const mast = node('header', '', 'ed-mast');
    mast.append(node('p', 'FYNX Weekly Edition', 'ed-kicker'), node('h2', 'Week of ' + range(ed.from, ed.to)),
      node('p', [current ? 'In progress · updated ' + stamp(ed.updatedAt) : 'Final edition', 'built from ' + ed.days.length + ' Daily Edition' + (ed.days.length === 1 ? '' : 's')].join(' · '), 'ed-meta'));
    app.append(mast, toc([...ed.desks.map(d => [d.title, 'wk-' + d.id]), ['The week in rates', 'wk-rates'], ['Calendar', 'wk-calendar']]));
    app.append(node('h3', 'Major stories', 'ed-part'), deskSections(ed.desks, 'wk-'));
    const rates = node('section', '', 'ed-block'); rates.id = 'wk-rates';
    rates.append(node('h3', 'The week in rates, currencies and oil'));
    if (ed.rates?.length) rates.append(ratesTable(ed.rates, 'Weekly change in rates, currencies and oil'), node('p', 'Change is from the last observation before the week to the latest one in it.', 'ed-note'));
    else rates.append(node('p', current ? 'This week’s first daily observations are not published yet.' : 'No rate observations were recorded for this week.', 'ed-empty'));
    const cal = node('section', '', 'ed-block'); cal.id = 'wk-calendar';
    cal.append(node('h3', 'This week’s economic calendar'), eventsList(ed.events, 'No high- or medium-impact releases were recorded for this week.'));
    if (current) {
      cal.append(node('h4', 'Next week'));
      cal.append(ed.upcoming?.length ? eventsList(ed.upcoming, '') : node('p', 'Next week’s schedule appears here when the calendar source publishes it, usually by the weekend.', 'ed-empty'));
    }
    const full = node('p', 'Schedule: ' + (data.calendarSource?.name || 'FYNX economic calendar') + '. ', 'ed-note'); const a = node('a', 'Full calendar →'); a.href = '/calendar'; full.append(a);
    cal.append(full);
    app.append(rates, cal, method());
  }

  function method() {
    const d = node('details', '', 'ed-method');
    d.append(node('summary', 'How this edition is made'));
    d.append(node('p', 'Each desk lists the day’s stories carried by the most publishers in our headline index (syndicated copies of one article count once), checked against the desk’s subject. Headlines link to the original publisher. Editions are assembled automatically every hour; earlier editions are kept as they were last built. Rates come from official daily series published through FRED.'));
    return d;
  }

  function mount(host, kind) {
    const app = node('section', '', 'ed-app is-loading');
    app.setAttribute('aria-label', kind === 'daily' ? 'Daily Edition' : 'Weekly Edition');
    app.setAttribute('aria-busy', 'true');
    app.append(node('p', 'Loading the edition…', 'ed-empty'));
    host.append(app);
    try { if (sessionStorage.getItem('fynx.edition.reading')) document.documentElement.classList.add('ed-reading-mode'); } catch {}
    const params = new URLSearchParams(location.search);
    return fetch(URL_DATA + '?t=' + Math.floor(Date.now() / 6e5), {cache: 'no-store'})
      .then(r => { if (!r.ok) throw Error('HTTP ' + r.status); return r.json(); })
      .then(data => {
        const list = kind === 'daily' ? data.daily : data.weekly;
        if (!Array.isArray(list) || !list.length) throw Error('empty');
        const key = kind === 'daily' ? 'date' : 'week';
        const wanted = params.get(key);
        let index = Math.max(0, list.findIndex(e => (kind === 'daily' ? e.date : e.id) === wanted));
        const go = i => {
          if (i < 0 || i >= list.length) return;
          index = i;
          const u = new URL(location.href);
          if (i === 0) u.searchParams.delete(key); else u.searchParams.set(key, kind === 'daily' ? list[i].date : list[i].id);
          u.hash = '';
          history.replaceState(history.state, '', u);
          (kind === 'daily' ? renderDaily : renderWeekly)(app, data, index, go);
          const heading = app.querySelector('.ed-mast h2');
          if (heading) { heading.tabIndex = -1; heading.focus(); }
        };
        app.classList.remove('is-loading'); app.removeAttribute('aria-busy');
        (kind === 'daily' ? renderDaily : renderWeekly)(app, data, index, go);
        if (location.hash === '#print') app.querySelector('#print')?.scrollIntoView?.({block: 'start'});
      })
      .catch(() => {
        app.classList.remove('is-loading'); app.removeAttribute('aria-busy');
        app.replaceChildren(node('p', 'The edition could not load right now. It is rebuilt every hour; the latest reporting is below.', 'ed-empty'));
        const p = node('button', 'Print this page', 'ed-print'); p.id = 'print'; p.type = 'button'; p.onclick = () => root.print(); app.append(p);
        if (location.hash === '#print') p.scrollIntoView?.({block: 'start'});
      });
  }

  const api = {mount, value, change};
  root.FynxEditions = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
