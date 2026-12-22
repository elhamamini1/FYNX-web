(function () {
  'use strict';
  const D = window.FynxDesk, W = window.FynxWorldDesk, G = window.FynxGeo, {el, $, finite} = D, map = $('#world-map'), select = $('#world-indicator'), chooser = $('#world-country'), panel = $('#world-panel'), rank = $('#world-table'), NS = 'http://www.w3.org/2000/svg';
  if (!map) return;
  let data = null, meta = null, feats = [], key = 'growth', chosen = 'US', policyFailed = false;
  const fill = b => b === null ? 'var(--fynx-bg)' : `color-mix(in srgb, var(--desk-positive) ${[8, 28, 50, 74, 100][b]}%, var(--desk-soft))`;
  const val = (c, k) => { const d = c?.data?.[k]; return finite(d?.value) ? `${D.num(d.value, k === 'rate' ? 2 : 1)}${W.INDICATORS[k].unit === '%' ? '%' : '% of GDP'}` : 'No data'; };
  const when = d => /^\d{4}-\d\d$/.test(String(d?.year)) ? new Date(d.year + '-15T00:00:00Z').toLocaleDateString(undefined, {month: 'short', year: 'numeric', timeZone: 'UTC'}) : d?.year ? String(d.year) : '';
  function drawMap() {
    const ind = W.INDICATORS[key], svg = document.createElementNS(NS, 'svg'), path = G.geoPath(G.geoNaturalEarth1().fitSize([960, 470], {type: 'Sphere'}));
    svg.setAttribute('viewBox', '0 0 960 425'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', `World map of ${ind.label.toLowerCase()}. The same figures are in the table below, and the country list opens any country.`);
    for (const f of feats) {
      const iso = f.properties.iso2, c = data[iso], p = document.createElementNS(NS, 'path'), t = document.createElementNS(NS, 'title');
      p.setAttribute('d', path(f) || ''); p.setAttribute('class', 'c'); p.style.fill = fill(W.bin(key, c?.data?.[key]?.value)); t.textContent = `${c?.name || f.properties.name}: ${val(c, key)}`; p.append(t);
      if (iso === chosen) p.setAttribute('data-on', ''); if (c) p.addEventListener('click', () => choose(iso)); svg.append(p);
    }
    const on = svg.querySelector('[data-on]'); if (on) svg.append(on);
    map.replaceChildren(svg, el('div', {class: 'dk-legend'}, W.legend(key).map((l, i) => el('span', null, el('i', {style: 'background:' + fill(i)}), l)), el('span', null, el('i', {style: 'background:' + fill(null)}), 'No data')));
    $('#world-why').replaceChildren(el('h3', null, `${ind.label}: why it matters for markets`), el('p', null, ind.what), el('p', null, ind.why));
  }
  function drawTable() {
    const rows = Object.values(data).filter(c => finite(c.data[key]?.value)).sort((a, b) => b.data[key].value - a.data[key].value), all = rank.dataset.all === '1';
    rank.replaceChildren(el('div', {class: 'table-caption'}, el('h3', null, `${W.INDICATORS[key].label}, highest first`), el('span', {class: 'small muted'}, `${rows.length} economies`)),
      D.table(W.INDICATORS[key].label + ' by country', [{label: 'Country', cell: c => el('button', {type: 'button', onclick: () => { choose(c.iso); panel.scrollIntoView({block: 'start'}); }}, c.name)}, {label: W.INDICATORS[key].label, num: true, cell: c => val(c, key)}, {label: 'Period', cell: c => when(c.data[key])}], all ? rows : rows.slice(0, 15)),
      rows.length > 15 ? el('div', {class: 'actions'}, el('button', {type: 'button', class: 'secondary', onclick: () => { rank.dataset.all = all ? '' : '1'; drawTable(); }}, all ? 'Show fewer' : `Show all ${rows.length}`)) : '');
  }
  function drawPanel() {
    const c = data[chosen]; if (!c) return;
    const news = c.news.filter(n => D.safeURL(n.url)).slice(0, 5);
    panel.replaceChildren(el('div', {class: 'table-caption'}, el('h3', null, c.name)), el('p', {class: 'muted small'}, [c.region, c.capital && 'Capital: ' + c.capital, c.currency && 'Currency: ' + c.currency, c.bank && 'Central bank: ' + c.bank].filter(Boolean).join(' · ')),
      D.metrics(Object.keys(W.INDICATORS).map(k => [W.INDICATORS[k].label, val(c, k), when(c.data[k])])),
      el('div', {class: 'table-caption'}, el('h3', null, 'Latest headlines')), news.length ? el('ul', {class: 'dk-news'}, news.map(n => el('li', null, D.link(n.title, n.url, true), el('small', null, `${n.source || 'Publisher not given'} · ${D.stamp(n.publishedAt)}`)))) : el('p', {class: 'muted small'}, 'No recent headlines were collected for this country.'));
  }
  function choose(iso) { chosen = iso; chooser.value = iso; drawMap(); drawPanel(); }
  async function load() {
    map.replaceChildren(D.loading('Loading country data…'));
    try {
      const [world, policy, topo] = await Promise.all([D.snapshot('world-data', 'countries.json'), D.snapshot('terminal-data', 'policy.json').catch(() => { policyFailed = true; return null; }), D.getJSON('/assets/data/world/countries-110m.json')]);
      data = W.merge(world, policy); meta = world; feats = G.feature(topo, topo.objects.countries).features.filter(f => f.properties.name !== 'Antarctica'); if (!Object.keys(data).length) throw new Error('No countries');
      chooser.replaceChildren(...Object.values(data).sort((a, b) => a.name.localeCompare(b.name)).map(c => el('option', {value: c.iso}, c.name)));
      $('#world-source').textContent = `Sources: World Bank Open Data, most recent year per country, retrieved ${D.stamp(world.indicatorsAt)}. ${policyFailed ? 'Central bank rates are unavailable right now.' : `Central bank rates: ${policy.source}, retrieved ${D.stamp(policy.generatedAt)}.`} Years differ between countries, so compare with care.`;
      choose(chosen); drawTable();
    } catch (_) { map.replaceChildren(D.failed('The country data', load)); }
  }
  for (const [k, i] of Object.entries(W.INDICATORS)) select.append(el('option', {value: k}, i.label));
  select.addEventListener('change', () => { key = select.value; if (data) { drawMap(); drawTable(); } }); chooser.addEventListener('change', () => data && choose(chooser.value));
  load();
})();
