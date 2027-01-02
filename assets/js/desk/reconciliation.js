/* No network calls or storage. A new paste or mapping invalidates the previous result. */
(function () {
  'use strict';
  const D = window.FynxDesk, R = window.FynxReconciliation;
  const get = key => document.getElementById('rc-' + key);
  if (!D || !R || !get('compare')) return;
  const {el} = D, size = 25, inputs = {}, keys = ['left','right'];
  let result = null, visible = [], page = 0, currency;
  const number = value => R.money(value,true) || '—';
  const count = value => value.toLocaleString('en-US');
  function invalidate() {
    result = null; visible = []; page = 0;
    get('results').hidden = true;
    for (const key of ['list','summary','range','status']) get(key).replaceChildren();
    get('search').value = '';
    get('export').disabled = true;
  }
  function parse(key) {
    invalidate();
    const area = get(key), status = get(key+'-status');
    inputs[key] = null;
    get(key+'-fields').hidden = true;
    for (const type of ['key','amount','currency']) get(key+'-'+type).replaceChildren();
    if (!area.value.trim()) { status.textContent = ''; return; }
    try {
      const table = R.parse(area.value,get(key+'-header').checked);
      inputs[key] = table;
      for (const type of ['key','amount','currency']) {
        const select = get(key+'-'+type);
        if (type === 'currency') select.append(el('option',{value:-1},'No column'));
        table.columns.forEach((name,i) => select.append(el('option',{value:i},
          (i+1) + ' · ' + (name || 'Untitled').slice(0,64))));
        select.value = String(table[type]);
      }
      get(key+'-fields').hidden = false;
      status.textContent = count(table.rows.length) + (table.rows.length === 1 ? ' row' : ' rows') +
        ' · ' + table.columns.length + ' columns';
    } catch (e) { status.textContent = e.message; }
  }

  function amounts(items) {
    if (!items.length) return '—';
    const line = row => el('div',null,number(row.value),el('small',null,'Line ' + row.line));
    if (items.length === 1) return line(items[0]);
    const details = el('details',null,el('summary',null,items.length + ' entries'));
    details.addEventListener('toggle',() => {
      if (details.open && details.childElementCount === 1) details.append(el('div',{class:'rc-lines'},items.map(line)));
    });
    return details;
  }
  function draw() {
    if (!result) return;
    visible = R.filter(result.rows,get('filter').value,get('search').value);
    const start = page * size, end = Math.min(visible.length,start + size);
    get('range').textContent = visible.length ? count(start+1) + '–' + count(end) + ' of ' + count(visible.length) +
      ' IDs · ' + currency + ' · Tolerance ' + number(result.tolerance) + ' per ID' : 'No transaction IDs match this view.';
    get('export').disabled = !visible.length;
    get('prev').disabled = !page;
    get('next').disabled = end >= visible.length;
    const labels = ['Transaction ID','Status','Ledger A','Ledger B','A minus B'];
    const table = el('table',{'aria-label':'Reconciliation by transaction ID'},
      el('thead',null,el('tr',null,labels.map((text,i) => el('th',{scope:'col',class:i > 1 ? 'md-num' : null},text)))),
      el('tbody',null,visible.slice(start,end).map(r =>
        el('tr',null,el('th',{scope:'row'},r.id),
          el('td',{class:'rc-' + r.status},R.labels[r.status]),
          el('td',{class:'md-num','data-col':labels[2]},amounts(r.left)),
          el('td',{class:'md-num','data-col':labels[3]},amounts(r.right)),
          el('td',{class:'md-num','data-col':labels[4]},number(r.delta))))));
    get('list').replaceChildren();
    if (visible.length) get('list').append(el('div',{class:'md-scroll',tabindex:0,role:'region','aria-label':'Ledger results'},table));
  }
  function read(key) {
    if (!inputs[key]) throw Error(get(key+'-status').textContent || 'Paste rows first.');
    const mapping = {};
    for (const type of ['key','amount','currency']) mapping[type] = Number(get(key+'-'+type).value);
    return R.ledger(inputs[key],mapping,currency);
  }
  function compare() {
    invalidate();
    currency = get('code').value.toUpperCase().trim();
    if (!/^[A-Z]{3}$/.test(currency)) {
      get('status').textContent = 'Enter one three-letter currency code for both sides.';
      get('code').focus(); return;
    }
    get('code').value = currency;
    const tolerance = R.decimal(get('tolerance').value);
    if (tolerance === null || tolerance < 0n) {
      get('status').textContent = 'Use a nonnegative tolerance with no more than two decimal places.';
      get('tolerance').focus(); return;
    }
    const sides = [];
    for (const key of keys) {
      try { sides.push(read(key)); }
      catch (e) {
        get('status').textContent = 'Ledger ' + (key === 'left' ? 'A' : 'B') + ' · ' + e.message;
        get(key).focus({preventScroll:true}); return;
      }
    }
    result = R.compare(sides[0],sides[1],tolerance);
    const total = result.rows.length;
    const stat = (label,value,note) => el('div',{class:'md-stat'},el('span',null,label),el('strong',null,value),el('small',null,note));
    get('summary').replaceChildren(
      stat('Exceptions',count(result.exceptions),count(total) + ' distinct IDs'),
      stat('Ledger A · ' + currency,number(result.left),count(sides[0].count) + ' entries'),
      stat('Ledger B · ' + currency,number(result.right),count(sides[1].count) + ' entries'),
      stat('A minus B',number(result.difference),'All entries, including repeats'));
    const ok = total - result.exceptions;
    get('status').textContent = count(ok) + ' of ' + count(total) + ' IDs matched within tolerance. ' +
      (result.exceptions ? 'Review the exceptions below.' : 'No exceptions.');
    get('filter').value = result.exceptions ? 'exceptions' : 'all';
    get('results').hidden = false;
    draw();
    get('results').scrollIntoView?.({block:'nearest'});
  }
  function clear() {
    for (const key of keys) {
      get(key).value = ''; get(key+'-header').checked = true; parse(key);
    }
    get('tolerance').value = '0.00';
    get('code').value = 'USD';
    get('filter').value = 'exceptions';
  }
  for (const key of keys) {
    get(key).oninput = get(key+'-header').onchange = () => parse(key);
    for (const type of ['key','amount','currency']) get(key+'-'+type).onchange = invalidate;
  }
  get('code').oninput = get('tolerance').oninput = invalidate;
  get('compare').onclick = compare;
  get('clear').onclick = () => { clear(); get('left').focus(); };
  // Fictional ledgers with one exact match and one of each common problem.
  get('example').onclick = () => {
    clear();
    get('left').value = 'Transaction ID,Amount\nINV-1001,1250.00\nINV-1002,480.50\nINV-1003,75.00\nINV-1003,75.00\nINV-1004,310.00';
    get('right').value = 'Transaction ID,Amount\nINV-1001,1250.00\nINV-1002,480.05\nINV-1003,75.00\nINV-1005,92.40';
    for (const key of keys) parse(key);
    compare();
  };
  get('filter').onchange = get('search').oninput = () => { page = 0; draw(); };
  for (const [key,step] of [['prev',-1],['next',1]]) get(key).onclick = () => {
    page += step; draw(); get('range').focus();
  };
  get('export').onclick = () => {
    if (!result || !visible.length) return;
    D.download('fynx-reconciliation-' + get('filter').value + '.csv', D.csv(R.exportRows(visible,currency,result.tolerance)));
  };
  window.addEventListener('pagehide',clear);
})();
