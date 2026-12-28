/* Public company comparison. Exposure inputs live only in memory on this page. */
(function () {
  'use strict';
  const D = window.FynxDesk, C = window.FynxCreditMonitor;
  if (!D || !C || !document.querySelector('#cm-work')) return;
  const {el, finite} = D, id = key => document.getElementById('cm-' + key);
  const count = n => n.toLocaleString('en-US');
  const ratio = n => finite(n) ? D.num(n) + '×' : '—';
  const percent = n => finite(n) ? D.num(n) + '%' : '—';
  const usd = n => finite(n) ? (n < 0 ? '−' : '') + '$' + D.compact(Math.abs(n) * 1000,2) : '—';
  const diff = (n, debt) => !finite(n) ? '—' :
    el('span', {class: n === 0 ? '' : (debt ? n > 0 : n < 0) ? 'md-down' : 'md-up'},
      (n > 0 ? '+' : '') + D.num(n, n !== 0 && Math.abs(n) < 0.005 ? 4 : 2) + (debt ? ' pp' : '×'));
  const action = (label, onclick, attrs) => el('button', {type:'button', onclick, ...attrs}, label);
  const stat = (label, value, hint) => el('div', {class:'md-stat'}, el('span',null,label),
    el('strong',null,value), el('small',null,hint));
  const note = text => el('p',{class:'md-meta'},text);
  const table = (title, headers, rows) => {
    const tr = values => el('tr', null, values.map((v,i) => el(i ? 'td' : 'th',
      {scope:i ? null : 'row', 'data-column':headers[i], class:i ? 'md-num' : null},v)));
    return el('div',{class:'md-scroll',tabindex:0,role:'region','aria-label':title},
      el('table',{'aria-label':title},el('thead',null,el('tr',null,headers.map((s,i) =>
        el('th',{scope:'col',class:i ? 'md-num' : null},s)))),el('tbody',null,rows.map(tr))));
  };
  const pageSize = 20, selected = new Map(), entries = new Map(), notes = new Map();
  const modes = [...document.querySelectorAll('[data-cm-mode]')];
  let data = [], hits = [], page = 0, mode = 'screen', stamps = [], lossResult;
  const picked = () => [...selected.values()];
  const issuer = r => el('div',{class:'cm-issuer'},
    D.link(r.tickers.join(' / '), '/markets/filings?cik=' + r.cik),el('small',null,r.name));
  const exportRows = (name, columns, rows) => D.download('fynx-credit-' + name + '.csv',
    D.csv([columns,...rows]));
  const metrics = ['Ticker','Company','CIK','Sector','SEC frame year','Assets USD thousands',
    'Current ratio','Prior current ratio','Change x','Long-term debt / assets %','Prior debt / assets %',
    'Change pp','Operating cash flow USD thousands','Prior operating cash flow USD thousands'];
  const facts = r => [r.tickers.join(' / '), r.name, r.cik, r.sector, r.year, r.assets, r.current,
    r.prior, r.currentChange, r.leverage, r.previous, r.leverageChange, r.cash, r.priorCash];
  const sourceCols = ['SEC snapshot UTC','Nasdaq retrieval UTC'];
  function choose(r) {
    if (selected.has(r.cik)) { selected.delete(r.cik); entries.delete(r.cik); notes.delete(r.cik); }
    else if (selected.size < 6) selected.set(r.cik,r);
    else { id('feedback').textContent = 'Remove an issuer before adding another. The comparison holds six.'; return; }
    render();
  }
  function render() {
    for (const b of modes) b.setAttribute('aria-pressed',String(mode === b.dataset.cmMode));
    id('feedback').textContent = '';
    id('basket').replaceChildren(el('strong',null,selected.size + ' / 6 selected'),
      ...picked().map(r => action(r.symbol + ' ×', () => choose(r), {'aria-label':'Remove ' + r.symbol})),
      ...(mode === 'screen' ? [selected.size ?
        action('Compare selected →',() => switchTo('compare'),{class:'md-primary'}) :
        note('Select companies to compare. Open a ticker for its filings.')] :
        [action('Add issuers',() => switchTo('screen'))]));
    const empty = mode !== 'screen' && !selected.size;
    if (empty) id('feedback').textContent = 'Choose at least one issuer on the screen first.';
    id('picker').hidden = mode !== 'screen';
    for (const panel of ['screen','compare','loss']) id(panel).hidden = mode !== panel || empty;
    if (mode === 'screen') draw();
    else if (!empty && mode === 'compare') { memoFields(); compare(); }
    else if (!empty) loss();
    if (mode !== 'compare' || empty) {
      id('notes').replaceChildren();
      id('draft').textContent = '';
      if (!selected.size) id('memo').open = id('preview').open = false;
    }
    // Remove detached assumptions when leaving the scenario or deleting the last issuer.
    if (mode !== 'loss' || empty) {
      id('inputs').replaceChildren();
      id('totals').replaceChildren();
      lossResult = null;
    }
  }
  function switchTo(next) { mode = next; render(); }
  const incoming = new URLSearchParams(location.search).get('symbol')?.trim().toUpperCase();
  const exactSymbol = incoming && /^[A-Z0-9.^-]{1,20}$/.test(incoming) ? incoming : '';
  function draw() {
    const exact = exactSymbol && id('search').value.trim().toUpperCase() === exactSymbol;
    const options = exact ? data.filter(r=>r.tickers.includes(exactSymbol)) : data;
    hits = C.screen(options,{search:id('search').value,sector:id('sector').value,year:id('year').value,
      signal:id('signal').value,order:id('order').value});
    const filters = ['sector','year','signal'].filter(k => id(k).value).length;
    const expanded = id('picker').classList.contains('cm-expanded');
    id('filter-toggle').textContent = expanded ? 'Hide filters' : filters ? 'Filters (' + filters + ')' : 'Filters';
    const tally = s => count(hits.filter(r => r.signals[s]).length);
    const observations = (...keys) => 'Of ' + count(hits.filter(r => keys.every(k => finite(r[k]))).length) + ' comparable';
    id('counts').replaceChildren(
      stat('Matching issuers',count(hits.length),'One per SEC identifier'),
      stat('Debt share rose',tally('rising'),observations('leverageChange')),
      stat('Liquidity fell',tally('falling'),observations('currentChange')),
      stat('Both changes',tally('both'),observations('leverageChange','currentChange')));
    const offset = page * pageSize;
    const slice = hits.slice(offset,offset + pageSize);
    id('result').textContent = hits.length ?
      count(offset + 1) + '–' + count(offset + slice.length) + ' of ' + count(hits.length) +
      ' · Changes from the prior year · Dashes indicate missing figures.' : exact && !options.length ?
      'No SEC comparison is available for '+exactSymbol+'. Reset the filters to see covered issuers.' :
      'No matches. Try another company or reset the filters.';
    id('prev').disabled = !page;
    id('next').disabled = offset + slice.length >= hits.length;
    id('export').disabled = !hits.length;
    id('list').replaceChildren();
    if (!hits.length) return;
    const columns = ['Issuer / sector','Frame','Assets','Current ratio','Change (×)','Debt share','Change (pp)','Operating cash flow'];
    const items = slice.map(r => {
      const active = selected.has(r.cik);
      const toggle = action(active ? '✓' : '+', () => {
        choose(r);
        id('list').querySelector('[data-cik="' + r.cik + '"]')?.focus({preventScroll:true});
      }, {'aria-label':(active ? 'Remove ' : 'Select ') + r.symbol, 'aria-pressed':String(active),'data-cik':r.cik});
      return [el('div',{class:'cm-pick'},toggle,el('div',null,issuer(r),el('small',null,r.sector))),
        r.year, usd(r.assets), ratio(r.current), diff(r.currentChange,false), percent(r.leverage),
        diff(r.leverageChange,true), usd(r.cash)];
    });
    id('list').append(table('Issuer credit measures',columns,items));
  }

  const inputs = () => [id('cut').valueAsNumber, id('rise').valueAsNumber];
  function memoFields() {
    id('notes').replaceChildren(...picked().map(r => {
      const field = el('textarea',{rows:2, maxlength:3000, autocomplete:'off', spellcheck:'false',
        'data-private':true, translate:'no', 'aria-label':r.symbol + ' analyst notes',
        placeholder:'Add questions, context or follow-up items…'});
      field.value = notes.get(r.cik) || '';
      field.oninput = () => { notes.set(r.cik,field.value); updateMemo(); };
      return el('label',null,el('span',null,r.symbol + ' · Analyst notes'),
        el('small',{id:'cm-observation-' + r.cik,class:'md-meta'}),field);
    }));
  }
  function updateMemo() {
    const [cut,rise] = inputs(), rows = picked();
    const draft = C.memo(rows,{cut,rise,stamps,notes,created:new Date().toISOString()});
    id('save-memo').disabled = !draft;
    id('draft').textContent = draft || 'Check the liquidity shock inputs before exporting.';
    for (const r of rows) {
      const feedback = id('observation-' + r.cik);
      if (feedback) feedback.textContent = C.observations(r,C.stress(r,cut,rise));
    }
  }
  id('save-memo').onclick = () => {
    updateMemo();
    if (!id('save-memo').disabled) D.download('fynx-credit-memo.txt',id('draft').textContent,'text/plain;charset=utf-8');
  };
  id('clear-memo').onclick = () => { notes.clear(); memoFields(); updateMemo(); };
  window.addEventListener('pagehide',() => {
    notes.clear(); entries.clear();
    id('memo').open = id('preview').open = false;
    id('shock').value = id('cut').value = id('rise').value = '0';
    if (mode === 'compare' || mode === 'loss') render();
  });
  function compare() {
    updateMemo();
    const [cut,rise] = inputs();
    const invalid = !id('cut').value || !id('rise').value || !id('cut').validity.valid || !id('rise').validity.valid;
    id('save-stress').disabled = invalid;
    if (invalid) {
      id('analysis').replaceChildren(note('Enter an asset reduction of 0–100% and a liability increase of 0–1,000%.'));
      return;
    }
    const rows = picked();
    const measures = rows.map(r => {
      const s = C.stress(r,cut,rise);
      return [issuer(r),r.year,ratio(r.prior),ratio(r.current),ratio(s?.ratio),usd(s?.before),usd(s?.after)];
    });
    const trend = rows.map(r => [issuer(r),r.year,percent(r.previous),percent(r.leverage),
      diff(r.leverageChange,true),usd(r.priorCash),usd(r.cash)]);
    const missing = rows.filter(r => !finite(r.current)).map(r=>r.symbol);
    id('analysis').replaceChildren(
      table('Liquidity stress', ['Issuer','Frame','Prior ratio','Latest ratio','Stressed ratio','Working capital','After shock'], measures),
      note(missing.length ? missing.join(', ') + ' lack a usable current ratio. No liquidity shock is shown for them.' :
        'Working capital equals current assets less current liabilities. Both dollar columns use the latest SEC frame.'),
      el('h3',null,'Leverage and operating cash flow'),
      table('Leverage and operating cash flow',['Issuer','Frame','Prior debt share','Debt share','Change (pp)','Prior cash flow','Cash flow'],trend),
      note('Debt and cash flow figures are unchanged by the liquidity shock. Compare peers with matching frame years.'));
  }
  function readLoss() {
    const values = picked().map(r => ({symbol:r.symbol, ...entries.get(r.cik)}));
    const shock = id('shock').valueAsNumber;
    lossResult = C.portfolio(values,shock);
    id('save-loss').disabled = !lossResult;
    if (!lossResult) {
      id('totals').replaceChildren(note('Complete all rows. Exposure must be between $0 and $1 quadrillion. Percentages and the shock must be between 0 and 100.'));
      return;
    }
    const {exposure,base,stressed,items} = lossResult;
    id('totals').replaceChildren(
      el('div',{class:'md-stats'},stat('Exposure',D.money(exposure),'USD at default'),
        stat('Expected loss',D.money(base),'One year'),stat('Stressed loss',D.money(stressed),'PD shock applied'),
        stat('Incremental loss',D.money(stressed-base),'Stressed less base')),
      table('Loss by issuer',['Issuer','Exposure','PD','Stressed PD','LGD','Expected loss','Stressed loss'],
        items.map(r => [r.symbol,D.money(r.exposure),percent(r.pd),percent(r.adjusted),percent(r.lgd),D.money(r.base),D.money(r.stressed)])));
  }
  function loss() {
    const form = picked().map(r => {
      if (!entries.has(r.cik)) entries.set(r.cik,{});
      const values = entries.get(r.cik);
      return el('fieldset',{class:'md-tools'},el('legend',null,r.symbol + ' · ' + r.name),
        [['exposure','Exposure (USD)'],['pd','One-year PD (%)'],['lgd','LGD (%)']].map(([k,label]) => {
          const field = el('input',{type:'number',min:0,max:k === 'exposure' ? 1e15 : 100,step:'any',inputmode:'decimal',
            autocomplete:'off',value:finite(values[k]) ? values[k] : '',required:true,
            'aria-label':r.symbol + ' ' + label, oninput:() => { values[k] = field.valueAsNumber; readLoss(); }});
          return el('label',null,el('span',null,label),field);
        }));
    });
    id('inputs').replaceChildren(...form);
    readLoss();
  }
  for (const b of modes) b.addEventListener('click',() => switchTo(b.dataset.cmMode));
  for (const key of ['search','sector','signal','year','order']) {
    id(key).addEventListener(key === 'search' ? 'input' : 'change',() => { page = 0; draw(); });
  }
  for (const [key,step] of [['prev',-1],['next',1]]) id(key).addEventListener('click',() => {
    page += step; draw(); id('heading').focus();
  });
  id('filter-toggle').onclick = () => {
    const expanded = id('picker').classList.toggle('cm-expanded');
    id('filter-toggle').setAttribute('aria-expanded',String(expanded));
    draw();
  };
  id('reset').onclick = () => {
    for (const key of ['search','sector','signal','year']) id(key).value = '';
    id('order').value = 'assets'; page = 0; draw(); id('search').focus();
  };
  id('export').onclick = () => exportRows('screen',[...metrics,...sourceCols],hits.map(r => [...facts(r),...stamps]));
  for (const key of ['cut','rise']) id(key).oninput = compare;
  id('restore').onclick = () => { id('cut').value = id('rise').value = '0'; compare(); };
  id('save-stress').onclick = () => exportRows('stress',[...metrics,'Current assets loss %','Current liabilities increase %',
    'Stressed current ratio','Working capital USD thousands','Stressed working capital USD thousands',...sourceCols],
    picked().map(r => {
      const s = C.stress(r,...inputs());
      return [...facts(r),...inputs(),s?.ratio,s?.before,s?.after,...stamps];
    }));
  id('shock').oninput = readLoss;
  id('clear-loss').onclick = () => { entries.clear(); id('shock').value = '0'; loss(); };
  id('save-loss').onclick = () => {
    if (!lossResult) return;
    exportRows('loss',['Issuer','Exposure USD','PD %','PD shock pp','Stressed PD %','LGD %','Expected loss USD','Stressed loss USD'],
      lossResult.items.map(r => [r.symbol,r.exposure,r.pd,id('shock').valueAsNumber,r.adjusted,r.lgd,r.base,r.stressed]));
  };

  async function load() {
    id('retry').hidden = true;
    id('source').textContent = 'Reading SEC financial statements and Nasdaq listings…';
    try {
      const [scan,quality] = await Promise.all([D.snapshot('terminal-data','scanner.json'),D.snapshot('investing-data','quality.json')]);
      data = C.universe(scan,quality);
      if (!data.length) throw Error('No matching public issuer records');
      stamps = [quality.generatedAt,scan.stocks.asOf];
      const stamp = (iso,stale,days) => D.stamp(iso) +
        (stale || !finite(Date.parse(iso)) || Date.now() - Date.parse(iso) > days * 86400000 ? ' · older snapshot' : '');
      id('source').textContent = 'SEC frames retrieved ' + stamp(stamps[0],quality.stale,7) +
        ' · Nasdaq listings retrieved ' + stamp(stamps[1],scan.stocks.stale || scan.stale,2) + ' · Historical statements';
      for (const sector of [...new Set(data.map(r=>r.sector))].sort()) id('sector').append(el('option',{value:sector},sector));
      for (const year of [...new Set(data.map(r=>r.year))].sort().reverse()) id('year').append(el('option',{value:year},year));
      if (exactSymbol) id('search').value = exactSymbol;
      id('work').hidden = false;
      render();
    } catch (_) {
      id('work').hidden = true;
      id('source').textContent = 'The SEC and Nasdaq snapshots could not be matched. Check the original sources below or try again.';
      id('retry').hidden = false;
    }
  }
  id('retry').onclick = load;
  load();
})();
