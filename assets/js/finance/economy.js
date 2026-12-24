/* Public finance and financial system pages: official data, loaded when the page opens, with its source and date beside it.
 * Countries: World Bank Open Data (CC BY 4.0). United States: a published copy of FRED series (scripts/refresh-finance-data.cjs). */
(function () {
  'use strict';
  const U = window.FynxMoneyUI, W = window.FynxWorkspace, F = window.FynxFinance, {M, D, el, pct, day, monthName, plural, button, heading, note, go, figures, table, replace, bars, say, field, chart, thin} = U, {num} = W;
  const config = (() => { try { return JSON.parse(document.getElementById('fx-config').textContent); } catch (_) { return {}; } })(), rate = (l, v, o) => field(l, v, {max: 100, ...o}), signed = (l, v, o) => field(l, v, {min: -100, max: 1000, ...o}), pages = {};
  const WB = 'https://api.worldbank.org/v2/', wb = (path, wait) => D.getJSON(WB + path, wait || 30000).then(d => { if (!Array.isArray(d) || !Array.isArray(d[1])) throw Error('No data'); return d[1]; });
  const value = (v, unit) => !D.finite(v) ? '—' : /^%/.test(unit) ? num(v, Math.abs(v) < 10 ? 2 : 1) + '%' : num(v, Math.abs(v) < 100 ? 2 : 0), unitName = u => u.replace(/^% ?/, '');
  let places; const countries = () => places ||= wb('country?format=json&per_page=400').then(rows => rows.filter(c => c.region?.id && c.region.id !== 'NA').map(c => [c.id, c.name]).sort((a, b) => a[1].localeCompare(b[1])));
  const select = (label, options, now, onchange) => { const id = 'fx-' + label.toLowerCase().replace(/\W+/g, '-'), s = el('select', {id, onchange: () => onchange(s.value)}, options.map(([v, t]) => el('option', {value: v}, t))); s.value = now; return el('div', {class: 'mn-field'}, el('label', {for: id}, label), s); };
  const source = code => D.link('World Bank ' + code, 'https://data.worldbank.org/indicator/' + code, true);

  /* Up to three countries over time, their latest figures side by side, and a ranking of every country for one figure. */
  function explorer(root, set, title) {
    const defs = set.series, codes = Object.keys(defs), parts = set.parts || [], all = [...codes, ...parts.flatMap(p => Object.keys(p[1]))], box = el('section', {class: 'mn-block'}, heading(title)), pickers = el('div', {class: 'mn-fields mn-pickers'}), out = el('div'), saved = D.store.get('fynx_country_view', {});
    const q = new URLSearchParams(location.search), valid = c => /^[A-Z]{3}$/.test(c || '') ? c : null, state = {a: valid(q.get('country')) || valid(saved.a) || 'USA', b: valid(q.get('with')) || valid(saved.b) || 'DEU', c: valid(saved.c) || '', code: codes.includes(q.get('figure')) ? q.get('figure') : set.pick, from: '2000'}; let run = 0, data = null, names = new Map();
    box.append(pickers, out); root.append(box);
    const chosen = () => [...new Set([state.a, state.b, state.c].filter(Boolean))];
    async function load() {
      const id = ++run; replace(out, el('p', {class: 'loading', role: 'status'}, 'Loading World Bank figures…')); D.store.set('fynx_country_view', {a: state.a, b: state.b, c: state.c});
      try {
        if (!names.size) { names = new Map(await countries()); if (!names.has(state.a)) state.a = 'USA'; for (const k of ['b', 'c']) if (state[k] && !names.has(state[k])) state[k] = ''; drawPickers(); }
        const year = new Date().getFullYear(), rows = await wb(`country/${chosen().join(';')}/indicator/${all.join(';')}?format=json&source=2&date=1980:${year}&per_page=20000`); if (id !== run) return;
        data = new Map(); for (const r of rows) if (D.finite(r.value) && /^\d{4}$/.test(r.date)) { const k = r.indicator.id + r.countryiso3code; if (!data.has(k)) data.set(k, []); data.get(k).push([+r.date, r.value]); } for (const s of data.values()) s.sort((x, y) => x[0] - y[0]); draw();
      } catch (_) { if (id === run) replace(out, D.failed('World Bank data', load)); }
    }
    function drawPickers() { const list = [...names], none = [['', 'None']]; replace(pickers, select('Country', list, state.a, v => { state.a = v; load(); }), select('Compare with', none.concat(list), state.b, v => { state.b = v; load(); }), select('And with', none.concat(list), state.c, v => { state.c = v; load(); }), select('Figure on the chart', codes.map(c => [c, defs[c][0]]), state.code, v => { state.code = v; draw(); }), select('From', ['1980', '1990', '2000', '2010', '2015'].map(y => [y, y]), state.from, v => { state.from = v; draw(); })); }
    const series = (code, c) => data.get(code + c) || [];
    function draw() {
      if (!data) return; const cs = chosen(), [name, unit, what] = defs[state.code], sets = cs.map(c => series(state.code, c).filter(p => p[0] >= +state.from)), years = sets.flat().map(p => p[0]), lo = Math.min(...years), hi = Math.max(...years), span = years.length ? Array.from({length: hi - lo + 1}, (_, i) => lo + i) : [], per = unitName(unit) || unit;
      const latest = codes.map(c => [el('span', null, defs[c][0], el('small', null, unitName(defs[c][1]))), ...cs.map(k => { const p = series(c, k).at(-1); return p ? el('span', null, value(p[1], defs[c][1]), el('small', null, String(p[0]))) : 'Not reported'; })]);
      const first = series(state.code, state.a).at(-1), before = first && series(state.code, state.a).find(p => p[0] === first[0] - 10);
      replace(out, first ? figures([[`${name}, ${names.get(state.a)}`, value(first[1], unit), `${per ? per + ', ' : ''}${first[0]}`], ...(before ? [['Ten years earlier', value(before[1], unit), String(before[0])]] : [])]) : note(`${names.get(state.a)} does not report this figure.`), note(what),
        span.length > 1 ? chart({labels: span.map(String), label: 'Year', series: cs.map((c, i) => ({name: names.get(c), values: span.map(y => sets[i].find(p => p[0] === y)?.[1] ?? null)})).filter(s => s.values.some(D.finite)), format: x => value(x, unit), axis: x => num(x, Math.abs(x) < 10 && x % 1 ? 1 : 0) + (/^%/.test(unit) ? '%' : ''), summary: `${name} by year`}) : note('There are too few yearly figures for a chart.'),
        el('p', {class: 'mn-note'}, 'Source: ', source(state.code), '. A gap means no figure was reported.'), el('h3', null, 'Latest figures'), table('Latest figures', [['Figure'], ...cs.map(c => [names.get(c), true])], latest, cs.length > 2), ...parts.map(([label, items]) => breakdown(label, items)),
        el('div', {class: 'actions'}, W.csvButton('countries', () => [['Figure', 'Unit', 'Country', 'Year', 'Value', 'Source'], ...codes.flatMap(c => cs.flatMap(k => series(c, k).map(p => [defs[c][0], defs[c][1], names.get(k), p[0], p[1], `World Bank ${c}`])))]), button('Rank every country', rank)), rankHost);
      replace(rankHost);
    }
    function breakdown(label, items) { const rows = Object.entries(items).map(([c, n]) => [n, series(c, state.a).at(-1)]).filter(r => r[1]), year = Math.max(...rows.map(r => r[1][0])), now = rows.filter(r => r[1][0] === year), sum = F.sum(now, r => r[1][1]); return now.length < 2 ? el('section', null, el('h3', null, label), note(`${names.get(state.a)} does not report this breakdown.`)) : el('section', null, el('h3', null, `${label}, ${names.get(state.a)}, ${year}`), el('ul', {class: 'mn-bars'}, now.sort((a, b) => b[1][1] - a[1][1]).map(([n, p]) => el('li', null, el('span', null, n), el('span', {class: 'mn-num'}, pct(p[1], 1)), el('i', {'aria-hidden': 'true', style: `width:${Math.max(.5, Math.min(100, p[1]))}%`})))), Math.abs(sum - 100) > 3 ? note(`These add up to ${pct(sum, 0)} because some parts are not reported or overlap.`) : null); }
    const rankHost = el('div');
    async function rank() {
      const code = state.code, [name, unit] = defs[code]; replace(rankHost, el('p', {class: 'loading', role: 'status'}, 'Loading every country…'));
      try { const rows = (await wb(`country/all/indicator/${code}?format=json&source=2&mrnev=1&per_page=400`)).filter(r => names.has(r.countryiso3code) && D.finite(r.value)), newest = Math.max(...rows.map(r => +r.date)), fresh = rows.filter(r => +r.date >= newest - 5).sort((a, b) => b.value - a.value); if (code !== state.code) return; let shown = 20; const host = el('div'), show = () => replace(host, table(`${name} by country`, [['Country'], ['Year', true], [name, true]], fresh.slice(0, shown).map((r, i) => [`${i + 1}. ${names.get(r.countryiso3code)}`, r.date, value(r.value, unit)])), fresh.length > shown ? button(`Show all ${fresh.length}`, () => { shown = 400; show(); }) : null); show();
        const at = fresh.findIndex(r => r.countryiso3code === state.a), mid = F.median(fresh.map(r => r.value)); replace(rankHost, el('h3', null, `${name}: every country`), el('p', null, `The middle country is at ${value(mid, unit)}. `, at >= 0 ? `${names.get(state.a)} is number ${at + 1} of ${fresh.length}, highest first.` : ''), host, note(`Latest figure for each country, ${newest - 5} to ${newest}. Years differ, so compare with care.`)); }
      catch (_) { replace(rankHost, D.failed('The ranking', rank)); }
    }
    load();
  }

  /* United States series. One file, read once. */
  let us; const usData = () => us ||= D.getJSON(['https://raw.githubusercontent.com/elhamamini1/FYNX-web/finance-data/us.json', 'https://cdn.jsdelivr.net/gh/elhamamini1/FYNX-web@finance-data/us.json'], 20000).catch(e => { us = null; throw e; });
  const size = (v, unit) => /^USD (millions|billions)/.test(unit) ? (v < 0 ? '−' : '') + '$' + new Intl.NumberFormat('en-US', {notation: 'compact', maximumFractionDigits: 2}).format(Math.abs(v) * (/millions/.test(unit) ? 1e6 : 1e9)).replace('T', ' trillion').replace('B', ' billion').replace('M', ' million') : unit === '%' ? num(v, 2) + '%' : unit === 'index' ? num(v, 1) : '$' + num(v, v < 1 ? 3 : 2);
  const tick = unit => v => /^USD (millions|billions)/.test(unit) ? (v < 0 ? '−' : '') + '$' + new Intl.NumberFormat('en-US', {notation: 'compact', maximumFractionDigits: 1}).format(Math.abs(v) * (/millions/.test(unit) ? 1e6 : 1e9)) : unit === '%' ? num(v, v % 1 ? 1 : 0) + '%' : num(v, Math.abs(v) < 10 && v % 1 ? 1 : 0);
  const when = (d, every) => every === 'Quarterly' ? `Q${Math.ceil(+d.slice(5, 7) / 3)} ${d.slice(0, 4)}` : every === 'Yearly' ? d.slice(0, 4) : every === 'Monthly' ? monthName(d) : day(d);
  const back = (points, years) => { const cut = M.addMonths(points.at(-1)[0], -12 * years); return points.findLast(p => p[0] <= cut); };
  /* Series that share a unit can be drawn together. */
  function usBlock(root, {title, text, groups, extra}) {
    const box = el('section', {class: 'mn-block'}, heading(title), text ? note(text) : null), out = el('div'); box.append(out); root.append(box); let pick = 0, years = '10';
    async function load() {
      replace(out, el('p', {class: 'loading', role: 'status'}, 'Loading official figures…')); let d; try { d = await usData(); } catch (_) { return replace(out, D.failed('US data', load)); }
      const has = groups.map(([n, ids]) => [n, ids.filter(id => d.series[id])]).filter(g => g[1].length), draw = () => {
        const [name, ids] = has[pick], list = ids.map(id => d.series[id]), unit = list[0].unit, end = list.map(s => s.points.at(-1)[0]).sort()[0], cut = years === 'all' ? '0000' : M.addMonths(end, -12 * +years), dates = [...new Set(list.flatMap(s => s.points.map(p => p[0])))].filter(x => x >= cut).sort(), few = thin(dates, 160).map(x => x[1]), at = s => { const m = new Map(s.points); return few.map(x => { if (m.has(x)) return m.get(x); if (list.length === 1) return null; const p = s.points.findLast(q => q[0] <= x); return p && M.daysBetween(p[0], x) < 100 ? p[1] : null; }); };
        replace(out, table('Latest figures', [['Figure'], ['Latest', true], ['A year earlier', true]], has.flatMap(g => g[1]).map(id => { const s = d.series[id], p = s.points.at(-1), o = back(s.points, 1); return [el('span', null, s.name, el('small', null, `${when(p[0], s.every)}${s.stale ? ', not updated recently' : ''}`)), size(p[1], s.unit), o ? size(o[1], s.unit) : '—']; })),
          el('div', {class: 'mn-fields'}, select('Chart', has.map((g, i) => [String(i), g[0]]), String(pick), v => { pick = +v; draw(); }), select('Period', [['1', '1 year'], ['5', '5 years'], ['10', '10 years'], ['20', '20 years'], ['all', 'All']], years, v => { years = v; draw(); })),
          chart({labels: few.map(x => when(x, list[0].every)), series: list.map(s => ({name: s.name, values: at(s)})), format: x => size(x, unit), axis: tick(unit), zero: unit !== 'index' && !/barrel|gallon|BTU/.test(unit), summary: `${name} over time`}),
          el('p', {class: 'mn-note'}, 'Source: ', ...list.flatMap((s, i) => [i ? ', ' : '', D.link(`${s.publisher}, through FRED`, s.url, true)]), `. ${[...new Set(list.map(s => s.every))].join(' and ')} figures, collected ${day(d.generatedAt.slice(0, 10))}. ${unit === 'index' ? 'An index shows change, not a price: 100 is the base year.' : 'Figures can be revised.'}`),
          extra ? extra(d) : null, el('div', {class: 'actions'}, W.csvButton('us-data', () => [['Series', 'Date', 'Value', 'Unit', 'Source'], ...has.flatMap(g => g[1]).flatMap(id => d.series[id].points.map(p => [d.series[id].name, p[0], p[1], d.series[id].unit, d.series[id].url]))])));
      }; draw();
    }
    load();
  }

  pages['public-finance'] = root => explorer(root, config.set, 'Compare governments');
  pages['government-budget'] = root => explorer(root, config.set, 'Revenue, spending and balance');
  pages['government-debt'] = (root, add) => {
    explorer(root, config.set, 'Debt by country');
    add({key: 'path', title: 'Where is the debt heading?', intro: 'Debt grows with interest and deficits, and shrinks against a growing economy.', fields: {debt: field('Debt now, % of GDP', '100', {max: 1000}), interest: signed('Average interest rate, %', '3.5', {max: 100}), growth: signed('Growth of the economy with inflation, %', '4', {min: -50, max: 200}), balance: signed('Balance before interest, % of GDP', '-2.5', {min: -100, max: 100}), years: field('Years', '20', {min: 1, max: 60, whole: true})}, compute: v => F.debtPath(v), view: (r, v) => { const end = r.path.at(-1); return [figures([[`Debt in ${plural(v.years, 'year')}`, pct(end, 0), `of GDP, from ${pct(v.debt, 0)}`], ['Balance that keeps debt level', `${r.steady > 0 ? '+' : ''}${pct(r.steady, 2)}`, 'of GDP, before interest']]), el('p', null, v.interest > v.growth ? 'Interest is higher than growth, so debt rises unless the government runs a surplus before interest.' : 'Growth is higher than interest, so the government can run a small deficit before interest without raising the debt share.'), chart({labels: r.path.map((_, i) => i ? `Year ${i}` : 'Now'), label: 'Year', series: [{name: 'Debt, % of GDP', values: r.path}], format: x => pct(x, 1), axis: x => num(x, 0) + '%', summary: 'Debt as a share of the economy by year'}), note('Hypothetical. Rates, growth and budgets change every year, and lenders react.')]; }, summary: (r, v) => [['At the end', pct(r.path.at(-1), 0)], ['Balance needed', pct(r.steady, 2)]], csv: r => [['Year', 'Debt % of GDP'], ...r.path.map((x, i) => [i, M.cents(x)])]});
    root.append(el('p', null, go('See US government finances', '/public-finance/us-government'), ' · ', go('World map of debt', '/world')));
  };
  pages['us-government'] = root => {
    usBlock(root, {title: 'Debt, deficit and interest', groups: [['Federal debt', ['GFDEBTN']], ['Debt as a share of GDP', ['GFDEGDQ188S']], ['Receipts and outlays by month', ['MTSR133FMS', 'MTSO133FMS']], ['Surplus or deficit by month', ['MTSDS133FMS']], ['Surplus or deficit by year, share of GDP', ['FYFSGDA188S']], ['Interest payments', ['A091RC1Q027SBEA']]], extra: d => { const m = d.series.MTSDS133FMS; if (!m || m.points.length < 24) return null; const t = (a, b) => F.sum(m.points.slice(a, b), p => p[1]), now = t(-12), was = t(-24, -12); return el('p', null, `Over the last 12 months the ${now < 0 ? 'deficit' : 'surplus'} was ${size(Math.abs(now), m.unit)}, against ${size(Math.abs(was), m.unit)} in the 12 months before.`); }});
    root.append(el('p', null, go('Treasury yields', '/markets/economic-data'), ' · ', go('Compare with other countries', '/public-finance/government-debt')));
  };
  pages['banking-indicators'] = root => { usBlock(root, {title: 'US banks', groups: [['Deposits and loans', ['DPSACBW027SBOG', 'TOTLL']], ['Total assets', ['TLAACBW027SBOG']], ['Late payments', ['DRALACBS', 'DRCCLACBS']], ['Credit card balances written off', ['CORCCACBS']], ['Credit card interest rate', ['TERMCBCCALLNS']]]}); explorer(root, config.set, 'Banking systems by country'); root.append(el('p', null, go('Who supervises banks?', '/financial-system'))); };
  pages['money-and-rates'] = root => {
    usBlock(root, {title: 'US money market rates', text: 'What banks, companies and the government pay to borrow for a short time.', groups: [['Fed funds, bills and commercial paper', ['FEDFUNDS', 'DTB3', 'DCPF3M']], ['Prime rate and interest on reserves', ['DPRIME', 'IORB']]], extra: d => { const a = d.series.DCPF3M?.points.at(-1), b = d.series.DTB3?.points.at(-1); return a && b && Math.abs(M.daysBetween(a[0], b[0])) < 10 ? el('p', null, `Financial companies pay ${num((a[1] - b[1]) * 100, 0)} basis points more than the government for three months. That gap widens when lenders worry about banks.`) : null; }});
    usBlock(root, {title: 'The Federal Reserve’s balance sheet', text: 'It grows when the Fed buys bonds (quantitative easing) and shrinks when it lets them run off (quantitative tightening).', groups: [['Total assets', ['WALCL']], ['Overnight reverse repo', ['RRPONTSYD']], ['Monetary base', ['BOGMBASE']]], extra: d => { const p = d.series.WALCL?.points; if (!p) return null; const o = back(p, 1); return o ? el('p', null, `Over the last year total assets ${p.at(-1)[1] < o[1] ? 'fell' : 'rose'} by ${size(Math.abs(p.at(-1)[1] - o[1]), 'USD millions')}.`) : null; }});
    usBlock(root, {title: 'Money supply', groups: [['M1 and M2', ['M1SL', 'M2SL']]], extra: d => { const p = d.series.M2SL?.points, o = p && back(p, 1); return o ? el('p', null, `M2 changed ${pct((p.at(-1)[1] / o[1] - 1) * 100, 1)} over the last year. The Fed changed the definition of M1 in May 2020, which explains the jump that month.`) : null; }});
    root.append(el('p', null, go('SOFR, fed funds and Treasury yields by day', '/markets/economic-data'), ' · ', go('Policy rates by country', '/tools/interest-rates'), ' · ', go('Next central bank decisions', '/macro-desk')));
  };
  pages['capital-flows'] = root => { explorer(root, config.set, 'Trade, investment and reserves'); root.append(el('p', null, go('Research currency pairs', '/macro-desk'), ' · ', go('Compare current accounts on a map', '/world'))); };
  pages['commodity-prices'] = root => {
    usBlock(root, {title: 'Energy', groups: [['Crude oil', ['DCOILWTICO', 'DCOILBRENTEU']], ['Natural gas', ['DHHNGSP']], ['Gasoline and diesel at the pump', ['GASREGW', 'GASDESW']], ['Jet fuel and propane', ['DJFUELUSGULF', 'DPROPANEMBTX']], ['Electricity for homes', ['APU000072610']]]});
    usBlock(root, {title: 'Metals, farm goods and materials', text: 'US producer price indexes. They show how prices moved, not what one ton costs.', groups: [['Corn and grains', ['WPU012202', 'WPU0121']], ['Cattle', ['WPU0131']], ['Iron and steel, and other metals', ['WPU101', 'WPU102']], ['Coal', ['WPU051']], ['Lumber', ['WPU081']]]});
    root.append(el('p', null, go('Gold', '/edge-radar/xauusd/'), ' · ', go('Silver', '/edge-radar/xagusd/'), ' · ', go('Compare commodity funds and futures', '/markets/compare'), ' · ', go('Futures positioning', '/markets/cot')));
  };
  /* The list is already in the page; this adds search and filters. */
  pages.institutions = root => {
    const list = document.getElementById('fx-directory'); if (!list) return; const items = [...list.children], count = el('p', {class: 'mn-note', role: 'status'}), uniq = k => [...new Set(items.map(i => i.dataset[k]))].sort(), search = el('input', {type: 'search', id: 'fx-search', autocomplete: 'off', placeholder: 'Name or what it does', oninput: () => draw()}); let place = '', kind = '';
    const draw = () => { const q = search.value.trim().toLowerCase(); let n = 0; for (const i of items) { const on = (!place || i.dataset.place === place) && (!kind || i.dataset.kind === kind) && (!q || i.textContent.toLowerCase().includes(q)); i.hidden = !on; n += on; } count.textContent = n ? plural(n, 'institution') : 'Nothing matches. Try another word.'; };
    root.append(el('section', {class: 'mn-block'}, heading('Find an institution'), el('div', {class: 'mn-fields'}, el('div', {class: 'mn-field'}, el('label', {for: 'fx-search'}, 'Search'), search), select('Place', [['', 'Everywhere'], ...uniq('place').map(x => [x, x])], '', v => { place = v; draw(); }), select('Kind', [['', 'All kinds'], ...uniq('kind').map(x => [x, x])], '', v => { kind = v; draw(); })), count)); list.hidden = false; root.append(list); draw();
  };
  W.start(pages);
})();
