(function () {
  'use strict';
  const D = window.FynxDesk, {el, $, finite} = D, cal = $('#earnings-calendar'), out = $('#earnings-company'), form = $('#earnings-form'), status = $('#earnings-status');
  if (!cal) return;
  const scope = $('#earnings-scope');
  let events = [], meta = null, dir = null, run = 0;
  const isToday = () => new Intl.DateTimeFormat('en-CA', {timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date());
  function draw() {
    const today = isToday();
    if (meta.to < today) return cal.replaceChildren(D.empty('The last calendar has ended', 'Coverage ended ' + D.day(meta.to) + '. Check again for the next dates.', el('button',{type:'button',class:'secondary',onclick:calendar},'Try again')));
    const q = $('#earnings-filter').value.trim().toLowerCase(), list = events.filter(e => e.date >= today &&
      (scope?.value === 'large' ? e.marketCap >= 5e9 : scope?.value !== 'forecast' || finite(e.epsForecast)) && (!q || (e.symbol + ' ' + e.name).toLowerCase().includes(q))).sort((a, b) => a.date.localeCompare(b.date) || (b.marketCap || 0) - (a.marketCap || 0));
    if (!list.length) return cal.replaceChildren(D.empty(q ? 'No matching company' : 'No reports listed', q ? 'Try a different coverage filter or use the SEC lookup below.' : `The calendar covers ${D.day(meta.from)} to ${D.day(meta.to)}. Few companies report between the main earnings seasons.`));
    cal.replaceChildren(...[...new Set(list.map(e => e.date))].map(date => el('section', null, el('div', {class: 'table-caption'}, el('h3', null, D.day(date) + (date === today ? ' · today' : '') + ' · estimated')),
      D.table('Earnings on ' + D.day(date), [
        {label: 'Company', cell: e => el('span', null, el('button', {type: 'button', onclick: () => look(e.symbol, true)}, e.symbol), el('small', null, e.name))},
        {label: 'EPS forecast', num: true, cell: e => finite(e.epsForecast) ? D.money(e.epsForecast) : '—'},
        {label: 'History', cell: e => finite(e.epsForecast) ? D.link('Revisions', '/markets/stock-lists?list=revisions&symbol=' + encodeURIComponent(e.symbol)) : '—'},
        {label: 'When', cell: e => e.time || 'Not set'},
        {label: 'Estimates', num: true, cell: e => finite(e.epsForecast) && e.estimates > 0 ? String(e.estimates) : '—'},
        {label: 'Fiscal quarter', cell: e => e.fiscalQuarter || '—'},
        {label: 'EPS a year ago', num: true, cell: e => finite(e.lastYearEPS) ? D.money(e.lastYearEPS) : '—'},
        {label: 'Market value', num: true, cell: e => finite(e.marketCap) ? '$' + D.compact(e.marketCap) : '—'}], list.filter(e => e.date === date)))));
  }
  async function calendar() {
    meta = null;
    $('#earnings-source').textContent = '';
    cal.replaceChildren(D.loading('Loading the earnings calendar…'));
    try {
      const d = await D.snapshot('terminal-data', 'earnings.json'); if (!Array.isArray(d.events) || !finite(Date.parse(d.to)) || !finite(Date.parse(d.from))) throw new Error('Invalid');
      meta = d;
      events = [...d.events, ...(d.otherForecasts || [])];
      const age = Date.now() - Date.parse(d.generatedAt);
      const stale = d.stale || !finite(age) || age < -300000 || age > 36 * 3600000 || d.to < isToday();
      const missing = (d.missingDays || []).filter(date => date >= isToday());
      $('#earnings-source').textContent = [
        stale ? 'Older snapshot.' : '',
        missing.length ? 'Calendar unavailable for ' + missing.map(D.day).join(' / ') + '.' : '',
        (Array.isArray(d.otherForecasts) ? 'Nasdaq earnings calendar' : d.source || 'Nasdaq earnings calendar') + '. Retrieved ' + D.stamp(d.generatedAt) + '.',
        'Nasdaq estimates may change. Check SEC filings for reported dates.'
      ].filter(Boolean).join(' ');
      draw();
    } catch (_) { cal.replaceChildren(D.failed('The earnings calendar', calendar)); }
  }
  async function look(symbol, scroll) {
    const id = ++run, sym = symbol.trim().toUpperCase();
    if (!/^[A-Z][A-Z.\-]{0,9}$/.test(sym)) { status.textContent = 'Enter a US ticker, for example AAPL.'; return; }
    form.elements.symbol.value = sym; status.textContent = ''; out.replaceChildren(D.loading(`Reading ${sym}’s results filings at the SEC…`));
    if (scroll) form.scrollIntoView({block: 'start'});
    try {
      dir = dir || (await D.research('?action=directory')).companies;
      const alt = [sym, sym.replace('-', '.'), sym.replace('.', '-')], co = dir.find(c => String(c.symbol || '').toUpperCase().split(/\s*,\s*/).some(x => alt.includes(x)));
      if (id !== run) return;
      if (!co) { out.replaceChildren(D.empty(sym + ' was not found', 'It is not a US-listed company in the SEC directory. Funds and most foreign listings do not file results this way.')); return; }
      const d = await D.research(`?action=earnings&cik=${co.cik}&symbol=${encodeURIComponent(sym)}`); if (id !== run) return;
      const url = r => `https://www.sec.gov/Archives/edgar/data/${Number(co.cik)}/${r.accession.replace(/-/g, '')}/${r.accession}-index.htm`;
      if (!d.releases?.length) { out.replaceChildren(D.empty('No results filings found', `${d.name || sym} has no recent 8-K filings under Item 2.02 (results of operations).`)); return; }
      out.replaceChildren(el('div', {class: 'table-caption'}, el('h3', null, `${d.name || sym}: reported results`)), D.table('Reported results', [
        {label: 'Filed', cell: r => D.day(r.filed)},
        {label: 'Date status', cell: () => 'Confirmed by filing'},
        {label: 'Time (ET)', cell: r => r.acceptedET ? [r.acceptedDateET && r.acceptedDateET !== r.filed ? r.acceptedDateET : '', r.acceptedET + ', ' + r.session].filter(Boolean).join(' ') : '—'},
        {label: 'Quarter ended', cell: r => D.day(r.eps?.quarterEnd)},
        {label: 'Reported EPS', num: true, cell: r => finite(r.eps?.eps) ? D.money(r.eps.eps) + (r.eps.basis ? ' ' + r.eps.basis : '') : '—'},
        {label: 'Same quarter a year earlier', num: true, cell: r => finite(r.eps?.prevEPS) ? D.money(r.eps.prevEPS) : '—'},
        {label: 'Filing', cell: r => D.link('SEC 8-K', url(r), true)}], d.releases),
        el('p', {class: 'method-note'}, `Source: ${d.source}. Retrieved ${D.stamp(d.fetchedAt)}. Time is the SEC acceptance time. EPS uses three-month XBRL figures where available. A dash means no matching figure was found.`),
        el('div', {class: 'actions'}, D.link('Annual figures', '/tools/company-financials?symbol=' + encodeURIComponent(sym)), D.link('Estimate revisions', '/markets/stock-lists?list=revisions&symbol=' + encodeURIComponent(sym)), D.link('Value this company','/tools/fair-value?symbol='+encodeURIComponent(sym)+'#model'), D.link('Research score', '/tools/research-score?symbol=' + encodeURIComponent(sym)), D.link('Insider trades', '/insiders?symbol=' + encodeURIComponent(sym))));
    } catch (_) { if (id === run) out.replaceChildren(D.failed('The SEC filing search', () => look(sym))); }
  }
  scope?.addEventListener('change', () => meta && draw());
  $('#earnings-filter').addEventListener('input', () => meta && draw());
  form.addEventListener('submit', e => { e.preventDefault(); look(form.elements.symbol.value); });
  calendar();
  const q = new URLSearchParams(location.search).get('symbol'); if (q) look(q);
})();
