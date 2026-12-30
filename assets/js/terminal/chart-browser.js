/* Index and watchlist views of the Studio grid. A snapshot ranks the whole list.
 * Longer histories are fetched only for the visible page. Never rank a universe
 * using the subset that happens to be on screen. */
(() => {
  'use strict';
  const finite = Number.isFinite, valid = x => finite(x) && x > 0;
  const PERIODS = ['MTD','1M','QTD','3M','6M','YTD','1Y','3Y','5Y','10Y'];
  function lastIndex(dates, predicate) {
    for (let i=dates.length-1;i>=0;i--) if (predicate(dates[i])) return i;
    return -1;
  }
  function startOf(dates, period) {
    if (!dates.length) return -1;
    const end = dates.at(-1), [y,m,d] = end.split('-').map(Number);
    const anchor = period === 'YTD' ? 0 : period === 'QTD' ? 3 * Math.floor((m - 1) / 3) : m - 1;
    if (period.endsWith('TD')) {
      const boundary = new Date(Date.UTC(y,anchor,1)).toISOString().slice(0,10);
      const i = lastIndex(dates,v => v < boundary);
      return i >= 0 && Date.parse(boundary) - Date.parse(dates[i]) <= 7 * 86400000 ? i : -1;
    }
    const month = m - 1 - parseInt(period,10) * (period.endsWith('Y') ? 12 : 1);
    const cutoff = Date.UTC(y,month,Math.min(d, new Date(Date.UTC(y,month + 1,0)).getUTCDate()));
    // A year of daily bars can start one session after the calendar anniversary.
    const i = lastIndex(dates,v => Date.parse(v) <= cutoff);
    return Math.abs(Date.parse(dates[Math.max(i,0)]) - cutoff) <= 7 * 86400000 ? Math.max(i,0) : -1;
  }
  function average(prices,n) {
    if (!n) return [];
    let sum = 0, count = 0;
    return prices.map((p,i) => {
      if (valid(p)) { sum += p; count++; }
      if (i >= n && valid(prices[i-n])) { sum -= prices[i-n]; count--; }
      return count === n ? sum / n : null;
    });
  }
  function change(p,i) {
    return i >= 0 && i < p.length - 1 && valid(p[i]) && valid(p.at(-1)) ? (p.at(-1) / p[i] - 1) * 100 : null;
  }
  function prepare(doc,eq,scan,technical) {
    const starts = Object.fromEntries(PERIODS.slice(0,7).map(p => [p,startOf(doc.dates,p)]));
    const rows = new Map();
    for (const [sym,p] of Object.entries(doc.prices)) {
      const meta = eq?.info?.[sym], screen = scan.get(sym);
      const t = technical(p);
      const row = {sym,p, name:meta?.n || screen?.name || sym, sector:meta?.sec || screen?.sector || 'Unclassified',
        industry:meta?.ind || screen?.industry || '', ...t};
      for (const [key,start] of Object.entries(starts)) row[key] = change(p,start);
      rows.set(sym,row);
    }
    return {rows,starts};
  }
  function rank(items,field,asc) {
    return items.slice().sort((a,b) => {
      const x = a[field], y = b[field], tie = a.sym.localeCompare(b.sym);
      if (field === 'sym') return asc ? tie : -tie;
      if (!finite(x) || !finite(y)) return Number(finite(y)) - Number(finite(x)) || tie;
      return (asc ? x-y : y-x) || tie;
    });
  }
  function longHistory(feed,syms,period) {
    if (!(feed?.series instanceof Map)) return null;
    const series = syms.map(s => feed.series.get(s)).filter(m => m instanceof Map);
    const dates = [...new Set(series.flatMap(m => [...m.keys()].filter(v => /^\d{4}-\d\d-\d\d$/.test(v) && finite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v)))].sort();
    const start = startOf(dates,period);
    if (start < 0 || start >= dates.length - 1) return null;
    const prices = new Map(syms.map(sym => [sym,dates.map(d => {
      const p = feed.series.get(sym)?.get?.(d);
      return valid(p) ? p : null;
    })]));
    return {dates,prices,start};
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {startOf,average,change,prepare,rank,longHistory};
    return;
  }
  (window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T,PG) => {
    if (!PG || !T.ProDesk || !T.Studio || !T.loadDiscoveryHistory || !window.FynxDiscoveryCore) return;
    const {el,btn,svg,signed,tone,fmt,Studio:X,ProDesk:K} = T;
    const indices = [['ndx','Nasdaq-100'],['sp500','S&P 500'],['dow','Dow 30'],['all','All covered stocks']];
    const themes = {
      returns: ['day','week','MTD','1M','QTD','3M','6M','YTD','1Y'],
      trend: ['day','week','1M','3M','ma50','ma200','rsi'],
      ratios: ['pe','ps','pb','growth','netMargin','roe','yield']
    };
    const labels = {day:'1D',week:'1W',ma50:'vs SMA 50',ma200:'vs SMA 200',rsi:'RSI 14',pe:'P/E',ps:'P/S',pb:'P/B',growth:'Sales growth',netMargin:'Net margin',roe:'ROE',yield:'Div. yield'};
    const pct = n => signed(n,2,'%');
    const px = n => finite(n) ? fmt(n,2) : '—';
    const multiple = key => ['pe','ps','pb'].includes(key);
    const safeSymbol = v => String(v).toUpperCase().replace(/[./]/g,'-');
    const button = (name,fn,label) => btn(name,'cb-btn',fn,label);
    const select = (label,items,value,onChange) => {
      const input = el('select','cb-sel');
      input.setAttribute('aria-label',label);
      for (const [v,title] of items) input.append(new Option(title,v));
      input.value = value;
      input.addEventListener('change',() => onChange(input.value));
      return input;
    };
    const selected = (b,on) => { b.setAttribute('aria-pressed',String(on)); return b; };
    const section = (cls,...children) => { const out = el('div',cls); out.append(...children); return out; };
    function actions(sym) {
      return PG.chips([sym && PG.go('Index charts','browse'),PG.go('Technical signals','signals'),PG.go('Market scatter','scatter'),
        sym && PG.go('Peer valuation','relval',sym),PG.go('Revenue by country','exposure'),PG.go('My watchlists','mywl')]);
    }
    // Below both the single chart and the user's manual grid. Load the larger daily
    // dataset once the user asks for breadth, or enters the browser.
    T.chartResearch = (host,alive,sym) => {
      const box = el('section','cb-dock'), out = el('div');
      const show = button('Show breadth',() => {
        show.remove();
        T.mountSignals(out,alive,{index:'sp500',compact:true});
      });
      const chips = actions(sym);
      if (T.mountSignals) chips.append(show);
      box.append(el('h2','pg-h2','Market research'),chips,out);
      host.append(box);
      if (sym) return T.chartContext?.(box, alive, sym);
    };
    function gridChart(row,prices,dates,start,ma,handlers,pick) {
      const sym = row.sym, line = prices.slice(start), move = change(prices,start), last = line.at(-1);
      const card = el('article','cb-tile'), name = button(sym,() => T.openPage('des',sym),'Research ' + sym);
      name.classList.add('cb-ticker');
      const company = el('span','cb-name',row.name);
      company.title = [row.name,row.industry].filter(Boolean).join(' · ');
      const quote = el('b','cb-px',px(last)), gain = el('b',tone(move),pct(move));
      card.append(section('cb-title',pick(sym),name,company,quote,gain));
      const plot = button('',() => T.openPage('chart',sym),'Open full chart for ' + sym);
      plot.classList.add('cb-plot');
      card.append(plot);
      const a = average(prices,ma).slice(start), values = line.concat(a).filter(valid);
      if (!finite(move)) {
        plot.append(el('span','cb-empty','No matching start and end closes'));
        return card;
      }
      const W=380,H=122,left=5,right=57,top=10,bottom=H-17, width=W-right-left;
      const low=Math.min(...values), high=Math.max(...values), span=high-low || low * .01;
      const x=i => left+width*i/(line.length-1), y=v => high===low ? (top+bottom)/2 : bottom-(v-low)*(bottom-top)/span;
      const chart=svg('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':sym+' from '+dates[start]+' to '+dates.at(-1)+' · '+pct(move)});
      function label(xx,yy,content,align='start') {
        const t=svg('text',{x:xx,y:yy,'text-anchor':align});
        t.textContent=content; chart.append(t);
      }
      for (let i=0;i<3;i++) {
        const yy=top+(bottom-top)*i/2;
        chart.append(svg('line',{x1:left,x2:W-right,y1:yy,y2:yy,class:'cb-rule'}));
        if (high!==low || i===1) label(W-2,yy+4,px(high-(high-low)*i/2),'end');
      }
      for (let i=1;i<4;i++) chart.append(svg('line',{x1:left+width*i/4,x2:left+width*i/4,y1:top,y2:bottom,class:'cb-rule'}));
      const color=move>0?'#43d6a0':move<0?'#ff8079':'#b0c3c0';
      const path = (series,stroke,weight) => {
        let d='';
        series.forEach((v,i) => {
          if (valid(v)) d += (valid(series[i-1])?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1);
        });
        if (d) chart.append(svg('path',{d,fill:'none',stroke,'stroke-width':weight,'stroke-linejoin':'round','vector-effect':'non-scaling-stroke'}));
      };
      chart.append(svg('line',{x1:left,x2:W-right,y1:y(line[0]),y2:y(line[0]),class:'cb-base'}));
      path(line,color,1.35);
      path(a,'#ffbd52',1.1);
      label(left,H-2,dates[start]);
      label(W-right,H-2,dates.at(-1),'end');
      if (ma) label(left+width/2,H-2,a.some(valid)?'SMA '+ma:'No SMA '+ma,'middle');
      const guide=svg('line',{y1:top,y2:bottom,stroke:'#afbfca','stroke-dasharray':'3 2',visibility:'hidden'});
      const dot=svg('circle',{r:2.8,fill:color});
      chart.append(guide,dot); plot.append(chart);
      const track = i => {
        const j = i ?? line.length-1, value = line[j];
        guide.setAttribute('visibility',i==null?'hidden':'visible');
        guide.setAttribute('x1',x(j)); guide.setAttribute('x2',x(j));
        dot.setAttribute('visibility',valid(value)?'visible':'hidden');
        dot.setAttribute('cx',x(j)); dot.setAttribute('cy',valid(value)?y(value):0);
        quote.textContent=px(value);
        const ret = valid(value)?(value/line[0]-1)*100:null;
        gain.className=tone(ret); gain.textContent=pct(ret);
        company.textContent=i==null?row.name:dates[start+j];
      };
      handlers.push(track); track(null);
      plot.addEventListener('pointermove',e => {
        if (e.pointerType==='touch') return;
        const rect=chart.getBoundingClientRect();
        const j=Math.round(((e.clientX-rect.left)*W/rect.width-left)/width*(line.length-1));
        handlers.forEach(f => f(Math.max(0,Math.min(line.length-1,j))));
      });
      plot.addEventListener('pointerleave',() => handlers.forEach(f => f(null)));
      return card;
    }

    function matrix(rows,cols,sort,asc,order,pick) {
      const table=el('table','cb-mat'), head=el('tr');
      table.append(head);
      for (const k of ['sym','last',...cols]) {
        const title=labels[k] || ({sym:'Ticker',last:'Close'})[k] || k, th=el('th');
        if (sort===k) th.setAttribute('aria-sort',asc?'ascending':'descending');
        th.append(button(title+(sort===k?(asc?' ↑':' ↓'):''),() => order(k),'Sort by '+title));
        head.append(th);
      }
      for (const r of rows) {
        const tr=el('tr'), th=el('th'), title=button(r.sym,() => T.openPage('chart',r.sym),'Open full chart for '+r.sym);
        th.scope='row'; title.title=r.name; th.append(pick(r.sym),title);
        tr.append(th,el('td','',px(r.last)));
        for (const key of cols) {
          const v=r[key], raw=multiple(key)||key==='rsi';
          const td=el('td','',raw?px(v)+(multiple(key)&&finite(v)?'×':''):pct(v));
          if (finite(v) && !raw && v!==0) {
            td.className=tone(v);
            td.style.backgroundColor=T.heatColor(v,Math.min(.32,.045+Math.abs(v)/(key==='day'?20:120)));
          }
          tr.append(td);
        }
        table.append(tr);
      }
      const wrap=section('cb-scroll',table);
      wrap.tabIndex=0; wrap.setAttribute('role','region'); wrap.setAttribute('aria-label','Comparison matrix');
      return wrap;
    }
    function contextPanel(host,items) {
      if (!items.length) return;
      const box=el('details','cb-stories');
      box.append(el('summary','','Headlines for these stocks'));
      const body=el('div'); box.append(body);
      box.ontoggle=() => {
        if (!box.open) return;
        body.replaceChildren();
        const terms=items.flatMap(r => [r.sym.length>=3?r.sym:null,r.name!==r.sym?r.name.replace(/,? (Inc|Corp|Co|Ltd|Holdings|Class)\b.*$/i,''):null]);
        PG.newsList(body,PG.matchNews(terms,6),'No matching headlines in the current news feeds.');
        body.append(PG.go('Search news','news'));
      };
      host.append(box);
    }
    // Carry screened tickers in the in-memory page entry only. The URL and
    // saved layout never contain a private search, watchlist or result set.
    T.chartMatches = (symbols,source) => {
      const tickers = [...new Set(symbols.map(safeSymbol))];
      if (!tickers.length) return;
      T.openPage('browse','matches');
      const entry=PG.pageState('browse');
      if (entry) entry.matches={tickers,source};
    };
    async function browser(host,arg,alive,page='browse') {
      PG.setHead('BROWSE','Index charts','Prices and returns across the same dates · select a chart to open it');
      const entry=PG.pageState(page) || {};
      const box=el('section','cb-root');
      box.setAttribute('aria-label','Index chart browser');
      box.append(el('p','fx-empty','Loading daily closes and index constituents…')); host.append(box);
      const [doc,eq] = await Promise.all([T.loadDiscoveryHistory(),T.Equities?.load().catch(() => null)]);
      if (!alive()) return;
      if (!doc) {
        box.replaceChildren(el('p','cb-meta','Daily history is unavailable. Your saved grid is still available.'),
          button('Retry',() => PG.rerender()),PG.go('My charts','charts'));
        return;
      }
      const lists=X.watchSymbols?.()||[], sources=indices.concat(lists.map((l,i)=>['list:'+i,'Watchlist · '+l.name]));
      const wanted=String(arg||'').toLowerCase().replace(/^index:/,'');
      if (wanted==='matches' && !entry.matches) {
        box.replaceChildren(el('p','cb-meta','These matches were available during the original visit. Run the screen again to see current results.'),
          PG.go('Technical signals','signals'),PG.go('Scanner','scan'));
        return;
      }
      if (entry.matches) sources.unshift(['matches',entry.matches.source+' matches']);
      const saved=X.read('browse-view',{})||{};
      const state=entry.browser ||= {
        index:sources.some(([k])=>k===wanted)?wanted:'ndx',q:'',sector:'',page:0,
        sort:entry.matches?'screenRank':'',asc:!!entry.matches,
        period:PERIODS.slice(0,7).includes(saved.period)?saved.period:'1Y',
        size:[4,6,9,12,15].includes(saved.size)?saved.size:9,ma:[20,50,200].includes(saved.ma)?saved.ma:0,
        view:'grid'
      };
      const picks=entry.picks ||= new Set();
      const tray=el('div','cb-bar cb-tray');
      function showPicks() {
        tray.replaceChildren();
        for (const b of body.querySelectorAll('[data-cb-pick]')) {
          const on=picks.has(b.dataset.cbPick);
          b.setAttribute('aria-pressed',String(on)); b.textContent=on?'✓':'+';
          b.disabled=!on&&picks.size>=8;
        }
        if (!picks.size) return;
        tray.append(el('span','cb-meta',picks.size+' / 8 · '+[...picks].join(' · ')));
        const compare=button('Compare selected',()=>T.setCompare([...picks]));
        compare.disabled=picks.size<2;
        tray.append(compare,button('Clear selection',()=>{ picks.clear(); showPicks(); }));
      }
      function pick(sym) {
        const b=button('+',()=>{
          if (picks.has(sym)) picks.delete(sym);
          else if (picks.size<8) picks.add(sym);
          showPicks();
        },'Select '+sym+' for comparison');
        b.dataset.cbPick=sym; b.classList.add('cb-pick');
        return b;
      }
      const scan=new Map((T.Equities?.all()||[]).map(r => [r.sym,r]));
      const {rows,starts}=prepare(doc,eq,scan,window.FynxDiscoveryCore.technical);
      entry.matches?.tickers.forEach((sym,i)=>{ if (rows.has(sym)) rows.get(sym).screenRank=i; });
      const controls=el('div','cb-controls'), status=el('div','cb-status'), body=el('div'), nav=el('div','cb-bar'),
        note=el('p','cb-meta'), signals=el('div');
      status.setAttribute('role','status');
      box.replaceChildren(controls,tray,status,body,nav,note,signals);
      let rev=0, ratios=null, signalIndex='', lastCount=0;
      const isLong=() => state.view==='grid' && ['3Y','5Y','10Y'].includes(state.period);
      const sortKey=() => state.sort || (isLong()?'1Y':state.view==='grid'?state.period:themes[state.view][0]);
      const members=() => state.index==='matches'?entry.matches.tickers:state.index==='all'?[...rows.keys()]:state.index.startsWith('list:')?
        [...new Set((lists[+state.index.slice(5)]?.syms||[]).map(safeSymbol))]:doc.indices[state.index]||[];
      const set=(patch,keepInput=false) => {
        const active=document.activeElement, label=controls.contains(active)||nav.contains(active)||body.contains(active)?active.getAttribute('aria-label'):null;
        Object.assign(state,{page:0},patch);
        if ('period' in patch || 'size' in patch || 'ma' in patch) {
          X.write('browse-view',{size:state.size,ma:state.ma,period:isLong()?'1Y':state.period});
        }
        draw(keepInput);
        if (label && !keepInput) [...box.querySelectorAll('[aria-label]')].find(x=>x.getAttribute('aria-label')===label)?.focus({preventScroll:true});
      };
      const advance=dir => {
        const next=state.page+dir;
        if (next<0 || next>=lastCount) return;
        set({page:next});
        if (status.getBoundingClientRect().top < host.getBoundingClientRect().top) status.scrollIntoView({block:'start'});
      };
      function toolbar(items) {
        const group=select('Stock universe',sources,state.index,index=>set({index,sector:'',q:'',sort:index==='matches'&&state.view==='grid'?'screenRank':'',asc:index==='matches'&&state.view==='grid'}));
        const sectors=[...new Set(items.map(r=>r.sector))].sort();
        if (!sectors.includes(state.sector)) state.sector='';
        const sector=select('Sector',[['','All sectors'],...sectors.map(x=>[x,x])],state.sector,v=>set({sector:v}));
        const query=el('input','cb-search');
        query.type='search'; query.placeholder='Ticker or company'; query.maxLength=60; query.value=state.q;
        query.setAttribute('aria-label','Filter companies');
        query.oninput=() => set({q:query.value},true);
        const mode=select('Chart or matrix',[['grid','Charts'],['returns','Return matrix'],['trend','Technical matrix'],['ratios','Valuation matrix']],state.view,view=>set({view,sort:'',asc:false}));
        const top=section('cb-bar cb-primary',group,sector,query,mode);
        const toggle=button('Filters',()=>{ state.expanded=!state.expanded; fold(); },'Chart filters and settings');
        toggle.classList.add('cb-toggle');
        const fold=()=>{
          controls.classList.toggle('cb-open',!!state.expanded);
          toggle.setAttribute('aria-expanded',String(!!state.expanded));
          toggle.textContent=state.expanded?'Done':state.sector||state.q?'Filters •':'Filters';
        };
        fold(); top.append(toggle);
        const sort=sortKey();
        if (state.view==='grid') {
          const period=isLong()?'1Y':state.period;
          const options=[[period,period+' return'],['day','Day change'],['rsi','RSI 14'],['sym','Ticker']];
          if (state.index==='matches') options.unshift(['screenRank','Screen order']);
          const order=select('Rank charts',options,sort,v=>set({sort:v,asc:v==='sym'||v==='screenRank'}));
          top.append(order,button(state.asc?'↑ Asc':'↓ Desc',()=>set({asc:!state.asc}),'Reverse sort order'));
        }
        top.append(PG.go('My charts','charts'));
        const bar=el('div','cb-bar');
        controls.replaceChildren(top,bar);
        if (state.view==='grid') {
          const periods=el('div','cb-ranges');
          for (const p of PERIODS) {
            const b=selected(button(p,()=>set(state.sort==='screenRank'?{period:p}:{period:p,sort:'',asc:false}),'Show '+p),state.period===p);
            if (starts[p]===-1) { b.disabled=true; b.title='Insufficient history for this period'; }
            periods.append(b);
          }
          bar.append(periods,select('Chart layout',[[4,'2 × 2'],[6,'3 × 2'],[9,'3 × 3'],[12,'4 × 3'],[15,'5 × 3']],state.size,v=>set({size:+v})),
            select('Moving average',[[0,'Price only'],[20,'SMA 20'],[50,'SMA 50'],[200,'SMA 200']],state.ma,v=>set({ma:+v})));
          requestAnimationFrame(()=>{
            const active=periods.querySelector('[aria-pressed=true]');
            if (active && periods.isConnected && periods.scrollWidth>periods.clientWidth) {
              periods.scrollLeft=active.offsetLeft-periods.offsetLeft-(periods.clientWidth-active.offsetWidth)/2;
            }
          });
        }
      }
      async function draw(keepInput=false) {
        const token=++rev, current=()=>alive()&&token===rev;
        const syms=members(), items=syms.map(s=>rows.get(s)).filter(Boolean), grid=state.view==='grid';
        if (!keepInput) toolbar(items);
        const q=state.q.toLowerCase().trim();
        const filtered=items.filter(r=>(!state.sector||r.sector===state.sector)&&(!q||(r.sym+' '+r.name).toLowerCase().includes(q)));
        const size=grid?state.size:30, sort=sortKey();
        lastCount=Math.ceil(filtered.length/size);
        state.page=Math.min(state.page,Math.max(0,lastCount-1));
        const offset=size*state.page, missing=syms.length-items.length;
        const prior=button('← Prev',()=>advance(-1),'Previous page'), next=button('Next →',()=>advance(1),'Next page');
        prior.disabled=!state.page; next.disabled=state.page+1>=lastCount;
        const stamp=doc.dates.at(-1), savedData=doc.stale||Date.now()-Date.parse(stamp)>4*86400000;
        const count=filtered.length?(offset+1)+'–'+Math.min(offset+size,filtered.length)+' of '+filtered.length:'0 matches';
        const text=el('span','cb-count',count);
        status.replaceChildren(text,el('span',savedData?'fx-warn':'cb-asof',(savedData?'Saved':'Delayed')+' · '+stamp+' · USD'),
          el('span','cb-missing',missing?missing+' outside price coverage':''));
        const pager=section('cb-pager',prior,el('span','',lastCount?(state.page+1)+' / '+lastCount:'—'),next);
        status.append(pager);
        body.replaceChildren();
        showPicks();
        nav.replaceChildren();
        note.textContent='Yahoo Finance daily closes via FYNX Market Discovery. Membership as of '+(String(doc.membersAt||'').slice(0,10)||'unknown date')+'. Returns exclude dividends. A dash means matching observations are unavailable.';
        const index=state.index.startsWith('list:')||state.index==='matches'?'all':state.index;
        if (index!==signalIndex && T.mountSignals) {
          signalIndex=index;
          const area=el('div'); signals.replaceChildren(area);
          T.mountSignals(area,()=>alive()&&area.isConnected,{index,compact:true});
        }
        if (state.index==='matches') status.append(el('span','cb-missing','Screen results · this visit only'));
        if (state.sector||q) status.append(el('span','cb-selected-filter',[state.sector,q].filter(Boolean).join(' · ')));
        if (!filtered.length) {
          body.append(el('p','cb-empty',!items.length?'No covered stocks in this list. Select another universe or open My charts for other assets.':'No matches. Check the sector and search filters.'));
          return;
        }
        if (state.view==='ratios') {
          if (!ratios) {
            body.append(el('p','cb-empty','Matching annual statements and market values…'));
            const data=await K.crossRows().catch(()=>null);
            if (!current()) return;
            if (!data) {
              body.replaceChildren(el('p','cb-empty','Company data is unavailable.'),button('Retry',()=>draw()));
              return;
            }
            ratios=data;
            for (const r of data) {
              const item=rows.get(r.sym);
              if (item) for (const k of themes.ratios) item[k]=finite(r[k])?r[k]*(multiple(k)?1:100):null;
            }
            body.replaceChildren();
          }
          note.textContent='Nasdaq market values as of '+(String(ratios.asOf||'').slice(0,10)||'unknown date')+' · SEC annual figures '+(ratios.year||'unavailable')+'. Multiples use these market values, independent of the close column. Dashes indicate unavailable or inapplicable ratios.';
        }
        const ordered=rank(filtered,sort,state.asc), visible=ordered.slice(offset,offset+size);
        const cols=grid?themes.returns:themes[state.view];
        const start=grid&&!isLong()?starts[state.period]:0;
        if (start<0) {
          body.append(el('p','cb-empty','There are too few dated prices for this period. Choose a shorter one.'));
          return;
        }
        let scope=visible, dates=doc.dates, from=start;
        if (isLong()) {
          if (keepInput) {
            body.append(el('p','cb-meta','Filtering stocks…'));
            await new Promise(resolve=>setTimeout(resolve,350));
            if (!current()) return;
            body.replaceChildren();
          }
          body.append(el('p','cb-empty','Loading '+state.period+' adjusted daily history for this page…'));
          const names=visible.map(r=>r.sym);
          const feed=await T.QuantLab.loadCloses(names,state.period==='10Y'?'10y':'5y').catch(()=>null);
          if (!current()) return;
          const h=longHistory(feed,names,state.period);
          body.replaceChildren();
          if (!h) {
            body.append(el('p','cb-empty','No matching '+state.period+' history returned.'),button('Retry',()=>draw()),button('Return to 1Y',()=>set({period:'1Y',sort:''})));
            return;
          }
          dates=h.dates; from=h.start;
          scope=visible.map(r=>({...r,p:h.prices.get(r.sym)}));
          note.textContent='Yahoo Finance adjusted daily closes via FYNX · '+dates[from]+' – '+dates.at(-1)+'. '+(sort==='screenRank'?'Ranked by screen order.':sort==='sym'?'Sorted by ticker.':'Sort uses '+(labels[sort]||sort)+' from the daily snapshot above.')+' Only the visible charts request longer histories.';
        }
        if (grid) {
          const tiles=el('div','cb-grid cb-n'+size), handlers=[];
          for (const r of scope) tiles.append(gridChart(r,r.p,dates,from,state.ma,handlers,pick));
          body.append(tiles);
          const volume=button('Show volume',()=>loadVolume(tiles,scope,dates,from,volume,current));
          nav.append(volume);
          nav.append(el('span','cb-hint','← → Page through charts · Hover for a shared date'));
        } else body.append(matrix(visible,cols,sort,state.asc,k=>set({sort:k,asc:sort===k?!state.asc:k==='sym'}),pick));
        showPicks();
        const download=K.csvBtn('fynx-'+(grid?'charts':state.view)+'-'+dates.at(-1)+'.csv',()=>grid?
          [['Date',...scope.map(r=>r.sym+(isLong()?' adjusted':'')+' USD')],...dates.slice(from).map((d,i)=>[d,...scope.map(r=>r.p[from+i])])]:
          [['Ticker','Company','Sector','Close date','Close USD',...cols.map(k=>(labels[k]||k)+(multiple(k)?' x':k==='rsi'?'':' %'))],
            ...ordered.map(r=>[r.sym,r.name,r.sector,stamp,r.last,...cols.map(k=>r[k])])],grid?'Chart data CSV':'All results CSV');
        nav.append(download,PG.go('Scatter','scatter'),PG.go('Signals','signals',index));
        if (lastCount>1) {
          const prevBottom=button('← Prev',()=>advance(-1),'Previous results'), nextBottom=button('Next →',()=>advance(1),'More results');
          prevBottom.disabled=prior.disabled; nextBottom.disabled=next.disabled;
          nav.append(section('cb-pager',prevBottom,el('span','',count),nextBottom));
        }
        contextPanel(body,visible);
      }
      // A separate explicit action limits volume history requests to visible
      // symbols. Align by date and leave absent volume blank.
      async function loadVolume(tiles,scope,dates,from,button,current) {
        button.disabled=true; button.textContent='Loading volume…';
        let next=0, loaded=0;
        const workers=Array.from({length:3},async()=>{
          while (next<scope.length && current()) {
            const i=next++, sym=scope[i].sym, tile=tiles.children[i];
            const data=await T.dailyChartHistory(sym).catch(()=>null);
            if (!current()) return;
            const byDay=new Map((data?.rows||[]).map(r=>[r.date,r.volume]));
            const a=dates.slice(from).map(d=>byDay.get(d)), max=Math.max(0,...a.filter(valid));
            if (!max) {tile.append(el('small','cb-vol-note','Volume unavailable')); continue;}
            const count=a.filter(valid).length;
            const chart=svg('svg',{viewBox:'0 0 380 28',class:'cb-volume',role:'img','aria-label':sym+' volume · '+count+' observations · peak '+fmt(max,0)});
            let path='';
            a.forEach((v,j)=>{if (valid(v)) path+='M'+(5+318*j/(a.length-1)).toFixed(1)+' 28v-'+(27*v/max).toFixed(1);});
            chart.append(svg('path',{d:path,stroke:'#72a1c8','stroke-width':Math.max(.35,210/a.length),fill:'none'}));
            const label=svg('text',{x:378,y:20,'text-anchor':'end'});
            label.textContent='VOL'; chart.append(label);
            tile.append(chart);
            const info=el('small','cb-vol-note',count+' / '+a.length+' volumes · Peak '+fmt(max,0));
            info.title=data.source; tile.append(info);loaded++;
          }
        });
        await Promise.all(workers);
        if (current()) button.textContent='Volume · '+loaded+' / '+scope.length;
      }
      const keys=e=>{
        if (!alive() || !box.isConnected || e.defaultPrevented || e.metaKey || e.altKey || e.ctrlKey || e.shiftKey ||
            document.querySelector('dialog[open]') || e.target.closest?.('input,select,textarea,[contenteditable],.cb-scroll')) return;
        if (e.key==='ArrowLeft'||e.key==='ArrowRight') { e.preventDefault(); advance(e.key==='ArrowLeft'?-1:1); }
      };
      const observer=new MutationObserver(()=>{
        if (!box.isConnected) { document.removeEventListener('keydown',keys); observer.disconnect(); }
      });
      observer.observe(host,{childList:true});
      document.addEventListener('keydown',keys);
      await draw();
    }
    T.indexCharts=browser;
    PG.add('browse','Index charts',(host,arg,alive)=>browser(host,arg,alive));
    T.PAGE_NAMES.push('BROWSE');
  });
})();
