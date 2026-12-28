/* Search and offer calculations run in the current tab. Only the public snapshot is fetched. */
(() => {
  'use strict';
  const D = window.FynxDesk, C = window.FynxBusinessSchools;
  if (!D || !C || !document.querySelector('#bs-controls')) return;
  const {el, finite} = D, $ = id => document.getElementById('bs-' + id);
  const note = text => el('p', {class: 'md-meta'}, text);
  const button = (text, onclick, props) => el('button', {type: 'button', onclick, ...props}, text);
  const number = v => D.num(v, 0), money = v => D.money(v, 0);
  const value = (n, fmt) => n === 'PS' ? 'Withheld' : fmt(n);
  const name = row => D.link(row.name, 'https://collegescorecard.ed.gov/school/?' + row.id, true);
  const label = row => [row.city, row.state].join(', ') + ' · ' + C.types[row.type];
  const out = $('output'), size = 15, degrees = {masters: 'Master’s', bachelors: 'Bachelor’s'};
  const selected = {masters: new Set(), bachelors: new Set()}, offers = new Map();
  const tabs = [...document.querySelectorAll('[data-bs-degree]')];
  let data, area = 'masters', year = 4, rows, filtered, visible, comparing = false, page = 0;
  const key = row => row.degree + '-' + row.id;
  const cohort = () => `${year} year${year === 1 ? '' : 's'}`;
  const exportLabel = v => v === 'PS' ? 'Withheld' : v;
  function download() {
    const chosen = comparing ? visible : filtered;
    const result = [['U.S. Department of Education College Scorecard', 'CIP 52.02', 'Field release 2026-10-15', 'Institutions 2026-11-02'],
      ['Field includes all degrees at the selected level in Business Administration, Management and Operations. Outcomes may include branch campuses.'],
      ['Earnings', C.cohorts[year], '2022 and 2023 earnings in 2024 USD', 'Working federal aid recipients out of school'],
      ['Debt', '2022–23 and 2023–24', 'Stafford and Grad PLUS borrowers at the awarding school', 'Blank means unavailable'],
      ['UNITID', 'OPEID6', 'Name', 'City', 'State', 'Type', 'Credential', 'Median earnings at ' + cohort(), 'Earnings count', 'Median federal debt', 'Borrowers',
        ...(comparing ? [...C.expenses.map(m => 'User input USD · ' + m), 'Cash cost USD', 'Total incl. forgone pay USD'] : [])]];
    for (const row of chosen) {
      const estimate = C.offer(offers.get(key(row)));
      const amounts = estimate?.values ? [...estimate.values, estimate.cash, estimate.total] : Array(6).fill('');
      result.push([row.id, row.ope, row.name, row.city, row.state, C.types[row.type], degrees[area],
        ...[row.earn, row.count, row.debt, row.borrowers].map(exportLabel), ...(comparing ? amounts : [])]);
    }
    D.download(`fynx-business-${area}-${year}yr${comparing ? '-offers' : ''}.csv`, D.csv(result));
  }
  function toggle(row) {
    const picks = selected[area], removing = picks.has(row.id);
    if (removing) picks.delete(row.id);
    else if (picks.size < 3) picks.add(row.id);
    if (!picks.size) comparing = false;
    draw();
    const target = out.querySelector('[data-choice="' + row.id + '"]') || $('view');
    target.focus({preventScroll: true});
  }
  function measure(title, n, population, group) {
    return el('div', {class: 'bs-measure'}, el('span', null, title), el('strong', null, value(n, money)),
      el('small', null, finite(population) ? number(population) + ' ' + group : 'Count ' + (population === 'PS' ? 'withheld' : 'unavailable')));
  }
  function offerCard(row) {
    const entry = key(row), values = offers.get(entry) || ['', '', '', ''];
    const result = el('div', {class: 'bs-estimate', role: 'status'});
    function update() {
      const cost = C.offer(values);
      if (!cost) result.replaceChildren(note('Enter tuition to estimate costs.'));
      else if (cost.error) result.replaceChildren(el('p', {class: 'md-warn'}, cost.error));
      else result.replaceChildren(...[['Cash after aid', cost.cash], ['Including lost pay', cost.total]].map(([s, n]) =>
        el('div', {class: 'md-between'}, s, el('strong', null, D.money(n)))));
    }
    const inputs = C.expenses.map((text, i) => {
      const input = el('input', {type: 'text', inputmode: 'decimal', maxlength: 18, autocomplete: 'off', value: values[i],
        placeholder: i ? 'Optional' : 'Enter total USD', 'aria-label': text + ' for ' + row.name,
        oninput: () => { values[i] = input.value; offers.set(entry, values); update(); }});
      return el('label', null, el('span', null, text), input);
    });
    update();
    return el('article', {class: 'md-panel'}, el('h3', null, name(row)), note(label(row)),
      el('div', {class: 'bs-measures'}, measure('Earnings at ' + cohort(), row.earn, row.count, 'graduates'), measure('Federal debt', row.debt, row.borrowers, 'borrowers')),
      el('h3', null, 'Your offer · USD'), ...inputs, result,
      el('div', {class: 'md-between'},
        button('Clear costs', () => { inputs.forEach((label, i) => { label.querySelector('input').value = ''; values[i] = ''; }); offers.delete(entry); update(); }),
        button('Remove school', () => toggle(row), {'aria-label': 'Remove ' + row.name})));
  }
  function compare() {
    return el('section', {class: 'bs-compare'}, el('h2', null, degrees[area] + ' offers'),
      note('The figures above each worksheet are published medians. Enter your own full-program amounts below. Optional blanks count as zero. Grants reduce tuition and extra living costs to a minimum of zero. Loans and interest are excluded.'),
      note('Edits stay in this tab. The CSV includes valid estimates and inputs for the schools shown.'),
      el('div', {class: 'bs-cards'}, visible.map(offerCard)));
  }
  function table() {
    const first = page * size, last = Math.min(first + size, filtered.length);
    if (!filtered.length) return D.empty('No matching schools', 'Try another name, region or cohort size.', button('Show all schools', reset));
    const headers = ['Institution', 'Median earnings', 'Graduates', 'Median debt', 'Borrowers', 'Compare'];
    const body = filtered.slice(first, last).map(row => {
      const has = selected[area].has(row.id);
      const values = [[row.earn, money], [row.count, number], [row.debt, money], [row.borrowers, number]];
      return el('tr', null, el('th', {scope: 'row'}, name(row), el('small', null, label(row))),
        ...values.map(([v, fmt], i) => el('td', {class: 'md-num' + (finite(v) ? '' : ' bs-unavailable'), 'data-title': headers[i + 1]}, value(v, fmt))),
        el('td', {class: 'bs-action'}, button(has ? 'Selected' : 'Add', () => toggle(row), {
          disabled: !has && selected[area].size >= 3, 'data-choice': row.id, 'aria-pressed': String(has), 'aria-label': 'Compare ' + row.name})));
    });
    const go = step => { page += step; draw(); out.focus({preventScroll: true}); out.scrollIntoView?.({block: 'start'}); };
    return el('div', null, el('div', {class: 'md-scroll'}, el('table', {'aria-label': degrees[area] + ' in business administration. Median earnings at ' + cohort() + ' and median federal debt'},
      el('thead', null, el('tr', null, headers.map((s, i) => el('th', {scope: 'col', class: i > 0 && i < 5 ? 'md-num' : ''}, s)))),
      el('tbody', null, body))), el('div', {class: 'md-pager'}, note(`${number(first + 1)}–${number(last)} of ${number(filtered.length)}`),
      button('Previous', () => go(-1), {disabled: page === 0}), button('Next', () => go(1), {disabled: last === filtered.length})));
  }
  function draw() {
    visible = [...selected[area]].map(id => rows.find(r => r.id === id));
    $('picked').replaceChildren(...(!comparing ? visible.map(r =>
      button(r.name + ' ×', () => toggle(r), {class: 'md-token', 'aria-label': 'Remove ' + r.name})) : []));
    $('view').textContent = comparing ? 'Back to schools' : `Compare offers (${visible.length})`;
    $('view').disabled = !visible.length;
    for (const c of $('controls').children) c.hidden = comparing && !c.contains($('year'));
    $('reset').hidden = comparing;
    $('count').textContent = comparing ? `${visible.length} of 3 selected` :
      `${number(filtered.length)} records · ${number(filtered.filter(r => finite(r.earn)).length)} earnings medians · ${visible.length === 3 ? 'Remove a school to add another' : 'Choose up to 3 schools'}`;
    $('save').disabled = !comparing && !filtered.length;
    $('cohort').textContent = `Median earnings ${cohort()} after graduation · ${C.cohorts[year]} graduates · 2024 dollars. Federal borrower debt · 2022–23 and 2023–24 graduates. Withheld values protect privacy.`;
    out.replaceChildren(comparing ? compare() : table());
  }
  function search() {
    page = 0;
    filtered = C.filter(rows, {query: $('search').value, state: $('state').value, type: $('type').value, minimum: $('min').value, sort: $('sort').value});
    draw();
  }
  function degree() {
    year = Number($('year').value);
    rows = C.read(data, area, year);
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.bsDegree === area));
    $('field').textContent = 'Business Administration, Management and Operations (CIP 52.02). ' +
      (area === 'masters' ? 'Master’s figures can combine MBA and other master’s programs in this field.' : 'These figures cover bachelor’s degrees in this field.');
    search();
  }
  function reset() {
    $('search').value = '';
    for (const id of ['state', 'type', 'min', 'sort']) $(id).selectedIndex = 0;
    $('year').value = '4';
    degree();
  }
  async function load() {
    out.replaceChildren(D.loading('Loading published outcomes…'));
    tabs.forEach(b => { b.disabled = true; });
    try {
      data = await D.getJSON('/assets/data/business-schools.json?v=20261102', 15000);
      const states = [...new Set([...data.masters, ...data.bachelors].map(r => r[4]))].sort();
      $('state').replaceChildren(el('option', {value: ''}, 'All states and DC'), ...states.map(state => el('option', {value: state}, state)));
      degree();
      $('controls').hidden = $('actions').hidden = false;
      for (const b of tabs) {
        b.disabled = false;
        b.onclick = () => { if (area !== b.dataset.bsDegree) { area = b.dataset.bsDegree; comparing = false; degree(); } };
      }
    } catch (_) {
      out.replaceChildren(D.failed('The business school snapshot', load));
    }
  }
  $('year').onchange = degree;
  $('search').oninput = search;
  for (const id of ['state', 'type', 'min', 'sort']) $(id).onchange = search;
  $('view').onclick = () => { comparing = !comparing; draw(); };
  $('reset').onclick = reset;
  $('save').onclick = download;
  load();
})();
