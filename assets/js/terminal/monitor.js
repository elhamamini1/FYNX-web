/* FYNX Market Monitor — linked views of the same published Terminal snapshots.
 * All interaction and exports stay in the browser. No secondary polling or orders. */
(window.FynxTerminalPlugins ||= []).push((T, PG) => {
  'use strict';
  const A = window.FynxMonitorMath;
  if (!PG || !A) return;
  const {el, btn, svg, fmt, finite, signed, S, M, store} = T;
  const shortOf = id => id === 'BTC=F' ? 'BTC fut' : T.shortOf(id);
  const boards = {
    Global: 'SPY QQQ IWM ^STOXX50E ^N225 ^HSI DX-Y.NYB EURUSD=X JPY=X GC=F CL=F HG=F TLT HYG BTC-USD ^VIX',
    Futures: 'ES=F NQ=F YM=F RTY=F ZT=F ZF=F ZN=F ZB=F CL=F BZ=F NG=F RB=F GC=F SI=F HG=F BTC=F ZC=F ZW=F ZS=F 6E=F',
    Sectors: 'XLK XLF XLV XLY XLI XLC XLP XLE XLU XLRE XLB SPY',
    Stocks: 'AAPL NVDA MSFT AMZN META GOOGL AVGO TSLA JPM XOM LLY ORCL WMT AMD PLTR NFLX',
    FX: 'EURUSD=X GBPUSD=X JPY=X AUDUSD=X CAD=X CHF=X NZDUSD=X EURGBP=X EURJPY=X GBPJPY=X AUDJPY=X EURCHF=X CNY=X MXN=X INR=X BRL=X',
    Credit: 'TLT IEF SHY AGG BND LQD HYG TIP ZT=F ZF=F ZN=F ZB=F',
    Crypto: 'BTC-USD ETH-USD SOL-USD XRP-USD BNB-USD DOGE-USD ADA-USD AVAX-USD LINK-USD LTC-USD BTC=F IBIT'
  };
  const views = {monitor:'Overview', rotation:'Rotation', matrix:'Correlation', surfaces:'Options', morning:'Briefing', transcripts:'Call review'};
  const ink = T.CMP_COLORS;
  const group = (cls, ...parts) => { const x = el('div', 'mw-' + cls); x.append(...parts.filter(Boolean)); return x; };
  const muted = text => el('p', 'mw-note', text);
  const number = (v, unit = '%', digits = 2) => el('span', T.tone(v), signed(v, digits, unit));
  const percent = v => signed(v, 2, '%');
  const stamp = value => finite(Date.parse(value)) ? new Date(value).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : 'Time unavailable';
  const stale = q => !q || q.stale || q.status === 'stale' || !finite(Date.parse(q.asOf)) || Date.now() - Date.parse(q.asOf) > 4 * 86400000 || Date.parse(q.asOf) > Date.now() + 300000;
  const staleMarket = q => S.mk?.stale || stale(q);
  const action = (label, fn, aria) => btn(label, 'mw-action', fn, aria);
  const jump = (label, page, arg) => btn(label + ' ↗', 'mw-action fx-chip-link', () => PG.open(page, arg));
  const tag = (s, text, attrs) => { const n = svg('text', attrs); n.textContent = text; s.append(n); };
  const graphic = (w, h, name) => svg('svg', {viewBox: `0 0 ${w} ${h}`, role:'img', 'aria-label':name, class:'mw-svg'});
  const line = (s, points, color, width = 1.6) => s.append(svg('polyline', {points:points.join(' '), fill:'none', stroke:color, 'stroke-width':width, 'stroke-linejoin':'round', 'vector-effect':'non-scaling-stroke'}));
  const key = 'monitor-v1';
  const limit = 20;
  function select(aria, items, value, change) {
    const field = el('select', 'mw-select'); field.setAttribute('aria-label', aria);
    for (const [k, label] of items) field.add(new Option(label, k, false, String(value) === String(k)));
    field.onchange = () => change(field.value);
    return field;
  }
  function card(title, link, ...items) {
    const pane = el('section','mw-card');
    pane.append(group('head', el('h2','',title), link), ...items);
    return pane;
  }
  function saveText(text, file, mime = 'text/plain') {
    const url = URL.createObjectURL(new Blob([text], {type:mime + ';charset=utf-8'})), a = el('a');
    a.download = file; a.href = url; a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  function spark(rows, v) {
    const chart = graphic(140, 39, 'Price history'), values = rows.map(x => x[1]);
    const lo = Math.min(...values), span = Math.max(...values) - lo;
    const y = p => span ? 35 - (p - lo) / span * 31 : 20;
    const p = values.map((v,i) => `${i * 140 / (values.length - 1)},${y(v)}`);
    chart.setAttribute('preserveAspectRatio','none');
    const color = v < 0 ? 'var(--dn)' : v > 0 ? 'var(--up)' : 'var(--mu)';
    chart.append(svg('polygon',{points:'0,39 ' + p.join(' ') + ' 140,39',fill:color,opacity:0.1}),
      svg('path',{d:`M0,${y(values[0])}H140`,stroke:'var(--mu)','stroke-dasharray':'3 3',opacity:0.45}));
    line(chart,p,color,1.45);
    return chart;
  }
  function page(host, arg, route) {
    const root = group('root'), controls = group('controls'), content = group('content');
    const state = PG.pageState(route) || {};
    PG.setHead(route.toUpperCase(), route === 'monitor' ? 'Market monitor' : views[route],
      route === 'transcripts' ? 'Compare public transcripts in this tab' : 'Linked markets · delayed data · research only');
    const nav = group('nav');
    nav.classList.add('pg-tabs');
    for (const [id,label] of Object.entries(views)) {
      const b = action(label, () => { if (id !== route) PG.open(id); });
      b.classList.toggle('on', route === id);
      b.setAttribute('aria-pressed', String(route === id)); nav.append(b);
    }
    root.append(nav,controls,content); host.append(root);
    if (route === 'transcripts') return transcriptView(content,state);
    const quotes = T.MKQ(), has = id => typeof id === 'string' && Object.hasOwn(quotes,id) && !!quotes[id];
    if (!Object.keys(quotes).length) {
      content.append(muted(S.feeds.markets !== undefined ? 'Market snapshot unavailable. The Terminal retries automatically.' : 'Loading the market snapshot…'),jump('Feed status','sources'));
      return;
    }
    let saved;
    try { saved = JSON.parse(store.get(key)); } catch {}
    const pref = saved && typeof saved === 'object' ? saved : {};
    let custom = Array.isArray(pref.custom) ? [...new Set(pref.custom.filter(s => typeof s === 'string' && /^[A-Z0-9=^.-]{1,18}$/.test(s)))].slice(0, limit) : [];
    let board = Object.hasOwn(boards, pref.board) || (pref.board === 'Custom' && custom.length) ? pref.board : 'Global';
    if (pref.board === 'Selection' && has(pref.focus)) board = 'Selection';
    let n = [5,21,63,126].includes(pref.n) ? pref.n : 21, focus = pref.focus;
    let bench = has(pref.bench) ? pref.bench : has('SPY') ? 'SPY' : Object.keys(quotes)[0];
    let chain = pref.chain, area = Object.hasOwn(M.AREAS, pref.area) ? pref.area : 'US';
    const members = () => board === 'Selection' ? [focus] : board === 'Custom' ? custom : boards[board].split(' ');
    if (!state.seeded && arg && typeof arg === 'string') {
      const id = arg.toUpperCase(), resolved = T.resolve(id);
      const symbol = has(id) ? id : T.EDGE_TO_FX[resolved] || resolved;
      if (route === 'surfaces' && Object.hasOwn(S.opts?.underlyings || {}, symbol)) {
        chain = symbol;
      } else if (route !== 'surfaces' && has(symbol)) {
        if (!members().includes(symbol)) board = Object.keys(boards).find(k => boards[k].split(' ').includes(symbol)) || 'Selection';
        focus = symbol; chain = symbol;
      } else {
        state.unavailable = id.slice(0,40);
      }
    }
    state.seeded = true;
    let ids, data, available, stats, ranked, breadthDirection = 'all', breadthDates = 'all';
    const series = new Map(), rows = id => {
      if (!series.has(id)) series.set(id,A.history(quotes[id]));
      return series.get(id);
    };
    const full = id => `${shortOf(id)} · ${quotes[id]?.name || id}`;
    const save = () => store.set(key,JSON.stringify({custom,board,n,focus,bench,area,chain}));
    const pick = id => {
      state.unavailable = null; focus = id; chain = id; draw();
      if (window.matchMedia('(max-width:800px)').matches && route !== 'rotation') {
        const result = content.querySelector('.mw-compare');
        if (result) {
          result.focus({preventScroll:true});
          result.scrollIntoView({block:'center'});
        }
      }
    };
    function picker() {
      const chosen = new Set(ids), options = group('choices'), note = muted(''), find = el('input','mw-select');
      find.type = 'search'; find.placeholder = 'Filter by market, symbol or asset class'; find.setAttribute('aria-label',find.placeholder);
      const apply = action('Save custom board', () => {
        custom = [...chosen]; board = 'Custom'; state.unavailable = null; draw(); controls.querySelector('button')?.focus();
      });
      const update = () => {
        note.textContent = `${chosen.size} of ${limit} selected · saved in this browser`;
        apply.disabled = !chosen.size || chosen.size > limit;
        for (const c of options.querySelectorAll('input')) c.disabled = !c.checked && chosen.size >= limit;
      };
      function results() {
        options.replaceChildren();
        for (const id of [...new Set([...ids,...Object.keys(quotes)])]) {
          if (!(id+' '+full(id)+' '+quotes[id]?.group).toLowerCase().includes(find.value.trim().toLowerCase())) continue;
          const label = el('label'), c = el('input'); c.type = 'checkbox'; c.checked = chosen.has(id);
          c.onchange = () => { if (c.checked) chosen.add(id); else chosen.delete(id); update(); };
          label.append(c,el('span','',full(id))); options.append(label);
        }
        if (!options.children.length) options.append(muted('No matching markets.'));
        update();
      }
      find.oninput = results;
      const edit = card('Choose markets',action('Cancel',draw), group('tools',find,action('Clear selection',() => { chosen.clear(); results(); }),apply),note,options);
      edit.classList.add('mw-editor'); content.replaceChildren(edit); results(); find.focus();
    }
    function draw() {
      const active = root.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') || document.activeElement.textContent : '';
      const scroll = [...content.querySelectorAll('.mw-wall,.mw-scroll,.mw-trailList')].map(b => [b.scrollLeft,b.scrollTop]);
      ids = members();
      available = ids.filter(has);
      if (!available.includes(focus)) focus = available.find(id => id !== bench) || available[0];
      data = ids.map(id => {
        const q = quotes[id], points = rows(id).slice(-n-1);
        const ret = points.length === n + 1 ? A.change(points[0][1],points.at(-1)[1]) : null;
        return {id,q,points,ret,old:staleMarket(q)};
      });
      ranked = data.filter(d => !d.old && finite(d.ret)).sort((a,b) => b.ret - a.ret);
      stats = A.risk(A.common(rows(focus),rows(bench)),n);
      save();
      const list = [...Object.keys(boards),...(custom.length ? ['Custom'] : []),...(board === 'Selection' ? ['Selection'] : [])];
      controls.replaceChildren(
        select('Market board',list.map(k => [k,k + ' board']),board,k => { board=k; state.unavailable=focus=chain=null; draw(); }),
        action('Edit board',picker),
        select('Lookback', [5,21,63,126].map(k => [k,k+' intervals']),n,k => { n=+k; draw(); }),
        group('bench',el('span','','vs'),select('Benchmark',Object.keys(quotes).sort().map(id => [id,shortOf(id)]),bench,k => { bench=k; draw(); })),
        action('Export CSV',download),
        el('small','mw-stamp','AS OF ' + stamp(S.mk.generatedAt)));
      content.replaceChildren();
      if (state.unavailable) content.append(el('p','mw-warn','No '+(route === 'surfaces' ? 'option chain' : 'monitor data')+' for '+state.unavailable+'. Showing your board selection.'));
      const hidden = data.filter(d => d.old || !finite(d.ret));
      if (hidden.length) content.append(el('p','mw-warn','Excluded from current rankings · stale or incomplete — ' + hidden.map(d => d.id).join(', ')));
      if (!focus) { content.append(muted('No coverage on this board. Choose another or edit the symbols.')); return; }
      if (route === 'monitor') {
        content.append(group('dashboard',wall(),comparison(),movers(),rotation(false),volatility(false),headlines(),rates(),calendar(),research()));
      } else if (route === 'rotation') content.append(rotation(true),wall());
      else if (route === 'matrix') content.append(correlation(),comparison());
      else if (route === 'surfaces') content.append(volatility(true));
      else content.append(brief(),group('duo',headlines(),calendar(),rates(),research()));
      const source = el('details','mw-method');
      source.append(el('summary','','Sources & calculation notes'), muted(S.mk.source + ' · ' + stamp(S.mk.generatedAt) + '. Changes use the last N observed intervals per market, including a possible partial session. Dates and trading hours can differ. Price moves exclude distributions. Front-month futures may include roll jumps. Yield moves here are relative changes in yield, not bond returns.'),
        muted('Comparisons use common calendar dates only, without currency conversion. Beta is covariance divided by benchmark variance. Interval risk uses sample standard deviation. The drawdown is the worst fall from a previous peak within the displayed dates. Stale flags include feed warnings and quotes older than four days.'),
        muted('Market, news and option snapshots refresh on the Terminal schedule. Review source timestamps before drawing conclusions. Historical patterns cannot guarantee future results.'),jump('All sources','sources'));
      content.append(source);
      [...content.querySelectorAll('.mw-wall,.mw-scroll,.mw-trailList')].forEach((b,i) => {
        if (scroll[i]) { b.scrollLeft=scroll[i][0]; b.scrollTop=scroll[i][1]; }
      });
      if (active) [...root.querySelectorAll('button,select,input')].find(b => (b.getAttribute('aria-label') || b.textContent) === active)?.focus({preventScroll:true});
    }
    function download() {
      const csv = [['symbol','name','snapshotUTC','quoteUTC','status','intervals','from','through','price','returnPct','benchmark','matchedFrom','matchedThrough','beta','correlation','maxDrawdownPct','source']];
      for (const {id,q,points,ret,old} of data) {
        const st = A.risk(A.common(rows(id),rows(bench)),n);
        csv.push([id,q?.name,S.mk.generatedAt,q?.asOf,!q ? 'missing' : old ? 'stale' : !finite(ret) ? 'incomplete' : 'delayed',n,points[0]?.[0],points.at(-1)?.[0],points.at(-1)?.[1],ret,bench,st?.points[0][0],st?.points.at(-1)[0],st?.beta,st?.corr,st?.dd,S.mk.sourceURL]);
      }
      const cell = v => '"' + (typeof v === 'string' && /^\s*[=@+-]/.test(v) ? "'" : '') + String(v ?? '').replaceAll('"','""') + '"';
      saveText(csv.map(r => r.map(cell).join(',')).join('\r\n'),'fynx-monitor.csv','text/csv');
    }
    function wall() {
      const grid = group('wall');
      for (const {id,q,points,ret,old} of data) {
        const b = btn('','mw-tile',() => pick(id),'Select '+id);
        b.setAttribute('aria-pressed',String(focus === id)); b.disabled = !q;
        b.title = full(id) + ' · ' + stamp(q?.asOf);
        b.append(group('pair',el('b','',shortOf(id)),number(ret)),finite(ret) ? spark(points,ret) : muted('No history'),
          group('pair',el('span','',fmt(points.at(-1)?.[1],T.digitsOf(id))),el('small','',!q ? 'Missing' : old ? 'Stale' : points.at(-1)?.[0]?.slice(5) || '—')));
        grid.append(b);
      }
      const pane = card('Chart wall',el('small','',ids.length + ' MARKETS · ' + n + ' INTERVALS'),grid);
      pane.classList.add('mw-wide'); return pane;
    }
    function comparison() {
      const box = card('Relative performance',jump('Chart','chart',focus));
      box.classList.add('mw-compare'); box.tabIndex = -1;
      box.setAttribute('aria-label',shortOf(focus)+' versus '+shortOf(bench));
      box.append(el('h3','',full(focus)), muted(stamp(quotes[focus]?.asOf) + (staleMarket(quotes[focus]) ? ' · STALE' : '')));
      if (!stats) { box.append(muted('Insufficient matching dates. Choose another benchmark or shorter window.')); return box; }
      const {points,excess,dd,sigma,corr,beta} = stats;
      const chart = graphic(420,183,'Cumulative price change on common dates');
      const values = [1,2].map(k => points.map(row => A.change(points[0][k], row[k])));
      const range = values.flat(), lo = Math.min(...range), hi = Math.max(...range);
      const x = i => 52 + i * 359 / n, y = v => 151 - (v-lo) / (hi-lo || 1) * 137;
      for (const v of new Set([lo,(hi+lo)/2,hi])) {
        line(chart,[`50,${y(v)}`,`412,${y(v)}`],'var(--ln)',1);
        tag(chart,fmt(v,1)+'%',{x:46,y:y(v)+4,'text-anchor':'end'});
      }
      values.forEach((a,k) => line(chart,a.map((v,i) => `${x(i)},${y(v)}`),ink[k],2));
      [0,n].forEach(i => tag(chart,points[i][0],{x:x(i),y:176,'text-anchor':i ? 'end' : 'start'}));
      const cursor = svg('path',{stroke:'var(--am)','stroke-dasharray':'2 3'}); chart.append(cursor);
      const out = group('legend');
      function read(i) {
        cursor.setAttribute('d',`M${x(i)},6V154`);
        out.replaceChildren(el('span','',points[i][0]),...values.map((a,k) => {
          const b = el('b','',shortOf(k ? bench : focus)+' '+percent(a[i])); b.style.color = ink[k]; return b;
        }));
      }
      chart.onpointermove = e => {
        const p = chart.createSVGPoint(); p.x=e.clientX; p.y=e.clientY;
        read(Math.max(0, Math.min(n,Math.round((p.matrixTransform(chart.getScreenCTM().inverse()).x-52)*n/359))));
      };
      chart.onpointerleave = () => read(n);
      chart.setAttribute('tabindex','0'); let index = n;
      chart.onkeydown = e => { if (['ArrowLeft','ArrowRight'].includes(e.key)) { e.preventDefault(); index = Math.max(0,Math.min(n,index + (e.key === 'ArrowRight' ? 1 : -1))); read(index); } };
      read(n);
      box.append(chart,out,group('stats',...[
        ['Excess',signed(excess,2,' pp')],['Drawdown',percent(dd)],['Interval σ',fmt(sigma,2)+'%'],
        ['Beta',fmt(beta,2)],['Correlation',fmt(corr,2)],['Matched',String(points.length)]
      ].map(([label,value]) => group('stat',el('small','',label),el('b','',value)))),
      group('tools',jump('Details','des',focus),jump('Test rule','btest',focus),jump('News','news',{q:shortOf(focus)})));
      if (staleMarket(quotes[bench])) box.append(el('p','mw-warn','Stale benchmark · '+bench));
      return box;
    }
    function movers() {
      const up = ranked.filter(r => r.ret > 0).length, down = ranked.filter(r => r.ret < 0).length;
      const box = card('Breadth',jump('Scanner','scan'));
      if (!ranked.length) { box.append(muted('No current changes available.')); return box; }
      box.append(group('pair',el('b','fx-up',up+' rising'),el('span','',ranked.length-up-down+' flat'),el('b','fx-down',down+' falling')));
      const bar = group('breadth');
      for (const [count,color] of [[up,'var(--up)'],[ranked.length-up-down,'var(--mu)'],[down,'var(--dn)']]) {
        const s = el('span'); s.style.flex=String(count); s.style.background=color; bar.append(s);
      }
      const grid = group('heat'), max = Math.max(...ranked.map(d => Math.abs(d.ret)));
      const count = muted(''); count.setAttribute('role','status');
      const filter = select('Market breadth direction', [['all','All changes'],['up','Rising only'],['flat','Flat only'],['down','Falling only']],
        breadthDirection, value => { breadthDirection = value; paint(); });
      const benchmark = data.find(d => d.id === bench) || {points: rows(bench).slice(-n-1), old: staleMarket(quotes[bench])};
      const bounds = !benchmark.old && benchmark.points?.length === n + 1
        ? [benchmark.points[0][0], benchmark.points.at(-1)[0]] : null;
      const dateFilter = select('Market breadth date coverage', [['all','All date windows'],['matched','Same start/end as benchmark']],
        breadthDates, value => { breadthDates = value; paint(); });
      function paint() {
        const eligible = breadthDates === 'matched' ? ranked.filter(d => bounds &&
          d.points?.[0]?.[0] === bounds[0] && d.points?.at(-1)?.[0] === bounds[1]) : ranked;
        const visible = eligible.filter(d => breadthDirection === 'up' ? d.ret > 0 :
          breadthDirection === 'flat' ? d.ret === 0 : breadthDirection === 'down' ? d.ret < 0 : true);
        grid.replaceChildren();
        visible.forEach(d => {
          const b = btn('','mw-cell',() => pick(d.id),'Inspect '+d.id);
          b.style.backgroundColor = d.ret === 0 ? 'var(--p2)' : T.heatColor(d.ret, 0.15 + 0.64 * Math.sqrt(Math.abs(d.ret) / max));
          b.append(el('b','',shortOf(d.id)),el('span','',percent(d.ret))); b.title=full(d.id); grid.append(b);
        });
        count.textContent = breadthDates === 'matched' ? (bounds
          ? 'Showing '+visible.length+' of '+eligible.length+' markets with benchmark dates '+bounds[0]+' to '+bounds[1]+'.'
          : 'Benchmark dates unavailable. Choose all date windows or another benchmark.') : visible.length
          ? 'Showing '+visible.length+' of '+ranked.length+' ranked markets.'
          : 'No ranked markets match this direction.';
      }
      paint();
      box.append(bar,filter,dateFilter,count,grid,muted('Ranked by price change. Matching dates compares start and end only; intermediate sessions may differ.')); return box;
    }
    function rotation(large) {
      const box = card('Rotation vs '+ shortOf(bench),large ? jump('Matrix','matrix') : jump('Replay','rotation'));
      const base = rows(bench), pane = group('plot'), list = group('trailList'), read = muted('');
      const table = group('rotation-table');
      const quadrants = [['Improving',0,0,'var(--bl)'],['Leading',1,0,'var(--up)'],['Lagging',0,1,'var(--dn)'],['Weakening',1,1,'var(--am)']];
      const ends = base.slice(n+5).slice(-63), offset = el('input');
      if (!ends.length) { box.append(muted('Benchmark history is too short for rotation.')); return box; }
      offset.type='range'; offset.min=0; offset.max=ends.length-1; offset.value=offset.max;
      const replay = ends.findIndex(([date]) => date === state.replayDate);
      if (large && replay >= 0) offset.value = replay;
      offset.setAttribute('aria-label','Rotation date');
      const display = el('b'), control = group('slider',el('span','','Replay'),offset,display);
      const aligned = available.filter(id => id !== bench).map(id => [id,A.common(rows(id),base)]);
      if (large) {
        const mode = select('Rotation scale',[['board','Entire board'],['focus','Selected trail']],state.scale || 'board',v=>{state.scale=v;plot();});
        box.firstChild.append(mode);
      }
      function plot() {
        const end = ends[+offset.value][0], trails = aligned.map(([id,r]) => ({id,tail:A.trail(r,n,end)})).filter(d => d.tail.length);
        display.textContent=end;
        pane.replaceChildren(); list.replaceChildren(); table.replaceChildren();
        const chosen = trails.find(d => d.id === focus), selected = chosen || trails[0];
        const isolate = large && state.scale === 'focus';
        const points = isolate ? selected?.tail || [] : trails.flatMap(t => t.tail);
        if (!points.length) { pane.append(muted('No matching observations for this date.')); read.textContent=''; return; }
        const xm = Math.max(0.01,...points.map(p=>Math.abs(p.x)))*1.12, ym = Math.max(0.01,...points.map(p=>Math.abs(p.y)))*1.18;
        const x = p => 232 + p.x / xm * 193, y = p => 130 - p.y / ym * 108;
        const chart = graphic(464,274,'Relative strength versus change in strength through '+end);
        for (const [title,left,top,color] of quadrants) {
          chart.append(svg('rect',{x:20+left*212,y:8+top*122,width:212,height:122,fill:color,opacity:0.09}));
          tag(chart,title.toUpperCase(),{x:left ? 436 : 28, y:top ? 244 : 24, fill:color,'text-anchor':left?'end':'start'});
        }
        line(chart,['232,8','232,252'],'var(--ln2)',1); line(chart,['20,130','444,130'],'var(--ln2)',1);
        tag(chart,'−'+fmt(xm,1)+'%',{x:20,y:269}); tag(chart,'+'+fmt(xm,1)+'%',{x:444,y:269,'text-anchor':'end'});
        tag(chart,'Relative strength →',{x:232,y:269,'text-anchor':'middle'});
        tag(chart,'Momentum ±'+fmt(ym,1)+' pp',{x:-130,y:13,transform:'rotate(-90)','text-anchor':'middle'});
        const describe = d => { const p=d.tail.at(-1); read.textContent = `${shortOf(d.id)} · relative ${percent(p.x)} · momentum ${signed(p.y,2,' pp')} · ${trails.length}/${aligned.length} matched`; };
        describe(selected);
        if (!chosen) read.textContent = shortOf(focus)+' has no relative trail here. Showing '+read.textContent;
        for (const [i,d] of trails.entries()) {
          const color = ink[i % ink.length], on = d === selected, node = svg('g',{opacity:on ? 1 : 0.68});
          const tail = d.tail, last = tail.at(-1);
          line(node,tail.map(p=>`${x(p)},${y(p)}`),color,on ? 2.7 : 1.3);
          for (const [j,p] of tail.entries()) node.append(svg('circle',{cx:x(p),cy:y(p),r:p===last ? (on ? 6 : 4) : 1.6,fill:color,opacity:(j+1)/tail.length}));
          node.style.cursor='pointer'; node.onpointerenter=() => describe(d); node.onclick=() => highlight(d);
          if (on) tag(node,shortOf(d.id),{x:x(last)+(last.x>0?-8:8),y:y(last)-6,'text-anchor':last.x>0?'end':'start',fill:'var(--tx)',class:'mw-tag'});
          if (on) chart.append(node); else if (!isolate) chart.insertBefore(node,chart.querySelector('g'));
          if (!large) continue;
          const [name,,,tone] = quadrants[(last.x>=0 ? 1 : 0) + (last.y<0 ? 2 : 0)];
          const b=action('',()=>highlight(d),'Highlight '+d.id);
          const mark=el('b','',shortOf(d.id)), quadrant=el('span','',name);
          mark.style.color=color; quadrant.style.color=tone;
          b.append(mark,quadrant,el('span','',percent(last.x)),el('span','',signed(last.y,2,' pp')));
          b.setAttribute('aria-pressed',String(on));
          list.append(b);
        }
        function highlight(d) { pick(d.id); }
        pane.append(chart);
        if (large) table.append(group('columns',...['Market','Quadrant','Strength','Momentum'].map(s=>el('span','',s))),list);
      }
      offset.oninput=()=>{ state.replayDate = ends[+offset.value][0]; plot(); }; plot();
      box.append(large ? group('rotation-full',pane,table) : pane,read);
      if (large) {
        box.append(control,muted('Each point measures the change in the market / benchmark price ratio over '+n+' common intervals. Momentum measures the change in that reading over five more intervals. The large dot ends each trail. Replay changes the plot and quadrant list only. Scales adapt to the visible range.'));
      } else box.append(muted('Right = outperforming · up = relative strength rising. Select a trail to compare.'));
      if (staleMarket(quotes[bench])) box.append(el('p','mw-warn','Historical benchmark · check its timestamp.'));
      return box;
    }
    function benchmarkRelationships() {
      const panel = el('details','mw-benchmark-relationships');
      panel.append(el('summary','','Rank relationships with '+shortOf(bench)));
      const pairs = available.filter(id => id !== bench).map(id => ({
        id, risk: A.risk(A.common(rows(id), rows(bench)), n)
      })).filter(d => finite(d.risk?.corr)).sort((a,b) =>
        Math.abs(b.risk.corr)-Math.abs(a.risk.corr) || a.id.localeCompare(b.id));
      if (!pairs.length) {
        panel.append(muted('No other board markets have enough matching history and variation for this benchmark.'));
        return panel;
      }
      const list = el('table','mw-matrix'), header = el('tr');
      list.setAttribute('aria-label','Board markets ranked by absolute correlation with '+shortOf(bench));
      for (const h of ['Market','Correlation','Shared date range']) {
        const cell = el('th','',h); cell.setAttribute('scope','col'); header.append(cell);
      }
      list.append(header);
      for (const {id,risk} of pairs) {
        const row = el('tr'), symbol = el('th'), c = el('td','',fmt(risk.corr,2));
        symbol.setAttribute('scope','row');
        const b = action(shortOf(id), () => { state.benchmarkListOpen = true; pick(id); }, 'Compare '+id+' with '+bench);
        symbol.append(b); row.append(symbol,c,el('td','',risk.points[0][0]+' to '+risk.points.at(-1)[0])); list.append(row);
      }
      panel.append(muted('Strongest relationships first by absolute correlation. Signs and each pair’s own dates are shown. This is not a live signal.'),group('scroll',list));
      panel.open = state.benchmarkListOpen === true;
      panel.addEventListener('toggle', () => { if (panel.isConnected) state.benchmarkListOpen = panel.open; });
      return panel;
    }
    function correlation() {
      const box=card('Return correlation',el('small','',n+' MATCHED INTERVALS'));
      const grid=el('table','mw-matrix'), header=el('tr'); header.append(el('th'));
      for (const id of available) header.append(el('th','',shortOf(id)));
      grid.append(header);
      const detail=muted('Select a cell to use its row as the market and its column as the benchmark.');
      for (const a of available) {
        const tr=el('tr'); tr.append(el('th','',shortOf(a)));
        for (const b of available) {
          const r=A.risk(A.common(rows(a),rows(b)),n), cell=el('td');
          const label=`${a} vs ${b} · ${fmt(r?.corr,2)}`+(r ? ` · ${r.points[0][0]} – ${r.points.at(-1)[0]}`:' · insufficient history');
          const button=btn(fmt(r?.corr,2),'mw-mx',() => { bench=b; pick(a); },label);
          button.title=label; button.disabled=!finite(r?.corr);
          if (!button.disabled) button.style.backgroundColor=T.heatColor(r.corr,Math.abs(r.corr) * 0.86);
          button.onfocus=button.onpointerenter=()=>{ detail.textContent=label; };
          button.setAttribute('aria-pressed',String(a===focus && b===bench));
          cell.append(button); tr.append(cell);
        }
        grid.append(tr);
      }
      box.append(benchmarkRelationships(),detail,group('scroll',grid),muted('Pearson correlation of price returns between shared dates. Each pair can cover a different period. Green is positive, red is negative. A dash indicates missing history or no variation.'));
      return box;
    }
    function volatility(large) {
      const all=S.opts?.underlyings || {}, symbols=Object.keys(all);
      const box=card('Implied volatility');
      if (!symbols.length) { box.append(muted('No delayed options chain available.')); return box; }
      const symbol = symbols.includes(chain) ? chain : symbols.includes(focus) ? focus : symbols.includes('SPY') ? 'SPY' : symbols[0];
      const u=all[symbol], slices=A.surface(u,new Date().toISOString().slice(0,10));
      const choice=select('Option underlying',symbols.map(id=>[id,id]),symbol,id=>{state.unavailable=null;chain=id;draw();});
      box.firstChild.append(choice);
      if (symbol !== focus) box.append(muted('Separate chain · '+symbol+' · market selection '+shortOf(focus)));
      if (S.opts.stale || stale(u)) box.append(el('p','mw-warn','Stale option snapshot'));
      box.append(muted('Cboe delayed · '+stamp(u.asOf)));
      if (!slices.some(s=>s.nodes.size)) { box.append(muted('No valid two-sided quotes for unexpired options.')); return box; }
      const strikes = [...new Set(slices.flatMap(s=>[...s.nodes.keys()]))].sort((a,b)=>a-b);
      // Use strike position on each listed chain. Mark the actual strike in every readout.
      const counts = new Map(strikes.map(k=>[k,slices.filter(s=>s.nodes.has(k)).length]));
      const grid = strikes.filter(k=>counts.get(k)>=Math.min(2,slices.length));
      const surface = group('plot'), output=muted(''), angle=el('input');
      angle.type='range'; angle.min='-65'; angle.max='65'; angle.value=state.az ?? 32; angle.setAttribute('aria-label','Rotate surface');
      const first = slices.find(s=>s.nodes.size);
      const quote = (s,q) => { output.textContent=`${s.date} · ${q.strike} ${q.side} · IV ${fmt(q.iv,2)}% · bid ${fmt(q.bid,2)} / ask ${fmt(q.ask,2)}`; };
      quote(first,[...first.nodes.values()].sort((a,b)=>Math.abs(a.strike-u.price)-Math.abs(b.strike-u.price))[0]);
      function plot() {
        state.az=Number(angle.value);
        const nodes=slices.flatMap(s=>grid.map(k=>s.nodes.get(k)?.iv)).filter(finite);
        if (grid.length<2 || slices.length<2) { surface.replaceChildren(muted('Insufficient overlapping strikes for a surface.')); return; }
        const lo=Math.min(...nodes),hi=Math.max(...nodes), a=state.az*Math.PI/180;
        const chart=graphic(448,255,symbol+' implied volatility by listed strike and expiry');
        const norm=v=>(v-lo)/(hi-lo||1);
        const pt = (i,j,z) => {
          const x=(grid[i]-grid[0])/(grid.at(-1)-grid[0])-0.5, y=j/(slices.length-1)-0.5;
          return [223+265*x*Math.cos(a)+178*y*Math.sin(a),155+100*x*Math.sin(a)-108*y*Math.cos(a)-78*z];
        };
        for (const z of [0,0.5,1]) {
          line(chart,[pt(0,0,z),pt(0,slices.length-1,z),pt(grid.length-1,slices.length-1,z)],'var(--ln2)',1);
          tag(chart,fmt(lo+z*(hi-lo),1)+'%',{x:4,y:182-78*z});
        }
        const shapes=[];
        for (const [j,s] of slices.entries()) {
          for (const [i,k] of grid.entries()) {
            const q=s.nodes.get(k); if (!q) continue;
            const p=pt(i,j,norm(q.iv)), color=T.OptLab?.ivColor?.(norm(q.iv)) || 'var(--am)';
            const ns = [q,s.nodes.get(grid[i+1]),slices[j+1]?.nodes.get(grid[i+1]),slices[j+1]?.nodes.get(k)];
            if (ns.every(Boolean)) {
              const corners = [p,pt(i+1,j,norm(ns[1].iv)),pt(i+1,j+1,norm(ns[2].iv)),pt(i,j+1,norm(ns[3].iv))];
              shapes.push([pt(i,j,0)[1],svg('polygon',{points:corners.join(' '),fill:color,'fill-opacity':0.92,stroke:'var(--p)','stroke-width':0.75})]);
            }
            const point=svg('circle',{cx:p[0],cy:p[1],r:2.7,fill:color});
            point.onpointerenter=point.onclick=()=>quote(s,q); shapes.push([pt(i,j,0)[1]+0.1,point]);
          }
        }
        shapes.sort((a,b)=>a[0]-b[0]).forEach(([,node])=>chart.append(node));
        tag(chart,`Strike ${grid[0]} – ${grid.at(-1)}`,{x:12,y:248});
        tag(chart,'Expiry '+slices[0].date.slice(5)+' → '+slices.at(-1).date.slice(5),{x:435,y:248,'text-anchor':'end'});
        surface.replaceChildren(chart);
      }
      plot(); angle.oninput=plot;
      box.append(surface,group('slider',el('span','','Rotate'),angle,jump(large?'Model lab':'Inspect',large?'optlab':'surfaces',symbol)),output);
      if (large) {
        const tbl=el('table','mw-quotes'), h=el('tr'); h.append(el('th','','Strike / expiry'));
        for (const s of slices) h.append(el('th','',s.date)); tbl.append(h);
        for (const k of strikes) {
          const row=el('tr'); row.append(el('th','',k));
          for (const s of slices) {
            const cell=el('td'), q=s.nodes.get(k);
            if (q) {
              const b=action(fmt(q.iv,2)+'%',()=>quote(s,q),`${s.date} ${k} ${q.side} IV ${fmt(q.iv,2)} percent, bid ${q.bid}, ask ${q.ask}`);
              b.onfocus=()=>quote(s,q); cell.append(b);
            } else cell.textContent='—';
            row.append(cell);
          }
          tbl.append(row);
        }
        box.append(muted('Quoted IV for puts below spot and calls at or above spot. Only positive two-sided markets qualify. The mesh joins adjacent displayed nodes on strikes shared by at least two expiries, spaced by expiry order. The table includes every qualifying strike. Select a cell for the bid and ask.'),
          group('tools',jump('Full chain','options',symbol),jump('Volatility','vol')),group('scroll',tbl));
      }
      return box;
    }
    function headlines() {
      const box=card('Headlines',jump('Newsroom','news')), list=group('feed');
      const matches=PG.matchNews([shortOf(focus),quotes[focus]?.name],10);
      const filter=select('News filter',[['all','Latest'],['focus',shortOf(focus)+' mentions'],['official','Official releases']],state.news || 'all',v=>{state.news=v; paint();});
      function paint() {
        list.replaceChildren();
        const items=filter.value==='focus'? matches : filter.value==='official' ? S.briefing.filter(h=>h.kind==='official-release') : S.briefing;
        for (const h of items.slice(0,10)) {
          const b=btn('','mw-story',()=>PG.open('article',h));
          b.append(el('small','',`${h.source || 'Source unavailable'} · ${stamp(h.publishedAt)}`),el('span','',h.title));
          list.append(b);
        }
        if (!list.children.length) list.append(muted('No matching headlines in the loaded feed.'));
      }
      paint(); box.append(filter,list); return box;
    }
    function rates() {
      const box=card('Yield curve',jump('Rate outlook','wirp'));
      const choices=Object.entries(M.AREAS).map(([id,a])=>[id,a.label]);
      if (choices.length) box.append(select('Curve market',choices,area,k=>{area=k;draw();}));
      const c=T.curveChart(area,{W:425,H:152});
      if (c) {
        const v=c.view;
        box.append(c.chart,muted('Solid '+v.latestDate+' · dashed '+(v.monthDate||'unavailable')),
          group('pair',el('b','','10Y '+fmt(v.tenYear,2)+(finite(v.tenYear)?'%':'')),
            el('b','',v.spread ? v.spread.label+' '+signed(v.spread.bp,0,' bp') : 'Slope unavailable')),
          muted(c.curve.source));
      } else box.append(muted('Curve unavailable for this market.'));
      box.append(group('tools',jump('Macro','macro'),jump('Market memory','memory')));
      return box;
    }
    const meetings = () => (S.schedule?.banks || []).map(b=>({b,next:M.nextDecision(b),rate:M.policyRate(b.currency,S.desk)}))
      .sort((a,b)=>(a.next?.date||'z').localeCompare(b.next?.date||'z'));
    const earnings = () => (S.earn?.events || []).filter(e=>e.date>=new Date().toISOString().slice(0,10)).sort((a,b)=>a.date.localeCompare(b.date));
    function calendar() {
      const box=card('Event watch',jump('Calendar','cal')), list=group('feed');
      const selectView=select('Event type',[['banks','Central banks'],['earnings','Earnings'],['macro','High impact']],state.events||'banks',v=>{state.events=v;paint();});
      function paint() {
        list.replaceChildren();
        function add(title,meta,open) {
          const button=btn('','mw-story',open); button.append(el('b','',title),el('small','',meta)); list.append(button);
        }
        if (selectView.value==='banks') for (const {b,next,rate} of meetings()) {
          const flag=rate && M.lastDecisionBefore(b)>rate.observationDate;
          add(`${b.short} · ${rate?.display||'—'} · ${next?.date||'No date'}`,rate ? `${rate.source} · ${rate.observationDate}${flag?' · newer decision pending in feed':''}`:'Rate unavailable',()=>PG.open('cb',b.short));
        }
        if (selectView.value==='earnings') {
          if (S.earn?.stale) list.append(el('p','mw-warn','Saved calendar · verify earnings dates with the issuer.'));
          for (const e of earnings()) add(e.date+' · '+e.symbol+' · '+e.time, e.name+' · EPS forecast '+fmt(e.epsForecast,2),()=>PG.open('earnprev',e.symbol));
        }
        if (selectView.value==='macro') for (const e of T.nextEvents(null,15)) add(e.currency+' · '+e.title,stamp(e.time)+' · '+e.source,()=>PG.open('cal'));
        if (!list.children.length) list.append(muted('No upcoming entries in the current feed.'));
      }
      paint(); box.append(selectView,list); return box;
    }
    function research() {
      const box=card('Research tools',jump('Risk','trisk'));
      const rows=[
        ['Explore', [['Scanner','scan'],['Order flow','oflow'],['Depth','dom'],['Factors','factorloop']]],
        ['Read', [['Call review','transcripts'],['Earnings','earnprev'],['Filings','filings'],['Committee','committee']]],
        ['Challenge', [['Backtest','btest',focus],['Volatility','vstat',focus],['Portfolio risk','mcvar'],['Optimize','optim']]],
        ['Plan', [['Daily plan','tplan'],['Validator','tvalid'],['Journal','journal'],['Analytics','tstats']]]
      ];
      for (const [name,tools] of rows) box.append(el('small','',name.toUpperCase()),group('tools',...tools.map(args=>jump(...args))));
      box.append(muted('Research only. Some tools use your plan allowance. Check the symbol and assumptions in each tool.')); return box;
    }
    function brief() {
      const items = ['FYNX · '+board+' · '+stamp(S.mk.generatedAt),S.mk.source,
        `${ranked.length}/${ids.length} current markets · ${ranked.filter(r=>r.ret>0).length} rising over ${n} observed intervals.`];
      if (ranked.length) items.push('Highest return · '+full(ranked[0].id)+' '+percent(ranked[0].ret),'Lowest return · '+full(ranked.at(-1).id)+' '+percent(ranked.at(-1).ret));
      items.push(full(focus)+' vs '+shortOf(bench));
      if (stats) items.push(`${stats.points[0][0]} to ${stats.points.at(-1)[0]} · ${percent(stats.left)} vs ${percent(stats.right)} · maximum drawdown ${percent(stats.dd)} · correlation ${fmt(stats.corr,2)}`);
      else items.push('No matching comparison history.');
      if (staleMarket(quotes[focus]) || staleMarket(quotes[bench])) items.push('Historical comparison only · stale input.');
      const events = meetings().filter(r=>r.next).slice(0,3).map(({b,next})=>next.date+' · '+b.name+' · '+b.calendarURL);
      events.push(...T.nextEvents(null,3).map(e=>stamp(e.time)+' · '+e.currency+' '+e.title+' · '+e.source));
      events.push(...earnings().slice(0,4).map(e=>e.date+' · '+e.symbol+' earnings · '+e.time+' · Nasdaq'+(S.earn?.stale?' · saved calendar, verify date':'')));
      items.push('Upcoming events',...(events.length ? events : ['No upcoming events available.']),'Latest headlines',
        ...(S.briefing.length ? S.briefing.slice(0,5).map(h=>`${h.title} — ${h.source} · ${stamp(h.publishedAt)} ${h.url||''}`) : ['Headlines unavailable.']),
        'Review liquidity, fees and event timing before testing any rule. No execution or return forecast.');
      const report=el('div','mw-report');
      items.forEach((s,i)=>report.append(el(i===0 || ['Upcoming events','Latest headlines'].includes(s) ? 'h3':'p','',s)));
      return card('Market briefing',action('Download brief',()=>saveText(items.join('\n\n'),'fynx-briefing.txt')),report);
    }
    draw();
  }

  function transcriptView(host,state) {
    const panes=group('duo'), output=group('duo');
    const entries=['Previous call','Current call'].map((label,i)=>{
      const name=el('input','mw-select'), text=el('textarea','mw-text');
      name.placeholder='Company, date and source'; name.setAttribute('aria-label',label+' source');
      text.placeholder='Paste a public transcript with line breaks'; text.setAttribute('aria-label',label+' transcript');
      text.spellcheck=false; name.value=state['source'+i]||''; text.value=state['raw'+i]||'';
      name.oninput=text.oninput=()=>{ state['source'+i]=name.value; state['raw'+i]=text.value; output.replaceChildren(); };
      panes.append(card(label,null,name,text)); return {name,text};
    });
    function review() {
      output.replaceChildren();
      if (!entries.some(e=>e.text.value.trim())) { output.append(muted('Paste a transcript first.')); return; }
      if (entries.some(e=>e.text.value.trim() && !e.name.value.trim())) { output.append(muted('Add a source for each transcript before reviewing.')); return; }
      const results=entries.map(e=>A.excerpts(e.text.value));
      for (let i=0;i<results[0].length;i++) for (let col=0;col<2;col++) {
        const {topic,hits}=results[col][i], e=entries[col], list=group('feed');
        for (const hit of hits.slice(0,50)) list.append(group('excerpt',el('b','','L'+hit.line),el('span','',hit.s)));
        output.append(card(topic,el('small','',e.text.value.trim() ? hits.length+' lines':'No text'),muted(e.name.value),
          hits.length ? list : muted('No matching lines.'),...(hits.length>50 ? [muted('First 50 matches shown.')] : [])));
      }
    }
    host.append(muted('Compare management statements by topic. English keyword matching shows the source lines, including negations. Review the full context. No voice analysis or inference of intent. Text stays in this page’s memory.'),
      panes,group('tools',action('Compare excerpts',review),action('Clear text',()=>{ for (const e of entries) { e.name.value=e.text.value=''; e.text.oninput(); } }),jump('Earnings preview','earnprev'),jump('Filings','filings')),output);
  }
  for (const [route,label] of Object.entries(views)) {
    PG.add(route,route==='monitor'?'Market monitor':label,(host,arg)=>page(host,arg,route));
    T.PAGE_NAMES.push(route.toUpperCase());
  }
  T.PANELS.monitor=['MONITOR','Market monitor','monitor'];
  T.PANEL_DESC.monitor='Linked cross-asset chart wall, rotation, implied volatility and market briefing';
  T.LINK_LABEL.monitor='Open monitor';
  T.EXTRA_GROUPS.push(['Market monitor',['monitor']]);
  T.RENDER.monitor=()=>{
    const host=T.panel('monitor'); if (!host) return;
    const qs=T.MKQ(), grid=group('wall');
    for (const id of ['SPY','QQQ','GC=F','CL=F','EURUSD=X','BTC-USD']) {
      const q=qs[id], pts=A.history(q).slice(-22); if (pts.length<22) continue;
      const v=A.change(pts[0][1],pts.at(-1)[1]), b=btn('','mw-tile',()=>PG.open('monitor',id),'Monitor '+id);
      b.append(group('pair',el('b','',shortOf(id)),number(v)),spark(pts,v),el('small','',pts.at(-1)[0]+(staleMarket(q)?' · Stale':''))); grid.append(b);
    }
    host.append(grid.children.length ? grid : muted('Market history unavailable.'),jump('Market monitor','monitor'));
    T.setText('n-monitor','21 intervals · delayed');
  };
});
