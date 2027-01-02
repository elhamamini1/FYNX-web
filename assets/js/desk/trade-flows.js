(function () {
  'use strict';
  const D = globalThis.FynxDesk, C = globalThis.FynxTradeFlows;
  const host = document.querySelector('#tf-report');
  if (!host || !D || !C) return;
  const {el, $, num, money, pct} = D;
  const stat = (label, value, foot) => el('div', {class: 'md-stat'}, el('span', {}, label), el('strong', {}, value), el('small', {}, foot));
  const compact = n => '$' + D.compact(n, 2);
  const share = n => n > 0 && n < .01 ? '<0.01%' : num(n) + '%';
  const label = (text, control) => el('label', {}, el('span', {}, text), control);
  const option = (value, text) => el('option', {value}, text);
  const signed = (n, d = 2) => n > 0 ? '+' + money(n, d) : money(n, d);
  const tone = n => n > 0 ? 'md-up' : n < 0 ? 'md-down' : '';

  // Independent of the dataset. Entered costs stay in the form and are never serialized to the URL.
  const form = $('#tf-form'), costs = $('#tf-costs');
  form.addEventListener('input', () => costs.replaceChildren());
  form.addEventListener('reset', () => costs.replaceChildren());
  form.addEventListener('submit', event => {
    event.preventDefault();
    const fields = Object.fromEntries([...form.querySelectorAll('input')].map(n => [n.name, n.valueAsNumber]));
    const estimate = C.tariff(fields);
    if (!estimate || !form.reportValidity()) {
      costs.replaceChildren('Check the shipment values and both duty rates.');
      return;
    }
    const {base, scenario, delta, perUnit, change} = estimate;
    const exportCost = el('button', {type: 'button', onclick: () => {
      const {customs, logistics, units, before, after} = fields;
      D.download('fynx-landed-cost-scenario.csv', D.csv([
        ['Hypothetical shipment', 'Customs value USD', 'Other costs USD', 'Units', 'Duty rate %', 'Duty USD', 'Landed USD', 'USD per unit'],
        ['Base', customs, logistics, units, before, base.duty, base.total, base.unit],
        ['Scenario', customs, logistics, units, after, scenario.duty, scenario.total, scenario.unit],
        ['Change', 0, 0, 0, after - before, delta, delta, perUnit]
      ]));
    }}, 'Export cost comparison CSV');
    costs.replaceChildren(el('div', {class: 'md-stats'},
      stat('Base landed cost', money(base.total), money(base.duty) + ' duty · ' + money(base.unit) + ' per unit'),
      stat('Scenario landed cost', money(scenario.total), money(scenario.duty) + ' duty · ' + money(scenario.unit) + ' per unit'),
      stat('Change in cost', signed(delta), pct(change) + ' · ' + signed(perUnit) + ' per unit')), exportCost);
  });
  // Hypothetical shipment: the rates are round numbers, not a quoted duty.
  $('#tf-example').addEventListener('click', () => {
    for (const [name, value] of Object.entries({customs: 50000, logistics: 4000, units: 1000, before: 5, after: 15})) form.elements[name].value = value;
    form.requestSubmit();
  });
  form.querySelector('fieldset').disabled = false;

  function workspace(data) {
    const [prev, year] = data.imports.years;
    const direction = el('select', {id: 'tf-flow'}, option('imports', 'Imports'), option('exports', 'Exports'));
    const product = el('select', {id: 'tf-product'});
    const query = el('input', {id: 'tf-search', type: 'search', placeholder: 'Name or Census code', maxlength: 80});
    const order = el('select', {id: 'tf-sort'}, option('value', 'By value'), option('gain', '$ increase'),
      option('loss', '$ decline'), option('name', 'A–Z'));
    const download = el('button', {id: 'tf-export', type: 'button'}, 'Export CSV');
    const summary = el('div', {class: 'md-stats', id: 'tf-summary'});
    const scopeNote = el('p', {class: 'md-meta', role: 'status'});
    const status = el('p', {class: 'md-meta', role: 'status'});
    const results = el('div', {id: 'tf-table'});
    const detail = el('section', {id: 'tf-detail', 'aria-label': 'Partner exposure', tabindex: '-1'});
    const back = el('button', {type: 'button'}, 'Previous');
    const next = el('button', {type: 'button'}, 'Next');
    const pager = el('div', {class: 'md-pager'}, status, back, next);
    const pageSize = 10;
    let page = 0, scope, hits, selected;

    host.replaceChildren(
      el('p', {class: 'md-meta'}, 'U.S. Census Bureau · Annual snapshot ' + data.snapshot + ' · ' + prev + '–' + year + ' · USD'),
      el('div', {class: 'md-tools tf-controls'}, label('Direction', direction), label('Product · Census end use', product),
        label('Find a partner', query), label('Sort partners', order), download),
      scopeNote, summary,
      el('div', {class: 'tf-grid'}, el('div', {},
        el('p', {class: 'md-meta'}, 'Select a partner for its product mix and disruption test. Search narrows the table and CSV only.'),
        results, pager), detail)
    );

    function populate() {
      const series = data[direction.value];
      const groups = ['Food, feed and beverages', 'Industrial supplies', 'Capital goods', 'Vehicles and parts', 'Consumer goods',
        direction.value === 'imports' ? 'Other goods' : 'Military goods', 'Other exports'];
      const choices = Object.entries(series.products).sort(([a], [b]) => a.localeCompare(b));
      const categories = groups.map((name, index) => {
        const items = choices.filter(([code]) => code.startsWith(String(index)));
        return items.length ? el('optgroup', {label: name}, option(String(index), 'All · ' + name),
          items.map(([code, p]) => option(code, p.name + ' · ' + code))) : null;
      });
      product.replaceChildren(option('', 'All goods'), ...categories.filter(Boolean));
      update();
    }

    function update() {
      scope = C.profile(data[direction.value], product.value);
      const lead = scope.rows[0];
      scopeNote.textContent = product.value ? 'U.S. ' + direction.value + ' · ' + product.selectedOptions[0].textContent : '';
      summary.replaceChildren(
        stat(year + ' ' + direction.value, compact(scope.total), pct(scope.change) + ' vs ' + prev),
        stat('Largest partner', share(lead.share), lead.name),
        stat('Top three share', share(scope.topThree), scope.rows.slice(0, 3).map(r => r.name).join(' · ')),
        stat('Partner HHI', num(scope.hhi, 0), num(scope.priorHHI, 0) + ' in ' + prev));
      search();
    }

    function search() {
      page = 0;
      hits = C.filter(scope.rows, query.value, order.value);
      download.disabled = hits.length === 0;
      renderTable();
    }

    function inspect(row, focus) {
      selected = row;
      for (const button of results.querySelectorAll('button')) {
        button.setAttribute('aria-pressed', String(button.dataset.id === row.id));
      }
      const reduction = el('input', {id: 'tf-cut', 'aria-describedby': 'tf-loss', type: 'number', min: 0, max: 100, step: 'any', inputmode: 'decimal', placeholder: '0–100'});
      const loss = el('p', {id: 'tf-loss', role: 'status'});
      reduction.addEventListener('input', () => {
        const shock = C.disruption(row, reduction.valueAsNumber);
        loss.textContent = shock ? compact(shock.exposed) + ' exposed · ' + share(shock.share) + ' of selected U.S. ' + direction.value
          : 'Enter a reduction between 0% and 100%.';
      });
      const line = (item) => el('div', {class: 'tf-item'},
        product.value === item.code ? el('span', {}, item.name) :
          el('button', {type: 'button', class: 'md-ticker', onclick: () => {
            product.value = item.code;
            query.value = row.id;
            update();
            product.focus();
            product.scrollIntoView({block: 'center'});
          }}, item.name),
        el('strong', {}, share(item.value / row.value * 100)));
      detail.replaceChildren(
        el('p', {class: 'md-meta'}, 'Partner code ' + row.id + ' · ' + year + ' ' + direction.value),
        el('h3', {'aria-live': 'polite'}, row.name),
        el('strong', {class: 'tf-total'}, money(row.value, 0)),
        el('p', {class: 'md-meta'}, money(row.previous, 0) + ' in ' + prev + ' · ' + signed(row.value - row.previous, 0) + ' change'),
        el('div', {class: 'tf-mix'}, el('h3', {}, 'Product mix'),
          row.mix.length ? row.mix.slice(0, 3).map(line) : el('p', {}, 'No reported value in ' + year + '.'),
          row.mix.length > 3 ? el('small', {}, 'Top three of ' + row.mix.length + ' by value') : null),
        el('h3', {}, 'Disruption test'),
        label('Reduction in this flow (%)', reduction), loss,
        el('small', {}, 'Applies your reduction to this partner’s annual value, with no substitution or price response. This is a hypothetical exposure.'));
      if (focus && window.matchMedia?.('(max-width: 940px)')?.matches) {
        detail.focus({preventScroll: true});
        detail.scrollIntoView({block: 'start'});
      }
    }

    function renderTable() {
      const start = page * pageSize, shown = hits.slice(start, start + pageSize);
      back.disabled = page === 0;
      next.disabled = start + pageSize >= hits.length;
      if (!shown.length) {
        status.textContent = 'No matching partners';
        results.replaceChildren(el('div', {class: 'md-empty'}, el('p', {}, 'No partner matches this product and search.'),
          el('button', {type: 'button', onclick: () => { query.value = ''; search(); query.focus(); }}, 'Clear search')));
        detail.replaceChildren();
        return;
      }
      status.textContent = (start + 1) + '–' + (start + shown.length) + ' of ' + hits.length + ' partners';
      const cell = (text, cls = '') => el('td', {class: 'md-num ' + cls}, text);
      const table = el('table', {'aria-label': 'U.S. ' + direction.value + ' by partner'},
        el('thead', {}, el('tr', {}, ['Partner', String(prev), String(year), 'YoY', 'Share'].map((h, i) =>
          el('th', {scope: 'col', class: i ? 'md-num' : ''}, h)))),
        el('tbody', {}, shown.map(row => el('tr', {},
          el('th', {scope: 'row'}, el('button', {type: 'button', class: 'md-ticker', 'data-id': row.id,
            'aria-controls': 'tf-detail', onclick: () => inspect(row, true)}, row.name)),
          cell(el('span', {title: money(row.previous, 0)}, compact(row.previous))),
          cell(el('span', {title: money(row.value, 0)}, compact(row.value))),
          cell(pct(row.change, 1), tone(row.change)),
          cell(el('div', {class: 'tf-share'}, el('meter', {min: 0, max: 100, value: row.share, 'aria-hidden': 'true'}), share(row.share)))
        ))));
      results.replaceChildren(el('div', {class: 'md-scroll', role: 'region', tabindex: '0', 'aria-label': 'Partner rankings'}, table),
        el('small', {}, 'YoY is the annual percentage change. A dash means the prior value was zero.'));
      inspect(shown.find(row => row.id === selected?.id) || shown[0], false);
    }

    download.addEventListener('click', () => {
      const rows = [['US flow', 'Census end use', 'Partner code', 'Partner', prev + ' USD', year + ' USD',
        'Change USD', 'Change %', 'Share %', 'Share change (points)', 'Source', 'Snapshot']];
      for (const r of hits) rows.push([direction.value, product.selectedOptions[0].textContent, r.id, r.name, r.previous, r.value,
        r.value - r.previous, r.change, r.share, r.shift, data[direction.value].source, data.snapshot]);
      D.download('fynx-us-' + direction.value + '-' + (product.value || 'goods') + '-' + year + '.csv', D.csv(rows));
    });
    direction.addEventListener('change', populate);
    product.addEventListener('change', update);
    query.addEventListener('input', search);
    order.addEventListener('change', search);
    back.addEventListener('click', () => { page--; renderTable(); });
    next.addEventListener('click', () => { page++; renderTable(); });
    populate();
  }

  async function load() {
    host.replaceChildren(D.loading('Loading annual Census figures…'));
    try {
      const data = await D.getJSON('/assets/data/trade-flows.json');
      if (!C.valid(data)) throw new Error('Unreconciled Census snapshot');
      workspace(data);
    } catch {
      host.replaceChildren(D.failed('Annual Census data', load));
    }
    if (['#tariff', '#trade-methods'].includes(location.hash) && document.activeElement === document.body) {
      $(location.hash).scrollIntoView();
    }
  }
  load();
})();
