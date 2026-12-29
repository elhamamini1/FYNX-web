(() => {
  'use strict';
  const {D, el, finite, div, p, btn, link, field, get, set, select, tools, amount, pct, note, csv,
    table, spark, boot, page, host} = window.FynxDiscovery;
  if (page !== 'stock-lists') return;
  const groups = {
    'Leaders':['leaders','sector','large','long','ipo','seven'],
    'Patterns':['breakouts','near','relative','swings'],
    'Movers':['pre','post','short','revisions'],
    'Review':['weekly','changes','spotlight']
  };
  const extended = ['extended','price','base','at'];
  const screens = {
    leaders:['Momentum leaders','Up to 50 listings with the strongest positive price returns over 63 sessions.', ['quarter','last','day','week','sector']],
    sector:['Sector leaders','The three largest positive 63-session returns in each Nasdaq sector.', ['sector','quarter','last','week','cap']],
    large:['Large-cap leaders','The top 20 positive 63-session returns among listings worth at least $10 billion.', ['quarter','cap','last','week','sector']],
    long:['Long-term leaders','The 50 strongest positive 200-session returns, with a positive 63-session change and a price above the 200-session average.', ['long','ma200','quarter','last','sector']],
    ipo:['Recent IPO leaders','The 25 largest positive session changes among listings with an IPO year in the latest Nasdaq snapshot year or the year before.', ['change','quote','ipo','volume','cap']],
    seven:['Magnificent Seven','Seven widely followed companies by market value. Alphabet is represented by its Class A shares.', ['cap','quote','change','week','quarter']],
    breakouts:['Breakouts','Stocks trading above the highest price of the previous 20 daily observations, sorted by how far they cleared it.', ['gap','last','high','day','week']],
    near:['Near a breakout','Stocks at or up to 2% below the prior 20-session high, closest first.', ['gap','last','high','day','week']],
    relative:['Relative strength highs','The stock-to-basket price ratio is above its previous 63 observations. The chart shows the ratio and the change column measures its rise.', ['excess','quarter','last','week']],
    swings:['Swing pullbacks','Stocks up over 63 sessions and above their 50-session average, down over five sessions and more than 2% to 8% below the prior 20-session high.', ['quarter','week','gap','ma50','last']],
    pre:['Premarket movers','Last available premarket bar versus the preceding session’s final regular five-minute bar, largest absolute change first.', extended],
    post:['After-hours movers','Last available after-hours bar versus the same day’s final regular five-minute bar, largest absolute change first.', extended],
    short:['Most shorted stocks','Yahoo Finance ranks listings by short interest as a share of outstanding shares. The first 100 ranks are matched to Nasdaq listings. Settlement dates and percentages are absent from this feed.', ['rank','quote','change','volume','sector']],
    revisions:['Earnings estimate revisions','Compare the first and latest Nasdaq earnings forecasts observed for the same fiscal quarter. Select a ticker for the dated EPS history.', ['delta','epsForecast','initial','firstSeen','fiscalQuarter','date','estimates']],
    weekly:['Weekly review','All matched listings ranked by the size of their price change over five sessions, in either direction.', ['week','last','day','quarter','sector']],
    changes:['List changes','Entries and exits from the top 50 positive 63-session returns since five sessions ago. Both rankings require the same 69 consecutive prices.', ['action','quarter','previous','week','last']],
    spotlight:['Stock spotlight','The momentum leader with the highest estimated trading value in the Nasdaq snapshot. Trading value is its quoted price multiplied by volume.', ['traded','volume','quote','quarter','week']]
  };
  const labels = {
    last:'Price', day:'Day', week:'5 sessions', quarter:'63 sessions', long:'200 sessions',
    cap:'Market cap', sector:'Sector', ipo:'IPO year', high:'Prior high', gap:'vs. high',
    excess:'Ratio change', ma50:'vs. MA 50', ma200:'vs. MA 200', previous:'Prior 63 sessions',
    action:'Change', traded:'Est. value', volume:'Volume', quote:'Nasdaq price', change:'Day',
    extended:'Move', price:'Extended', base:'Regular', at:'Bar start · ET', rank:'Source rank',
    date:'Est. report', initial:'First EPS', firstSeen:'First seen · UTC', epsForecast:'Latest EPS',
    delta:'EPS change', fiscalQuarter:'Quarter', estimates:'Estimates'
  };
  const times = new Intl.DateTimeFormat('en-US', {hour:'numeric', minute:'2-digit', timeZone:'America/New_York'});
  const textFields = ['sector','action','at','date','firstSeen','fiscalQuarter'];
  function value(r, key) {
    const v = r[key];
    if (v == null) return '—';
    if (key === 'at') return times.format(new Date(v));
    if (key === 'firstSeen') return v.slice(0,10);
    if (textFields.includes(key) || ['ipo','estimates','rank'].includes(key)) return String(v);
    if (['high','last','price','base','quote'].includes(key)) return '$' + D.price(v);
    if (['initial','epsForecast','delta'].includes(key)) return D.money(v);
    if (['cap','traded'].includes(key)) return amount(v);
    if (key === 'volume') return D.compact(v,2);
    return pct(v);
  }
  function research(r) {
    const symbol = encodeURIComponent(r.symbol);
    // Without a dated series the comparison would show only the benchmark.
    const chart = finite(r.week) ? link('Compare','/markets/compare?symbols='+symbol+',SPY')
      : link('Chart','/markets/compare?chart='+symbol);
    return tools(chart,
      link('News','/tools/symbol-news?q='+symbol), link('Filings','/markets/filings?symbol='+symbol));
  }

  function revisionHistory(row, feed, host, trigger) {
    const name = row.symbol + ' · ' + row.fiscalQuarter + ' EPS history';
    const rows = row.observations.map(([at, eps, count, date], i, points) => ({
      at, eps, count, date, delta:i ? +(eps - points[i-1][1]).toFixed(4) : null
    })).reverse();
    const close = btn('Close history', () => {
      host.replaceChildren();
      trigger?.focus();
    });
    const download = btn('Export history', () => csv('eps-history-' + row.symbol, [
      ['Ticker','Fiscal quarter','Observed UTC','Forecast EPS USD','Change from prior observation USD','Estimates','Est. report','Source'],
      ...rows.map(r => [row.symbol,row.fiscalQuarter,r.at,r.eps,r.delta,r.count,r.date,feed.source])
    ]));
    host.replaceChildren(div('md-between',el('h3',null,name),tools(
      link('Reported results','/earnings?symbol='+encodeURIComponent(row.symbol)),
      link('Market profile','/markets/trending?symbol='+encodeURIComponent(row.symbol)),download,close)),
      p('Each change compares consecutive observations, even when dates are missing. The first and up to 47 newer observations are retained. Dashes indicate unavailable fields.'),
      table([
        {label:'Observed · UTC',show:r=>new Date(r.at).toISOString().slice(0,16).replace('T',' ')},
        {label:'Forecast EPS',num:true,show:r=>D.money(r.eps)},
        {label:'Change',num:true,show:r=>el('span',{class:r.delta>0?'md-up':r.delta<0?'md-down':''},D.money(r.delta))},
        {label:'Estimates',num:true,show:r=>r.count ?? '—'},
        {label:'Est. report',show:r=>r.date || '—'}
      ],rows,name));
    if (trigger) host.focus();
  }

  boot(async () => {
    const [scan, history] = await Promise.all([
      D.snapshot('terminal-data','scanner.json'),
      D.snapshot('market-discovery-data','history.json').catch(() => null)
    ]);
    if (!scan?.stocks?.rows?.length || !scan.stocks.asOf) throw Error('Missing stock snapshot');
    const lists = {...history?.lists};
    const sources = ['pre','post','short','revisions'];
    if (sources.some(k => !lists[k])) {
      const old = await D.getJSON('/assets/data/stock-lists.json',5000).catch(() => null);
      for (const k of sources) if (!lists[k] && old?.[k]) lists[k] = {...old[k], fallback:true};
    }
    const data = window.FynxStockLists.screens(scan, {...history, lists});
    let mode = Object.hasOwn(screens,get('list')) ? get('list') : 'leaders';
    const picker = el('select', {onchange:() => choose(picker.value)});
    const tabs = el('div', {class:'md-tabs',role:'group','aria-label':'Stock list groups'});
    for (const [name, keys] of Object.entries(groups)) {
      tabs.append(btn(name, () => choose(keys[0]), '', {'aria-pressed':'false'}));
      picker.append(el('optgroup',{label:name},keys.map(k => el('option',{value:k},screens[k][0]))));
    }
    const find = el('input',{type:'search',placeholder:'Ticker', 'aria-label':'Search this list by ticker or name',maxlength:70,autocomplete:'off',oninput:()=>{clearSelection();draw();}});
    const filters = tools(), output = div('md-output md-compare'), summary = el('p',{role:'status',class:'md-meta'});
    let sector, direction;
    host.replaceChildren(tabs, filters, summary, output);
    // Only an explicit incoming symbol selects a row. Never publish typed search terms.
    let selected = get('symbol').toUpperCase().replace('-', '.');
    if (mode !== 'revisions' || !/^[A-Z]{1,5}([.][A-Z])?$/.test(selected)) selected = '';
    function clearSelection() { if (selected) { selected = ''; set({symbol:null}); } }
    function choose(next) {
      if (next !== mode) clearSelection();
      mode = next;
      set({list:mode});
      picker.value = mode;
      [...tabs.children].forEach((tab,i) => tab.setAttribute('aria-pressed',String(Object.values(groups)[i].includes(mode))));
      const sectors = [...new Set(data.lists[mode].map(r => r.sector))].sort();
      sector = select([['','All'], ...sectors], '', draw);
      direction = select([['','All estimates'],['up','Rising estimates'],['down','Falling estimates']], '', draw);
      find.value = selected;
      filters.replaceChildren(field('Stock list',picker), field('Search this list',find),field('Sector',sector));
      if (mode === 'revisions') filters.append(field('Revision',direction));
      filters.append(btn('Reset filters',()=>{find.value = sector.value = direction.value = ''; clearSelection(); draw(); find.focus();}));
      draw();
    }
    function draw() {
      const [title, rule, fields] = screens[mode];
      const query = find.value.trim().toUpperCase();
      const all = data.lists[mode];
      const rows = all.filter(r => (!sector.value || r.sector === sector.value) &&
        (selected ? r.symbol === selected : !query || (r.symbol+' '+r.name).toUpperCase().includes(query)) &&
        (!direction.value || (direction.value === 'up' ? r.delta > 0 : r.delta < 0)));
      const feed = lists[mode];
      const session = history?.dates?.at(-1);
      // Market value, quote and day change come from Nasdaq. Keep the seven
      // available when daily history is absent and mark missing returns.
      const sevenWithoutHistory = mode === 'seven' && !all.some(r => r.series?.length);
      const needsHistory = !sources.includes(mode) && mode !== 'ipo' && !sevenWithoutHistory;
      const stamps = div('md-stamps', note('Nasdaq · delayed · retrieved',scan.stocks.asOf,scan.stocks.stale));
      const stale = history?.stale || Date.now()-Date.parse(session)>4*864e5;
      if (needsHistory && session) stamps.append(el('span',{class:stale?'md-warn':''},
        'Yahoo Finance · '+data.matched.toLocaleString('en-US')+' prices through '+session+
        (stale?' · older snapshot':'')));
      if (feed) stamps.append(note(feed.source + (feed.date ? ' · session '+feed.date : '') +
        (feed.fallback ? ' · saved copy' : '') + ' · retrieved',feed.asOf,feed.stale || history?.stale,24));
      const heading = div('md-between',el('h2',null,title));
      output.replaceChildren(heading,el('p',null,rule),stamps);
      summary.textContent = 'Showing ' + rows.length + ' of ' + all.length + ' listings';
      if ((needsHistory && !data.matched) || (sources.includes(mode) && !feed) || (mode === 'relative' && !data.basketSize)) {
        summary.textContent = '';
        output.append(p('The data needed for this screen is unavailable. Refresh to retry or choose another list.','md-empty'));
        return;
      }
      if (sevenWithoutHistory) output.append(p('Yahoo Finance history is unavailable. Dashes mark missing returns.'));
      if (mode === 'relative') output.append(p('Benchmark · Equal initial weights across '+data.basketSize+
        ' covered S&P 500 listings with complete prices. The line measures relative performance against this basket.'));
      if (mode === 'short') output.append(link('Yahoo Finance screen ↗','https://finance.yahoo.com/markets/stocks/most-shorted/',true));
      if (mode === 'pre' || mode === 'post') {
        output.append(p('Coverage · '+all.length+' of 20 largest Nasdaq screener listings by value as of '+
          D.stamp(feed.selectedAt)+'. Only listings with both bars are shown. Extended hours can have thin trading.'));
      }
      let detail;
      if (mode === 'revisions') {
        detail = el('section',{class:'md-detail',tabindex:'-1','aria-label':'Estimate history'});
        const paired = all.filter(r => finite(r.delta)).length;
        const coverage = feed.expanded ? 'Includes additional companies with published EPS forecasts.' : 'This snapshot covers issuers worth $5B or more.';
        output.append(p(coverage + ' ' + paired + ' of ' + all.length + ' listings have at least two observations. Dates and estimate counts can change.'),
          link('Nasdaq calendar ↗','https://www.nasdaq.com/market-activity/earnings',true),detail);
        if (feed.missingDays?.length) output.append(p('Unavailable calendar dates · ' + feed.missingDays.join(', '),'md-warn'));
        if (selected && rows.length === 1) revisionHistory(rows[0],feed,detail);
      }
      if (!rows.length && selected) {
        output.append(p('No matching estimate for '+selected+' in this snapshot. Reset filters to see the covered listings.','md-empty'));
        return;
      }
      if (!rows.length) {
        output.append(p(all.length ? 'No matches for these filters. Reset filters to see the whole list.' :
          'No covered listings meet this rule in the latest available snapshot.','md-empty'));
        return;
      }
      if (mode === 'spotlight') {
        const r = rows[0], dates = history.dates.slice(-22);
        const series = r.series.map((v,i) => [dates[i],v]);
        const symbol = encodeURIComponent(r.symbol);
        output.append(div('md-between',el('h3',null,r.name+' · '+r.symbol),
          tools(link('Interactive chart','/markets/compare?chart='+symbol),
            link('Check fundamentals','/tools/research-score?symbol='+symbol),
            link('Earnings','/earnings?symbol='+symbol))),
          window.FynxDiscovery.chart([{name:r.symbol,data:series}],'USD','22 sessions for '+r.symbol));
      }
      const columns = [{key:'symbol',label:'Listing',show:r => div('md-name',
        mode === 'revisions' ? btn(r.symbol, e => revisionHistory(r,feed,detail,e.currentTarget),'md-ticker',{'aria-label':'View EPS history for '+r.symbol})
          : link(r.symbol,'/markets/trending?symbol='+encodeURIComponent(r.symbol)),el('small',null,r.name))},
        ...fields.map(key => ({key,label:labels[key],num:!textFields.includes(key),show:r => value(r,key)}))];
      if (needsHistory) columns.push({label:mode === 'relative' ? 'Relative line' : '22 sessions',
        show:r => spark((mode === 'relative' ? r.relative : r.series) || [])});
      columns.push({label:'Research',show:research});
      let sorted = rows;
      output.append(table(columns,rows,title,{onOrder:ordered => {sorted = ordered;}}));
      heading.append(btn('Export CSV',() => csv('stock-lists-'+mode, [
        ['Listing','Company',...fields.map(k => k === 'at' ? 'Bar start UTC' : labels[k]),'Nasdaq retrieved UTC',
          ...(needsHistory ? ['Yahoo Finance session'] : []),...(feed ? ['Source','Retrieved UTC'] : [])],
        ...sorted.map(r => [r.symbol,r.name,...fields.map(k => r[k]),scan.stocks.asOf,
          ...(needsHistory ? [session] : []),...(feed ? [feed.source,feed.asOf] : [])])
      ])));
    }
    choose(mode);
  });
})();
