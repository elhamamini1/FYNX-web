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
    'Profitable growth': {kind:'stock',f:{growthMin:10,marginMin:10},sort:['growth',-1],columns:['price','cap','growth','margin','ps','growthRank','sector']},
    'Above 200-day average': {kind:'stock',f:{ma200Min:0},sort:['ma200',-1],columns:['price','change','ma50','ma200','rsi']},
    'Dividend ETFs': {kind: 'etf', f: {theme: 'dividend'}, sort: ['year', -1]},
    'Bond ETFs': {kind: 'etf', f: {theme: 'bonds'}, sort: ['year', -1]}
  };
  const WATCH = 'fynx.market.stars.1', selected = new Set(), technical = Object.keys(C.TECHNICAL);
  const watchlist = () => {
    const list = D.store.get(WATCH, []);
    return new Set(Array.isArray(list) ? list.filter(s => typeof s === 'string') : []);
  };
  const action = (label, onclick, extra = {}) => el('button', {type:'button', class:'secondary', onclick, ...extra}, label);
  const select = (name,label,choices) => el('label',null,label,el('select',{name},choices.map(([value,title])=>el('option',{value},title))));
  const ranges = items => el('div',{class:'filter-grid'},Object.entries(items).flatMap(([field,title])=>
    ['Min','Max'].map(edge=>el('label',null,title+(edge==='Min'?', at least':', at most'),
      el('input',{name:field+edge,type:'number',step:'any',inputmode:'decimal'})))));
  const extra = (title,...controls) => el('details',{class:'method-details'},el('summary',null,title),...controls);
  const groups = extra('Industry, country and trading activity',
    el('div',{class:'filter-grid'},select('industry','Industry',[['','All industries']]),select('country','Country',[['','All countries']])), ranges(C.LISTING));
  groups.dataset.for='stock';
  const moreFacts = extra('Valuation, profitability and sector ranks',
    el('p',null,'Price ratios pair the Nasdaq market value with annual SEC figures. Earnings yield divides net income by market value. Profit / ending equity uses year-end book value. $M means millions of US dollars.'),
    el('p',null,'Percentiles rank US listings within each Nasdaq sector before filtering, on a 0–100 scale. Ties share their average rank. At least five reported values are needed.'),ranges(C.ANNUAL));
  moreFacts.dataset.for='stock';
  const tech = extra('Historical performance and technical indicators',
    el('p',null,'Yahoo Finance daily closes cover a subset of listings. SMA shows the distance from a simple moving average. RSI uses 14 sessions and Wilder smoothing. A filter excludes missing data.'), ranges(C.TECHNICAL));
  const fund = extra('Fund size, flows and share-class returns',
    el('p',null,'Historical SEC N-PORT reports. Assets and net flows describe the whole series, which can include several classes. Returns apply only to the selected ETF class.'),ranges(C.FUND));
  const risk = extra('ETF risk against SPY',
    el('p',null,'Uses 126 shared sessions of price returns. Volatility and tracking error use annualized daily sample deviations. Dividends and fees are excluded. A missing or stale history is left out.'), ranges(C.ETF_RISK));
  fund.dataset.for=risk.dataset.for='etf';fund.hidden=risk.hidden=true;
  $('#screen-facts').before(groups);
  $('#screen-facts').after(moreFacts, fund, tech, risk);
  form.querySelector('.strategy-inputs').append(select('universe','Universe',[['','All listings'],['stars','My market watchlist']]));
  const options = extra('Choose result columns',el('p',null,'Save a screen to keep this layout with your filters.'));
  const columnList = el('div',{class:'filter-grid'});
  options.append(columnList,action('Restore default columns',()=>{custom=null;showColumns();run();}));
  const toolbar = el('div',{class:'actions'}), message=el('p',{role:'status',class:'small muted'});
  status.before(options);
  status.after(toolbar,message);
  let custom=null, snapshot=null, loading=null, sequence=0, usingHistory=false, applied={}, etfHistory=null, fundData=null, usingFunds=false;
  function showColumns() {
    const all=columns(), enabled=selectedColumns().map(c=>c.id);
    columnList.replaceChildren(...all.slice(1).map(c=>{
      const box=el('input',{type:'checkbox',checked:enabled.includes(c.id),value:c.id});
      box.onchange=()=>{
        custom=[...columnList.querySelectorAll('input:checked')].map(n=>n.value);
        if(kind==='etf' && custom.some(k=>Object.hasOwn(C.FUND,k)))columnList.querySelector('[value="reportDate"]').checked=true;
        run();
      };
      return el('label',{class:'check-label'},box,c.label);
    }));
  }
  function visible() {
    if(custom)return custom;
    return kind==='etf'?['price','change','year']:
      ['price','change','cap',...(facts?['growth','margin','pe','debtEquity','yield']:['volume']),'sector'];
  }
  function selectedColumns() {
    const ids=new Set(visible());
    if(kind==='etf'&&Object.keys(C.FUND).some(k=>ids.has(k)))ids.add('reportDate');
    return columns().filter(c=>c.id==='symbol'||ids.has(c.id));
  }
  function exportMatches(cols) {
    const stock=kind==='stock', source=stock?scan.stocks:scan.etfs;
    const clean=v=>typeof v==='string' && /^\s*[=+@-]/.test(v)?"'"+v:v;
    const rows=[['Ticker','Name',...cols.slice(1).map(c=>c.label),'Source','Quote timestamp','SEC annual year','SEC retrieved','Yahoo history through','N-PORT filing'],
      ...hits.map(r=>[r.symbol,r.name,...cols.slice(1).map(c=>r[c.id]),
        (stock?scan.sources?.stocks:scan.sources?.etfs)||'Nasdaq',source.asOf,
        r.facts?facts.year:null,r.facts?facts.generatedAt:null,usingHistory?(stock?snapshot:etfHistory).dates.at(-1):null,usingFunds?fundData.bySymbol.get(r.symbol)?.url:null])];
    D.download('fynx-'+kind+'-screen.csv',D.csv(rows.map(r=>r.map(clean))));
  }
  function actions(cols) {
    const symbols=[...selected];
    const target='/markets/compare?symbols='+encodeURIComponent(symbols.join(','));
    const compare=el('a',{href:target},'Compare prices →');
    const annual=el('a',{href:target+'&metric=revenue'},'Compare financials →');
    const watch=action('Add selected to watchlist',()=>{
      const stars=watchlist();
      symbols.forEach(symbol=>stars.add(symbol));
      message.textContent=D.store.set(WATCH,[...stars])?'Saved in My market watchlist on this device.':'This browser blocked saving.';
    });
    const clear=action('Clear selection',()=>{selected.clear();draw();});
    toolbar.replaceChildren(action('Download matches as CSV',()=>exportMatches(cols),{disabled:!hits.length}),
      el('span',{class:'small muted'},symbols.length+' of 6 selected'),
      ...(symbols.length?[compare,...(kind==='stock'?[annual]:[]),watch,clear]:[]),
      el('a',{href:'/markets/watchlist'},'My market watchlist →'),
      ...(kind==='stock'?[el('a',{href:'/terminal#scatter'},'Terminal scatter plot →')]:[]));
  }
  function toggle(r,box) {
    if(box.checked && selected.size>=6){box.checked=false;message.textContent='Remove one symbol before selecting another.';return;}
    if(box.checked)selected.add(r.symbol);else selected.delete(r.symbol);
    message.textContent='';actions(selectedColumns());
  }
  function rowName(r,href) {
    const box=el('input',{type:'checkbox','aria-label':'Select '+r.symbol,checked:selected.has(r.symbol)});
    box.onchange=()=>toggle(r,box);
    return el('span',null,box,' ',el('a',{href},r.symbol),el('small',null,r.name),
      r.kind==='stock'?el('a',{href:'/markets/compare?symbols='+encodeURIComponent(r.symbol)+'&metric=revenue'},'Financial history →'):el('a',{href:'/markets/funds?ticker='+encodeURIComponent(r.symbol)+'#etf-top'},'Fund filings →'),
      el('a',{href:'/paper-trading?kind='+kind+'&symbol='+encodeURIComponent(r.symbol),'aria-label':'Practice trading '+r.symbol},'Practice ↗'));
  }
  const read = () => { const f = {}; for (const e of form.elements) { if (!e.name || e.value === '') continue; if (e.type === 'number') { const n = Number(e.value); if (finite(n)) f[e.name] = n; } else f[e.name] = e.value; } return f; };
  function write(f) {
    for(const e of form.elements)if(e.name){
      const value=f[e.name]??'';
      if(e.tagName==='SELECT'){
        e.querySelectorAll('[data-missing]').forEach(o=>o.remove());
        if(value&&![...e.options].some(o=>o.value===value))e.append(el('option',{value,'data-missing':true},value+' (unavailable)'));
      }
      e.value=value;
    }
  }
  function setKind(k) {
    if(kind!==k)custom=null;
    kind = k;
    for (const b of document.querySelectorAll('[data-kind]')) b.setAttribute('aria-pressed', String(b.dataset.kind === k));
    for (const n of form.querySelectorAll('[data-for]')) { n.hidden = n.dataset.for !== k; if (n.hidden) n.querySelectorAll('input,select').forEach(i => { i.value = ''; }); }
    moreFacts.hidden = k !== 'stock' || !facts;
    $('#screen-facts').hidden = k !== 'stock' || !facts;
    $('#screen-nofacts').hidden = k !== 'stock' || !!facts || !scan;
    const labels = Object.fromEntries((scan?.themes || []).map(t => [t.id, t.label])), extra = {gold: 'Gold', oil: 'Oil', bonds: 'Bonds', dividend: 'Dividend', leveraged: 'Leveraged and inverse', international: 'International', covered: 'Covered call'};
    form.elements.theme.replaceChildren(el('option', {value: ''}, 'Any theme'), ...((k === 'stock' ? (scan?.themes || []).map(t => t.id) : scan?.etfThemes || []).map(id => el('option', {value: id}, labels[id] || extra[id] || id))));
    showColumns();
  }
  function columns() {
    const c = (id, label, cell, tone) => ({id, label, num: true, cell, tone});
    const label = (id,title) => ({id,label:title,cell:r=>r[id]||'—'});
    const stock=kind==='stock';
    const base=[{id:'symbol',label:stock?'Company':'Fund',cell:r=>rowName(r,
      (stock?'/tools/research-score?symbol=':'/tools/symbol-news?symbol=')+encodeURIComponent(r.symbol))},
      c('price','Price ($)',r=>D.price(r.price)),c('change','Day (%)',r=>D.pct(r.change),r=>D.tone(r.change))];
    const technicals=Object.entries(C.TECHNICAL).map(([k,l])=>c(k,l,r=>k==='rsi'?D.num(r[k],1):D.pct(r[k])));
    if(!stock)return [...base,c('year','1 year (%)',r=>D.pct(r.year),r=>D.tone(r.year)),...technicals,
      ...Object.entries({...C.ETF_RISK,...C.FUND}).map(([k,l])=>c(k,l,r=>l.includes('(%)')?D.pct(r[k]):D.num(r[k],2))),label('reportDate','SEC report date')];
    const annual=facts?[
      c('growth','Revenue growth (%)',r=>D.pct(r.growth,1)),c('margin','Net margin (%)',r=>D.pct(r.margin,1)),
      c('pe','P/E',r=>D.num(r.pe,1)),c('debtEquity','Debt / equity',r=>D.num(r.debtEquity)),
      c('yield','Dividend yield (%)',r=>D.pct(r.yield,1).replace('+','')),
      ...Object.entries(C.ANNUAL).map(([k,l])=>c(k,l,r=>l.includes('(%)')?D.pct(r[k]):D.num(r[k],2)))
    ]:[];
    return [...base,c('cap','Market value ($)',r=>finite(r.cap)?'$'+D.compact(r.cap):'—'),
      c('volume','Volume',r=>D.compact(r.volume)),c('ipo','IPO year',r=>r.ipo||'—'),
      label('sector','Sector'),label('industry','Industry'),label('country','Country'),...annual,...technicals];
  }
  function stamp(iso,stale,hours) {
    const age = Date.now() - Date.parse(iso);
    if (!finite(age) || age < -300000) return 'time unavailable';
    return D.stamp(iso) + (stale || age > hours*3600000 ? ' (older snapshot)' : '');
  }
  function draw(focus) {
    const cols = selectedColumns(), rows = hits.slice(0, shown), t = D.table('Screener results', cols, rows);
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
    if(stock && facts)status.textContent+=' SEC annual figures for '+facts.year+' retrieved '+stamp(facts.generatedAt,facts.stale,72)+'.';
    if(usingHistory){
      const history=stock?snapshot:etfHistory;
      status.textContent+=' Yahoo Finance history through '+history.dates.at(-1)+(history.stale || Date.now()-Date.parse(history.dates.at(-1))>4*864e5?' (older snapshot).':'.');
    }
    if(usingFunds)status.textContent+=' Historical SEC N-PORT filings · '+fundData.period+'. Open Fund filings for the original report.';
    actions(cols);
    if (focus) out.querySelector(`[data-sort="${focus}"]`)?.focus();
  }
  async function run() {
    if(!scan)return;
    const runID=++sequence;
    selected.clear();toolbar.replaceChildren();message.textContent='';hits=[];status.textContent='';
    if(!(kind==='stock'?scan.stocks:scan.etfs)?.rows?.length){
      out.replaceChildren(D.failed(kind==='stock'?'The stock snapshot':'The ETF snapshot',load));return;
    }
    const invalid=[...form.elements].find(e=>e.validity?.badInput);
    if(invalid){
      const panel=invalid.closest('details');if(panel)panel.open=true;
      invalid.focus();out.replaceChildren(D.empty('Check the filter','Enter a number or clear this filter.'));return;
    }
    if(form.querySelector('option[data-missing]:checked')){
      out.replaceChildren(D.empty('Saved filter unavailable','A saved value has left the current feed. Choose a new value or clear these filters.'));return;
    }
    applied=read();
    const fields=C.RANGES.filter(k=>finite(applied[k+'Min'])||finite(applied[k+'Max']));
    const active=fields.map(k=>k==='marketM'?'cap':k);
    if(active.some(k=>!visible().includes(k))){custom=[...new Set([...visible(),...active])];showColumns();}
    const range=C.RANGES.find(k=>applied[k+'Min']>applied[k+'Max']);
    if(range) {
      const input=form.elements[range+'Min'];
      input.closest('details').open=true;input.focus();
      out.replaceChildren(D.empty('Check the range',input.parentElement.textContent.split(', at least')[0]+' has a minimum greater than the maximum.'));return;
    }
    if(!facts && fields.some(k=>Object.hasOwn(C.ANNUAL,k)||['growth','margin','pe','debtEquity','yield'].includes(k))) {
      out.replaceChildren(D.failed('Annual SEC figures for this screen',load));return;
    }
    if(!selectedColumns().some(c=>c.id===key)){key=selectedColumns()[1]?.id||'symbol';dir=key==='symbol'?1:-1;}
    const needs=k=>fields.includes(k)||visible().includes(k);
    usingHistory=[...technical,...Object.keys(C.ETF_RISK)].some(needs);
    usingFunds=kind==='etf'&&[...Object.keys(C.FUND),'reportDate'].some(needs);
    if(usingFunds&&!fundData){
      out.replaceChildren(D.loading('Reading reported fund data…'));
      try{
        await import('./fund-calendar-core.js?v=20261229-investor-1');
        const source=await D.getJSON('/assets/data/fund-positions/index.json');
        fundData={period:source.period,bySymbol:window.FynxFundCalendar.fundIndex(source)};
      }catch{
        if(runID===sequence)out.replaceChildren(D.failed('SEC fund data',run));return;
      }
    }
    if(runID!==sequence)return;
    if(usingHistory&&kind==='etf'&&!etfHistory) {
      out.replaceChildren(D.loading('Checking fund history…'));
      try {
        await import('./index-lab-core.js?v=20261228-research-1');
        const h=await D.snapshot('terminal-data','markets.json'), catalog=window.FynxIndexLab.catalog(null,h);
        const dates=[...catalog.get('SPY').prices.keys()].sort();
        etfHistory={catalog,dates,stale:h.stale||catalog.get('SPY').stale};
      }catch{
        if(runID===sequence)out.replaceChildren(D.failed('ETF price history',run));return;
      }
    }
    if(runID!==sequence)return;
    if(usingHistory&&kind==='stock'&&!snapshot) {
      out.replaceChildren(D.loading('Checking price history…'));
      try {
        loading??=D.snapshot('market-discovery-data','history.json').finally(()=>{loading=null;});
        const h=await loading;
        if(!Array.isArray(h?.dates)||!h.dates.length||!h.prices||!window.FynxDiscoveryCore)throw Error('No history');
        snapshot=h;
      }catch {
        if(runID===sequence)out.replaceChildren(D.failed('Price history for this screen',run));
        return;
      }
    }
    if(runID!==sequence)return;
    let rows=kind==='stock'?C.stocks(scan,facts):C.etfs(scan);
    if(kind==='stock'&&facts)C.sectorRanks(rows);
    if(applied.universe==='stars'){
      const stars=watchlist();rows=rows.filter(r=>stars.has(r.symbol));
    }
    if(usingHistory)for(const r of rows){
      let prices;
      if(kind==='etf'){
        const {prices:values,...risk}=C.etfHistory(r,etfHistory.catalog,window.FynxIndexLab);
        prices=values;Object.assign(r,risk);
      } else prices=snapshot.prices[r.symbol.replace('.','-')];
      if(!Array.isArray(prices)||prices.length!==(kind==='stock'?snapshot:etfHistory).dates.length)continue;
      const values=window.FynxDiscoveryCore.technical(prices);
      for(const field of technical)r[field]=values[field];
    }
    if(usingFunds)for(const r of rows) {
      const report=fundData.bySymbol.get(r.symbol);
      if(report)Object.assign(r,{reportDate:report.date,fundAssets:report.assets/1e6,fundFlow:finite(report.flow)?report.flow/1e6:null,fundReturn:report.classes[r.symbol]});
    }
    shown=PAGE;hits=C.sort(C.filter(rows,applied),key,dir);draw();
  }
  function savedFilters(){
    const list=D.store.get(KEY,[]);
    return Array.isArray(list)?list.filter(item=>typeof item?.name==='string'&&item.f&&typeof item.f==='object'):[];
  }
  function listSaved() {
    const list = savedFilters();
    saved.replaceChildren(...list.map((s, i) => el('span', {class: 'chip'}, el('button', {type: 'button', style: 'font-size:11px;color:inherit', onclick: () => apply(s)}, s.name), el('button', {type: 'button', 'aria-label': 'Delete saved screen ' + s.name, onclick: () => { list.splice(i, 1); D.store.set(KEY, list); listSaved(); }}, '×'))));
  }
  function apply(s) {
    if(!scan)return;
    setKind(s.kind==='etf'?'etf':'stock');write(s.f||{});
    custom=Array.isArray(s.columns)?s.columns:null;
    showColumns();
    [key,dir]=Array.isArray(s.sort)?s.sort:['cap',-1];
    for(const panel of form.querySelectorAll('details'))panel.open=[...panel.querySelectorAll('input,select')].some(n=>n.value!=='');
    run();
  }
  form.addEventListener('submit', e => { e.preventDefault(); run(); });
  form.addEventListener('reset', () => setTimeout(()=>{custom=null;key=kind==='stock'?'cap':'year';dir=-1;showColumns();run();}));
  for (const b of document.querySelectorAll('[data-kind]')) b.addEventListener('click', () => { setKind(b.dataset.kind); key = b.dataset.kind === 'etf' ? 'year' : 'cap'; dir = -1; run(); });
  for (const name of Object.keys(PRESETS)) $('#screen-presets').append(el('button', {type: 'button', class: 'secondary', onclick: () => scan && apply(PRESETS[name])}, name));
  $('#screen-save').addEventListener('click', () => {
    const input = $('#screen-name'), name = input.value.trim().slice(0, 40); if (!name) { input.focus(); $('#screen-save-status').textContent = 'Give this screen a name first.'; return; }
    const list = savedFilters().filter(s => s.name !== name); list.push({name, kind, f: read(), sort: [key, dir], columns:custom});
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
      for(const [field,i] of [['sector',6],['industry',7],['country',8]]) {
        const picker=form.elements[field];
        while(picker.options.length>1)picker.remove(1);
        picker.append(...[...new Set((s.stocks?.rows||[]).map(r=>r[i]).filter(Boolean))].sort().map(x=>el('option',{value:x},x)));
      }
      if (facts) $('#screen-facts-note').textContent = `Annual figures for ${facts.year} from SEC filings, retrieved ${stamp(facts.generatedAt,facts.stale,72)}.`;
      setKind(kind);
      if (!initial) { write(prior); run(); return; }
      // Only select values that are present in the provider's current snapshot.
      const query = new URLSearchParams(location.search);
      if(query.get('kind')==='etf'){setKind('etf');key='year';}
      for (const field of (kind==='etf'?['theme']:['theme', 'cap'])) {
        const value = query.get(field), select = form.elements[field];
        if (value && Array.from(select.options).some(option => option.value === value)) select.value = value;
      }
      run();
    } catch (_) { status.textContent = ''; out.replaceChildren(D.failed('The market snapshot', load)); }
  }
  form.elements.cap.append(...C.CAPS.map(c => el('option', {value: c[0]}, c[1])));
  listSaved(); load();
})();
