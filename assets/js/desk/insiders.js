(function () {
  'use strict';
  const D = window.FynxDesk, {el, $, finite} = D, form = $('#insider-form'), out = $('#insider-output'), status = $('#insider-status');
  if (!form) return;
  let dir = null, run = 0, data = null, view = 'market';
  // Open-market trades (codes P and S) are the only ones where the insider chose to buy or sell at the market price.
  const rowsOf = d => d.forms.flatMap(f => f.trades.map(t => ({...t, form: f, who: f.owners.map(o => o.name).filter(Boolean).join('; ') || 'Not named', role: f.owners.map(o => o.role).filter(Boolean).join('; ')}))).sort((a, b) => b.date.localeCompare(a.date));
  function draw() {
    const all = rowsOf(data), open = all.filter(t => t.code === 'P' || t.code === 'S'), rows = view === 'market' ? open : all;
    const sum = code => { const list = open.filter(t => t.code === code); return [list.reduce((a, t) => a + (t.value || 0), 0), list.length, list.some(t => t.value === null)]; };
    const [bought, nb, mb] = sum('P'), [sold, ns, ms] = sum('S'), note = (n, m) => `${n} trade${n === 1 ? '' : 's'}${m ? ', some without a price' : ''}`;
    const seg = el('div', {class: 'segmented', role: 'group', 'aria-label': 'Which trades'}, [['market', `Open-market trades (${open.length})`], ['all', `Everything reported (${all.length})`]].map(([v, l]) => el('button', {type: 'button', 'aria-pressed': String(view === v), 'data-view': v, onclick: () => { view = v; draw(); out.querySelector(`[data-view="${v}"]`).focus(); }}, l)));
    const t = rows.length ? D.table('Insider trades', [
      {label: 'Date', cell: r => D.day(r.date)},
      {label: 'Insider', cell: r => el('span', null, r.who, el('small', null, r.role || 'Role not given'))},
      {label: 'What happened', cell: r => el('span', null, r.meaning, el('small', null, [`Code ${r.code || '—'}`, r.form.planned ? 'pre-arranged 10b5-1 plan' : '', r.indirect ? 'held indirectly' : '', r.form.amended ? 'amended filing' : ''].filter(Boolean).join(' · ')))},
      {label: 'Shares', num: true, cell: r => (r.acquired ? '+' : '−') + D.num(r.shares, 0)},
      {label: 'Price', num: true, cell: r => r.price > 0 ? D.money(r.price) : '—'},
      {label: 'Value', num: true, cell: r => finite(r.value) ? D.money(r.value, 0) : '—'},
      {label: 'Held after', num: true, cell: r => D.num(r.after, 0)},
      {label: 'Filing', cell: r => D.link('Form 4', r.form.url, true)}], rows) : D.empty(view === 'market' ? 'No open-market trades in these filings' : 'No share trades reported', view === 'market' ? 'The recent filings cover grants, option exercises, tax withholding or gifts. Choose “Everything reported” to see them.' : 'The recent Form 4 filings report derivatives or holdings only.');
    t.classList.add('dk-wide');
    const span = data.forms.map(f => f.filed).sort();
    out.replaceChildren(el('div', {class: 'table-caption'}, el('h3', null, data.name)), D.metrics([['Bought on the open market', D.money(bought, 0), note(nb, mb)], ['Sold on the open market', D.money(sold, 0), note(ns, ms)], ['Filings read', String(data.forms.length), span.length ? `${D.day(span[0])} to ${D.day(span.at(-1))}` : '']]), seg, t,
      el('p', {class: 'method-note'}, `Source: ${data.source}, the ${data.forms.length} most recent${data.unread ? ` (${data.unread} could not be read)` : ''}. Retrieved ${D.stamp(data.fetchedAt)}. Insiders must normally file within two business days of a trade.`));
  }
  async function look(symbol) {
    const id = ++run, sym = symbol.trim().toUpperCase(); view = 'market';
    if (!/^[A-Z][A-Z.\-]{0,9}$/.test(sym)) { status.textContent = 'Enter a US ticker, for example AAPL.'; form.elements.symbol.focus(); return; }
    form.elements.symbol.value = sym; status.textContent = ''; out.replaceChildren(D.loading(`Reading ${sym}’s recent Form 4 filings at the SEC. This can take up to 20 seconds.`));
    try {
      dir = dir || (await D.research('?action=directory')).companies;
      const alt = [sym, sym.replace('-', '.'), sym.replace('.', '-')], co = dir.find(c => String(c.symbol || '').toUpperCase().split(/\s*,\s*/).some(x => alt.includes(x)));
      if (id !== run) return;
      if (!co) return out.replaceChildren(D.empty(sym + ' was not found', 'It is not a US-listed company in the SEC directory.'));
      const d = await D.research('?action=insiders&cik=' + co.cik); if (id !== run) return;
      if (!d.forms?.length) return out.replaceChildren(D.empty('No recent Form 4 filings', `${d.name || sym} has none in its recent SEC index. Many foreign companies are exempt.`));
      data = d; draw(); status.textContent = `${d.name}: ${d.forms.length} filing${d.forms.length === 1 ? '' : 's'} read.`;
    } catch (_) { if (id === run) out.replaceChildren(D.failed('The SEC insider data', () => look(sym))); }
  }
  form.addEventListener('submit', e => { e.preventDefault(); look(form.elements.symbol.value); });
  for (const b of document.querySelectorAll('[data-example]')) b.addEventListener('click', () => look(b.dataset.example));
  const q = new URLSearchParams(location.search).get('symbol'); if (q) look(q);
})();
