/* Hyperliquid public, read-only account and vault snapshots. Addresses belong
 * to the active panel only. Never put a lookup in a URL, storage or chart state. */
(() => {
  'use strict';
  const HLP = '0xdfc24b077bc1425ad1dea75bcb6f8158e10df303';
  const LEADERS = 'https://stats-data.hyperliquid.xyz/Mainnet/leaderboard';
  const PERIODS = [['day','1D'], ['week','1W'], ['month','1M'], ['allTime','All']];
  const RANKS = [['pnl','Profit'], ['loss','Loss'], ['roi','Return'], ['vlm','Volume'], ['value','Account']];
  const TABS = {PORT:'Positions', SUBS:'Sub-accounts', ORD:'Orders', BLOT:'Fills', PERF:'Performance'};
  const valid = a => typeof a === 'string' && /^0x[0-9a-f]{40}$/i.test(a);
  const num = n => (typeof n === 'number' || typeof n === 'string' && n.trim()) && Number.isFinite(+n) ? +n : null;
  const time = v => num(v) > 0 && +v < 8.64e15 ? +v : null;
  const stamp = v => time(v) ? new Date(+v).toISOString().slice(0,19).replace('T',' ') : '—';
  const short = a => a.slice(0,6) + '…' + a.slice(-4);
  const label = n => typeof n === 'string' ? n.replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,40) : '';
  const field = (pairs,key) => Array.isArray(pairs) ? pairs.find(p => Array.isArray(p) && p[0] === key)?.[1] : null;
  const tone = v => num(v) > 0 ? 'pp-up' : num(v) < 0 ? 'pp-down' : '';
  const compact = new Intl.NumberFormat('en-US',{notation:'compact',maximumSignificantDigits:4});
  const detailed = new Intl.NumberFormat('en-US',{maximumFractionDigits:8});
  const fmt = n => num(n) === null ? '—' : detailed.format(+n);
  const amount = (n,sign = false) => num(n) === null ? '—' : (sign && +n > 0 ? '+' : '') +
    (Math.abs(+n) < 1000 ? fmt(+Number(+n).toFixed(Math.abs(+n) >= 1 ? 2 : 8)) : compact.format(+n));
  const pct = n => num(n) === null ? '—' : (+n > 0 ? '+' : '') + (100 * +n).toFixed(2) + '%';
  const sum = (rows,get) => {
    if (!Array.isArray(rows)) return null;
    let total = 0;
    for (const row of rows) {
      const n = num(get(row));
      if (n === null) return null;
      total += n;
    }
    return total;
  };
  const openPnl = state => sum(state?.assetPositions,p => p?.position?.unrealizedPnl);
  const notional = fill => num(fill?.px) > 0 && num(fill?.sz) > 0 ? +fill.px * +fill.sz : null;
  const distance = (order,quote) => num(order?.limitPx) > 0 && num(quote?.price) > 0 ?
    +order.limitPx / +quote.price - 1 : null;
  const balanceType = mode => {
    if (mode === 'unifiedAccount') return 'Unified account';
    if (mode === 'portfolioMargin') return 'Portfolio margin';
    if (mode === 'disabled') return 'Separate balances';
    if (mode === 'dexAbstraction') return 'DEX abstraction';
    return mode === 'default' ? 'Default' : 'Unknown';
  };

  // Retain only the top hundred entries per period and metric, not the full
  // multi-megabyte snapshot. Volume must be strictly over $100k for that window.
  function rankings(rows) {
    if (!Array.isArray(rows) || !rows.some(r => valid(r?.ethAddress))) throw Error('No rankings');
    const result = {};
    for (const [period] of PERIODS) {
      const eligible = [];
      for (const r of rows) {
        if (!valid(r?.ethAddress)) continue;
        const w = field(r.windowPerformances,period);
        if (num(w?.vlm) > 100000) eligible.push({address:r.ethAddress, name:label(r.displayName),
          value:num(r.accountValue), vlm:num(w.vlm), roi:num(w.roi), pnl:num(w.pnl)});
      }
      result[period] = {};
      for (const [rank] of RANKS) {
        const key = rank === 'loss' ? 'pnl' : rank;
        result[period][rank] = eligible.filter(r => r[key] !== null &&
          (rank !== 'loss' || r.pnl < 0) && (rank !== 'pnl' || r.pnl > 0))
          .sort((a,b) => rank === 'loss' ? a.pnl-b.pnl : b[key]-a[key]).slice(0,100);
      }
    }
    return result;
  }
  function series(points) {
    const out = [];
    if (Array.isArray(points)) for (const p of points) {
      if (!Array.isArray(p) || !time(p[0]) || num(p[1]) === null) continue;
      if (out.length && +p[0] === out.at(-1)[0]) out.pop();
      if (!out.length || +p[0] > out.at(-1)[0]) out.push([+p[0],+p[1]]);
    }
    return out;
  }
  if (typeof window === 'undefined') {
    if (typeof module !== 'undefined') module.exports = {rankings,series,valid,pct,amount,openPnl,notional,distance,balanceType};
    return;
  }
  let snapshot, pending;
  function leaders(refresh) {
    if (pending) return pending;
    if (!refresh && snapshot && Date.now()-snapshot.fetched < 30 * 60000) return Promise.resolve(snapshot);
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(),60000);
    pending = fetch(LEADERS,{credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal,
      cache:refresh ? 'reload' : 'default'}).then(async res => {
      if (!res.ok) throw Error('Leaderboard unavailable');
      const at = Date.parse(res.headers.get('Last-Modified'));
      const data = rankings((await res.json()).leaderboardRows);
      return snapshot = {data,at,fetched:Date.now()};
    }).finally(() => { clearTimeout(timer); pending = null; });
    return pending;
  }

  window.FynxPerpTraders = ctx => {
    const {host,code,T,info,state,trader} = ctx, {el,btn,svg} = T;
    const prefs = state.traders ||= {period:'month',rank:'pnl',metric:'pnlHistory',dex:''};
    const root = el('div','ppt-root'), controls = el('div','pp-tools ppt-tools'), body = el('div','ppt-data');
    const note = text => el('p','pp-note ppt-note',text);
    const button = (text,action,cls = '') => btn(text,cls,action);
    const append = (node,content) => {
      if (content?.nodeType) node.append(content);
      else node.textContent = content ?? '—';
      return node;
    };
    const tint = (v,text = amount(v,true)) => el('span',tone(v),text);
    const goto = (address,name) => {
      if (!valid(address)) return '—';
      const b = button(label(name) || short(address),() => trader(address,'PORT'),'ppt-link');
      b.title = address; b.setAttribute('aria-label', 'Positions for ' + b.textContent + ' ' + address);
      return b;
    };
    const contract = coin => {
      const id = typeof coin === 'string' && !coin.startsWith('@') && ctx.resolve(coin);
      return id ? button(coin,() => ctx.open('GP',id),'ppt-link') : label(coin);
    };
    const badges = items => {
      const tray = el('div','ppt-badges');
      for (const [k,v] of items) {
        const part = el('div'); part.append(el('span','',k),append(el('b'),v)); tray.append(part);
      }
      body.append(tray);
    };
    function toggles(items,selected,change) {
      const g = el('div','ppt-toggle');
      for (const [k,name] of items) {
        const b = button(name,() => {
          if (k === selected) return;
          const focused = document.activeElement === b;
          change(k);
          if (focused && root.isConnected) {
            const active = [...root.querySelectorAll('.ppt-toggle [aria-pressed="true"]')].find(x => x.textContent === name);
            active?.focus({preventScroll:true});
          }
        },k === selected ? 'pp-on' : '');
        b.setAttribute('aria-pressed',String(k === selected)); g.append(b);
      }
      return g;
    }
    function table(titles,rows,render,empty) {
      if (!rows.length) return body.append(note(empty));
      const box = el('div','ppt-scroll'), grid = el('table','pp-table ppt-table');
      const header = grid.createTHead().insertRow(), data = grid.createTBody();
      for (const title of titles) { const th = el('th','',title); th.scope = 'col'; header.append(th); }
      let i = 0;
      const more = button('Show next 100',add,'ppt-more');
      function add() {
        const end = Math.min(i + 100, rows.length);
        for (; i < end; i++) {
          const row = data.insertRow();
          for (const item of render(rows[i],i)) append(row.insertCell(),item);
        }
        if (i >= rows.length) more.remove();
      }
      box.append(grid,more); body.append(box); add();
    }
    root.append(controls,body); host.append(root);
    let ticket = 0;
    const cleanup = () => { ++ticket; };
    async function load(fn,draw,message,retry) {
      const id = ++ticket;
      const progress = note(message); progress.setAttribute('role','status'); body.replaceChildren(progress);
      try {
        const data = await fn();
        if (ticket !== id || !root.isConnected) return;
        body.replaceChildren(); draw(data);
      } catch {
        if (ticket !== id || !root.isConnected) return;
        body.replaceChildren(note('Hyperliquid data unavailable. Check the connection or try again.'),button('Retry',retry));
      }
    }
    function top(force = false) {
      const retry = () => top(true);
      function draw(snap) {
        const {period,rank} = prefs;
        const bar = el('div','pp-tools ppt-tools');
        const refresh = button('Refresh',retry);
        refresh.title = 'Download the latest Hyperliquid leaderboard (about 40 MB)';
        const redraw = () => { body.replaceChildren(); draw(snap); };
        bar.append(toggles(PERIODS,period,key => { prefs.period = key; redraw(); }),
          toggles(RANKS,rank,key => { prefs.rank = key; redraw(); }),refresh);
        body.append(bar);
        body.append(note('Hyperliquid · ' + (time(snap.at) ? 'as of ' + stamp(snap.at) : 'retrieved ' + stamp(snap.fetched)) +
          ' UTC · Volume > $100K · Returns may include sub-accounts.'));
        table(['Trader','Account $','P&L $','Return','Volume $'],snap.data[period][rank],(r,i) => {
          const name = el('span','ppt-name');
          name.append(el('span','',String(i+1)),goto(r.address,r.name));
          return [name,amount(r.value),tint(r.pnl),tint(r.roi,pct(r.roi)),amount(r.vlm)];
        },'No qualifying traders for this period and metric.');
      }
      if (!force && !pending && (!snapshot || Date.now()-snapshot.fetched >= 30 * 60000) &&
          (navigator.connection?.saveData || navigator.connection?.type === 'cellular' || matchMedia('(max-width: 680px)').matches)) {
        body.replaceChildren(note('The full public leaderboard download is about 40 MB. Rankings are shared across panels in this tab.'),button('Load rankings',retry));
        return;
      }
      load(() => leaders(force),draw,'Ranking the Hyperliquid leaderboard · about 40 MB…',retry);
    }
    if (code === 'TOP') { top(); return cleanup; }

    const vault = code === 'VLT';
    const address = valid(ctx.address) ? ctx.address : vault ? HLP : '';
    const input = el('input','ppt-address');
    input.type = 'text'; input.autocomplete = 'off'; input.spellcheck = false; input.autocapitalize = 'off';
    input.placeholder = vault ? 'Public vault address · 0x…' : 'Public account address · 0x…';
    input.setAttribute('aria-label',input.placeholder); input.value = address;
    const submit = () => {
      const value = input.value.trim();
      if (!valid(value)) {
        input.setCustomValidity('Enter a public address with 0x and 40 hexadecimal characters.');
        input.reportValidity(); return;
      }
      if (value === address) query(); else trader(value,code);
    };
    input.oninput = () => input.setCustomValidity('');
    input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); submit(); } };
    controls.append(input,button('Go',submit));
    if (vault) controls.append(button('HLP',() => trader(HLP,'VLT')));
    else {
      controls.append(button('Top traders',() => ctx.open('TOP')));
      root.insertBefore(toggles(Object.entries(TABS),code,k => trader(address,k)),body);
    }
    if (!address) {
      body.append(note('Enter a public Hyperliquid address or choose a trader from the rankings. Lookups go directly to Hyperliquid. Never enter a private key.'));
      return cleanup;
    }
    if (code === 'PORT' || code === 'ORD') {
      const venue = el('select'); venue.setAttribute('aria-label','Perpetual exchange');
      const dexes = new Set();
      function add(id) {
        if (dexes.has(id)) return;
        dexes.add(id); venue.add(new Option(id || 'Native',id,false,id === prefs.dex));
      }
      function discover() {
        for (const m of ctx.markets()) if (m.coin.includes(':')) add(m.coin.split(':')[0]);
      }
      add(''); if (prefs.dex) add(prefs.dex);
      discover(); ctx.onTick?.(discover);
      venue.onchange = () => { prefs.dex = venue.value; query(); };
      controls.append(venue);
    }
    function positions(data) {
      const shared = ['unifiedAccount','portfolioMargin'].includes(data.mode);
      const hasPositions = Array.isArray(data.assetPositions) && !!data.marginSummary;
      const hasBalances = Array.isArray(data.spot?.balances);
      if (!hasPositions && !hasBalances) throw Error();
      const m = data.marginSummary;
      const bar = el('div','pp-tools ppt-tools');
      const section = prefs.positionView || (hasPositions ? 'positions' : 'balances');
      bar.append(toggles([['positions','Perps'],['balances',shared ? 'Shared balances' : 'Spot balances']],section,
        k => { prefs.positionView = k; body.replaceChildren(); render(data); }),
        el('span','',balanceType(data.mode)));
      body.append(bar);
      if (section === 'balances') {
        if (!hasBalances) return body.append(note('Token balances unavailable. Choose Go to retry.'));
        table(['Token','Total','On hold'],data.spot.balances,r => [label(r.coin),fmt(r.total),fmt(r.hold)],
          'No token balances reported.');
        return;
      }
      if (!hasPositions) return body.append(note('Positions unavailable. Choose Go to retry.'));
      badges([...(shared ? [] : [['Perp equity $',amount(m.accountValue)]]),['Notional $',amount(m.totalNtlPos)],
        ['Margin $',amount(m.totalMarginUsed)],['Open P&L $',tint(openPnl(data))]]);
      const rows = data.assetPositions.map(r => r.position).filter(Boolean).sort((a,b) => num(b.positionValue)-num(a.positionValue));
      table(['Contract','Size','Entry','Value $','Open P&L $','ROE','Liq. price','Leverage'],rows,p =>
        [contract(p.coin),tint(p.szi,fmt(p.szi)),fmt(p.entryPx),amount(p.positionValue),tint(p.unrealizedPnl),
          tint(p.returnOnEquity,pct(p.returnOnEquity)),fmt(p.liquidationPx),p.leverage?.value ? fmt(p.leverage.value)+'× '+label(p.leverage.type) : '—'],
        'No open positions on this exchange. Check sub-accounts for separate activity.');
    }
    function subaccounts(list) {
      if (list !== null && !Array.isArray(list)) throw Error();
      const rows = (list || []).slice().sort((a,b) =>
        num(b.clearinghouseState?.marginSummary?.totalNtlPos)-num(a.clearinghouseState?.marginSummary?.totalNtlPos));
      table(['Sub-account','Address','Perp value $','Notional $','Open P&L $','Positions','Margin $'],rows,a => {
        const s = a.clearinghouseState, m = s?.marginSummary;
        return [goto(a.subAccountUser,a.name),valid(a.subAccountUser) ? short(a.subAccountUser) : '—',amount(m?.accountValue),
          amount(m?.totalNtlPos),tint(openPnl(s)),s?.assetPositions?.length,amount(m?.totalMarginUsed)];
      },'No public sub-accounts reported for this address.');
    }
    const side = r => r.side === 'A' ? tint(-1,'Sell') : r.side === 'B' ? tint(1,'Buy') : '—';
    function ledger(list) {
      if (!Array.isArray(list)) throw Error();
      const orders = code === 'ORD', k = orders ? 'timestamp' : 'time';
      const rows = list.slice().sort((a,b) => time(b[k]) - time(a[k]));
      if (orders) {
        const quotes = new Map(ctx.markets().map(q => [q.coin,q]));
        table(['Contract','Side','Left','Original','Limit','vs. mark','Order type','Trigger','Reduce only','Placed UTC'],rows,r => {
          const q = quotes.get(r.coin);
          const gap = q && time(q.at) && Math.abs(received-q.at) < 20000 ? distance(r,q) : null;
          return [contract(r.coin),side(r),fmt(r.sz),fmt(r.origSz),fmt(r.limitPx),tint(gap,pct(gap)),r.orderType,
            r.isTrigger ? r.triggerCondition : '—',typeof r.reduceOnly === 'boolean' ? (r.reduceOnly ? 'Yes' : 'No') : '—',stamp(r.timestamp)];
        },'No open orders on this exchange.');
      } else {
        const perps = rows.filter(r => typeof r.coin === 'string' && !r.coin.startsWith('@') && !r.coin.includes('/'));
        if (perps.length) badges([['Perp fills',String(perps.length)],['Perp traded $',amount(sum(perps,notional))],
          ['Closed P&L $',tint(sum(perps,r => r.closedPnl))],['Since UTC',stamp(perps.at(-1).time).slice(0,16)]]);
        table(['Contract','Side','Price','Size','Value','Closed P&L','Fee','Action','Fill UTC'],rows,
          r => [contract(r.coin),side(r),fmt(r.px),fmt(r.sz),amount(notional(r)),tint(r.closedPnl),fmt(r.fee)+' '+label(r.feeToken),r.dir,stamp(r.time)],
          'No recent fills reported for this address.');
      }
    }
    function graph(points,metric) {
      if (points.length < 2) return body.append(note('Too few observations to plot this period.'));
      const start = points[0][0], end = points.at(-1)[0];
      const values = points.map(p => p[1]), lo = Math.min(...values), hi = Math.max(...values);
      const x = t => 8+484*(t-start)/(end-start);
      const y = v => hi === lo ? 72 : 128-112*(v-lo)/(hi-lo);
      const color = metric === 'Value' ? 'var(--pp-accent)' : values.at(-1) < 0 ? 'var(--pp-down)' : 'var(--pp-up)';
      const canvas = svg('svg',{class:'ppt-chart',viewBox:'0 0 500 144',preserveAspectRatio:'none',role:'img',
        'aria-label':metric+' from $'+fmt(values[0])+' to $'+fmt(values.at(-1))+' · range $'+fmt(lo)+' to $'+fmt(hi)});
      for (const v of [16,72,128]) canvas.append(svg('path',{d:'M8 '+v+'H492',stroke:'var(--pp-line)'}));
      if (lo < 0 && hi > 0) canvas.append(svg('path',{d:'M8 '+y(0)+'H492',stroke:'var(--pp-muted)','stroke-dasharray':'4 4'}));
      const line = points.map(([t,v]) => x(t)+','+y(v)).join(' ');
      const cursor = svg('line',{y1:6,y2:138,stroke:'var(--pp-muted)'}), marker = svg('circle',{r:3,fill:color});
      canvas.append(svg('polygon',{points:'8,139 '+line+' 492,139',fill:color,opacity:.09}),
        svg('polyline',{points:line,stroke:color,'stroke-width':1.7,'vector-effect':'non-scaling-stroke',fill:'none'}),cursor,marker);
      const focus = el('div','ppt-trace'), readout = el('div','ppt-readout');
      focus.tabIndex = 0; focus.setAttribute('role','slider'); focus.setAttribute('aria-label',metric+' history, use arrow keys');
      focus.setAttribute('aria-valuemin','0'); focus.setAttribute('aria-valuemax',points.length-1);
      let current;
      function show(i) {
        current = Math.max(0,Math.min(i,points.length-1));
        const [t,v] = points[current];
        cursor.setAttribute('x1',x(t)); cursor.setAttribute('x2',x(t));
        marker.setAttribute('cx',x(t)); marker.setAttribute('cy',y(v));
        readout.textContent = stamp(t)+' UTC · '+metric+' $'+fmt(v);
        focus.setAttribute('aria-valuenow',current); focus.setAttribute('aria-valuetext',readout.textContent);
      }
      canvas.onpointermove = e => {
        const rect = canvas.getBoundingClientRect(), px = 500*(e.clientX-rect.left)/rect.width;
        let i = 0;
        while (i+1 < points.length && px > (x(points[i][0])+x(points[i+1][0]))/2) i++;
        show(i);
      };
      canvas.onpointerleave = () => show(points.length-1);
      focus.onkeydown = e => {
        const i = {ArrowLeft:current-1,ArrowRight:current+1,End:points.length-1,Home:0}[e.key];
        if (i !== undefined) { e.preventDefault(); e.stopPropagation(); show(i); }
      };
      const axis = el('div','ppt-axis');
      axis.append(el('span','',stamp(start).slice(0,16)),el('span','',stamp(end).slice(0,16)));
      show(points.length-1); focus.append(readout,canvas,axis); body.append(focus);
    }
    function performance(data) {
      const portfolio = vault ? data?.portfolio : data;
      if (vault && !data) return body.append(note('No vault was found at this address. Enter a vault address or choose HLP.'));
      if (!Array.isArray(portfolio)) throw Error();
      if (vault) {
        if (data.vaultAddress?.toLowerCase() !== address.toLowerCase()) throw Error();
        const head = el('div','pp-tools ppt-tools');
        head.append(el('b','',label(data.name)),button('Positions',() => trader(address,'PORT')));
        if (valid(data.leader)) head.append(button('Leader',() => trader(data.leader,'PORT')));
        body.append(head);
        badges([['Reported APR',tint(data.apr,pct(data.apr))],['Leader fee',pct(data.leaderCommission)],
          ['Deposits',data.allowDeposits === true ? 'Open' : data.allowDeposits === false ? 'Closed' : '—']]);
        if (data.description) body.append(note(String(data.description).slice(0,480)));
        const children = data.relationship?.data?.childAddresses;
        if (Array.isArray(children) && children.some(valid)) {
          const bar = el('div','pp-tools ppt-tools'); bar.append(el('span','','Child vaults'));
          for (const id of children.filter(valid)) bar.append(button(short(id),() => trader(id,'VLT')));
          body.append(bar);
        }
      }
      const row = el('div','pp-tools ppt-tools');
      const redraw = () => { body.replaceChildren(); render(data); };
      row.append(toggles(PERIODS,prefs.period,k => { prefs.period = k; redraw(); }),
        toggles([['pnlHistory','P&L'],['accountValueHistory','Value']],prefs.metric,k => { prefs.metric = k; redraw(); }));
      body.append(row);
      const windowData = field(portfolio,prefs.period);
      const profit = series(windowData?.pnlHistory), value = series(windowData?.accountValueHistory);
      badges([['P&L $',tint(profit.at(-1)?.[1])],['Account $',amount(value.at(-1)?.[1])],['Traded $',amount(windowData?.vlm)]]);
      graph(prefs.metric === 'pnlHistory' ? profit : value,prefs.metric === 'pnlHistory' ? 'P&L' : 'Value');
    }
    const types = {PORT:'clearinghouseState',SUBS:'subAccounts',ORD:'frontendOpenOrders',BLOT:'userFills',PERF:'portfolio',VLT:'vaultDetails'};
    let received;
    function render(data) {
      const draw = {PORT:positions,SUBS:subaccounts,ORD:ledger,BLOT:ledger,PERF:performance,VLT:performance}[code];
      draw(data);
      body.append(note('Hyperliquid · '+short(address)+' · '+ (time(data?.time) && prefs.positionView !== 'balances' ? 'as of '+stamp(data.time) : 'retrieved '+stamp(received))+
        ' UTC · '+ (code === 'SUBS' ? (data?.length || 0)+' native sub-accounts' : code === 'BLOT' ? 'Latest '+data.length+' fills in quote units' : 'Read-only snapshot')+' · Go to refresh.'));
    }
    function query() {
      const request = {type:types[code],...(vault ? {vaultAddress:address} : {user:address})};
      if (prefs.dex && (code === 'PORT' || code === 'ORD')) request.dex = prefs.dex;
      async function read() {
        if (code !== 'PORT') return info(request);
        const [perps,spot,mode] = await Promise.allSettled([info(request),info({type:'spotClearinghouseState',user:address}),
          info({type:'userAbstraction',user:address})]);
        return {...perps.value,spot:spot.value,mode:mode.value};
      }
      load(read,data => { received = Date.now(); render(data); },'Reading public Hyperliquid data…',query);
    }
    query();
    return cleanup;
  };
})();
