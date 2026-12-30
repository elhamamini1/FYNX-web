/* /markets/funds. Only retrieve the data for the active view. */
(function () {
  'use strict';
  const D = window.FynxDesk, C = window.FynxFundCalendar;
  if (!D || !C || !document.querySelector('[data-fc="funds"]')) return;
  const {$, el, finite} = D, controls = $('#fc-controls'), status = $('#fc-status'), out = $('#fc-results');
  const tabs = [...document.querySelectorAll('.fc-tabs a')], cache = {};
  const pageSize = 25;
  let generation = 0;
  const money = v => finite(v) ? (v < 0 ? '−' : '') + '$' + D.compact(Math.abs(v), 2) : '—';
  const tone = v => !finite(v) || !v ? '' : v > 0 ? 'md-up' : 'md-down';
  const action = (text, onclick, disabled) => el('button', {type: 'button', disabled, onclick}, text);
  const link = (text, ids) => el('a', {href: '/markets/compare?symbols=' + encodeURIComponent(ids.join(','))}, text);
  function select(text, entries, onchange) {
    const input = el('select', {onchange}, entries.map(([value, title]) => el('option', {value}, title)));
    controls.append(el('label', null, el('span', null, text), input));
    return input;
  }
  const cell = (text, cls = '') => el('td', {class: cls}, text);
  const num = (text, v) => cell(text, 'md-num ' + tone(v));
  const note = text => el('p', {class: 'md-meta'}, text);
  function table(label, fields, data) {
    if (!data.length) return el('p', {class: 'md-empty'}, 'No funds match these filters. Try a wider selection.');
    // Keep every observation visible when the mobile layout stacks rows.
    for (const row of data) fields.forEach(([title], index) => { row.cells[index].dataset.label = title; });
    return el('div', {class: 'md-scroll', role: 'region', tabindex: '0', 'aria-label': label},
      el('table', {'aria-label': label, class: fields[0][0] === '#' ? 'fc-ranked' : null}, el('thead', null, el('tr', null, fields.map(([title, number]) =>
        el('th', {scope: 'col', class: number ? 'md-num' : ''}, title)))), el('tbody', null, data)));
  }
  const directory='/assets/data/fund-positions/', available=new Map();
  async function retrieve(part) {
    if(!available.has(part))available.set(part,D.getJSON(directory+part+'.json').catch(error=>{available.delete(part);throw error;}));
    return available.get(part);
  }
  const safe=value=>typeof value==='string'&&/^\s*[+@=\-]/.test(value)?"'"+value:value;
  function download(name,rows){
    D.download('fynx-'+name+'.csv',D.csv(rows.map(r=>r.map(safe))));
  }
  function positions(report,symbol) {
    const box=el('div',null);
    async function load(){
      box.replaceChildren(note('Reading historical positions…'));
      try{
        const data=await retrieve(report.filing.at(-1));
        const {count,rows}=C.fundPositions(data,report);
        if(!rows.length){box.replaceChildren(note('No matched long positions in this edition. Check the original filing.'));return;}
        const weight=rows.reduce((sum,r)=>sum+r.weight,0);
        const exportRows=()=>download(symbol+'-holdings',[
          ['Class','Report date','Holding','Ticker as filed','Weight (%)','Source'],
          ...rows.map(r=>[symbol,report.date,r.name,r.symbol,r.weight,C.filingURL(report.cik,report.filing)])]);
        box.replaceChildren(el('b',null,'Largest reported long positions'),
          note('As of '+report.date+' · '+rows.length+' of '+count.toLocaleString('en-US')+' lines · '+D.num(weight,2)+'% of net assets.'),
          el('div',{class:'fc-lines'},rows.map(r=>el('div',null,el('span',null,r.name,r.symbol?el('small',null,r.symbol):null),el('b',null,D.num(r.weight,3)+'%')))),
          note('Long weights can exceed 100% with leverage. These historical lines omit short positions and may include several securities of one issuer.'),
          action('Download these holdings',exportRows));
      }catch{box.replaceChildren(note('Could not verify positions for this filing.'),action('Retry positions',load));}
    }
    box.append(action('Show top holdings',load));
    return box;
  }
  function etfInfo(r) {
    const panel=el('details',{class:'fc-fund'}), box=el('div');
    panel.append(el('summary',null,'Fund filings'),box);
    async function load(){
      box.replaceChildren(note('Matching the SEC share class…'));
      try{
        const source=await retrieve('index');
        if(!cache.index)cache.index=C.fundIndex(source);
        const report=cache.index.get(r.symbol);
        if(!report){
          box.replaceChildren(note('No unique SEC match for '+r.symbol+' in '+source.period+'. The fund may have changed tickers or filed under another form.'));return;
        }
        box.replaceChildren(el('b',null,report.name),
          note('SEC N-PORT · '+report.period+' · '+report.series+' · filed '+report.filed),
          note('Report date '+report.date+' · Net assets '+money(report.assets)+' · 3-month net flows '+money(report.flow)),
          note(r.symbol+' class · 3-month total return '+D.pct(report.classes[r.symbol])+'. Assets and flows cover the whole series. Check the issuer and class before comparing against current prices.'),
          D.link('SEC filing',report.url,true),' · ',D.link('Compare costs','/tools/fund-comparison'),positions(report,r.symbol));
      }catch{box.replaceChildren(note('The SEC fund directory is unavailable.'),action('Retry',load));}
    }
    panel.ontoggle=()=>{if(panel.open&&!box.childNodes.length)load();};
    return panel;
  }
  function fundName(r, q) {
    const ticker = r.tickers.find(t => q && t.includes(q.toUpperCase().trim())) || r.tickers[0];
    const url = C.filingURL(r.cik,r.filing);
    return el('details', {class: 'fc-fund'},
      el('summary', null, r.name, el('small', null, ticker, r.tickers.length > 1 ? ' · ' + r.tickers.length + ' classes' : '')),
      el('small', null, '3-month returns to ' + r.date),
      Object.values(r.classes).includes(null) ? el('small', null, 'A dash means three complete monthly returns were unavailable.') : null,
      el('div', {class: 'fc-classes'}, r.tickers.map(t => el('span', null, t + ' ', el('b', {class: tone(r.classes[t])}, D.pct(r.classes[t]))))),
      url?D.link('SEC filing', url, true):'Source unavailable', ' · ', D.link('Compare costs', '/tools/fund-comparison'),url?positions(r,ticker):null);
  }
  function mutual(source, top) {
    const rows = C.portfolios(source);
    const seen = new Set(), ambiguous = new Set();
    for (const r of rows) for (const ticker of r.tickers) {
      if (seen.has(ticker)) ambiguous.add(ticker);
      seen.add(ticker);
    }
    if (!rows.length) throw new Error('Missing portfolios');
    let page = 0;
    const reset = () => { page = 0; draw(); };
    const search = el('input', {type: 'search', placeholder: 'Ticker or fund name', maxlength: 80, oninput: reset});
    controls.append(el('label', null, el('span', null, 'Find a fund'), search));
    const toggle = action('Filters', () => {
      const shown = controls.classList.toggle('fc-expanded');
      toggle.setAttribute('aria-expanded', String(shown));
      toggle.textContent = shown ? 'Hide filters' : 'Filters';
      draw();
    });
    toggle.className = 'fc-toggle';
    toggle.setAttribute('aria-expanded', 'false');
    controls.className = 'md-tools fc-mutual';
    controls.append(toggle);
    const date = select('Report date', [['', 'All dates'], ...[...new Set(rows.map(r => r.date))].sort().reverse().map(d => [d, d])], reset);
    const size = select('Net assets', [[0, 'Any size'], [1e8, '$100M+'], [1e9, '$1B+'], [1e10, '$10B+'], [1e11, '$100B+']], reset);
    const trend = select('3-month flows', [['', 'Any direction'], ['in', 'Inflows'], ['out', 'Outflows']], reset);
    const returns = select('3-month class return', [['','Any return'],['0','Nonnegative'],['5','At least 5%'],['10','At least 10%'],['negative','Negative']], reset);
    const order = !top && select('Order by', [['assets', 'Assets ↓'], ['in', 'Net flows ↓'], ['out', 'Net flows ↑'], ['name', 'Name A–Z']], reset);
    controls.append(action('Reset', () => {
      search.value = '';
      for (const item of controls.querySelectorAll('select')) item.selectedIndex = 0;
      reset();
    }));
    status.textContent = 'SEC N-PORT · Historical filings, ' + source.period + ' · Ticker directory ' + source.directory +
      ' · ' + rows.length.toLocaleString('en-US') + ' portfolios. Open a name for share classes and returns.';
    function draw() {
      const query=search.value.trim().toUpperCase();
      const eligible=rows.filter(r=>!returns.value||r.tickers.some(t=>{
        if(query&&!r.name.toUpperCase().includes(query)&&!t.includes(query))return false;
        const v=r.classes[t];return finite(v)&&(returns.value==='negative'?v<0:v>=Number(returns.value));
      }));
      const hits = C.mutual(eligible, {top, date: date.value, search: search.value, size: Number(size.value), trend: trend.value, order: order?.value});
      const conflict = ambiguous.has(search.value.trim().toUpperCase());
      const filtered = [date.value, Number(size.value), trend.value, returns.value, order && order.value !== 'assets'].filter(Boolean).length;
      if (!controls.classList.contains('fc-expanded')) toggle.textContent = filtered ? 'Filters (' + filtered + ')' : 'Filters';
      const first = pageSize * page;
      const range = hits.length ? (first + 1) + '–' + Math.min(hits.length, first + pageSize) + ' of ' + hits.length.toLocaleString('en-US') : '0 matches';
      const heading = top ? 'Top 25 by reported net assets' : 'Mutual fund screener';
      const move = step => { page += step; draw(); out.querySelector('h2').focus(); };
      const exportRows=()=>download('mutual-funds',[
        ['Portfolio','Class','3-month return (%)','Series assets ($, repeated by class)','Series net flows ($, repeated by class)','Report date','SEC filing'],
        ...hits.flatMap(r=>r.tickers.map(t=>[r.name,t,r.classes[t],r.assets,r.flow,r.date,C.filingURL(r.cik,r.filing)]))]);
      out.replaceChildren(el('div', {class: 'md-pager'},
        el('h2', {tabindex: '-1'}, heading), el('p', {role: 'status'}, range),action('Download all matching portfolios',exportRows,!hits.length),
        hits.length > pageSize ? [action('Previous', () => move(-1), !page), action('Next', () => move(1), first + pageSize >= hits.length)] : []),
        ...(returns.value?[note('A portfolio qualifies when at least one matched class passes. The export includes all classes in each matching portfolio. Series assets and flows repeat for each class.')]:[]),
        ...(conflict ? [note('More than one portfolio reports this ticker in the directory. Check the name and source filing.')] : []),
        table(heading, [['#'], ['Portfolio'], ['Net assets', true], ['3-month flows', true], ['Report date']],
          hits.slice(first, first + pageSize).map((r, i) => el('tr', null, cell(first + i + 1), cell(fundName(r, search.value)), num(money(r.assets)), num(money(r.flow), r.flow), cell(r.date)))));
    }
    draw();
  }
  function etfs(data, strategy) {
    controls.className = 'md-tools';
    const rows = C.etfs(data);
    if (!rows.length) throw new Error('Missing ETF snapshot');
    const asOf = data.etfs.asOf;
    const age = Date.now() - Date.parse(asOf);
    const older = data.etfs.stale || data.stale || !(age >= -300000 && age <= 36 * 3600000);
    status.textContent = 'Nasdaq · Delayed prices · ' + D.stamp(asOf) + (older ? ' · Older snapshot' : '') +
      ' · ' + rows.length.toLocaleString('en-US') + ' ETFs in the feed. Missing changes are excluded from rankings.';
    const period = select('Price change', [['day', 'One day'], ['year', 'One year']], draw);
    const labels = {gold: 'Gold', oil: 'Oil', bonds: 'Bonds', dividend: 'Dividend', leveraged: 'Leveraged and inverse', international: 'International', covered: 'Covered call', crypto: 'Crypto'};
    const theme = !strategy && select('Theme', [['', 'All themes'], ...(data.etfThemes || []).map(id => [id, labels[id] || data.themes?.find(t => t.id === id)?.label || id])], draw);
    const group = strategy && select('Strategy', C.strategies.map(([name], i) => [i, name]), draw);
    const base = strategy && select('Benchmark fund', [['SPY', 'SPY · S&P 500'], ['QQQ', 'QQQ · Nasdaq-100'], ['IWM', 'IWM · Russell 2000'], ['AGG', 'AGG · US bonds']], draw);
    const search=!strategy&&el('input',{type:'search',placeholder:'Ticker or fund name',value:new URLSearchParams(location.search).get('ticker')?.slice(0,60)||'',maxlength:60,oninput:draw});
    if(search)controls.append(el('label',null,el('span',null,'Find an ETF'),search));
    function draw() {
      const [name, ids, explanation] = C.strategies[group?.value || 0];
      const query=search?search.value.trim().toUpperCase():'';
      const lookup=query?rows.filter(r=>r.symbol.includes(query)||r.name.toUpperCase().includes(query)).filter(r=>!theme.value||r.themes.includes(theme.value)):[];
      const hits = strategy ? C.compare(rows, ids, base.value, period.value) : query?
        lookup.sort((a,b)=>Number(b.symbol===query)-Number(a.symbol===query)||a.symbol.localeCompare(b.symbol)).slice(0,25):C.leaders(rows, period.value, theme.value);
      const heading = strategy ? name : query?'ETF matches · first 25':'Top 25 by ' + (period.value === 'day' ? 'daily' : 'one-year') + ' price change';
      const selected = [...new Set([base?.value, ...hits.map(r => r.symbol)])];
      const columns = [['ETF'], ['Price', true], ['Day', true], ['1 year', true]];
      if (strategy) columns.push(['Gap vs ' + base.value, true]);
      else columns.unshift(['#']);
      out.replaceChildren(el('div', {class: 'md-pager'}, el('h2', null, heading), el('p', {role: 'status'}, hits.length + ' funds'),
        strategy && hits.length ? link('Compare on chart →', selected) : null, D.link('Screen funds by risk and flows →','/screener?kind=etf')),
        ...(strategy ? [note(explanation + ' The gap is the fund’s price change minus the benchmark’s, in percentage points over ' + (period.value === 'day' ? 'one session.' : 'one year.'))] : []),
        table(heading, columns, hits.map((r, i) => el('tr', null,
          strategy ? null : cell(i + 1),
          cell(el('div', {class: 'fc-etf'},
            strategy ? link(r.symbol, [...new Set([r.symbol, base.value])])
              : el('a', {href: '/markets/trending?symbol=' + encodeURIComponent(r.symbol)}, r.symbol),
            el('small', null, r.name),etfInfo(r))),
          num(D.money(r.price)), num(D.pct(r.day), r.day), num(D.pct(r.year), r.year),
          strategy ? num(finite(r.gap) ? D.num(r.gap) + ' pp' : '—', r.gap) : null))));
    }
    draw();
  }
  function holdingSearch(id, previous) {
    let page = 0, request = 0, loaded = null, symbols = [];
    const intro = 'Find funds by one to five holding tickers. Search checks the ten largest reported long positions per series and uses only explicit ticker matches.';
    const search = el('input', {type: 'search', placeholder: 'AAPL, MSFT', maxlength: 60,
      spellcheck: 'false', autocomplete: 'off', value: previous[0] || ''});
    const submit = action('Find funds', run);
    const clear = () => {
      request++;
      symbols = [];
      submit.disabled = false;
      out.replaceChildren();
      status.textContent = intro;
    };
    search.oninput = clear;
    search.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); run(); } };
    controls.append(el('label', null, el('span', null, 'Holding tickers'), search));
    const reset = () => { page = 0; if (symbols.length) draw(); };
    const mode = select('Match', [['all','All tickers'],['any','Any ticker']], reset);
    if (previous[1] === 'any') mode.value = 'any';
    const date = select('Report date', [['','All dates']], reset);
    controls.append(submit, D.link('Check my portfolio overlap', '/tools/portfolio-tracker'));
    status.textContent = intro;
    async function run() {
      if (submit.disabled) return;
      clear();
      const query = [...new Set(search.value.toUpperCase().split(/[\s,]+/).filter(Boolean))];
      if (!query.length || query.length > 5 || query.some(t => !/^[A-Z][A-Z0-9.-]{0,9}$/.test(t))) {
        status.textContent = 'Enter one to five tickers separated by spaces or commas.';
        return;
      }
      const token = ++request;
      status.textContent = 'Reading SEC N-PORT filings…';
      submit.disabled = true;
      try {
        if (!loaded) {
          const [source, ...parts] = await Promise.all(['index',0,1,2,3,4,5,6,7,8,9].map(n => retrieve(String(n))));
          if (generation !== id || request !== token) return;
          const directory = C.fundIndex(source);
          loaded = {...C.holdingsIndex(directory, parts), period: source.period};
          const dates = [...new Set([...directory.values()].map(r => r.date))].sort().reverse();
          for (const day of dates) date.append(el('option', {value: day}, day));
          if (dates.includes(previous[2])) date.value = previous[2];
        }
        symbols = query;
        status.textContent = 'SEC N-PORT · ' + loaded.period + ' · ' + loaded.covered.toLocaleString('en-US') +
          ' of ' + loaded.size.toLocaleString('en-US') + ' series have a ticker among their ten largest reported long positions. ' +
          'Share classes count once per portfolio. Historical weights can exceed 100% with leverage. Missing tickers and smaller positions are excluded.';
        reset();
      } catch {
        if (generation !== id || request !== token) return;
        loaded = null;
        available.clear();
        status.textContent = 'Could not verify the complete set of SEC files. Select Find funds to retry.';
      } finally {
        if (generation === id && request === token) submit.disabled = false;
      }
    }
    function draw() {
      const hits = C.fundsHolding(loaded, symbols, mode.value, date.value);
      const first = page * pageSize, title = 'Funds reporting ' + symbols.join(mode.value === 'all' ? ' + ' : ' or ');
      const move = step => { page += step; draw(); out.querySelector('h2').focus(); };
      const exportRows = () => download('fund-holdings', [
        ['Portfolio', 'Series', 'Share classes', 'Holding', 'Ticker', 'Weight (%)', 'Report date', 'Filed', 'SEC filing'],
        ...hits.flatMap(({report:r, classes, positions}) => positions.map(p =>
          [r.name, r.series, classes.join(' '), p.name, p.symbol, p.weight, r.date, r.filed, r.url]))]);
      const rows = hits.slice(first, first + pageSize).map(({report:r, classes, positions:lines, weight}) => {
        const details = el('details', {class: 'fc-fund'},
          el('summary', null, r.name, el('small', null, classes.slice(0,3).join(' · '), classes.length > 3 ? ' + ' + (classes.length - 3) : '')),
          note('Series ' + r.series + ' · Classes ' + classes.join(', ') + ' · Filed ' + r.filed),
          lines.map(p => el('div', null, p.symbol + ' · ' + p.name + ' · ' + D.num(p.weight,3) + '%')),
          D.link('SEC filing', r.url, true), positions(r, classes[0]));
        return el('tr', null, cell(details), cell([...new Set(lines.map(p => p.symbol))].join(', ')),
          num(D.num(weight,3) + '%'), num(money(r.assets)), cell(r.date));
      });
      const count = hits.length ? (first + 1) + '–' + Math.min(first + pageSize, hits.length) + ' of ' + hits.length : '0 matches';
      out.replaceChildren(el('div', {class: 'md-pager'},
        el('h2', {tabindex: '-1'}, title), el('p', {role: 'status'}, count),
        hits.length ? action('Download matches', exportRows) : null,
        hits.length > pageSize ? el('div', {class: 'md-commands'}, action('Previous', () => move(-1), !page), action('Next', () => move(1), first + pageSize >= hits.length)) : null),
        hits.length ? note('Sorted by combined weight of the matched lines. Open a portfolio to verify the security names and source.') :
          note('No matching lines in this selection. Unlisted positions may still be held.'),
        ...(hits.length ? [table(title, [['Portfolio'], ['Matches'], ['Weight', true], ['Net assets', true], ['As of']], rows)] : []));
    }
    if (search.value) run();
  }
  async function open(refresh = false) {
    const id = ++generation, hash = tabs.find(a => a.hash === location.hash)?.hash || '#mutual';
    for (const a of tabs) if (a.hash === hash) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    const funds = hash.startsWith('#mutual'), key = funds ? 'mutual' : 'etfs';
    const previous = cache[key];
    if(refresh){available.clear();delete cache.index;}
    const selections = refresh ? [...controls.querySelectorAll('input,select')].map(n=>n.value) : [];
    const expanded = refresh && controls.classList.contains('fc-expanded');
    status.textContent = funds ? 'Reading SEC fund filings…' : 'Loading Nasdaq ETF prices…';
    controls.replaceChildren();
    controls.className = 'md-tools';
    out.replaceChildren();
    if (hash === '#holdings') {
      $('#fc-refresh').disabled = false;
      const ticker = (new URLSearchParams(location.search).get('holding') || '').trim().toUpperCase();
      if (!refresh && /^[A-Z][A-Z0-9.-]{0,9}$/.test(ticker)) selections.push(ticker);
      holdingSearch(id, selections);
      return;
    }
    $('#fc-refresh').disabled = true;
    function show(source) {
      controls.replaceChildren();
      if (funds) mutual(source, hash === '#mutual-top');
      else etfs(source, hash === '#strategies');
      if (expanded) controls.querySelector('.fc-toggle')?.click();
      if (selections.length) {
        const fields = [...controls.querySelectorAll('input,select')];
        fields.forEach((field,index) => {
          const value = selections[index];
          if (field.tagName === 'INPUT' || [...field.options].some(o=>o.value===value)) field.value = value;
        });
        fields.filter(n=>n.tagName==='SELECT').at(-1)?.dispatchEvent(new Event('change'));
      }
    }
    try {
      const source = !refresh && previous ? previous : await (funds ?
        D.getJSON('/assets/data/mutual-funds.json') : D.snapshot('terminal-data','scanner.json'));
      if (generation !== id) return;
      if (!funds && previous && Date.parse(previous.etfs.asOf) <= Date.now() &&
          !(Date.parse(source.etfs.asOf) >= Date.parse(previous.etfs.asOf))) throw Error('Older prices');
      show(source);
      cache[key] = source;
    } catch (_) {
      if (generation !== id) return;
      if (previous) {
        show(previous);
        status.textContent = 'Could not refresh. Showing the last available data. ' + status.textContent;
      } else {
        controls.replaceChildren();
        status.textContent = (funds ? 'SEC fund data' : 'ETF prices') + ' unavailable. Refresh to try again or open a source below.';
      }
    } finally {
      if (generation === id) $('#fc-refresh').disabled = false;
    }
  }
  window.addEventListener('hashchange', () => open());
  $('#fc-refresh').addEventListener('click', () => open(true));
  open();
})();
