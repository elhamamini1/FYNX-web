/* FYNX Terminal · Kraken spot and perpetual research. Public read-only connections are scoped
 * to the visible page. Reported Deribit liquidations and the spot-volume model stay separate. */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T, PG) => {
  'use strict';
  const K = T.ProDesk;
  if (!K || !PG) return;
  const {el, btn, svg} = T, {card, note} = T.QuantResearch.ui;
  const {UP, DOWN, AMBER, tint, usd, spct, table, select, goLink, responsive} = K;
  const coins = 'BTC ETH SOL XRP DOGE ADA BNB LTC DOT AVAX LINK BCH XLM TRX UNI AAVE SUI NEAR PEPE HYPE'.split(' ');
  const spot = 'wss://ws.kraken.com/v2', unified = 'wss://uws.kraken.com/v2/public', deribit = 'wss://www.deribit.com/ws/api/v2';
  const perp = c => 'PF_' + (c === 'BTC' ? 'XBT' : c) + 'USD';
  const MIN = 60000, finite = Number.isFinite, positive = x => finite(x) && x > 0;
  const validCoin = c => /^[A-Z0-9]{1,12}$/.test(c);
  function symbol(s) {
    const raw = String(s || '').trim().toUpperCase().replace(/[-/]USD$/, '');
    return raw.endsWith('USD') && coins.includes(raw.slice(0,-3)) ? raw.slice(0,-3) : raw;
  }
  const price = x => positive(x) ? '$' + x.toLocaleString('en-US', {maximumFractionDigits: Math.max(2, Math.min(12, 5 - Math.floor(Math.log10(x))))}) : '—';
  const clock = t => new Date(t).toISOString().slice(11, 19);
  const stamp = t => new Date(t).toISOString().slice(0,16).replace('T', ' ') + ' UTC';
  function page(host, code, title, headline) {
    const w = K.page(host, code, title, headline);
    w.classList.add('cf-page');
    return w;
  }
  function line(cls = '') {
    const p = el('p', 'fx-ql-note cf-state ' + cls);
    p.setAttribute('role', 'status');
    return p;
  }
  function metric(host, list) { host.replaceChildren(); T.QuantLab.kpis(host, list); }
  function keepFocus(host, ...nodes) {
    const scroll = host.querySelector('.pd-scroll'), key = host.contains(document.activeElement) && document.activeElement.dataset.cf;
    host.replaceChildren(...nodes);
    const fresh = host.querySelector('.pd-scroll');
    if (scroll && fresh) { fresh.scrollLeft = scroll.scrollLeft; fresh.scrollTop = scroll.scrollTop; }
    if (key) [...host.querySelectorAll('[data-cf]')].find(n => n.dataset.cf === key)?.focus({preventScroll:true});
  }
  function jump(coin, name = 'liqmap') {
    const b = goLink(coin, name, coin, 'Open ' + coin + ' liquidation map');
    b.dataset.cf = coin;
    return b;
  }
  function bookLink(coin, page, label) {
    const flow = T.OrderFlow;
    const pair = coin && flow?.pairFor(coin + '-USD');
    const suffix = pair ? '' : coin ? ' · other pairs' : ' · choose pair';
    return btn(label + suffix,'pd-link',() => {
      if (pair) flow.switchPair(pair);
      PG.open(page);
    });
  }
  function session(host, dispose) {
    const observer = new MutationObserver(() => { if (!host.isConnected) { observer.disconnect(); dispose(); } });
    observer.observe(document.getElementById('fx-page-body') || document.body, {childList:true, subtree:true});
    return () => observer.disconnect();
  }
  // Public market feeds only. A socket handshake alone does not establish a subscription.
  function stream(host, url, params, onMessage, onStatus = () => {}) {
    let socket, retry = 0, timer, last, ack, done = false;
    const rpc = url === deribit, attached = () => !done && host.isConnected;
    const send = data => { if (socket?.readyState === 1) socket.send(JSON.stringify(data)); };
    function close() { const old = socket; socket = null; if (old) old.close(); clearTimeout(timer); }
    function stop() {
      if (done) return;
      done = true; close(); clearInterval(watch); off();
      document.removeEventListener('visibilitychange', visibility);
    }
    function reconnect() {
      close();
      if (!attached() || document.hidden) return;
      const delay = Math.min(30, 2 ** Math.min(++retry, 5));
      onStatus('Disconnected · retry in ' + delay + 's');
      timer = setTimeout(connect, delay * 1000);
    }
    function connect() {
      if (!attached() || document.hidden) return;
      onStatus('Connecting…');
      last = Date.now(); ack = last + 12000;
      let ws;
      try { ws = socket = new WebSocket(url); } catch { reconnect(); return; }
      ws.onopen = () => {
        if (socket !== ws) return;
        if (rpc) {
          send({jsonrpc:'2.0',id:2,method:'public/set_heartbeat',params:{interval:10}});
          send({jsonrpc:'2.0',id:1,method:'public/subscribe',params});
        } else send({method:'subscribe',params});
      };
      const active = new Set();
      let previous = '';
      ws.onmessage = e => {
        if (socket !== ws || !attached()) return;
        let m; try { m = JSON.parse(e.data); } catch { return; }
        if (!m || typeof m !== 'object') return;
        last = Date.now();
        if (rpc && m.method === 'heartbeat' && m.params?.type === 'test_request') send({jsonrpc:'2.0',id:3,method:'public/test',params:{}});
        if (rpc && m.id === 1 && Array.isArray(m.result)) m.result.forEach(c => active.add(c));
        if (!rpc && m.method === 'subscribe' && m.success && m.result?.symbol) active.add(m.result.symbol);
        const count = (params.symbol || params.channels).length;
        const next = active.size ? 'Streaming · ' + active.size + '/' + count : m.error ? 'Subscription unavailable' : '';
        if (next && next !== previous) { previous = next; onStatus(next); }
        if (active.size) { retry = 0; ack = Infinity; }
        onMessage(m);
      };
      ws.onclose = () => { if (socket === ws) reconnect(); };
    }
    function visibility() {
      close();
      if (document.hidden) onStatus('Paused while hidden');
      else connect();
    }
    const off = session(host, stop);
    const watch = setInterval(() => { if (!attached()) stop(); else if (socket && (Date.now() - last > 24000 || Date.now() > ack)) reconnect(); }, 3000);
    document.addEventListener('visibilitychange', visibility);
    visibility();
    return stop;
  }
  // Kraken always appends the in-progress candle. Gaps, malformed rows and delayed data
  // must not turn into a new breakout. Keep only consecutive closed intervals.
  function parseBars(data, minutes, now = Date.now()) {
    const raw = Object.values(data?.result || {}).find(Array.isArray);
    if (data?.error?.length || !raw?.length) throw Error('No Kraken candles');
    const rows = [], step = minutes * MIN;
    for (const a of raw.slice(0,-1)) {
      if (!Array.isArray(a) || a.length < 8 || a.some(v => v == null || v === '')) throw Error('Missing field');
      const [sec,o,h,l,c,vwap,v,n] = a.map(Number), t = sec * 1000;
      if (![t,o,h,l,c].every(positive) || !finite(v) || v < 0 || !finite(vwap) || vwap < 0 ||
          !Number.isInteger(n) || n < 0 || (v > 0 && !vwap) || h < Math.max(o,c) || l > Math.min(o,c)) throw Error('Invalid candle');
      if (t + step > now) continue;
      if (rows.length && t - rows.at(-1).t !== step) rows.length = 0;
      rows.push({t,o,h,l,c,vwap,v,n});
    }
    if (!rows.length || rows.at(-1).t + step * 2 + 15000 < now) throw Error('Delayed Kraken candles');
    return rows;
  }
  const cache = new Map();
  async function bars(coin, minutes, limit = 720) {
    if (!validCoin(coin) || ![1,5,15,30,60,240,1440,10080].includes(minutes)) throw Error('Unsupported pair or interval');
    const step = minutes * MIN, at = Math.floor(Date.now()/step), key = coin + '/' + minutes, hit = cache.get(key);
    if (hit?.at === at && hit.rows.length >= limit) return hit.rows.slice(-limit);
    const since = limit < 720 ? '&since=' + ((at - limit - 1) * step / 1000) : '';
    const url = 'https://api.kraken.com/0/public/OHLC?pair=' + coin + 'USD&interval=' + minutes + since;
    const rows = parseBars(await T.getJSON(url, {timeout:10000}), minutes);
    if (rows.at(-1).t + step === at * step && (!hit || hit.at !== at || hit.rows.length < rows.length)) {
      cache.set(key, {at, rows});
      if (cache.size > 48) cache.delete(cache.keys().next().value);
    }
    return rows.slice(-limit);
  }
  function trade(a, now, isPerp = false) {
    const coin = coins.find(c => (isPerp ? perp(c) : c + '/USD') === a?.symbol);
    const t = Date.parse(a?.timestamp), amount = a?.qty * a?.price;
    if (!coin || !['buy','sell'].includes(a.side) || !Number.isSafeInteger(a.trade_id) || !positive(a.qty) || !positive(a.price) ||
        !positive(amount) || !finite(t) || t < now - 10*MIN || t > now + 5000) return;
    return {coin, id:coin + '/' + a.trade_id, t, amount, buy:a.side === 'buy', price:a.price};
  }
  function totals(rows) {
    let buy = 0, sell = 0, largest = null;
    const by = new Map();
    for (const r of rows) {
      const x = by.get(r.coin) || {coin:r.coin,buy:0,sell:0,n:0};
      if (r.buy) { buy += r.amount; x.buy += r.amount; }
      else { sell += r.amount; x.sell += r.amount; }
      if (!largest || largest.amount < r.amount) largest = r;
      x.n++; by.set(r.coin,x);
    }
    return {buy,sell,largest,by:[...by.values()].sort((a,b) => b.buy+b.sell-a.buy-a.sell)};
  }
  function flowPlot(plot, rows, now) {
    if (!rows.length) { plot.replaceChildren(note('No matching prints in the sample. Try a smaller minimum or another market.')); return; }
    const W = Math.max(250, plot.clientWidth), H = 218, T0 = now - 10*MIN, limit = Math.max(...rows.map(x => x.amount));
    const s = svg('svg', {viewBox:'0 0 ' + W + ' ' + H,role:'img','aria-label':'Trade size and cumulative signed dollar flow over ten minutes. Green buys above, red sells below.'});
    function label(x,y,v,anchor) { const n = svg('text',{x,y,'text-anchor':anchor}); n.textContent = v; s.append(n); }
    for (const y of [21,99,177]) s.append(svg('line',{x1:0,x2:W,y1:y,y2:y,stroke:y === 99 ? '#60736b' : '#293231'}));
    label(1,13,'BUY ' + usd(limit),'start'); label(1,191,'SELL ' + usd(limit),'start');
    for (const a of [0,0.5,1]) label(a * W,214,clock(T0 + a*10*MIN),a === 0 ? 'start' : a === 1 ? 'end' : 'middle');
    let net = 0;
    const xs = rows.slice(-600).map(r => {
      const x = 7 + Math.min(1,(r.t - T0)/(10*MIN))*(W-14), a = r.amount / limit;
      net += r.buy ? r.amount : -r.amount;
      const dot = svg('circle',{cx:x,cy:99 + (r.buy ? -78 : 78)*a,r:2+5*Math.sqrt(a),fill:r.buy ? UP : DOWN,opacity:.76});
      const title = svg('title'); title.textContent = [clock(r.t),r.coin,r.buy ? 'Buy' : 'Sell',usd(r.amount)].join(' · '); dot.append(title); s.append(dot);
      return [x,net];
    });
    const scale = Math.max(1,...xs.map(p => Math.abs(p[1])));
    s.append(svg('polyline',{points:'0,99 ' + xs.map(([x,y]) => x + ',' + (99-78*y/scale)).join(' '),fill:'none',stroke:'#f3f6f5','stroke-width':1.5}));
    label(W-1,13,'NET ±' + usd(scale),'end');
    plot.replaceChildren(s);
  }
  function whale(host,arg) {
    const w = page(host,'WHALE','Large trades','Kraken · USD trade prints by taker side');
    const state = PG.pageState('whale'), bar = el('div','pd-bar'), status = line(), info = el('div'), share = el('div','cf-share'), mix = el('i');
    const plot = el('div','cf-bubbles'), per = el('div'), tape = el('div'), grid = el('div','cf-grid'), left = el('div','cf-left');
    if (arg && !coins.includes(symbol(arg)) && !state.venue) {
      w.append(note('This pair is outside the 20 markets monitored here.'),PG.go('Watch all markets','whale'));
      return;
    }
    if (!state.venue) Object.assign(state,{venue:'spot',min:10000,coin:coins.includes(symbol(arg)) ? symbol(arg) : '',side:'',entries:new Map(),start:0});
    w.dataset.marketCoin = state.coin;
    let streamLabel = '', disconnected = false, frozen = 0, dirty = true, lastDraw = 0;
    const minOptions = [1000,5000,10000,25000,50000,100000,250000,500000,1000000,5000000,10000000].map(v => [String(v),usd(v)]);
    const pause = btn('Freeze view','fx-ql-btn',() => {
      frozen = frozen ? 0 : Date.now();
      pause.textContent = frozen ? 'Resume view' : 'Freeze view';
      pause.setAttribute('aria-pressed',String(!!frozen));
      if (!frozen) draw();
    });
    bar.append(select('Kraken',[['spot','Spot USD'],['perp','Perpetual USD']],state.venue,v => {
      state.venue = v; state.entries.clear(); state.start = 0; PG.refresh('whale');
    }),select('Minimum',minOptions,String(state.min),v => {state.min = Number(v); draw();}),
      select('Coin',[['','All 20'],...coins.map(c => [c,c])],state.coin,v => {state.coin = v; PG.replaceTopArg(v);}),
      select('Side',[['','Both'],['buy','Buys'],['sell','Sells']],state.side,v => {state.side = v; draw();}),
      pause,btn('Reset sample','fx-ql-btn',() => {state.start = Date.now(); state.entries.clear(); if (frozen) pause.click(); draw();}),
      bookLink(state.coin,'dom',state.venue === 'perp' ? 'Spot order book' : 'Order book'));
    share.append(mix);
    left.append(card('TRADE SIZE · WHITE LINE SHOWS NET FLOW',plot),card('BY COIN',per));
    grid.append(left,card('RECENT TRADES · UTC',tape));
    w.append(bar,status,info,share,grid,note('Kraken · rolling 10 minutes or 5,000 observed prints of $1K or more. Spot starts with up to 50 recent trades per pair. The perpetual feed starts at subscription. Gaps can occur when disconnected. The plot uses the latest 600 matches and the tape shows 100. Select a coin to see its liquidation map. A large trade does not identify a trader.'));
    function draw() {
      const now = frozen || Date.now(), rows = [];
      for (const [id,r] of state.entries) {
        if (r.t < now - 10*MIN) { state.entries.delete(id); continue; }
        if (r.t > now || r.amount < state.min || (state.coin && state.coin !== r.coin) || (state.side && (state.side === 'buy') !== r.buy)) continue;
        rows.push(r);
      }
      rows.sort((a,b) => a.t - b.t);
      const {buy,sell,largest,by} = totals(rows), net = buy-sell, volume = buy+sell;
      metric(info,[['BOUGHT',usd(buy),'Taker buys',UP],['SOLD',usd(sell),'Taker sells',DOWN],['NET',usd(net),'Buy less sell',tint(net)],
        ['TRADES',String(rows.length),'In sample'],['LARGEST',largest ? usd(largest.amount) : '—',largest?.coin || 'No match'],['BUY SHARE',volume ? K.pct(buy/volume) : '—','By value']]);
      mix.style.width = (volume ? buy/volume*100 : 0) + '%'; share.hidden = !volume;
      flowPlot(plot,rows,now);
      keepFocus(per,by.length ? table(['Coin','Bought','Sold','Net','Trades'],by.map(r => [jump(r.coin),{t:usd(r.buy),c:UP},{t:usd(r.sell),c:DOWN},{t:usd(r.buy-r.sell),c:tint(r.buy-r.sell)},r.n]), {stick:true}) : note('Coin totals appear with qualifying trades.'));
      const recent = rows.slice(-100).reverse();
      keepFocus(tape,recent.length ? table(['UTC','Coin','Side','Trade','Price'],recent.map(r => [clock(r.t),Object.assign(jump(r.coin), {title:r.id}),{t:r.buy ? 'BUY' : 'SELL',c:r.buy ? UP : DOWN},usd(r.amount),price(r.price)]),{stick:true}) : note('Waiting for a matching trade.'));
      dirty = false; lastDraw = now;
    }
    const derivatives = state.venue === 'perp';
    const params = {channel:'trade', symbol:coins.map(c => derivatives ? perp(c) : c + '/USD'), snapshot:!derivatives};
    if (derivatives) params.asset_class = 'derivatives';
    stream(w,derivatives ? unified : spot,params,m => {
      if (m.channel !== 'trade' || !Array.isArray(m.data)) return;
      const now = Date.now();
      for (const a of m.data) {
        const r = trade(a,now,derivatives);
        if (!r || r.t < state.start || r.amount < 1000 || state.entries.has(r.id)) continue;
        state.entries.set(r.id,r); dirty = true;
        if (state.entries.size > 5000) state.entries.delete(state.entries.keys().next().value);
      }
    },s => {streamLabel = s; if (/Disconnect|Paused/.test(s)) disconnected = true; update();});
    function update() {
      const text = 'Kraken · ' + streamLabel + ' · rolling 10m' + (disconnected ? ' · sample has gaps' : '') +
        (frozen ? ' · frozen at ' + clock(frozen) + ' UTC' : '');
      if (status.textContent !== text) status.textContent = text;
    }
    const timer = setInterval(() => {
      if (document.hidden) return;
      if (!frozen && (dirty || Date.now() - lastDraw > 3500)) draw();
      update();
    },600);
    session(w,() => clearInterval(timer));
    responsive(plot,draw); draw();
  }
  /* SCAN handles asset filters and spot gainers. CSCAN adds bar-close signals with
   * Wilder RSI from the Terminal chart engine and an optional perpetual funding snapshot. */
  function signals(coin, rows, minutes) {
    const day = 1440 / minutes;
    if (rows.length < Math.max(21,day+1)) throw Error('Short history');
    const last = rows.at(-1), prior = rows.slice(-21,-1), base = rows.at(-1-day);
    const high = Math.max(...prior.map(b => b.h)), low = Math.min(...prior.map(b => b.l));
    const avg = prior.reduce((n,b) => n+b.v,0) / 20;
    const volume = avg > 0 ? last.v / avg : null;
    const rsi = window.FynxProMath.rsi(rows.map(r => r.c),14).at(-1);
    const turnover = rows.slice(-day).reduce((n,b) => n+b.v*b.vwap,0);
    const tags = [];
    if (volume >= 2) tags.push('Volume spike');
    if (last.v > 0 && last.c > high) tags.push('Breakout up');
    if (last.v > 0 && last.c < low) tags.push('Breakout down');
    if (rsi <= 30) tags.push('Oversold');
    if (rsi >= 70) tags.push('Overbought');
    return {coin, price:last.c, change:last.c/base.c-1, turnover, volume, rsi, high:last.c/high-1, close:last.t+minutes*MIN, tags};
  }
  // Kraken USD pairs only. Rank the wider opt-in universe before requesting histories.
  async function universe(count) {
    if (count === coins.length) return coins;
    return K.once('cscan-universe',async () => {
      const get = path => T.getJSON('https://api.kraken.com/0/public/' + path,{timeout:12000});
      const [pairs,quotes] = await Promise.all([get('AssetPairs'),get('Ticker')]);
      const listed = [];
      for (const [id,pair] of Object.entries(pairs?.result || {})) {
        if (pair.status !== 'online' || !pair.wsname?.endsWith('/USD')) continue;
        const raw = pair.wsname.split('/')[0], c = raw === 'XBT' ? 'BTC' : raw === 'XDG' ? 'DOGE' : raw;
        const q = quotes?.result?.[id], value = Number(q?.p?.[1])*Number(q?.v?.[1]);
        if (validCoin(c) && positive(value) && !['EUR','GBP','AUD','CAD','JPY','CHF','USD'].includes(c)) listed.push([c,value]);
      }
      if (!listed.length) throw Error('No USD markets');
      return [...new Set(listed.sort((a,b) => b[1]-a[1]).map(p => p[0]))];
    },120000).then(list => list.slice(0,count));
  }
  function fundingRow(a, now) {
    const coin = coins.find(c => perp(c) === a?.symbol), t = Date.parse(a?.timestamp), next = Date.parse(a?.next_funding_rate_time);
    if (!coin || a.suspended || !finite(a.relative_funding_rate) || !(t > now-2*MIN && t <= now+5000 && next > now)) return;
    return {coin,t,next,rate:a.relative_funding_rate};
  }
  function snapshotFunding(host,onData) {
    const samples = new Map(), syms = coins.map(perp);
    const stop = stream(host,unified,{channel:'ticker',asset_class:'derivatives',symbol:syms,snapshot:true},m => {
      if (m.channel !== 'ticker' || !Array.isArray(m.data)) return;
      for (const a of m.data) {
        const r = fundingRow(a,Date.now());
        if (r) samples.set(r.coin,r);
      }
      if (samples.size === syms.length) finish();
    });
    const timer = setTimeout(finish,7000);
    function finish() { clearTimeout(timer); stop(); if (host.isConnected) onData(samples); }
    return () => { clearTimeout(timer); stop(); };
  }
  function scanner(host,arg,alive) {
    const w = page(host,'CSCAN','Crypto signals','Kraken · completed USD spot candles and perpetual funding');
    const bar = el('div','pd-bar'), tabs = el('div','cf-filters'), status = line(), result = el('div');
    const s = PG.pageState('cscan');
    if (!s.minutes) Object.assign(s,{minutes:60,count:20,q:symbol(arg).slice(0,12),filter:'All',sort:'turnover',dir:-1});
    const controls = el('div','cf-progress'), progress = el('progress');
    progress.setAttribute('aria-label','Pairs scanned'); controls.append(progress,status);
    const labels = ['All','Volume spike','Breakout up','Breakout down','Oversold','Overbought','Funding extreme'];
    const narrow = matchMedia('(max-width: 680px)');
    const cols = [['coin','Coin'],['price','Close'],['change','24h'],['turnover','Turnover 24h'],['volume','Volume ×'],['rsi','RSI 14'],['high','vs 20 high'],['funding','Funding'],['tags','Signals']];
    let rows = [], loaded = true, funds = new Map(), fundingPending = true, n = 0, done = 0, stopped = false, generation = 0, stopFunding;
    const find = el('input'); find.type = 'search'; find.placeholder = 'Find ticker'; find.value = s.q; find.setAttribute('aria-label','Find ticker');
    find.maxLength = 12;
    w.dataset.marketCoin = s.q;
    find.oninput = () => {s.q = find.value.trim().toUpperCase(); w.dataset.marketCoin = s.q; paint();};
    const buttons = labels.map(label => {
      const b = btn(label,'fx-ql-btn',() => { s.filter = label; paint(); }); tabs.append(b); return b;
    });
    const stopButton = btn('Stop','fx-ql-btn',() => { stopped = true; paint(); });
    const reload = btn('Refresh','fx-ql-btn pri',start);
    bar.append(select('Interval',[[15,'15m'],[60,'1h'],[240,'4h'],[1440,'1D']],s.minutes,v => { s.minutes = +v; start(); }),
      select('Universe',[[20,'Core 20'],[100,'Top 100'],[400,'Top 400']],s.count,v => {s.count = +v; start();}),
      find,reload,stopButton,goLink('All crypto listings','scan','crypto'));
    w.append(bar,tabs,controls,result,note('Select a ticker for its estimated liquidation map. Kraken USD pairs, one request per second. Wider scans start with the highest 24h turnover. Thin or delayed histories are skipped. Refresh for a new snapshot.'),
      note('At the displayed close, each row compares volume to its prior 20-bar average (spike ≥ 2×) and price to its prior 20 highs and lows. RSI uses Wilder smoothing, with limits of 30 and 70. Change and turnover cover 24h ending at that close. Funding is a separate Kraken perpetual snapshot for core pairs. Extreme means an absolute relative rate of at least 0.01% per funding period. Missing or expired quotes show a dash.'));
    function paint() {
      const now = Date.now();
      const list = rows.filter(r => r.coin.includes(s.q)).map(r => {
        const f = funds.get(r.coin), funding = f?.next > now ? f.rate : null;
        return {...r,funding,tags:Math.abs(funding) >= 0.0001 ? [...r.tags,'Funding extreme'] : r.tags};
      });
      const matches = list.filter(r => s.filter === 'All' || r.tags.includes(s.filter));
      const closes = rows.map(r => r.close), earliest = Math.min(...closes), latest = Math.max(...closes);
      const ftime = [...funds.values()].filter(r => r.next > now).map(r => r.t);
      const info = rows.length ? ' · close ' + stamp(earliest) + (earliest !== latest ? ' to ' + stamp(latest) : '') : '';
      status.textContent = (stopped ? 'Stopped' : done < n ? 'Scanning' : 'Scanned') + ' ' + done + '/' + n +
        ' · ' + (done-rows.length) + ' skipped' + info + (earliest+s.minutes*MIN <= now ? ' · older bars' : '') +
        ' · funding ' + (fundingPending ? 'loading' : ftime.length ? stamp(Math.min(...ftime)) : 'unavailable');
      progress.max = n || 1; progress.value = done;
      stopButton.disabled = stopped || done >= n;
      reload.disabled = !stopButton.disabled;
      if (!loaded) {
        status.textContent = 'Kraken pair list unavailable. Try Core 20 or refresh.';
        keepFocus(result); return;
      }
      buttons.forEach((b,i) => {
        b.textContent = labels[i] + ' ' + (i ? list.filter(r => r.tags.includes(labels[i])).length : list.length);
        b.classList.toggle('on',s.filter === labels[i]); b.setAttribute('aria-pressed',String(s.filter === labels[i]));
      });
      if (!matches.length) {
        keepFocus(result,note(!rows.length && !stopButton.disabled ? 'Collecting closed candles…' : !rows.length ? 'No usable candles. Try Refresh or a different interval.' : 'No pairs match the current filters.'));
        return;
      }
      matches.sort((a,b) => {
        const x = a[s.sort], y = b[s.sort];
        if (x == null || y == null) return Number(x == null) - Number(y == null);
        return s.dir * (typeof x === 'string' ? x.localeCompare(y) : x-y);
      });
      // On a phone keep the signal and RSI visible before scrolling to the other measures.
      const order = narrow.matches ? [0,1,5,8,2,3,4,6,7] : [0,1,2,3,4,5,6,7,8];
      const grid = table(order.map(i => cols[i][1]),matches.map(r => {
        const tags = el('div','cf-tags');
        r.tags.forEach(t => tags.append(el('span','pd-tag ' + (['Breakout up','Oversold'].includes(t) ? 'cf-up' : ['Breakout down','Overbought'].includes(t) ? 'cf-dn' : 'cf-mark'),t)));
        const values = [jump(r.coin),{t:price(r.price),title:stamp(r.close)},{t:spct(r.change,2),c:tint(r.change)},usd(r.turnover),
          {t:K.mult(r.volume),c:r.volume >= 2 ? AMBER : null},{t:r.rsi.toFixed(1),c:r.rsi >= 70 ? DOWN : r.rsi <= 30 ? UP : null},
          {t:spct(r.high,2),c:tint(r.high)}, {t:spct(r.funding,5),title:finite(r.funding) ? 'Kraken ' + perp(r.coin) + ' · ' + stamp(funds.get(r.coin).t) : 'No applicable funding quote'},r.tags.length ? tags : '—'];
        return order.map(i => values[i]);
      }),{stick:true,left:[order.indexOf(8)],caption:'Kraken spot signals'});
      grid.querySelectorAll('thead th').forEach((th,i) => {
        const [key,label] = cols[order[i]];
        if (key === 'tags') return;
        const on = s.sort === key;
        if (on) th.setAttribute('aria-sort',s.dir === 1 ? 'ascending' : 'descending');
        const b = btn(label + (on ? s.dir > 0 ? ' ↑' : ' ↓' : ''),'cf-sort',() => { s.dir = on ? -s.dir : key === 'coin' ? 1 : -1; s.sort = key; paint(); });
        b.dataset.cf = 'sort-' + key; th.replaceChildren(b);
      });
      keepFocus(result,grid);
    }
    async function start() {
      const g = ++generation;
      delete s.snapshot;
      stopped = false; loaded = true; rows = []; n = s.count; done = 0; funds.clear(); fundingPending = true;
      stopFunding?.(); stopFunding = snapshotFunding(w,samples => { if (g === generation) { funds = samples; fundingPending = false; if (s.snapshot) s.snapshot.funds = funds; paint(); } });
      paint();
      const current = () => alive() && generation === g && !stopped;
      let list;
      try { list = await universe(s.count); }
      catch {
        if (current()) { stopped = true; loaded = false; paint(); }
        return;
      }
      if (!current()) return;
      n = list.length;
      const lookup = list.find(c => c === s.q);
      if (lookup) list = [lookup,...list.filter(c => c !== lookup)];
      for (const c of list) {
        if (!current()) return;
        const begin = Date.now();
        let r;
        try { r = signals(c,await bars(c,s.minutes,120),s.minutes); } catch { /* Count a failed pair without carrying earlier values. */ }
        if (!current()) return;
        if (r) rows.push(r);
        done++;
        if (done === n && rows.length) s.snapshot = {rows,n,funds,minutes:s.minutes,count:s.count};
        paint();
        if (done < n) await new Promise(resolve => setTimeout(resolve,Math.max(0,1050-(Date.now()-begin))));
      }
    }
    const timer = setInterval(paint,MIN);
    narrow.addEventListener('change',paint);
    session(w,() => { clearInterval(timer); stopFunding?.(); narrow.removeEventListener('change',paint); });
    // Preserve a completed screen when returning from a map. Do not recalculate old
    // signals with a subsequent, incomplete bar or request the whole universe again.
    if (s.snapshot && s.snapshot.minutes === s.minutes && s.snapshot.count === s.count) {
      rows = s.snapshot.rows; n = done = s.snapshot.n; funds = s.snapshot.funds; fundingPending = false;
      paint();
    } else start();
  }
  /* LIQMAP. Position levels are modeled at bar closes. Remove crossed levels at their
   * exact price before aggregation so adjacent bins cannot create phantom survivors. */
  const windows = {'12h':[5,144],'24h':[5,288],'3D':[15,288],'7D':[30,336],'30D':[60,720]};
  const multiples = [10,25,50,100];
  function density(rows, lev, bins = 180) {
    if (!rows.length || !lev.length || lev.some(n => !multiples.includes(n))) throw Error('Unavailable model inputs');
    const lo = Math.min(...rows.map(r => r.c)), hi = Math.max(...rows.map(r => r.c));
    const pad = 1/Math.min(...lev) + .003, floor = lo*(1-pad), top = hi*(1+pad), step = (top-floor)/bins;
    const index = p => Math.min(bins-1,Math.max(0,Math.floor((p-floor)/step)));
    const last = rows.at(-1).c, fade = 0.5 ** (2/rows.length), columns = [];
    let active = [], peak = 0;
    for (const b of rows) {
      active = active.filter(p => p.short ? p.level > b.h : p.level < b.l);
      for (const p of active) p.weight *= fade;
      const weight = b.v*b.vwap/(2*lev.length);
      if (weight > 0) for (const l of lev) {
        active.push({level:b.c*(1+1/l),short:true,weight},{level:b.c*(1-1/l),short:false,weight});
      }
      const band = new Float64Array(bins);
      for (const p of active) {
        const i = index(p.level);
        band[i] += p.weight;
        if (i) band[i-1] += p.weight*.35;
        if (i+1 < bins) band[i+1] += p.weight*.35;
      }
      peak = Math.max(peak,...band); columns.push(band);
    }
    if (!peak) throw Error('No turnover');
    // Rank separated peaks. Each alert uses a weighted mean of the actual model levels
    // inside that bucket, excluding levels on the wrong side of the latest close.
    const sides = [new Map(),new Map()];
    let below = 0, near = 0;
    for (const p of active) {
      const k = index(p.level), m = sides[p.short ? 0 : 1], b = m.get(k) || {k,weight:0,value:0};
      b.weight += p.weight; b.value += p.level*p.weight; m.set(k,b);
      if (Math.abs(p.level/last-1) <= .05) { near += p.weight; if (!p.short) below += p.weight; }
    }
    const [above,belowList] = sides.map(m => {
      const best = [];
      for (const b of [...m.values()].sort((a,b) => b.weight-a.weight)) {
        if (best.some(x => Math.abs(x.k-b.k) < 3)) continue;
        best.push({k:b.k,price:b.value/b.weight,weight:b.weight});
        if (best.length === 5) break;
      }
      return best;
    });
    return {bins,step,floor,top,columns,peak,last,above,below:belowList,share:near ? below/near : null};
  }
  function heatPlot(rows, model, minutes) {
    const host = el('div','cf-heat'), frame = el('div','cf-surface'), canvas = el('canvas'), readout = line();
    host.append(frame,readout); frame.append(canvas);
    frame.tabIndex = 0; frame.setAttribute('role','img');
    frame.setAttribute('aria-label','Estimated liquidation intensity with spot close. Arrow keys inspect time and price. Bright bands indicate higher modeled exposure.');
    const {bins,top,step,columns,peak,last} = model, n = rows.length;
    // Single raster per dataset. Reuse it when moving the cursor and on resize.
    const image = el('canvas'); image.width = n; image.height = bins;
    const pixels = image.getContext('2d'), palette = [[7,12,17],[24,22,42],[91,30,49],[171,51,32],[249,118,26],[255,206,64],[255,252,208]];
    const lookup = Array.from({length:256},(_,i) => {
      const p = (palette.length-1)*i/255, a = Math.min(Math.floor(p),palette.length-2);
      return 'rgb(' + palette[a].map((c,k) => Math.round(c+(palette[a+1][k]-c)*(p-a))).join(',') + ')';
    });
    columns.forEach((b,i) => b.forEach((v,k) => {
      pixels.fillStyle = lookup[Math.round(255*Math.sqrt(v/peak))]; pixels.fillRect(i,bins-1-k,1,1);
    }));
    let x = n-1, y = Math.floor((top-last)/step), draw = () => {}, picking = false;
    responsive(frame, width => {
      const W = Math.max(200,width), H = Math.min(500,Math.max(295,Math.round(W*.52)));
      const L = 1, R = W - (last < .001 ? 93 : 80), bottom = H-26, start = 10, h = bottom-start, profile = Math.round((R-L)*.1), right = R-profile;
      const X = i => L+(i+.5)/n*(right-L), Y = p => start+(top-p)/step/bins*h;
      const dpr = Math.min(2,window.devicePixelRatio || 1);
      canvas.width = W*dpr; canvas.height = H*dpr; canvas.style.height = H+'px';
      const c = canvas.getContext('2d'); c.scale(dpr,dpr);
      const profileData = columns.at(-1), maxNow = Math.max(1e-15,...profileData);
      draw = () => {
        c.clearRect(0,0,W,H);
        c.drawImage(image,L,start,right-L,h);
        c.font = '11px ui-monospace, monospace';
        c.textAlign = 'left'; c.fillStyle = '#acb6b2';
        for (let i = 0; i <= 6; i++) {
          const y = start+h*i/6;
          if (Math.abs(y-Y(last)) > 14) c.fillText(price(top-step*bins*i/6),R+5,y+4);
        }
        profileData.forEach((v,i) => {
          c.fillStyle = model.floor+step*(i+.5) >= last ? UP : DOWN;
          c.fillRect(right+1,bottom-(i+1)*h/bins,(profile-2)*v/maxNow,h/bins+.35);
        });
        c.fillStyle = '#acb6b2';
        for (const i of right > 390 ? [0,Math.floor(n/2),n-1] : [0,n-1]) {
          const t = rows[i].t + minutes*MIN;
          c.textAlign = i === 0 ? 'left' : i === n-1 ? 'right' : 'center';
          c.fillText(minutes <= 5 ? clock(t).slice(0,5) : stamp(t).slice(5,16),X(i),H-7);
        }
        c.beginPath();
        rows.forEach((b,i) => c.lineTo(X(i),Y(b.c)));
        c.lineJoin = 'round'; c.lineWidth = 3.6; c.strokeStyle = '#11181e'; c.stroke();
        c.lineWidth = 1.55; c.strokeStyle = '#fff'; c.stroke();
        c.beginPath(); c.moveTo(L,Y(last)); c.lineTo(R,Y(last)); c.setLineDash([3,3]); c.lineWidth = .75; c.stroke(); c.setLineDash([]);
        c.fillStyle = '#fff'; c.textAlign = 'left'; c.fillText(price(last),R+5,Y(last)+4);
        if (picking) {
          const cursor = top-(y+.5)*step;
          c.strokeStyle = '#d8dfef'; c.beginPath(); c.moveTo(L,Y(cursor)); c.lineTo(R,Y(cursor)); c.moveTo(X(x),start); c.lineTo(X(x),bottom); c.stroke();
          readout.textContent = stamp(rows[x].t+minutes*MIN) + ' · close ' + price(rows[x].c) + ' · level ' + price(cursor) + ' · intensity ' + K.pct(columns[x][bins-1-y]/peak,1) + ' of peak';
        } else readout.textContent = 'White line · spot close     /     Right profile · current model weight     /     Move the pointer or use arrow keys to inspect.';
      };
      const move = e => {
        const box = canvas.getBoundingClientRect();
        x = Math.min(n-1,Math.max(0,Math.floor((e.clientX-box.left-L)/(right-L)*n)));
        y = Math.min(bins-1,Math.max(0,Math.floor((e.clientY-box.top-start)/h*bins)));
        picking = true; draw();
      };
      canvas.onpointermove = move; canvas.onpointerdown = move;
      canvas.onpointerleave = frame.onblur = () => { picking = false; draw(); };
      frame.onkeydown = e => {
        if (!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key)) return;
        e.preventDefault(); picking = true;
        x = Math.min(n-1,Math.max(0,x + (e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0)));
        y = Math.min(bins-1,Math.max(0,y + (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0)));
        draw();
      };
      draw();
    });
    return host;
  }
  function liquidation(a,coin) {
    if (a?.instrument_name !== coin + '-PERPETUAL' || !['M','T','MT'].includes(a.liquidation) || !positive(a.price) ||
        !positive(a.amount) || !positive(a.timestamp) || a.timestamp > Date.now()+5000 || !['buy','sell'].includes(a.direction)) return;
    return [stamp(a.timestamp).slice(5,11) + clock(a.timestamp),{M:'Maker',T:'Taker',MT:'Both'}[a.liquidation],a.direction.toUpperCase(),price(a.price),usd(a.amount)];
  }
  function reported(host,coin) {
    if (!['BTC','ETH'].includes(coin)) {
      host.append(note('Deribit liquidation prints are monitored here for BTC and ETH perpetuals only.'));
      return;
    }
    const status = line(), feed = el('div'), recent = [], channel = 'trades.' + coin + '-PERPETUAL.100ms';
    host.append(status,feed,note('Public Deribit trades marked as liquidations. USD amount counts each trade once, including when both sides liquidated. The heatmap uses separate Kraken spot data.'));
    stream(host,deribit,{channels:[channel]},m => {
      if (m.params?.channel !== channel || !Array.isArray(m.params.data)) return;
      let changed = false;
      for (const a of m.params.data) {
        const row = liquidation(a,coin);
        if (!row) continue;
        recent.unshift(row); changed = true;
      }
      if (changed) {
        recent.length = Math.min(30,recent.length);
        keepFocus(feed,table(['UTC','Liquidated side','Taker','Price','Trade'], recent));
      }
    },s => {status.textContent = 'Deribit ' + coin + '-PERPETUAL · ' + s; if (!recent.length) feed.replaceChildren(note('No flagged trades received in this view.'));});
  }
  const crossed = (previous,current,level) => (previous < level && current >= level) || (previous > level && current <= level);
  function watchLevels(host,coin) {
    const status = line(), notices = el('div','cf-notices'), levels = new Map();
    const box = card('SPOT ALERTS · THIS VIEW ONLY',status,notices);
    host.append(box);
    let quote = null, lastTime = 0, state = '';
    function message() {
      status.textContent = 'Kraken ' + coin + '/USD · ' + state + (quote != null ? ' · ' + price(quote) + ' at ' + clock(lastTime) + ' UTC' : '') +
        ' · ' + levels.size + ' armed. Select a level to watch for a crossing. Alerts pause when hidden and clear on refresh, settings changes or leaving the map.';
    }
    stream(host,spot,{channel:'trade',symbol:[coin+'/USD'],snapshot:true},m => {
      if (m.channel !== 'trade' || !Array.isArray(m.data)) return;
      for (const a of m.data) {
        const t = Date.parse(a?.timestamp);
        if (a?.symbol !== coin+'/USD' || !positive(a.price) || !(t >= lastTime && t > Date.now()-MIN && t <= Date.now()+5000)) continue;
        if (m.type === 'update' && quote !== null) {
          for (const [p,b] of levels) {
            if (!crossed(quote,a.price,p)) continue;
            const text = coin + ' crossed ' + price(p) + ' · ' + clock(t) + ' UTC';
            T.say(text); notices.prepend(el('p','fx-ql-note cf-mark',text));
            if (notices.childElementCount > 5) notices.lastChild.remove();
            b.setAttribute('aria-pressed','false'); levels.delete(p);
          }
        }
        quote = a.price; lastTime = t;
      }
      message();
    },s => { quote = null; lastTime = 0; state = s; message(); });
    return (p,b) => {
      if (levels.has(p)) levels.delete(p);
      else levels.set(p,b);
      b.setAttribute('aria-pressed',String(levels.has(p))); message();
    };
  }
  function liquidity(host,arg,alive) {
    const w = page(host,'LIQMAP','Liquidation map','Estimated levels from spot volume · separate exchange reports below');
    const bar = el('div','pd-bar'), status = line(), result = el('div','cf-left'), reports = el('div','cf-left');
    const s = PG.pageState('liqmap'), request = symbol(arg);
    if (arg && !validCoin(request)) {
      w.append(note('Enter a single Kraken USD coin ticker.'),PG.go('Open Bitcoin','liqmap','BTC'));
      return;
    }
    if (!s.coin) Object.assign(s,{coin:request || 'BTC',window:'24h',lev:'all'});
    w.dataset.marketCoin = s.coin;
    const options = [...new Set([s.coin,...coins])].map(c => [c,c+'/USD']);
    const pairs = select('Kraken',options,s.coin,v => {s.coin = v; PG.replaceTopArg(v);});
    const refresh = btn('Refresh','fx-ql-btn pri',load);
    bar.append(pairs,select('Window',Object.keys(windows).map(x => [x,x]),s.window,v => {s.window = v; load();}),
      select('Leverage',[['all','All'],...multiples.map(x => [x,x+'×'])],s.lev,v => {s.lev = v; load();}),
      refresh,bookLink(s.coin,'oflow','Order flow'));
    w.append(bar,status,result,card('REPORTED LIQUIDATIONS · DERIBIT',reports),card('MODEL ASSUMPTIONS',note('Each completed candle adds equal long and short weights at its close, split equally across the chosen leverage settings. A 10× scenario uses ±10% from entry, 25× uses ±4%, 50× uses ±2% and 100× uses ±1%. The model removes a level when a subsequent high or low reaches it. Remaining weights halve over half the window.'),
      note('The color scale uses the square root of relative weight, with lighter bands at stronger levels. Weights use spot turnover as a proxy. Actual positions, collateral, fees and maintenance margins are unknown. These levels are scenarios, never reported open interest or guaranteed liquidation prices.')));
    let generation = 0;
    async function load() {
      const g = ++generation, coin = s.coin, [minutes,count] = windows[s.window];
      refresh.disabled = true; result.replaceChildren(); reports.replaceChildren();
      const feed = el('div','cf-left'); reports.append(feed); reported(feed,coin);
      status.textContent = 'Loading ' + coin + '/USD · Kraken spot…';
      let data, model;
      try {
        data = await bars(coin,minutes,count);
        if (data.length < count) throw Error('Partial history');
        model = density(data,s.lev === 'all' ? multiples : [Number(s.lev)]);
      } catch {
        if (!alive() || generation !== g) return;
        refresh.disabled = false;
        status.textContent = 'Kraken ' + coin + '/USD · insufficient recent candles or turnover. Try another window, coin or refresh.';
        return;
      }
      if (!alive() || generation !== g) return;
      refresh.disabled = false;
      const asOf = data.at(-1).t + minutes*MIN;
      status.textContent = 'ESTIMATE · ' + coin + '/USD · Kraken spot · ' + data.length + ' closed ' + minutes + 'm bars ending ' + stamp(asOf);
      const metrics = el('div'), grid = el('div','cf-grid cf-map'), aside = el('div','cf-left'), keys = el('div','cf-left');
      const {above,below,last,share} = model;
      const peak = Math.max(...[...above,...below].map(r => r.weight));
      metric(metrics,[['SPOT CLOSE',price(last),coin + '/USD'],['STRONGEST ABOVE',price(above[0]?.price),'Short scenario',UP],
        ['STRONGEST BELOW',price(below[0]?.price),'Long scenario',DOWN],['WITHIN ±5%',share == null ? '—' : K.pct(share,0) + ' below','Share of nearby weight']]);
      grid.append(card('MODELED LEVELS · DARK TO BRIGHT / LOW TO HIGH',heatPlot(data,model,minutes)),aside);
      result.append(metrics,grid,keys);
      const watch = watchLevels(keys,coin);
      for (const [rows,label,color] of [[above,'ABOVE · SHORTS',UP],[below,'BELOW · LONGS',DOWN]]) {
        const list = el('div','cf-levels');
        for (const r of rows) {
          const b = btn('','cf-level',() => watch(r.price,b),'Watch ' + coin + ' at ' + price(r.price));
          b.setAttribute('aria-pressed','false');
          const fill = el('i'); fill.style.width = (r.weight/peak*100)+'%'; fill.style.background = color;
          const move = el('span','',spct(r.price/last-1,2)); move.style.color = color;
          b.append(fill,el('b','',price(r.price)),move); list.append(b);
        }
        if (!rows.length) list.append(note('No surviving levels.'));
        aside.append(card(label,list));
      }
    }
    load();
  }
  /* The cached positioning feed belongs to the OKX USDT swap, independent of the
   * Kraken USD spot and perpetual panels above it. Keep missing hours as gaps. */
  const positionMetrics = [['accounts','Accounts L/S'],['topAccounts','Top accounts L/S'],['topPositions','Top positions L/S'],['takers','Taker buy/sell']];
  const HOUR = 60*MIN;
  const ratio = x => finite(x) ? x.toFixed(3) + '×' : '—';
  function positionRows(snapshot,coin,key,now) {
    const contract = snapshot?.okxPositioning?.[coin];
    const series = contract?.metrics?.[key];
    if (contract?.instrument !== coin+'-USDT-SWAP' || contract.source !== 'OKX' || contract.period !== '1H' || !Array.isArray(series?.rows)) return [];
    return series.rows.filter(r => Array.isArray(r) && Number.isSafeInteger(r[0]) && !(r[0]%HOUR) &&
      r[0]+HOUR <= now && r[0] >= now-48*HOUR && finite(r[1]) && r[1] >= 0).sort((a,b) => a[0]-b[0]).slice(-24);
  }
  function positionSpark(rows,color) {
    const s = svg('svg',{viewBox:'0 0 220 48',preserveAspectRatio:'none','aria-hidden':'true'});
    const values = rows.map(r => r[1]), lo = Math.min(...values), hi = Math.max(...values), t = rows.at(-1)[0];
    const Y = v => hi === lo ? 24 : 44-40*(v-lo)/(hi-lo);
    if (lo < 1 && hi > 1) s.append(svg('line',{x1:0,x2:220,y1:Y(1),y2:Y(1),stroke:'#7d8a83','stroke-dasharray':'4 4'}));
    let d = '', prev = null;
    for (const [a,v] of rows) {
      const x = 216-(t-a)/HOUR*9.2, y = Y(v);
      if (x < 0) continue;
      d += (a-prev === HOUR ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2);
      if (a === t || a-prev !== HOUR) s.append(svg('circle',{cx:x,cy:y,r:a===t ? 2.8 : 1.7,fill:color}));
      prev = a;
    }
    s.append(svg('path',{d,stroke:color,'stroke-width':1.65,fill:'none','stroke-linejoin':'round'}));
    return s;
  }
  function positioning(host,coin) {
    if (!['BTC','ETH'].includes(coin)) return;
    const body = el('div','cf-left');
    host.append(card('OKX · ' + coin + '-USDT-SWAP · HOURLY POSITIONING',body));
    let saved, checked;
    function render() {
      const now = Date.now(), snapshot = T.S.mk;
      const hour = Math.floor(now/HOUR);
      if (saved === snapshot && checked === hour) return;
      saved = snapshot; checked = hour;
      const points = positionMetrics.map(([key]) => positionRows(snapshot,coin,key,now));
      const times = [...new Set(points.flatMap(list => list.map(r => r[0])))].sort((a,b) => b-a);
      if (!times.length) {
        body.replaceChildren(note('No recent OKX positioning snapshot for this contract.'));
        return;
      }
      const grid = el('div','cf-ratios'), details = el('details'), priorOpen = body.querySelector('details')?.open;
      positionMetrics.forEach(([key,label],i) => {
        const rows = points[i], tile = el('div','fx-ql-kpi');
        tile.append(el('small','',label.toUpperCase()));
        if (rows.length) {
          const [t,v] = rows.at(-1), old = snapshot.stale || snapshot.okxPositioning[coin].metrics[key].stale || t+2*HOUR <= now;
          const color = old ? AMBER : tint(v-1) || '#ced7d1';
          const value = el('b','',ratio(v)); value.style.color = color;
          tile.append(value,positionSpark(rows,color),el('em','',(old ? 'Stale · ' : '') + stamp(t+HOUR)));
        } else tile.append(el('b','','—'),el('em','','Unavailable'));
        grid.append(tile);
      });
      details.open = !!priorOpen;
      details.append(el('summary','','Hourly ratios · source and history'),
        note('OKX ranks the top 5% of traders by open position value. The first two ratios count long versus short accounts. The third compares top traders’ long and short positions. The fourth divides taker buy volume by sell volume. A ratio of 1 means equal sides.'),
        table(['Hour ending UTC',...positionMetrics.map(r => r[1])],times.map(t => [stamp(t+HOUR).slice(0,16),...points.map(rows => ratio(rows.find(r => r[0]===t)?.[1]))]),{stick:true}),
        K.ext('OKX trading data methodology','https://www.okx.com/docs-v5/en/#trading-statistics'));
      body.replaceChildren(grid,note('Cached OKX perpetual statistics · UTC hour ending · each line uses its own scale over the latest 24 hours. L/S means long to short.'),details);
    }
    render();
    // The Terminal may finish loading its market snapshot after this page opens.
    const timer = setInterval(render,5000);
    session(body,() => clearInterval(timer));
  }
  T.FlowTools = {bookLink,positioning,positionRows,crossed,coins,spot,unified,perp,bars,stream,signals,parseBars,density,trade,totals,fundingRow,liquidation};
  for (const [code,title,render] of [['whale','Large trades',whale],['cscan','Crypto signals',scanner],['liqmap','Liquidation map',liquidity]]) {
    PG.add(code,title,render); T.PAGE_NAMES.push(code.toUpperCase());
  }
});
