(function () {
  'use strict';
  const D = window.FynxDesk, C = window.FynxScreener, {el, $, finite} = D, KEY = 'fynx.desk.screens.v1', PAGE = 50;
  const form = $('#screen-form'), out = $('#screen-output'), status = $('#screen-status'), saved = $('#screen-saved');
  if (!form) return;
  let scan = null, facts = null, kind = 'stock', key = 'cap', dir = -1, shown = PAGE, hits = [];
  const PRESETS = {
    'Largest companies': {kind: 'stock', f: {cap: 'mega'}, sort: ['cap', -1]},
    'Big moves up today': {kind: 'stock', f: {cap: 'large'}, sort: ['change', -1]},
    'Big moves down today': {kind: 'stock', f: {cap: 'large'}, sort: ['change', 1]},
    'Dividend ETFs': {kind: 'etf', f: {theme: 'dividend'}, sort: ['year', -1]},
    'Bond ETFs': {kind: 'etf', f: {theme: 'bonds'}, sort: ['year', -1]}
  };
  const read = () => { const f = {}; for (const e of form.elements) { if (!e.name || e.value === '') continue; if (e.type === 'number') { const n = Number(e.value); if (finite(n)) f[e.name] = n; } else f[e.name] = e.value; } return f; };
  function write(f) { for (const e of form.elements) if (e.name) e.value = f[e.name] ?? ''; }
  function setKind(k) {
    kind = k;
    for (const b of document.querySelectorAll('[data-kind]')) b.setAttribute('aria-pressed', String(b.dataset.kind === k));
    for (const n of form.querySelectorAll('[data-for]')) { n.hidden = n.dataset.for !== k; if (n.hidden) n.querySelectorAll('input,select').forEach(i => { i.value = ''; }); }
    $('#screen-facts').hidden = k !== 'stock' || !facts;
    $('#screen-nofacts').hidden = k !== 'stock' || !!facts || !scan;
    const labels = Object.fromEntries((scan?.themes || []).map(t => [t.id, t.label])), extra = {gold: 'Gold', oil: 'Oil', bonds: 'Bonds', dividend: 'Dividend', leveraged: 'Leveraged and inverse', international: 'International', covered: 'Covered call'};
    form.elements.theme.replaceChildren(el('option', {value: ''}, 'Any theme'), ...((k === 'stock' ? (scan?.themes || []).map(t => t.id) : scan?.etfThemes || []).map(id => el('option', {value: id}, labels[id] || extra[id] || id))));
  }
  const company = r => el('span', null, el('a', {href: '/tools/research-score?symbol=' + encodeURIComponent(r.symbol)}, r.symbol), el('small', null, r.name));
  function columns() {
    const c = (id, label, cell, tone) => ({id, label, num: true, cell, tone});
    const base = [{id: 'symbol', label: kind === 'stock' ? 'Company' : 'Fund', cell: kind === 'stock' ? company : r => el('span', null, el('a', {href: '/tools/symbol-news?symbol=' + encodeURIComponent(r.symbol)}, r.symbol), el('small', null, r.name))},
      c('price', 'Price', r => D.price(r.price)), c('change', 'Day', r => D.pct(r.change), r => D.tone(r.change))];
    if (kind === 'etf') return [...base, c('year', '1 year', r => D.pct(r.year), r => D.tone(r.year))];
    const more = facts ? [c('growth', 'Revenue growth', r => D.pct(r.growth, 1)), c('margin', 'Net margin', r => D.pct(r.margin, 1)), c('pe', 'P/E', r => D.num(r.pe, 1)), c('debtEquity', 'Debt / equity', r => D.num(r.debtEquity, 2)), c('yield', 'Dividend yield', r => D.pct(r.yield, 1).replace('+', ''))] : [c('volume', 'Volume', r => D.compact(r.volume))];
    return [...base, c('cap', 'Market value', r => finite(r.cap) ? '$' + D.compact(r.cap) : '—'), ...more, {id: 'sector', label: 'Sector', cell: r => r.sector}];
  }
  function stamp(iso,stale,hours) {
    const age = Date.now() - Date.parse(iso);
    if (!finite(age) || age < -300000) return 'time unavailable';
    return D.stamp(iso) + (stale || age > hours*3600000 ? ' (older snapshot)' : '');
  }
  function draw(focus) {
    const cols = columns(), rows = hits.slice(0, shown), t = D.table('Screener results', cols, rows);
    t.querySelectorAll('thead th').forEach((th, i) => {
      const c = cols[i], on = c.id === key; th.setAttribute('aria-sort', on ? (dir < 0 ? 'descending' : 'ascending') : 'none');
      th.replaceChildren(el('button', {type: 'button', 'data-sort': c.id, onclick: () => { if (key === c.id) dir = -dir; else { key = c.id; dir = c.num ? -1 : 1; } hits = C.sort(hits, key, dir); draw(c.id); }}, c.label + (on ? (dir < 0 ? ' ↓' : ' ↑') : '')));
    });
    t.classList.add('dk-wide');
    const more = hits.length > shown ? el('div', {class: 'actions'}, el('button', {type: 'button', class: 'secondary', onclick: () => { shown += PAGE; draw(); }}, `Show ${Math.min(PAGE, hits.length - shown)} more`)) : null;
    out.replaceChildren(...(hits.length ? [t, more].filter(Boolean) : [D.empty('No matches', 'Loosen a filter. A company with a missing figure is left out of any filter that needs it.')]));
    const stock = kind === 'stock', series = stock ? scan.stocks : scan.etfs;
    const matched = hits.length === 1 ? (stock ? 'company matches' : 'fund matches') : (stock ? 'companies match' : 'funds match');
    const source = (stock ? scan.sources?.stocks : scan.sources?.etfs) || 'Nasdaq';
    status.textContent = `${hits.length.toLocaleString('en-US')} ${matched}. Delayed prices, ${stock ? 'retrieved' : 'as of'} ${stamp(series.asOf, scan.stale || series.stale, stock ? 1.5 : 36)}. Source: ${source}.`;
    if (focus) out.querySelector(`[data-sort="${focus}"]`)?.focus();
  }
  function run() {
    if (!scan) return;
    if (!(kind === 'stock' ? scan.stocks : scan.etfs)?.rows?.length) {
      hits = []; status.textContent = '';
      out.replaceChildren(D.failed(kind === 'stock' ? 'The stock snapshot' : 'The ETF snapshot', load));
      return;
    }
    shown = PAGE; hits = C.sort(C.filter(kind === 'stock' ? C.stocks(scan, facts) : C.etfs(scan), read()), key, dir); draw();
  }
  function listSaved() {
    const list = D.store.get(KEY, []);
    saved.replaceChildren(...(Array.isArray(list) ? list : []).map((s, i) => el('span', {class: 'chip'}, el('button', {type: 'button', style: 'font-size:11px;color:inherit', onclick: () => apply(s)}, s.name), el('button', {type: 'button', 'aria-label': 'Delete saved screen ' + s.name, onclick: () => { list.splice(i, 1); D.store.set(KEY, list); listSaved(); }}, '×'))));
  }
  function apply(s) { setKind(s.kind === 'etf' ? 'etf' : 'stock'); write(s.f || {}); [key, dir] = s.sort || ['cap', -1]; run(); }
  form.addEventListener('submit', e => { e.preventDefault(); run(); });
  form.addEventListener('reset', () => setTimeout(run));
  for (const b of document.querySelectorAll('[data-kind]')) b.addEventListener('click', () => { setKind(b.dataset.kind); key = b.dataset.kind === 'etf' ? 'year' : 'cap'; dir = -1; run(); });
  for (const name of Object.keys(PRESETS)) $('#screen-presets').append(el('button', {type: 'button', class: 'secondary', onclick: () => scan && apply(PRESETS[name])}, name));
  $('#screen-save').addEventListener('click', () => {
    const input = $('#screen-name'), name = input.value.trim().slice(0, 40); if (!name) { input.focus(); $('#screen-save-status').textContent = 'Give this screen a name first.'; return; }
    const old = D.store.get(KEY, []), list = (Array.isArray(old) ? old : []).filter(s => s.name !== name); list.push({name, kind, f: read(), sort: [key, dir]});
    $('#screen-save-status').textContent = D.store.set(KEY, list.slice(-20)) ? `Saved “${name}” in this browser.` : 'This browser blocked saving.'; input.value = ''; listSaved();
  });
  async function load() {
    const initial = !scan;
    out.replaceChildren(D.loading('Loading the market snapshot…'));
    try {
      const [s, f] = await Promise.all([D.snapshot('terminal-data', 'scanner.json'), D.snapshot('fundamentals-data', 'fundamentals.json').catch(() => null)]);
      if (!Array.isArray(s.stocks?.rows) && !Array.isArray(s.etfs?.rows)) throw new Error('Invalid snapshot');
      scan = s; facts = f?.companies && Object.keys(f.companies).length ? f : null;
      const prior = read();
      while (form.elements.sector.options.length > 1) form.elements.sector.remove(1);
      form.elements.sector.append(...[...new Set((s.stocks?.rows || []).map(r => r[6]).filter(Boolean))].sort().map(x => el('option', {value: x}, x)));
      if (facts) $('#screen-facts-note').textContent = `Annual figures for ${facts.year} from SEC filings, retrieved ${stamp(facts.generatedAt,facts.stale,72)}.`;
      setKind(kind);
      if (!initial) { write(prior); run(); return; }
      // Only select values that are present in the provider's current snapshot.
      const query = new URLSearchParams(location.search);
      for (const field of ['theme', 'cap']) {
        const value = query.get(field), select = form.elements[field];
        if (value && Array.from(select.options).some(option => option.value === value)) select.value = value;
      }
      run();
    } catch (_) { status.textContent = ''; out.replaceChildren(D.failed('The market snapshot', load)); }
  }
  form.elements.cap.append(...C.CAPS.map(c => el('option', {value: c[0]}, c[1])));
  listSaved(); load();
})();
